import { supabase } from "@/lib/supabase";

// Short cache for public settings shown on screen (UPI ID, WhatsApp number, carousel, limits).
// Never used for balances, credits, maintenance or security checks. Kept in the open tab and in
// the browser's session storage, so moving between pages does not download the same settings again.
const TTL_MS = 10 * 60 * 1000;
const STORE_KEY = "dwc_public_settings";
type Entry = { has: boolean; value: unknown; at: number };
const cache = new Map<string, Entry>();
let restored = false;

function restore() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, Entry>;
    for (const [key, entry] of Object.entries(saved ?? {})) {
      if (entry && typeof entry.at === "number" && typeof entry.has === "boolean" && !cache.has(key)) cache.set(key, entry);
    }
  } catch {
    // Unreadable or blocked storage: the in-memory cache still works.
  }
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    // Storage full or blocked: the in-memory cache still works.
  }
}

export async function getPublicSettings(keys: string[]): Promise<{ key: string; value: any }[]> {
  restore();
  const now = Date.now();
  const missing = keys.filter((k) => { const c = cache.get(k); return !c || c.at > now || now - c.at > TTL_MS; });
  if (missing.length) {
    const { data, error } = await supabase.from("settings").select("key,value").in("key", missing);
    if (!error) {
      const found = new Map((data ?? []).map((r: any) => [r.key, r.value]));
      for (const k of missing) cache.set(k, { has: found.has(k), value: found.get(k), at: now });
      persist();
    }
    // On a failed read, fall through and use any older saved value rather than showing nothing.
  }
  return keys.filter((k) => cache.get(k)?.has === true).map((k) => ({ key: k, value: cache.get(k)!.value }));
}
