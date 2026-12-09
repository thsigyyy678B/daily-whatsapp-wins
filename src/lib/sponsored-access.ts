export const SPONSORED_UNLOCK_SETTING = "sponsored_unlock_min_topup";

export function isSponsoredActive(user: { can_sponsored?: boolean | null; sponsored_expires_at?: string | null } | null | undefined, now = Date.now()): boolean {
  if (!user || user.can_sponsored === false) return false;
  if (!user.sponsored_expires_at) return true;
  const expiry = Date.parse(user.sponsored_expires_at);
  return Number.isFinite(expiry) && expiry > now;
}

export function sponsoredUnlockMinimum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && Math.abs(Math.round(amount * 100) - amount * 100) < 0.0000001 ? amount : null;
}

export function sponsoredExpiryFromDate(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function sponsoredDateValue(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
