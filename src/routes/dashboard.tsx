
import { createPortal } from "react-dom";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { isMissingFn } from "@/lib/secure";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { CheckCircle2, Clock, Download, Eye, Flame, Hourglass, ListChecks, Users, Wallet, MessageCircle, ScanLine, Wrench, Zap } from "lucide-react";
import { Badge, statusTone } from "@/components/ui-kit";
import { DriveMedia } from "@/components/drive-media";
import { driveToDownload } from "@/lib/supabase";
import { isCommissionSalePackage } from "@/lib/commission-sale";
import { isPremiumActive } from "@/lib/limits";
import { SaveMoneyPanel } from "@/components/save-money-panel";
import { canSeeTask, smcAccess, type SmcCriterion } from "@/lib/save-money";
import { isSponsoredActive, SPONSORED_UNLOCK_SETTING, sponsoredUnlockMinimum } from "@/lib/sponsored-access";
import { proofVerdict, readStatusViews, REUPLOAD_SCREENSHOT_MESSAGE } from "@/lib/proof-verification";
import { instantoBenefit, useInstantoDelay } from "@/lib/instanto-delay";
import { isDriveLinkPublic } from "@/lib/drive-access";
import { TASK_HISTORY_DAYS, taskHistoryCutoff } from "@/lib/task-history";
import { coinCount } from "@/lib/smart-coins";
import { CoinIcon, SmartCoins } from "@/components/smart-coins";
import { getPublicSettings } from "@/lib/settings-cache";
import { leanSelect } from "@/lib/lean-select";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Daily WhatsApp Challenge" },
      { name: "description", content: "Your tasks and wallet." },
      { property: "og:title", content: "Dashboard — Daily WhatsApp Challenge" },
      { property: "og:description", content: "Manage your WhatsApp status tasks, proofs and earnings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ]
  }),
  component: Dashboard,
});

// Only what the page shows is downloaded. The second list leaves out the Smart Coins columns for
// databases where that update has not been run; leanSelect falls back to the full read after that.
const TASK_BASE_COLUMNS = "id,type,name,image_url,required_views,payout,unlock_amount,max_takers,ends_at,district,caption_required,commission_sale,commission_phone,commission_percent,run_number";
const TASK_COLUMN_SETS = [`${TASK_BASE_COLUMNS},coin_reward,hide_from_negative`, TASK_BASE_COLUMNS];
const MY_TASK_BASE = "id,type,name,image_url,required_views,payout,caption_required,commission_sale,commission_phone,commission_percent";
const ASSIGN_BASE_COLUMNS = "id,task_id,status,assigned_at,reject_reason,task_run,verification_status,verification_release_at,credited_amount";
const ASSIGN_COLUMN_SETS = [
  `${ASSIGN_BASE_COLUMNS},coins_credited,task:tasks(${MY_TASK_BASE},coin_reward)`,
  `${ASSIGN_BASE_COLUMNS},task:tasks(${MY_TASK_BASE})`,
];
const LISTING_COLUMN_SETS = ["id,business_username,image_url,package_name,product_name,product_description,seller_commission,commission_sale_enabled,status"];
// Tasks that ended longer ago than this are no longer downloaded for the task list; My Tasks keeps its own history.
const ENDED_TASK_DAYS = 3;
// When the slot-count database function is not installed yet, wait before asking for it again.
let slotCountFnRetryAt = 0;

const CAPTION_TASK_MESSAGE = "Caption is a part of this task which you can get from our WhatsApp group. If caption is missing, task will be rejected.";

type Task = {
  id: string;
  type: "free" | "paid";
  name: string;
  image_url: string;
  required_views: number;
  payout: number;
  unlock_amount: number;
  max_takers: number;
  ends_at?: string | null;
  district?: string | null;
  caption_required?: boolean;
  commission_sale?: boolean;
  commission_phone?: string | null;
  commission_percent?: number | null;
  run_number?: number;
  rescheduled_at?: string | null;
  coin_reward?: number | null;
  hide_from_negative?: boolean | null;
};

type Assign = {
  id: string;
  task_id: string;
  status: string;
  assigned_at: string;
  reject_reason?: string | null;
  task_run?: number;
  verification_status?: "approved" | "rejected" | null;
  verification_release_at?: string | null;
  scanned_views?: number | null;
  credited_amount?: number | null;
  coins_credited?: number | null;
  task?: Task;
};

type CommissionListing = {
  id: string;
  business_username: string;
  image_url: string;
  package_name: string;
  product_name: string | null;
  product_description: string | null;
  seller_commission: number;
  commission_sale_enabled: boolean;
  status: string;
  business?: {
    name: string;
    phone: string;
  };
};

type TaskTag = { label: string; tone: "danger" | "warn" | "neutral"; icon: "clock" | "flame" | "users" };

// Urgency labels shown on a task card: how few slots are left and how soon it ends.
function taskTags(task: Task, takenCount: number, now = Date.now()): TaskTag[] {
  const tags: TaskTag[] = [];
  const max = Number(task.max_takers) || 0;
  if (max > 0) {
    const left = max - takenCount;
    if (left === 1) tags.push({ label: "Last slot left", tone: "danger", icon: "users" });
    else if (left > 1 && left <= 5) tags.push({ label: `Only ${left} slots left`, tone: "danger", icon: "users" });
    else if (left > 5 && takenCount / max >= 0.7) tags.push({ label: "Filling fast", tone: "warn", icon: "flame" });
  }
  const end = task.ends_at ? Date.parse(task.ends_at) : NaN;
  if (Number.isFinite(end)) {
    const ms = end - now;
    const hour = 60 * 60 * 1000;
    if (ms <= 0) tags.push({ label: "Task ended", tone: "danger", icon: "clock" });
    else if (ms < hour) tags.push({ label: `Ending in ${Math.max(1, Math.ceil(ms / 60000))} min`, tone: "danger", icon: "clock" });
    else if (ms <= 24 * hour) {
      const hours = Math.ceil(ms / hour);
      tags.push({ label: `Ending in ${hours} ${hours === 1 ? "hour" : "hours"}`, tone: "danger", icon: "clock" });
    } else if (ms <= 72 * hour) tags.push({ label: `Ends in ${Math.ceil(ms / (24 * hour))} days`, tone: "warn", icon: "clock" });
  }
  return tags;
}

const STATUS_LABEL: Record<string, string> = {
  assigned: "Proof pending",
  submitted: "Under review",
  approved: "Approved",
  rejected: "Rejected",
};
const statusLabel = (status: string) => STATUS_LABEL[status] ?? status;

