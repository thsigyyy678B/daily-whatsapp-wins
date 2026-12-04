import { getSession } from "./session";

// True when the security SQL has not been run yet, so the old direct write is used instead.
export function isMissingFn(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "PGRST202" || /could not find the function/i.test(err.message ?? "");
}

export function staffCreds() {
  const s = getSession();
  return { p_admin: s?.username ?? "", p_secret: s?.secret ?? "" };
}
