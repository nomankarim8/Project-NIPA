import jsQR from "jsqr";
import type { AttachedImage, SnapDetectionResult } from "../types";

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export async function detectImageSmartHints(
  image: AttachedImage
): Promise<SnapDetectionResult> {
  const dataUrl = `data:${image.mimeType};base64,${image.data}`;
  const img = new Image();

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not inspect snap image"));
    img.src = dataUrl;
  });

  // 1. Try native BarcodeDetector for QR codes when supported
  try {
    const DetectorCtor = (window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
    }).BarcodeDetector;
    if (DetectorCtor) {
      const detector = new DetectorCtor({ formats: ["qr_code"] });
      const results = await detector.detect(img);
      const qrVal = results.find((r) => typeof r.rawValue === "string" && r.rawValue.trim())
        ?.rawValue?.trim();
      if (qrVal) {
        return {
          qrText: qrVal.slice(0, 500),
          qrUrl: isSafeHttpUrl(qrVal) ? qrVal : undefined,
          suggestedTag: "qr",
        };
      }
    }
  } catch {
    // Fallback to jsQR
  }

  // 2. Fallback to jsQR canvas pixel decode
  try {
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imageData.data, w, h, { inversionAttempts: "attemptBoth" });
      if (code?.data?.trim()) {
        const val = code.data.trim();
        return {
          qrText: val.slice(0, 500),
          qrUrl: isSafeHttpUrl(val) ? val : undefined,
          suggestedTag: "qr",
        };
      }
    }
  } catch {
    // Ignore decode errors
  }

  return {};
}

export function classifyTextSnippet(text: string): SnapDetectionResult["suggestedTag"] {
  const sample = text.trim();
  if (!sample) return undefined;

  if (
    /(Error:|TypeError:|ReferenceError:|SyntaxError:|Exception|Traceback|at\s+\S+:\d+)/i.test(
      sample
    )
  ) {
    return "error";
  }
  if (
    /(total|subtotal|receipt|invoice|bdt|taka|৳|\$\s*\d|\btk\b)/i.test(sample) &&
    /\d/.test(sample)
  ) {
    return "receipt";
  }
  if (
    /[√∫∑π=]|(\b(solve|derivative|integral|equation|matrix)\b)/i.test(sample) &&
    /\d|[xXyYzZ]/.test(sample)
  ) {
    return "math";
  }
  if (/(import\s+|export\s+|function\s+|const\s+|class\s+|<\w+>)/i.test(sample)) {
    return "code";
  }
  return undefined;
}

export async function readClipboardPayload(): Promise<
  | { kind: "image"; file: File }
  | { kind: "text"; text: string; suggestedTag?: SnapDetectionResult["suggestedTag"] }
  | null
> {
  if (typeof navigator === "undefined" || !navigator.clipboard) {
    throw new Error("Clipboard API is unavailable in this browser.");
  }

  // Try rich clipboard read first (images + text)
  if (typeof navigator.clipboard.read === "function") {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => /^image\/(png|jpeg|jpg|webp)$/i.test(t));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split("/")[1] || "png";
          const file = new File([blob], `clipboard-snap.${ext}`, { type: imageType });
          return { kind: "image", file };
        }
      }
    } catch {
      // Fallback to readText
    }
  }

  if (typeof navigator.clipboard.readText === "function") {
    const text = (await navigator.clipboard.readText()).trim();
    if (text) {
      return {
        kind: "text",
        text: text.slice(0, 12000),
        suggestedTag: classifyTextSnippet(text),
      };
    }
  }

  return null;
}
