import { supabase } from "@/lib/supabase";

// Short in-memory cache for public settings shown on screen (UPI ID, WhatsApp number, carousel).
// Never used for balances, credits or security checks. Lives only in the open tab.
const TTL_MS = 3 * 60 * 1000;
const cache = new Map<string, { value: unknown; at: number }>();

export async function getPublicSettings(keys: string[]): Promise<{ key: string; value: any }[]> {
  const now = Date.now();
  const missing = keys.filter((k) => { const c = cache.get(k); return !c || now - c.at > TTL_MS; });
  if (missing.length) {
    const { data, error } = await supabase.from("settings").select("key,value").in("key", missing);
    if (!error) {
      const found = new Map((data ?? []).map((r: any) => [r.key, r.value]));
      for (const k of missing) cache.set(k, { value: found.has(k) ? found.get(k) : undefined, at: now });
    } else {
      return (data ?? []) as any[];
    }
  }
  return keys.filter((k) => cache.get(k)?.value !== undefined).map((k) => ({ key: k, value: cache.get(k)!.value }));
}
