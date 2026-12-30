
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SaveMoneyHeader } from "@/components/save-money-header";
import { supabase } from "@/lib/supabase";
import { randomCode, setSession } from "@/lib/session";
import { toast } from "sonner";
import { Check, Copy, FileText, KeyRound, PartyPopper, PlayCircle, ShieldCheck, UserRound, Wrench } from "lucide-react";
import { PageShell, Field, inputCls, Spinner } from "@/components/ui-kit";
import { CLOSED_MESSAGE, MAX_USERS, countRows } from "@/lib/limits";
import { VideoGate } from "@/components/onboarding-video";
import { VIDEO_SECONDS_SETTING, VIDEO_URL_SETTING, youtubeId } from "@/lib/onboarding-video";
import { referralInsertFields, resolveReferral } from "@/lib/referral";

export const Route = createFileRoute("/signup-save-money")({
  validateSearch: (search: Record<string, unknown>): { ref?: string } =>
    typeof search["ref"] === "string" && search["ref"] ? { ref: String(search["ref"]) } : {},
  head: () => ({
    meta: [
      { title: "Join Save Money Club — Daily WhatsApp Challenge" },
      { name: "description", content: "Register for Save Money Club: refer friends, complete levels and unlock tasks and rewards." },
      { property: "og:title", content: "Join Save Money Club" },
      { property: "og:description", content: "Level-based referral rewards for WhatsApp status earners." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignupSaveMoney,
});

function embed(url: string) {
  if (!url) return "";
  if (url.includes("/edit")) return url.replace("/edit", "/preview");
  if (url.includes("docs.google.com/document")) return url + (url.includes("?") ? "&" : "?") + "embedded=true";
  return url;
}

const STEPS = [
  { n: 1, label: "Your details", icon: UserRound },
  { n: 2, label: "Terms", icon: FileText },
  { n: 3, label: "How it works", icon: ShieldCheck },
  { n: 4, label: "Video", icon: PlayCircle },
  { n: 5, label: "Credentials", icon: KeyRound },
];

function SignupSaveMoney() {
  const nav = useNavigate();
  const search = Route.useSearch();
  const [upi, setUpi] = useState("");
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState("");
  const [ref, setRef] = useState(String(search.ref ?? "").toUpperCase());
  const [termsUrl, setTermsUrl] = useState("");
  const [aboutUrl, setAboutUrl] = useState("");
  const [agree1, setAgree1] = useState(false);
  const [agree2, setAgree2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<{ u: string; p: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [full, setFull] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [checkingRef, setCheckingRef] = useState(false);
  const hasVideo = youtubeId(videoUrl) !== null;

  // Signup is referral-only: the code must belong to an active earner or be the current admin code.
  async function continueFromDetails() {
    if (checkingRef) return;
    setCheckingRef(true);
    try {
      if (!(await resolveReferral(ref))) { toast.error("Enter a valid referral code. Signup is by referral only."); return; }
      setStep(2);
    } finally {
      setCheckingRef(false);
    }
  }

  useEffect(() => {
    async function loadSettings() {
      try {
        const { data, error } = await supabase
          .from("settings")
          .select("key,value")
          .in("key", ["terms_url", "about_url", "maintenance_mode", VIDEO_URL_SETTING, VIDEO_SECONDS_SETTING]);

        if (error) {
          toast.error("Could not check registration availability. Please try again.");
          return;
        }

        data?.forEach((r) => {
          if (r.key === "terms_url") setTermsUrl(String(r.value ?? ""));
          if (r.key === "about_url") setAboutUrl(String(r.value ?? ""));
          if (r.key === VIDEO_URL_SETTING) setVideoUrl(String(r.value ?? ""));
          if (r.key === VIDEO_SECONDS_SETTING) setVideoSeconds(Number(r.value) || 0);
          if (r.key === "maintenance_mode") {
            setMaintenanceMode(r.value === true || r.value === "true");
          }
        });

        const c = await countRows("app_users");
        setFull(c >= MAX_USERS);
      } finally {
        setSettingsLoading(false);
      }
    }

    loadSettings();
  }, []);

  async function createAccount() {
    setBusy(true);
    try {
      // Recheck registration and new-earner task access immediately before creation.
      const { data: registrationSettings, error: maintenanceError } = await supabase
        .from("settings")
        .select("key,value")
        .in("key", ["maintenance_mode", "new_users_free_only"]);

      if (maintenanceError) {
        toast.error("Could not verify registration availability. Please try again.");
        return;
      }

      const settingValue = (key: string) => registrationSettings?.find((r) => r.key === key)?.value;
      const isMaintenance = settingValue("maintenance_mode") === true || settingValue("maintenance_mode") === "true";
      const freeOnly = settingValue("new_users_free_only") === true || settingValue("new_users_free_only") === "true";

      if (isMaintenance) {
        setMaintenanceMode(true);
        toast.error("Registration is temporarily unavailable.");
        return;
      }

      if ((await countRows("app_users")) >= MAX_USERS) {
        setFull(true);
        toast.error(CLOSED_MESSAGE);
        return;
      }

      const { data: samePhone, error: phoneError } = await supabase
        .from("app_users")
        .select("username")
        .eq("phone", phone.trim())
        .limit(1);

      if (phoneError) {
        toast.error("Could not verify WhatsApp number. Please try again.");
        return;
      }

      if (samePhone && samePhone.length > 0) {
        toast.error("An account already exists with this WhatsApp number. A 2nd account is not allowed.");
        return;
      }

      if (!upi.trim().includes("@")) {
        toast.error("Enter a valid UPI ID (example: name@bank).");
        return;
      }

      const u = randomCode(4, true);
      const p = randomCode(4, true);

      const referral = await resolveReferral(ref);
      if (!referral) {
        toast.error("Enter a valid referral code. Signup is by referral only.");
        setStep(1);
        return;
      }

      const referral_code = randomCode(5);
      const { error } = await supabase.from("app_users").insert({
        username: u, password: p, name, phone: phone.trim(), district: district.trim(), referral_code, ...referralInsertFields(referral),
        can_sponsored: !freeOnly, save_money: true, upi_id: upi.trim(),
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setCreds({ u, p });
      setStep(5);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <SaveMoneyHeader />

      {settingsLoading ? (
        <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center px-5">
          <Spinner />
        </div>
      ) : maintenanceMode ? (
        <div className="mx-auto flex min-h-[65vh] w-full max-w-2xl items-center justify-center px-5 py-12">
          <div className="glass w-full rounded-[1.75rem] p-8 text-center sm:p-12">
            <div className="icon-tile mx-auto">
              <Wrench className="h-6 w-6" />
            </div>
            <div className="eyebrow mt-6">Temporary maintenance</div>
            <h1 className="mt-3 font-display text-3xl font-bold">
              Website Under Maintenance
            </h1>
            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted-foreground">
              We are currently updating our platform to improve your experience.
              New account registrations are temporarily unavailable.
              Please check back later.
            </p>
            <p className="mt-6 text-xs text-muted-foreground">
              Existing users can continue to log in.
            </p>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
          <Stepper step={step} hasVideo={hasVideo} />

          <div key={step} className="glass mt-8 animate-fade-up rounded-[1.75rem] p-7 sm:p-9">
            {step === 1 && (
              <>
                <div className="eyebrow">Step 01</div>
                <h1 className="mt-3 font-display text-3xl font-bold">Create your Save Money profile</h1>
                <p className="mt-2 text-sm text-muted-foreground">Your details and the UPI ID where your money will be paid.</p>

                {full && (
                  <div className="mt-6 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive-foreground">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{CLOSED_MESSAGE}</span>
                  </div>
                )}

                <div className="mt-8 grid gap-5 sm:grid-cols-2">
                  <Field label="Full name" className="sm:col-span-2">
                    <input className={inputCls} placeholder="Your legal name" value={name} onChange={(e) => setName(e.target.value)} />
                  </Field>
                  <Field label="WhatsApp number" hint="Statuses will be posted from this number.">
                    <input className={inputCls} inputMode="tel" placeholder="10-digit number" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </Field>
                  <Field label="District" hint="Your home district.">
                    <input className={inputCls} placeholder="e.g. Malappuram" maxLength={60} value={district} onChange={(e) => setDistrict(e.target.value)} />
                  </Field>
                  <Field label="UPI ID" hint="Your payouts are sent to this UPI ID." className="sm:col-span-2">
                    <input className={inputCls} placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value.trim())} />
                  </Field>
                  <Field label="Referral code" hint="Required — signup is by referral only. Ask the person who invited you.">
                    <input className={`${inputCls} font-mono tracking-[0.25em] uppercase`} placeholder="ABCDE" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} />
                  </Field>
                </div>

                <div className="mt-9 flex justify-end">
                  <button className="btn-premium px-7 py-3" disabled={!name || !phone || !district.trim() || !upi.includes("@") || !ref.trim() || full || checkingRef} onClick={continueFromDetails}>
                    {checkingRef ? "Checking code…" : "Continue"}
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <DocStep
                eyebrow="Step 02"
                title="Terms & Conditions"
                subtitle="Please review the full agreement before continuing."
                url={termsUrl}
                fallback="Terms document has not been published by the administrator yet."
                checked={agree1}
                onCheck={setAgree1}
                checkLabel="I have read the agreement in full and accept all terms and conditions listed above."
                onBack={() => setStep(1)}
                onNext={() => setStep(3)}
                nextLabel="Continue"
              />
            )}

            {step === 3 && (
              <DocStep
                eyebrow="Step 03"
                title="How the platform works"
                subtitle="Payouts, verification rules and approval timelines."
                url={aboutUrl}
                fallback="Information document has not been published by the administrator yet."
                checked={agree2}
                onCheck={setAgree2}
                checkLabel="I understand how tasks, approvals and payouts operate on this platform."
                onBack={() => setStep(2)}
                onNext={hasVideo ? () => setStep(4) : createAccount}
                nextLabel={hasVideo ? "Continue" : busy ? "Creating account…" : "Create my account"}
                busy={busy}
              />
            )}

            {step === 4 && hasVideo && (
              <VideoGate
                eyebrow="Step 04"
                url={videoUrl}
                adminSeconds={videoSeconds}
                onBack={() => setStep(3)}
                onNext={createAccount}
                nextLabel={busy ? "Creating account…" : "Create my account"}
                busy={busy}
              />
            )}

            {step === 5 && creds && (
              <>
                <div className="icon-tile"><PartyPopper className="h-5 w-5" /></div>
                <h1 className="mt-5 font-display text-3xl font-bold">Welcome to Save Money Club</h1>
                <p className="mt-2 flex items-start gap-2 text-sm text-destructive-foreground/90">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  Screenshot these credentials now — they cannot be recovered once lost.
                </p>

                <div className="glow-emerald mt-7 grid gap-5 rounded-[1.5rem] bg-black/40 p-7 text-center sm:grid-cols-2">
                  {[["Username", creds.u], ["Password", creds.p]].map(([k, v]) => (
                    <div key={k}>
                      <div className="text-[0.65rem] uppercase tracking-[0.22em] text-muted-foreground">{k}</div>
                      <div className="mt-2 font-display text-4xl font-bold tracking-[0.18em] text-gradient-emerald">{v}</div>
                    </div>
                  ))}
                  <div className="sm:col-span-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`Username: ${creds.u}\nPassword: ${creds.p}`);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="btn-soft mx-auto"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copied ? "Copied to clipboard" : "Copy credentials"}
                    </button>
                  </div>
                </div>

                <button
                  className="btn-premium mt-7 w-full py-3.5"
                  onClick={() => { setSession({ role: "user", username: creds.u }); nav({ to: "/dashboard" }); }}
                >
                  Enter my dashboard
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </PageShell>
  );
}

function DocStep({
  eyebrow, title, subtitle, url, fallback, checked, onCheck, checkLabel, onBack, onNext, nextLabel, busy,
}: {
  eyebrow: string; title: string; subtitle: string; url: string; fallback: string;
  checked: boolean; onCheck: (v: boolean) => void; checkLabel: string;
  onBack: () => void; onNext: () => void; nextLabel: string; busy?: boolean;
}) {
  return (
    <>
      <div className="eyebrow">{eyebrow}</div>
      <h1 className="mt-3 font-display text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      <div className="mt-6 aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-black/40">
        {url ? (
          <iframe src={embed(url)} className="h-full w-full" title={title} />
        ) : (
          <div className="grid h-full place-items-center px-6 text-center text-sm text-muted-foreground">{fallback}</div>
        )}
      </div>
      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-white/[0.02] p-4 text-sm transition hover:border-primary/30">
        <input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} className="check-premium mt-0.5" />
        <span className="text-muted-foreground">{checkLabel}</span>
      </label>
      <div className="mt-8 flex flex-wrap justify-between gap-3">
        <button className="btn-soft" onClick={onBack}>Back</button>
        <button className="btn-premium px-7 py-3" disabled={!checked || busy} onClick={onNext}>
          {busy && <Spinner />} {nextLabel}
        </button>
      </div>
    </>
  );
}

function Stepper({ step, hasVideo }: { step: number; hasVideo: boolean }) {
  const steps = STEPS.filter((s) => hasVideo || s.n !== 4);
  return (
    <ol className="glass grid gap-1 rounded-2xl p-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((s, index) => {
        const active = s.n === step;
        const done = s.n < step;
        return (
          <li
            key={s.n}
            className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center transition ${
              active ? "bg-primary/12 text-primary" : done ? "text-primary/70" : "text-muted-foreground"
            }`}
          >
            <s.icon className="h-4 w-4" />
            <span className="hidden text-[0.68rem] font-semibold uppercase tracking-[0.12em] sm:block">{s.label}</span>
            <span className="text-[0.68rem] font-semibold sm:hidden">{index + 1}</span>
          </li>
        );
      })}
    </ol>
  );
}
