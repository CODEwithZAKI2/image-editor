import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { ProxyAgent, setGlobalDispatcher } from "undici";

const MODEL_NAME = "models/gemini-2.5-flash-image-preview";

export const runtime = "nodejs";

const proxyUrl = process.env.HTTPS_PROXY ?? process.env.HTTP_PROXY ?? null;

if (proxyUrl) {
	setGlobalDispatcher(new ProxyAgent(proxyUrl));
}

export async function POST(req: Request) {
	try {
		const formData = await req.formData();
		const prompt = formData.get("prompt");
		const file = formData.get("file");

		if (typeof prompt !== "string" || !prompt.trim()) {
			return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
		}

		if (!(file instanceof File)) {
			return NextResponse.json({ error: "Image file is required" }, { status: 400 });
		}

		const apiKey = process.env.GOOGLE_API_KEY;

		if (!apiKey) {
			return NextResponse.json(
				{ error: "Server is missing GOOGLE_API_KEY configuration" },
				{ status: 500 },
			);
		}

		const arrayBuffer = await file.arrayBuffer();
		const base64Image = Buffer.from(arrayBuffer).toString("base64");
		const mimeType = file.type || "image/png";

				const genAI = new GoogleGenerativeAI(apiKey);
		const model = genAI.getGenerativeModel({ model: MODEL_NAME });

		const result = await model.generateContent({
			contents: [
				{
					role: "user",
					parts: [
						{ text: prompt.trim() },
						{
							inlineData: {
								data: base64Image,
								mimeType,
							},
						},
					],
				},
			],
		});

		const response = await result.response;
		const candidate = response.candidates?.[0];
		const parts = candidate?.content?.parts ?? [];

		for (const part of parts) {
			if (part.inlineData?.data) {
				const editedBuffer = Buffer.from(part.inlineData.data, "base64");
				const editedMime = part.inlineData.mimeType || "image/png";
				return new NextResponse(editedBuffer, {
					status: 200,
					headers: {
						"Content-Type": editedMime,
						"Cache-Control": "no-store",
					},
				});
			}
		}

		return NextResponse.json(
			{ error: "The model response did not include edited image data" },
			{ status: 502 },
		);
	} catch (error) {
		console.error("Gemini edit error", error);
		const message =
			error instanceof Error ? error.message : "Unexpected error while editing image";
		return NextResponse.json({ error: message }, { status: 500 });
	}
}
