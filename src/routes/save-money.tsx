import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Gift, MapPin, PiggyBank, Trophy, Users, Wallet } from "lucide-react";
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
  { icon: Users, title: "Refer & grow", text: "Share your one personal code. Every friend who joins Save Money Club counts toward your next level." },
  { icon: Trophy, title: "Level by level", text: "Finish each step in your checklist to open the next one — task access, bonuses and rewards." },
  { icon: Wallet, title: "Wallet bonuses", text: "Some levels add money straight to your wallet the moment you reach them." },
  { icon: MapPin, title: "District tasks", text: "Unlock special tasks reserved for Save Money members in your own district." },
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
            <div className="absolute -top-32 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-primary/10 blur-[140px]" />
          </div>
          <div className="mx-auto max-w-5xl px-5 py-20 text-center sm:px-8 md:py-28">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary">
              <PiggyBank className="h-3.5 w-3.5" /> Save Money Club
            </div>
            <h1 className="mx-auto mt-7 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Hit your targets.
              <span className="text-gradient-emerald"> Unlock every level.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              A referral-powered club for WhatsApp status earners. Invite friends, complete your checklist and unlock tasks, bonuses and rewards — one level at a time.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link to="/signup-save-money" search={{}} className="btn-premium px-7 py-3">Register here <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/login" className="btn-soft px-7 py-3">Login</Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {perks.map((p) => (
              <div key={p.title} className="glass rounded-3xl p-6">
                <div className="icon-tile"><p.icon className="h-5 w-5" /></div>
                <h3 className="mt-5 font-display text-lg font-bold">{p.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        {levels.length > 0 && (
          <section className="mx-auto max-w-3xl px-5 pb-24 sm:px-8">
            <div className="eyebrow text-center">Your path</div>
            <h2 className="mt-3 text-center font-display text-3xl font-bold">The levels</h2>
            <ol className="mt-8 space-y-3">
              {levels.map((c, i) => (
                <li key={c.id} className="glass grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 rounded-2xl p-5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-primary/40 font-bold text-primary">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="font-semibold">{c.name}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" /> {criterionGoal(c)}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-primary"><Gift className="h-3.5 w-3.5" /> {rewardText(c)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </main>
    </div>
  );
}
