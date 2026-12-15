export type ReportEvent = { created_at: string };
export type ReportSubmission = { submitted_at: string; views: number | string | null };
export type ReportPayout = ReportEvent & { amount: number | string | null };

export function netTaskProfit(payout: number | string | null | undefined, unlockAmount: number | string | null | undefined) {
  const earnings = Number(payout);
  if (!Number.isFinite(earnings) || earnings <= 0) return 0;
  const unlock = Number(unlockAmount);
  return earnings - (Number.isFinite(unlock) && unlock > 0 ? unlock : 0);
}

export function buildProfitReport(packages: ReportPayout[], sponsoredRevenue: number, rejectedAmount: number, totalPayout: number, now = new Date()) {
  const { start, end } = reportWindow(now);
  const businessPackages = packages.reduce((sum, purchase) => {
    const time = new Date(purchase.created_at).getTime();
    const amount = Number(purchase.amount);
    return Number.isFinite(time) && time >= start.getTime() && time <= end.getTime() && Number.isFinite(amount) && amount > 0 ? sum + amount : sum;
  }, 0);
  return { businessPackages, total: businessPackages + sponsoredRevenue + rejectedAmount - totalPayout };
}

export function reportWindow(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 29);
  return { start, end: now };
}

export function buildAdminReport(tasks: ReportEvent[], submissions: ReportSubmission[], payouts: ReportPayout[], now = new Date()) {
  const { start, end } = reportWindow(now);
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return { timestamp: date.getTime(), date: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), tasks: 0, submissions: 0, views: 0, payoutCount: 0, payouts: 0 };
  });
  const bucket = (value: string) => {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time) || time < start.getTime() || time > end.getTime()) return undefined;
    return [...days].reverse().find((day) => time >= day.timestamp);
  };
  const positive = (value: number | string | null) => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
  };
  tasks.forEach((task) => { const day = bucket(task.created_at); if (day) day.tasks += 1; });
  submissions.forEach((submission) => {
    const day = bucket(submission.submitted_at);
    if (day) { day.submissions += 1; day.views += positive(submission.views); }
  });
  payouts.forEach((payout) => {
    const day = bucket(payout.created_at);
    if (day) { day.payoutCount += 1; day.payouts += positive(payout.amount); }
  });
  const totals = days.reduce((sum, day) => ({ tasks: sum.tasks + day.tasks, submissions: sum.submissions + day.submissions, views: sum.views + day.views, payoutCount: sum.payoutCount + day.payoutCount, payouts: sum.payouts + day.payouts }), { tasks: 0, submissions: 0, views: 0, payoutCount: 0, payouts: 0 });
  return { days, totals, start, end };
}
export type ReportTask = { id: string; type: string | null; payout: number | string | null; unlock_amount: number | string | null };
export type ReportReview = { task_id: string; status: string; submitted_at: string };
export type ReportUnlock = { task_id: string; assigned_at: string };

// Free vs sponsored split for the same 30-day window.
export function buildTypeBreakdown(allTasks: ReportTask[], postedTasks: (ReportEvent & { type: string | null })[], reviews: ReportReview[], unlocks: ReportUnlock[], now = new Date()) {
  const { start, end } = reportWindow(now);
  const inWindow = (value: string) => { const t = new Date(value).getTime(); return Number.isFinite(t) && t >= start.getTime() && t <= end.getTime(); };
  const num = (value: number | string | null) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : 0; };
  const byId = new Map(allTasks.map((t) => [String(t.id), t]));
  const kind = (type: string | null) => (type === "paid" ? "paid" : "free");
  const out = { freePosted: 0, paidPosted: 0, freeAccepted: 0, paidAccepted: 0, freeRejected: 0, freeSaved: 0, paidUnlocks: 0, paidRevenue: 0, paidRejected: 0, paidRejectedRevenue: 0 };
  postedTasks.forEach((t) => { if (inWindow(t.created_at)) { if (kind(t.type) === "paid") out.paidPosted += 1; else out.freePosted += 1; } });
  reviews.forEach((r) => {
    const task = byId.get(String(r.task_id));
    if (!task || !inWindow(r.submitted_at)) return;
    const k = kind(task.type);
    if (r.status === "approved") { if (k === "paid") out.paidAccepted += 1; else out.freeAccepted += 1; }
    if (r.status === "rejected" && k === "free") { out.freeRejected += 1; out.freeSaved += num(task.payout); }
    if (r.status === "rejected" && k === "paid") { out.paidRejected += 1; out.paidRejectedRevenue += num(task.unlock_amount); }
  });
  unlocks.forEach((u) => {
    const task = byId.get(String(u.task_id));
    if (!task || kind(task.type) !== "paid" || !inWindow(u.assigned_at)) return;
    out.paidUnlocks += 1; out.paidRevenue += num(task.unlock_amount);
  });
  return out;
}

export type ReportCampaign = ReportPayout & { status?: string | null };

// Real cash profit for the same 30-day window: (approved business packages + approved top-ups) − completed withdrawals.
export function buildCashProfit(campaigns: ReportCampaign[], topups: ReportPayout[], withdrawals: ReportPayout[], now = new Date()) {
  const { start, end } = reportWindow(now);
  const sum = (rows: ReportPayout[]) => rows.reduce((total, row) => {
    const time = new Date(row.created_at).getTime();
    const amount = Math.abs(Number(row.amount));
    return Number.isFinite(time) && time >= start.getTime() && time <= end.getTime() && Number.isFinite(amount) ? total + amount : total;
  }, 0);
  const businessPackages = sum(campaigns.filter((c) => c.status !== "pending" && c.status !== "rejected"));
  const approvedTopups = sum(topups);
  const cashIn = businessPackages + approvedTopups;
  const cashOut = sum(withdrawals);
  return { businessPackages, approvedTopups, cashIn, cashOut, total: cashIn - cashOut };
}

