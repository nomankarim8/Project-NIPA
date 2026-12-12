import type { AttachedImage } from "../types";

function renderScaledJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge: number,
  quality: number
): string {
  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight, 1));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

function buildAttachedFromSource(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): AttachedImage {
  const fullDataUrl = renderScaledJpeg(source, srcWidth, srcHeight, 1024, 0.84);
  let thumbUrl = renderScaledJpeg(source, srcWidth, srcHeight, 220, 0.65);
  if (thumbUrl.length > 55000) {
    thumbUrl = renderScaledJpeg(source, srcWidth, srcHeight, 140, 0.5);
  }
  const base64 = fullDataUrl.split(",")[1] || "";
  return {
    data: base64,
    mimeType: "image/jpeg",
    thumbUrl,
  };
}

export function captureVideoFrame(video: HTMLVideoElement): AttachedImage {
  const w = video.videoWidth || 640;
  const h = video.videoHeight || 480;
  return buildAttachedFromSource(video, w, h);
}

export function processImageFile(file: File): Promise<AttachedImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const result = buildAttachedFromSource(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height
        );
        URL.revokeObjectURL(objectUrl);
        resolve(result);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read the selected image file."));
    };
    img.src = objectUrl;
  });
}
