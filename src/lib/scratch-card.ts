// Scratch card rules shared by the Bonus tab and Admin. Cards are issued and rewards are
// decided only by the database (supabase/updates/scratch-cards.sql); this file is display only.
export const SCRATCH_SETTING = "scratch_card_config";
export const SCRATCH_FIRST_MIN = 100;
export const SCRATCH_REPEAT_MIN = 1000;
export const SCRATCH_HISTORY_DAYS = 15;

export type ScratchReward = "cashback" | "gift";
export type ScratchConfig = {
  enabled: boolean;
  first_type: ScratchReward;
  first_amount: number;
  repeat_type: ScratchReward;
  repeat_amount: number;
};

function reward(value: unknown): ScratchReward {
  return value === "gift" ? "gift" : "cashback";
}

function amount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function scratchConfig(value: unknown): ScratchConfig {
  let raw: any = value;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: o.enabled === true || o.enabled === "true",
    first_type: reward(o.first_type),
    first_amount: amount(o.first_amount),
    repeat_type: reward(o.repeat_type),
    repeat_amount: amount(o.repeat_amount),
  };
}

export function scratchHistoryCutoff(now = Date.now()): string {
  return new Date(now - SCRATCH_HISTORY_DAYS * 86400000).toISOString();
}
