import type { AttachedDocument, AttachedImage } from "../types";
import { processImageFile } from "./imageUtils";

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "json",
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "css",
  "scss",
  "html",
  "htm",
  "xml",
  "svg",
  "csv",
  "tsv",
  "sql",
  "yaml",
  "yml",
  "toml",
  "ini",
  "env",
  "sh",
  "bash",
  "log",
  "java",
  "kt",
  "go",
  "rs",
  "c",
  "cpp",
  "h",
  "hpp",
  "php",
  "rb",
]);

const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_TEXT_CHARS = 120_000;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export type ProcessedUpload =
  | { kind: "image"; image: AttachedImage; name: string }
  | { kind: "document"; document: AttachedDocument };

export async function processDroppedOrPickedFile(
  file: File
): Promise<ProcessedUpload> {
  const name = file.name || "attachment";
  const lowerName = name.toLowerCase();
  const ext = lowerName.includes(".") ? lowerName.split(".").pop() || "" : "";

  if (file.type.startsWith("image/")) {
    const image = await processImageFile(file);
    return { kind: "image", image, name };
  }

  if (file.type === "application/pdf" || ext === "pdf") {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error("PDF file is too large (max 8 MB).");
    }
    const base64 = await readFileAsBase64(file);
    return {
      kind: "document",
      document: {
        name,
        mimeType: "application/pdf",
        data: base64,
        kind: "pdf",
        sizeBytes: file.size,
      },
    };
  }

  const isTextLike =
    file.type.startsWith("text/") ||
    file.type === "application/json" ||
    file.type === "application/javascript" ||
    file.type === "application/xml" ||
    TEXT_EXTENSIONS.has(ext);

  if (isTextLike) {
    const rawText = await file.text();
    const clipped = rawText.slice(0, MAX_TEXT_CHARS);
    return {
      kind: "document",
      document: {
        name,
        mimeType: file.type || "text/plain",
        data: clipped,
        kind: "text",
        sizeBytes: file.size,
      },
    };
  }

  throw new Error(
    `Unsupported file type (${file.type || ext || "unknown"}). Please attach an image, PDF, or text/code file.`
  );
}
