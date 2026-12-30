// Smart Gold Coin rules shared by the earner pages and Admin. Coins are awarded and converted
// only by the database (supabase/updates/smart-coins.sql); this file is display and pre-check only.
export const COIN_SETTING = "smart_coin_config";

export type CoinConfig = { rate: number; min: number };

// Returns null until the admin has saved a valid coin value and minimum.
export function coinConfig(value: unknown): CoinConfig | null {
  let raw: any = value;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  if (!raw || typeof raw !== "object") return null;
  const rate = Number(raw.rate);
  const min = Math.floor(Number(raw.min));
  if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(min) || min < 1) return null;
  return { rate, min };
}

export function coinCount(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function coinsToRupees(coins: number, rate: number): number {
  return Math.round(coinCount(coins) * rate * 100) / 100;
}

// "4" for a coin worth ₹0.25, so the app can say "4 coins = ₹1".
export function coinsPerRupee(rate: number): string {
  if (!(rate > 0)) return "";
  return String(Math.round((1 / rate) * 100) / 100);
}

// Why this conversion is not allowed, or null when it is.
export function convertProblem(coins: number, balance: number, cfg: CoinConfig | null): string | null {
  if (!cfg) return "Coin conversion is not available yet.";
  if (!Number.isInteger(coins) || coins <= 0) return "Enter how many coins to convert.";
  if (coins < cfg.min) return `You need at least ${cfg.min} coins to convert.`;
  if (coins > coinCount(balance)) return "You do not have that many coins.";
  if (coinsToRupees(coins, cfg.rate) <= 0) return "This amount is too small to convert.";
  return null;
}
