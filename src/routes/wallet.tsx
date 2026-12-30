import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { isMissingFn } from "@/lib/secure";
import { getPublicSettings } from "@/lib/settings-cache";
import { SPONSORED_UNLOCK_SETTING, sponsoredUnlockMinimum } from "@/lib/sponsored-access";
import { TOPUP_HOLD_SETTING, topupHoldDays, withdrawableBalance } from "@/lib/wallet-rules";
import { SmartCoins } from "@/components/smart-coins";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { Gift, Info, MessageCircle, Share2, Wallet } from "lucide-react";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — Daily WhatsApp Challenge" },
      { name: "description", content: "Your balance, withdrawals, history and referral rewards." },
      { property: "og:title", content: "Wallet — Daily WhatsApp Challenge" },
      { property: "og:description", content: "Your balance, withdrawals, history and referral rewards." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WalletPage,
});

function WalletPage() {
  const nav = useNavigate();
  const [me, setMe] = useState<any>(null);
  const [refPct, setRefPct] = useState(10);
  const [earned, setEarned] = useState(0);
  const [upi, setUpi] = useState("");
  const [adminWhatsApp, setAdminWhatsApp] = useState("");
  const [unlockMinimum, setUnlockMinimum] = useState<number | null>(null);
  const [holdDays, setHoldDays] = useState(30);
  const [withdrawable, setWithdrawable] = useState(0);
  const [payoutDelayed, setPayoutDelayed] = useState(false);

  const load = useCallback(async () => {
    const s = getSession();
    if (!s || s.role !== "user") { nav({ to: "/login" }); return; }
    const [{ data: u }, { data: settings }, { data: hist }, { data: waiting }] = await Promise.all([
      supabase.from("app_users").select("*").eq("username", s.username).maybeSingle(),
      getPublicSettings(["referral_percent", "upi_id", "admin_whatsapp_number", SPONSORED_UNLOCK_SETTING, TOPUP_HOLD_SETTING]).then((data) => ({ data })),
      supabase.from("wallet_history").select("amount,type,created_at").eq("user_username", s.username),
      supabase.from("withdrawals").select("created_at").eq("user_username", s.username).eq("status", "pending").order("created_at", { ascending: true }).limit(1),
    ]);
    // A pending withdrawal older than 24 hours gets a reassuring notice.
    const oldest = Date.parse(String((waiting ?? [])[0]?.created_at ?? ""));
    setPayoutDelayed(Number.isFinite(oldest) && Date.now() - oldest > 24 * 60 * 60 * 1000);
    setMe(u);
    setEarned((hist ?? []).reduce((t: number, r: any) => t + (Number(r.amount) > 0 ? Number(r.amount) : 0), 0));
    const minimum = sponsoredUnlockMinimum(settings?.find((r) => r.key === SPONSORED_UNLOCK_SETTING)?.value);
    const hold = topupHoldDays(settings?.find((r) => r.key === TOPUP_HOLD_SETTING)?.value);
    setUnlockMinimum(minimum);
    setHoldDays(hold);
    setWithdrawable(withdrawableBalance(Number(u?.wallet ?? 0), (hist ?? []) as any[], minimum, hold).withdrawable);
    settings?.forEach((r) => {
      if (r.key === "referral_percent") setRefPct(Number(r.value));
      if (r.key === "upi_id") setUpi(String(r.value ?? ""));
      if (r.key === "admin_whatsapp_number") setAdminWhatsApp(String(r.value ?? ""));
    });
  }, [nav]);

  useEffect(() => { load(); }, [load]);

  if (!me) return <div className="min-h-screen"><SiteHeader /><div className="p-10 text-center text-muted-foreground">Loading…</div></div>;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-6 py-10">
        {payoutDelayed && (
          <div role="status" className="mb-5 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">
            <div className="flex items-center gap-2 font-display font-bold text-primary"><Info className="h-4 w-4 shrink-0" /> Bank processing notice</div>
            <p className="mt-2 leading-6 text-muted-foreground">Your withdrawal is in the queue with our banking partner. Due to a processing delay on the bank's side, it is taking a little longer than usual. Please be assured that your payment is safe and will reach your account soon. Thank you for your patience.</p>
          </div>
        )}
        <div className="glass glow-emerald rounded-3xl p-8 text-center">
          <div className="mb-5 font-display text-xs font-semibold uppercase tracking-[0.22em] text-gradient-emerald">Daily WhatsApp Challenge <span className="text-muted-foreground">— network dot com</span></div>
          <div className="font-display text-xl font-bold">{me.name}</div>
          <div className="mb-2 text-xs text-muted-foreground">District: {String(me.district ?? "").trim() || "Not added"}</div>
          <div className="mx-auto mb-4 inline-block rounded-full border border-primary/40 bg-primary/10 px-4 py-1 font-mono text-sm font-bold tracking-widest text-primary">DWC ID: {me.username}</div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Wallet balance</div>
          <div className="mt-2 font-display text-5xl font-bold text-gradient-emerald">₹{Number(me.wallet).toFixed(2)}</div>
          <div className="mt-2 text-xs text-muted-foreground">Tasks done: {me.tasks_done} · @{me.username}</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background/40 p-3"><div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Days since joined</div><div className="mt-1 font-display text-xl font-bold">{me.created_at ? Math.max(0, Math.floor((Date.now() - new Date(me.created_at).getTime()) / 86400000)) : 0}</div></div>
            <div className="rounded-2xl bg-background/40 p-3"><div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Amount earned</div><div className="mt-1 font-display text-xl font-bold text-primary">₹{earned.toFixed(2)}</div></div>
          </div>
          {me.coins != null && <div className="mt-3"><SmartCoins username={me.username} coins={me.coins} onDone={load} /></div>}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <ReferralBtn code={me.referral_code} pct={refPct} />
            <TopupBtn me={me} upi={upi} whatsapp={adminWhatsApp} unlockMinimum={unlockMinimum} />
            <WithdrawBtn me={me} withdrawable={withdrawable} onDone={load} />
            <HistoryBtn username={me.username} name={me.name} district={me.district} />
            <RulesBtn unlockMinimum={unlockMinimum} holdDays={holdDays} />
          </div>
        </div>
      </div>
    </div>
  );
}

