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

const COUNT_TOKEN = /^(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})$/;
const VIEWS_WORD = /^v[a-z]{0,5}$/i;

/**
 * Reads one footer line such as "👁 55", "@ 55 ® ©" or "> 107 vews @".
 * WhatsApp icons around the pill are tolerated; any real word, a second number,
 * prices, times or phone formats reject the whole line (poster text).
 */
function parseCountLine(line: string): number | null {
  let count: string | null = null;
  let labelled = false;
  let eye = false;
  let hasFooterAction = false;
  for (const rawToken of line.trim().split(/\s+/)) {
    if (!rawToken) continue;
    if (/👁/u.test(rawToken)) eye = true;
    const token = rawToken.replace(/👁\uFE0F?/gu, "");
    const core = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!core) continue; // icon or button symbol
    const glued = core.match(/^(\d{1,7})(v[a-z]{0,5})$/i);
    const number = COUNT_TOKEN.test(core) ? core : glued?.[1] ?? null;
    if (number) {
      // Prices, percentages, times, dates and +country codes are never view counts.
      if (count !== null || /[%₹$/:+#\-]/.test(token)) return null;
      count = number;
      if (glued) labelled = true;
      continue;
    }
    if (VIEWS_WORD.test(core)) { labelled = true; continue; }
    if (/^(boost|share|forward|status|promote)$/i.test(core)) { hasFooterAction = true; continue; }
    if (/^[a-z]$/i.test(core)) continue; // eye icon misread as a single letter
    return null;
  }
  if (count === null) return null;
  // Ignore adjacent WhatsApp actions only beside an identified views pill.
  if (hasFooterAction && !labelled && !eye) return null;
  const digits = count.replace(/,/g, "");
  // Unlabelled five-digit chunks can be poster contact numbers, not views.
  if (digits.length >= 5 && !labelled && !eye) return null;
  return Number(digits);
}

/**
 * Accept only an unambiguous count line, never an arbitrary number in poster text.
 * When the entered count appears as a valid count line it is preferred.
 */
export function extractStatusViews(text: string, enteredViews?: number): number | null {
  const counts = new Set<number>();
  for (const line of text.split(/\n+/)) {
    const value = parseCountLine(line);
    if (value !== null) counts.add(value);
  }
  if (enteredViews !== undefined && counts.has(enteredViews)) return enteredViews;
  return counts.size === 1 ? [...counts][0] ?? null : null;
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file); } catch { /* fall back to <img> decoding */ }
  }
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

function scanCanvas(image: ImageBitmap | HTMLImageElement, mode: "normal" | "inverted" | "binary", bottomFraction: number): HTMLCanvasElement {
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new Error("Invalid screenshot dimensions");

  // Scan the full footer width (views can sit left or centre); expand for enlarged screenshots.
  const sourceX = 0;
  const sourceY = Math.floor(height * (1 - bottomFraction));
  const sourceWidth = Math.max(1, width);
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
    if (mode === "inverted") grey = 255 - grey;
    pixels.data[i] = grey;
    pixels.data[i + 1] = grey;
    pixels.data[i + 2] = grey;
  }
  if (mode === "binary") {
    // Mean threshold, then make the text dark on a light background.
    let sum = 0;
    for (let i = 0; i < pixels.data.length; i += 4) sum += pixels.data[i]!;
    const mean = sum / (pixels.data.length / 4);
    let dark = 0;
    for (let i = 0; i < pixels.data.length; i += 4) if (pixels.data[i]! < mean) dark += 1;
    const invert = dark > pixels.data.length / 8;
    for (let i = 0; i < pixels.data.length; i += 4) {
      let v = pixels.data[i]! < mean ? 0 : 255;
      if (invert) v = 255 - v;
      pixels.data[i] = v;
      pixels.data[i + 1] = v;
      pixels.data[i + 2] = v;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/**
 * Reads the screenshot locally. The File, bitmap and canvases are never uploaded,
 * persisted or converted into a permanent URL.
 */
export async function readStatusViews(
  file: File,
  onProgress?: (message: string, progress: number) => void,
  expected?: { enteredViews: number; requiredViews: number },
): Promise<number | null> {
  const imageLike = file.type.startsWith("image/") || /\.(png|jpe?g|webp|heic|heif|gif|bmp)$/i.test(file.name) || file.type === "" || file.type === "application/octet-stream";
  if (!imageLike || file.size <= 0 || file.size > 20 * 1024 * 1024) return null;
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
      // No character whitelist: forcing icons into digits produced false counts.
      await worker.setParameters({ tessedit_pageseg_mode: "6" } as never);
      const readings: { views: number; confidence: number }[] = [];
      const fractions = [0.15, 0.22, 0.3, 0.4, 0.5];
      for (const [index, bottomFraction] of fractions.entries()) {
        for (const mode of ["normal", "inverted", "binary"] as const) {
          const canvas = scanCanvas(image, mode, bottomFraction);
          canvases.push(canvas);
          onProgress?.(mode !== "normal" ? "Confirming the screenshot count…" : "Checking status screenshot…", 0.1 + (index / fractions.length) * 0.8);
          const result = await worker.recognize(canvas);
          const views = extractStatusViews(result.data.text, expected?.enteredViews);
          if (views === null || result.data.confidence < 30) continue;
          // The entered count found on a clean count line is a confident match.
          if (expected && views === expected.enteredViews) {
            onProgress?.("Screenshot read successfully", 1);
            return views;
          }
          if (result.data.confidence >= 45) readings.push({ views, confidence: result.data.confidence });
        }
        const distinct = new Set(readings.map((r) => r.views));
        const first = readings[0];
        if (first && distinct.size === 1 && readings.length >= 2 && (!expected || first.views >= expected.requiredViews)) {
          onProgress?.("Screenshot read successfully", 1);
          return first.views;
        }
      }
      return pickReading(readings, expected?.requiredViews);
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

/** Choose a count across all crops; a count below target needs unanimous, repeated evidence. */
export function pickReading(readings: { views: number; confidence: number }[], requiredViews?: number): number | null {
  if (readings.length === 0) return null;
  const tally = new Map<number, { count: number; best: number }>();
  for (const r of readings) {
    const entry = tally.get(r.views) ?? { count: 0, best: 0 };
    entry.count += 1;
    entry.best = Math.max(entry.best, r.confidence);
    tally.set(r.views, entry);
  }
  const ranked = [...tally.entries()].sort((x, y) => y[1].count - x[1].count);
  const top = ranked[0];
  if (!top) return null;
  const [views, { count, best }] = top;
  if (ranked[1] && ranked[1][1].count === count) return null;
  if (count < 2 && !(tally.size === 1 && best >= 80)) return null;
  if (requiredViews !== undefined && views < requiredViews && (tally.size > 1 || count < 2)) return null;
  return views;
}

