import { supabase } from "@/lib/supabase";

export type ReferralMatch = { kind: "user"; username: string } | { kind: "admin"; code: string };

/**
 * Signup is referral-only. A code is valid when it belongs to an active earner or is the
 * current admin code (checked by dwc_check_referral; the admin code itself is never readable).
 * The database trigger in supabase/updates/referral-video.sql is what actually enforces it.
 */
export async function resolveReferral(input: string): Promise<ReferralMatch | null> {
  const code = input.trim().toUpperCase();
  if (!code) return null;
  const { data } = await supabase.from("app_users").select("username,washed_out_at").eq("referral_code", code).maybeSingle();
  if (data && !(data as any).washed_out_at) return { kind: "user", username: String((data as any).username) };
  const { data: kind, error } = await supabase.rpc("dwc_check_referral" as any, { p_code: code } as any);
  if (!error && kind === "admin") return { kind: "admin", code };
  return null;
}

/** Extra insert fields for the new account row. */
export function referralInsertFields(match: ReferralMatch): Record<string, string | null> {
  return match.kind === "user" ? { referred_by: match.username } : { referred_by: null, admin_ref_code: match.code };
}
