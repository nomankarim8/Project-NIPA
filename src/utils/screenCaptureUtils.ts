import type { AttachedImage } from "../types";
import { captureVideoFrame } from "./imageUtils";

export async function captureSingleScreenFrame(): Promise<AttachedImage> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("Screen capture is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 1, max: 5 } },
    audio: false,
  });

  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error("Timed out waiting for screen frame."));
      }, 4000);

      video.onloadedmetadata = async () => {
        try {
          await video.play();
          window.setTimeout(() => {
            window.clearTimeout(timeout);
            resolve();
          }, 120);
        } catch (err) {
          window.clearTimeout(timeout);
          reject(err);
        }
      };

      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("Could not read screen stream."));
      };
    });

    const captured = captureVideoFrame(video);
    video.srcObject = null;
    return captured;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}
