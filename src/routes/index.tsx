import { createFileRoute, Link } from "@tanstack/react-router";
import { getPublicSettings } from "@/lib/settings-cache";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { instantoBenefit, useInstantoDelay } from "@/lib/instanto-delay";
import { DriveMedia } from "@/components/drive-media";
import { LegalModal, legalPageLabels, type LegalPage } from "@/components/home-legal";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bot,
  Check,
  ChevronRight,
  CircleCheck,
  Clock3,
  Coins,
  Eye,
  Gift,
  Image as ImageIcon,
  IndianRupee,
  Link2,
  LockKeyhole,
  MessageCircle,
  Pause,
  Play,
  Rocket,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { PageShell, Container, Card } from "@/components/ui-kit";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Daily WhatsApp Challenge — Do tasks. Get paid daily." },
      { name: "description", content: "Post brand statuses on WhatsApp. Earn cash for every verified view." },
      { property: "og:title", content: "Daily WhatsApp Challenge" },
      { property: "og:description", content: "Do tasks. Post to WhatsApp status. Get paid." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const legalOrder: LegalPage[] = ["about", "contact", "privacy", "terms", "refund", "cancellation", "pricing"];

function useCarousel() {
  const [images, setImages] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    getPublicSettings(["carousel_images"]).then((rows) => {
      const raw = rows[0]?.value;
      const values = (Array.isArray(raw) ? raw : []) as string[];
      setImages(values.filter(Boolean));
    });
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!playing || images.length < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % images.length), 6000);
    return () => window.clearInterval(timer);
  }, [images.length, playing]);

  const choose = (next: number) => {
    setIndex(next);
    setPlaying(false);
  };

  return { images, index, playing, setPlaying, choose };
}

