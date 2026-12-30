// Reads only the columns a screen shows, to keep downloads small.
// Each list of columns is tried in order; if the database rejects one (for example a column
// from an update that has not been run yet) the next is tried, ending with the original full read,
// so a page can never load less than it did before.
type Result<T> = { data: T[] | null; error: { code?: string; message?: string } | null };

const working = new Map<string, number>();

export async function leanSelect<T = any>(
  key: string,
  columnSets: string[],
  fullColumns: string,
  run: (columns: string, lean: boolean) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>,
): Promise<Result<T>> {
  const sets = [...columnSets, fullColumns];
  const last = sets.length - 1;
  let remember = true;
  let result: Result<T> = { data: null, error: null };
  for (let i = Math.min(working.get(key) ?? 0, last); i <= last; i++) {
    const response = await run(sets[i] ?? fullColumns, i < last);
    result = { data: (response.data as T[] | null) ?? null, error: response.error };
    if (!response.error) {
      if (remember) working.set(key, i);
      return result;
    }
    // A failure without a database error code is a connection problem, not a missing column:
    // still fall back for this load, but try the small read again next time.
    if (!response.error.code) remember = false;
  }
  return result;
}
