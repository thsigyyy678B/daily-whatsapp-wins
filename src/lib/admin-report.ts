import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAdminReport, reportWindow } from "./admin-report";

describe("admin last 10 days report", () => {
  const now = new Date(2026, 11, 4, 12, 0);
  it("includes today and the preceding nine days only", () => {
    const { start } = reportWindow(now);
    assert.equal(start.getTime(), new Date(2026, 10, 25).getTime());
    const report = buildAdminReport([
      { created_at: start.toISOString() },
      { created_at: now.toISOString() },
      { created_at: new Date(start.getTime() - 1).toISOString() },
      { created_at: new Date(now.getTime() + 1).toISOString() },
    ], [], [], now);
    assert.equal(report.days.length, 10);
    assert.equal(report.totals.tasks, 2);
  });
  it("sums submitted views and actual task payout entries in the window", () => {
    const date = now.toISOString();
    const report = buildAdminReport([], [{ submitted_at: date, views: 93 }, { submitted_at: date, views: "60" }], [{ created_at: date, amount: 5 }, { created_at: date, amount: "10" }], now);
    assert.equal(report.totals.views, 153);
    assert.equal(report.totals.submissions, 2);
    assert.equal(report.totals.payoutCount, 2);
    assert.equal(report.totals.payouts, 15);
    assert.equal(report.days[9]?.payouts, 15);
  });
});