function Dashboard() {
  const nav = useNavigate();
  const instantoHours = useInstantoDelay();

  const [me, setMe] = useState<any>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [mine, setMine] = useState<Assign[]>([]);
  const [maxFree, setMaxFree] = useState(2);
  const [upi, setUpi] = useState("");
  const [adminWhatsApp, setAdminWhatsApp] = useState("");
  const [takers, setTakers] = useState<Record<string, number>>({});
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [unlockMinimum, setUnlockMinimum] = useState<number | null>(null);
  const [accessNow, setAccessNow] = useState(Date.now());
  const [agreeBusy, setAgreeBusy] = useState(false);
  const [smcCriteria, setSmcCriteria] = useState<SmcCriterion[]>([]);

  const [commissionListings, setCommissionListings] = useState<CommissionListing[]>([]);

  const loadingRef = useRef<Promise<void> | null>(null);
  const load = useCallback(() => {
    // Share one in-flight reload so repeated triggers don't duplicate requests.
    if (loadingRef.current) return loadingRef.current;
    const run = loadOnce().finally(() => { loadingRef.current = null; });
    loadingRef.current = run;
    return run;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  const loadOnce = async () => {
    const s = getSession();

    if (!s || s.role !== "user") {
      nav({ to: "/login" });
      return;
    }

    let { data: u } = await supabase
      .from("app_users")
      .select("*")
      .eq("username", s.username)
      .maybeSingle();

    // Save Money Club members: check level progress, then reload for any new unlocks.
    if ((u as any)?.save_money === true) {
      const { error: evalError } = await supabase.rpc("dwc_smc_evaluate", { p_username: s.username });
      if (!evalError) {
        const { data: fresh } = await supabase.from("app_users").select("*").eq("username", s.username).maybeSingle();
        if (fresh) u = fresh;
      }
      const { data: crit } = await supabase.from("smc_criteria").select("*").order("position").order("created_at");
      setSmcCriteria((crit ?? []) as SmcCriterion[]);
    }

    setMe(u);

    // Release only due results; approval credits happen in the same database call.
    await supabase.rpc("dwc_release_due_verifications" as any, { p_username: s.username } as any);

    const endedCutoff = new Date(Date.now() - ENDED_TASK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: t } = await leanSelect<any>("dashboard-tasks", TASK_COLUMN_SETS, "*", (columns, lean) => {
      const query = supabase.from("tasks").select(columns).order("created_at", { ascending: false });
      return lean ? query.or(`ends_at.is.null,ends_at.gte.${endedCutoff}`) : query;
    });

    // Show tasks in a randomised order. The shuffle happens here in the
    // browser on the rows already fetched, so Supabase runs no extra query.
    const shuffled = [...(t ?? [])] as Task[];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = shuffled[i] as Task;
      const b = shuffled[j] as Task;
      shuffled[i] = b;
      shuffled[j] = a;
    }

    setTasks(shuffled);

    // Auto-reject tasks not submitted within 48 hours
    const cutoff48 = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await supabase
      .from("task_assignments")
      .update({ status: "rejected", reject_reason: "Task auto rejected — time over. Proof was not submitted within the specified time window." })
      .eq("user_username", s.username)
      .eq("status", "assigned")
      .lt("assigned_at", cutoff48);

    // Use task_assignments table
    const historyCutoff = taskHistoryCutoff();
    const { data: a } = await leanSelect<any>("dashboard-assignments", ASSIGN_COLUMN_SETS, "*, task:tasks(*)", (columns) => supabase
      .from("task_assignments")
      .select(columns)
      .eq("user_username", s.username)
      .gte("assigned_at", historyCutoff)
      .order("assigned_at", { ascending: false }));

    setMine(((a ?? []) as Assign[]).filter((assignment) => assignment.assigned_at >= historyCutoff));

    // Active takers count
    const taskIds = (t ?? []).map((task: any) => String(task.id));
    const map: Record<string, number> = {};
    let counted = taskIds.length === 0;
    // The database adds up the taken slots and sends one small total per task.
    if (!counted && Date.now() >= slotCountFnRetryAt) {
      const { data: totals, error: totalsError } = await supabase.rpc("dwc_task_taker_counts" as any, { p_task_ids: taskIds } as any);
      if (!totalsError && Array.isArray(totals)) {
        (totals as any[]).forEach((row) => { map[String(row.task_id)] = Number(row.taken) || 0; });
        counted = true;
      } else if (isMissingFn(totalsError)) {
        slotCountFnRetryAt = Date.now() + 10 * 60 * 1000;
      }
    }
    // Until that function is installed (or if it fails), count from the rows as before.
    if (!counted) {
      const { data: counts } = await supabase
        .from("task_assignments")
        .select("task_id,task_run")
        .in("status", ["assigned", "submitted"])
        .in("task_id", taskIds);
      const taskRuns = new Map((t ?? []).map((task: any) => [String(task.id), Number(task.run_number ?? 0)]));
      (counts || []).forEach((row: any) => {
        if (Number(row.task_run ?? 0) !== (taskRuns.get(String(row.task_id)) ?? 0)) return;
        map[row.task_id] = (map[row.task_id] || 0) + 1;
      });
    }
    setTakers(map);

    // Read existing settings, including maintenance mode.
    // Maintenance mode is always read fresh; the display settings are reused for a few minutes.
    const [{ data: maintenanceSetting }, settings] = await Promise.all([
      supabase.from("settings").select("value").eq("key", "maintenance_mode").maybeSingle(),
      getPublicSettings(["free_tasks_per_24h", "max_free_tasks", "upi_id", "admin_whatsapp_number", SPONSORED_UNLOCK_SETTING]),
    ]);
    const setting = (key: string) => settings.find((r) => r.key === key)?.value;

    setMaintenanceMode(maintenanceSetting?.value === true || maintenanceSetting?.value === "true");
    setUnlockMinimum(sponsoredUnlockMinimum(setting(SPONSORED_UNLOCK_SETTING)));
    // The limit saved in Admin wins; the older setting name is used only when that one is missing.
    setMaxFree(Number(setting("free_tasks_per_24h")) || Number(setting("max_free_tasks")) || 2);
    setUpi(String(setting("upi_id") ?? ""));
    setAdminWhatsApp(String(setting("admin_whatsapp_number") ?? "").replace(/[^0-9]/g, ""));

    // Business campaign commission listings
    const { data: campaigns } = await leanSelect<any>("dashboard-listings", LISTING_COLUMN_SETS, "*", (columns) => supabase
      .from("campaigns")
      .select(columns)
      .eq("status", "approved")
      .order("created_at", { ascending: false }));

    const eligible = (campaigns || []).filter((c: any) => {
      return (
        c.commission_sale_enabled === true ||
        isCommissionSalePackage(c.package_name ?? "")
      );
    });

    const sellerUsernames = [
      ...new Set(eligible.map((c: any) => c.business_username).filter(Boolean)),
    ];

    const { data: sellers } = sellerUsernames.length
      ? await supabase
          .from("businesses")
          .select("username,name,phone")
          .in("username", sellerUsernames)
      : { data: [] as any[] };

    const sellerMap = new Map((sellers ?? []).map((b: any) => [b.username, b]));

    const marketplace = eligible.map((c: any) => ({
      ...c,
      business: sellerMap.get(c.business_username),
    }));

    setCommissionListings(marketplace as CommissionListing[]);
  };

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const due = mine
      .filter((assignment) => assignment.status === "submitted" && assignment.verification_release_at)
      .map((assignment) => Date.parse(assignment.verification_release_at ?? ""))
      .filter((time) => Number.isFinite(time) && time > Date.now());
    if (!due.length) return;
    const timer = window.setTimeout(() => { void load(); }, Math.min(Math.max(0, Math.min(...due) - Date.now()) + 300, 2147483647));
    return () => window.clearTimeout(timer);
  }, [mine, load]);

  useEffect(() => {
    const expiry = Date.parse(me?.sponsored_expires_at ?? "");
    if (!Number.isFinite(expiry) || expiry <= accessNow) return;
    const timer = window.setTimeout(() => setAccessNow(Date.now()), Math.min(expiry - Date.now(), 2147483647));
    return () => window.clearTimeout(timer);
  }, [me?.sponsored_expires_at, accessNow]);

  async function agreeSponsored() {
    if (!me || agreeBusy) return;
    setAgreeBusy(true);
    try {
      const { data, error } = await supabase.from("app_users")
        .update({ sponsored_policy_accepted_at: new Date().toISOString() })
        .eq("username", me.username).is("sponsored_policy_accepted_at", null)
        .select("sponsored_policy_accepted_at").maybeSingle();
      if (error) { toast.error("Could not save your agreement. Please try again."); return; }
      if (data) setMe((previous: any) => ({ ...previous, sponsored_policy_accepted_at: data.sponsored_policy_accepted_at }));
      else await load();
    } finally { setAgreeBusy(false); }
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const freeTakenLast24h = mine.filter(
    (a) => a.task?.type === "free" && a.assigned_at >= since24h && a.status !== "rejected"
  ).length;

  const freeLimitReached = freeTakenLast24h >= maxFree;

  // Free-only earners keep existing assignments but do not see new sponsored opportunities.
  const access = smcAccess(me, smcCriteria);
  const sponsoredAllowed = isSponsoredActive(me, accessNow) && (me?.save_money !== true || access.sponsored);
  // Tasks the admin hid from marked earners are simply left out; nothing about the mark is shown.
  const visibleTasks = tasks.filter((t) => canSeeTask(t, me, access) && !(t.hide_from_negative === true && me?.negative_mark === true));
  const commissionTasks = sponsoredAllowed ? visibleTasks.filter((t) => Boolean(t.commission_sale)) : [];
  const regularTasks = visibleTasks.filter((t) => !t.commission_sale && (sponsoredAllowed || t.type === "free"));
  const freeLocked = me?.save_money === true && !access.free;
  const approvedOf = (type: string) => mine.filter((a: any) => a.status === "approved" && a.task?.type === type).length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      {sponsoredAllowed && me && "sponsored_policy_accepted_at" in me && !me.sponsored_policy_accepted_at && <Modal onClose={() => {}}>
        <div role="dialog" aria-modal="true" aria-labelledby="sponsored-unlocked-title" className="text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-primary/40 bg-primary/15 text-primary"><Wallet className="h-8 w-8" /></div>
          <div className="text-xs font-semibold uppercase tracking-widest text-primary">Your next opportunity</div>
          <h2 id="sponsored-unlocked-title" className="mt-2 font-display text-2xl font-bold text-primary">Sponsored Tasks Unlocked!</h2>
          <p className="mt-4 text-sm text-muted-foreground">Before taking a task, read and understand all rules, policies, required views and proof instructions. Follow the 18–24 hour proof guidance carefully.</p>
          <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-left text-sm">Rule violations may lead to task rejection and loss of the wallet unlock fee. You are responsible for following the instructions and for any resulting loss.</div>
          <p className="mt-3 text-xs text-muted-foreground">Access to this section does not remove each task’s wallet unlock fee.</p>
          <button autoFocus disabled={agreeBusy} onClick={agreeSponsored} className="btn-premium mt-5 w-full disabled:opacity-60">{agreeBusy ? "Saving…" : "I agree"}</button>
        </div>
      </Modal>}

      <main className="mx-auto max-w-5xl px-4 py-8">

        {/* Welcome card with wallet balance and a quick summary */}
        <div className="glass relative mb-4 overflow-hidden rounded-3xl p-6 sm:p-7">
          <div className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-primary/15 blur-3xl" aria-hidden />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-primary/30 bg-primary/10 font-display text-2xl font-bold text-primary">
                {String(me?.name || me?.username || "?").trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="eyebrow">Welcome back</div>
                <div className="mt-1 truncate font-display text-2xl font-bold">{me?.name || me?.username}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>User ID: <span className="font-mono text-primary">{me?.username}</span></span>
                  {isPremiumActive(me) && (
                    <span className="badge badge-success">
                      ★ Premium user{me?.premium_expires_at ? ` · Until ${new Date(me.premium_expires_at).toLocaleDateString()}` : " · Lifetime"}
                    </span>
                  )}
                  {me?.instanto_pro === true && <span className="badge badge-success"><Zap className="h-3 w-3" />Instanto Pro</span>}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/40 p-4 sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
              <div className="sm:text-right">
                <div className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Wallet balance</div>
                <div className="font-display text-3xl font-bold tabular-nums text-primary">
                  ₹{Number(me?.wallet ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
              <Link to="/wallet" className="btn-premium flex shrink-0 items-center gap-2 text-sm">
                <Wallet className="h-4 w-4" />
                Open Wallet
              </Link>
            </div>
          </div>
          {me && me.coins != null && <div className="relative mt-5"><SmartCoins username={me.username} coins={me.coins} onDone={load} /></div>}
        </div>

        <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>Free tasks · 24h</span><Clock className="h-4 w-4 shrink-0 text-primary" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums">{freeTakenLast24h}<span className="text-base text-muted-foreground"> / {maxFree}</span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${freeLimitReached ? "bg-gold" : "bg-primary"}`} style={{ width: `${maxFree > 0 ? Math.min(100, (freeTakenLast24h / maxFree) * 100) : 0}%` }} />
            </div>
          </div>
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>Proof pending</span><ListChecks className="h-4 w-4 shrink-0 text-primary" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums">{mine.filter((a) => a.status === "assigned").length}</div>
            <div className="mt-1 text-[0.7rem] text-muted-foreground">Tasks waiting for your screenshot</div>
          </div>
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>Under review</span><Hourglass className="h-4 w-4 shrink-0 text-primary" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums">{mine.filter((a) => a.status === "submitted").length}</div>
            <div className="mt-1 text-[0.7rem] text-muted-foreground">Results on the way</div>
          </div>
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>Approved</span><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums">{mine.filter((a) => a.status === "approved").length}</div>
            <div className="mt-1 text-[0.7rem] text-muted-foreground">In the last {TASK_HISTORY_DAYS} days</div>
          </div>
        </div>

        {freeLimitReached && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-gold/30 bg-gold/10 p-4 text-xs text-gold">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>24h free limit reached — wait for slots to clear or take sponsored tasks.</span>
          </div>
        )}

        {me && me.instanto_pro !== true && <div className="mb-6 rounded-3xl border border-primary/30 bg-primary/10 p-5">
          <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Zap className="h-6 w-6" /></div>
            <div>
              <h2 className="font-display text-xl font-bold text-primary">Upgrade to Instanto Pro</h2>
              <p className="mt-1 text-sm text-muted-foreground">Get {instantoBenefit(instantoHours)} with Instanto Pro. Contact admin to upgrade.</p>
            </div>
          </div>
          {adminWhatsApp ? <a
            href={`https://wa.me/${adminWhatsApp}?text=${encodeURIComponent(`Hi Admin, I am ${me.name || "an earner"} (DWC ID: ${me.username}). I am interested in upgrading to Instanto Pro for ${instantoBenefit(instantoHours)}. Please share the details.`)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-premium mt-4 w-full text-sm sm:w-auto"
          ><MessageCircle className="h-4 w-4" />Contact Admin to Upgrade</a> : <p className="mt-3 text-xs text-muted-foreground">Contact admin to upgrade.</p>}
        </div>}

        {me?.admin_tag === "most_success" && (
          <div className="mb-6 rounded-2xl border border-primary/40 bg-primary/10 p-4">
            <div className="font-display text-sm font-bold text-primary">⭐ Star Performer — you're doing well!</div>
            <p className="mt-1 text-xs text-muted-foreground">Your task quality is top-notch. Keep posting clear status proofs and maintaining your excellent work.</p>
          </div>
        )}
        {me?.admin_tag === "most_fail" && (
          <div className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
            <div className="font-display text-sm font-bold text-amber-300">Quality reminder — you can improve</div>
            <p className="mt-1 text-xs text-muted-foreground">Use a clear public Drive link, reach the required views, and submit your screenshot between 18–24 hours to improve approvals.</p>
          </div>
        )}
        {/* Maintenance notice: existing tasks and wallet remain accessible */}
        {maintenanceMode && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
            <Wrench className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <div className="text-sm font-semibold text-amber-400">
                Platform maintenance in progress
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                New tasks are temporarily unavailable. You can still submit proof
                for tasks you have already taken and access your wallet.
              </p>
            </div>
          </div>
        )}

        {me && !String(me.district ?? "").trim() && (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span>Go to the Profile tab and add your district. You need to add your district to take tasks.</span>
            <Link to="/profile" className="btn-premium shrink-0 text-xs">Add district</Link>
          </div>
        )}

        {me?.save_money === true && (
          <SaveMoneyPanel me={me} criteria={smcCriteria} approvedFree={approvedOf("free")} approvedSponsored={approvedOf("paid")} onChanged={load} />
        )}


        {/* MY ACTIVE / RECENT TASKS */}
        {mine.length > 0 && (
          <section className="mb-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="eyebrow">Your work</div>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">My Tasks <span className="ml-1 align-middle text-sm font-semibold text-muted-foreground">{mine.length}</span></h2>
              </div>
              <p className="text-xs text-muted-foreground">Task history is shown for {TASK_HISTORY_DAYS} days.</p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {mine.map((a) => (
                <div key={a.id} className="glass rounded-3xl p-5">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
                    <DriveMedia
                      src={a.task?.image_url}
                      className="h-20 w-20 rounded-xl object-cover"
                    />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                        <Badge>{a.task?.type === "paid" ? "Sponsored" : "Free"}</Badge>
                      </div>
                      <div className="mt-2 font-display font-semibold">{a.task?.name}</div>
                      {a.task?.caption_required === true && <div className="mt-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs leading-5 text-primary">{CAPTION_TASK_MESSAGE}</div>}
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{a.task?.required_views} views</span>
                        <span className="font-semibold text-primary">₹{a.task?.payout} payout</span>
                        {coinCount(a.task?.coin_reward) > 0 && <span className="inline-flex items-center gap-1 font-semibold text-gold"><CoinIcon className="h-4 w-4 text-[0.55rem]" />+ {coinCount(a.task?.coin_reward)} coins</span>}
                      </div>
                      {a.status === "submitted" && a.verification_release_at && Date.parse(a.verification_release_at) > Date.now() && <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-300">
                        Thank you for submission. Your result and any approved wallet credit will be released at {new Date(a.verification_release_at).toLocaleString()}. You can take other tasks now.
                      </div>}
                      {a.status === "approved" && a.verification_status === "approved" && <div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs text-primary">
                        Your task was approved · ₹{Number(a.credited_amount ?? a.task?.payout ?? 0).toLocaleString("en-IN")} credited to your wallet.{coinCount(a.coins_credited) > 0 ? ` + ${coinCount(a.coins_credited)} Smart Coins added.` : ""}
                      </div>}
                      {a.status === "rejected" && (
                        <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive-foreground">
                          <span className="font-semibold">Reason for rejection: </span>
                          {a.reject_reason || "No reason was provided."}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Commission sale details when taken */}
                  {a.task?.commission_sale && (
                    <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-xs">
                      <div className="font-semibold text-primary">
                        Commission Sale Active
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        When product is sold, get{" "}
                        <span className="font-bold text-primary">₹{a.task?.commission_percent}</span>.
                      </p>
                      {a.task?.commission_phone && (
                        <div className="mt-2 flex flex-col gap-1 border-t border-primary/20 pt-2 text-[11px]">
                          <span className="text-muted-foreground">
                            When sale is done, contact:{" "}
                            <span className="font-bold text-foreground">{a.task.commission_phone}</span>
                          </span>
                          <a
                            href={`https://wa.me/${a.task.commission_phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi, I took the task "${a.task?.name}" and made a product sale.`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center justify-center rounded-lg bg-primary/20 px-3 py-1 font-medium text-primary hover:bg-primary/30"
                          >
                            <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                            Message business on WhatsApp →
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {a.status === "assigned" && (
                    <div className="mt-3">
                      <SubmitProof assign={a} onDone={load} />
                    </div>
                  )}

                  <a
                    href={driveToDownload(a.task?.image_url || "")}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost-emerald mt-3 w-full text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Status Media
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* COMMISSION SALE CATEGORY */}
        {sponsoredAllowed && (
        <section className="mb-10">
          <SectionTitle
            title="Commission Sale"
            subtitle="Promote business products and earn commission on every sale"
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {commissionTasks.map((t) => (
              <TaskCard
                key={t.id}
                task={t}
                myAssigns={mine}
                freeLimitReached={freeLimitReached}
                upi={upi}
                wallet={Number(me?.wallet ?? 0)}
                needDistrict={!String(me?.district ?? "").trim()}
                takenCount={takers[t.id] || 0}
                maintenanceMode={maintenanceMode}
                paused={me?.is_paused === true}
                onDone={load}
              />
            ))}

            {commissionListings.map((listing) => (
              <CommissionSaleCard key={listing.id} listing={listing} />
            ))}
          </div>

          {commissionTasks.length === 0 && commissionListings.length === 0 && (
            <div className="glass rounded-2xl p-6 text-center text-xs text-muted-foreground">
              No commission products available right now. Check back soon.
            </div>
          )}
        </section>
        )}

        {!sponsoredAllowed && me && <div className="mb-6 rounded-3xl border border-primary/30 bg-primary/10 p-5">
          <h2 className="font-display text-xl font-bold">Sponsored Tasks {me.sponsored_expires_at && Date.parse(me.sponsored_expires_at) <= accessNow ? "Expired" : "Locked"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{me.save_money === true && !access.sponsored ? "Complete your Save Money Club levels above to unlock sponsored tasks." : unlockMinimum !== null ? `Top up ₹${unlockMinimum.toLocaleString("en-IN")} or more in a single payment. Sponsored access unlocks once admin approves it.` : "Contact admin to enable sponsored access."}</p>
          <Link to="/wallet" className="btn-ghost-emerald mt-4 text-sm">Go to Wallet</Link>
        </div>}

        {/* AVAILABLE STANDARD TASKS */}
        {(sponsoredAllowed ? ["free", "paid"] : ["free"]).map((taskType) => <section key={taskType} className="mb-8">
          <SectionTitle
            title={taskType === "free" ? "Free Tasks" : "Sponsored Tasks"}
            subtitle={taskType === "free" ? "Put to WhatsApp status, verify views, get paid" : "Unlock with your wallet, follow the rules and submit proof"}
          />

          {taskType === "free" && freeLocked && (
            <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm">Free tasks are locked. Complete your Save Money Club levels above to unlock them.</div>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {regularTasks.filter((t) => t.type === taskType).map((t) => (
              <TaskCard
                key={t.id}
                task={t}
                myAssigns={mine}
                freeLimitReached={freeLimitReached}
                upi={upi}
                wallet={Number(me?.wallet ?? 0)}
                needDistrict={!String(me?.district ?? "").trim()}
                takenCount={takers[t.id] || 0}
                maintenanceMode={maintenanceMode}
                paused={me?.is_paused === true}
                onDone={load}
              />
            ))}
          </div>

          {!(taskType === "free" && freeLocked) && regularTasks.filter((t) => t.type === taskType).length === 0 && (
            <div className="glass rounded-3xl p-12 text-center text-muted-foreground">
              No {taskType === "free" ? "free" : "sponsored"} tasks available right now. Check back soon.
            </div>
          )}
        </section>)}

      </main>
    </div>
  );
}

function SectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="h-9 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
      <div className="min-w-0">
        <h2 className="font-display text-xl font-bold sm:text-2xl">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

function CommissionSaleCard({
  listing,
}: {
  listing: CommissionListing;
}) {
  const [open, setOpen] = useState(false);

  const phone = (listing.business?.phone || "").trim();
  const rawNumber = phone.replace(/[^0-9]/g, "");

  const title =
    listing.product_name?.trim() ||
    listing.package_name ||
    "Promote Business Product";

  const desc =
    listing.product_description?.trim() ||
    "Earn direct commission for every customer who buys this product through your WhatsApp promotion.";

  const commission = Number(listing.seller_commission ?? 0);

  const whatsappMessage = encodeURIComponent(
    `Hi ${listing.business?.name || "Business"}, I saw your commission sale campaign "${title}" on Daily WhatsApp Challenge. I want to sell this product and earn commission. Please share details and my sales link.`
  );

  return (
    <>
      <div className="glass card-lift flex flex-col justify-between rounded-3xl p-5">
        <div>
          <DriveMedia
            src={listing.image_url}
            className="h-36 w-full rounded-2xl object-cover"
          />

          <div className="mt-3 font-semibold">{title}</div>

          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {desc}
          </p>

          <div className="mt-3 rounded-2xl border border-primary/20 bg-primary/5 p-3">
            <div className="text-[11px] text-muted-foreground">
              Your commission per completed sale
            </div>

            <div className="text-xl font-bold text-primary">
              ₹{commission.toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => setOpen(true)}
            className="btn-ghost-emerald flex-1 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            View
          </button>

          <a
            href={driveToDownload(listing.image_url)}
            target="_blank"
            rel="noreferrer"
            className="btn-ghost-emerald flex-1 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Media
          </a>
        </div>
      </div>

      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <h3 className="text-lg font-bold">{title}</h3>

            <DriveMedia
              src={listing.image_url}
              className="max-h-72 w-full rounded-2xl object-contain"
            />

            <p className="text-xs text-muted-foreground">{desc}</p>

            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3">
              <div className="text-xs text-muted-foreground">Commission</div>
              <div className="text-2xl font-bold text-primary">
                ₹{commission.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/40 p-3 text-xs text-muted-foreground">
              Contact the business directly. Sales and commission payments are handled manually.
            </div>

            {rawNumber ? (
              <a
                href={`https://wa.me/${rawNumber}?text=${whatsappMessage}`}
                target="_blank"
                rel="noreferrer"
                className="btn-premium flex w-full items-center justify-center gap-2 text-xs"
              >
                <MessageCircle className="h-4 w-4" />
                Contact Business on WhatsApp
              </a>
            ) : (
              <p className="text-center text-xs text-muted-foreground">
                No phone number provided by business.
              </p>
            )}

            <button
              onClick={() => setOpen(false)}
              className="btn-ghost-emerald w-full text-xs"
            >
              Close
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function TaskCard({
  task,
  myAssigns,
  freeLimitReached,
  upi,
  wallet,
  needDistrict,
  takenCount,
  maintenanceMode,
  paused,
  onDone,
}: {
  task: Task;
  myAssigns: Assign[];
  freeLimitReached: boolean;
  upi: string;
  wallet: number;
  needDistrict: boolean;
  takenCount: number;
  maintenanceMode: boolean;
  paused: boolean;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  const currentRun = Number(task.run_number ?? 0);
  const assign = myAssigns.find((a) => a.task_id === task.id && Number(a.task_run ?? 0) === currentRun);
  const hasCapacity = (task.max_takers || 0) > 0;
  const full = hasCapacity && takenCount >= task.max_takers;
  const ended = Boolean(task.ends_at) && new Date(task.ends_at as string).getTime() <= Date.now();
  const tags = full ? taskTags({ ...task, max_takers: 0 }, 0) : taskTags(task, takenCount);

  async function take() {
    if (ended) {
      toast.error("This task has ended.");
      setOpen(false);
      return;
    }
    if (paused) {
      toast.error("New tasks are unavailable right now.");
      setOpen(false);
      return;
    }
    if (needDistrict) {
      toast.error("Go to the Profile tab and add your district to take tasks.");
      setOpen(false);
      return;
    }
    if (maintenanceMode) {
      toast.error("New tasks are temporarily unavailable during maintenance.");
      setOpen(false);
      return;
    }

    if (!phone.trim()) {
      toast.error("Enter your WhatsApp number");
      return;
    }

    const unlockFee = Number(task.unlock_amount) || 0;
    if (task.type === "paid" && wallet < unlockFee) {
      toast.error("There is no amount in your wallet. Top up your wallet to continue.");
      return;
    }

    setLoading(true);

    try {
      // Recheck the admin maintenance setting before assigning a task.
      const { data: maintenanceSetting, error: maintenanceError } = await supabase
        .from("settings")
        .select("value")
        .eq("key", "maintenance_mode")
        .maybeSingle();

      if (maintenanceError) {
        toast.error("Could not verify task availability. Please try again.");
        return;
      }

      const isMaintenance =
        maintenanceSetting?.value === true ||
        maintenanceSetting?.value === "true";

      if (isMaintenance) {
        toast.error("New tasks are temporarily unavailable during maintenance.");
        setOpen(false);
        onDone();
        return;
      }

      const s = getSession();

      if (!s || s.role !== "user") {
        toast.error("Please log in again.");
        return;
      }

      const { data: currentAccess, error: accessError } = await supabase
        .from("app_users")
        .select("is_paused,can_sponsored,sponsored_expires_at")
        .eq("username", s.username)
        .maybeSingle();
      if (accessError || !currentAccess) {
        toast.error("Could not verify your task access. Please try again.");
        return;
      }
      if (currentAccess.is_paused === true) {
        toast.error("New tasks are unavailable right now.");
        setOpen(false);
        onDone();
        return;
      }
      if (task.type === "paid" && !isSponsoredActive(currentAccess)) {
        toast.error("Sponsored task access is not enabled for your account.");
        setOpen(false);
        onDone();
        return;
      }

      // Sponsored tasks: the database deducts the unlock fee from the wallet and assigns in one step.
      const { error } = task.type === "paid"
        ? await supabase.rpc("dwc_unlock_task" as any, { p_username: s.username, p_task_id: String(task.id), p_phone: phone.trim() } as any)
        : await supabase.from("task_assignments").insert({
            user_username: s.username,
            task_id: task.id,
            whatsapp_number: phone.trim(),
            unlock_transaction_id: null,
            status: "assigned",
            task_run: currentRun,
          });

      if (error) {
        toast.error(isMissingFn(error) ? "Sponsored tasks are being set up. Please try again later." : error.message);
      } else {
        toast.success("Task assigned! Post to WhatsApp status now.");
        setOpen(false);
        onDone();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="glass card-lift flex flex-col rounded-3xl p-5">
        <div className="flex-1">
          <div className="relative">
            <DriveMedia
              src={task.image_url}
              className="h-44 w-full rounded-2xl object-cover"
            />

            <span
              className={`absolute top-3 left-3 rounded-full px-3 py-1 text-[0.65rem] font-bold uppercase tracking-wider shadow-lg ${
                task.type === "paid"
                  ? "bg-gold text-background"
                  : "bg-primary text-primary-foreground"
              }`}
            >
              {task.type === "paid" ? "Sponsored" : "Free"}
            </span>
          </div>

          {(tags.length > 0 || task.caption_required === true) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <Badge key={tag.label} tone={tag.tone}>
                  {tag.icon === "clock" ? <Clock className="h-3 w-3" /> : tag.icon === "flame" ? <Flame className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                  {tag.label}
                </Badge>
              ))}
              {task.caption_required === true && <Badge tone="success">Caption task</Badge>}
            </div>
          )}

          <div className="mt-3 font-display text-base font-semibold leading-snug">{task.name}</div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-border bg-card/40 px-3 py-2">
              <div className="text-[0.62rem] font-semibold uppercase tracking-wider text-muted-foreground">Views needed</div>
              <div className="mt-0.5 font-display text-lg font-bold tabular-nums">{task.required_views}</div>
            </div>
            <div className="rounded-2xl border border-primary/25 bg-primary/10 px-3 py-2">
              <div className="text-[0.62rem] font-semibold uppercase tracking-wider text-muted-foreground">Payout</div>
              <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-primary">₹{task.payout}</div>
              {coinCount(task.coin_reward) > 0 && <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-gold"><CoinIcon className="h-4 w-4 text-[0.55rem]" />+ {coinCount(task.coin_reward)} coins</div>}
            </div>
          </div>

          {task.type === "paid" && (
            <div className="mt-2 flex items-center justify-between rounded-2xl border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-gold">
              <span>Unlock fee</span>
              <span className="font-bold tabular-nums">₹{task.unlock_amount}</span>
            </div>
          )}

          {hasCapacity && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-[0.7rem] font-semibold">
                <span className={full ? "text-destructive-foreground" : "text-muted-foreground"}>
                  {full ? "Task fully occupied" : `${takenCount}/${task.max_takers} slots taken`}
                </span>
                {!full && <span className="text-foreground">{task.max_takers - takenCount} left</span>}
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${full ? "bg-destructive" : "bg-primary"}`}
                  style={{ width: `${Math.min(100, (takenCount / task.max_takers) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!assign && task.commission_sale && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
              <span>Includes + ₹{task.commission_percent} commission when sold</span>
            </div>
          )}
        </div>

        {assign ? (
          <div className="mt-4 space-y-2">

            <div><Badge tone={statusTone(assign.status)}>{statusLabel(assign.status)}</Badge></div>

            {task.caption_required === true && <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3 text-xs leading-5 text-primary">{CAPTION_TASK_MESSAGE}</div>}

            {task.commission_sale && (
              <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3 text-xs text-primary-foreground/90">
                <div className="font-semibold text-primary">
                  Commission Sale Active
                </div>
                <p className="mt-1 text-muted-foreground">
                  When product is sold, get{" "}
                  <span className="font-bold text-primary">₹{task.commission_percent}</span>.
                </p>
                {task.commission_phone && (
                  <div className="mt-2 flex flex-col gap-1 border-t border-primary/20 pt-2 text-[11px]">
                    <span className="text-muted-foreground">
                      When sale is done, contact:{" "}
                      <span className="font-bold text-foreground">{task.commission_phone}</span>
                    </span>
                    <a
                      href={`https://wa.me/${task.commission_phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi, I took the task "${task.name}" and made a product sale.`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center justify-center rounded-lg bg-primary/20 px-3 py-1 font-medium text-primary hover:bg-primary/30"
                    >
                      <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                      Message business on WhatsApp →
                    </a>
                  </div>
                )}
              </div>
            )}

            {assign.status === "assigned" && (
              <SubmitProof assign={assign} onDone={onDone} />
            )}

            <a
              href={driveToDownload(task.image_url)}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost-emerald w-full text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>

          </div>
        ) : (
          <button
            disabled={paused || maintenanceMode || (task.type === "free" && freeLimitReached) || full || ended}
            onClick={() => setOpen(true)}
            className="btn-premium mt-4 w-full text-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {ended
              ? "Task ended"
              : paused
              ? "New tasks are unavailable right now"
              : maintenanceMode
              ? "Temporarily Unavailable"
              : full
              ? "Task fully occupied"
              : task.type === "free" && freeLimitReached
              ? "24h Free Limit Reached"
              : "Assign to me"}
          </button>
        )}
      </div>

      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <h3 className="text-lg font-bold">Assign Task: {task.name}</h3>

            {task.caption_required === true && <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-primary">{CAPTION_TASK_MESSAGE}</div>}

            <Field label="Your WhatsApp phone number (where you'll post status)">
              <input
                className={inputCls}
                placeholder="10-digit WhatsApp number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>

            {task.type === "paid" && (
              <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
                <div className="text-xs font-semibold text-amber-400">
                  Sponsor Unlock: ₹{task.unlock_amount} from wallet
                </div>

                {wallet >= (Number(task.unlock_amount) || 0) ? (
                  <div className="text-sm">
                    ₹{task.unlock_amount} (unlock amount) will be deducted from your wallet.
                    <div className="mt-1 text-xs text-muted-foreground">Wallet balance: ₹{wallet}</div>
                  </div>
                ) : (
                  <div className="space-y-2 text-sm">
                    <div className="text-rose-400">There is no amount in your wallet. Top up your wallet to continue.</div>
                    <div className="text-xs text-muted-foreground">Wallet balance: ₹{wallet}</div>
                    <Link to="/wallet" className="btn-ghost-emerald w-full text-xs">Top up wallet</Link>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={take}
              disabled={paused || loading || maintenanceMode || (task.type === "paid" && wallet < (Number(task.unlock_amount) || 0))}
              className="btn-premium w-full disabled:cursor-not-allowed disabled:opacity-60"
            >
              {paused
                ? "New tasks are unavailable right now"
                : maintenanceMode
                ? "Temporarily Unavailable"
                : loading
                ? "Assigning..."
                : "Confirm & Download"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function SubmitProof({
  assign,
  onDone,
}: {
  assign: Assign;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const instantoHours = useInstantoDelay(open);
  const [releaseAt, setReleaseAt] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [proofUrl, setProofUrl] = useState("");
  const [views, setViews] = useState("");
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<"form" | "scanning" | "success" | "held" | "rejected">("form");
  const [progressMessage, setProgressMessage] = useState("Verifying screenshot…");
  const [progress, setProgress] = useState(0);
  const [formError, setFormError] = useState("");
  const [resultReason, setResultReason] = useState("");
  const [credited, setCredited] = useState(0);

  const assigned = new Date(assign.assigned_at).getTime();
  const elapsedHours = (Date.now() - assigned) / (1000 * 60 * 60);
  const canSubmit = elapsedHours >= 18 && elapsedHours <= 24;

  function finish() {
    setOpen(false);
    setPhase("form");
    setScreenshot(null);
    setProofUrl("");
    setViews("");
    setFormError("");
    onDone();
  }

  async function submit() {
    if (loading) return;
    const enteredViews = Number(views);
    if (!screenshot) { setFormError("Upload your status screenshot first"); return; }
    if (!proofUrl.trim() || !views.trim() || !Number.isInteger(enteredViews) || enteredViews < 0) {
      setFormError("Provide the Google Drive proof URL and a valid views count");
      return;
    }
    const session = getSession();
    if (!session || session.role !== "user") { toast.error("Please log in again"); return; }

    // Criteria first: a failing time window or entered count skips the scan and is
    // sent without a scan so the database records the same rejection (delay unchanged).
    const requiredViews = Number(assign.task?.required_views ?? 0);
    const preCheck = proofVerdict({ assignedAt: assign.assigned_at, enteredViews, scannedViews: requiredViews, requiredViews });

    setLoading(true);
    setPhase("scanning");
    setProgress(0);
    setProgressMessage("Verifying screenshot…");
    setFormError("");
    try {
      // OCR is deliberately local: only the Drive link and extracted numbers leave the browser.
      // Failing time/view criteria keeps its original verdict and skips both network and image scans.
      let linkPublic = true;
      let scannedViews: number | null = requiredViews;
      if (preCheck.approved) {
        setProgressMessage("Checking Google Drive link…");
        setProgress(0.05);
        linkPublic = await isDriveLinkPublic(proofUrl);
        const { data: offSetting } = await supabase.from("settings").select("value").eq("key", "screenshot_verification_off").maybeSingle();
        const shotCheckOff = offSetting?.value === true || offSetting?.value === "true";
        if (linkPublic && shotCheckOff) {
          // Admin turned screenshot reading off: only entered views and time decide.
          for (const step of [0.3, 0.6, 0.9]) {
            setProgressMessage(step < 0.6 ? "Checking status screenshot…" : "Reading the views count…");
            setProgress(step);
            await new Promise((resolve) => setTimeout(resolve, 700));
          }
          scannedViews = enteredViews;
        } else if (linkPublic) {
          scannedViews = await readStatusViews(screenshot, (message, value) => {
            setProgressMessage(message);
            setProgress(value);
          }, { enteredViews, requiredViews }).catch(() => null);
        } else {
          scannedViews = 0;
        }
      }
      setScreenshot(null);
      setFileInputKey((key) => key + 1);
      if (scannedViews === null) {
        setPhase("form");
        setFormError(REUPLOAD_SCREENSHOT_MESSAGE);
        toast.error(REUPLOAD_SCREENSHOT_MESSAGE);
        return;
      }

      setProgressMessage("Checking views and submission time…");
      setProgress(0.96);
      const { data, error } = await supabase.rpc("dwc_submit_auto_proof" as any, {
        p_assignment_id: String(assign.id),
        p_username: session.username,
        p_proof_url: proofUrl.trim(),
        p_views: enteredViews,
        p_scanned_views: scannedViews,
        p_link_public: linkPublic,
      } as any);
      if (error) {
        setPhase("form");
        toast.error(isMissingFn(error) ? "Automatic verification is being set up. Please try again later." : error.message);
        return;
      }
      const result = (Array.isArray(data) ? data[0] : data) as any;
      if (!result) throw new Error("Missing verification result");
      setProgress(1);
      if (result.status === "approved") {
        setCredited(Number(result.credited_amount ?? assign.task?.payout ?? 0));
        setPhase("success");
      } else if (result.status === "rejected") {
        setResultReason(String(result.reject_reason ?? "Your task is rejected because the screenshot did not meet the task criteria."));
        setPhase("rejected");
      } else {
        setReleaseAt(result.release_at ?? null);
        const { data: user } = await supabase.from("app_users").select("instanto_pro").eq("username", session.username).maybeSingle();
        setShowUpgrade(user?.instanto_pro !== true);
        setPhase("held");
      }
    } catch (cause) {
      // An unreadable, cropped, oversized or unsupported image always gets the safe re-upload path.
      setPhase("form");
      setScreenshot(null);
      setFileInputKey((key) => key + 1);
      setFormError(REUPLOAD_SCREENSHOT_MESSAGE);
      toast.error(cause instanceof Error && cause.message === "Missing verification result" ? "Verification could not be completed. Please try again." : REUPLOAD_SCREENSHOT_MESSAGE);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-premium w-full text-xs">Submit Proof</button>

      {open && <Modal onClose={() => { if (!loading) { if (phase === "form") setOpen(false); else finish(); } }}>
        <div className="space-y-4">
          <h3 className="text-lg font-bold">Submit Views Proof</h3>

          {phase === "scanning" && <div className="py-8 text-center" role="status" aria-live="polite">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-primary/40 bg-primary/10 text-primary"><ScanLine className="h-8 w-8 animate-pulse" /></div>
            <h4 className="mt-5 font-display text-xl font-bold">Verifying screenshot…</h4>
            <p className="mt-2 text-sm text-muted-foreground">{progressMessage}</p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            <p className="mt-3 text-xs text-muted-foreground">Checking status screenshot securely in your browser. Your photo is not saved on our server.</p>
          </div>}

          {phase === "form" && <>
            {!canSubmit && <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-400">
              Note: Proof submission is typically allowed between 18–24 hours after taking task (currently {elapsedHours.toFixed(1)}h).
            </div>}
            {formError && <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive-foreground">{formError}</div>}

            <Field label="1. Upload the same status screenshot">
              <input key={fileInputKey} type="file" accept="image/*,.png,.jpg,.jpeg,.webp,.heic,.heif" className={inputCls} onChange={(event) => { setScreenshot(event.target.files?.[0] ?? null); setFormError(""); }} />
              <p className="mt-1 text-xs text-muted-foreground">Used only for instant browser verification. The photo is not uploaded or saved on our server.</p>
            </Field>

            <div className="rounded-xl border border-border bg-card/40 p-3 text-xs text-muted-foreground">
              <div className="font-semibold text-foreground">2. Get the Google Drive screenshot link:</div>
              Upload the same screenshot to Google Drive → Share → Anyone with link → Viewer → paste the link below. Only this Drive link is stored as proof.
            </div>
            <Field label="Google Drive Screenshot Link">
              <input className={inputCls} placeholder="https://drive.google.com/file/d/..." value={proofUrl} onChange={(event) => setProofUrl(event.target.value)} />
            </Field>
            <Field label="3. Total Views Count (matching screenshot)">
              <input type="number" min={0} className={inputCls} placeholder="e.g. 150" value={views} onChange={(event) => setViews(event.target.value)} />
            </Field>
            <button onClick={submit} disabled={loading} className="btn-premium w-full"><ScanLine className="h-4 w-4" />Verify Screenshot & Submit</button>
          </>}


          {phase === "success" && <div className="py-6 text-center" role="status">
            <CheckCircle2 className="mx-auto h-20 w-20 text-primary" />
            <h4 className="mt-4 font-display text-2xl font-bold text-primary">Verification successful!</h4>
            <p className="mt-3 text-lg"><span className="font-bold text-primary">₹{credited.toLocaleString("en-IN")} ✓</span> credited to your wallet</p>
            <p className="mt-2 text-xs text-muted-foreground">Instanto Pro verification and wallet credit completed instantly.</p>
            <button onClick={finish} className="btn-premium mt-6 w-full">Done</button>
          </div>}

          {phase === "held" && <div className="py-6 text-center" role="status">
            <CheckCircle2 className="mx-auto h-16 w-16 text-primary" />
            <h4 className="mt-4 font-display text-xl font-bold">Thank you for submission</h4>
            <p className="mt-3 text-sm text-muted-foreground">Your screenshot is being verified. Your result and any approved wallet credit will be released {releaseAt ? `at ${new Date(releaseAt).toLocaleString()}` : "at the scheduled release time"}. You can take other tasks now.</p>
            {showUpgrade && <p className="mt-3 text-xs text-primary">Upgrade to Instanto Pro to get {instantoBenefit(instantoHours)}.</p>}
            <button onClick={finish} className="btn-premium mt-6 w-full">Got it</button>
          </div>}

          {phase === "rejected" && <div className="py-6 text-center" role="alert">
            <ScanLine className="mx-auto h-16 w-16 text-destructive" />
            <h4 className="mt-4 font-display text-xl font-bold text-destructive-foreground">Task rejected</h4>
            <p className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm">{resultReason}</p>
            <button onClick={finish} className="btn-premium mt-6 w-full">OK</button>
          </div>}
        </div>
      </Modal>}
    </>
  );
}

function Modal({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur"
      onClick={onClose}
    >
      <div
        className="glass max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}


