
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { instantoBenefit, useInstantoDelay } from "@/lib/instanto-delay";
import { DriveMedia } from "@/components/drive-media";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Coins, Eye, Gift,
  Rocket, Sparkles, Users, Wallet,
} from "lucide-react";
import { PageShell, Container, Card } from "@/components/ui-kit";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Daily WhatsApp Challenge — Do tasks. Get paid daily." },
      {
        name: "description",
        content: "Post brand statuses on WhatsApp. Earn cash for every verified view.",
      },
      { property: "og:title", content: "Daily WhatsApp Challenge" },
      { property: "og:description", content: "Do tasks. Post to WhatsApp status. Get paid." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function useCarousel() {
  const [images, setImages] = useState<string[]>([]);
  const [i, setI] = useState(0);

  useEffect(() => {
    supabase
      .from("settings")
      .select("value")
      .eq("key", "carousel_images")
      .maybeSingle()
      .then(({ data }) => {
        const arr = (data?.value as string[] | null) ?? [];
        setImages(arr.filter(Boolean));
      });
  }, []);

  useEffect(() => {
    if (images.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % images.length), 6000);
    return () => clearInterval(t);
  }, [images.length]);

  return { images, index: i, setIndex: setI };
}

function Home() {
  const { images, index, setIndex } = useCarousel();
  const instantoHours = useInstantoDelay();

  return (
    <PageShell>
      <SiteHeader />

      {/* HERO */}
      <section className="relative">
        <Container className="pb-16 pt-12 sm:pb-24 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-4 py-1.5 text-xs font-medium text-primary backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Live network · Fresh tasks every day
            </div>

            <h1 className="mt-7 animate-fade-up display-xl" style={{ animationDelay: "60ms" }}>
              Do a task.<br />
              <span className="text-gradient-emerald">Post it. Get paid.</span>
            </h1>

            <p
              className="mx-auto mt-6 max-w-xl animate-fade-up text-base leading-relaxed text-muted-foreground sm:text-lg"
              style={{ animationDelay: "120ms" }}
            >
              India's premium WhatsApp status earning network. Real brands,
              verified views and instant cash rewards straight to your wallet.
            </p>

            <div
              className="mt-9 flex animate-fade-up flex-wrap justify-center gap-3"
              style={{ animationDelay: "180ms" }}
            >
              <Link to="/signup-user" className="btn-premium px-7 py-3.5">
                Start earning <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="btn-soft px-6 py-3.5">
                Sign in
              </Link>
            </div>

            <div
              className="mt-8 flex animate-fade-up flex-wrap justify-center gap-2"
              style={{ animationDelay: "240ms" }}
            >
              {["₹0 registration", "Daily task drops", "Wallet · UPI · 2× coupons"].map((t) => (
                <span key={t} className="badge badge-success normal-case tracking-normal">
                  <BadgeCheck className="h-3.5 w-3.5" /> {t}
                </span>
              ))}
            </div>
          </div>

          {/* Floating showcase */}
          <div className="relative mx-auto mt-20 hidden max-w-5xl md:block">
            <div
              className="absolute inset-x-10 -top-6 h-64 rounded-full bg-primary/10 blur-3xl"
              aria-hidden
            />
            <div className="relative grid grid-cols-3 gap-5">
              {[
                {
                  icon: Wallet,
                  k: "Wallet",
                  t: "Instant credit",
                  d: "Approved tasks hit your balance immediately.",
                  delay: "-1s",
                },
                {
                  icon: BadgeCheck,
                  k: "Verification",
                  t: "Automated system verification",
                  d: "Every proof screenshot checked automatically for accurate views and timing.",
                  delay: "-5s",
                },
                {
                  icon: Gift,
                  k: "Rewards",
                  t: "2× coupon mode",
                  d: "Convert balance into double-value coupons.",
                  delay: "-3s",
                },
              ].map((c) => (
                <div
                  key={c.k}
                  className="glass card-lift animate-float rounded-3xl p-6"
                  style={{ animationDelay: c.delay }}
                >
                  <div className="icon-tile">
                    <c.icon className="h-5 w-5" />
                  </div>
                  <div className="mt-5 text-[0.65rem] uppercase tracking-[0.2em] text-muted-foreground">
                    {c.k}
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold">
                    {c.t}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {c.d}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* HOW IT WORKS */}
      <section className="relative">
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">The loop</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
              Three steps. No friction.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground sm:text-base">
              A simple daily routine built around your WhatsApp status.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Rocket,
                t: "Pick a task",
                d: "Choose a free or sponsored brand task from your dashboard.",
              },
              {
                icon: Eye,
                t: "Post to status",
                d: "Upload the supplied creative to your WhatsApp status for 24 hours.",
              },
              {
                icon: Coins,
                t: "Get paid",
                d: "Submit proof, our automated system verifies it and cash lands in your wallet.",
              },
            ].map((f, i) => (
              <Card key={f.t} className="card-lift group relative overflow-hidden p-7">
                <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-primary/10 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" aria-hidden />
                <span className="absolute right-5 top-4 font-display text-6xl font-bold text-white/[0.04]">
                  0{i + 1}
                </span>
                <div className="icon-tile">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-6 font-display text-xl font-semibold">
                  {f.t}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {f.d}
                </p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* EARNER FEATURES */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <Card className="relative mx-auto max-w-3xl overflow-hidden p-8 sm:p-10">
            <div
              className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/15 blur-3xl"
              aria-hidden
            />
            <div className="relative">
              <div className="eyebrow">
                <Users className="h-3.5 w-3.5" /> For earners
              </div>
              <h3 className="mt-4 font-display text-3xl font-bold sm:text-4xl">
                Status Hustlers
              </h3>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
                Turn your WhatsApp status into a payday. Free tasks every day,
                sponsored tasks for serious payouts.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "Free & sponsored task tiers",
                  "Referral bonus on a friend's first task",
                  "Wallet · UPI · 2× coupons",
                ].map((li) => (
                  <li
                    key={li}
                    className="flex items-start gap-2.5 text-muted-foreground"
                  >
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {li}
                  </li>
                ))}
              </ul>
              <Link to="/signup-user" className="btn-premium mt-8">
                Join as earner <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </Card>
        </Container>
      </section>

      {/* TASK TIERS */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">Task tiers</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
              Free tasks and sponsored tasks
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground sm:text-base">
              Two ways to earn from the same WhatsApp status.
            </p>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <Card className="card-lift p-8">
              <div className="icon-tile">
                <Coins className="h-5 w-5" />
              </div>
              <h3 className="mt-6 font-display text-2xl font-semibold">
                Free tasks
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Open to every verified earner. Pick a brand task, post the
                supplied creative and submit your view proof.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "No unlock payment required",
                  "A limited number of free tasks stay live at a time",
                  "Payout fixed per task in ₹",
                ].map((li) => (
                  <li
                    key={li}
                    className="flex items-start gap-2.5 text-muted-foreground"
                  >
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {li}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="card-lift p-8">
              <div className="icon-tile">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="mt-6 font-display text-2xl font-semibold">
                Sponsored tasks
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Premium brand campaigns with higher payouts. Unlock the slot
                instantly from your wallet balance, then earn the full task payout.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "Unlock instantly from your wallet",
                  "No waiting, no payment screenshots",
                  "Higher payout per verified view target",
                ].map((li) => (
                  <li
                    key={li}
                    className="flex items-start gap-2.5 text-muted-foreground"
                  >
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {li}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Container>
      </section>

      {/* TASK TIMELINE */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">The 24-hour window</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
              Every task runs on one clock
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-4">
            {[
              {
                t: "Hour 0",
                h: "Assign the task",
                d: "Confirm the WhatsApp number the status will be posted from.",
              },
              {
                t: "Hour 0",
                h: "Download creative",
                d: "Grab the brand image straight from the task card.",
              },
              {
                t: "Hours 0–18",
                h: "Keep it live",
                d: "The status stays on your profile so views accumulate.",
              },
              {
                t: "Hours 18–24",
                h: "Upload proof",
                d: "Submit your screenshot link and final view count before the window closes.",
              },
            ].map((s, i) => (
              <Card key={s.h} className="relative overflow-hidden p-6">
                <span className="absolute right-4 top-3 font-display text-5xl font-bold text-white/[0.04]">
                  {i + 1}
                </span>
                <div className="eyebrow">{s.t}</div>
                <h3 className="mt-4 font-display text-lg font-semibold">
                  {s.h}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {s.d}
                </p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* PAYOUTS + REFERRALS */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <Card className="p-8 sm:p-10">
              <div className="eyebrow">
                <Wallet className="h-3.5 w-3.5" /> Withdrawals
              </div>
              <h3 className="mt-4 font-display text-3xl font-bold">
                Two easy ways to take your money out
              </h3>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    i: Wallet,
                    t: "UPI",
                    d: "Straight to your UPI ID.",
                  },
                  {
                    i: Gift,
                    t: "2× coupon",
                    d: "Double your balance in coupon value.",
                  },
                ].map((o) => (
                  <div
                    key={o.t}
                    className="rounded-2xl border border-border bg-white/[0.02] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:bg-primary/[0.05]"
                  >
                    <div className="icon-tile">
                      <o.i className="h-4 w-4" />
                    </div>
                    <div className="mt-4 font-display font-semibold">
                      {o.t}
                    </div>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      {o.d}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-sm text-muted-foreground">
                Requested amounts are held as “awaiting withdrawal” in your
                wallet history until the admin marks the payout as done.
              </p>
            </Card>

            <Card className="relative overflow-hidden p-8 sm:p-10">
              <div
                className="absolute -right-16 -bottom-16 h-56 w-56 rounded-full bg-primary/12 blur-3xl"
                aria-hidden
              />
              <div className="relative">
                <div className="eyebrow">
                  <Gift className="h-3.5 w-3.5" /> Referrals
                </div>
                <h3 className="mt-4 font-display text-3xl font-bold">
                  Invite once, earn on their first task
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  Generate your 5-character referral code from the dashboard.
                  When someone signs up with it and completes their first task,
                  a share of that payout is credited to your wallet automatically.
                </p>
                <Link to="/signup-user" className="btn-ghost-emerald mt-8">
                  Get my code <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </Card>
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">Questions</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
              Good to know
            </h2>
          </div>

          <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
            {[
              {
                q: "How do I prove my views?",
                a: "Upload your status screenshot for private in-browser verification, then add its public Drive link and final view count inside the 18–24 hour window.",
              },
              {
                q: "When does the money arrive?",
                a: `Once automated system verification approves your submission, the payout is credited to your wallet. Instanto Pro offers ${instantoBenefit(instantoHours)}; regular verification is released after about 8 hours.`,
              },
              {
                q: "What if my task is rejected?",
                a: "You'll see the reason: target views not reached, a request to get in touch, or an unlock payment that was not received.",
              },
              {
                q: "Do I need any documents?",
                a: "No. You sign up with your name and WhatsApp number and receive a 4-digit username and password to log in with.",
              },
            ].map((f) => (
              <Card key={f.q} className="p-6">
                <h3 className="font-display text-lg font-semibold">{f.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* CAROUSEL */}
      {images.length > 0 && (
        <section>
          <Container className="pb-16 sm:pb-24">
            <div className="eyebrow">
              <Sparkles className="h-3.5 w-3.5" /> Featured campaigns
            </div>
            <div className="glass relative mt-4 aspect-[16/9] w-full overflow-hidden rounded-[1.75rem] sm:aspect-[16/7]">
              {images.map((src, idx) => (
                <DriveMedia
                  key={src + idx}
                  url={src}
                  alt={`Featured campaign ${idx + 1}`}
                  className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ${
                    idx === index ? "scale-100 opacity-100" : "scale-105 opacity-0"
                  }`}
                />
              ))}
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-background via-background/70 to-transparent p-6">
                <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  Live on status
                </div>
                <div className="flex gap-2">
                  {images.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setIndex(idx)}
                      aria-label={`Show slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === index ? "w-8 bg-primary" : "w-3 bg-white/25"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </Container>
        </section>
      )}

      {/* CTA */}
      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="glass glow-emerald relative overflow-hidden rounded-[1.75rem] px-6 py-14 text-center sm:px-14">
            <div className="absolute inset-0 grid-fade" aria-hidden />
            <div className="relative">
              <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold sm:text-4xl">
                Your status is already being seen.<br />
                <span className="text-gradient-emerald">
                  Start getting paid for it.
                </span>
              </h2>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link to="/signup-user" className="btn-premium px-7 py-3.5">
                  Create free account <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="btn-ghost-emerald px-7 py-3.5">
                  I already have an account
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* FOOTER */}
      <footer className="hairline">
        <Container className="grid gap-8 py-12 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-glow to-primary font-display text-sm font-extrabold text-primary-foreground">
                D
              </span>
              <span className="font-display font-bold">
                Daily WhatsApp Challenge
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm text-muted-foreground">
              A verified WhatsApp status earning network connecting people with
              real opportunities.
            </p>
          </div>

          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Earners
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/signup-user"
                  className="text-muted-foreground transition hover:text-primary"
                >
                  Create account
                </Link>
              </li>
              <li>
                <Link
                  to="/login"
                  className="text-muted-foreground transition hover:text-primary"
                >
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Account
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/login"
                  className="text-muted-foreground transition hover:text-primary"
                >
                  Member login
                </Link>
              </li>
              <li>
                <Link
                  to="/signup-user"
                  className="text-muted-foreground transition hover:text-primary"
                >
                  Join the network
                </Link>
              </li>
            </ul>
          </div>
        </Container>

        <div className="hairline">
          <Container className="py-6 text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} Daily WhatsApp Challenge. All rights reserved.
          </Container>
        </div>
      </footer>
    </PageShell>
  );
}

