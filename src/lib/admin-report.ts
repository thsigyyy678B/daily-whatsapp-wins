export type ReportEvent = { created_at: string };
export type ReportSubmission = { submitted_at: string; views: number | string | null };
export type ReportPayout = ReportEvent & { amount: number | string | null };

export function reportWindow(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 9);
  return { start, end: now };
}

export function buildAdminReport(tasks: ReportEvent[], submissions: ReportSubmission[], payouts: ReportPayout[], now = new Date()) {
  const { start, end } = reportWindow(now);
  const days = Array.from({ length: 10 }, (_, index) => {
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

