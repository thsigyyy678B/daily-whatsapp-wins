import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { staffCreds } from "@/lib/secure";
import { isSponsoredActive, sponsoredDateValue, sponsoredExpiryFromDate } from "@/lib/sponsored-access";

export function SponsoredControls({ user, allowExpiry = false, onDone }: { user: any; allowExpiry?: boolean; onDone: () => void }) {
  const [date, setDate] = useState(sponsoredDateValue(user.sponsored_expires_at));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDate(sponsoredDateValue(user.sponsored_expires_at)); }, [user.sponsored_expires_at]);
  async function save(action: "toggle" | "expiry") {
    if (busy) return;
    const expiry = sponsoredExpiryFromDate(date);
    if (action === "expiry" && date && (!expiry || Date.parse(expiry) <= Date.now())) { toast.error("Choose today or a future expiry date"); return; }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("dwc_set_sponsored_access", {
        ...staffCreds(), p_target: user.username, p_action: action,
        p_enabled: user.can_sponsored === false, p_expires_at: expiry,
      });
      if (error) { toast.error(error.message); return; }
      toast.success("Sponsored access updated");
      onDone();
    } finally { setBusy(false); }
  }
  const expired = user.sponsored_expires_at && Date.parse(user.sponsored_expires_at) <= Date.now();
  return <div className="flex flex-col items-start gap-2">
    <button disabled={busy} onClick={() => save("toggle")} className={`rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-60 ${isSponsoredActive(user) ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>
      Sponsored: {isSponsoredActive(user) ? "ON" : expired ? "EXPIRED" : "OFF"}
    </button>
    {user.sponsored_expires_at && <div className="text-xs text-muted-foreground">Expires: {new Date(user.sponsored_expires_at).toLocaleString()}</div>}
    {allowExpiry && <div className="flex flex-col gap-2">
      <label className="text-xs">Sponsored expiry date<input aria-label={`Sponsored expiry date for ${user.username}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 block rounded-lg border border-border bg-secondary px-2 py-1 text-xs" /></label>
      <button disabled={busy} onClick={() => save("expiry")} className="rounded-full border border-primary/40 px-3 py-1 text-xs text-primary disabled:opacity-60">Save expiry</button>
      <span className="text-[11px] text-muted-foreground">Future date enables access. Leave blank to remove expiry.</span>
    </div>}
  </div>;
}

export function SponsoredTab() {
  const [rows, setRows] = useState<any[] | null>(null);
  const load = useCallback(async () => {
    const all: any[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await supabase.rpc("dwc_list_sponsored_access", { ...staffCreds(), p_offset: from });
      if (error || !data) { toast.error(error?.message ?? "Could not load sponsored access"); return; }
      all.push(...data);
      if (data.length < 500) break;
    }
    setRows(all);
  }, []);
  useEffect(() => { load(); }, [load]);
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">Switch sponsored access on or off for an individual earner. Expiry changes are reserved for the super admin.</p>
    {rows === null ? <p>Loading sponsored access…</p> : rows.length === 0 ? <p>No earners found.</p> : <div className="grid gap-3 md:grid-cols-2">{rows.map((u) => <div key={u.username} className="glass rounded-2xl p-4">
      <div className="mb-3 font-semibold">{u.name} <span className="font-mono text-primary">@{u.username}</span></div>
      <div className="mb-3 text-xs text-muted-foreground">{u.phone || "Not added"}</div>
      <SponsoredControls user={u} onDone={load} />
    </div>)}</div>}
  </div>;
}