function Home() {
  const { images, index, playing, setPlaying, choose } = useCarousel();
  const instantoHours = useInstantoDelay();
  const [legalPage, setLegalPage] = useState<LegalPage | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <PageShell>
      <SiteHeader />

      <main>
        <section className="relative isolate overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
            <div className="absolute -left-40 top-24 h-[30rem] w-[30rem] rounded-full bg-primary/10 blur-[120px]" />
            <div className="absolute -right-32 top-10 h-[34rem] w-[34rem] rounded-full bg-emerald-glow/10 blur-[140px]" />
            <div className="absolute left-1/2 top-[38rem] h-72 w-72 -translate-x-1/2 rounded-full bg-accent/20 blur-[110px]" />
          </div>

          <Container className="grid items-center gap-16 pb-16 pt-14 sm:pb-24 sm:pt-20 lg:min-h-[720px] lg:grid-cols-[1.04fr_0.96fr] lg:gap-12 lg:pb-20 lg:pt-16">
            <div className="relative z-10 text-center lg:text-left">
              <div className="inline-flex animate-fade-up items-center gap-2.5 rounded-full border border-primary/25 bg-primary/10 px-4 py-2 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-primary shadow-lg shadow-primary/5 backdrop-blur-xl">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                </span>
                India’s WhatsApp status earning network
              </div>

              <h1 className="mt-8 animate-fade-up display-xl text-balance" style={{ animationDelay: "60ms" }}>
                Your status.<br />
                <span className="text-gradient-emerald">Your daily income.</span>
              </h1>

              <p className="mx-auto mt-7 max-w-xl animate-fade-up text-pretty text-base leading-8 text-muted-foreground sm:text-lg lg:mx-0" style={{ animationDelay: "120ms" }}>
                Turn everyday WhatsApp views into real wallet rewards. Pick a brand task, post the creative, verify your views, and get paid.
              </p>

              <div className="mt-9 flex animate-fade-up flex-wrap justify-center gap-3 lg:justify-start" style={{ animationDelay: "180ms" }}>
                <Link to="/signup-user" className="btn-premium px-7 py-3.5">
                  Start earning free <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="btn-ghost-emerald px-6 py-3.5">
                  I already have an account <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-x-5 gap-y-3 text-xs text-muted-foreground lg:justify-start" style={{ animationDelay: "240ms" }}>
                {["₹0 registration", "Automated verification", "UPI & coupon withdrawals"].map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <BadgeCheck className="h-4 w-4 text-primary" />{item}
                  </span>
                ))}
              </div>

              <div className="mx-auto mt-10 flex max-w-lg animate-fade-up items-center justify-between rounded-2xl border border-border/80 bg-card/30 px-5 py-4 backdrop-blur-md lg:mx-0" style={{ animationDelay: "300ms" }}>
                {[
                  ["01", "Take"],
                  ["02", "Post"],
                  ["03", "Verify"],
                  ["04", "Earn"],
                ].map(([number, label], position) => (
                  <div key={number} className="flex items-center gap-3 sm:gap-5">
                    <div className="text-center lg:text-left">
                      <div className="font-mono text-[9px] tracking-widest text-primary">{number}</div>
                      <div className="mt-0.5 text-xs font-semibold sm:text-sm">{label}</div>
                    </div>
                    {position < 3 && <div className="h-px w-4 bg-linear-to-r from-primary/40 to-border sm:w-8" aria-hidden />}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[31rem] animate-fade-up lg:mx-0 lg:justify-self-end" style={{ animationDelay: "160ms" }}>
              <div className="absolute -inset-10 rounded-full border border-primary/10" aria-hidden />
              <div className="absolute -inset-20 rounded-full border border-primary/5" aria-hidden />
              <div className="absolute -inset-8 rounded-full bg-primary/10 blur-3xl" aria-hidden />

              <div className="glass relative overflow-hidden rounded-[2.25rem] p-4 shadow-2xl shadow-primary/10 sm:p-6">
                <div className="absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-primary to-transparent" aria-hidden />
                <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-primary/10 blur-3xl" aria-hidden />

                <div className="relative flex items-center justify-between gap-4 px-1 pb-5">
                  <div className="flex items-center gap-3">
                    <div className="relative grid h-11 w-11 place-items-center rounded-2xl bg-linear-to-br from-emerald-glow to-primary font-display text-lg font-extrabold text-primary-foreground shadow-lg shadow-primary/20">
                      D
                      <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border-2 border-card bg-background">
                        <MessageCircle className="h-3 w-3 text-primary" />
                      </span>
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold">Earner workspace</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">Your day, beautifully simple.</div>
                    </div>
                  </div>
                  <span className="badge badge-success"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Active</span>
                </div>

                <div className="relative overflow-hidden rounded-[1.75rem] border border-primary/20 bg-background/70 p-4 shadow-2xl sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      <Smartphone className="h-3.5 w-3.5 text-primary" /> Today’s workflow
                    </div>
                    <span className="rounded-full border border-border bg-card/70 px-2.5 py-1 font-mono text-[9px] text-muted-foreground">DWC / 01</span>
                  </div>

                  <div className="relative mt-4 overflow-hidden rounded-2xl border border-primary/20 bg-linear-to-br from-primary/20 via-accent/15 to-card p-5">
                    <div className="absolute -right-8 -top-12 h-32 w-32 rounded-full border border-primary/20" aria-hidden />
                    <div className="absolute -right-2 -top-6 h-20 w-20 rounded-full border border-primary/20" aria-hidden />
                    <div className="relative flex items-start justify-between gap-4">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">Brand campaign</div>
                        <div className="mt-2 font-display text-xl font-bold">WhatsApp status task</div>
                        <div className="mt-1 text-xs text-muted-foreground">Creative and rules in one place</div>
                      </div>
                      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-primary/30 bg-primary/15 text-primary shadow-lg shadow-primary/10">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    </div>
                    <div className="relative mt-5 flex items-center gap-2">
                      <span className="h-1.5 flex-1 rounded-full bg-primary" />
                      <span className="h-1.5 flex-1 rounded-full bg-primary/60" />
                      <span className="h-1.5 flex-1 rounded-full bg-primary/25" />
                      <span className="h-1.5 flex-1 rounded-full bg-primary/10" />
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {[
                      { icon: Rocket, title: "Task selected", text: "Requirements shown upfront" },
                      { icon: MessageCircle, title: "Status posted", text: "Your audience sees the creative" },
                      { icon: ScanLine, title: "Views verified", text: "Private, on-device proof check" },
                    ].map((item, position) => (
                      <div key={item.title} className="group flex items-center gap-3 rounded-2xl border border-border/80 bg-card/40 p-3.5 transition duration-300 hover:border-primary/30 hover:bg-primary/5">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                          <item.icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold">{item.title}</div>
                          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{item.text}</div>
                        </div>
                        {position < 2 ? (
                          <CircleCheck className="h-4 w-4 shrink-0 text-primary/70" />
                        ) : (
                          <span className="rounded-full bg-primary/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">Ready</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center gap-3 rounded-2xl border border-primary/30 bg-linear-to-r from-primary/15 to-primary/5 p-4">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted-foreground">Approved rewards</div>
                      <div className="mt-0.5 font-display text-sm font-bold">Added to your wallet</div>
                    </div>
                    <Check className="h-5 w-5 shrink-0 text-primary" />
                  </div>
                </div>
              </div>

              <div className="glass absolute -bottom-7 -left-4 hidden animate-float items-center gap-3 rounded-2xl px-4 py-3 shadow-xl sm:flex lg:-left-12">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/15 text-primary"><Zap className="h-4 w-4" /></div>
                <div>
                  <div className="text-xs font-semibold">Instanto Pro</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">Faster result options</div>
                </div>
              </div>

              <div className="glass absolute -right-3 top-24 hidden animate-float items-center gap-2 rounded-2xl px-3.5 py-3 shadow-xl sm:flex lg:-right-8" style={{ animationDelay: "-3s" }}>
                <LockKeyhole className="h-4 w-4 text-primary" />
                <div>
                  <div className="text-[11px] font-semibold">Private scan</div>
                  <div className="text-[10px] text-muted-foreground">On your device</div>
                </div>
              </div>
            </div>
          </Container>

          <Container className="relative pb-20 sm:pb-28">
            <div className="absolute inset-x-5 -top-8 h-px bg-linear-to-r from-transparent via-primary/30 to-transparent sm:inset-x-8" aria-hidden />
            <div className="grid overflow-hidden rounded-[1.75rem] border border-border/80 bg-card/40 shadow-2xl backdrop-blur-xl sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Users, title: "Built for earners", text: "A clear daily task dashboard" },
                { icon: ShieldCheck, title: "Verified progress", text: "Views and timing checked together" },
                { icon: IndianRupee, title: "Real wallet rewards", text: "Transparent payouts in Indian Rupees" },
                { icon: LockKeyhole, title: "Privacy first", text: "Proof scanned on your device" },
              ].map((item, position) => (
                <div key={item.title} className={`group flex items-center gap-4 p-5 sm:p-6 ${position === 0 ? "border-b border-border/80 sm:border-r lg:border-b-0" : position === 1 ? "border-b border-border/80 lg:border-b-0 lg:border-r" : position === 2 ? "border-b border-border/80 sm:border-b-0 sm:border-r" : ""}`}>
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-primary/15 bg-primary/5 text-primary transition duration-300 group-hover:scale-105 group-hover:bg-primary/10">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="mt-1 text-xs leading-5 text-muted-foreground">{item.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </Container>
        </section>

        <section className="relative">
          <Container className="pb-20 sm:pb-28">
            <div className="grid gap-12 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
              <div className="lg:pt-4">
                <div className="eyebrow"><span className="h-px w-7 bg-primary" /> The daily loop</div>
                <h2 className="mt-5 font-display text-4xl font-bold leading-[1.08] sm:text-5xl">Three steps.<br /><span className="text-muted-foreground">One clear routine.</span></h2>
                <p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground sm:text-base">No complicated setup. Your dashboard brings the creative, task rules, proof window, result, and wallet together in one place.</p>
                <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-border bg-card/40 px-4 py-2 text-xs text-muted-foreground">
                  <Clock3 className="h-4 w-4 text-primary" /> Designed around one simple day
                </div>
              </div>

              <div className="relative space-y-4">
                <div className="absolute bottom-12 left-[2.15rem] top-12 w-px bg-linear-to-b from-primary/50 via-primary/20 to-transparent" aria-hidden />
                {[
                  { icon: Rocket, title: "Pick a task", label: "Discover", text: "Choose an available free or sponsored task that fits your daily routine." },
                  { icon: MessageCircle, title: "Post to status", label: "Share", text: "Download the supplied creative and keep it on your WhatsApp status for the required time." },
                  { icon: Coins, title: "Get paid", label: "Receive", text: "Submit your view proof in the 18–24 hour window and receive the approved payout in your wallet." },
                ].map((item, position) => (
                  <Card key={item.title} className="group relative overflow-hidden rounded-[1.75rem] p-5 sm:p-6">
                    <div className="absolute inset-y-0 left-0 w-px bg-linear-to-b from-transparent via-primary/60 to-transparent opacity-0 transition duration-300 group-hover:opacity-100" aria-hidden />
                    <div className="relative flex items-start gap-4 sm:items-center sm:gap-6">
                      <div className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-primary/25 bg-card text-primary shadow-lg sm:h-14 sm:w-14">
                        <item.icon className="h-5 w-5 sm:h-6 sm:w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] tracking-[0.18em] text-primary">0{position + 1}</span>
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
                          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{item.label}</span>
                        </div>
                        <h3 className="mt-2 font-display text-xl font-semibold">{item.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
                      </div>
                      <ChevronRight className="mt-1 hidden h-5 w-5 shrink-0 text-muted-foreground/50 transition duration-300 group-hover:translate-x-1 group-hover:text-primary sm:block" />
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          </Container>
        </section>

        <section className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 h-96 -translate-y-1/2 bg-primary/5 blur-[120px]" aria-hidden />
          <Container className="pb-20 sm:pb-28">
            <div className="mx-auto max-w-2xl text-center">
              <div className="eyebrow justify-center"><Sparkles className="h-3.5 w-3.5" /> Choose your pace</div>
              <h2 className="mt-4 font-display text-4xl font-bold sm:text-5xl">Two ways to <span className="text-gradient-emerald">earn.</span></h2>
              <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base">Start for free, or unlock sponsored opportunities from your wallet.</p>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-2">
              <Card className="group relative overflow-hidden rounded-[2rem] p-7 sm:p-10">
                <div className="absolute -right-12 -top-16 font-display text-[11rem] font-bold leading-none text-foreground/[0.025] transition duration-500 group-hover:text-primary/[0.04]" aria-hidden>01</div>
                <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-primary/5 blur-3xl" aria-hidden />
                <div className="relative">
                  <div className="flex items-center justify-between gap-4">
                    <div className="icon-tile h-14 w-14 rounded-2xl"><Coins className="h-6 w-6" /></div>
                    <span className="badge">Open access</span>
                  </div>
                  <div className="mt-9 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Start without unlocking</div>
                  <h3 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Free tasks</h3>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">Join available brand promotions without an unlock payment. Complete the required views and submit proof within the task window.</p>
                  <div className="mt-8 space-y-3 border-t border-border pt-6">
                    {["No unlock payment", "Limited rolling task slots", "Fixed payout shown before taking"].map((item) => (
                      <div key={item} className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10"><Check className="h-3 w-3 text-primary" /></span>{item}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>

              <Card className="group relative overflow-hidden rounded-[2rem] border-primary/35 p-7 shadow-2xl shadow-primary/10 sm:p-10">
                <div className="absolute inset-x-10 top-0 h-px bg-linear-to-r from-transparent via-primary to-transparent" aria-hidden />
                <div className="absolute -right-12 -top-16 font-display text-[11rem] font-bold leading-none text-primary/[0.045]" aria-hidden>02</div>
                <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-primary/15 blur-3xl" aria-hidden />
                <div className="relative">
                  <div className="flex items-center justify-between gap-4">
                    <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-xl shadow-primary/25"><Sparkles className="h-6 w-6" /></div>
                    <span className="badge badge-success"><Zap className="h-3 w-3" /> Higher payout</span>
                  </div>
                  <div className="mt-9 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Premium opportunities</div>
                  <h3 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Sponsored tasks</h3>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">Unlock a sponsored slot using your wallet balance and complete a premium campaign with its own view target and payout.</p>
                  <div className="mt-8 space-y-3 border-t border-primary/15 pt-6">
                    {["Instant wallet unlock", "Unlock fee shown upfront", "Full task payout shown upfront"].map((item) => (
                      <div key={item} className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15"><Check className="h-3 w-3 text-primary" /></span>{item}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          </Container>
        </section>

        <section>
          <Container className="pb-20 sm:pb-28">
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="relative overflow-hidden rounded-[2rem] p-7 sm:p-9 lg:col-span-7 lg:row-span-2">
                <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" aria-hidden />
                <div className="relative">
                  <div className="eyebrow"><ShieldCheck className="h-4 w-4" /> Built-in verification</div>
                  <h2 className="mt-5 max-w-xl font-display text-3xl font-bold leading-tight sm:text-4xl">From posted status to verified result, <span className="text-muted-foreground">everything stays clear.</span></h2>

                  <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_0.82fr] sm:items-center">
                    <div className="space-y-4">
                      {[
                        { icon: ScanLine, title: "Private proof scan", text: "Your screenshot is read on your own device, not stored by the scanner." },
                        { icon: Link2, title: "Simple proof flow", text: "Add the public Drive link and your entered view count in one submission." },
                      ].map((item) => (
                        <div key={item.title} className="rounded-2xl border border-border bg-background/40 p-5 transition duration-300 hover:border-primary/25">
                          <div className="flex items-center gap-3">
                            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><item.icon className="h-4 w-4" /></div>
                            <h3 className="font-display text-base font-semibold">{item.title}</h3>
                          </div>
                          <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.text}</p>
                        </div>
                      ))}
                    </div>

                    <div className="relative mx-auto w-full max-w-[15rem]">
                      <div className="absolute inset-8 rounded-full bg-primary/15 blur-3xl" aria-hidden />
                      <div className="relative rounded-[1.75rem] border border-primary/20 bg-background/70 p-4 shadow-2xl">
                        <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          <span>Proof check</span><span className="text-primary">Secure</span>
                        </div>
                        <div className="relative mt-4 grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-card/60">
                          <div className="absolute inset-0 grid-fade opacity-70" aria-hidden />
                          <div className="absolute inset-x-5 top-1/2 h-px bg-primary shadow-lg shadow-primary/50" aria-hidden />
                          <div className="relative grid h-20 w-20 place-items-center rounded-[1.75rem] border border-primary/25 bg-primary/10 text-primary">
                            <Eye className="h-9 w-9" />
                          </div>
                          <ScanLine className="absolute bottom-4 right-4 h-5 w-5 text-primary/60" />
                        </div>
                        <div className="mt-4 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-[11px] font-medium text-primary">
                          <LockKeyhole className="h-3.5 w-3.5" /> Checked on your device
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-start gap-4 rounded-2xl border border-border bg-background/40 p-5">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Gift className="h-5 w-5" /></div>
                    <div>
                      <h3 className="font-display text-base font-semibold">Referral rewards</h3>
                      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">Earn a share when your referred friend completes their first task.</p>
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="group relative overflow-hidden rounded-[2rem] p-7 sm:p-8 lg:col-span-5">
                <div className="absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl transition duration-500 group-hover:bg-primary/15" aria-hidden />
                <div className="relative">
                  <div className="flex items-start justify-between gap-5">
                    <div className="icon-tile h-12 w-12 rounded-2xl"><Wallet className="h-5 w-5" /></div>
                    <span className="font-mono text-[10px] tracking-widest text-muted-foreground/60">WALLET / 01</span>
                  </div>
                  <h3 className="mt-7 font-display text-2xl font-bold">Withdraw your way</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">Request a UPI withdrawal or convert your eligible balance into a double-value coupon.</p>
                  <div className="mt-6 flex items-center gap-2 text-xs font-medium text-primary"><IndianRupee className="h-4 w-4" /> Clear wallet history, all in one place</div>
                </div>
              </Card>

              <Card className="group relative overflow-hidden rounded-[2rem] border-primary/25 p-7 sm:p-8 lg:col-span-5">
                <div className="absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-primary/70 to-transparent" aria-hidden />
                <div className="absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" aria-hidden />
                <div className="relative">
                  <div className="flex items-start justify-between gap-5">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"><Zap className="h-5 w-5" /></div>
                    <span className="badge badge-success">Pro</span>
                  </div>
                  <h3 className="mt-7 font-display text-2xl font-bold">Instanto Pro</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">Eligible earners receive approval and wallet credit in about short hours or even instant, based on the current admin-selected schedule.</p>
                  <div className="mt-6 flex items-center gap-2 text-xs font-medium text-primary"><Clock3 className="h-4 w-4" /> Faster result options</div>
                </div>
              </Card>
            </div>
          </Container>
        </section>

        <section>
          <Container className="pb-20 sm:pb-28">
            <div className="panel relative overflow-hidden p-6 sm:p-10">
              <div className="absolute inset-0 grid-fade opacity-50" aria-hidden />
              <div className="relative">
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                  <div>
                    <div className="eyebrow"><Clock3 className="h-4 w-4" /> The 24-hour window</div>
                    <h2 className="mt-4 font-display text-3xl font-bold sm:text-4xl">One task. One clear timeline.</h2>
                  </div>
                  <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-background/50 px-4 py-2 text-xs text-muted-foreground"><CircleCheck className="h-4 w-4 text-primary" /> Every step stays visible</div>
                </div>

                <div className="relative mt-12 grid gap-4 md:grid-cols-4 md:gap-0">
                  <div className="absolute left-[12.5%] right-[12.5%] top-5 hidden h-px bg-linear-to-r from-primary/20 via-primary/60 to-primary/20 md:block" aria-hidden />
                  {[
                    { time: "Hour 0", title: "Take the task", text: "Confirm the WhatsApp number you will use." },
                    { time: "Hour 0", title: "Download media", text: "Get the supplied creative from the task card." },
                    { time: "Hours 0–18", title: "Keep it live", text: "Let your WhatsApp audience see the status." },
                    { time: "Hours 18–24", title: "Submit proof", text: "Add your screenshot link and final view count." },
                  ].map((item, position) => (
                    <div key={item.title} className="relative rounded-2xl border border-border bg-background/45 p-5 transition duration-300 hover:border-primary/25 md:rounded-none md:border-0 md:bg-transparent md:px-6 md:py-0 md:text-center">
                      <div className="relative z-10 flex items-center justify-between md:justify-center">
                        <span className="grid h-10 w-10 place-items-center rounded-full border border-primary/30 bg-card font-mono text-xs font-semibold text-primary shadow-lg shadow-primary/10">0{position + 1}</span>
                        <span className="eyebrow md:hidden">{item.time}</span>
                      </div>
                      <div className="mt-5 hidden font-mono text-[10px] uppercase tracking-[0.16em] text-primary md:block">{item.time}</div>
                      <h3 className="mt-3 font-display text-lg font-semibold">{item.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Container>
        </section>

        {images.length > 0 && (
          <section>
            <Container className="pb-20 sm:pb-28">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div>
                  <div className="eyebrow"><Sparkles className="h-4 w-4" /> Featured campaigns</div>
                  <h2 className="mt-4 font-display text-3xl font-bold sm:text-4xl">Live on WhatsApp status</h2>
                  <p className="mt-3 text-sm text-muted-foreground">A closer look at the creative experience.</p>
                </div>
                {images.length > 1 && (
                  <button type="button" onClick={() => setPlaying((value) => !value)} className="btn-soft">
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {playing ? "Pause slideshow" : "Play slideshow"}
                  </button>
                )}
              </div>
              <div className="relative mt-8 rounded-[2.25rem] border border-primary/20 bg-card/50 p-2 shadow-2xl shadow-primary/10 sm:p-3">
                <div className="glass relative aspect-[16/9] w-full overflow-hidden rounded-[1.75rem] sm:aspect-[16/7]">
                  {images.map((src, position) => (
                    <DriveMedia key={src + position} url={src} alt={`Featured campaign ${position + 1}`} className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ${position === index ? "scale-100 opacity-100" : "scale-105 opacity-0"}`} />
                  ))}
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-linear-to-t from-background via-background/75 to-transparent p-6 pt-20 sm:p-8 sm:pt-24">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">Featured creative</div>
                      <div className="mt-1 text-xs text-muted-foreground">{index + 1} / {images.length}</div>
                    </div>
                    <div className="flex gap-2">
                      {images.map((_, position) => (
                        <button type="button" key={position} onClick={() => choose(position)} aria-label={`Show slide ${position + 1}`} className={`h-1.5 rounded-full transition-all ${position === index ? "w-8 bg-primary" : "w-3 bg-muted-foreground/50"}`} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </Container>
          </section>
        )}

        <section>
          <Container className="pb-20 sm:pb-28">
            <div className="grid gap-10 lg:grid-cols-[0.62fr_1.38fr] lg:gap-16">
              <div>
                <div className="eyebrow"><MessageCircle className="h-4 w-4" /> Questions</div>
                <h2 className="mt-4 font-display text-4xl font-bold sm:text-5xl">Good to <span className="text-gradient-emerald">know.</span></h2>
                <p className="mt-5 max-w-sm text-sm leading-7 text-muted-foreground">Straightforward answers before you start your first task.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { number: "01", q: "How do I prove my views?", a: "Upload your status screenshot for private in-browser verification, then add its public Drive link and final view count inside the 18–24 hour window." },
                  { number: "02", q: "When does the money arrive?", a: `Once automated system verification approves your submission, the payout is credited to your wallet. Instanto Pro offers ${instantoBenefit(instantoHours)}; regular verification is released after about 8 hours.` },
                  { number: "03", q: "What if my task is rejected?", a: "You will see the reason in your task history, including target, timing, or proof-link issues." },
                  { number: "04", q: "Do I need any documents?", a: "No. Sign up with your name and WhatsApp number and receive your login details." },
                ].map((item) => (
                  <Card key={item.q} className="group rounded-[1.75rem] p-6 sm:p-7">
                    <div className="flex items-start justify-between gap-4">
                      <span className="font-mono text-[10px] tracking-widest text-primary">{item.number}</span>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground/40 transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold">{item.q}</h3>
                    <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.a}</p>
                  </Card>
                ))}
              </div>
            </div>
          </Container>
        </section>

        <section>
          <Container className="pb-20 sm:pb-28">
            <div className="glass glow-emerald relative overflow-hidden rounded-[2.25rem] px-6 py-16 text-center sm:px-14 sm:py-20">
              <div className="absolute inset-0 grid-fade" aria-hidden />
              <div className="absolute -left-24 -top-32 h-80 w-80 rounded-full bg-primary/15 blur-[100px]" aria-hidden />
              <div className="absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-emerald-glow/10 blur-[100px]" aria-hidden />
              <div className="absolute left-8 top-8 hidden h-20 w-20 rounded-full border border-primary/15 sm:block" aria-hidden />
              <div className="absolute bottom-8 right-8 hidden h-28 w-28 rounded-full border border-primary/10 sm:block" aria-hidden />
              <div className="relative">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-[1.35rem] bg-linear-to-br from-emerald-glow to-primary text-primary-foreground shadow-2xl shadow-primary/30">
                  <Rocket className="h-7 w-7" />
                </div>
                <div className="mt-6 text-[10px] font-semibold uppercase tracking-[0.24em] text-primary">Your next task is waiting</div>
                <h2 className="mx-auto mt-5 max-w-3xl font-display text-3xl font-bold leading-tight sm:text-5xl">Your status is already being seen.<br /><span className="text-gradient-emerald">Start getting paid for it.</span></h2>
                <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-muted-foreground sm:text-base">Create your earner account and see the tasks available to you.</p>
                <div className="mt-9 flex flex-wrap justify-center gap-3">
                  <Link to="/signup-user" className="btn-premium px-7 py-3.5">Create free account <ArrowRight className="h-4 w-4" /></Link>
                  <Link to="/login" className="btn-ghost-emerald px-7 py-3.5">Sign in <ArrowUpRight className="h-4 w-4" /></Link>
                </div>
                <div className="mt-7 flex items-center justify-center gap-2 text-xs text-muted-foreground"><BadgeCheck className="h-4 w-4 text-primary" /> Registration is free</div>
              </div>
            </div>
          </Container>
        </section>
      </main>

      <footer className="relative border-t border-border/80 bg-card/20">
        <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/30 to-transparent" aria-hidden />
        <Container className="grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.7fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-linear-to-br from-emerald-glow to-primary font-display text-sm font-extrabold text-primary-foreground shadow-lg shadow-primary/20">D</span>
              <div>
                <div className="font-display font-bold">Daily WhatsApp Challenge</div>
                <div className="mt-0.5 text-[9px] uppercase tracking-[0.2em] text-muted-foreground">Status earning network</div>
              </div>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-7 text-muted-foreground">A verified WhatsApp status earning network connecting people with real opportunities.</p>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Earners</div>
            <div className="mt-5 flex flex-col items-start gap-3 text-sm">
              <Link to="/signup-user" className="group inline-flex items-center gap-2 text-muted-foreground transition hover:text-primary">Create account <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" /></Link>
              <Link to="/login" className="group inline-flex items-center gap-2 text-muted-foreground transition hover:text-primary">Member login <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" /></Link>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Information & policies</div>
            <div className="mt-5 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {legalOrder.map((page) => (
                <button type="button" key={page} onClick={() => setLegalPage(page)} className="text-left text-sm text-muted-foreground transition hover:text-primary">{legalPageLabels[page]}</button>
              ))}
            </div>
          </div>
        </Container>
        <div className="hairline">
          <Container className="flex flex-col items-center justify-between gap-3 py-6 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
            <span>© {new Date().getFullYear()} Daily WhatsApp Challenge. All rights reserved.</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Simple tasks. Clear rewards.</span>
          </Container>
        </div>
      </footer>

      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {chatOpen && (
          <div id="ai-assistant-preview" role="dialog" aria-label="AI Smart Assistant announcement" className="glass w-[min(22rem,calc(100vw-2.5rem))] animate-scale-in overflow-hidden rounded-[1.75rem] p-5 shadow-2xl shadow-primary/10">
            <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-primary/15 blur-3xl" aria-hidden />
            <div className="relative flex items-start justify-between gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-emerald-glow to-primary text-primary-foreground shadow-lg shadow-primary/20"><Bot className="h-6 w-6" /></div>
              <button type="button" onClick={() => setChatOpen(false)} aria-label="Close AI assistant announcement" className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div className="relative mt-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary"><Sparkles className="h-3.5 w-3.5" /> Coming soon</div>
            <h2 className="relative mt-2 font-display text-2xl font-bold">AI Smart Assistant</h2>
            <p className="relative mt-3 text-sm leading-7 text-muted-foreground">An intelligent AI chatbot will soon be available 24/7 on our platform to solve your issues, clear doubts, and guide you through tasks. This feature will roll out first to selected active users.</p>
            <div className="relative mt-4 flex items-center gap-2 rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-[11px] text-primary"><Sparkles className="h-3.5 w-3.5" /> Selected active users get first access</div>
          </div>
        )}
        <button type="button" onClick={() => setChatOpen((value) => !value)} aria-label="AI chatbot — coming soon" aria-expanded={chatOpen} aria-controls="ai-assistant-preview" className="group relative grid h-16 w-16 place-items-center rounded-full border border-primary/40 bg-linear-to-br from-emerald-glow to-primary text-primary-foreground shadow-2xl shadow-primary/25 transition duration-300 hover:scale-105">
          <span className="absolute inset-1 rounded-full border border-primary-foreground/20" aria-hidden />
          <Bot className="relative h-7 w-7" />
          <span className="absolute -right-1 -top-1 rounded-full border border-primary/40 bg-background px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary shadow-lg">AI</span>
        </button>
      </div>

      {legalPage && <LegalModal page={legalPage} onClose={() => setLegalPage(null)} />}
    </PageShell>
  );
}

