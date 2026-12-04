import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { isMissingFn } from "@/lib/secure";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { Gift, Share2, Wallet } from "lucide-react";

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

  const load = useCallback(async () => {
    const s = getSession();
    if (!s || s.role !== "user") { nav({ to: "/login" }); return; }
    const [{ data: u }, { data: settings }, { data: hist }] = await Promise.all([
      supabase.from("app_users").select("*").eq("username", s.username).maybeSingle(),
      supabase.from("settings").select("key,value").in("key", ["referral_percent", "upi_id"]),
      supabase.from("wallet_history").select("amount").eq("user_username", s.username),
    ]);
    setMe(u);
    setEarned((hist ?? []).reduce((t: number, r: any) => t + (Number(r.amount) > 0 ? Number(r.amount) : 0), 0));
    settings?.forEach((r) => {
      if (r.key === "referral_percent") setRefPct(Number(r.value));
      if (r.key === "upi_id") setUpi(String(r.value ?? ""));
    });
  }, [nav]);

  useEffect(() => { load(); }, [load]);

  if (!me) return <div className="min-h-screen"><SiteHeader /><div className="p-10 text-center text-muted-foreground">Loading…</div></div>;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="glass glow-emerald rounded-3xl p-8 text-center">
          <div className="mx-auto mb-4 inline-block rounded-full border border-primary/40 bg-primary/10 px-4 py-1 font-mono text-sm font-bold tracking-widest text-primary">DWC ID: {me.username}</div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Wallet balance</div>
          <div className="mt-2 font-display text-5xl font-bold text-gradient-emerald">₹{Number(me.wallet).toFixed(2)}</div>
          <div className="mt-2 text-xs text-muted-foreground">Tasks done: {me.tasks_done} · @{me.username}</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background/40 p-3"><div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Days since joined</div><div className="mt-1 font-display text-xl font-bold">{me.created_at ? Math.max(0, Math.floor((Date.now() - new Date(me.created_at).getTime()) / 86400000)) : 0}</div></div>
            <div className="rounded-2xl bg-background/40 p-3"><div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Amount earned</div><div className="mt-1 font-display text-xl font-bold text-primary">₹{earned.toFixed(2)}</div></div>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <ReferralBtn code={me.referral_code} pct={refPct} />
            <TopupBtn me={me} upi={upi} />
            <WithdrawBtn me={me} onDone={load} />
            <HistoryBtn username={me.username} />
          </div>
        </div>
      </div>
    </div>
  );
}

function WithdrawBtn({ me, onDone }: any) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"bank" | "upi" | "coupon">("upi");
  const [d1, setD1] = useState(""); const [d2, setD2] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  async function submit() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const upiId = d1.trim();
      const accountNumber = d1.trim();
      const ifsc = d2.trim();
      if (method === "upi" && !upiId) {
        toast.error("Enter your UPI ID");
        return;
      }
      if (method === "bank" && (!accountNumber || !ifsc)) {
        toast.error("Enter your account number and IFSC");
        return;
      }

      const details0 = method === "bank"
        ? `Acc: ${accountNumber}, IFSC: ${ifsc}`
        : method === "upi" ? upiId : "Coupon (2× benefit)";
      const { error: rpcError } = await supabase.rpc("dwc_request_withdrawal" as any, { p_username: me.username, p_method: method, p_details: details0 } as any);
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

      const details = method === "bank"
        ? `Acc: ${accountNumber}, IFSC: ${ifsc}`
        : method === "upi" ? upiId : "Coupon (2× benefit)";
      const { error } = await supabase.from("withdrawals").insert({
        user_username: me.username, amount: balance, method, details, status: "pending",
      });
      if (error) { toast.error(error.message); return; }
      await supabase.from("app_users").update({ wallet: 0 }).eq("username", me.username);
      await supabase.from("wallet_history").insert({ user_username: me.username, amount: -balance, type: "withdraw_pending", note: `via ${method}` });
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
          <h3 className="font-display text-xl font-bold">Withdraw ₹{me.wallet}</h3>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {(["upi", "bank", "coupon"] as const).map((m) => (
              <button key={m} onClick={() => setMethod(m)} className={`rounded-xl border p-3 text-xs ${method === m ? "border-primary bg-primary/10" : "border-border"}`}>
                {m === "coupon" ? "Coupon 2×" : m.toUpperCase()}
              </button>
            ))}
          </div>
          {method === "coupon" && (
            <div className="mt-4 rounded-xl bg-primary/10 p-4 text-center text-sm">
              🎁 You'll receive a <b className="text-gradient-emerald">₹{Number(me.wallet) * 2}</b> shopping coupon on WhatsApp.
            </div>
          )}
          {method === "upi" && <Field label="UPI ID"><input className={inputCls} value={d1} onChange={(e) => setD1(e.target.value)} /></Field>}
          {method === "bank" && (
            <>
              <Field label="Account number"><input className={inputCls} value={d1} onChange={(e) => setD1(e.target.value)} /></Field>
              <Field label="IFSC"><input className={inputCls} value={d2} onChange={(e) => setD2(e.target.value)} /></Field>
            </>
          )}
          <button onClick={submit} disabled={submitting} className="btn-premium mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Processing…" : "Request withdrawal"}</button>
        </Modal>
      )}
    </>
  );
}

