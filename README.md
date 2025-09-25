## Nano Banana Thumbnail Studio

Create, remix, and iterate on YouTube thumbnails by combining natural-language prompts with Google&apos;s “Nano Banana” (Gemini 2.5 Flash Image Preview) generative model.

### ✨ Features

- Upload any thumbnail (PNG/JPEG/WebP) and preview it instantly.
- Describe edits in plain English; the backend streams your image + prompt to Google Gemini.
- Receive the edited thumbnail, download it, or reuse it as the next base image.
- Every generated image is auto-saved locally (browser `localStorage`) so you can build on previous iterations even after a page refresh.

### 📦 Requirements

- **Node.js ≥ 18**
- A Google AI Studio / Vertex AI API key with access to the Gemini image editing model.

### 🔐 Environment variables

1. Duplicate the example file and add your key:

	```bash
	cp .env.example .env.local
	```

2. Edit `.env.local` and paste the value that was provided securely:

	```env
	GOOGLE_API_KEY=your-google-api-key
	```

> 🚫 Never commit your real API key. Keep `.env.local` local-only; the project&apos;s `.gitignore` already excludes it.

### 🚀 Local development

Install dependencies and run the dev server:

```powershell
cd thumbnail-editor
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

### 🧭 Using the app

1. Click **Drop or choose an image** to upload your starting thumbnail.
2. Write a descriptive prompt (e.g. “brighten the subject, deepen the sky, add neon title text”).
3. Hit **Generate edit**; the app POSTs to `/api/edit`, which forwards the prompt + image to Nano Banana.
4. When the edited thumbnail returns, it appears alongside the original. Download it or open it back in the editor with one click.
5. The **Saved versions** grid keeps your last 12 edits in browser storage so you can revisit them later.

### 🛠️ Scripts

```bash
npm run dev       # start Next.js in development mode
npm run lint      # run ESLint
npm run build     # create an optimized production build
npm run start     # run the production server (after build)
```

### 📚 Notes & troubleshooting

- If you receive 4xx/5xx responses from the API route, confirm your key has access to `models/gemini-2.5-flash-image-preview` and that billing is enabled.
- Google enforces request and payload size limits; large thumbnails are compressed client-side before being sent.
- Saved versions live in the browser only. Clearing site data or switching devices will remove them.
- Working behind a network proxy? Set `HTTP_PROXY`/`HTTPS_PROXY` in the shell before `npm run dev` (for example, `setx HTTPS_PROXY http://127.0.0.1:17890`). The server automatically routes Gemini requests through the detected proxy.

### ✅ Production deployment

Deploy to any Node-compatible host (Vercel, Google Cloud Run, etc.). Make sure `GOOGLE_API_KEY` is configured in the hosting environment, and disable client-side exposure of the key (the app never sends it to the browser).
