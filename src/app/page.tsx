"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import styles from "./page.module.css";

type HistoryItem = {
  id: string;
  dataUrl: string;
  prompt: string;
  createdAt: number;
  version: number;
};

const HISTORY_LIMIT = 12;
const HISTORY_STORAGE_KEY = "nano-banana-history";

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to convert image to data URL"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read edited image"));
    reader.readAsDataURL(blob);
  });

const dataUrlToFile = (dataUrl: string, filename: string) => {
  const [meta, base64] = dataUrl.split(",");
  if (!meta || !base64) {
    throw new Error("Invalid data URL format");
  }
  const mimeMatch = meta.match(/data:(.*?);base64/);
  const mimeType = mimeMatch?.[1] ?? "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return new File([blob], filename, { type: mimeType });
};

const formatTimestamp = (value: number) =>
  new Date(value).toLocaleString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  });

const parseHistory = (value: unknown): HistoryItem[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const { id, dataUrl, prompt, createdAt, version } = entry as Partial<HistoryItem>;
      if (
        typeof id !== "string" ||
        typeof dataUrl !== "string" ||
        typeof prompt !== "string" ||
        typeof createdAt !== "number"
      ) {
        return null;
      }
      return {
        id,
        dataUrl,
        prompt,
        createdAt,
        version: typeof version === "number" && version > 0 ? version : 0,
      } satisfies HistoryItem;
    })
    .filter(Boolean) as HistoryItem[];
};

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [editedDataUrl, setEditedDataUrl] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const versionCounterRef = useRef(1);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  useEffect(() => {
    return () => {
      if (sourcePreview) {
        URL.revokeObjectURL(sourcePreview);
      }
    };
  }, [sourcePreview]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    try {
      const stored = window.localStorage.getItem(HISTORY_STORAGE_KEY);
        if (stored) {
          const parsed = parseHistory(JSON.parse(stored));
          if (parsed.length > 0) {
            const normalized = parsed.slice(0, HISTORY_LIMIT).map((item, index) =>
              item.version > 0 ? item : { ...item, version: parsed.length - index },
            );
            const maxVersion = normalized.reduce(
              (max, item) => (item.version > max ? item.version : max),
              0,
            );
            versionCounterRef.current = maxVersion + 1;
            setHistory(normalized);
          }
        }
    } catch (storageError) {
      console.warn("Failed to load saved edits", storageError);
    } finally {
      setHistoryLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!historyLoaded || typeof window === "undefined") {
      return;
    }
    if (history.length === 0) {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      return;
    }
    try {
      window.localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(history.slice(0, HISTORY_LIMIT)),
      );
    } catch (storageError) {
      console.warn("Failed to persist saved edits", storageError);
    }
  }, [history, historyLoaded]);

  const canSubmit = useMemo(
    () => Boolean(sourceFile && prompt.trim() && !loading),
    [sourceFile, prompt, loading],
  );

  const hasResettableValues = useMemo(
    () => Boolean(sourceFile || prompt.trim() || editedDataUrl),
    [sourceFile, prompt, editedDataUrl],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image")) {
      setError("Please choose an image file (PNG, JPG, or WEBP)");
      event.target.value = "";
      return;
    }

    setSourceFile(file);
    setError(null);
    setEditedDataUrl(null);

    const objectUrl = URL.createObjectURL(file);
    setSourcePreview((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      return objectUrl;
    });
  };

  const clearSourceImage = () => {
    setSourceFile(null);
    setSourcePreview((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetForm = () => {
    setPrompt("");
    setEditedDataUrl(null);
    setError(null);
    clearSourceImage();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sourceFile) {
      setError("Upload a thumbnail first");
      return;
    }
    if (!prompt.trim()) {
      setError("Write a prompt so Nano Banana knows what to change");
      return;
    }

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append("file", sourceFile);
    formData.append("prompt", prompt.trim());

    try {
      const response = await fetch("/api/edit", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        let message = `${response.status} ${response.statusText}`;
        try {
          const payload = await response.json();
          if (payload?.error) {
            message = payload.error;
          }
        } catch (parseError) {
          console.warn("Failed to parse error response", parseError);
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const dataUrl = await blobToDataUrl(blob);

      setEditedDataUrl(dataUrl);
      setHistory((previous) => {
        const candidate: HistoryItem = {
          id: crypto.randomUUID?.() ?? `${Date.now()}`,
          dataUrl,
          prompt: prompt.trim(),
          createdAt: Date.now(),
          version: versionCounterRef.current,
        };
        versionCounterRef.current += 1;
        const withoutDuplicate = previous.filter((item) => item.dataUrl !== dataUrl);
        return [candidate, ...withoutDuplicate].slice(0, HISTORY_LIMIT);
      });
    } catch (requestError) {
      console.error("Failed to edit thumbnail", requestError);
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Something went wrong while contacting Nano Banana";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleUseHistory = (item: HistoryItem) => {
    try {
      const file = dataUrlToFile(item.dataUrl, `${item.id}.png`);
      const previewUrl = URL.createObjectURL(file);
      setSourceFile(file);
      setSourcePreview((previous) => {
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        return previewUrl;
      });
      setEditedDataUrl(item.dataUrl);
      setPrompt(item.prompt);
      setError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (reuseError) {
      console.error("Unable to load history item", reuseError);
      setError("Could not reuse that saved version");
    }
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((previous) => previous.filter((item) => item.id !== id));
  };

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <header className={styles.hero}>
          <h1 className={styles.title}>Nano Banana Thumbnail Studio</h1>
          <p className={styles.subtitle}>
            Upload your YouTube thumbnail, describe the transformation, and Google&apos;s Nano Banana
            model will craft a fresh version in seconds.
          </p>
        </header>

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.formRow}>
            <label className={styles.label} htmlFor="thumbnail-input">
              1. Upload your thumbnail
            </label>
            <div className={styles.uploadZone}>
              {sourcePreview ? (
                <div className={styles.previewWrapper}>
                  <img
                    src={sourcePreview}
                    alt="Original thumbnail"
                    className={styles.previewImage}
                  />
                  <div className={styles.previewActions}>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => {
                        clearSourceImage();
                        setEditedDataUrl(null);
                      }}
                    >
                      Choose another image
                    </button>
                  </div>
                </div>
              ) : (
                <label className={styles.uploadPrompt} htmlFor="thumbnail-input">
                  <span className={styles.uploadTitle}>Drop or choose an image</span>
                  <span className={styles.uploadHint}>PNG, JPG, or WEBP up to 8MB</span>
                </label>
              )}
              <input
                ref={fileInputRef}
                id="thumbnail-input"
                type="file"
                accept="image/*"
                className={styles.hiddenInput}
                onChange={handleFileChange}
              />
            </div>
          </div>

          <div className={styles.formRow}>
            <label className={styles.label} htmlFor="prompt">
              2. Describe the edit
            </label>
            <textarea
              id="prompt"
              name="prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Example: brighten the subject, add a neon border, and boost contrast"
              className={styles.textArea}
              rows={4}
            />
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.actions}>
            <button type="submit" className={styles.primaryButton} disabled={!canSubmit}>
              {loading ? "Calling Nano Banana…" : "Generate edit"}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={resetForm}
              disabled={!hasResettableValues}
            >
              Reset form
            </button>
          </div>
        </form>

        <section className={styles.results} aria-live="polite">
          <div className={styles.previewGrid}>
            <article className={styles.card}>
              <header className={styles.cardHeader}>
                <h2>Original</h2>
                <span className={styles.cardTag}>Source</span>
              </header>
              <div className={styles.cardBody}>
                {sourcePreview ? (
                  <img
                    src={sourcePreview}
                    alt="Original thumbnail preview"
                    className={styles.cardImage}
                  />
                ) : (
                  <p className={styles.placeholder}>Upload a thumbnail to get started.</p>
                )}
              </div>
            </article>

            <article className={styles.card}>
              <header className={styles.cardHeader}>
                <h2>Edited</h2>
                <span className={styles.cardTag}>Nano Banana</span>
              </header>
              <div className={styles.cardBody}>
                {loading && <p className={styles.placeholder}>Generating your edit…</p>}
                {!loading && editedDataUrl && (
                  <>
                    <img
                      src={editedDataUrl}
                      alt="Edited thumbnail preview"
                      className={styles.cardImage}
                    />
                    <div className={styles.previewActions}>
                      <a
                        className={styles.secondaryButton}
                        href={editedDataUrl}
                        download="nano-banana-thumbnail.png"
                      >
                        Download edited image
                      </a>
                    </div>
                  </>
                )}
                {!loading && !editedDataUrl && (
                  <p className={styles.placeholder}>Run an edit to see the result here.</p>
                )}
              </div>
            </article>
          </div>
        </section>

        {history.length > 0 && (
          <section className={styles.history}>
            <div className={styles.historyHeader}>
              <h2>Saved versions</h2>
              <p>Select any edit to bring it back into the editor.</p>
            </div>
            <div className={styles.historyGrid}>
              {history.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={styles.historyTile}
                  onClick={() => handleUseHistory(item)}
                >
                  <span className={styles.historyDeleteWrapper}>
                    <button
                      type="button"
                      className={styles.historyDelete}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleDeleteHistory(item.id);
                      }}
                      aria-label="Remove saved version"
                    >
                      ×
                    </button>
                  </span>
                  <img src={item.dataUrl} alt="Saved thumbnail" />
                  <div className={styles.historyMeta}>
                    <div className={styles.historyMetaTop}>
                      <span className={styles.historyVersion}>Version {item.version}</span>
                      <time className={styles.historyTimestamp}>
                        {formatTimestamp(item.createdAt)}
                      </time>
                    </div>
                    <p className={styles.historyPrompt}>{item.prompt}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
