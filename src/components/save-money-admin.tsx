import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, PiggyBank, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  CRITERIA_LABELS, MAX_SMC_CRITERIA, ONCE_ONLY_REWARDS, REWARD_LABELS, criterionGoal, rewardText, uniqueDistricts,
  type SmcCriteriaType, type SmcCriterion, type SmcRewardType,
} from "@/lib/save-money";

/** Usernames of Save Money Club members; empty if the club is not set up yet. */
export function useSaveMoneyMembers(): Set<string> {
  const [set, setSet] = useState<Set<string>>(new Set());
  useEffect(() => {
    (async () => {
      const names: string[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("app_users").select("username").eq("save_money", true).order("username").range(from, from + 999);
        if (error || !data) break;
        data.forEach((r: any) => names.push(r.username));
        if (data.length < 1000) break;
      }
      setSet(new Set(names));
    })();
  }, []);
  return set;
}

export function SaveMoneyTag({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">
      <PiggyBank className="h-3 w-3" /> Save Money user
    </span>
  );
}

export function SaveMoneyToggle({ user, onDone }: { user: any; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const on = user?.save_money === true;
  async function toggle() {
    setBusy(true);
    const { error } = await supabase.from("app_users").update({ save_money: !on }).eq("username", user.username);
    setBusy(false);
    if (error) toast.error("Could not change Save Money. Run the Save Money SQL update first.");
    else { toast.success(on ? "Save Money turned off" : "Save Money turned on"); onDone(); }
  }
  return (
    <button onClick={toggle} disabled={busy} className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-amber-300/40 bg-amber-300/10 text-amber-200" : "border-border text-muted-foreground"}`}>
      {on ? "Save Money: ON" : "Save Money: OFF"}
    </button>
  );
}

/** Districts from registered earners, each spelling shown once. */
export function DistrictSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      const all: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("app_users").select("district").order("username").range(from, from + 999);
        if (error || !data) break;
        data.forEach((r: any) => all.push(r.district));
        if (data.length < 1000) break;
      }
      setList(uniqueDistricts(all));
    })();
  }, []);
  return (
    <select className="w-full rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All districts (normal task)</option>
      {list.map((d) => <option key={d} value={d}>{d}</option>)}
    </select>
  );
}

const emptyForm = { name: "", criteria_type: "referrals" as SmcCriteriaType, criteria_value: "", reward_type: "unlock_free" as SmcRewardType, reward_amount: "", reward_text: "" };

