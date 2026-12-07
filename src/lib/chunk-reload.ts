const RELOAD_MARKER_KEY = "dwc_chunk_reload_at";
const RELOAD_RETRY_AFTER_MS = 60_000;
const CLEAR_MARKER_AFTER_MS = 15_000;

let installed = false;
let reloadRequested = false;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /chunkloaderror/i,
];

function errorMessage(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return typeof error === "string" ? error : "";
}

export function isChunkLoadError(error: unknown): boolean {
  const message = errorMessage(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/** Reload once for a stale deployment chunk; never touches localStorage. */
export function recoverFromChunkError(error: unknown): boolean {
  if (typeof window === "undefined" || !isChunkLoadError(error)) return false;
  if (reloadRequested) return true;

  const now = Date.now();
  try {
    const previous = window.sessionStorage.getItem(RELOAD_MARKER_KEY);
    const previousTime = previous === null ? Number.NaN : Number(previous);
    if (
      Number.isFinite(previousTime) &&
      now - previousTime >= 0 &&
      now - previousTime < RELOAD_RETRY_AFTER_MS
    ) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_MARKER_KEY, String(now));
  } catch {
    // The in-memory flag still prevents a reload loop if storage is unavailable.
  }

  reloadRequested = true;
  window.location.reload();
  return true;
}

export function installChunkReloadHandler(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("vite:preloadError", (event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (recoverFromChunkError(payload)) event.preventDefault();
  });
  window.addEventListener("error", (event) => {
    recoverFromChunkError(event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    recoverFromChunkError(event.reason);
  });
}

/** Allow the same protection again after the reloaded app has stayed healthy. */
export function markChunkReloadComplete(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const timer = window.setTimeout(() => {
    try {
      window.sessionStorage.removeItem(RELOAD_MARKER_KEY);
    } catch {
      // Storage can be unavailable in strict privacy modes; no action is needed.
    }
  }, CLEAR_MARKER_AFTER_MS);
  return () => window.clearTimeout(timer);
}
