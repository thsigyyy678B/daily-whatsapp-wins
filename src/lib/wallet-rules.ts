import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withdrawableBalance } from "./wallet-rules";

const now = Date.parse("2026-12-11T12:00:00Z");
const day = 86400000;
const at = (offset: number) => new Date(now - offset * day).toISOString();

describe("wallet withdrawal rules", () => {
  it("normal top-ups cannot be withdrawn but task earnings can", () => {
    const r = withdrawableBalance(150, [{ amount: 100, type: "topup_approved", created_at: at(100) }, { amount: 50, type: "task_payout", created_at: at(1) }], 500, 30, now);
    assert.deepEqual(r, { locked: 100, withdrawable: 50 });
  });
  it("qualifying top-up unlocks after the hold days", () => {
    const h = [{ amount: 500, type: "topup_approved", created_at: at(10) }];
    assert.equal(withdrawableBalance(500, h, 500, 30, now).withdrawable, 0);
    assert.equal(withdrawableBalance(500, h, 500, 5, now).withdrawable, 500);
  });
  it("spending uses locked top-up money first", () => {
    const r = withdrawableBalance(80, [{ amount: 100, type: "topup_approved", created_at: at(1) }, { amount: -40, type: "task_unlock", created_at: at(1) }, { amount: 20, type: "task_payout", created_at: at(1) }], 500, 30, now);
    assert.deepEqual(r, { locked: 60, withdrawable: 20 });
  });
  it("withdrawals do not reduce the locked amount", () => {
    const r = withdrawableBalance(100, [{ amount: 100, type: "topup_approved", created_at: at(1) }, { amount: 30, type: "task_payout", created_at: at(1) }, { amount: -30, type: "withdraw_pending", created_at: at(1) }], null, 30, now);
    assert.deepEqual(r, { locked: 100, withdrawable: 0 });
  });
});
