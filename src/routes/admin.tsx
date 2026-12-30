
import { createPortal } from "react-dom";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { AdminReport } from "@/components/admin-report";
import { SponsoredControls, SponsoredTab } from "@/components/sponsored-access";
import { DistrictSelect, SaveMoneyCommissions, SaveMoneyTab, SaveMoneyTag, SaveMoneyToggle, useSaveMoneyMembers } from "@/components/save-money-admin";
import { SPONSORED_UNLOCK_SETTING, sponsoredUnlockMinimum } from "@/lib/sponsored-access";
import { TOPUP_HOLD_SETTING } from "@/lib/wallet-rules";
import { INSTANTO_DELAY_SETTING, instantoDelayHours } from "@/lib/instanto-delay";
import { supabase } from "@/lib/supabase";
import { BACKUP_HOLD_MS, getWashoutCandidates, isCleanupDue } from "@/lib/washout";
import { TASK_HISTORY_DAYS, taskHistoryCutoff } from "@/lib/task-history";
import { SCRATCH_FIRST_MIN, SCRATCH_HISTORY_DAYS, SCRATCH_REPEAT_MIN, SCRATCH_SETTING, scratchConfig, scratchHistoryCutoff, type ScratchConfig, type ScratchReward } from "@/lib/scratch-card";
import { netTaskProfit } from "@/lib/admin-report";
import { VIDEO_SECONDS_SETTING, VIDEO_URL_SETTING, splitVideoSeconds, videoSeconds, youtubeId } from "@/lib/onboarding-video";
import { COIN_SETTING, coinConfig, coinCount, coinsPerRupee } from "@/lib/smart-coins";
import { DriveMedia } from "@/components/drive-media";
import { getSession } from "@/lib/session";
import { isMissingFn, staffCreds } from "@/lib/secure";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { getCommissionSalePackageName, isCommissionSalePackage } from "@/lib/commission-sale";
import { CalendarClock, CalendarDays, Copy, MapPin, Phone, Plus, RefreshCw, Trash2, UserPlus, Zap } from "lucide-react";
import {
  BUSINESS_COUNT_CHANGED_EVENT,
  calculateBusinessMonthlyDue,
  MAX_BUSINESSES,
  MAX_FREE_TASKS,
  MAX_PAID_TASKS,
  MAX_USERS,
  countRows,
  isPremiumActive,
  premiumExpiry,
  type PremiumDuration,
} from "@/lib/limits";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Super Admin — Daily WhatsApp Challenge" },
      { name: "description", content: "Manage earner and business capacity, fees, tasks, and platform activity." },
      { property: "og:title", content: "Super Admin — Daily WhatsApp Challenge" },
      { property: "og:description", content: "Manage platform capacity and live month-end totals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

const TABS = ["Users", "Tasks", "Submissions", "Businesses", "Campaigns", "Withdrawals", "Wallet Approvals", "Sponsored", "Save Money", "Report", "Video", "Backup", "Sub Admin", "Settings"] as const;
const SUB_ADMIN_TABS = ["Users", "Tasks", "Submissions", "Businesses", "Campaigns", "Withdrawals", "Wallet Approvals", "Sponsored"] as const;
const MAX_SUB_ADMINS = 5;
type Tab = (typeof TABS)[number];
const CLEANUP_LAST_RUN_KEY = "dwc_admin_cleanup_last_run";
let cleanupLastRun = 0;
const CLEANUP_SETTING_KEY = "admin_cleanup_last_run";

async function purgeInactiveUsers(): Promise<number> {
  try {
    await supabase
      .from("task_assignments")
      .update({ status: "rejected", reject_reason: "Task auto rejected — time over. Proof was not submitted within the specified time window." })
      .eq("status", "assigned")
      .lt("assigned_at", new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString());

    await supabase
      .from("task_assignments")
      .delete()
      .in("status", ["approved", "rejected"])
      .lt("assigned_at", taskHistoryCutoff());

    const toDelete = await getWashoutCandidates(
      (from, to) => supabase.from("app_users")
        .select("username,created_at,is_premium,premium_expires_at,washed_out_at,recovered_at")
        .order("username", { ascending: true })
        .range(from, to),
      (cutoff, from, to) => supabase.from("task_assignments")
        .select("user_username")
        .gte("assigned_at", cutoff)
        .order("assigned_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    );

    await supabase.from("app_users")
      .update({ is_premium: false, premium_expires_at: null })
      .eq("is_premium", true)
      .not("premium_expires_at", "is", null)
      .lt("premium_expires_at", new Date().toISOString());

    // Washout first moves accounts to Backup; nothing is deleted for 48 hours.
    if (toDelete.length > 0) {
      const { error: holdErr } = await supabase.from("app_users")
        .update({ washed_out_at: new Date().toISOString() })
        .in("username", toDelete)
        .is("washed_out_at", null);
      if (holdErr) return 0;
    }

    const { data: expired, error: expErr } = await supabase.from("app_users")
      .select("username")
      .not("washed_out_at", "is", null)
      .lt("washed_out_at", new Date(Date.now() - BACKUP_HOLD_MS).toISOString());
    if (expErr || !expired || expired.length === 0) return 0;
    const toPurge = expired.map((r: any) => String(r.username));

    await supabase.from("task_assignments").delete().in("user_username", toPurge);
    await supabase.from("wallet_history").delete().in("user_username", toPurge);
    await supabase.from("withdrawals").delete().in("user_username", toPurge);
    const { error: delErr } = await supabase.from("app_users").delete().in("username", toPurge).not("washed_out_at", "is", null);
    if (delErr) return 0;

    return toPurge.length;
  } catch {
    return 0;
  }
}

function Admin() {
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("Users");
  const [userCount, setUserCount] = useState<number | null>(null);
  const [businessCount, setBusinessCount] = useState<number | null>(null);
  const [earnerSignupFees, setEarnerSignupFees] = useState<number | null>(null);
  const [businessMonthlyDue, setBusinessMonthlyDue] = useState<number | null>(null);
  const [subTab, setSubTab] = useState<Tab | null>(null);
  const [ready, setReady] = useState(false);

  const refreshCounts = useCallback(async () => {
    const [u, bizRes, campRes, feeRes] = await Promise.all([
      countRows("app_users"),
      supabase.from("businesses").select("username"),
      supabase.from("campaigns").select("business_username,amount").limit(10000),
      supabase.from("earner_signup_fee_totals").select("total_amount").eq("id", true).maybeSingle(),
    ]);
    setUserCount(u);
    if (bizRes.error || !bizRes.data) {
      setBusinessCount(null);
      setBusinessMonthlyDue(null);
    } else {
      const names = bizRes.data.map((r: any) => String(r.username));
      setBusinessCount(names.length);
      setBusinessMonthlyDue(campRes.error ? null : calculateBusinessMonthlyDue(names, campRes.data ?? []));
    }

    if (!feeRes.error && feeRes.data?.total_amount !== undefined) {
      setEarnerSignupFees(Number(feeRes.data.total_amount) || 0);
    } else {
      setEarnerSignupFees(null);
    }
  }, []);

  useEffect(() => {
    const s = getSession();
    if (s?.role === "subadmin" && s.tab && (SUB_ADMIN_TABS as readonly string[]).includes(s.tab)) {
      setSubTab(s.tab as Tab);
      setTab(s.tab as Tab);
      setReady(true);
      return;
    }
    if (!s || s.role !== "admin") {
      nav({ to: "/login" });
      return;
    }
    setReady(true);
    void (async () => {
      const now = Date.now();
      let lastRun = cleanupLastRun;
      try {
        lastRun = Math.max(lastRun, Number(localStorage.getItem(CLEANUP_LAST_RUN_KEY)) || 0);
      } catch { /* Use the in-memory guard when browser storage is unavailable. */ }
      // Shared timer in the settings table so every device honours the same 10-hour gap.
      try {
        const { data } = await supabase.from("settings").select("value").eq("key", CLEANUP_SETTING_KEY).maybeSingle();
        lastRun = Math.max(lastRun, Number(data?.value) || 0);
      } catch { /* Fall back to the browser timer. */ }
      if (isCleanupDue(lastRun, now)) {
        // Record before starting so repeated mounts and other devices do not start duplicate cleanup.
        cleanupLastRun = now;
        try { localStorage.setItem(CLEANUP_LAST_RUN_KEY, String(now)); } catch { /* In-memory guard remains active. */ }
        try { await supabase.from("settings").upsert({ key: CLEANUP_SETTING_KEY, value: now }, { onConflict: "key" }); } catch { /* Local guard remains. */ }
        await purgeInactiveUsers();
      }
      void refreshCounts();
    })();
    const onBizChange = () => refreshCounts();
    window.addEventListener(BUSINESS_COUNT_CHANGED_EVENT, onBizChange);
    return () => window.removeEventListener(BUSINESS_COUNT_CHANGED_EVENT, onBizChange);
  }, [nav, refreshCounts]);

  if (!ready) return <div className="min-h-screen"><SiteHeader /></div>;

  if (subTab) {
    return (
      <div className="min-h-screen">
        <SiteHeader />
        <main className="container mx-auto px-4 py-8">
          <h1 className="font-display text-3xl font-bold">Sub Admin · {subTab}</h1>
          <p className="text-sm text-muted-foreground">You have access to the {subTab} tab only.</p>
          <div className="mt-6">
            {subTab === "Users" && <UsersTab onUsersChanged={() => {}} />}
            {subTab === "Tasks" && <TasksTab />}
            {subTab === "Submissions" && <SubmissionsTab />}
            {subTab === "Businesses" && <BusinessesTab onBusinessChanged={() => {}} />}
            {subTab === "Campaigns" && <CampaignsTab />}
            {subTab === "Withdrawals" && <WithdrawalsTab />}
            {subTab === "Wallet Approvals" && <WalletApprovalsTab />}
            {subTab === "Sponsored" && <SponsoredTab />}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold">Super Admin</h1>
            <p className="text-sm text-muted-foreground">Manage earners, businesses, tasks, submissions and payouts.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
              title="All registered earners, including accounts in Backup, vs maximum capacity"
            >
              Earners: {userCount === null ? "…" : `${userCount}/${MAX_USERS}`}
            </span>
            <span
              className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
              title="Registered businesses vs maximum capacity"
            >
              Businesses: {businessCount === null ? "…" : `${businessCount}/${MAX_BUSINESSES}`}
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-primary/20 bg-background/40 p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Signup fee (accumulated)</div>
            <div className="mt-1 font-display text-2xl font-bold text-primary">
              ₹{earnerSignupFees === null ? "—" : earnerSignupFees.toLocaleString("en-IN")}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">Permanent mandate fee (₹5/signup, never decreases)</div>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-background/40 p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Month end due · Businesses</div>
            <div className="mt-1 font-display text-2xl font-bold text-primary">
              ₹{businessMonthlyDue === null ? "—" : businessMonthlyDue.toLocaleString("en-IN")}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">No package: ₹50 · Per package: &lt;₹500 ₹75 · ₹500–1,999 ₹100 · ₹2,000–9,999 ₹199 · ₹10,000–17,999 ₹499 · ₹18,000–30,000 ₹750 · &gt;₹30,000 ₹1,499</div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-b border-border pb-3">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-1.5 text-sm transition ${
                tab === t ? "bg-primary text-primary-foreground font-semibold" : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {tab === "Users" && <UsersTab onUsersChanged={refreshCounts} />}
          {tab === "Tasks" && <TasksTab />}
          {tab === "Submissions" && <SubmissionsTab />}
          {tab === "Businesses" && <BusinessesTab onBusinessChanged={refreshCounts} />}
          {tab === "Campaigns" && <CampaignsTab />}
          {tab === "Withdrawals" && <WithdrawalsTab />}
          {tab === "Wallet Approvals" && <WalletApprovalsTab />}
          {tab === "Sponsored" && <SponsoredTab />}
          {tab === "Save Money" && <SaveMoneyTab />}
          {tab === "Report" && <AdminReport />}
          {tab === "Video" && <VideoTab />}
          {tab === "Backup" && <BackupTab onUsersChanged={refreshCounts} />}
          {tab === "Sub Admin" && <SubAdminTab />}
          {tab === "Settings" && <SettingsTab />}
        </div>
      </main>
    </div>
  );
}

function matchesSearch(q: string, texts: unknown[], dates: unknown[]): boolean {
  const n = q.trim().toLowerCase().replace(/^@/, "");
  if (!n) return true;
  const hay: string[] = texts.map((t) => String(t ?? "").toLowerCase());
  for (const d of dates) {
    if (!d) continue;
    const dt = new Date(String(d));
    if (isNaN(dt.getTime())) continue;
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const y = dt.getFullYear();
    hay.push(`${y}-${mm}-${dd}`, `${dd}/${mm}/${y}`, `${dd}-${mm}-${y}`, `${dt.getDate()}/${dt.getMonth() + 1}/${y}`, dt.toLocaleString().toLowerCase());
  }
  return hay.some((h) => h.includes(n));
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-xl border border-border bg-secondary/40 px-4 py-2 text-sm sm:max-w-sm"
    />
  );
}

type AdminFilter = "all" | "most_success" | "most_fail" | "premium" | "negative";

// Admin-only mark. It is never shown on any earner page.
function NegativeTag({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="inline-block rounded-full border border-destructive/60 bg-destructive/20 px-2 py-0.5 text-[10px] font-black uppercase text-destructive">-ve</span>;
}

// Reads the admin flags for these earners; before the Smart Coins SQL is run the -ve column is simply left out.
async function readUserFlags(columns: string, names: string[]): Promise<any[]> {
  const first = await supabase.from("app_users").select(`${columns},negative_mark`).in("username", names);
  if (!first.error) return first.data ?? [];
  const { data } = await supabase.from("app_users").select(columns).in("username", names);
  return data ?? [];
}

function adminFlagText(u: any): string {
  return `${u?.admin_tag === "most_success" ? "most success" : ""} ${u?.admin_tag === "most_fail" ? "most fail" : ""} ${isPremiumActive(u) ? "premium" : ""} ${u?.instanto_pro === true ? "instanto pro" : ""} ${u?.negative_mark === true ? "-ve negative" : ""}`;
}

function matchesAdminFilter(u: any, filter: AdminFilter): boolean {
  if (filter === "all") return true;
  if (filter === "premium") return isPremiumActive(u);
  if (filter === "negative") return u?.negative_mark === true;
  return u?.admin_tag === filter;
}

function AdminFilterChips({ value, onChange }: { value: AdminFilter; onChange: (value: AdminFilter) => void }) {
  const options: { value: AdminFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "most_success", label: "★ Most success" },
    { value: "most_fail", label: "⚠ Most fail" },
    { value: "premium", label: "★ Premium" },
    { value: "negative", label: "-ve" },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${value === option.value ? "border-primary bg-primary/15 text-primary" : "border-border bg-secondary/40 text-muted-foreground"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function BackupTab({ onUsersChanged }: { onUsersChanged?: () => void }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [lastTask, setLastTask] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("app_users")
      .select("username,name,phone,wallet,tasks_done,created_at,washed_out_at")
      .not("washed_out_at", "is", null)
      .order("washed_out_at", { ascending: true });
    if (error) { toast.error(error.message); setRows([]); return; }
    const list = data ?? [];
    setRows(list);
    const names = list.map((r: any) => String(r.username));
    const latest: Record<string, string> = {};
    for (let i = 0; i < names.length; i += 100) {
      const { data: tasks } = await supabase.from("task_assignments")
        .select("user_username,assigned_at")
        .in("user_username", names.slice(i, i + 100))
        .order("assigned_at", { ascending: false })
        .limit(1000);
      for (const t of tasks ?? []) {
        const u = String((t as any).user_username);
        if (!latest[u]) latest[u] = String((t as any).assigned_at);
      }
    }
    setLastTask(latest);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function recover(username: string) {
    setBusy(username);
    const { error } = await supabase.from("app_users")
      .update({ washed_out_at: null, recovered_at: new Date().toISOString() })
      .eq("username", username);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`@${username} recovered`);
    await load();
    onUsersChanged?.();
  }

  if (rows === null) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const visibleRows = rows.filter((u) => matchesSearch(q, [u.username, u.name, u.phone], [u.created_at, u.washed_out_at]));
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Washed-out accounts stay here for 48 hours before permanent deletion. Recover brings the account back with the same wallet and tasks.</p>
      <SearchBox value={q} onChange={setQ} placeholder="Search username, name, phone or date" />
      {rows.length > 0 && <div className="text-xs text-muted-foreground">{visibleRows.length} of {rows.length} accounts in backup</div>}
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No accounts in backup.</p>}
      {rows.length > 0 && visibleRows.length === 0 && <p className="text-sm text-muted-foreground">No matching accounts in backup.</p>}
      {visibleRows.map((u) => {
        const deleteAt = Date.parse(u.washed_out_at) + BACKUP_HOLD_MS;
        const hoursLeft = Math.max(0, Math.ceil((deleteAt - Date.now()) / 3600000));
        const last = lastTask[u.username];
        const details = [
          `Name: ${u.name || "—"}`,
          `ID: @${u.username}`,
          `Mobile: ${u.phone || "Not added"}`,
          `Wallet balance: ₹${Number(u.wallet ?? 0).toLocaleString("en-IN")}`,
          `Tasks done: ${u.tasks_done ?? 0}`,
          `Last task taken: ${last ? new Date(last).toLocaleString() : "No task found"}`,
          `Registered: ${u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}`,
          `Washed out: ${new Date(u.washed_out_at).toLocaleString()}`,
          `Permanent delete in: ${hoursLeft} h`,
        ].join("\n");
        return (
          <div key={u.username} className="rounded-2xl border border-border bg-background/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{u.name || "—"} <span className="text-muted-foreground">@{u.username}</span></div>
                <div className="text-xs text-muted-foreground">📞 {u.phone || "Not added"}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => { navigator.clipboard.writeText(details).then(() => toast.success("Account details copied"), () => toast.error("Couldn't copy")); }}
                  className="rounded-full border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary"
                >
                  Copy
                </button>
                <button
                  onClick={() => recover(u.username)}
                  disabled={busy === u.username}
                  className="rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {busy === u.username ? "Recovering…" : "Recover"}
                </button>
              </div>
            </div>
            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div>Wallet balance: <b className="text-primary">₹{Number(u.wallet ?? 0).toLocaleString("en-IN")}</b></div>
              <div>Tasks done: <b>{u.tasks_done ?? 0}</b></div>
              <div>Last task taken: <b>{last ? new Date(last).toLocaleString() : "No task found"}</b></div>
              <div>Registered: <b>{u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</b></div>
              <div>Washed out: <b>{new Date(u.washed_out_at).toLocaleString()}</b></div>
              <div>Permanent delete in: <b className="text-destructive">{hoursLeft} h</b></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function UsersTab({ onUsersChanged }: { onUsersChanged?: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [backupCount, setBackupCount] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const [instantoFilter, setInstantoFilter] = useState<"all" | "instanto" | "non_instanto">("all");
  const [premiumTarget, setPremiumTarget] = useState<any | null>(null);
  const [premiumDuration, setPremiumDuration] = useState<PremiumDuration>("1m");
  const [savingPremium, setSavingPremium] = useState(false);
  const [instantoBusy, setInstantoBusy] = useState("");
  const [scratches, setScratches] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [adminGen, setAdminGen] = useState<number | null>(null);

  // Current admin referral generation: earners who joined with an older (reset) admin code are not labelled.
  useEffect(() => {
    supabase.rpc("dwc_get_admin_referral" as any, staffCreds() as any).then(({ data, error }) => {
      const gen = Number((data as any)?.gen);
      if (!error && Number.isFinite(gen)) setAdminGen(gen);
    });
  }, []);

  const referredBy = (u: any): string => {
    if (u.referred_by) return names[u.referred_by] ? `${names[u.referred_by]} (@${u.referred_by})` : `@${u.referred_by}`;
    if (adminGen !== null && u.admin_ref_gen != null && Number(u.admin_ref_gen) === adminGen) return "Admin";
    return "";
  };

  const loadScratches = useCallback(async () => {
    const counts: Record<string, number> = {};
    const since = scratchHistoryCutoff();
    for (let page = 0; page < 20; page++) {
      const { data, error } = await supabase.from("scratch_cards").select("user_username")
        .gte("scratched_at", since).order("scratched_at", { ascending: true }).order("id", { ascending: true })
        .range(page * 1000, page * 1000 + 999);
      if (error || !data) break;
      for (const r of data as any[]) counts[r.user_username] = (counts[r.user_username] ?? 0) + 1;
      if (data.length < 1000) break;
    }
    setScratches(counts);
  }, []);
  useEffect(() => { loadScratches(); }, [loadScratches]);

  const load = useCallback(async () => {
    await supabase.from("app_users")
      .update({ is_premium: false, premium_expires_at: null })
      .eq("is_premium", true)
      .not("premium_expires_at", "is", null)
      .lt("premium_expires_at", new Date().toISOString());
    const { data, error } = await supabase.from("app_users").select("*").order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else {
      const map: Record<string, string> = {};
      for (const r of (data ?? []) as any[]) map[r.username] = String(r.name ?? "");
      setNames(map);
      const activeRows = (data ?? []).filter((r: any) => !r.washed_out_at);
      setBackupCount((data ?? []).length - activeRows.length);
      setRows(activeRows);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function enablePremium() {
    if (!premiumTarget || savingPremium) return;
    setSavingPremium(true);
    const expiresAt = premiumExpiry(premiumDuration);
    const { error } = await supabase.from("app_users")
      .update({ is_premium: true, premium_expires_at: expiresAt })
      .eq("username", premiumTarget.username);
    setSavingPremium(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Premium enabled for @${premiumTarget.username}`);
    setPremiumTarget(null);
    load();
  }

  async function removePremium(u: any) {
    const { error } = await supabase.from("app_users").update({ is_premium: false, premium_expires_at: null }).eq("username", u.username);
    if (error) { toast.error(error.message); return; }
    toast.success(`Premium removed for @${u.username}`);
    load();
  }

  async function toggleInstanto(u: any) {
    if (instantoBusy) return;
    setInstantoBusy(u.username);
    const { error } = await supabase.rpc("dwc_set_instanto" as any, {
      ...staffCreds(), p_target: u.username, p_enabled: u.instanto_pro !== true,
    } as any);
    setInstantoBusy("");
    if (error) { toast.error(isMissingFn(error) ? "Run the automated verification SQL update first." : error.message); return; }
    toast.success(`Instanto Pro ${u.instanto_pro ? "disabled" : "enabled"} for @${u.username}`);
    await load();
  }

  async function togglePause(u: any) {
    const paused = u.is_paused !== true;
    const { error } = await supabase.from("app_users").update({ is_paused: paused }).eq("username", u.username);
    if (error) { toast.error(error.message); return; }
    toast.success(paused ? `@${u.username} paused` : `@${u.username} resumed`);
    load();
  }

  async function setTag(u: any, tag: string) {
    const { error } = await supabase.from("app_users").update({ admin_tag: tag || null }).eq("username", u.username);
    if (error) { toast.error(error.message); return; }
    toast.success(`Tag updated for @${u.username}`);
    load();
  }

  async function toggleNegative(u: any) {
    const on = u.negative_mark !== true;
    const { error } = await supabase.rpc("dwc_set_negative" as any, { ...staffCreds(), p_target: u.username, p_on: on } as any);
    if (error) { toast.error(isMissingFn(error) ? "Run the Smart Coins SQL update first." : error.message); return; }
    toast.success(on ? `@${u.username} marked -ve` : `-ve mark removed for @${u.username}`);
    load();
  }

  async function del(u: any) {
    if (deleting) return;
    setDeleting(true);
    await supabase.from("task_assignments").delete().eq("user_username", u.username);
    await supabase.from("wallet_history").delete().eq("user_username", u.username);
    await supabase.from("withdrawals").delete().eq("user_username", u.username);
    const { error } = await supabase.from("app_users").delete().eq("username", u.username);
    setDeleting(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(`Deleted @${u.username}`);
      setDeleteTarget(null);
      await load();
      onUsersChanged?.();
    }
  }

  const visibleRows = rows.filter((u) =>
    matchesAdminFilter(u, filter)
    && (instantoFilter === "all" || (instantoFilter === "instanto") === (u.instanto_pro === true))
    && matchesSearch(q, [u.username, u.name, u.phone, u.district, adminFlagText(u), referredBy(u) ? `referred by ${referredBy(u)}` : ""], [u.created_at]),
  );

  return (
    <div className="space-y-4">
      <SearchBox value={q} onChange={setQ} placeholder="Search username, name, phone, district, referrer, tag or date" />
      <AdminFilterChips value={filter} onChange={setFilter} />
      <div className="flex flex-wrap items-center gap-2" aria-label="Filter users by Instanto Pro">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">Instanto:</span>
        {([["all", "All"], ["instanto", "Instanto Pro"], ["non_instanto", "Non-Instanto"]] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setInstantoFilter(value)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${instantoFilter === value ? "border-primary bg-primary/15 text-primary" : "border-border bg-secondary/40 text-muted-foreground"}`}>{label}</button>
        ))}
      </div>
      <div className="text-sm text-muted-foreground">
        {visibleRows.length} of {rows.length} earners outside Backup · {backupCount} in Backup · {rows.length + backupCount} registered in total
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {visibleRows.map((u) => {
          const premium = isPremiumActive(u);
          const ref = referredBy(u);
          return (
            <article key={u.username} className={`glass rounded-2xl p-4 sm:p-5 ${u.is_paused ? "opacity-90" : ""}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/15 font-display text-lg font-bold text-primary">
                    {String(u.name ?? "?").trim().charAt(0).toUpperCase() || "?"}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold">{u.name}</div>
                    <div className="font-mono text-sm font-bold text-primary">@{u.username}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <AddMoneyModal user={u} onDone={load} />
                  <button onClick={() => setDeleteTarget(u)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" title="Delete user" aria-label={`Delete user ${u.username}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {(premium || u.instanto_pro === true || u.is_paused || u.admin_tag || u.save_money === true || u.negative_mark === true) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <NegativeTag show={u.negative_mark === true} />
                  {premium && <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] font-bold uppercase text-gold">★ Premium</span>}
                  {u.instanto_pro === true && <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary"><Zap className="h-3 w-3" /> Instanto Pro</span>}
                  {u.admin_tag === "most_success" && <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">★ Most success</span>}
                  {u.admin_tag === "most_fail" && <span className="rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[10px] font-bold uppercase text-destructive">⚠ Most fail</span>}
                  {u.is_paused && <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">Paused</span>}
                  <SaveMoneyTag show={u.save_money === true} />
                </div>
              )}

              <div className="mt-3 grid gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-2">
                <div className="flex min-w-0 items-center gap-1.5"><Phone className="h-3.5 w-3.5 shrink-0" /> <span className="truncate text-foreground">{u.phone}</span></div>
                <div className="flex min-w-0 items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{u.district ? `District: ${u.district}` : "District: not added"}</span></div>
                <div className="flex min-w-0 items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Joined {new Date(u.created_at).toLocaleString()}</span></div>
                <div className="flex min-w-0 items-center gap-1.5"><UserPlus className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Referred by: <b className={ref ? "text-foreground" : ""}>{ref || "—"}</b></span></div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-primary/25 bg-primary/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Wallet</div>
                  <div className="mt-0.5 truncate font-display text-lg font-bold text-primary">₹{u.wallet}</div>
                </div>
                <div className="rounded-xl border border-border bg-background/40 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Tasks done</div>
                  <div className="mt-0.5 font-display text-lg font-bold">{u.tasks_done}</div>
                </div>
                <div className="rounded-xl border border-border bg-background/40 p-3">
                  <div className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">Scratches ({SCRATCH_HISTORY_DAYS}d)</div>
                  <div className={`mt-0.5 font-display text-lg font-bold ${scratches[u.username] ? "text-primary" : ""}`}>{scratches[u.username] ?? 0}</div>
                </div>
              </div>

              <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Premium (washout protection)</div>
                    <button
                      onClick={() => u.is_premium ? removePremium(u) : setPremiumTarget(u)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${premium ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}
                    >
                      {premium ? "Premium: ON" : "Premium: OFF"}
                    </button>
                    {premium && (
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {u.premium_expires_at ? `Until ${new Date(u.premium_expires_at).toLocaleDateString()}` : "Lifetime"}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Instanto Pro (instant result)</div>
                    {getSession()?.role === "admin" ? <button
                      disabled={instantoBusy === u.username}
                      onClick={() => toggleInstanto(u)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-60 ${u.instanto_pro === true ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}
                    >
                      <Zap className="h-3 w-3" />{instantoBusy === u.username ? "Saving…" : u.instanto_pro === true ? "Instanto: ON" : "Instanto: OFF"}
                    </button> : <span className="text-xs text-muted-foreground">{u.instanto_pro === true ? "Enabled" : "Not enabled"}</span>}
                  </div>
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Admin tag</div>
                    <select aria-label={`Admin tag for ${u.username}`} value={u.admin_tag ?? ""} onChange={(e) => setTag(u, e.target.value)} className="rounded-lg border border-border bg-secondary/40 px-2 py-1 text-xs">
                      <option value="">No tag</option>
                      <option value="most_fail">Most time fail</option>
                      <option value="most_success">Most time success</option>
                    </select>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">-ve mark (only admin sees it)</div>
                    <button onClick={() => toggleNegative(u)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${u.negative_mark === true ? "border-destructive/60 bg-destructive/20 text-destructive" : "border-border text-muted-foreground"}`}>
                      {u.negative_mark === true ? "-ve: ON" : "-ve: OFF"}
                    </button>
                    {u.coins != null && <div className="mt-2 text-[11px] text-muted-foreground">Smart Coins: <b className="text-gold">{coinCount(u.coins)}</b></div>}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Task access</div>
                  <div className="flex flex-col items-start gap-2">
                    <SponsoredControls user={u} allowExpiry={getSession()?.role === "admin"} onDone={load} />
                    {getSession()?.role === "admin" && <SaveMoneyToggle user={u} onDone={load} />}
                    <button onClick={() => togglePause(u)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${u.is_paused ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-border text-muted-foreground"}`}>
                      {u.is_paused ? "Resume user" : "Pause user"}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {visibleRows.length === 0 && <div className="rounded-2xl border border-border p-8 text-center text-sm text-muted-foreground xl:col-span-2">No earners match this search.</div>}
      </div>

      {premiumTarget && (
        <ModalAdmin onClose={() => !savingPremium && setPremiumTarget(null)}>
          <h3 className="font-display text-lg font-bold">Enable Premium for @{premiumTarget.username}</h3>
          <p className="mt-2 text-sm text-muted-foreground">Choose how long washout protection stays active.</p>
          <Field label="Premium validity">
            <select className={inputCls} value={premiumDuration} onChange={(e) => setPremiumDuration(e.target.value as PremiumDuration)}>
              <option value="15d">15 days</option>
              <option value="1m">1 month</option>
              <option value="2m">2 months</option>
              <option value="6m">6 months</option>
              <option value="lifetime">Lifetime</option>
            </select>
          </Field>
          <button disabled={savingPremium} onClick={enablePremium} className="btn-premium mt-4 w-full disabled:opacity-60">
            {savingPremium ? "Saving…" : "Enable Premium"}
          </button>
        </ModalAdmin>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="glass w-full max-w-md rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold">Delete earner @{deleteTarget.username}?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This permanently deletes the user account, their task assignments, wallet history, and withdrawal requests.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={() => del(deleteTarget)}
                className="rounded-full border border-destructive/50 px-4 py-2 text-sm text-destructive-foreground disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Wallet credits go through the secure database function; before its SQL is run, the old direct write is used.
async function creditWallet(target: string, amount: number, type: string, note: string, countTask: boolean): Promise<string | null> {
  const { error } = await supabase.rpc("dwc_staff_credit" as any, {
    ...staffCreds(), p_target: target, p_amount: amount, p_type: type, p_note: note, p_count_task: countTask,
  } as any);
  if (!error) return null;
  if (!isMissingFn(error)) return error.message;
  const { data: u } = await supabase.from("app_users").select("wallet,tasks_done").eq("username", target).maybeSingle();
  if (!u) return "User not found";
  const patch: any = { wallet: Number(u.wallet) + amount };
  if (countTask) patch.tasks_done = Number(u.tasks_done) + 1;
  const { error: e2 } = await supabase.from("app_users").update(patch).eq("username", target);
  if (e2) return e2.message;
  const { error: historyError } = await supabase.from("wallet_history").insert({ user_username: target, amount, type, note });
  return historyError ? `Wallet credited, but history could not be saved: ${historyError.message}. Do not credit again.` : null;
}

function AddMoneyModal({ user, onDone }: { user: any; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState("");
  const [reason, setReason] = useState("");

  async function submit() {
    const n = Number(amt);
    if (!n || n <= 0) { toast.error("Enter a valid amount"); return; }
    if (!reason.trim()) { toast.error("Reason is required"); return; }
    const err1 = await creditWallet(user.username, n, "admin_credit", reason.slice(0, 50), false);
    if (err1) { toast.error(err1); return; }
    toast.success(`Added ₹${n}`);
    setOpen(false);
    onDone();
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary hover:bg-primary/20">+ Money</button>
      {open && <ModalAdmin onClose={() => setOpen(false)}>
        <h3 className="font-display text-lg font-bold">Add money to @{user.username}</h3>
        <Field label="Amount (₹)"><input type="number" className={inputCls} value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
        <Field label="Reason (max 50)"><input maxLength={50} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <button className="btn-premium mt-4 w-full" onClick={submit}>Credit</button>
      </ModalAdmin>}
    </>
  );
}

function TasksTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [type, setType] = useState<"free" | "paid">("free");
  const [f, setF] = useState({
    name: "",
    image_url: "",
    required_views: "",
    payout: "",
    unlock_amount: "",
    max_takers: "",
    ends_on: "",
    district: "",
    caption_required: false,
    commission_sale: false,
    commission_phone: "",
    commission_percent: "",
    coin_reward: "",
    hide_from_negative: false,
  });
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<any | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [captionBusy, setCaptionBusy] = useState("");

  const load = () => supabase.from("tasks").select("*").order("created_at", { ascending: false }).then(({ data }) => setRows(data ?? []));
  useEffect(() => { load(); }, []);

  async function add() {
    const active = rows.filter((r) => r.type === type).length;
    const limit = type === "free" ? MAX_FREE_TASKS : MAX_PAID_TASKS;
    if (active >= limit) { toast.error(`Max ${limit} ${type} tasks reached. Delete one first.`); return; }
    if (f.commission_sale && (!f.commission_phone.trim() || !f.commission_percent)) {
      toast.error("Please enter both commission amount and contact phone number.");
      return;
    }
    const { error } = await supabase.from("tasks").insert({
      type,
      name: f.name,
      image_url: f.image_url,
      required_views: Number(f.required_views),
      payout: Number(f.payout),
      unlock_amount: type === "paid" ? Number(f.unlock_amount) : 0,
      max_takers: Math.max(0, Number(f.max_takers) || 0),
      caption_required: Boolean(f.caption_required),
      ...(coinCount(f.coin_reward) > 0 ? { coin_reward: coinCount(f.coin_reward) } : {}),
      ...(f.hide_from_negative ? { hide_from_negative: true } : {}),
      commission_sale: Boolean(f.commission_sale),
      commission_phone: f.commission_sale ? f.commission_phone.trim() : null,
      commission_percent: f.commission_sale ? Number(f.commission_percent) || 0 : null,
      ...(f.district ? { district: f.district } : {}),
      ...(f.ends_on ? { ends_at: new Date(`${f.ends_on}T23:59:59`).toISOString() } : {}),
    });
    if (error) toast.error(/coin_reward|hide_from_negative/.test(error.message) ? "Run the Smart Coins SQL update first." : error.message);
    else {
      toast.success("Added");
      setF({
        name: "",
        image_url: "",
        required_views: "",
        payout: "",
        unlock_amount: "",
        max_takers: "",
        ends_on: "",
        district: "",
        caption_required: false,
        commission_sale: false,
        commission_phone: "",
        commission_percent: "",
        coin_reward: "",
        hide_from_negative: false,
      });
      load();
    }
  }

  async function del(t: any) {
    if (deleting) return;

    const { data: taken, error: takenError } = await supabase
      .from("task_assignments")
      .select("id")
      .eq("task_id", t.id)
      .in("status", ["assigned", "submitted"])
      .limit(1);

    if (takenError) {
      toast.error(`Could not check task assignments: ${takenError.message}`);
      return;
    }

    if (taken && taken.length > 0) {
      toast.error("Cannot delete — task currently taken by a user.");
      return;
    }

    setDeleting(true);

    const { data, error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", t.id)
      .select("id");

    setDeleting(false);

    if (error) {
      console.error("Task deletion failed:", error);
      toast.error(`Delete failed: ${error.message}`);
      return;
    }

    if (!data || data.length === 0) {
      toast.error("No task was deleted. Please refresh and try again.");
      await load();
      return;
    }

    toast.success("Task deleted successfully");
    setDeleteTarget(null);
    await load();
  }

  function openReschedule(task: any) {
    const currentEnd = Date.parse(task.ends_at ?? "");
    const base = Number.isFinite(currentEnd) && currentEnd > Date.now() ? new Date(currentEnd) : new Date(Date.now() + 86400000);
    const localDate = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
    setRescheduleDate(localDate);
    setRescheduleTarget(task);
  }

  async function reschedule() {
    if (!rescheduleTarget || !rescheduleDate || rescheduling) return;
    const end = new Date(`${rescheduleDate}T23:59:59`);
    if (end.getTime() <= Date.now()) { toast.error("Choose a future end date"); return; }
    setRescheduling(true);
    const { error } = await supabase.rpc("dwc_reschedule_task" as any, {
      ...staffCreds(), p_task_id: String(rescheduleTarget.id), p_ends_at: end.toISOString(),
    } as any);
    setRescheduling(false);
    if (error) { toast.error(isMissingFn(error) ? "Run the automated verification SQL update first." : error.message); return; }
    toast.success("Task rescheduled. Previous participants can now retake it.");
    setRescheduleTarget(null);
    await load();
  }

  async function toggleCaption(task: any) {
    if (captionBusy) return;
    setCaptionBusy(String(task.id));
    const { error } = await supabase.from("tasks").update({ caption_required: task.caption_required !== true }).eq("id", task.id);
    setCaptionBusy("");
    if (error) { toast.error(error.message); return; }
    toast.success(task.caption_required === true ? "Caption task turned off" : "Caption task enabled");
    await load();
  }

  async function toggleNegativeHide(task: any) {
    if (captionBusy) return;
    setCaptionBusy(String(task.id));
    const { error } = await supabase.from("tasks").update({ hide_from_negative: task.hide_from_negative !== true }).eq("id", task.id);
    setCaptionBusy("");
    if (error) { toast.error(/hide_from_negative/.test(error.message) ? "Run the Smart Coins SQL update first." : error.message); return; }
    toast.success(task.hide_from_negative === true ? "Task is shown to -ve users again" : "Task hidden from -ve users");
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="glass rounded-3xl p-6">
        <div className="flex gap-2">
          {(["free", "paid"] as const).map((k) => (
            <button key={k} onClick={() => setType(k)} className={`rounded-full px-4 py-1.5 text-sm ${type === k ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{k.toUpperCase()} ({rows.filter((r) => r.type === k).length}/{k === "free" ? MAX_FREE_TASKS : MAX_PAID_TASKS})</button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Task name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Status image (Google Drive URL)"><input className={inputCls} value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
          <Field label="Required views"><input type="number" className={inputCls} value={f.required_views} onChange={(e) => setF({ ...f, required_views: e.target.value })} /></Field>
          <Field label="Payout (₹)"><input type="number" className={inputCls} value={f.payout} onChange={(e) => setF({ ...f, payout: e.target.value })} /></Field>
          {type === "paid" && <Field label="Unlock amount (₹)"><input type="number" className={inputCls} value={f.unlock_amount} onChange={(e) => setF({ ...f, unlock_amount: e.target.value })} /></Field>}
          <Field label="Max takers (0 = unlimited)"><input type="number" className={inputCls} value={f.max_takers} onChange={(e) => setF({ ...f, max_takers: e.target.value })} /></Field>
          <Field label="End date (optional — no new takers after this day)"><input type="date" className={inputCls} value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} /></Field>
          <Field label="District (optional — only Save Money users of this district)"><DistrictSelect value={f.district} onChange={(v) => setF({ ...f, district: v })} /></Field>
        </div>

        <div className="mt-4 rounded-2xl border border-border/50 bg-background/30 p-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4 rounded accent-primary" checked={f.caption_required} onChange={(e) => setF({ ...f, caption_required: e.target.checked })} />
            <span>Caption task</span>
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Earners will be told that the caption is required and available from your WhatsApp group.</p>
        </div>

        <div className="mt-4 rounded-2xl border border-gold/30 bg-gold/5 p-4">
          <div className="text-sm font-medium">Smart Coins reward (optional)</div>
          <div className="mt-2 max-w-xs"><Field label="Coins given when the task is approved (0 = none)"><input type="number" min={0} step={1} className={inputCls} value={f.coin_reward} onChange={(e) => setF({ ...f, coin_reward: e.target.value })} placeholder="e.g. 5" /></Field></div>
          <p className="mt-2 text-xs text-muted-foreground">Earners see the payout together with the coins, for example ₹45 + 5 coins.</p>
        </div>

        <div className="mt-4 rounded-2xl border border-border/50 bg-background/30 p-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4 rounded accent-primary" checked={f.hide_from_negative} onChange={(e) => setF({ ...f, hide_from_negative: e.target.checked })} />
            <span>Don't show to -ve users</span>
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Earners you marked -ve in Users will not see this task.</p>
        </div>

        <div className="mt-4 rounded-2xl border border-border/50 bg-background/30 p-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 rounded accent-primary"
              checked={f.commission_sale}
              onChange={(e) => setF({ ...f, commission_sale: e.target.checked })}
            />
            <span>Commission sale option (optional)</span>
          </label>
          {f.commission_sale && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Commission amount on sale (₹)">
                <input
                  type="number"
                  min={1}
                  placeholder="e.g. 150"
                  className={inputCls}
                  value={f.commission_percent}
                  onChange={(e) => setF({ ...f, commission_percent: e.target.value })}
                />
              </Field>
              <Field label="Business contact phone number (when sales happen)">
                <input
                  placeholder="WhatsApp / Phone number"
                  className={inputCls}
                  value={f.commission_phone}
                  onChange={(e) => setF({ ...f, commission_phone: e.target.value })}
                />
              </Field>
            </div>
          )}
        </div>

        <button className="btn-premium mt-4" onClick={add}><Plus className="h-4 w-4" /> Add task</button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((t) => (
          <div key={t.id} className="glass overflow-hidden rounded-2xl">
            <DriveMedia url={t.image_url} alt={t.name} className="aspect-video w-full object-cover" />
            <div className="p-4">
              <div className="flex justify-between">
                <div>
                  <div className="text-xs uppercase text-primary">{t.type}</div>
                  <div className="font-semibold">{t.name}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button onClick={() => openReschedule(t)} className="inline-flex items-center gap-1 rounded-full border border-primary/40 px-2.5 py-1 text-[11px] font-semibold text-primary" title="Reschedule task"><CalendarClock className="h-3.5 w-3.5" />Reschedule</button>
                  <button onClick={() => setDeleteTarget(t)} className="text-destructive-foreground/80" title="Delete task"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">₹{t.payout} · {t.required_views}+ views{t.type === "paid" && ` · unlock ₹${t.unlock_amount}`}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {t.caption_required === true && <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">Caption task</span>}
                <button type="button" disabled={captionBusy === String(t.id)} onClick={() => toggleCaption(t)} className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-muted-foreground disabled:opacity-60">{captionBusy === String(t.id) ? "Saving…" : t.caption_required === true ? "Turn off caption task" : "Enable caption task"}</button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {coinCount(t.coin_reward) > 0 && <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-gold">+ {coinCount(t.coin_reward)} Smart Coins</span>}
                {t.hide_from_negative === true && <span className="rounded-full border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive">Hidden from -ve users</span>}
                <button type="button" disabled={captionBusy === String(t.id)} onClick={() => toggleNegativeHide(t)} className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-muted-foreground disabled:opacity-60">{t.hide_from_negative === true ? "Show to -ve users" : "Don't show to -ve users"}</button>
              </div>
              {t.district && <div className="mt-1 text-xs font-semibold text-amber-200">📍 {t.district} · Save Money district task</div>}
              {t.ends_at && <div className={`mt-1 text-xs font-semibold ${new Date(t.ends_at).getTime() <= Date.now() ? "text-rose-400" : "text-primary"}`}>{new Date(t.ends_at).getTime() <= Date.now() ? "Ended" : "Ends"} {new Date(t.ends_at).toLocaleDateString()}</div>}
              {t.rescheduled_at && <div className="mt-1 text-[11px] text-muted-foreground">Run {Number(t.run_number ?? 0) + 1} · Rescheduled {new Date(t.rescheduled_at).toLocaleString()}</div>}

              {t.commission_sale && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                  <span>Commission Sale: ₹{t.commission_percent}</span>
                  {t.commission_phone && <span>· 📞 {t.commission_phone}</span>}
                </div>
              )}

              <TakenList taskId={t.id} maxTakers={t.max_takers} taskRun={Number(t.run_number ?? 0)} />
            </div>
          </div>
        ))}
      </div>

      {rescheduleTarget && <ModalAdmin onClose={() => !rescheduling && setRescheduleTarget(null)}>
        <h3 className="font-display text-lg font-bold">Reschedule “{rescheduleTarget.name}”</h3>
        <p className="mt-2 text-sm text-muted-foreground">The task will run until the new end date. Previous participants can retake it, and their earlier submissions remain in history.</p>
        <div className="mt-4"><Field label="New end date"><input type="date" className={inputCls} value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} /></Field></div>
        <button disabled={rescheduling} onClick={reschedule} className="btn-premium mt-4 w-full disabled:opacity-60"><CalendarClock className="h-4 w-4" />{rescheduling ? "Rescheduling…" : "Reschedule and allow retakes"}</button>
      </ModalAdmin>}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="glass w-full max-w-md rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold">
              Delete task?
            </h3>

            <p className="mt-2 text-sm text-muted-foreground">
              This permanently deletes the task "{deleteTarget.name}". This action
              cannot be undone.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                disabled={deleting}
                onClick={() => del(deleteTarget)}
                className="rounded-full border border-destructive/50 px-4 py-2 text-sm text-destructive-foreground disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TakenList({ taskId, maxTakers, taskRun }: { taskId: string; maxTakers?: number; taskRun: number }) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    supabase
      .from("task_assignments")
      .select("user_username,whatsapp_number,status,assigned_at,task_run")
      .eq("task_id", taskId)
      .then(({ data }) => setRows(data ?? []));
  }, [taskId]);
  const active = rows.filter((r) => Number(r.task_run ?? 0) === taskRun && (r.status === "assigned" || r.status === "submitted")).length;
  const limited = (maxTakers ?? 0) > 0;
  if (rows.length === 0)
    return <div className="mt-3 text-xs text-muted-foreground">{limited ? `0/${maxTakers} taken` : "No takers."}</div>;
  return (
    <div className="mt-3">
      <div className="text-xs uppercase text-muted-foreground">{limited ? `Taken by · ${active}/${maxTakers}` : "Taken by"}</div>
      <ul className="mt-1 space-y-1 text-xs">
        {rows.map((r, i) => (
          <li key={i} className="text-primary">
            @{r.user_username} · {r.whatsapp_number} · {r.status}{Number(r.task_run ?? 0) !== taskRun ? " · previous run" : ""}
            {r.assigned_at && (
              <span className="text-muted-foreground">
                {" "}· Taken: {new Date(r.assigned_at).toLocaleString()}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function submissionReview(a: any) {
  const submittedViews = a.views === null || a.views === undefined || a.views === "" ? Number.NaN : Number(a.views);
  const requiredViews = a.task?.required_views === null || a.task?.required_views === undefined || a.task?.required_views === ""
    ? Number.NaN
    : Number(a.task.required_views);
  const assignedAt = a.assigned_at ? new Date(a.assigned_at).getTime() : Number.NaN;
  const submittedAt = a.submitted_at ? new Date(a.submitted_at).getTime() : Number.NaN;
  const durationMs = submittedAt - assignedAt;
  const hasValidViews = Number.isFinite(submittedViews) && Number.isFinite(requiredViews);
  const hasValidTimes = Number.isFinite(assignedAt) && Number.isFinite(submittedAt);
  const viewsMet = hasValidViews && submittedViews >= requiredViews;
  const withinWindow = hasValidTimes && durationMs >= 18 * 60 * 60 * 1000 && durationMs <= 24 * 60 * 60 * 1000;
  const duration = hasValidTimes && durationMs >= 0
    ? `${Math.floor(durationMs / (60 * 60 * 1000))} hrs ${Math.floor((durationMs % (60 * 60 * 1000)) / (60 * 1000))} min`
    : "—";

  return { submittedViews, requiredViews, hasValidViews, viewsMet, withinWindow, duration, passed: viewsMet && withinWindow };
}

function formatSubmissionDate(value: unknown) {
  if (typeof value !== "string" || !value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}

function csvCell(v: unknown) {
  const t = v === null || v === undefined ? "" : String(v);
  return `"${t.replace(/"/g, '""')}"`;
}

function ArchiveBar() {
  const [list, setList] = useState<any[]>([]);

  const load = async () => {
    const cutoff = taskHistoryCutoff();
    const { data } = await supabase
      .from("task_assignments")
      .select("*, task:tasks(*)")
      .in("status", ["approved", "rejected"])
      .gte("assigned_at", cutoff)
      .order("assigned_at", { ascending: false });
    setList(data ?? []);
  };
  useEffect(() => { load(); }, []);

  function download() {
    if (!list.length) return toast.error("No records to download");
    const head = ["DWC ID", "Task", "Status", "Reject reason", "Required views", "Submitted views", "Payout", "Taken at", "Submitted at", "Proof screenshot link"];
    const lines = list.map((a) => [
      a.user_username, a.task?.name, a.status, a.reject_reason,
      a.task?.required_views, a.views, a.task?.payout,
      a.assigned_at ? new Date(a.assigned_at).toLocaleString() : "",
      a.submitted_at ? new Date(a.submitted_at).toLocaleString() : "",
      a.proof_image_url,
    ].map(csvCell).join(","));
    const csv = "\uFEFF" + [head.map(csvCell).join(","), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `task-archive-last-${TASK_HISTORY_DAYS}-days-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  return (
    <div className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="font-display text-sm font-bold">Archive & Cleanup</div>
        <div className="text-xs text-muted-foreground">{list.length} completed records from the last {TASK_HISTORY_DAYS} days · older records are deleted automatically</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={download} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">Download CSV Archive</button>
      </div>
    </div>
  );
}

function automaticSubmissionState(a: any): "pending" | "held" | "approved" | "rejected" {
  if (a.status === "submitted" && a.verification_status) return "held";
  if (a.status === "approved" && a.verification_status === "approved") return "approved";
  if (a.status === "rejected" && a.verification_status === "rejected") return "rejected";
  return "pending";
}

function SubmissionsTab() {
  const smcMembers = useSaveMoneyMembers();
  const [rows, setRows] = useState<any[]>([]);
  const [previewProof, setPreviewProof] = useState<string | null>(null);
  const [userFlags, setUserFlags] = useState<Record<string, any>>({});
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const [resultFilter, setResultFilter] = useState<"pending" | "held" | "approved" | "rejected">("pending");
  const [overriding, setOverriding] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<any | null>(null);
  const [shotCheckOff, setShotCheckOff] = useState(false);
  const [taskTypeFilter, setTaskTypeFilter] = useState<"all" | "free" | "paid">("all");
  const [heldFilter, setHeldFilter] = useState<"all" | "approved" | "rejected">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dismissing, setDismissing] = useState(false);
  useEffect(() => {
    supabase.from("settings").select("value").eq("key", "screenshot_verification_off").maybeSingle()
      .then(({ data }) => setShotCheckOff(data?.value === true || data?.value === "true"));
  }, []);
  async function toggleShotCheck() {
    const next = !shotCheckOff;
    const { error } = await supabase.from("settings").upsert({ key: "screenshot_verification_off", value: next }, { onConflict: "key" });
    if (error) { toast.error(error.message); return; }
    setShotCheckOff(next);
    toast.success(next ? "Screenshot verification turned off" : "Screenshot verification turned on");
  }

  const load = async () => {
    await supabase.rpc("dwc_release_due_verifications" as any, {} as any);
    const { data } = await supabase
      .from("task_assignments")
      .select("*, task:tasks(*)")
      .is("admin_hidden_at", null)
      .or("status.eq.submitted,verification_status.not.is.null")
      .order("submitted_at", { ascending: false })
      .limit(1000);
    setRows(data ?? []);
    setSelected(new Set());
    const names = Array.from(new Set((data ?? []).map((a: any) => a.user_username)));
    if (names.length) {
      const us = await readUserFlags("username,name,admin_tag,is_premium,premium_expires_at,instanto_pro", names);
      const flags: Record<string, any> = {};
      us.forEach((u: any) => { flags[u.username] = u; });
      setUserFlags(flags);
    } else {
      setUserFlags({});
    }
  };
  useEffect(() => { load(); }, []);

  async function approve(a: any) {
    const payout = a.task?.payout ?? 0;
    // Claim the submission first: only one approval can switch it from "submitted".
    const { data: claimed, error: claimError } = await supabase.from("task_assignments")
      .update({ status: "approved" }).eq("id", a.id).eq("status", "submitted").select("id");
    if (claimError) { toast.error(claimError.message); return; }
    if (!claimed || claimed.length === 0) { toast.error("Already reviewed"); load(); return; }
    const creditErr = await creditWallet(a.user_username, payout, "task_payout", `Completed: ${a.task?.name ?? "task"}`, true);
    if (creditErr) { toast.error(`Approved, but credit failed: ${creditErr}`); load(); return; }
    toast.success("Approved and credited");
    load();
  }

  async function reject(a: any, reason: string) {
    const { data: done } = await supabase.from("task_assignments").update({ status: "rejected", reject_reason: reason }).eq("id", a.id).eq("status", "submitted").select("id");
    if (!done || done.length === 0) { toast.error("Already reviewed"); load(); return; }
    toast.success("Rejected");
    load();
  }

  async function overrideDelayed(a: any, decision: "approved" | "rejected") {
    if (overriding) return;
    setOverriding(String(a.id));
    const { error } = await supabase.rpc("dwc_override_delayed_verification" as any, {
      ...staffCreds(), p_assignment_id: String(a.id), p_decision: decision,
    } as any);
    setOverriding(null);
    if (error) {
      toast.error(isMissingFn(error) ? "Run the delayed-result admin controls SQL update first." : error.message);
      return;
    }
    toast.success(`Delayed result changed to ${decision}; it will be shown at the original release time`);
    load();
  }

  async function approveAutoRejected(a: any) {
    if (overriding) return;
    setOverriding(String(a.id));
    const { error } = await supabase.rpc("dwc_approve_auto_rejected" as any, {
      ...staffCreds(), p_assignment_id: String(a.id),
    } as any);
    setOverriding(null);
    if (error) {
      toast.error(isMissingFn(error) ? "Run the approve-auto-rejected SQL update first." : error.message);
      return;
    }
    toast.success("Changed to approved and amount credited to the wallet");
    setApproveTarget(null);
    load();
  }

  const visibleRows = rows
    .filter((a) => taskTypeFilter === "all" || (a.task?.type ?? "free") === taskTypeFilter)
    .filter((a) => matchesAdminFilter(userFlags[a.user_username], filter))
    .filter((a) => matchesSearch(q, [a.user_username, a.task?.name, a.whatsapp_number, adminFlagText(userFlags[a.user_username])], [a.submitted_at, a.assigned_at]))
    .sort((a, b) => Number(userFlags[b.user_username]?.admin_tag === "most_success") - Number(userFlags[a.user_username]?.admin_tag === "most_success"));

  const heldRows = visibleRows.filter((a) => automaticSubmissionState(a) === "held");
  const resultRows = visibleRows.filter((a) => automaticSubmissionState(a) === resultFilter
    && (resultFilter !== "held" || heldFilter === "all" || a.verification_status === heldFilter));
  const groupedRows = resultRows;
  const selectedRows = groupedRows.filter((a) => selected.has(String(a.id)));
  const allSelected = groupedRows.length > 0 && selectedRows.length === groupedRows.length;

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);
      groupedRows.forEach((a) => { if (allSelected) next.delete(String(a.id)); else next.add(String(a.id)); });
      return next;
    });
  }

  async function dismissSelected() {
    if (dismissing || selectedRows.length === 0) return;
    setDismissing(true);
    const ids = selectedRows.map((a) => String(a.id));
    const { error } = await supabase.from("task_assignments").update({ admin_hidden_at: new Date().toISOString() }).in("id", ids);
    setDismissing(false);
    if (error) { toast.error(error.message); return; }
    setRows((current) => current.filter((a) => !ids.includes(String(a.id))));
    setSelected(new Set());
    toast.success("Removed from admin submissions; earner task history is unchanged");
  }

  return (
    <div className="space-y-4">
      <ArchiveBar />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/40 p-3 text-sm">
        <span>Screenshot verification: <b>{shotCheckOff ? "OFF" : "ON"}</b> <span className="text-xs text-muted-foreground">(when off, only view count and time are checked; users are not told)</span></span>
        <button onClick={toggleShotCheck} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">{shotCheckOff ? "Turn on screenshot verification" : "Turn off screenshot verification"}</button>
      </div>
      <SearchBox value={q} onChange={setQ} placeholder="Search username, task, tag, premium or date" />
      <AdminFilterChips value={filter} onChange={setFilter} />
      <div className="flex flex-wrap items-center gap-2" aria-label="Filter submissions by task type">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">Task type:</span>
        {([["all", "All"], ["free", "Free"], ["paid", "Sponsored"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setTaskTypeFilter(value)} className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${taskTypeFilter === value ? "border-primary bg-primary/15 text-primary" : "border-border bg-secondary/40 text-muted-foreground"}`}>{label}</button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/40 p-3">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-primary" checked={allSelected} onChange={toggleAll} />Select all <span className="font-normal text-muted-foreground">({selectedRows.length} selected)</span></label>
        <button type="button" disabled={dismissing || selectedRows.length === 0} onClick={dismissSelected} className="rounded-lg border border-destructive/40 px-3 py-1.5 text-sm font-semibold text-destructive-foreground disabled:opacity-50">{dismissing ? "Deleting…" : "Delete selected"}</button>
        <p className="w-full text-xs text-muted-foreground">Delete hides submissions from this admin page only. They remain in the earner’s task history for {TASK_HISTORY_DAYS} days.</p>
      </div>
      <div className="text-sm text-muted-foreground">{groupedRows.length} submissions in this view</div>
      <div className="flex flex-wrap gap-2">
        {([
          ["pending", "Manual review"],
          ["held", "Pending delayed release"],
          ["approved", "Auto-approved"],
          ["rejected", "Auto-rejected"],
        ] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setResultFilter(value)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${resultFilter === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary/40 text-muted-foreground"}`}>{label} · {visibleRows.filter((a) => automaticSubmissionState(a) === value).length}</button>)}
      </div>
      {resultFilter === "held" && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Filter delayed results by scheduled verdict">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">Scheduled result:</span>
          {([["all", "All"], ["approved", "Approved"], ["rejected", "Rejected"]] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setHeldFilter(value)} className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${heldFilter === value ? (value === "rejected" ? "border-destructive bg-destructive/15 text-destructive" : "border-primary bg-primary/15 text-primary") : "border-border bg-secondary/40 text-muted-foreground"}`}>
              {label} · {value === "all" ? heldRows.length : heldRows.filter((a) => a.verification_status === value).length}
            </button>
          ))}
        </div>
      )}
      <section className="space-y-3 rounded-3xl border border-border p-4">
        <h2 className="font-display text-xl font-bold">Submissions</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {groupedRows.map((a) => {
          const review = submissionReview(a);
          const viewDifference = review.submittedViews - review.requiredViews;
          const submitter = userFlags[a.user_username];
          const submissionOutline =
            a.verification_status === "rejected"
              ? { outline: "2px solid var(--color-destructive)", outlineOffset: "-1px" }
              : a.verification_status === "approved"
                ? { outline: "2px solid var(--color-primary)", outlineOffset: "-1px" }
                : undefined;

          return (
            <div key={a.id} className="glass rounded-2xl p-4" style={submissionOutline}>
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-border pb-3">
                <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-primary" checked={selected.has(String(a.id))} onChange={() => toggleSelected(String(a.id))} />Select submission</label>
                <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold uppercase text-muted-foreground">{a.task?.type === "paid" ? "Sponsored" : "Free"}</span>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setPreviewProof(a.proof_image_url)}
                  className="group relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-xl border border-border/50 text-left focus:outline-none focus:ring-2 focus:ring-primary"
                  title="Click to view full screen"
                >
                  <DriveMedia url={a.proof_image_url} alt="Proof screenshot" className="h-full w-full object-cover transition duration-200 group-hover:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[10px] font-medium text-white backdrop-blur">
                    Click to view
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="break-words font-semibold">{a.task?.name ?? "Task submission"}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold">{submitter?.name ?? "—"}</span>
                        <NegativeTag show={submitter?.negative_mark === true} />
                        <span className="font-mono text-primary">@{a.user_username} · {a.whatsapp_number}</span>
                        <button type="button" onClick={() => { navigator.clipboard.writeText(`${submitter?.name ?? ""} ${a.whatsapp_number ?? ""}`.trim()).then(() => toast.success("Name and number copied"), () => toast.error("Couldn't copy")); }} className="rounded-full border border-primary/40 px-2 py-0.5 text-[10px] font-semibold text-primary">Copy</button>
                      </div>
                      {submitter?.admin_tag && (
                        <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${submitter.admin_tag === "most_success" ? "border-primary/40 bg-primary/10 text-primary" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>
                          {submitter.admin_tag === "most_success" ? "★ Most time success" : "⚠ Most time fail"}
                        </span>
                      )}
                      <div><SaveMoneyTag show={smcMembers.has(a.user_username)} /></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {submitter?.instanto_pro === true && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-bold uppercase text-primary">
                          <Zap className="h-3 w-3" />Instant Pro
                        </span>
                      )}
                      <span className="rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs font-semibold">₹{a.task?.payout ?? 0} payout</span>
                      {a.task?.type === "paid" && <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">₹{a.task?.unlock_amount ?? 0} unlock</span>}
                      {!a.verification_status && <span className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        review.passed
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-destructive/40 bg-destructive/10 text-destructive-foreground"
                      }`}>
                        AUTO CHECK · {review.passed ? "YES" : "NO"}
                      </span>}
                      {a.verification_status && <span className={`rounded-full border px-3 py-1 text-xs font-bold ${a.status === "submitted" ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : a.status === "approved" ? "border-primary/40 bg-primary/10 text-primary" : "border-destructive/40 bg-destructive/10 text-destructive-foreground"}`}>
                        {a.status === "submitted" ? "DELAYED RELEASE" : a.status === "approved" ? "AUTO-APPROVED" : "AUTO-REJECTED"}
                      </span>}
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">
                    {review.viewsMet ? "View target met" : "View target not met"} · {review.withinWindow ? "18–24 hr timing met" : "18–24 hr timing not met"}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-background/40 p-3">
                  <div className="text-[10px] font-semibold uppercase text-muted-foreground">Views</div>
                  <div className="mt-1 font-display text-xl font-bold tabular-nums">
                    {review.hasValidViews ? `${review.submittedViews.toLocaleString("en-IN")} / ${review.requiredViews.toLocaleString("en-IN")}` : "—"}
                  </div>
                  <div className={`mt-1 text-xs ${review.viewsMet ? "text-primary" : "text-destructive-foreground"}`}>
                    {review.hasValidViews
                      ? viewDifference >= 0
                        ? viewDifference === 0 ? "Required views reached" : `${viewDifference.toLocaleString("en-IN")} above required`
                        : `${Math.abs(viewDifference).toLocaleString("en-IN")} views short`
                      : "View details unavailable"}
                  </div>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/40 p-3">
                  <div className="text-[10px] font-semibold uppercase text-muted-foreground">Task timeline</div>
                  <div className="mt-2 text-xs text-muted-foreground">Taken</div>
                  <div className="text-xs font-medium">{formatSubmissionDate(a.assigned_at)}</div>
                  <div className="mt-2 text-xs text-muted-foreground">Screenshot submitted</div>
                  <div className="text-xs font-medium">{formatSubmissionDate(a.submitted_at)}</div>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/40 p-3">
                  <div className="text-[10px] font-semibold uppercase text-muted-foreground">Time to submit</div>
                  <div className="mt-1 font-display text-xl font-bold tabular-nums">{review.duration}</div>
                  <div className={`mt-1 text-xs ${review.withinWindow ? "text-primary" : "text-destructive-foreground"}`}>
                    {review.withinWindow ? "Within 18–24 hr window" : "Outside 18–24 hr window"}
                  </div>
                </div>
              </div>

              {a.verification_status && <div className={`mt-4 rounded-xl border p-3 text-xs ${a.status === "submitted" ? "border-amber-400/30 bg-amber-400/10" : a.status === "approved" ? "border-primary/30 bg-primary/10" : "border-destructive/30 bg-destructive/10"}`}>
                {a.status === "submitted" ? <>
                  <div className="font-semibold">System verification: {a.verification_status === "approved" ? `Approved · ₹${Number(a.task?.payout ?? 0).toLocaleString("en-IN")} will be credited` : "Rejected"} · will be shown to the user soon</div>
                  <div className="mt-1 text-muted-foreground">Release at {formatSubmissionDate(a.verification_release_at)} · Scanned views: {a.scanned_views ?? "—"}</div>
                  {submitter?.instanto_pro === true && <div className="mt-1 font-semibold text-primary">Instant Pro delayed result · held until the scheduled release time</div>}
                  {a.reject_reason && <div className="mt-1">Reason: {a.reject_reason}</div>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={overriding === String(a.id)}
                      className={a.verification_status === "rejected" ? "btn-premium text-xs" : "rounded-full bg-secondary px-3 py-1 text-xs"}
                      onClick={() => overrideDelayed(a, a.verification_status === "rejected" ? "approved" : "rejected")}
                    >
                      {overriding === String(a.id) ? "Saving…" : a.verification_status === "rejected" ? "Change to Approved" : "Change to Rejected"}
                    </button>
                    <span className="text-muted-foreground">The user sees only the final result after the set release time.</span>
                  </div>
                </> : a.status === "approved" ? <div className="font-semibold text-primary">Task approved automatically · ₹{Number(a.credited_amount ?? a.task?.payout ?? 0).toLocaleString("en-IN")} credited to the wallet · Scanned views: {a.scanned_views ?? "—"}</div> : <div className="flex flex-wrap items-center gap-2"><div><span className="font-semibold">Task rejected automatically.</span> {a.reject_reason || "No reason recorded."}</div>
                  <button type="button" className="btn-premium text-xs" disabled={overriding === String(a.id)} onClick={() => setApproveTarget(a)}>
                    {overriding === String(a.id) ? "Saving…" : "Change to Approved & Credit"}
                  </button></div>}
              </div>}
              {a.unlock_transaction_id && <div className="mt-3 break-all text-xs text-muted-foreground">Unlock transaction: {a.unlock_transaction_id}</div>}
              {!a.verification_status && a.status === "submitted" && <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn-premium text-xs" onClick={() => approve(a)}>Approve</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "target views not reached")}>Reject: Views</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "contact to know more")}>Reject: Contact</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "Drive link is private, broken or incorrect")}>Reject: Drive Link Not Correct</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "Submission was made outside the 18–24h window")}>Reject: Outside Time Window</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "task overtime 24+")}>Reject: Overtime 24+</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "task time issue -24")}>Reject: Time Issue -24</button>
                {a.task?.type === "paid" && (
                  <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => reject(a, "sponsor unlock payment was not received")}>Reject: No unlock payment</button>
                )}
              </div>}
            </div>
          );
        })}
      </div>
        {groupedRows.length === 0 && <p className="text-xs text-muted-foreground">No submissions in this group.</p>}
      </section>

      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="glass relative flex max-h-[90vh] w-full max-w-4xl flex-col items-center overflow-hidden rounded-3xl p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between pb-3">
              <h3 className="font-display text-base font-bold sm:text-lg">Submitted proof screenshot</h3>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="rounded-full border border-border bg-secondary/80 px-3 py-1 text-xs font-semibold hover:bg-secondary"
              >
                ✕ Close
              </button>
            </div>
            <div className="flex max-h-[75vh] w-full items-center justify-center overflow-auto rounded-2xl bg-black/40 p-2">
              <DriveMedia
                url={previewProof}
                alt="Submitted proof full view"
                className="max-h-[70vh] max-w-full rounded-xl object-contain shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {approveTarget && (
        <ModalAdmin onClose={() => !overriding && setApproveTarget(null)}>
          <h3 className="font-display text-lg font-bold">Approve this rejected task?</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Approve this rejected task and credit ₹{Number(approveTarget.task?.payout ?? 0).toLocaleString("en-IN")} to {approveTarget.user_username}?
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-premium text-xs"
              disabled={overriding === String(approveTarget.id)}
              onClick={() => approveAutoRejected(approveTarget)}
            >
              {overriding === String(approveTarget.id) ? "Saving…" : "Confirm & Credit"}
            </button>
            <button
              type="button"
              className="rounded-full bg-secondary px-3 py-1 text-xs"
              disabled={overriding === String(approveTarget.id)}
              onClick={() => setApproveTarget(null)}
            >
              Cancel
            </button>
          </div>
        </ModalAdmin>
      )}
    </div>
  );
}

function VideoTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [users, setUsers] = useState<Record<string, { name: string; district: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const assignments: any[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error: readError } = await supabase.from("task_assignments")
          .select("id,user_username,assigned_at,task:tasks(payout,unlock_amount)")
          .gte("assigned_at", taskHistoryCutoff())
          .order("assigned_at", { ascending: false })
          .order("id")
          .range(offset, offset + 999);
        if (readError) throw new Error("Unable to load the 15-day task summary. Please try again.");
        const page = data ?? [];
        assignments.push(...page);
        if (page.length < 1000) break;
      }

      const names = Array.from(new Set(assignments.map((row) => String(row.user_username))));
      const userMap: Record<string, { name: string; district: string | null }> = {};
      for (let index = 0; index < names.length; index += 100) {
        const { data, error: userError } = await supabase.from("app_users")
          .select("username,name,district")
          .in("username", names.slice(index, index + 100));
        if (userError) throw new Error("Unable to load earner names and districts. Please try again.");
        (data ?? []).forEach((user: any) => { userMap[String(user.username)] = { name: String(user.name ?? "Name unavailable"), district: user.district ?? null }; });
      }
      setRows(assignments);
      setUsers(userMap);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the Video summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const grouped = new Map<string, { name: string; district: string; tasks: number; profit: number }>();
  rows.forEach((row) => {
    const username = String(row.user_username);
    const user = users[username];
    const current = grouped.get(username) ?? { name: user?.name ?? "Name unavailable", district: user?.district?.trim() || "Not added", tasks: 0, profit: 0 };
    current.tasks += 1;
    current.profit += netTaskProfit(row.task?.payout, row.task?.unlock_amount);
    grouped.set(username, current);
  });
  const aggregates = Array.from(grouped.values()).sort((a, b) => b.tasks - a.tasks || b.profit - a.profit || a.name.localeCompare(b.name));
  const totalProfit = aggregates.reduce((sum, row) => sum + row.profit, 0);

  return (
    <section className="space-y-6" aria-label="Video task summary for the last 15 days">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Video</h2>
          <p className="mt-1 text-sm text-muted-foreground">Task activity and payout totals for the last {TASK_HISTORY_DAYS} days.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="btn-soft"><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />Refresh</button>
      </header>

      {error ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive-foreground">{error}</div> : loading ? <div role="status" className="py-16 text-center text-sm text-muted-foreground">Loading 15-day summary…</div> : <>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Total users", value: grouped.size.toLocaleString("en-IN"), note: "Users who took tasks in this period" },
            { label: "Total tasks taken", value: rows.length.toLocaleString("en-IN"), note: "All task assignments in this period" },
            { label: "Total net profit", value: `₹${totalProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, note: "Task payouts minus sponsored unlock amounts" },
          ].map((item) => <div key={item.label} className="glass rounded-2xl p-5"><div className="text-sm text-muted-foreground">{item.label}</div><div className="mt-3 font-display text-3xl font-bold tabular-nums">{item.value}</div><p className="mt-2 text-xs leading-5 text-muted-foreground">{item.note}</p></div>)}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="p-4">Name</th><th className="p-4">District</th><th className="p-4">Tasks taken</th><th className="p-4">Net profit</th></tr></thead>
            <tbody className="divide-y divide-border">
              {aggregates.map((row, index) => <tr key={`${row.name}-${row.district}-${index}`}><td className="p-4 font-semibold">{row.name}</td><td className="p-4 text-muted-foreground">{row.district}</td><td className="p-4 tabular-nums">{row.tasks.toLocaleString("en-IN")}</td><td className="p-4 font-semibold text-primary tabular-nums">₹{row.profit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td></tr>)}
            </tbody>
          </table>
          {aggregates.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No tasks were taken in the last {TASK_HISTORY_DAYS} days.</p>}
        </div>
        <p className="text-xs text-muted-foreground">Only names and districts are shown. Mobile numbers and usernames are hidden. Net profit is the task payout minus the sponsored unlock amount.</p>
      </>}
    </section>
  );
}

function BusinessesTab({ onBusinessChanged }: { onBusinessChanged?: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = () => supabase.from("businesses").select("*").order("created_at", { ascending: false }).then(({ data }) => setRows(data ?? []));
  useEffect(() => { load(); }, []);

  async function del(b: any) {
    if (deleting) return;
    setDeleting(true);
    await supabase.from("campaigns").delete().eq("business_username", b.username);
    const { error } = await supabase.from("businesses").delete().eq("username", b.username);
    setDeleting(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(`Deleted business @${b.username}`);
      setDeleteTarget(null);
      await load();
      window.dispatchEvent(new Event(BUSINESS_COUNT_CHANGED_EVENT));
      onBusinessChanged?.();
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">{rows.length} businesses registered</div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((b) => (
          <div key={b.id} className="glass rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="font-semibold">{b.name}</div>
                <button
                  onClick={() => setDeleteTarget(b)}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  title="Delete business"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="text-xs font-mono text-primary">@{b.username} · {b.phone}</div>
              <div className="mt-2 text-xs text-muted-foreground">Category: {b.category} · {b.employees} employees</div>
              <div className="text-xs text-muted-foreground">Target: {b.target_audience}</div>
            </div>
            <div className="mt-3 text-[11px] text-muted-foreground">Joined: {new Date(b.created_at).toLocaleDateString()}</div>
          </div>
        ))}
      </div>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="glass w-full max-w-md rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold">Delete business @{deleteTarget.username}?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This permanently deletes "{deleteTarget.name}" and all campaigns created under this business account.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={() => del(deleteTarget)}
                className="rounded-full border border-destructive/50 px-4 py-2 text-sm text-destructive-foreground disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CampaignsTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [viewsInput, setViewsInput] = useState<Record<string, string>>({});
  const [savingViews, setSavingViews] = useState<string | null>(null);

  const load = () => supabase.from("campaigns").select("*").order("created_at", { ascending: false }).then(({ data }) => setRows(data ?? []));
  useEffect(() => { load(); }, []);

  async function setStatus(c: any, status: string) {
    await supabase.from("campaigns").update({ status }).eq("id", c.id);
    toast.success(`Marked as ${status}`);
    load();
  }

  async function updateViews(c: any) {
    const raw = viewsInput[c.id];
    const val = Math.max(0, Number(raw) || 0);
    setSavingViews(c.id);
    const { error } = await supabase.from("campaigns").update({ views: val }).eq("id", c.id);
    setSavingViews(null);
    if (error) {
      toast.error(`Update failed: ${error.message}`);
    } else {
      toast.success(`Views updated to ${val}`);
      load();
    }
  }

  async function del(c: any) {
    if (!confirm(`Delete campaign "${c.package_name ?? "Campaign"}"?`)) return;
    const { error } = await supabase.from("campaigns").delete().eq("id", c.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Campaign deleted");
      load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">{rows.length} campaigns</div>
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((c) => (
          <div key={c.id} className="glass overflow-hidden rounded-2xl">
            <DriveMedia url={c.image_url} alt="Campaign ad" className="aspect-video w-full object-cover" />
            <div className="p-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold">{getCommissionSalePackageName(c.package_name ?? "Campaign")}</div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase text-primary">{c.status}</span>
                  <button onClick={() => del(c)} className="text-destructive-foreground/80 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              {isCommissionSalePackage(c.package_name) && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  Commission Sale Add-on
                </div>
              )}
              <div className="text-xs font-mono text-muted-foreground">@{c.business_username} · ₹{c.amount} · Txn: {c.transaction_id}</div>
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-secondary/30 p-2">
                <span className="text-xs text-muted-foreground">Views reached:</span>
                <input
                  type="number"
                  min={0}
                  className="w-28 rounded-lg border border-border bg-background px-2 py-1 text-xs"
                  placeholder={String(c.views ?? 0)}
                  value={viewsInput[c.id] ?? String(c.views ?? 0)}
                  onChange={(e) => setViewsInput({ ...viewsInput, [c.id]: e.target.value })}
                />
                <button
                  disabled={savingViews === c.id}
                  onClick={() => updateViews(c)}
                  className="rounded-lg bg-primary/20 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/30 disabled:opacity-50"
                >
                  {savingViews === c.id ? "Saving…" : "Update"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-premium text-xs" onClick={() => setStatus(c, "approved")}>Approve</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => setStatus(c, "rejected")}>Reject</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => setStatus(c, "running")}>Mark Running</button>
                <button className="rounded-full bg-secondary px-3 py-1 text-xs" onClick={() => setStatus(c, "completed")}>Mark Completed</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WithdrawalsTab() {
  const smcMembers = useSaveMoneyMembers();
  const [rows, setRows] = useState<any[]>([]);
  const [userFlags, setUserFlags] = useState<Record<string, any>>({});
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase.from("withdrawals").select("*").order("created_at", { ascending: false });
    setRows(data ?? []);
    const names = Array.from(new Set((data ?? []).map((w: any) => w.user_username)));
    if (names.length) {
      const users = await readUserFlags("username,name,phone,admin_tag,is_premium,premium_expires_at", names);
      const flags: Record<string, any> = {};
      users.forEach((u: any) => { flags[u.username] = u; });
      setUserFlags(flags);
    } else {
      setUserFlags({});
    }
  };
  useEffect(() => { load(); }, []);

  async function done(w: any) {
    await supabase.from("withdrawals").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", w.id);
    await supabase.from("wallet_history").insert({
      user_username: w.user_username,
      amount: -Number(w.amount),
      type: "withdrawal",
      note: `Payout completed via ${w.method}`,
    });
    toast.success("Marked as withdrawn");
    load();
  }

  async function refund(w: any) {
    if (busyId) return;
    setBusyId(String(w.id));
    try {
      const { data: claimed, error } = await supabase.from("withdrawals")
        .update({ status: "refunded", completed_at: new Date().toISOString() })
        .eq("id", w.id).eq("status", "pending").select("id");
      if (error) { toast.error(error.message); return; }
      if (!claimed || claimed.length === 0) { toast.error("Already processed"); load(); return; }
      const creditError = await creditWallet(
        w.user_username,
        Number(w.amount),
        "withdrawal_refund",
        "Withdrawal refunded: wrong UPI or payment failed",
        false,
      );
      if (creditError) { toast.error(`Refund credit failed: ${creditError}`); load(); return; }
      toast.success(`₹${w.amount} returned to @${w.user_username}'s wallet`);
      load();
    } finally {
      setBusyId(null);
    }
  }

  const visibleRows = rows
    .filter((w) => matchesSearch(q, [w.user_username, w.method, w.status], [w.created_at, w.completed_at]))
    .sort((a, b) => {
      const status = Number(a.status !== "pending") - Number(b.status !== "pending");
      if (status) return status;
      // Pending payments are paid in the order they were requested: earliest request first.
      if (a.status === "pending") return Date.parse(a.created_at) - Date.parse(b.created_at);
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });

  return (
    <div className="space-y-4">
      <SearchBox value={q} onChange={setQ} placeholder="Search username or date (e.g. 05/12/2026)" />
      <SaveMoneyCommissions />
      <div className="text-sm text-muted-foreground"><b className="text-primary">{rows.filter((w) => w.status === "pending").length} pending</b> · {rows.length} requests in total · Pending shown first, earliest request on top</div>
      <div className="grid gap-3 md:grid-cols-2">
        {visibleRows.map((w) => (
          <div key={w.id} className="glass rounded-2xl p-4">
            <div className="flex justify-between">
              <div>
                <div className="font-display text-xl font-bold">₹{w.amount}</div>
                <div className="text-sm font-semibold">{userFlags[w.user_username]?.name ?? "—"}</div>
                <div className="flex items-center gap-2 text-xs font-mono text-primary">@{w.user_username} <NegativeTag show={userFlags[w.user_username]?.negative_mark === true} /></div>
                <div className="text-xs text-muted-foreground">📞 {String(userFlags[w.user_username]?.phone ?? "").trim() || "Not added"}</div>
                {userFlags[w.user_username]?.admin_tag === "most_success" && <div className="mt-1 text-[11px] font-semibold text-primary">★ Most success</div>}
                <SaveMoneyTag show={smcMembers.has(w.user_username)} />
              </div>
              <span className={`text-xs uppercase font-semibold ${w.status === "done" || w.status === "refunded" ? "text-primary" : "text-amber-400"}`}>{w.status}</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">Method: <b className="text-foreground">{w.method.toUpperCase()}</b></div>
            <div className="text-xs text-muted-foreground">Details: <b className="text-foreground">{typeof w.details === "string" ? w.details : JSON.stringify(w.details)}</b></div>
            <div className="mt-1 text-[11px] text-muted-foreground">{w.status === "pending" ? "Requested " : ""}{new Date(w.created_at).toLocaleString()}</div>
            {w.status === "pending" && w.method === "upi" && typeof w.details === "string" && w.details.trim() && Number(w.amount) > 0 && (
              <div className="mt-3 rounded-xl bg-background/60 p-3 text-center">
                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`upi://pay?pa=${w.details.trim()}&pn=${w.user_username}&am=${Number(w.amount)}&cu=INR`)}`} alt="UPI payment QR" className="mx-auto h-40 w-40 rounded-lg bg-white p-2" loading="lazy" />
                <div className="mt-2 text-xs text-muted-foreground">Scan to pay <b className="text-foreground">₹{w.amount}</b> to <span className="font-mono text-foreground">{w.details.trim()}</span></div>
              </div>
            )}
            {w.status === "pending" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-premium text-xs" onClick={() => done(w)}>Mark as done (Withdrawn)</button>
                <button disabled={busyId === String(w.id)} className="btn-ghost-emerald text-xs disabled:opacity-60" onClick={() => refund(w)}>
                  {busyId === String(w.id) ? "Returning…" : "Return to Wallet"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function WalletApprovalsTab() {
  const smcMembers = useSaveMoneyMembers();
  const [rows, setRows] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const load = () => supabase.from("wallet_topups").select("*").order("created_at", { ascending: false }).then(({ data }) => setRows(data ?? []));
  useEffect(() => { load(); }, []);

  async function decide(t: any, approve: boolean) {
    if (busyId) return;
    setBusyId(t.id);
    try {
      const { data: upd, error } = await supabase.from("wallet_topups")
        .update({ status: approve ? "approved" : "rejected", reviewed_at: new Date().toISOString() })
        .eq("id", t.id).eq("status", "pending").select("id");
      if (error) { toast.error(error.message); return; }
      if (!upd || upd.length === 0) { toast.error("Already reviewed"); load(); return; }
      const amount = Number(t.amount);
      if (approve) {
        const creditErr = await creditWallet(t.user_username, amount, "topup_approved", `Top-up approved · ₹${amount} · Txn ${t.transaction_id}`, false);
        if (creditErr) { toast.error(`Approved, but credit failed: ${creditErr}`); load(); return; }
        toast.success("Approved and credited");
        load();
        return;
      }
      await supabase.from("wallet_history").insert({
        user_username: t.user_username,
        amount: approve ? amount : 0,
        type: approve ? "topup_approved" : "topup_rejected",
        note: `${approve ? "Top-up approved" : "Top-up rejected"} · ₹${amount} · Txn ${t.transaction_id}`,
      });
      toast.success(approve ? "Approved and credited" : "Rejected");
      load();
    } finally { setBusyId(null); }
  }

  return (
    <div className="space-y-4">
      <SearchBox value={q} onChange={setQ} placeholder="Search username, name, transaction ID or date" />
      <div className="text-sm text-muted-foreground">{rows.length} top-up requests</div>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.filter((t) => matchesSearch(q, [t.user_username, t.user_name, t.transaction_id, t.status], [t.created_at, t.reviewed_at])).map((t) => (
          <div key={t.id} className="glass rounded-2xl p-4">
            <div className="flex justify-between">
              <div>
                <div className="font-display text-xl font-bold">₹{t.amount}</div>
                <div className="text-xs font-mono text-primary">@{t.user_username}</div>
                <SaveMoneyTag show={smcMembers.has(t.user_username)} />
                <div className="text-xs text-muted-foreground">Name: <b className="text-foreground">{t.user_name || "—"}</b></div>
              </div>
              <span className={`text-xs uppercase font-semibold ${t.status === "approved" ? "text-primary" : t.status === "rejected" ? "text-destructive" : "text-amber-400"}`}>{t.status}</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">Transaction ID: <b className="font-mono text-foreground">{t.transaction_id}</b></div>
            <div className="mt-1 text-[11px] text-muted-foreground">{new Date(t.created_at).toLocaleString()}</div>
            {t.status === "pending" && (
              <div className="mt-3 flex gap-2">
                <button disabled={busyId === t.id} className="btn-premium text-xs disabled:opacity-60" onClick={() => decide(t, true)}>Approve</button>
                <button disabled={busyId === t.id} className="btn-ghost-emerald text-xs disabled:opacity-60" onClick={() => decide(t, false)}>Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

type Pkg = { name?: string; amount?: number; views?: number; duration?: string; short?: string; long_url?: string; commission_sale_eligible?: boolean };

function emptyPkg(): Pkg {
  return { name: "", amount: 0, views: 0, duration: "", short: "", long_url: "", commission_sale_eligible: false };
}

function SettingsTab() {
  const [s, setS] = useState<Record<string, any>>({});
  const [pkgs, setPkgs] = useState<Pkg[]>(Array.from({ length: 6 }, () => emptyPkg()));

  const load = async () => {
    const { data } = await supabase.from("settings").select("*");
    const m: Record<string, any> = {};
    (data ?? []).forEach((r) => { m[r.key] = r.value; });
    setS(m);

    let parsed: Pkg[] = [];
    if (m.business_packages) {
      try {
        const raw = typeof m.business_packages === "string" ? JSON.parse(m.business_packages) : m.business_packages;
        if (Array.isArray(raw)) parsed = raw;
      } catch {
        parsed = [];
      }
    } else if (m.business_package) {
      try {
        const single = typeof m.business_package === "string" ? JSON.parse(m.business_package) : m.business_package;
        if (single && typeof single === "object") parsed = [single];
      } catch {
        parsed = [];
      }
    }

    const filled: Pkg[] = Array.from({ length: 6 }, (_, i) => ({ ...emptyPkg(), ...(parsed[i] ?? {}) }));
    setPkgs(filled);
  };
  useEffect(() => { load(); }, []);

  const upd = (k: string, v: any) => setS((prev) => ({ ...prev, [k]: v }));

  async function save(k: string, v: any) {
    const { error } = await supabase.from("settings").upsert({ key: k, value: v }, { onConflict: "key" });
    if (error) toast.error(error.message);
    else { toast.success("Saved"); load(); }
  }

  return (
    <div className="space-y-6">

      <Section title="Instanto Pro verification delay">
        <Field label="Instanto Pro result and wallet credit delay">
          <select className={inputCls} value={instantoDelayHours(s[INSTANTO_DELAY_SETTING])} onChange={(e) => upd(INSTANTO_DELAY_SETTING, Number(e.target.value))}>
            <option value={0}>Instant</option>
            <option value={1}>1 hour</option>
            <option value={3}>3 hours</option>
          </select>
        </Field>
        <button className="btn-premium mt-3" onClick={async () => {
          const { error } = await supabase.rpc("dwc_set_instanto_delay" as any, { ...staffCreds(), p_hours: instantoDelayHours(s[INSTANTO_DELAY_SETTING]) } as any);
          if (error) toast.error(isMissingFn(error) ? "Run the Instanto delay SQL update first." : error.message);
          else { toast.success("Instanto Pro delay saved"); load(); }
        }}>Save Instanto delay</button>
        <p className="mt-3 text-xs text-muted-foreground">Applies to new Instanto Pro submissions. Regular users keep the 8-hour hold. Existing submitted proofs keep their release time.</p>
      </Section>

      {/* NEW: Platform maintenance control */}
      <Section title="Platform maintenance">
        <div className="flex flex-col gap-3">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 rounded accent-primary"
              checked={
                s.maintenance_mode === true ||
                s.maintenance_mode === "true"
              }
              onChange={(e) => save("maintenance_mode", e.target.checked)}
            />
            Enable maintenance mode
          </label>

          <p className="text-xs text-muted-foreground">
            When enabled, new registrations and new task assignments will be
            temporarily unavailable. Existing users can still log in, submit
            pending task proofs, and access wallet withdrawals.
          </p>
        </div>
      </Section>

      <Section title="New earner task access">
        <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded accent-primary"
            checked={s.new_users_free_only === true || s.new_users_free_only === "true"}
            onChange={(e) => save("new_users_free_only", e.target.checked)}
          />
          <span>
            Give only free tasks to new users
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Existing users keep their current access. Use Sponsored: ON/OFF beside any user to change their access individually.</span>
          </span>
        </label>
      </Section>

      <Section title="Sponsored access unlock">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Minimum single top-up to unlock sponsored access (₹)" hint="Only an approved wallet top-up at or above this amount unlocks access. Manual credits do not count. Leave blank to disable automatic unlocking.">
            <input type="number" min="0.01" step="0.01" className={inputCls} value={s[SPONSORED_UNLOCK_SETTING] ?? ""} onChange={(e) => upd(SPONSORED_UNLOCK_SETTING, e.target.value)} />
          </Field>
          <button className="btn-premium" onClick={() => {
            const raw = s[SPONSORED_UNLOCK_SETTING];
            const minimum = sponsoredUnlockMinimum(raw);
            if (raw !== "" && raw !== null && raw !== undefined && minimum === null) { toast.error("Enter a positive amount with up to two decimals"); return; }
            supabase.rpc("dwc_set_sponsored_minimum", { ...staffCreds(), p_amount: minimum }).then(({ error }) => {
              if (error) toast.error(error.message); else { toast.success("Saved"); load(); }
            });
          }}>Save unlock amount</button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Existing access stays unchanged. A qualifying approved top-up also unlocks expired access again; a future expiry is kept.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Days before a sponsored unlock top-up can be withdrawn" hint="Normal top-ups below the minimum are never withdrawable. Default 30 days.">
            <input type="number" min="0" step="1" className={inputCls} value={s[TOPUP_HOLD_SETTING] ?? ""} placeholder="30" onChange={(e) => upd(TOPUP_HOLD_SETTING, e.target.value)} />
          </Field>
          <button className="btn-premium" onClick={() => {
            const days = Number(s[TOPUP_HOLD_SETTING]);
            if (!Number.isInteger(days) || days < 0) { toast.error("Enter whole days (0 or more)"); return; }
            save(TOPUP_HOLD_SETTING, days);
          }}>Save days</button>
        </div>
      </Section>

      <SignupAccessSettings url={s[VIDEO_URL_SETTING]} seconds={s[VIDEO_SECONDS_SETTING]} onSaved={load} />

      <ScratchCardSettings value={s[SCRATCH_SETTING]} onSaved={load} />

      <SmartCoinSettings value={s[COIN_SETTING]} onSaved={load} />

      <Section title="Payment details">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Single UPI ID (used for QR code generation)"><input className={inputCls} value={s.upi_id ?? ""} onChange={(e) => upd("upi_id", e.target.value)} /></Field>
          <button className="btn-premium" onClick={() => save("upi_id", s.upi_id)}>Save UPI</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Admin WhatsApp number for top-up messages" hint="Include country code, for example 919876543210.">
            <input className={inputCls} inputMode="tel" value={s.admin_whatsapp_number ?? ""} onChange={(e) => upd("admin_whatsapp_number", e.target.value)} />
          </Field>
          <button className="btn-premium" onClick={() => save("admin_whatsapp_number", String(s.admin_whatsapp_number ?? "").trim())}>Save WhatsApp</button>
        </div>
      </Section>

      <Section title="Homepage image carousel (Google Drive links, max 2)">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="Slide 1 Drive URL"><input className={inputCls} value={s.carousel_image_1 ?? ""} onChange={(e) => upd("carousel_image_1", e.target.value)} /></Field>
            <div className="flex gap-2">
              <button className="btn-premium" onClick={() => save("carousel_image_1", s.carousel_image_1)}>Save</button>
              {s.carousel_image_1 && (
                <button className="rounded-full border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary" onClick={() => { upd("carousel_image_1", ""); save("carousel_image_1", ""); }}>Remove</button>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="Slide 2 Drive URL"><input className={inputCls} value={s.carousel_image_2 ?? ""} onChange={(e) => upd("carousel_image_2", e.target.value)} /></Field>
            <div className="flex gap-2">
              <button className="btn-premium" onClick={() => save("carousel_image_2", s.carousel_image_2)}>Save</button>
              {s.carousel_image_2 && (
                <button className="rounded-full border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary" onClick={() => { upd("carousel_image_2", ""); save("carousel_image_2", ""); }}>Remove</button>
              )}
            </div>
          </div>
        </div>
      </Section>

      <Section title="Terms & About links (Google Docs)">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="T&Cs Google Docs URL"><input className={inputCls} value={s.terms_url ?? ""} onChange={(e) => upd("terms_url", e.target.value)} /></Field>
          <Field label="About platform Google Docs URL"><input className={inputCls} value={s.about_url ?? ""} onChange={(e) => upd("about_url", e.target.value)} /></Field>
          <Field label="Campaign rejection terms Google Docs URL"><input className={inputCls} value={s.rejection_terms_url ?? ""} onChange={(e) => upd("rejection_terms_url", e.target.value)} /></Field>
        </div>
        <button className="btn-premium mt-4" onClick={() => { save("terms_url", s.terms_url); save("about_url", s.about_url); save("rejection_terms_url", s.rejection_terms_url); }}>Save URLs</button>
      </Section>

      <Section title="Referral program">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="First task referral reward (%)"><input type="number" className={inputCls} value={s.referral_percent ?? 10} onChange={(e) => upd("referral_percent", Number(e.target.value))} /></Field>
          <button className="btn-premium" onClick={() => save("referral_percent", Number(s.referral_percent))}>Save referral %</button>
        </div>
      </Section>

      <Section title="Limits">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Max free tasks per earner in rolling 24 hours">
            <input type="number" min={1} className={inputCls} value={s.free_tasks_per_24h ?? 2} onChange={(e) => upd("free_tasks_per_24h", Math.max(1, Number(e.target.value) || 1))} />
          </Field>
          <button className="btn-premium" onClick={() => save("free_tasks_per_24h", Math.max(1, Number(s.free_tasks_per_24h) || 1))}>Save limit</button>
        </div>
      </Section>

      <Section title="Business packages (up to 6)">
        <div className="space-y-4">
          {pkgs.map((p, i) => (
            <div key={i} className="rounded-2xl border border-border bg-black/30 p-4">
              <div className="flex items-center justify-between">
                <div className="text-xs uppercase tracking-widest text-primary">Package {i + 1}{p.name ? ` · ${p.name}` : " · empty"}</div>
                {p.name && (
                  <button className="text-xs text-destructive-foreground/80 hover:underline" onClick={() => { const n = [...pkgs]; n[i] = emptyPkg(); setPkgs(n); save("business_packages", n); }}>Clear</button>
                )}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Package name"><input className={inputCls} value={p.name ?? ""} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, name: e.target.value }; setPkgs(n); }} /></Field>
                <Field label="Amount (₹)"><input type="number" className={inputCls} value={p.amount ?? 0} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, amount: Number(e.target.value) }; setPkgs(n); }} /></Field>
                <Field label="Expected reach (views)"><input type="number" className={inputCls} value={p.views ?? 0} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, views: Number(e.target.value) }; setPkgs(n); }} /></Field>
                <Field label="Campaign duration"><input className={inputCls} value={p.duration ?? ""} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, duration: e.target.value }; setPkgs(n); }} /></Field>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={p.commission_sale_eligible ?? false} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, commission_sale_eligible: e.target.checked }; setPkgs(n); }} />
                  Allow Commission Sale add-on
                </label>
                <div className="sm:col-span-2"><Field label="Short description (≤100 chars)"><input maxLength={100} className={inputCls} value={p.short ?? ""} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, short: e.target.value }; setPkgs(n); }} /></Field></div>
                <div className="sm:col-span-2"><Field label="Long description Google Docs URL"><input className={inputCls} value={p.long_url ?? ""} onChange={(e) => { const n = [...pkgs]; n[i] = { ...p, long_url: e.target.value }; setPkgs(n); }} /></Field></div>
              </div>
              <button className="btn-premium mt-4" onClick={() => save("business_packages", pkgs)}>Save package {i + 1}</button>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Fill at least the package name to make a package visible to businesses. Each Save button saves all 6 slots.</p>
      </Section>

      <Section title="Commission Sale add-on">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Add-on price (₹)">
            <input type="number" min={0} className={inputCls} value={s.commission_sale_price ?? 0} onChange={(e) => upd("commission_sale_price", Math.max(0, Number(e.target.value) || 0))} />
          </Field>
          <button className="btn-premium" onClick={() => save("commission_sale_price", Math.max(0, Number(s.commission_sale_price) || 0))}>Save add-on price</button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Businesses can add Commission Sale only to packages marked above.</p>
      </Section>
    </div>
  );
}

function SignupAccessSettings({ url, seconds, onSaved }: { url: unknown; seconds: unknown; onSaved: () => void }) {
  const [link, setLink] = useState("");
  const [mins, setMins] = useState("");
  const [secs, setSecs] = useState("");
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [codeNote, setCodeNote] = useState("Loading…");
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setLink(String(url ?? ""));
    const t = splitVideoSeconds(seconds);
    setMins(t.minutes ? String(t.minutes) : "");
    setSecs(t.seconds ? String(t.seconds) : "");
  }, [url, seconds]);

  useEffect(() => {
    supabase.rpc("dwc_get_admin_referral" as any, staffCreds() as any).then(({ data, error }) => {
      if (error) { setCodeNote(isMissingFn(error) ? "Run the referral and video SQL update first." : error.message); return; }
      setCode(String((data as any)?.code ?? ""));
      setCodeNote("");
    });
  }, []);

  async function saveVideo() {
    if (saving) return;
    const clean = link.trim();
    const total = videoSeconds(mins, secs);
    if (clean && !youtubeId(clean)) { toast.error("Enter a valid YouTube link"); return; }
    if (Number(secs) > 59) { toast.error("Seconds must be between 0 and 59"); return; }
    if (clean && total <= 0) { toast.error("Enter the video time in minutes and seconds"); return; }
    setSaving(true);
    const { error } = await supabase.from("settings").upsert([
      { key: VIDEO_URL_SETTING, value: clean },
      { key: VIDEO_SECONDS_SETTING, value: clean ? total : 0 },
    ], { onConflict: "key" });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(clean ? "Signup video saved" : "Signup video removed");
    onSaved();
  }

  async function resetCode() {
    if (resetting) return;
    setResetting(true);
    const { data, error } = await supabase.rpc("dwc_reset_admin_referral" as any, staffCreds() as any);
    setResetting(false);
    if (error) { toast.error(isMissingFn(error) ? "Run the referral and video SQL update first." : error.message); return; }
    setCode(String((data as any)?.code ?? ""));
    setCodeNote("");
    setConfirmReset(false);
    toast.success("New admin referral code created");
  }

  return (
    <Section title="Signup access: referral code and video">
      <div className="rounded-2xl border border-border bg-background/40 p-4">
        <div className="text-sm font-semibold">Admin referral code</div>
        <p className="mt-1 text-xs text-muted-foreground">Signup is by referral only. New users can join with any earner's code (that earner gets the referral reward) or with this admin code (no reward is paid to anyone).</p>
        {code ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 font-mono text-2xl font-bold tracking-[0.25em] text-primary">{code}</div>
            <button className="btn-soft" onClick={() => { navigator.clipboard.writeText(code); toast.success("Copied"); }}><Copy className="h-4 w-4" /> Copy</button>
            <button className="rounded-full border border-destructive/40 px-4 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10" onClick={() => setConfirmReset(true)}>Reset code</button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">{codeNote || "Only the super admin can see this code."}</p>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-border bg-background/40 p-4">
        <div className="text-sm font-semibold">Mandatory signup video</div>
        <p className="mt-1 text-xs text-muted-foreground">New users must watch this video in one stretch before their account is created. It plays only inside the platform, and the agreement box unlocks after 95% of the time you set. Earners can watch it again in their Videos tab. Leave the link blank to turn the video step off.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
          <Field label="YouTube link"><input className={inputCls} placeholder="https://youtu.be/…" value={link} onChange={(e) => setLink(e.target.value)} /></Field>
          <Field label="Minutes"><input type="number" min="0" step="1" className={inputCls} value={mins} onChange={(e) => setMins(e.target.value)} /></Field>
          <Field label="Seconds"><input type="number" min="0" max="59" step="1" className={inputCls} value={secs} onChange={(e) => setSecs(e.target.value)} /></Field>
        </div>
        <button disabled={saving} className="btn-premium mt-4 disabled:opacity-60" onClick={saveVideo}>{saving ? "Saving…" : "Save signup video"}</button>
      </div>

      {confirmReset && (
        <ModalAdmin onClose={() => !resetting && setConfirmReset(false)}>
          <h3 className="font-display text-lg font-bold">Reset the admin referral code?</h3>
          <p className="mt-2 text-sm text-muted-foreground">New users will no longer be able to sign up with <b className="font-mono text-foreground">{code}</b>. Accounts already created stay as they are, but they will no longer show as referred by Admin.</p>
          <div className="mt-5 flex gap-2">
            <button disabled={resetting} className="btn-premium flex-1 disabled:opacity-60" onClick={resetCode}>{resetting ? "Resetting…" : "Reset code"}</button>
            <button disabled={resetting} className="btn-soft flex-1" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        </ModalAdmin>
      )}
    </Section>
  );
}

function ScratchCardSettings({ value, onSaved }: { value: unknown; onSaved: () => void }) {
  const [cfg, setCfg] = useState<ScratchConfig>(() => scratchConfig(value));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCfg(scratchConfig(value)); }, [value]);

  async function saveConfig(next: ScratchConfig) {
    if (busy) return;
    if (next.first_type === "cashback" && !(next.first_amount > 0)) { toast.error("Enter the cashback amount for the first card"); return; }
    if (next.repeat_type === "cashback" && !(next.repeat_amount > 0)) { toast.error("Enter the cashback amount for the next cards"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("dwc_set_scratch_config" as any, {
      ...staffCreds(), p_enabled: next.enabled,
      p_first_type: next.first_type, p_first_amount: next.first_type === "cashback" ? next.first_amount : 0,
      p_repeat_type: next.repeat_type, p_repeat_amount: next.repeat_type === "cashback" ? next.repeat_amount : 0,
    } as any);
    setBusy(false);
    if (error) { toast.error(isMissingFn(error) ? "Run the scratch card SQL update first." : error.message); return; }
    toast.success("Scratch card settings saved");
    onSaved();
  }

  const rule = (label: string, hint: string, typeKey: "first_type" | "repeat_type", amountKey: "first_amount" | "repeat_amount") => (
    <div className="rounded-2xl border border-border bg-background/40 p-4">
      <div className="text-sm font-semibold">{label}</div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Gift type">
          <select className={inputCls} value={cfg[typeKey]} onChange={(e) => setCfg((c) => ({ ...c, [typeKey]: e.target.value as ScratchReward }))}>
            <option value="cashback">Cashback</option>
            <option value="gift">Free +5 days sponsored task extension</option>
          </select>
        </Field>
        {cfg[typeKey] === "cashback" && (
          <Field label="Cashback amount (₹)">
            <input type="number" min="0.01" step="0.01" className={inputCls} value={cfg[amountKey] || ""} onChange={(e) => setCfg((c) => ({ ...c, [amountKey]: Number(e.target.value) }))} />
          </Field>
        )}
      </div>
    </div>
  );

  return (
    <Section title="Scratch card">
      <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
        <input type="checkbox" className="mt-0.5 h-4 w-4 rounded accent-primary" checked={cfg.enabled} onChange={(e) => setCfg((c) => ({ ...c, enabled: e.target.checked }))} />
        <span>
          Turn on scratch cards
          <span className="mt-1 block text-xs font-normal text-muted-foreground">When on, earners get scratch cards in their Bonus tab. When off, the Bonus tab stays but no new cards are given or shown.</span>
        </span>
      </label>
      <div className="mt-4 grid gap-3">
        {rule(`First card — ₹${SCRATCH_FIRST_MIN} top-up`, `Unlocked by the earner's first approved top-up of ₹${SCRATCH_FIRST_MIN} or more.`, "first_type", "first_amount")}
        {rule(`Next cards — ₹${SCRATCH_REPEAT_MIN.toLocaleString("en-IN")} or above top-up`, `After the first card, every approved top-up of ₹${SCRATCH_REPEAT_MIN.toLocaleString("en-IN")} or more unlocks one more card.`, "repeat_type", "repeat_amount")}
      </div>
      <button disabled={busy} className="btn-premium mt-4 disabled:opacity-60" onClick={() => saveConfig(cfg)}>{busy ? "Saving…" : "Save scratch card settings"}</button>
      <p className="mt-3 text-xs text-muted-foreground">Cashback is credited to the wallet the moment the earner scratches. Winners of the free +5 days sponsored task extension message your WhatsApp number above with their user ID and a screenshot, so you can extend their sponsored access.</p>
    </Section>
  );
}

function SmartCoinSettings({ value, onSaved }: { value: unknown; onSaved: () => void }) {
  const saved = coinConfig(value);
  const [rate, setRate] = useState("");
  const [min, setMin] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    const c = coinConfig(value);
    setConfirming(false);
    setRate(c ? String(c.rate) : "");
    setMin(c ? String(c.min) : "");
  }, [value]);

  async function saveCoins() {
    if (busy) return;
    // The coin value is set once; after that only the minimum can change.
    const r = saved ? saved.rate : Number(rate);
    const m = Number(min);
    if (!(r > 0) || Math.round(r * 10000) !== r * 10000) { toast.error("Enter the value of 1 coin in rupees, for example 0.25"); return; }
    if (!Number.isInteger(m) || m < 1) { toast.error("Enter the minimum coins as a whole number"); return; }
    if (!saved && !confirming) { setConfirming(true); return; }
    setBusy(true);
    const { error } = await supabase.rpc("dwc_set_coin_config" as any, { ...staffCreds(), p_rate: r, p_min: m } as any);
    setBusy(false);
    setConfirming(false);
    if (error) { toast.error(isMissingFn(error) ? "Run the Smart Coins SQL update first." : error.message); return; }
    toast.success("Smart Coins settings saved");
    onSaved();
  }

  return (
    <Section title="Smart Coins">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={saved ? "Value of 1 coin (₹) — locked" : "Value of 1 coin (₹) — can be set only once"}><input type="number" min="0.0001" step="0.01" disabled={!!saved} className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-60`} value={rate} onChange={(e) => { setRate(e.target.value); setConfirming(false); }} placeholder="e.g. 0.25" /></Field>
        <Field label="Minimum coins to convert"><input type="number" min={1} step={1} className={inputCls} value={min} onChange={(e) => setMin(e.target.value)} placeholder="e.g. 50" /></Field>
      </div>
      {Number(rate) > 0 && <p className="mt-3 text-sm">Earners will see: <b className="text-gold">{coinsPerRupee(Number(rate))} coins = ₹1</b></p>}
      {saved
        ? <p className="mt-3 text-xs text-muted-foreground">1 coin = ₹{saved.rate} is locked and cannot be changed. You can still change the minimum coins.</p>
        : <p className="mt-3 text-xs text-destructive">The value of 1 coin can be saved only once. After saving it can never be changed.</p>}
      {confirming && !saved && <p className="mt-3 rounded-xl border border-destructive/50 p-3 text-sm">You are setting <b>1 coin = ₹{Number(rate)}</b> permanently. Press the button again to confirm.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={busy} className="btn-premium disabled:opacity-60" onClick={saveCoins}>{busy ? "Saving…" : saved ? "Save minimum coins" : confirming ? `Yes, lock 1 coin = ₹${Number(rate)} forever` : "Save Smart Coins settings"}</button>
        {confirming && !saved && <button disabled={busy} className="rounded-xl border border-border px-4 py-2 text-sm" onClick={() => setConfirming(false)}>Cancel</button>}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{saved ? "Earners can convert their coins to wallet money from the Dashboard or Wallet." : "Not set yet — earners can collect coins but cannot convert them until you save these values."} Add coins to a task from the Tasks tab when creating it.</p>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-3xl p-6">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function ModalAdmin({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={onClose}>
      <div className="glass w-full max-w-md rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>,
    document.body,
  );
}

function SubAdminTab() {
  const [list, setList] = useState<{ id: string; username: string; allowed_tab: string }[]>([]);
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [allowedTab, setT] = useState<string>(SUB_ADMIN_TABS[0]);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; username: string } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("sub_admins").select("id,username,allowed_tab").order("created_at");
    if (error) toast.error(error.message);
    else setList((data ?? []) as any);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const u = username.trim();
    if (!u || !password) return toast.error("Enter username and password");
    if (list.length >= MAX_SUB_ADMINS) return toast.error(`Max ${MAX_SUB_ADMINS} sub admins reached. Delete one first.`);
    setBusy(true);
    try {
      const [a, b, c] = await Promise.all([
        supabase.from("sub_admins").select("id").eq("username", u).maybeSingle(),
        supabase.from("app_users").select("username").eq("username", u).maybeSingle(),
        supabase.from("businesses").select("username").eq("username", u).maybeSingle(),
      ]);
      if (a.data || b.data || c.data) return toast.error("This username is already taken");
      const { error } = await supabase.from("sub_admins").insert({ username: u, password, allowed_tab: allowedTab });
      if (error) return toast.error(error.message);
      toast.success("Sub admin added");
      setU(""); setP("");
      load();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const { error } = await supabase.from("sub_admins").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Sub admin deleted"); load(); }
    setPendingDelete(null);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="grid gap-3 rounded-2xl border border-border bg-background/40 p-4 sm:grid-cols-4">
        <input value={username} onChange={(e) => setU(e.target.value)} placeholder="Username" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <input value={password} onChange={(e) => setP(e.target.value)} placeholder="Password" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <select value={allowedTab} onChange={(e) => setT(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
          {SUB_ADMIN_TABS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <button disabled={busy || list.length >= MAX_SUB_ADMINS} className="btn-premium">Add sub admin ({list.length}/{MAX_SUB_ADMINS})</button>
      </form>
      <div className="space-y-2">
        {list.length === 0 && <p className="text-sm text-muted-foreground">No sub admins yet.</p>}
        {list.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/40 p-3">
            <div className="min-w-0">
              <div className="truncate font-semibold">@{s.username}</div>
              <div className="text-xs text-muted-foreground">Access: {s.allowed_tab}</div>
            </div>
            {pendingDelete?.id === s.id ? (
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs font-semibold">Delete this sub admin?</span>
                <button onClick={() => remove(s.id)} className="btn-premium text-red-400">Yes, delete</button>
                <button onClick={() => setPendingDelete(null)} className="btn-soft">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setPendingDelete({ id: s.id, username: s.username })} className="btn-soft shrink-0 text-red-400">Delete</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