export function SaveMoneyTab() {
  const [rows, setRows] = useState<SmcCriterion[]>([]);
  const [f, setF] = useState(emptyForm);
  const [editId, setEditId] = useState<string | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [progress, setProgress] = useState<any[]>([]);
  const [setupError, setSetupError] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("smc_criteria").select("*").order("position").order("created_at");
    setSetupError(Boolean(error));
    setRows((data ?? []) as SmcCriterion[]);
    const { data: m } = await supabase.from("app_users").select("username,name,phone,district,upi_id,upi_id_2,referral_code,washed_out_at").eq("save_money", true).order("created_at", { ascending: false }).limit(1000);
    setMembers((m ?? []).filter((u: any) => !u.washed_out_at));
    const { data: p } = await supabase.from("smc_progress").select("*").order("achieved_at", { ascending: false }).limit(1000);
    setProgress(p ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const usedOnce = (r: SmcRewardType) => ONCE_ONLY_REWARDS.includes(r) && rows.some((c) => c.reward_type === r && c.id !== editId);

  async function save() {
    const value = Number(f.criteria_value);
    const amount = Number(f.reward_amount);
    if (!f.name.trim()) { toast.error("Enter a name"); return; }
    if (!(value > 0)) { toast.error("Enter the criteria number"); return; }
    if (!editId && rows.length >= MAX_SMC_CRITERIA) { toast.error(`Maximum ${MAX_SMC_CRITERIA} criterias`); return; }
    if (usedOnce(f.reward_type)) { toast.error("This unlock is already used in another level"); return; }
    if ((f.reward_type === "wallet_bonus" || f.reward_type === "upi2_bonus") && !(amount > 0)) { toast.error("Enter the bonus amount"); return; }
    if (f.reward_type === "custom" && !f.reward_text.trim()) { toast.error("Type the reward"); return; }
    const payload = {
      name: f.name.trim(), criteria_type: f.criteria_type, criteria_value: value, reward_type: f.reward_type,
      reward_amount: f.reward_type === "wallet_bonus" || f.reward_type === "upi2_bonus" ? amount : 0,
      reward_text: f.reward_type === "custom" ? f.reward_text.trim() : null,
    };
    const { error } = editId
      ? await supabase.from("smc_criteria").update(payload).eq("id", editId)
      : await supabase.from("smc_criteria").insert({ ...payload, position: (rows.at(-1)?.position ?? 0) + 1 });
    if (error) { toast.error(error.message); return; }
    toast.success(editId ? "Level updated" : "Level added");
    setF(emptyForm); setEditId(null); load();
  }

  async function move(i: number, dir: -1 | 1) {
    const a = rows[i]; const b = rows[i + dir];
    if (!a || !b) return;
    const list = [...rows]; list[i] = b; list[i + dir] = a;
    await Promise.all(list.map((c, idx) => supabase.from("smc_criteria").update({ position: idx + 1 }).eq("id", c.id)));
    load();
  }

  async function del(c: SmcCriterion) {
    if (!window.confirm(`Delete level "${c.name}"?`)) return;
    const { error } = await supabase.from("smc_criteria").delete().eq("id", c.id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  }

  async function markDelivered(p: any) {
    const { error } = await supabase.from("smc_progress").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", p.id).eq("status", "pending");
    if (error) toast.error(error.message); else { toast.success("Marked as delivered"); load(); }
  }

  const levelOf = (u: string) => {
    const doneIds = new Set(progress.filter((p) => p.user_username === u).map((p) => p.criteria_id));
    const idx = rows.findIndex((c) => !doneIds.has(c.id));
    return idx === -1 ? rows.length : idx;
  };
  const pendingCustom = progress.filter((p) => p.reward_type === "custom" && p.status === "pending");
  const sel = "w-full rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm";

  return (
    <div className="space-y-6">
      {setupError && <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">Save Money Club is not set up yet. Run the Save Money SQL update in Supabase first.</div>}

      <div className="glass rounded-2xl p-5">
        <h3 className="font-display text-lg font-bold">{editId ? "Edit level" : "Add unlock criteria"} <span className="text-sm font-normal text-muted-foreground">({rows.length}/{MAX_SMC_CRITERIA})</span></h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-muted-foreground">Name<input className={sel} placeholder="e.g. Unlock the access" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Criteria
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
              <select className={sel} value={f.criteria_type} onChange={(e) => setF({ ...f, criteria_type: e.target.value as SmcCriteriaType })}>
                {(Object.keys(CRITERIA_LABELS) as SmcCriteriaType[]).map((k) => <option key={k} value={k}>{CRITERIA_LABELS[k]}</option>)}
              </select>
              <input type="number" min={1} className={sel} placeholder={f.criteria_type === "topup" ? "₹" : "count"} value={f.criteria_value} onChange={(e) => setF({ ...f, criteria_value: e.target.value })} />
            </div>
          </label>
          <label className="text-xs text-muted-foreground">Reward
            <select className={sel} value={f.reward_type} onChange={(e) => setF({ ...f, reward_type: e.target.value as SmcRewardType })}>
              {(Object.keys(REWARD_LABELS) as SmcRewardType[]).map((k) => <option key={k} value={k} disabled={usedOnce(k)}>{REWARD_LABELS[k]}{usedOnce(k) ? " (already used)" : ""}</option>)}
            </select>
          </label>
          {(f.reward_type === "wallet_bonus" || f.reward_type === "upi2_bonus") && (
            <label className="text-xs text-muted-foreground">Bonus amount (₹)<input type="number" min={1} className={sel} value={f.reward_amount} onChange={(e) => setF({ ...f, reward_amount: e.target.value })} /></label>
          )}
          {f.reward_type === "custom" && (
            <label className="text-xs text-muted-foreground">Reward text<input className={sel} placeholder="e.g. Got product" value={f.reward_text} onChange={(e) => setF({ ...f, reward_text: e.target.value })} /></label>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <button className="btn-premium" onClick={save}><Plus className="h-4 w-4" /> {editId ? "Save level" : "Add level"}</button>
          {editId && <button className="btn-soft" onClick={() => { setEditId(null); setF(emptyForm); }}>Cancel</button>}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-lg font-bold">Levels (users complete them in this order)</h3>
        {rows.length === 0 && <div className="text-sm text-muted-foreground">No levels yet.</div>}
        {rows.map((c, i) => (
          <div key={c.id} className="glass grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-4">
            <span className="grid h-8 w-8 place-items-center rounded-full border border-primary/40 text-sm font-bold text-primary">{i + 1}</span>
            <div className="min-w-0">
              <div className="truncate font-semibold">{c.name}</div>
              <div className="text-xs text-muted-foreground">{criterionGoal(c)} → <span className="text-primary">{rewardText(c)}</span></div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button className="rounded-lg p-1.5 hover:bg-secondary" disabled={i === 0} onClick={() => move(i, -1)} title="Move up"><ArrowUp className="h-4 w-4" /></button>
              <button className="rounded-lg p-1.5 hover:bg-secondary" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="Move down"><ArrowDown className="h-4 w-4" /></button>
              <button className="rounded-lg px-2 py-1 text-xs hover:bg-secondary" onClick={() => { setEditId(c.id); setF({ name: c.name, criteria_type: c.criteria_type, criteria_value: String(c.criteria_value), reward_type: c.reward_type, reward_amount: String(c.reward_amount || ""), reward_text: c.reward_text ?? "" }); }}>Edit</button>
              <button className="rounded-lg p-1.5 text-destructive hover:bg-destructive/10" onClick={() => del(c)} title="Delete"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {pendingCustom.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-lg font-bold">Rewards to deliver</h3>
          {pendingCustom.map((p) => {
            const u = members.find((m) => m.username === p.user_username);
            return (
              <div key={p.id} className="glass grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-4">
                <div className="min-w-0 text-sm">
                  <div className="font-semibold">{u?.name ?? "—"} <span className="font-mono text-primary">@{p.user_username}</span></div>
                  <div className="text-xs text-muted-foreground">📞 {u?.phone ?? "—"} · {p.criteria_name} → {p.reward_text}</div>
                </div>
                <button className="btn-premium shrink-0 text-xs" onClick={() => markDelivered(p)}>Mark delivered</button>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-display text-lg font-bold">Save Money users ({members.length})</h3>
        <div className="grid gap-2 md:grid-cols-2">
          {members.map((u) => (
            <div key={u.username} className="glass rounded-2xl p-4 text-sm">
              <div className="font-semibold">{u.name} <span className="font-mono text-primary">@{u.username}</span></div>
              <div className="text-xs text-muted-foreground">📞 {u.phone} · {u.district || "No district"} · Code {u.referral_code}</div>
              <div className="text-xs text-muted-foreground">UPI: {u.upi_id || "—"}{u.upi_id_2 ? ` · 2nd UPI: ${u.upi_id_2}` : ""}</div>
              <div className="mt-1 text-xs font-semibold text-primary">Level {levelOf(u.username)} / {rows.length}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Bonus income owed to members' 2nd UPI IDs, shown on the Withdrawals tab. */
export function SaveMoneyCommissions() {
  const [rows, setRows] = useState<any[]>([]);
  const [users, setUsers] = useState<Record<string, any>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("smc_progress").select("*").eq("reward_type", "upi2_bonus").order("achieved_at", { ascending: false }).limit(500);
    if (error) { setRows([]); return; }
    setRows(data ?? []);
    const names = [...new Set((data ?? []).map((r: any) => r.user_username))];
    if (names.length) {
      const { data: us } = await supabase.from("app_users").select("username,name,phone,upi_id_2").in("username", names);
      const map: Record<string, any> = {};
      (us ?? []).forEach((u: any) => { map[u.username] = u; });
      setUsers(map);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function markPaid(p: any) {
    const { error } = await supabase.from("smc_progress").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", p.id).eq("status", "pending");
    if (error) toast.error(error.message); else { toast.success("Commission marked as paid"); load(); }
  }

  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold"><PiggyBank className="h-5 w-5 text-amber-200" /> Save Money commissions (2nd UPI)</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {sorted.map((p) => {
          const u = users[p.user_username];
          return (
            <div key={p.id} className="glass rounded-2xl border border-amber-300/20 p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <div className="min-w-0">
                  <div className="font-display text-xl font-bold">₹{p.reward_amount}</div>
                  <div className="text-sm font-semibold">{u?.name ?? "—"}</div>
                  <div className="font-mono text-xs text-primary">@{p.user_username}</div>
                  <div className="text-xs text-muted-foreground">📞 {u?.phone || "Not added"}</div>
                  <SaveMoneyTag show />
                </div>
                <span className={`text-xs font-semibold uppercase ${p.status === "paid" ? "text-primary" : "text-amber-400"}`}>{p.status === "paid" ? "done" : "pending"}</span>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">2nd UPI: <b className="text-foreground">{u?.upi_id_2 || p.upi_id_2 || "Not added yet"}</b></div>
              <div className="text-xs text-muted-foreground">Level: {p.criteria_name} · {new Date(p.achieved_at).toLocaleString()}</div>
              {p.status === "pending" && <button className="btn-premium mt-3 text-xs" onClick={() => markPaid(p)}>Mark as paid</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
