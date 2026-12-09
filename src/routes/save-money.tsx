import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Check, Gift, KeyRound, Lock, MapPin, PiggyBank, ShieldCheck, Sparkles, Trophy, UserPlus, Users, Wallet } from "lucide-react";
import { SaveMoneyHeader } from "@/components/save-money-header";
import { supabase } from "@/lib/supabase";
import { criterionGoal, rewardText, type SmcCriterion } from "@/lib/save-money";

export const Route = createFileRoute("/save-money")({
  head: () => ({
    meta: [
      { title: "Save Money Club — Daily WhatsApp Challenge" },
      { name: "description", content: "Refer friends, complete levels and unlock tasks, wallet bonuses and rewards in Save Money Club." },
      { property: "og:title", content: "Save Money Club" },
      { property: "og:description", content: "A level-based referral club for WhatsApp status earners." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SaveMoney,
});

const perks = [
  { icon: Users, title: "Refer & grow", text: "Share your one personal code. Every friend who joins Save Money Club with it counts toward your next level." },
  { icon: Trophy, title: "Level by level", text: "Finish each step in your checklist to open the next one — task access, bonuses and rewards." },
  { icon: Wallet, title: "Wallet bonuses", text: "Some levels add money straight to your wallet the moment you reach them." },
  { icon: MapPin, title: "District tasks", text: "Unlock special tasks reserved for Save Money members in your own district." },
  { icon: Gift, title: "Special rewards", text: "Levels can also give products, gifts or bonus income to your 2nd UPI ID." },
  { icon: ShieldCheck, title: "Fair & tracked", text: "Your progress is counted automatically from real referrals, top-ups and approved tasks." },
];

const steps = [
  { icon: UserPlus, title: "Register", text: "Create your profile with name, mobile, district and UPI ID. Use a friend's code if you have one." },
  { icon: KeyRound, title: "Save your login", text: "You get a 4-digit username and password once. Take a screenshot — it can't be recovered." },
  { icon: Sparkles, title: "Share your code", text: "Open your dashboard to see your personal referral code and copy your invite link." },
  { icon: BadgeCheck, title: "Unlock levels", text: "Reach each target to open the next level and collect its reward." },
];

const faqs = [
  { q: "Is it free to join?", a: "Yes. Registration is free. Some levels may ask for a wallet top-up as their target." },
  { q: "Who counts as my referral?", a: "Only people who register on the Save Money Club page using your code or link." },
  { q: "Can I skip a level?", a: "No. Levels open one after another, so each reward comes in order." },
  { q: "How do I log in later?", a: "Use the same login page with the username and password you saved at signup." },
];

function SaveMoney() {
  const [levels, setLevels] = useState<SmcCriterion[]>([]);
  useEffect(() => {
    supabase.from("smc_criteria").select("*").order("position").order("created_at").then(({ data }) => setLevels((data ?? []) as SmcCriterion[]));
  }, []);

  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      <SaveMoneyHeader />
      <main>
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute -top-40 left-1/2 h-[640px] w-[980px] -translate-x-1/2 rounded-full bg-primary/15 blur-[160px]" />
            <div className="absolute bottom-0 right-0 h-[320px] w-[420px] rounded-full bg-emerald-glow/10 blur-[140px]" />
          </div>
          <div className="mx-auto max-w-6xl px-5 pb-20 pt-20 text-center sm:px-8 md:pb-28 md:pt-32">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary">
              <PiggyBank className="h-4 w-4" /> Save Money Club · Members only
            </div>
            <h1 className="mx-auto mt-8 max-w-4xl font-display text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              Hit your targets.
              <span className="block text-gradient-emerald">Unlock every level.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-2xl text-lg leading-8 text-muted-foreground sm:text-xl sm:leading-9">
              A referral-powered club for WhatsApp status earners. Invite friends, complete your checklist and unlock tasks, wallet bonuses and rewards — one level at a time.
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/signup-save-money" search={{}} className="btn-premium px-9 py-4 text-base">Register here <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/login" className="btn-soft px-9 py-4 text-base">Login</Link>
            </div>
            <div className="mx-auto mt-14 grid max-w-3xl grid-cols-3 gap-3 sm:gap-5">
              {[
                { v: levels.length > 0 ? String(levels.length) : "25", l: levels.length > 0 ? "Levels live" : "Max levels" },
                { v: "1", l: "Personal code" },
                { v: "₹0", l: "To register" },
              ].map((s) => (
                <div key={s.l} className="glass rounded-3xl px-3 py-6 sm:px-6">
                  <div className="font-display text-3xl font-extrabold text-primary sm:text-5xl">{s.v}</div>
                  <div className="mt-2 text-xs uppercase tracking-[0.18em] text-muted-foreground sm:text-sm">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
          <div className="text-center">
            <div className="eyebrow">Why join</div>
            <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Everything you can unlock</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {perks.map((p) => (
              <div key={p.title} className="glass rounded-3xl p-8 transition-transform duration-300 hover:-translate-y-1">
                <div className="icon-tile h-14 w-14"><p.icon className="h-6 w-6" /></div>
                <h3 className="mt-6 font-display text-2xl font-bold">{p.title}</h3>
                <p className="mt-3 text-base leading-7 text-muted-foreground">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-border/60 bg-primary/[0.04] py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="text-center">
              <div className="eyebrow">How it works</div>
              <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Start in 4 simple steps</h2>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <div key={s.title} className="relative rounded-3xl border border-border bg-background/60 p-7">
                  <div className="font-display text-6xl font-extrabold text-primary/20">0{i + 1}</div>
                  <div className="icon-tile mt-2"><s.icon className="h-5 w-5" /></div>
                  <h3 className="mt-5 font-display text-xl font-bold">{s.title}</h3>
                  <p className="mt-2 text-base leading-7 text-muted-foreground">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-5 py-24 sm:px-8">
          <div className="text-center">
            <div className="eyebrow">Your path</div>
            <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">The levels</h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">Each level opens only after the one before it is complete.</p>
          </div>
          <ol className="mt-12 space-y-4">
            {levels.length === 0 && <li className="glass rounded-3xl p-8 text-center text-base text-muted-foreground">Levels are being prepared. Register now and they'll appear on your dashboard.</li>}
            {levels.map((c, i) => (
              <li key={c.id} className="glass grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5 rounded-3xl p-6 sm:p-7">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-glow to-primary font-display text-xl font-black text-primary-foreground">{i + 1}</span>
                <div className="min-w-0">
                  <div className="font-display text-xl font-bold">{c.name}</div>
                  <div className="mt-2 flex items-center gap-2 text-base text-muted-foreground"><Check className="h-4 w-4 shrink-0" /> {criterionGoal(c)}</div>
                  <div className="mt-1 flex items-center gap-2 text-base font-medium text-primary"><Gift className="h-4 w-4 shrink-0" /> {rewardText(c)}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-4xl px-5 pb-24 sm:px-8">
          <div className="text-center">
            <div className="eyebrow">Questions</div>
            <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Good to know</h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {faqs.map((f) => (
              <div key={f.q} className="glass rounded-3xl p-7">
                <div className="flex items-center gap-2 font-display text-lg font-bold"><Lock className="h-4 w-4 shrink-0 text-primary" /> {f.q}</div>
                <p className="mt-3 text-base leading-7 text-muted-foreground">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 pb-28 sm:px-8">
          <div className="relative overflow-hidden rounded-[2rem] border border-primary/30 bg-primary/10 px-6 py-16 text-center sm:px-12">
            <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[600px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]" />
            <h2 className="relative font-display text-4xl font-extrabold sm:text-5xl">Ready to level up?</h2>
            <p className="relative mx-auto mt-4 max-w-lg text-lg text-muted-foreground">Join Save Money Club today and start your first level.</p>
            <div className="relative mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/signup-save-money" search={{}} className="btn-premium px-9 py-4 text-base">Register here <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/login" className="btn-soft px-9 py-4 text-base">Login</Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
