import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateBusinessMonthlyDue,
  MAX_BUSINESSES,
  MAX_FREE_TASKS,
  MAX_PAID_TASKS,
  MAX_USERS,
} from "@/lib/limits";

describe("business capacity and monthly due", () => {
  it("allows up to 50 registered business accounts", () => {
    assert.equal(MAX_BUSINESSES, 50);
  });

  it("allows up to 250 earner accounts", () => {
    assert.equal(MAX_USERS, 250);
  });

  it("allows up to 35 free tasks and 165 sponsored tasks", () => {
    assert.equal(MAX_FREE_TASKS, 35);
    assert.equal(MAX_PAID_TASKS, 165);
  });

  it("calculates the live business due from current accounts and package purchases", () => {
    assert.equal(calculateBusinessMonthlyDue(["new-business"], []), 50);
    assert.equal(
      calculateBusinessMonthlyDue(["packaged-business"], [
        { business_username: "packaged-business", amount: 400 },
        { business_username: "packaged-business", amount: 1_500 },
      ]),
      175,
    );
  });
});