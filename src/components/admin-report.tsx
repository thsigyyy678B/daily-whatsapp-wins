import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { BadgeX, ClipboardList, Eye, IndianRupee, RefreshCw, Send, ShoppingBag, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { buildAdminReport, buildCashProfit, buildTypeBreakdown, reportWindow, type ReportReview, type ReportTask, type ReportUnlock, type ReportCampaign, type ReportEvent, type ReportPayout, type ReportSubmission } from "@/lib/admin-report";
import { supabase } from "@/lib/supabase";

type Report = ReturnType<typeof buildAdminReport> & { split: ReturnType<typeof buildTypeBreakdown>; profit: ReturnType<typeof buildCashProfit>; walletBalance: number; spent24h: number };

async function readReportRows<T>(table: string, columns: string, dateColumn: string, start: string, end: string, filter: Record<string, string> = {}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = dateColumn
      ? supabase.from(table).select(columns).gte(dateColumn, start).lte(dateColumn, end).order(dateColumn).order("id").range(offset, offset + 999)
      : supabase.from(table).select(columns).order("id").range(offset, offset + 999);
    for (const [key, value] of Object.entries(filter)) query = query.eq(key, value);
    const { data, error } = await query;
    if (error) throw new Error("Unable to load the report. Please try again.");
    const page = (data ?? []) as unknown as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function readCurrentWalletBalance(): Promise<number> {
  let total = 0;
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from("app_users").select("wallet").is("washed_out_at", null).order("username").range(offset, offset + 999);
    if (error) throw new Error("Unable to load current wallet balances. Please try again.");
    const page = data ?? [];
    total += page.reduce((sum, row) => {
      const amount = Number(row.wallet);
      return Number.isFinite(amount) ? sum + amount : sum;
    }, 0);
    if (page.length < 1000) return total;
  }
}

const number = (value: number) => value.toLocaleString("en-IN");
const chartConfig = {
  tasks: { label: "Tasks posted", color: "var(--primary)" },
  views: { label: "Submitted views", color: "var(--gold)" },
  payouts: { label: "Payout given (₹)", color: "var(--primary)" },
};

export function AdminReport() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const now = new Date();
      const { start, end } = reportWindow(now);
      const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const [tasks, submissions, payouts, allTasks, unlocks, packages, topups, withdrawals, walletBalance, recentWalletActivity] = await Promise.all([
        readReportRows<ReportEvent & { type: string | null }>("tasks", "created_at,type", "created_at", start.toISOString(), end.toISOString()),
        readReportRows<ReportSubmission & ReportReview>("task_assignments", "submitted_at,views,task_id,status", "submitted_at", start.toISOString(), end.toISOString()),
        readReportRows<ReportPayout>("wallet_history", "created_at,amount", "created_at", start.toISOString(), end.toISOString(), { type: "task_payout" }),
        readReportRows<ReportTask>("tasks", "id,type,payout,unlock_amount", "", "", ""),
        readReportRows<ReportUnlock>("task_assignments", "task_id,assigned_at", "assigned_at", start.toISOString(), end.toISOString()),
        readReportRows<ReportCampaign>("campaigns", "created_at,amount,status", "created_at", start.toISOString(), end.toISOString()),
        readReportRows<ReportPayout>("wallet_history", "created_at,amount", "created_at", start.toISOString(), end.toISOString(), { type: "topup_approved" }),
        readReportRows<{ completed_at: string; amount: number | string | null }>("withdrawals", "completed_at,amount", "completed_at", start.toISOString(), end.toISOString(), { status: "done" }),
        readCurrentWalletBalance(),
        readReportRows<ReportPayout & { type: string | null }>("wallet_history", "created_at,amount,type", "created_at", since24h, end.toISOString()),
      ]);
      const summary = buildAdminReport(tasks, submissions, payouts, now);
      const split = buildTypeBreakdown(allTasks, tasks, submissions, unlocks, now);
      const spent24h = recentWalletActivity.reduce((sum, row) => {
        const amount = Number(row.amount);
        return Number.isFinite(amount) && amount < 0 && !String(row.type ?? "").startsWith("withdraw") ? sum + Math.abs(amount) : sum;
      }, 0);
      setReport({ ...summary, split, walletBalance, spent24h, profit: buildCashProfit(packages, topups, withdrawals.map((w) => ({ created_at: w.completed_at, amount: w.amount })), now) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the report.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <section className="space-y-6" aria-label="Last 30 days report">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-normal">Report <span className="text-sm font-normal text-muted-foreground">· Last 30 days</span></h2>
          <p className="mt-1 text-xs text-muted-foreground">{report ? `${report.start.toLocaleDateString("en-IN")} – ${report.end.toLocaleDateString("en-IN")} · Updated ${report.end.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Today and the previous 29 days"}</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button>
      </header>
      {error ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive-foreground">{error}</div> : loading ? <div role="status" className="py-16 text-center text-muted-foreground">Loading report…</div> : report && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Tasks posted", value: number(report.totals.tasks), icon: ClipboardList, note: "Free + sponsored" },
            { label: "Views got", value: number(report.totals.views), icon: Eye, note: "Views reported in submitted proofs" },
            { label: "Payout given", value: `₹${number(report.totals.payouts)}`, icon: IndianRupee, note: `${number(report.totals.payoutCount)} task payouts credited` },
            { label: "Proofs submitted", value: number(report.totals.submissions), icon: Send, note: "Submissions received" },
          ].map((stat) => <div key={stat.label} className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span>{stat.label}</span><stat.icon className="h-4 w-4 text-primary" /></div>
            <div className="mt-3 break-words font-display text-3xl font-bold tabular-nums tracking-normal">{stat.value}</div>
            <p className="mt-2 text-xs text-muted-foreground">{stat.note}</p>
          </div>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Free tasks given", value: number(report.split.freePosted), note: `Sponsored tasks given: ${number(report.split.paidPosted)}` },
            { label: "Accepted submissions", value: `Free ${number(report.split.freeAccepted)} · Paid ${number(report.split.paidAccepted)}`, note: "Approved proofs" },
            { label: "Free: total given", value: `₹${number(report.totals.payouts)}`, note: `Gained from ${number(report.split.freeRejected)} free rejections: ₹${number(report.split.freeSaved)}` },
            { label: "Sponsored payments got", value: `₹${number(report.split.paidRevenue)}`, note: `${number(report.split.paidUnlocks)} sponsored unlocks` },
          ].map((stat) => <div key={stat.label} className="rounded-lg border border-border bg-card p-5">
            <div className="text-sm text-muted-foreground">{stat.label}</div>
            <div className="mt-3 break-words font-display text-2xl font-bold tabular-nums tracking-normal">{stat.value}</div>
            <p className="mt-2 text-xs text-muted-foreground">{stat.note}</p>
          </div>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Total users wallet balance present", value: `₹${number(report.walletBalance)}`, icon: Wallet, note: "Current balances of active earner accounts" },
            { label: "Last 24 hours spent from wallet", value: `₹${number(report.spent24h)}`, icon: ShoppingBag, note: "Task unlocks and other wallet spending, excluding withdrawals" },
            { label: "Amount from sponsored task rejection", value: `₹${number(report.split.paidRejectedRevenue)}`, icon: BadgeX, note: `${number(report.split.paidRejected)} sponsored rejections · unlock amounts retained` },
          ].map((stat) => <div key={stat.label} className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span>{stat.label}</span><stat.icon className="h-4 w-4 text-primary" /></div>
            <div className="mt-3 break-words font-display text-3xl font-bold tabular-nums tracking-normal">{stat.value}</div>
            <p className="mt-2 text-xs text-muted-foreground">{stat.note}</p>
          </div>)}
        </div>
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span>Real cash profit · Last 30 days</span><IndianRupee className="h-4 w-4 text-primary" /></div>
          <div className="mt-3 break-words font-display text-3xl font-bold tabular-nums tracking-normal">₹{number(report.profit.total)}</div>
          <p className="mt-3 text-sm text-muted-foreground">Real cash profit = (Approved business packages + Approved wallet top-ups) − Completed withdrawals</p>
          <p className="mt-2 break-words text-sm tabular-nums">(₹{number(report.profit.businessPackages)} + ₹{number(report.profit.approvedTopups)}) − ₹{number(report.profit.cashOut)} = ₹{number(report.profit.total)}</p>
        </div>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="min-w-0 border-t border-border pt-5">
            <h3 className="mb-4 font-display font-semibold tracking-normal">Tasks posted daily</h3>
            <ChartContainer config={chartConfig} className="h-64 w-full aspect-auto">
              <BarChart data={report.days} accessibilityLayer margin={{ left: -20, right: 8 }}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="tasks" fill="var(--color-tasks)" radius={[4, 4, 0, 0]} maxBarSize={36} /></BarChart>
            </ChartContainer>
          </div>
          <div className="min-w-0 border-t border-border pt-5">
            <h3 className="mb-4 font-display font-semibold tracking-normal">Views got daily</h3>
            <ChartContainer config={chartConfig} className="h-64 w-full aspect-auto">
              <LineChart data={report.days} accessibilityLayer margin={{ left: -12, right: 8 }}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Line dataKey="views" type="monotone" stroke="var(--color-views)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} /></LineChart>
            </ChartContainer>
          </div>
        </div>
        <div className="border-t border-border pt-5">
          <h3 className="mb-4 font-display font-semibold tracking-normal">Payout given daily · ₹</h3>
          <ChartContainer config={chartConfig} className="h-64 w-full aspect-auto">
            <BarChart data={report.days} accessibilityLayer margin={{ left: -12, right: 8 }}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} /><YAxis tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="payouts" fill="var(--color-payouts)" radius={[4, 4, 0, 0]} maxBarSize={44} /></BarChart>
          </ChartContainer>
        </div>
        <div className="overflow-x-auto border-t border-border pt-5">
          <h3 className="mb-3 font-display font-semibold tracking-normal">Daily breakdown</h3>
          <table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr>{["Date", "Tasks posted", "Views got", "Proofs", "Payout given"].map((title) => <th key={title} className="whitespace-nowrap px-3 py-3 font-medium">{title}</th>)}</tr></thead><tbody>{report.days.map((day) => <tr key={day.timestamp} className="border-t border-border tabular-nums"><td className="whitespace-nowrap px-3 py-3">{day.date}</td><td className="px-3 py-3">{number(day.tasks)}</td><td className="px-3 py-3 text-gold">{number(day.views)}</td><td className="px-3 py-3">{number(day.submissions)}</td><td className="px-3 py-3 text-primary">₹{number(day.payouts)}</td></tr>)}</tbody></table>
          {report.totals.tasks === 0 && report.totals.submissions === 0 && report.totals.payoutCount === 0 && <p className="py-4 text-sm text-muted-foreground">No activity recorded in the last 30 days.</p>}
        </div>
      </>}
    </section>
  );
}
