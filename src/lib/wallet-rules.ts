export const TOPUP_HOLD_SETTING = "sponsored_topup_hold_days";
export const DEFAULT_TOPUP_HOLD_DAYS = 30;

export type WalletRow = { amount: number | string | null; type: string | null; created_at: string };

export function topupHoldDays(value: unknown): number {
  if (value === null || value === undefined || value === "") return DEFAULT_TOPUP_HOLD_DAYS;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 ? days : DEFAULT_TOPUP_HOLD_DAYS;
}

/**
 * Top-ups below the sponsored minimum stay locked forever; a qualifying top-up
 * is locked until its hold days pass. Spending (negative entries other than
 * withdrawals) uses locked top-up money first. Task earnings stay withdrawable.
 */
export function withdrawableBalance(wallet: number, history: WalletRow[], minimum: number | null, holdDays: number, now = Date.now()) {
  const balance = Number.isFinite(wallet) && wallet > 0 ? wallet : 0;
  let pool = 0;
  let spent = 0;
  for (const row of history) {
    const amount = Number(row.amount);
    if (!Number.isFinite(amount)) continue;
    const type = String(row.type ?? "");
    if (type === "topup_approved" && amount > 0) {
      const qualifies = minimum !== null && amount >= minimum;
      const releaseAt = Date.parse(row.created_at) + holdDays * 86400000;
      if (!qualifies || !Number.isFinite(releaseAt) || releaseAt > now) pool += amount;
    } else if (amount < 0 && !type.startsWith("withdraw")) spent += -amount;
  }
  const locked = Math.min(balance, Math.max(0, pool - spent));
  return { locked: Math.round(locked * 100) / 100, withdrawable: Math.round((balance - locked) * 100) / 100 };
}

