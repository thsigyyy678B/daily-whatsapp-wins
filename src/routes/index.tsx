import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { instantoBenefit, useInstantoDelay } from "@/lib/instanto-delay";
import { DriveMedia } from "@/components/drive-media";
import { LegalModal, legalPageLabels, type LegalPage } from "@/components/home-legal";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bot,
  Check,
  Coins,
  Eye,
  Gift,
  IndianRupee,
  MessageCircle,
  Pause,
  Play,
  Rocket,
  ShieldCheck,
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
    supabase.from("settings").select("value").eq("key", "carousel_images").maybeSingle().then(({ data }) => {
      const values = (data?.value as string[] | null) ?? [];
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

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute left-1/2 top-12 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl sm:left-[78%] sm:h-96 sm:w-96" aria-hidden />
        <Container className="grid items-center gap-14 pb-16 pt-12 sm:pb-24 sm:pt-20 lg:min-h-[760px] lg:grid-cols-[1.08fr_0.92fr] lg:gap-16">
          <div className="relative z-10 text-center lg:text-left">
            <div className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              India’s WhatsApp status earning network
            </div>

            <h1 className="mt-7 animate-fade-up display-xl" style={{ animationDelay: "60ms" }}>
              Your status.<br />
              <span className="text-gradient-emerald">Your daily income.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl animate-fade-up text-base leading-8 text-muted-foreground sm:text-lg lg:mx-0" style={{ animationDelay: "120ms" }}>
              Turn everyday WhatsApp views into real wallet rewards. Pick a brand task, post the creative, verify your views, and get paid.
            </p>

            <div className="mt-9 flex animate-fade-up flex-wrap justify-center gap-3 lg:justify-start" style={{ animationDelay: "180ms" }}>
              <Link to="/signup-user" className="btn-premium px-7 py-3.5">Start earning free <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/login" className="btn-ghost-emerald px-6 py-3.5">I already have an account</Link>
            </div>

            <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-x-5 gap-y-3 text-xs text-muted-foreground lg:justify-start" style={{ animationDelay: "240ms" }}>
              {["₹0 registration", "Automated verification", "UPI & coupon withdrawals"].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-primary" />{item}</span>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md animate-fade-up lg:mx-0" style={{ animationDelay: "160ms" }}>
            <div className="absolute -inset-8 rounded-full bg-primary/10 blur-3xl" aria-hidden />
            <div className="glass relative overflow-hidden rounded-[2rem] p-5 shadow-2xl sm:p-7">
              <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/70 to-transparent" aria-hidden />
              <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-linear-to-br from-emerald-glow to-primary font-display text-lg font-extrabold text-primary-foreground">D</div>
                  <div>
                    <div className="font-display text-sm font-bold">Daily workflow</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">Simple. Trackable. Rewarding.</div>
                  </div>
                </div>
                <span className="badge badge-success">Active</span>
              </div>

              <div className="mt-6 space-y-3">
                {[
                  { icon: Rocket, step: "01", title: "Choose your task", text: "Free or sponsored brand promotion" },
                  { icon: Eye, step: "02", title: "Share to WhatsApp", text: "Keep the creative live on your status" },
                  { icon: ShieldCheck, step: "03", title: "Verify your views", text: "Private, on-device screenshot check" },
                ].map((item, position) => (
                  <div key={item.step} className="group flex items-center gap-4 rounded-2xl border border-border bg-background/45 p-4 transition duration-300 hover:border-primary/30 hover:bg-primary/5">
                    <div className="icon-tile h-11 w-11 rounded-xl"><item.icon className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Step {item.step}</div>
                      <div className="mt-1 font-display text-sm font-semibold">{item.title}</div>
                      <div className="mt-1 text-xs leading-5 text-muted-foreground">{item.text}</div>
                    </div>
                    {position < 2 ? <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" /> : <Check className="h-5 w-5 shrink-0 text-primary" />}
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl border border-primary/25 bg-linear-to-br from-primary/15 to-primary/5 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Your effort, moved forward</div>
                    <div className="mt-1 font-display text-lg font-bold">Wallet-ready rewards</div>
                  </div>
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg"><Wallet className="h-6 w-6" /></div>
                </div>
              </div>
            </div>
            <div className="glass absolute -bottom-5 -left-4 hidden items-center gap-3 rounded-2xl px-4 py-3 sm:flex lg:-left-10">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary"><Zap className="h-4 w-4" /></div>
              <div><div className="text-xs font-semibold">Instanto Pro</div><div className="text-[11px] text-muted-foreground">Faster result options</div></div>
            </div>
          </div>
        </Container>

        <Container className="pb-16 sm:pb-24">
          <div className="grid overflow-hidden rounded-3xl border border-border bg-card/40 sm:grid-cols-3">
            {[
              { icon: Users, title: "Built for earners", text: "A clear daily task dashboard" },
              { icon: ShieldCheck, title: "Verified progress", text: "Views and timing checked together" },
              { icon: IndianRupee, title: "Real wallet rewards", text: "Transparent payouts in Indian Rupees" },
            ].map((item) => (
              <div key={item.title} className="flex items-center gap-4 border-b border-border p-5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 sm:p-6">
                <item.icon className="h-5 w-5 shrink-0 text-primary" />
                <div><div className="text-sm font-semibold">{item.title}</div><div className="mt-1 text-xs text-muted-foreground">{item.text}</div></div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-end">
            <div>
              <div className="eyebrow">The daily loop</div>
              <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Three steps.<br />One clear routine.</h2>
            </div>
            <p className="max-w-xl text-sm leading-7 text-muted-foreground sm:text-base lg:justify-self-end">No complicated setup. Your dashboard brings the creative, task rules, proof window, result, and wallet together in one place.</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { icon: Rocket, title: "Pick a task", text: "Choose an available free or sponsored task that fits your daily routine." },
              { icon: Eye, title: "Post to status", text: "Download the supplied creative and keep it on your WhatsApp status for the required time." },
              { icon: Coins, title: "Get paid", text: "Submit your view proof in the 18–24 hour window and receive the approved payout in your wallet." },
            ].map((item, position) => (
              <Card key={item.title} className="group relative overflow-hidden p-7 sm:p-8">
                <div className="absolute right-5 top-2 font-display text-7xl font-bold text-primary/5">0{position + 1}</div>
                <div className="relative">
                  <div className="icon-tile"><item.icon className="h-5 w-5" /></div>
                  <h3 className="mt-7 font-display text-xl font-semibold">{item.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.text}</p>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">Choose your pace</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Two ways to earn</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground sm:text-base">Start for free, or unlock sponsored opportunities from your wallet.</p>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <Card className="relative overflow-hidden p-8 sm:p-10">
              <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl" aria-hidden />
              <div className="relative">
                <div className="flex items-center justify-between gap-4"><div className="icon-tile"><Coins className="h-5 w-5" /></div><span className="badge">Open access</span></div>
                <h3 className="mt-7 font-display text-2xl font-bold sm:text-3xl">Free tasks</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">Join available brand promotions without an unlock payment. Complete the required views and submit proof within the task window.</p>
                <ul className="mt-7 space-y-3 text-sm">
                  {["No unlock payment", "Limited rolling task slots", "Fixed payout shown before taking"].map((item) => <li key={item} className="flex items-center gap-2.5 text-muted-foreground"><Check className="h-4 w-4 text-primary" />{item}</li>)}
                </ul>
              </div>
            </Card>
            <Card className="relative overflow-hidden border-primary/25 p-8 sm:p-10">
              <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/15 blur-3xl" aria-hidden />
              <div className="relative">
                <div className="flex items-center justify-between gap-4"><div className="icon-tile"><Sparkles className="h-5 w-5" /></div><span className="badge badge-success">Higher payout</span></div>
                <h3 className="mt-7 font-display text-2xl font-bold sm:text-3xl">Sponsored tasks</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">Unlock a sponsored slot using your wallet balance and complete a premium campaign with its own view target and payout.</p>
                <ul className="mt-7 space-y-3 text-sm">
                  {["Instant wallet unlock", "Unlock fee shown upfront", "Full task payout shown upfront"].map((item) => <li key={item} className="flex items-center gap-2.5 text-muted-foreground"><Check className="h-4 w-4 text-primary" />{item}</li>)}
                </ul>
              </div>
            </Card>
          </div>
        </Container>
      </section>

      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <Card className="p-8 sm:p-10">
              <div className="eyebrow"><ShieldCheck className="h-4 w-4" /> Built-in verification</div>
              <h2 className="mt-4 max-w-xl font-display text-3xl font-bold sm:text-4xl">From posted status to verified result, everything stays clear.</h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  { icon: Eye, title: "Private proof scan", text: "Your screenshot is read on your own device, not stored by the scanner." },
                  { icon: MessageCircle, title: "Simple proof flow", text: "Add the public Drive link and your entered view count in one submission." },
                  { icon: Wallet, title: "Wallet history", text: "Approved task payouts remain visible with your other wallet activity." },
                  { icon: Gift, title: "Referral rewards", text: "Earn a share when your referred friend completes their first task." },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl border border-border bg-background/40 p-5">
                    <item.icon className="h-5 w-5 text-primary" />
                    <h3 className="mt-4 font-display text-base font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
                  </div>
                ))}
              </div>
            </Card>
            <div className="grid gap-6">
              <Card className="p-7">
                <div className="icon-tile"><Wallet className="h-5 w-5" /></div>
                <h3 className="mt-5 font-display text-xl font-bold">Withdraw your way</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">Request a UPI withdrawal or convert your eligible balance into a double-value coupon.</p>
              </Card>
              <Card className="relative overflow-hidden p-7">
                <div className="absolute -bottom-12 -right-12 h-40 w-40 rounded-full bg-primary/10 blur-2xl" aria-hidden />
                <div className="relative">
                  <div className="icon-tile"><Zap className="h-5 w-5" /></div>
                  <h3 className="mt-5 font-display text-xl font-bold">Instanto Pro</h3>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">Eligible earners receive {instantoBenefit(instantoHours)}, based on the current admin-selected schedule.</p>
                </div>
              </Card>
            </div>
          </div>
        </Container>
      </section>

      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center">
            <div className="eyebrow justify-center">The 24-hour window</div>
            <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">One task. One clear timeline.</h2>
          </div>
          <div className="relative mt-12 grid gap-5 md:grid-cols-4">
            {[
              { time: "Hour 0", title: "Take the task", text: "Confirm the WhatsApp number you will use." },
              { time: "Hour 0", title: "Download media", text: "Get the supplied creative from the task card." },
              { time: "Hours 0–18", title: "Keep it live", text: "Let your WhatsApp audience see the status." },
              { time: "Hours 18–24", title: "Submit proof", text: "Add your screenshot link and final view count." },
            ].map((item, position) => (
              <div key={item.title} className="relative rounded-3xl border border-border bg-card/50 p-6">
                <div className="flex items-center justify-between gap-3"><span className="eyebrow">{item.time}</span><span className="font-mono text-xs text-muted-foreground">0{position + 1}</span></div>
                <h3 className="mt-5 font-display text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {images.length > 0 && (
        <section>
          <Container className="pb-16 sm:pb-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div><div className="eyebrow"><Sparkles className="h-4 w-4" /> Featured campaigns</div><h2 className="mt-3 font-display text-3xl font-bold">Live on WhatsApp status</h2></div>
              {images.length > 1 && <button type="button" onClick={() => setPlaying((value) => !value)} className="btn-soft">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? "Pause slideshow" : "Play slideshow"}</button>}
            </div>
            <div className="glass relative mt-6 aspect-[16/9] w-full overflow-hidden rounded-[2rem] sm:aspect-[16/7]">
              {images.map((src, position) => (
                <DriveMedia key={src + position} url={src} alt={`Featured campaign ${position + 1}`} className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ${position === index ? "scale-100 opacity-100" : "scale-105 opacity-0"}`} />
              ))}
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-linear-to-t from-background via-background/70 to-transparent p-6">
                <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Featured creative</div>
                <div className="flex gap-2">
                  {images.map((_, position) => <button type="button" key={position} onClick={() => choose(position)} aria-label={`Show slide ${position + 1}`} className={`h-1.5 rounded-full transition-all ${position === index ? "w-8 bg-primary" : "w-3 bg-muted-foreground/50"}`} />)}
                </div>
              </div>
            </div>
          </Container>
        </section>
      )}

      <section>
        <Container className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-2xl text-center"><div className="eyebrow justify-center">Questions</div><h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Good to know</h2></div>
          <div className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-2">
            {[
              { q: "How do I prove my views?", a: "Upload your status screenshot for private in-browser verification, then add its public Drive link and final view count inside the 18–24 hour window." },
              { q: "When does the money arrive?", a: `Once automated system verification approves your submission, the payout is credited to your wallet. Instanto Pro offers ${instantoBenefit(instantoHours)}; regular verification is released after about 8 hours.` },
              { q: "What if my task is rejected?", a: "You will see the reason in your task history, including target, timing, or proof-link issues." },
              { q: "Do I need any documents?", a: "No. Sign up with your name and WhatsApp number and receive your login details." },
            ].map((item) => <Card key={item.q} className="p-6"><h3 className="font-display text-lg font-semibold">{item.q}</h3><p className="mt-3 text-sm leading-7 text-muted-foreground">{item.a}</p></Card>)}
          </div>
        </Container>
      </section>

      <section>
        <Container className="pb-20 sm:pb-28">
          <div className="glass glow-emerald relative overflow-hidden rounded-[2rem] px-6 py-16 text-center sm:px-14">
            <div className="absolute inset-0 grid-fade" aria-hidden />
            <div className="relative">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><Rocket className="h-6 w-6" /></div>
              <h2 className="mx-auto mt-6 max-w-2xl font-display text-3xl font-bold sm:text-4xl">Your status is already being seen.<br /><span className="text-gradient-emerald">Start getting paid for it.</span></h2>
              <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-muted-foreground">Create your earner account and see the tasks available to you.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3"><Link to="/signup-user" className="btn-premium px-7 py-3.5">Create free account <ArrowRight className="h-4 w-4" /></Link><Link to="/login" className="btn-ghost-emerald px-7 py-3.5">Sign in <ArrowUpRight className="h-4 w-4" /></Link></div>
            </div>
          </div>
        </Container>
      </section>

      <footer className="hairline bg-background/40">
        <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.7fr_1fr]">
          <div>
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-linear-to-br from-emerald-glow to-primary font-display text-sm font-extrabold text-primary-foreground">D</span><span className="font-display font-bold">Daily WhatsApp Challenge</span></div>
            <p className="mt-4 max-w-sm text-sm leading-7 text-muted-foreground">A verified WhatsApp status earning network connecting people with real opportunities.</p>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Earners</div>
            <div className="mt-4 flex flex-col items-start gap-3 text-sm"><Link to="/signup-user" className="text-muted-foreground transition hover:text-primary">Create account</Link><Link to="/login" className="text-muted-foreground transition hover:text-primary">Member login</Link></div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Information & policies</div>
            <div className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {legalOrder.map((page) => <button type="button" key={page} onClick={() => setLegalPage(page)} className="text-left text-sm text-muted-foreground transition hover:text-primary">{legalPageLabels[page]}</button>)}
            </div>
          </div>
        </Container>
        <div className="hairline"><Container className="py-6 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Daily WhatsApp Challenge. All rights reserved.</Container></div>
      </footer>

      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {chatOpen && (
          <div id="ai-assistant-preview" role="dialog" aria-label="AI Smart Assistant announcement" className="glass w-[min(22rem,calc(100vw-2.5rem))] animate-scale-in rounded-3xl p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Bot className="h-6 w-6" /></div>
              <button type="button" onClick={() => setChatOpen(false)} aria-label="Close AI assistant announcement" className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary"><Sparkles className="h-3.5 w-3.5" /> Coming soon</div>
            <h2 className="mt-2 font-display text-xl font-bold">AI Smart Assistant</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">An intelligent AI chatbot will soon be available 24/7 on our platform to solve your issues, clear doubts, and guide you through tasks. This feature will roll out first to selected active users.</p>
          </div>
        )}
        <button type="button" onClick={() => setChatOpen((value) => !value)} aria-label="AI chatbot — coming soon" aria-expanded={chatOpen} aria-controls="ai-assistant-preview" className="group relative grid h-16 w-16 place-items-center rounded-full border border-primary/40 bg-linear-to-br from-emerald-glow to-primary text-primary-foreground shadow-2xl transition duration-300 hover:scale-105">
          <Bot className="h-7 w-7" />
          <span className="absolute -right-1 -top-1 rounded-full border border-primary/40 bg-background px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">AI</span>
        </button>
      </div>

      {legalPage && <LegalModal page={legalPage} onClose={() => setLegalPage(null)} />}
    </PageShell>
  );
}
