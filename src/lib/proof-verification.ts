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
  if (!Number.isInteger(input.scannedViews) || input.scannedViews < input.requiredViews) {
    return { approved: false, reason: `Your task is rejected because screenshot views were ${input.scannedViews}, required ${input.requiredViews}.` };
  }
  if (!Number.isInteger(input.enteredViews) || input.enteredViews < input.requiredViews) {
    return { approved: false, reason: `Your task is rejected because view count was ${input.enteredViews}, required ${input.requiredViews}.` };
  }
  return { approved: true, reason: null };
}

/** Accept only an unambiguous count line, never an arbitrary number in poster text. */
export function extractStatusViews(text: string): number | null {
  const counts = new Set<number>();
  for (const line of text.split(/\n+/)) {
    const match = line.trim().match(/^(?:(👁\uFE0F?)|[oO0@©®•·.:*°]{1,2}(?=\s))?\s*(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})\s*(views?|vw)?\.?$/i);
    if (!match?.[2]) continue;
    const digits = match[2].replace(/,/g, "");
    // Unlabelled five-digit chunks can be poster contact numbers, not views.
    if (digits.length >= 5 && !match[1] && !match[3]) continue;
    counts.add(Number(digits));
  }
  return counts.size === 1 ? [...counts][0] ?? null : null;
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

function scanCanvas(image: ImageBitmap | HTMLImageElement, inverted: boolean, bottomFraction: number): HTMLCanvasElement {
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new Error("Invalid screenshot dimensions");

  // Start with the footer's bottom-left 15%; expand for enlarged screenshots.
  const sourceX = 0;
  const sourceY = Math.floor(height * (1 - bottomFraction));
  const sourceWidth = Math.max(1, Math.floor(width * 0.55));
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
    // Linear stretching preserves faint digit loops instead of clipping them away.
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
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng", 1, {
        logger: (message: { status?: string; progress?: number }) => {
          if (message.status === "recognizing text") onProgress?.("Reading the views count…", 0.45 + (message.progress ?? 0) * 0.45);
        },
    });
    try {
      await worker.setParameters({ tessedit_char_whitelist: "0123456789, viewsVIEWvw" });
      // Collect readings across every crop; accept a count only when it is
      // confirmed twice or read once with high confidence, and never when
      // different counts disagree (avoids guessing from poster text).
      const readings: { views: number; confidence: number }[] = [];
      for (const bottomFraction of [0.15, 0.2, 0.3]) {
        for (const inverted of [false, true]) {
          const canvas = scanCanvas(image, inverted, bottomFraction);
          canvases.push(canvas);
          onProgress?.(inverted ? "Confirming the screenshot count…" : "Checking status screenshot…", inverted ? 0.45 : 0.1);
          const result = await worker.recognize(canvas);
          const views = extractStatusViews(result.data.text);
          if (views !== null && result.data.confidence >= 45) readings.push({ views, confidence: result.data.confidence });
        }
        const distinct = new Set(readings.map((r) => r.views));
        if (distinct.size > 1) return null;
        const first = readings[0];
        if (first && (readings.length >= 2 || first.confidence >= 80)) {
          onProgress?.("Screenshot read successfully", 1);
          return first.views;
        }
      }
      return null;
    } finally {
      await worker.terminate();
    }
  } finally {
    if ("close" in image && typeof image.close === "function") image.close();
    for (const canvas of canvases) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
}

