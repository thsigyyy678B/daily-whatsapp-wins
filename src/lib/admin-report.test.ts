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
describe("free vs sponsored split", () => {
  it("counts accepted, free rejection savings and sponsored unlock revenue", async () => {
    const { buildTypeBreakdown } = await import("./admin-report");
    const now = new Date(2026, 11, 4, 12, 0); const d = now.toISOString();
    const tasks = [{ id: "f", type: "free", payout: 5, unlock_amount: 0 }, { id: "p", type: "paid", payout: 20, unlock_amount: 30 }];
    const r = buildTypeBreakdown(tasks, [{ created_at: d, type: "free" }, { created_at: d, type: "paid" }], [{ task_id: "f", status: "approved", submitted_at: d }, { task_id: "f", status: "rejected", submitted_at: d }, { task_id: "p", status: "approved", submitted_at: d }], [{ task_id: "p", assigned_at: d }, { task_id: "f", assigned_at: d }], now);
    assert.deepEqual(r, { freePosted: 1, paidPosted: 1, freeAccepted: 1, paidAccepted: 1, freeRejected: 1, freeSaved: 5, paidUnlocks: 1, paidRevenue: 30 });
  });
});