function WithdrawBtn({ me, withdrawable, onDone }: any) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"bank" | "upi" | "coupon">("upi");
  const [d1, setD1] = useState("");
  const [amtText, setAmtText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  async function submit() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const upiId = d1.trim();
      const want = Number(amtText);
      const current = Number(me.wallet ?? 0);
      if (!/^\d+(\.\d{1,2})?$/.test(amtText.trim()) || !Number.isFinite(want) || want <= 0) {
        toast.error("Enter a valid amount");
        return;
      }
      if (want > current) {
        toast.error("Amount is more than your wallet balance");
        return;
      }
      if (want > Number(withdrawable ?? 0)) {
        toast.error(`You can withdraw up to ₹${Number(withdrawable ?? 0).toFixed(2)}. Top-up money cannot be withdrawn — see Wallet Rules.`);
        return;
      }
      if (method === "upi" && !upiId) {
        toast.error("Enter your UPI ID");
        return;
      }
      if (method === "bank") {
        toast.error("We are not currently providing bank payment please use upi or coupon");
        return;
      }

      const details0 = method === "upi" ? upiId : "Coupon (2× benefit)";
      const { error: rpcError } = await supabase.rpc("dwc_request_withdrawal" as any, { p_username: me.username, p_method: method, p_details: details0, p_amount: want } as any);
      if (!rpcError) { toast.success("Withdrawal requested"); setOpen(false); onDone(); return; }
      if (!isMissingFn(rpcError)) { toast.error(rpcError.message); return; }

      const { data: pending, error: pendingError } = await supabase
        .from("withdrawals")
        .select("id")
        .eq("user_username", me.username)
        .eq("status", "pending")
        .limit(1)
        .maybeSingle();
      if (pendingError) {
        toast.error("Couldn't verify your withdrawal status. Please try again.");
        return;
      }
      if (pending) {
        toast.error("You already have a pending withdrawal request");
        return;
      }

      const { data: balanceRow, error: balanceError } = await supabase
        .from("app_users")
        .select("wallet")
        .eq("username", me.username)
        .maybeSingle();
      if (balanceError || !balanceRow) {
        toast.error("Couldn't check your wallet balance. Please try again.");
        return;
      }
      const balance = Number(balanceRow.wallet ?? 0);
      if (!Number.isFinite(balance) || balance <= 0) {
        toast.error("Wallet empty");
        return;
      }
      if (want > balance) {
        toast.error("Amount is more than your wallet balance");
        return;
      }

      const details = method === "upi" ? upiId : "Coupon (2× benefit)";
      const { error } = await supabase.from("withdrawals").insert({
        user_username: me.username, amount: want, method, details, status: "pending",
      });
      if (error) { toast.error(error.message); return; }
      await supabase.from("app_users").update({ wallet: Math.round((balance - want) * 100) / 100 }).eq("username", me.username);
      await supabase.from("wallet_history").insert({ user_username: me.username, amount: -want, type: "withdraw_pending", note: `via ${method}` });
      toast.success("Withdrawal requested");
      setOpen(false); onDone();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-premium text-sm"><Wallet className="h-4 w-4" /> Withdraw</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="font-display text-xl font-bold">Withdraw</h3>
          <div className="mt-1 text-xs text-muted-foreground">Wallet balance: ₹{Number(me.wallet).toFixed(2)} · Withdrawable: <b className="text-primary">₹{Number(withdrawable ?? 0).toFixed(2)}</b></div>
          <Field label="Amount to withdraw (₹)"><input className={inputCls} inputMode="decimal" value={amtText} onChange={(e) => setAmtText(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={`Max ₹${Number(withdrawable ?? 0).toFixed(2)}`} /></Field>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {(["upi", "bank", "coupon"] as const).map((m) => (
              <button key={m} onClick={() => setMethod(m)} className={`rounded-xl border p-3 text-xs ${method === m ? "border-primary bg-primary/10" : "border-border"}`}>
                {m === "coupon" ? "Coupon 2×" : m.toUpperCase()}
              </button>
            ))}
          </div>
          {method === "coupon" && (
            <div className="mt-4 rounded-xl bg-primary/10 p-4 text-center text-sm">
              🎁 You'll receive a <b className="text-gradient-emerald">₹{(Number(amtText) > 0 ? Number(amtText) : 0) * 2}</b> shopping coupon on WhatsApp.
            </div>
          )}
          {method === "upi" && <Field label="UPI ID"><input className={inputCls} value={d1} onChange={(e) => setD1(e.target.value)} /></Field>}
          {method === "bank" && (
            <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-center text-sm text-amber-300">
              We are not currently providing bank payment please use upi or coupon
            </div>
          )}
          <button onClick={submit} disabled={submitting || method === "bank"} className="btn-premium mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Processing…" : "Request withdrawal"}</button>
        </Modal>
      )}
    </>
  );
}

