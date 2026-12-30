import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { isMissingFn } from "@/lib/secure";
import { getPublicSettings } from "@/lib/settings-cache";
import { COIN_SETTING, coinConfig, coinCount, coinsPerRupee, coinsToRupees, convertProblem, type CoinConfig } from "@/lib/smart-coins";

// Gold coin mark used wherever Smart Coins are shown.
export function CoinIcon({ className = "h-5 w-5 text-[0.6rem]" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full border-2 border-gold bg-gold/85 font-display font-black leading-none text-background shadow-[inset_0_-2px_0_rgb(0_0_0/0.28),inset_0_2px_0_rgb(255_255_255/0.5)] ${className}`}
    >
      S
    </span>
  );
}

// Coin balance bar; tapping it opens the convert-to-wallet window. The database does the conversion.
export function SmartCoins({ username, coins, onDone }: { username: string; coins: unknown; onDone: () => void }) {
  const balance = coinCount(coins);
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<CoinConfig | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function show() {
    setOpen(true);
    setText(balance > 0 ? String(balance) : "");
    const rows = await getPublicSettings([COIN_SETTING]);
    setCfg(coinConfig(rows.find((r) => r.key === COIN_SETTING)?.value));
    setLoaded(true);
  }

  const want = Number(text);
  const problem = convertProblem(want, balance, cfg);

  async function convert() {
    if (busy) return;
    if (problem) { toast.error(problem); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("dwc_convert_coins" as any, { p_username: username, p_coins: want } as any);
    setBusy(false);
    if (error) { toast.error(isMissingFn(error) ? "Coin conversion is not available yet." : error.message); return; }
    toast.success(`₹${Number((data as any)?.amount ?? 0).toFixed(2)} added to your wallet`);
    setOpen(false);
    onDone();
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-left"
      >
        <CoinIcon className="h-10 w-10 text-lg" />
        <span className="min-w-0">
          <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-gold">Smart Coins</span>
          <span className="block font-display text-2xl font-bold tabular-nums text-gold">{balance.toLocaleString("en-IN")}</span>
        </span>
        <span className="shrink-0 rounded-full border border-gold/50 px-3 py-1 text-xs font-bold text-gold">Convert</span>
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={() => !busy && setOpen(false)}>
          <div className="glass max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <CoinIcon className="h-12 w-12 text-xl" />
              <div>
                <h3 className="font-display text-xl font-bold">Smart Coins</h3>
                <div className="text-sm text-muted-foreground">You have <b className="text-gold">{balance.toLocaleString("en-IN")}</b> coins</div>
              </div>
            </div>

            {!loaded ? (
              <div className="mt-6 text-center text-sm text-muted-foreground">Loading…</div>
            ) : !cfg ? (
              <div className="mt-5 rounded-2xl border border-border bg-background/40 p-4 text-sm text-muted-foreground">
                Keep collecting coins from tasks. Converting coins to wallet money will open soon.
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="rounded-xl border border-gold/30 bg-gold/10 p-3"><div className="text-muted-foreground">Coin value</div><div className="mt-1 font-bold text-gold">{coinsPerRupee(cfg.rate)} coins = ₹1</div></div>
                  <div className="rounded-xl border border-border bg-background/40 p-3"><div className="text-muted-foreground">Minimum to convert</div><div className="mt-1 font-bold">{cfg.min} coins</div></div>
                </div>
                <label className="mt-4 block text-xs font-semibold text-muted-foreground" htmlFor="coin-convert-amount">Coins to convert</label>
                <input
                  id="coin-convert-amount"
                  inputMode="numeric"
                  className="mt-1 w-full rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm"
                  value={text}
                  onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder={`Minimum ${cfg.min}`}
                />
                <div className="mt-4 rounded-2xl bg-primary/10 p-4 text-center">
                  <div className="text-xs text-muted-foreground">{coinCount(want).toLocaleString("en-IN")} coins =</div>
                  <div className="font-display text-3xl font-bold text-primary">₹{coinsToRupees(want, cfg.rate).toFixed(2)}</div>
                </div>
                {problem && text !== "" && <div className="mt-3 text-center text-xs text-amber-300">{problem}</div>}
                {balance < cfg.min && <div className="mt-3 text-center text-xs text-muted-foreground">Collect {cfg.min - balance} more coins to convert.</div>}
                <button type="button" disabled={busy || Boolean(problem)} onClick={convert} className="btn-premium mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">
                  {busy ? "Converting…" : "Convert to Wallet"}
                </button>
              </>
            )}
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="btn-ghost-emerald mt-3 w-full">Close</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
