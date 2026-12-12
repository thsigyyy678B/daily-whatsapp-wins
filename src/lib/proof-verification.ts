export const REUPLOAD_SCREENSHOT_MESSAGE = "Please re-upload your screenshot";

export type ProofVerdict = {
  approved: boolean;
  reason: string | null;
};

export function proofVerdict(input: {
  assignedAt: string;
  submittedAt?: Date;
  enteredViews: number;
  scannedViews: number;
  requiredViews: number;
}): ProofVerdict {
  const elapsed = ((input.submittedAt ?? new Date()).getTime() - new Date(input.assignedAt).getTime()) / 3600000;
  if (!Number.isFinite(elapsed) || elapsed < 18) {
    return { approved: false, reason: "Your task is rejected because task time issue -24 (submitted before 18 hours)." };
  }
  if (elapsed > 24) {
    return { approved: false, reason: "Your task is rejected because task overtime 24+." };
  }
  if (input.scannedViews !== input.enteredViews) {
    return { approved: false, reason: `Your task is rejected because screenshot views (${input.scannedViews}) do not match the entered views (${input.enteredViews}).` };
  }
  if (input.enteredViews < input.requiredViews) {
    return { approved: false, reason: `Your task is rejected because view count was ${input.enteredViews}, required ${input.requiredViews}.` };
  }
  return { approved: true, reason: null };
}

/** Prefer a number explicitly labelled as views; WhatsApp also shows only the number beside the eye icon. */
export function extractStatusViews(text: string): number | null {
  const normalised = text.replace(/[Oo]/g, "0").replace(/[|]/g, "1");
  const labelled = [...normalised.matchAll(/(\d[\d,]{0,8})\s*(?:views?|vw)\b/gi)];
  const labelledValue = labelled.length ? Number(labelled[labelled.length - 1]?.[1]?.replace(/,/g, "")) : Number.NaN;
  if (Number.isInteger(labelledValue) && labelledValue >= 0) return labelledValue;

  const lines = normalised.split(/\n+/).reverse();
  for (const line of lines) {
    if (/\d\s*[:.]\s*\d|hours?\s+ago|minutes?\s+ago|today|yesterday/i.test(line)) continue;
    const matches = [...line.matchAll(/(?<![\d,.])\d{1,7}(?![\d,.])/g)];
    if (!matches.length) continue;
    const value = Number(matches[matches.length - 1]?.[0]);
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return null;
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Unreadable image"));
      image.src = url;
    });
  } finally {
    // The object URL is revoked after the image load/error event has fired.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function scanCanvas(image: ImageBitmap | HTMLImageElement, inverted: boolean): HTMLCanvasElement {
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new Error("Invalid screenshot dimensions");

  // WhatsApp places the eye/view pill at bottom-left. Discarding the top 55%
  // avoids names, timestamps and advertising text while retaining tall and wide screenshots.
  const sourceX = 0;
  const sourceY = Math.floor(height * 0.55);
  const sourceWidth = Math.max(1, Math.floor(width * 0.78));
  const sourceHeight = Math.max(1, height - sourceY);
  const targetWidth = Math.min(1400, Math.max(700, sourceWidth * 2));
  const scale = targetWidth / sourceWidth;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(targetWidth);
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  let min = 255;
  let max = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grey = Math.round(pixels.data[i]! * 0.299 + pixels.data[i + 1]! * 0.587 + pixels.data[i + 2]! * 0.114);
    pixels.data[i] = grey;
    pixels.data[i + 1] = grey;
    pixels.data[i + 2] = grey;
    min = Math.min(min, grey);
    max = Math.max(max, grey);
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < pixels.data.length; i += 4) {
    let grey = ((pixels.data[i]! - min) / range) * 255;
    // Gentle contrast stretching preserves anti-aliased digits on both light and dark status backgrounds.
    grey = Math.max(0, Math.min(255, (grey - 128) * 1.35 + 128));
    if (inverted) grey = 255 - grey;
    pixels.data[i] = grey;
    pixels.data[i + 1] = grey;
    pixels.data[i + 2] = grey;
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/**
 * Reads the screenshot locally. The File, bitmap and canvases are never uploaded,
 * persisted or converted into a permanent URL.
 */
export async function readStatusViews(file: File, onProgress?: (message: string, progress: number) => void): Promise<number | null> {
  if (!file.type.startsWith("image/") || file.size <= 0 || file.size > 20 * 1024 * 1024) return null;
  const image = await loadImage(file);
  const canvases: HTMLCanvasElement[] = [];
  try {
    const { recognize } = await import("tesseract.js");
    for (const inverted of [false, true]) {
      const canvas = scanCanvas(image, inverted);
      canvases.push(canvas);
      onProgress?.(inverted ? "Improving screenshot contrast…" : "Checking status screenshot…", inverted ? 0.45 : 0.1);
      const result = await recognize(canvas, "eng", {
        logger: (message: { status?: string; progress?: number }) => {
          if (message.status === "recognizing text") onProgress?.("Reading the views count…", 0.45 + (message.progress ?? 0) * 0.45);
        },
      });
      const views = extractStatusViews(result.data.text);
      if (views !== null) {
        onProgress?.("Screenshot read successfully", 1);
        return views;
      }
    }
    return null;
  } finally {
    if ("close" in image && typeof image.close === "function") image.close();
    for (const canvas of canvases) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
}
