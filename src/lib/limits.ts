// Platform capacity. Raise these values in code to accept more signups.
export const MAX_USERS = 500;
export const MAX_BUSINESSES = 50;
export const MAX_FREE_TASKS = 35;
export const MAX_PAID_TASKS = 165;
export const BUSINESS_MONTHLY_DUE_PER_ACCOUNT = 50;
export const BUSINESS_COUNT_CHANGED_EVENT = "business-count-changed";

export type PremiumDuration = "lifetime" | "15d" | "1m" | "2m" | "6m";

export function premiumExpiry(duration: PremiumDuration, from = new Date()): string | null {
  if (duration === "lifetime") return null;
  const expiry = new Date(from);
  if (duration === "15d") expiry.setDate(expiry.getDate() + 15);
  if (duration === "1m") expiry.setMonth(expiry.getMonth() + 1);
  if (duration === "2m") expiry.setMonth(expiry.getMonth() + 2);
  if (duration === "6m") expiry.setMonth(expiry.getMonth() + 6);
  return expiry.toISOString();
}

export function isPremiumActive(
  user: { is_premium?: boolean | null; premium_expires_at?: string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (!user?.is_premium) return false;
  if (!user.premium_expires_at) return true;
  const expiry = new Date(user.premium_expires_at).getTime();
  return Number.isFinite(expiry) && expiry > now;
}

export type BusinessPackagePurchase = {
  business_username: string | null;
  amount: number | string | null;
};

export function calculateBusinessPackageDue(amount: number | string | null): number {
  const a = Math.max(0, Number(amount) || 0);
  if (a < 500) return 75;
  if (a < 2_000) return 100;
  if (a < 10_000) return 199;
  if (a < 18_000) return 499;
  if (a <= 30_000) return 750;
  return 1_499;
}

export function calculateBusinessMonthlyDue(
  businessUsernames: readonly string[],
  purchases: readonly BusinessPackagePurchase[],
): number {
  const byBiz = new Map<string, number>();
  for (const p of purchases) {
    if (!p.business_username) continue;
    byBiz.set(p.business_username, (byBiz.get(p.business_username) ?? 0) + calculateBusinessPackageDue(p.amount));
  }
  return businessUsernames.reduce(
    (total, u) => total + (byBiz.get(u) ?? BUSINESS_MONTHLY_DUE_PER_ACCOUNT),
    0,
  );
}

import { supabase } from "@/lib/supabase";

export async function countRows(table: "app_users" | "businesses"): Promise<number> {
  const { count } = await supabase.from(table).select("*", { count: "exact", head: true });
  return count ?? 0;
}

export const CLOSED_MESSAGE =
  "Platform is currently not accepting new signups. All seats are filled — please check back later.";