function TopupBtn({ me, upi }: { me: any; upi: string }) {
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [isCustom, setIsCustom] = useState(false);
  const [txn, setTxn] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const amount = isCustom ? Number(custom) : amt ?? 0;
  const valid = Number.isFinite(amount) && amount > 0;
  const qrUrl = upi && valid
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(`upi://pay?pa=${upi}&pn=DailyChallenge&am=${amount}&cu=INR`)}`
    : "";
  function reset() { setAmt(null); setCustom(""); setIsCustom(false); setTxn(""); }
  async function submit() {
    if (busyRef.current) return;
    if (!valid) { toast.error("Choose or enter an amount"); return; }
    if (!txn.trim()) { toast.error("Enter your transaction ID"); return; }
    busyRef.current = true; setBusy(true);
    try {
      const { error } = await supabase.from("wallet_topups").insert({
        user_username: me.username, user_name: me.name ?? "", amount, transaction_id: txn.trim(), status: "pending",
      });
      if (error) { toast.error(error.message); return; }
      toast.success("Top-up request sent for approval");
      setOpen(false); reset();
    } finally { busyRef.current = false; setBusy(false); }
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost-emerald text-sm">Topup</button>
      {open && (
        <Modal onClose={() => { setOpen(false); reset(); }}>
          <h3 className="font-display text-xl font-bold">Top up wallet</h3>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[50, 500, 1000].map((v) => (
              <button key={v} onClick={() => { setIsCustom(false); setAmt(v); }} className={`rounded-xl border p-3 text-xs ${!isCustom && amt === v ? "border-primary bg-primary/10" : "border-border"}`}>₹{v}</button>
            ))}
            <button onClick={() => setIsCustom(true)} className={`rounded-xl border p-3 text-xs ${isCustom ? "border-primary bg-primary/10" : "border-border"}`}>Custom</button>
          </div>
          {isCustom && <Field label="Enter amount (₹)"><input type="number" min={1} className={inputCls} value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>}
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
              <Field label="Transaction ID"><input className={inputCls} value={txn} onChange={(e) => setTxn(e.target.value)} /></Field>
              <button onClick={submit} disabled={busy} className="btn-premium mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Processing…" : "Submit for approval"}</button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}

function HistoryBtn({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    if (!open) return;
    supabase.from("wallet_history").select("*").eq("user_username", username).order("created_at", { ascending: false }).then(({ data }) => setRows(data ?? []));
  }, [open, username]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost-emerald text-sm">History</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="font-display text-xl font-bold">Wallet history</h3>
          <div className="mt-1 font-mono text-sm font-bold tracking-widest text-primary">DWC ID: {username}</div>
          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
            {rows.map((r) => (
              <div key={r.id} className="flex justify-between rounded-xl bg-background/40 p-3 text-sm">
                <div><div>{r.type}</div><div className="text-xs text-muted-foreground">{r.note}</div></div>
                <div className={r.amount >= 0 ? "text-primary" : "text-destructive-foreground/80"}>{r.amount >= 0 ? "+" : ""}₹{r.amount}</div>
              </div>
            ))}
            {rows.length === 0 && <div className="text-center text-sm text-muted-foreground">No activity yet.</div>}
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

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={onClose}>
      <div className="glass w-full max-w-md rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>,
    document.body,
  );
}
