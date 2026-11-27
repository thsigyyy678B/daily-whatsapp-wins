
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { randomCode, setSession } from "@/lib/session";
import { CLOSED_MESSAGE, MAX_BUSINESSES, countRows } from "@/lib/limits";
import { toast } from "sonner";
import { inputCls, Field } from "./login";
import { Check, Copy, ShieldAlert, Wrench } from "lucide-react";

export const Route = createFileRoute("/signup-business")({
  head: () => ({ meta: [{ title: "Business Sign Up — Daily WhatsApp Challenge" }, { name: "description", content: "Run WhatsApp status ad campaigns." }] }),
  component: SignupBusiness,
});

function SignupBusiness() {
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", phone: "", category: "", employees: "", target_audience: "" });
  const [creds, setCreds] = useState<{ u: string; p: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [full, setFull] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const { data, error } = await supabase
          .from("settings")
          .select("key,value")
          .eq("key", "maintenance_mode")
          .maybeSingle();

        if (error) {
          setSettingsError(true);
          toast.error("Could not check registration availability. Please try again.");
          return;
        }

        setMaintenanceMode(
          data?.value === true || data?.value === "true"
        );

        const c = await countRows("businesses");
        setFull(c >= MAX_BUSINESSES);
      } catch {
        setSettingsError(true);
        toast.error("Could not check registration availability. Please try again.");
      } finally {
        setSettingsLoading(false);
      }
    }

    loadSettings();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    if (busy || settingsLoading || settingsError || maintenanceMode) return;

    setBusy(true);

    try {
      // Recheck maintenance mode immediately before creating the account.
      const { data: maintenanceSetting, error: maintenanceError } = await supabase
        .from("settings")
        .select("value")
        .eq("key", "maintenance_mode")
        .maybeSingle();

      if (maintenanceError) {
        toast.error("Could not verify registration availability. Please try again.");
        return;
      }

      const isMaintenance =
        maintenanceSetting?.value === true ||
        maintenanceSetting?.value === "true";

      if (isMaintenance) {
        setMaintenanceMode(true);
        toast.error("Business registration is temporarily unavailable.");
        return;
      }

      if ((await countRows("businesses")) >= MAX_BUSINESSES) {
        setFull(true);
        toast.error(CLOSED_MESSAGE);
        return;
      }

      const u = "B" + randomCode(3, true);
      const p = randomCode(4, true);

      const { error } = await supabase.from("businesses").insert({
        ...f,
        username: u,
        password: p,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setCreds({ u, p });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />

      {settingsLoading ? (
        <div className="flex min-h-[60vh] items-center justify-center px-6">
          <div className="text-sm text-muted-foreground">Checking registration availability...</div>
        </div>
      ) : maintenanceMode ? (
        <div className="mx-auto flex min-h-[65vh] max-w-2xl items-center justify-center px-6 py-12">
          <div className="glass w-full rounded-3xl p-8 text-center sm:p-12">
            <div className="icon-tile mx-auto">
              <Wrench className="h-6 w-6" />
            </div>
            <div className="mt-6 text-xs uppercase tracking-widest text-primary">
              Temporary maintenance
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold">
              Website Under Maintenance
            </h1>
            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted-foreground">
              We are currently updating our platform to improve your experience.
              New business registrations are temporarily unavailable.
              Please check back later.
            </p>
            <p className="mt-6 text-xs text-muted-foreground">
              Existing business users can continue to log in.
            </p>
          </div>
        </div>
      ) : settingsError ? (
        <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center px-6 py-12">
          <div className="glass w-full rounded-3xl p-8 text-center">
            <ShieldAlert className="mx-auto h-7 w-7 text-destructive" />
            <h1 className="mt-4 font-display text-2xl font-bold">
              Registration temporarily unavailable
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              We couldn't verify registration availability. Please refresh the page and try again later.
            </p>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl px-6 py-12">
          <div className="glass rounded-3xl p-8">
            {!creds ? (
              <>
                <div className="text-xs uppercase tracking-widest text-primary">For business</div>
                <h1 className="mt-2 font-display text-2xl font-bold">Start a campaign</h1>

                {full && (
                  <div className="mt-5 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive-foreground">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{CLOSED_MESSAGE}</span>
                  </div>
                )}

                <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
                  <Field label="Business name">
                    <input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                  </Field>
                  <Field label="Phone">
                    <input required className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                  </Field>
                  <Field label="Category">
                    <input className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
                  </Field>
                  <Field label="Employees">
                    <input className={inputCls} value={f.employees} onChange={(e) => setF({ ...f, employees: e.target.value })} />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Target audience">
                      <textarea className={inputCls} rows={3} value={f.target_audience} onChange={(e) => setF({ ...f, target_audience: e.target.value })} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <button className="btn-premium w-full" disabled={full || busy}>
                      {busy ? "Creating account..." : "Create business account"}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <h1 className="font-display text-2xl font-bold">Save these credentials</h1>
                <p className="mt-1 text-sm text-destructive-foreground/90">⚠ Screenshot now — cannot be recovered.</p>
                <div className="glow-emerald mt-6 rounded-2xl bg-background/60 p-6 text-center">
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">Username</div>
                  <div className="mt-1 font-display text-3xl font-bold tracking-widest text-gradient-emerald">{creds.u}</div>
                  <div className="mt-6 text-xs uppercase tracking-widest text-muted-foreground">Password</div>
                  <div className="mt-1 font-display text-3xl font-bold tracking-widest text-gradient-emerald">{creds.p}</div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`Username: ${creds.u}\nPassword: ${creds.p}`);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="btn-ghost-emerald mx-auto mt-6 text-sm"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <button className="btn-premium mt-6 w-full" onClick={() => { setSession({ role: "business", username: creds.u }); nav({ to: "/business" }); }}>
                  Go to dashboard
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
