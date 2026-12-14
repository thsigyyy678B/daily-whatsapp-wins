export const TASK_HISTORY_DAYS = 15;
export const TASK_HISTORY_MS = TASK_HISTORY_DAYS * 24 * 60 * 60 * 1000;

export function taskHistoryCutoff(now = Date.now()): string {
  return new Date(now - TASK_HISTORY_MS).toISOString();
}