function TopupBtn({ me, upi, whatsapp, unlockMinimum }: { me: any; upi: string; whatsapp: string; unlockMinimum: number | null }) {
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState<number | null>(null);
  const [txn, setTxn] = useState("");
  const [sent, setSent] = useState<{ amount: number; transactionId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const amount = amt ?? 0;
  const valid = Number.isFinite(amount) && amount > 0;
  const qrUrl = upi && valid
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(`upi://pay?pa=${upi}&pn=DailyChallenge&am=${amount}&cu=INR`)}`
    : "";
  const whatsappNumber = whatsapp.replace(/[^0-9]/g, "");
  const whatsappMessage = sent ? encodeURIComponent(
    `Hello Admin, I have done the wallet top-up payment.\n\nUser ID: ${me.username}\nName: ${me.name ?? ""}\nAmount: ₹${sent.amount}\nTransaction ID: ${sent.transactionId}\n\nI have attached my payment screenshot with this message. Please verify my top-up.`,
  ) : "";
  function reset() { setAmt(null); setTxn(""); setSent(null); }
  async function submit() {
    if (busyRef.current) return;
    if (!valid) { toast.error("Choose an amount"); return; }
    if (!txn.trim()) { toast.error("Enter your transaction ID"); return; }
    busyRef.current = true; setBusy(true);
    try {
      const transactionId = txn.trim();
      const { error } = await supabase.from("wallet_topups").insert({
        user_username: me.username, user_name: me.name ?? "", amount, transaction_id: transactionId, status: "pending",
      });
      if (error) { toast.error(error.message); return; }
      setSent({ amount, transactionId });
      toast.success("Top-up request sent for approval");
    } finally { busyRef.current = false; setBusy(false); }
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost-emerald text-sm">Topup</button>
      {open && (
        <Modal onClose={() => { setOpen(false); reset(); }}>
          {sent ? (
            <div className="text-center">
              <h3 className="font-display text-xl font-bold">Top-up request sent</h3>
              <p className="mt-3 text-sm text-muted-foreground">To make the top-up faster, click the button below and send the prepared WhatsApp message.</p>
              <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-300">Attach your payment screenshot in the WhatsApp chat before sending. No screenshot is uploaded on this platform.</div>
              {whatsappNumber ? (
                <a href={`https://wa.me/${whatsappNumber}?text=${whatsappMessage}`} target="_blank" rel="noreferrer" className="btn-premium mt-5 flex w-full items-center justify-center gap-2">
                  <MessageCircle className="h-4 w-4" /> Send top-up details on WhatsApp
                </a>
              ) : (
                <div className="mt-5 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">Admin has not configured the top-up WhatsApp number yet.</div>
              )}
              <button onClick={() => { setOpen(false); reset(); }} className="btn-ghost-emerald mt-3 w-full">Done</button>
            </div>
          ) : (
            <>
              <h3 className="font-display text-xl font-bold">Top up wallet</h3>
              {unlockMinimum !== null && <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">
                <b className="text-primary">Unlock Sponsored Tasks</b>
                <p className="mt-1">Top up ₹{unlockMinimum.toLocaleString("en-IN")} or more in one payment. Access unlocks after admin approves your payment; each task still uses its own wallet unlock fee.</p>
                {me.sponsored_expires_at && Date.parse(me.sponsored_expires_at) <= Date.now() && <p className="mt-2 text-xs">Your sponsored access has expired. A qualifying approved top-up unlocks it again and removes the expired date.</p>}
              </div>}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {Array.from(new Set([100, 500, 1000, 2000, 5000, ...(unlockMinimum !== null ? [unlockMinimum] : [])])).sort((a, b) => a - b).map((v) => (
                  <button key={v} onClick={() => setAmt(v)} className={`rounded-xl border p-3 text-xs ${amt === v ? "border-primary bg-primary/10" : "border-border"}`}>₹{v}</button>
                ))}
              </div>
              {valid && (
                <div className="mt-4 rounded-2xl bg-background/60 p-4 text-center">
                  {qrUrl ? (
                    <>
                      <img src={qrUrl} alt="UPI QR" className="mx-auto h-48 w-48 rounded-xl bg-white p-2" />
                      <div className="mt-2 text-xs text-muted-foreground">Pay <b className="text-foreground">₹{amount}</b> to UPI ID: <span className="font-mono text-foreground">{upi}</span></div>
                    </>
                  ) : (
                    <div className="text-sm text-muted-foreground">Admin has not configured UPI yet.</div>
                  )}
                </div>
              )}
              {valid && (
                <>
                  <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-300">
                    After paying, go to your payment screenshot, find the exact transaction ID and paste it here. A false transaction ID may result in rejection.
                  </div>
                  <Field label="Transaction ID"><input className={inputCls} value={txn} onChange={(e) => setTxn(e.target.value)} placeholder="Enter transaction ID" /></Field>
                  <button onClick={submit} disabled={busy} className="btn-premium mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Processing…" : "Submit for approval"}</button>
                </>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

function HistoryBtn({ username, name, district }: { username: string; name?: string | null; district?: string | null }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [limit, setLimit] = useState(50);
  useEffect(() => {
    if (!open) return;
    supabase.from("wallet_history").select("id,type,note,amount,created_at").eq("user_username", username).order("created_at", { ascending: false }).limit(limit + 1).then(({ data }) => setRows(data ?? []));
  }, [open, username, limit]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost-emerald text-sm">History</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="font-display text-xl font-bold">Wallet history</h3>
          <div className="mt-1 text-sm font-semibold">{name}</div>
          <div className="text-xs text-muted-foreground">District: {String(district ?? "").trim() || "Not added"}</div>
          <div className="mt-1 font-mono text-sm font-bold tracking-widest text-primary">DWC ID: {username}</div>
          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
            {rows.slice(0, limit).map((r) => (
              <div key={r.id} className="flex justify-between rounded-xl bg-background/40 p-3 text-sm">
                <div><div>{r.type === "admin_credit" || r.type === "bonus" ? "Admin credited" : r.type === "smc_bonus" ? "Save Money bonus" : r.type === "scratch_cashback" ? "Scratch card cashback" : r.type === "coin_convert" ? "Smart Coins converted" : r.type}</div><div className="text-xs text-muted-foreground">{r.note}</div></div>
                <div className={r.amount >= 0 ? "text-primary" : "text-destructive-foreground/80"}>{r.amount >= 0 ? "+" : ""}₹{r.amount}</div>
              </div>
            ))}
            {rows.length === 0 && <div className="text-center text-sm text-muted-foreground">No activity yet.</div>}
            {rows.length > limit && <button onClick={() => setLimit((l) => l + 50)} className="btn-ghost-emerald w-full text-sm">Load more</button>}
          </div>
        </Modal>
      )}
    </>
  );
}

