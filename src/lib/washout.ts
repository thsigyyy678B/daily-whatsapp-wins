import { isPremiumActive } from "@/lib/limits";

const PAGE_SIZE = 500;
const INACTIVITY_MS = 5 * 24 * 60 * 60 * 1000;

export function isCleanupDue(lastRun: number, now = Date.now()): boolean {
  return !Number.isFinite(lastRun) || lastRun <= 0 || now < lastRun || now - lastRun >= 10 * 60 * 60 * 1000;
}

type Earner = {
  username: string;
  created_at: string | null;
  is_premium?: boolean | null;
  premium_expires_at?: string | null;
  washed_out_at?: string | null;
  recovered_at?: string | null;
};
type Activity = { user_username: string };
type Page<T> = { data: T[] | null; error: unknown };
type LoadPage<T> = (from: number, to: number) => PromiseLike<Page<T>>;

async function readAll<T>(load: LoadPage<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await load(rows.length, rows.length + PAGE_SIZE - 1);
    // Never treat a failed or missing page as evidence of inactivity.
    if (error || !data) throw new Error("Washout activity check could not complete");
    if (data.length === 0) return rows;
    rows.push(...data);
  }
}

export async function getWashoutCandidates(
  loadUsers: LoadPage<Earner>,
  loadRecentActivity: (cutoff: string, from: number, to: number) => PromiseLike<Page<Activity>>,
  now = Date.now(),
): Promise<string[]> {
  const cutoff = now - INACTIVITY_MS;
  const [users, activity] = await Promise.all([
    readAll(loadUsers),
    readAll((from, to) => loadRecentActivity(new Date(cutoff).toISOString(), from, to)),
  ]);
  const activeUsers = new Set(activity.map((row) => row.user_username));
  return users
    .filter((user) => {
      if (user.washed_out_at) return false; // already in Backup
      if (isPremiumActive(user, now) || activeUsers.has(user.username)) return false;
      const registeredAt = user.created_at ? Date.parse(user.created_at) : NaN;
      // A recovered account gets a fresh five-day grace period from recovery.
      const recoveredAt = user.recovered_at ? Date.parse(user.recovered_at) : NaN;
      const startedAt = Number.isFinite(recoveredAt) ? Math.max(registeredAt, recoveredAt) : registeredAt;
      return Number.isFinite(startedAt) && startedAt < cutoff;
    })
    .map((user) => user.username);
}

export const BACKUP_HOLD_MS = 48 * 60 * 60 * 1000;

