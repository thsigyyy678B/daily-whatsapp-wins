import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Lock, PiggyBank, Trophy, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { criterionGoal, rewardText, type SmcCriterion } from "@/lib/save-money";

type Props = {
  me: any;
  criteria: SmcCriterion[];
  approvedFree: number;
  approvedSponsored: number;
  onChanged: () => void;
};

export function SaveMoneyPanel({ me, criteria, approvedFree, approvedSponsored, onChanged }: Props) {
  const [done, setDone] = useState<Record<string, any>>({});
  const [referred, setReferred] = useState(0);
  const [topup, setTopup] = useState(0);
  const [upi2, setUpi2] = useState(String(me?.upi_id_2 ?? ""));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!me?.username) return;
    (async () => {
      const [p, r, t] = await Promise.all([
        supabase.from("smc_progress").select("*").eq("user_username", me.username),
        supabase.from("app_users").select("username", { count: "exact", head: true }).eq("referred_by", me.username).eq("save_money", true),
        supabase.from("wallet_topups").select("amount").eq("user_username", me.username).eq("status", "approved"),
      ]);
      const map: Record<string, any> = {};
      (p.data ?? []).forEach((row: any) => { map[row.criteria_id] = row; });
      setDone(map);
      setReferred(r.count ?? 0);
      setTopup((t.data ?? []).reduce((s: number, row: any) => s + Number(row.amount || 0), 0));
    })();
  }, [me?.username, me?.wallet]);

  const link = typeof window === "undefined" ? "" : `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/signup-save-money?ref=${me?.referral_code ?? ""}`;
  const metric = (c: SmcCriterion) =>
    c.criteria_type === "referrals" ? referred : c.criteria_type === "topup" ? topup : c.criteria_type === "free_tasks" ? approvedFree : approvedSponsored;
  const firstOpen = criteria.findIndex((c) => !done[c.id]);
  const level = firstOpen === -1 ? criteria.length : firstOpen;
  const needsUpi2 = criteria.some((c) => c.reward_type === "upi2_bonus");

  async function saveUpi2() {
    const v = upi2.trim();
    if (!v.includes("@")) { toast.error("Enter a valid UPI ID (example: name@bank)"); return; }
    setSaving(true);
    const { error } = await supabase.from("app_users").update({ upi_id_2: v }).eq("username", me.username);
    setSaving(false);
    if (error) toast.error("Could not save UPI ID. Please try again.");
    else { toast.success("2nd UPI ID saved"); onChanged(); }
  }

  return (
    <section className="mb-10 rounded-3xl border border-primary/30 bg-primary/[0.06] p-5 sm:p-7">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <div className="eyebrow flex items-center gap-2"><PiggyBank className="h-4 w-4" /> Save Money Club</div>
          <h2 className="mt-2 truncate font-display text-2xl font-bold">Your level checklist</h2>
        </div>
        <div className="shrink-0 rounded-2xl border border-primary/40 bg-black/30 px-4 py-2 text-center">
          <div className="text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">Level</div>
          <div className="font-display text-xl font-bold text-primary">{level} / {criteria.length}</div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-black/30 p-4">
          <div className="text-xs text-muted-foreground">Your referral code</div>
          <div className="mt-1 font-mono text-2xl font-bold tracking-[0.25em] text-primary">{me?.referral_code}</div>
          <button
            type="button"
            className="btn-soft mt-3 text-xs"
            onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Referral link copied"), () => toast.error("Couldn't copy"))}
          >
            <Copy className="h-3.5 w-3.5" /> Copy Save Money referral link
          </button>
        </div>
        <div className="rounded-2xl border border-border bg-black/30 p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="h-4 w-4" /> Total persons joined via your referral</div>
          <div className="mt-1 font-display text-3xl font-bold">{referred}</div>
          <div className="mt-1 text-[11px] text-muted-foreground">Only people who join Save Money Club with your link or code are counted.</div>
        </div>
      </div>

      {needsUpi2 && (
        <div className="mt-3 rounded-2xl border border-border bg-black/30 p-4">
          <div className="text-xs text-muted-foreground">2nd UPI ID — bonus income is paid here</div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input className="min-w-0 flex-1 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm" placeholder="name@bank" value={upi2} onChange={(e) => setUpi2(e.target.value)} />
            <button className="btn-premium text-xs" disabled={saving} onClick={saveUpi2}>{saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
      )}

      <ol className="mt-5 space-y-2">
        {criteria.length === 0 && <li className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">Levels will appear here once admin sets them.</li>}
        {criteria.map((c, i) => {
          const isDone = Boolean(done[c.id]);
          const isCurrent = i === level;
          const value = metric(c);
          const pct = Math.min(100, Math.round((value / Math.max(1, Number(c.criteria_value))) * 100));
          return (
            <li key={c.id} className={`rounded-2xl border p-4 ${isDone ? "border-primary/40 bg-primary/10" : isCurrent ? "border-primary/30 bg-black/30" : "border-border bg-black/20 opacity-60"}`}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${isDone ? "bg-primary text-primary-foreground" : "border border-border"}`}>
                  {isDone ? <Check className="h-4 w-4" /> : isCurrent ? i + 1 : <Lock className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-xs text-muted-foreground">{criterionGoal(c)}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-primary"><Trophy className="h-3.5 w-3.5" /> {rewardText(c)}</div>
                  {isDone && (done[c.id].status === "pending" ? <div className="mt-1 text-[11px] text-amber-300">Achieved — admin will deliver this reward</div> : <div className="mt-1 text-[11px] text-primary">Achieved</div>)}
                  {isCurrent && !isDone && (
                    <div className="mt-2">
                      <div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
                      <div className="mt-1 text-[11px] text-muted-foreground">{c.criteria_type === "topup" ? `₹${value.toLocaleString("en-IN")}` : value} / {c.criteria_type === "topup" ? `₹${Number(c.criteria_value).toLocaleString("en-IN")}` : c.criteria_value}</div>
                    </div>
                  )}
                  {!isDone && !isCurrent && <div className="mt-1 text-[11px] text-muted-foreground">Unlocks after the previous level</div>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