function ReferralBtn({ code, pct }: { code: string; pct: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost-emerald text-sm"><Gift className="h-4 w-4" /> Refer</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="font-display text-xl font-bold">Your referral code</h3>
          <div className="glow-emerald mt-4 rounded-2xl bg-background/60 p-6 text-center">
            <div className="font-display text-4xl font-bold tracking-widest text-gradient-emerald">{code}</div>
            <p className="mt-3 text-xs text-muted-foreground">Earn {pct}% of your friend's first-task payout.</p>
          </div>
          <button className="btn-premium mt-4 w-full" onClick={() => { navigator.clipboard.writeText(code); toast.success("Copied"); }}><Share2 className="h-4 w-4" /> Copy code</button>
        </Modal>
      )}
    </>
  );
}

function RulesBtn({ unlockMinimum, holdDays }: { unlockMinimum: number | null; holdDays: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-soft text-sm"><Info className="h-4 w-4" /> Wallet Rules</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="font-display text-xl font-bold">Wallet &amp; Withdrawal Rules</h3>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="rounded-xl bg-primary/10 p-3"><b>Task earnings:</b> money you earn from tasks can always be withdrawn.</li>
            <li className="rounded-xl bg-background/40 p-3"><b>Normal top-ups:</b> top-up money cannot be withdrawn. You can use it to unlock tasks, and the earnings from those tasks can be withdrawn.</li>
            <li className="rounded-xl bg-background/40 p-3"><b>Sponsored unlock top-up{unlockMinimum !== null ? ` (₹${unlockMinimum} or more in one payment)` : ""}:</b> any unused amount from this top-up can be withdrawn after {holdDays} days.</li>
            <li className="rounded-xl bg-background/40 p-3"><b>Unlocking tasks</b> uses your top-up money first, so your earnings stay withdrawable.</li>
          </ul>
          <button onClick={() => setOpen(false)} className="btn-premium mt-5 w-full">OK</button>
        </Modal>
      )}
    </>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={onClose}>
      <div
        className="glass max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

