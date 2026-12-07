import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getWashoutCandidates } from "@/lib/washout";

const now = Date.parse("2026-12-07T15:35:00Z");
const cutoff = now - 5 * 24 * 60 * 60 * 1000;
const old = new Date(cutoff - 1).toISOString();
const page =
  <T>(rows: T[], cap = 500) =>
  async (from: number, to: number) => ({
    data: rows.slice(from, Math.min(to + 1, from + cap)),
    error: null,
  });

describe("five-day washout safety", () => {
  it("protects a recent task beyond the first 1,000 assignments", async () => {
    const activity = Array.from({ length: 1200 }, () => ({ user_username: "other" }));
    activity.push({ user_username: "active" });
    const candidates = await getWashoutCandidates(
      page([
        { username: "active", created_at: old },
        { username: "inactive", created_at: old },
      ]),
      async (date, from, to) => {
        assert.equal(date, new Date(cutoff).toISOString());
        return page(activity)(from, to);
      },
      now,
    );
    assert.deepEqual(candidates, ["inactive"]);
  });

  it("protects new users and users registered exactly at the cutoff", async () => {
    assert.deepEqual(
      await getWashoutCandidates(
        page([
          { username: "new", created_at: new Date(now).toISOString() },
          { username: "boundary", created_at: new Date(cutoff).toISOString() },
          { username: "old", created_at: old },
          { username: "unknown", created_at: null },
        ]),
        async () => ({ data: [], error: null }),
        now,
      ),
      ["old"],
    );
  });

  it("protects active and lifetime Premium, but not expired Premium", async () => {
    assert.deepEqual(
      await getWashoutCandidates(
        page([
          { username: "lifetime", created_at: old, is_premium: true },
          {
            username: "premium",
            created_at: old,
            is_premium: true,
            premium_expires_at: new Date(now + 1).toISOString(),
          },
          {
            username: "expired",
            created_at: old,
            is_premium: true,
            premium_expires_at: new Date(now).toISOString(),
          },
        ]),
        async () => ({ data: [], error: null }),
        now,
      ),
      ["expired"],
    );
  });

  it("reads every user even when the service returns smaller pages", async () => {
    const users = Array.from({ length: 1101 }, (_, i) => ({ username: `u${i}`, created_at: old }));
    const candidates = await getWashoutCandidates(
      page(users, 100),
      async () => ({ data: [], error: null }),
      now,
    );
    assert.equal(candidates.length, 1101);
    assert.equal(candidates.at(-1), "u1100");
  });

  it("aborts if a later activity page fails", async () => {
    await assert.rejects(
      getWashoutCandidates(
        page([{ username: "old", created_at: old }]),
        async (_cutoff, from) =>
          from === 0
            ? { data: Array.from({ length: 500 }, () => ({ user_username: "other" })), error: null }
            : { data: null, error: new Error("Network failure") },
        now,
      ),
    );
  });

  it("aborts if the user lookup fails or returns no data", async () => {
    await assert.rejects(
      getWashoutCandidates(
        async () => ({ data: null, error: null }),
        async () => ({ data: [], error: null }),
        now,
      ),
    );
  });
});
