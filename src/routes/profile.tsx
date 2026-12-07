import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { isPremiumActive } from "@/lib/limits";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Daily WhatsApp Challenge" },
      { name: "description", content: "Your name, DWC ID and district." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const nav = useNavigate();
  const [me, setMe] = useState<{ username: string; name: string; district: string | null; is_premium?: boolean; premium_expires_at?: string | null } | null>(null);
  const [district, setDistrict] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const s = getSession();
    if (!s || s.role !== "user") { nav({ to: "/login" }); return; }
    const { data, error } = await supabase.from("app_users").select("*").eq("username", s.username).maybeSingle();
    if (error) { toast.error("Could not load profile. Please try again."); return; }
    if (!data) { nav({ to: "/login" }); return; }
    setMe(data as any);
    setDistrict(String((data as any).district ?? ""));
  }, [nav]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!me || saving) return;
    const d = district.trim();
    if (!d) { toast.error("Enter your district"); return; }
    setSaving(true);
    const { error } = await supabase.from("app_users").update({ district: d }).eq("username", me.username);
    setSaving(false);
    if (error) { toast.error("Could not save district. Please try again."); return; }
    toast.success("District saved");
    load();
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-md px-6 py-10">
        {!me ? (
          <div className="p-10 text-center text-muted-foreground">Loading…</div>
        ) : (
          <div className="glass rounded-3xl p-7">
            <h1 className="font-display text-2xl font-bold">Profile</h1>
            {!String(me.district ?? "").trim() && (
              <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs">
                Add your district. You need to add your district to take tasks.
              </div>
            )}
            <div className="mt-6 space-y-4 text-sm">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">Name</div>
                <div className="mt-1 font-semibold">{me.name}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">DWC ID</div>
                <div className="mt-1 font-mono font-bold tracking-widest text-primary">{me.username}</div>
              </div>
              {isPremiumActive(me) && (
                <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs text-primary">
                  <div className="font-bold">★ Premium Member</div>
                  <div className="mt-1">{me.premium_expires_at ? `Valid until ${new Date(me.premium_expires_at).toLocaleDateString()}` : "Lifetime validity"}</div>
                </div>
              )}
              <Field label="District">
                <input className={inputCls} maxLength={60} placeholder="e.g. Malappuram" value={district} onChange={(e) => setDistrict(e.target.value)} />
              </Field>
              <button className="btn-premium w-full" disabled={saving || !district.trim()} onClick={save}>
                {saving ? "Saving…" : "Save district"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
