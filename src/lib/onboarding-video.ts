// Display-side helpers for the mandatory signup video. The static site can only gate
// the checkbox in the browser; referral-only signup is enforced by the database.
export const VIDEO_URL_SETTING = "onboarding_video_url";
export const VIDEO_SECONDS_SETTING = "onboarding_video_seconds";
export const VIDEO_UNLOCK_RATIO = 0.95;

/** Extracts the 11-character video id from any common YouTube link, or null. */
export function youtubeId(url: unknown): string | null {
  const raw = String(url ?? "").trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/);
  return match?.[1] ?? null;
}

/** Admin enters minutes and seconds; stored as whole seconds. */
export function videoSeconds(minutes: unknown, seconds: unknown): number {
  const m = Math.max(0, Math.floor(Number(minutes) || 0));
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return m * 60 + s;
}

export function splitVideoSeconds(total: unknown): { minutes: number; seconds: number } {
  const t = Math.max(0, Math.floor(Number(total) || 0));
  return { minutes: Math.floor(t / 60), seconds: t % 60 };
}

/**
 * Seconds of real playback needed before the agreement box unlocks: 95% of the
 * admin-set time, never more than 95% of the real video length. Null while unknown.
 */
export function videoUnlockSeconds(adminSeconds: unknown, actualSeconds?: number): number | null {
  const admin = Math.max(0, Number(adminSeconds) || 0);
  const actual = Math.max(0, Number(actualSeconds) || 0);
  let base = admin > 0 ? admin : actual;
  if (actual > 0 && base > actual) base = actual;
  if (base <= 0) return null;
  return Math.ceil(base * VIDEO_UNLOCK_RATIO);
}
