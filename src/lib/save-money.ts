// Shared Save Money Club rules so the earner dashboard and the admin screens agree.
export const MAX_SMC_CRITERIA = 25;

export type SmcCriteriaType = "referrals" | "topup" | "free_tasks" | "sponsored_tasks";
export type SmcRewardType =
  | "unlock_free"
  | "unlock_sponsored"
  | "unlock_free_district"
  | "unlock_sponsored_district"
  | "custom"
  | "wallet_bonus"
  | "upi2_bonus";

export type SmcCriterion = {
  id: string;
  position: number;
  name: string;
  criteria_type: SmcCriteriaType;
  criteria_value: number;
  reward_type: SmcRewardType;
  reward_amount: number;
  reward_text: string | null;
};

export const CRITERIA_LABELS: Record<SmcCriteriaType, string> = {
  referrals: "Refer persons",
  topup: "Top up wallet (₹)",
  free_tasks: "Complete free tasks",
  sponsored_tasks: "Complete sponsored (paid) tasks",
};

export const REWARD_LABELS: Record<SmcRewardType, string> = {
  unlock_free: "Unlock free tasks",
  unlock_sponsored: "Unlock sponsored tasks",
  unlock_free_district: "Access free district tasks",
  unlock_sponsored_district: "Access paid district tasks",
  custom: "Custom reward (type it)",
  wallet_bonus: "₹ bonus in wallet",
  upi2_bonus: "₹ bonus income to 2nd UPI ID",
};

/** Unlock rewards that only one level may give. */
export const ONCE_ONLY_REWARDS: SmcRewardType[] = ["unlock_free", "unlock_sponsored", "unlock_free_district", "unlock_sponsored_district"];

export function criterionGoal(c: Pick<SmcCriterion, "criteria_type" | "criteria_value">): string {
  const v = Number(c.criteria_value);
  if (c.criteria_type === "referrals") return `Refer ${v} person${v === 1 ? "" : "s"}`;
  if (c.criteria_type === "topup") return `Top up ₹${v.toLocaleString("en-IN")} in wallet`;
  if (c.criteria_type === "free_tasks") return `Complete ${v} free task${v === 1 ? "" : "s"}`;
  return `Complete ${v} sponsored task${v === 1 ? "" : "s"}`;
}

export function rewardText(c: Pick<SmcCriterion, "reward_type" | "reward_amount" | "reward_text">): string {
  if (c.reward_type === "custom") return String(c.reward_text ?? "").trim() || "Reward";
  if (c.reward_type === "wallet_bonus") return `₹${Number(c.reward_amount)} bonus in wallet`;
  if (c.reward_type === "upi2_bonus") return `₹${Number(c.reward_amount)} bonus income to your 2nd UPI ID`;
  return REWARD_LABELS[c.reward_type];
}

/** Same spelling in any letter case counts as one district. */
export function normalizeDistrict(d: unknown): string {
  return String(d ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function uniqueDistricts(values: unknown[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values) {
    const key = normalizeDistrict(v);
    if (!key || seen.has(key)) continue;
    seen.set(key, key.replace(/\b\w/g, (m) => m.toUpperCase()));
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export type SmcAccess = { free: boolean; sponsored: boolean; freeDistrict: boolean; sponsoredDistrict: boolean };

/** A lock applies only when some level gives that unlock; otherwise access is open. */
export function smcAccess(user: any, criteria: Pick<SmcCriterion, "reward_type">[]): SmcAccess {
  const unlocks: string[] = Array.isArray(user?.smc_unlocks) ? user.smc_unlocks : [];
  const has = (r: SmcRewardType) => !criteria.some((c) => c.reward_type === r) || unlocks.includes(r);
  return {
    free: has("unlock_free"),
    sponsored: has("unlock_sponsored"),
    freeDistrict: has("unlock_free_district"),
    sponsoredDistrict: has("unlock_sponsored_district"),
  };
}

/** District tasks are only for Save Money members from that district with district access. */
export function canSeeTask(task: { type: string; district?: string | null }, user: any, access: SmcAccess): boolean {
  const isMember = user?.save_money === true;
  if (normalizeDistrict(task.district)) {
    if (!isMember || normalizeDistrict(task.district) !== normalizeDistrict(user?.district)) return false;
    return task.type === "free" ? access.freeDistrict && access.free : access.sponsoredDistrict && access.sponsored;
  }
  if (!isMember) return true;
  return task.type === "free" ? access.free : access.sponsored;
}
