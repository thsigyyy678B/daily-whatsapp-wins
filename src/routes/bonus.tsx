import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SiteHeader } from "@/components/site-header";
import { supabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { getPublicSettings } from "@/lib/settings-cache";
import { SCRATCH_FIRST_MIN, SCRATCH_HISTORY_DAYS, SCRATCH_REPEAT_MIN, SCRATCH_SETTING, scratchConfig, scratchHistoryCutoff } from "@/lib/scratch-card";
import { toast } from "sonner";
import { Field, inputCls } from "./login";
import { Gift, Lock, MessageCircle, PartyPopper, Sparkles, Wallet } from "lucide-react";

export const Route = createFileRoute("/bonus")({
  head: () => ({
    meta: [
      { title: "Bonus — Daily WhatsApp Challenge" },
      { name: "description", content: "Unlock scratch cards with wallet top-ups and win cashback or gifts." },
      { property: "og:title", content: "Bonus — Daily WhatsApp Challenge" },
      { property: "og:description", content: "Unlock scratch cards with wallet top-ups and win cashback or gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BonusPage,
});

type Card = { id: string; kind: "first" | "repeat"; created_at: string; scratched_at: string | null; reward_type: "cashback" | "gift" | null; reward_amount: number | string | null };
type Prize = { reward_type: "cashback" | "gift"; reward_amount: number };

const STYLES = `
@keyframes scratch-confetti { 0% { transform: translate3d(0,0,0) rotate(0deg); opacity: 1; } 100% { transform: translate3d(var(--dx), var(--dy), 0) rotate(var(--rot)); opacity: 0; } }
@keyframes scratch-spark { 0% { transform: scale(1); opacity: 1; } 100% { transform: scale(0) translateY(-14px); opacity: 0; } }
@keyframes scratch-sheen { 0% { transform: translateX(-130%) skewX(-18deg); } 60%, 100% { transform: translateX(230%) skewX(-18deg); } }
@keyframes scratch-pop { 0% { transform: scale(0.7); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
.scratch-confetti { position: absolute; left: 50%; top: 50%; width: 9px; height: 14px; border-radius: 2px; animation: scratch-confetti 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
.scratch-spark { position: absolute; width: 6px; height: 6px; border-radius: 9999px; background: var(--color-gold); box-shadow: 0 0 10px var(--color-gold); pointer-events: none; animation: scratch-spark 0.55s ease-out forwards; }
.scratch-sheen { position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, color-mix(in oklab, white 45%, transparent), transparent); animation: scratch-sheen 3.2s ease-in-out infinite; pointer-events: none; }
.scratch-pop { animation: scratch-pop 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
.scratch-gold { background: linear-gradient(135deg, color-mix(in oklab, var(--color-gold) 70%, black), var(--color-gold) 45%, color-mix(in oklab, var(--color-gold) 60%, white) 55%, color-mix(in oklab, var(--color-gold) 65%, black)); }
@media (prefers-reduced-motion: reduce) { .scratch-confetti, .scratch-spark, .scratch-sheen { animation: none; display: none; } .scratch-pop { animation: none; } }
`;

function BonusPage() {
  const nav = useNavigate();
  const [me, setMe] = useState<any>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");
  const [ready, setReady] = useState(false);
  const [giftCard, setGiftCard] = useState<Card | null>(null);

  const load = useCallback(async () => {
    const s = getSession();
    if (!s || s.role !== "user") { nav({ to: "/login" }); return; }
    const [{ data: u }, settings, { data: rows }] = await Promise.all([
      supabase.from("app_users").select("username,name,district,phone,wallet").eq("username", s.username).maybeSingle(),
      getPublicSettings([SCRATCH_SETTING, "admin_whatsapp_number"]),
      supabase.from("scratch_cards").select("id,kind,created_at,scratched_at,reward_type,reward_amount").eq("user_username", s.username).order("created_at", { ascending: true }).limit(200),
    ]);
    if (!u) { nav({ to: "/login" }); return; }
    setMe(u);
    setCards((rows ?? []) as Card[]);
    setEnabled(scratchConfig(settings.find((r) => r.key === SCRATCH_SETTING)?.value).enabled);
    setWhatsapp(String(settings.find((r) => r.key === "admin_whatsapp_number")?.value ?? ""));
    setReady(true);
  }, [nav]);

  useEffect(() => { load(); }, [load]);

  const cutoff = useMemo(() => Date.parse(scratchHistoryCutoff()), [cards]);
  const waiting = cards.filter((c) => !c.scratched_at);
  const active = waiting[0] ?? null;
  const history = cards
    .filter((c) => c.scratched_at && Date.parse(c.scratched_at) >= cutoff)
    .sort((a, b) => Date.parse(b.scratched_at ?? "") - Date.parse(a.scratched_at ?? ""));
  const cashback = history.reduce((t, c) => t + (c.reward_type === "cashback" ? Number(c.reward_amount ?? 0) : 0), 0);
  const gifts = history.filter((c) => c.reward_type === "gift").length;
  const needed = cards.length === 0 ? SCRATCH_FIRST_MIN : SCRATCH_REPEAT_MIN;

  if (!ready || !me) return <div className="min-h-screen"><SiteHeader /><div className="p-10 text-center text-muted-foreground">Loading…</div></div>;

  return (
    <div className="min-h-screen">
      <style>{STYLES}</style>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="text-center">
          <div className="font-display text-xs font-semibold uppercase tracking-[0.22em] text-gold">Bonus rewards</div>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Scratch &amp; <span className="text-gradient-emerald">win</span></h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Top up your wallet to unlock a scratch card. Every card hides cashback or a gift.</p>
        </div>

        <section className="glass mt-8 rounded-3xl p-6 sm:p-8">
          {!enabled ? (
            <div className="py-8 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary/60 text-muted-foreground"><Gift className="h-6 w-6" /></div>
              <p className="mt-4 text-sm text-muted-foreground">Bonus scratch cards are limited time bonuses and not available right now. Please check back soon — your rewards history stays below.</p>
            </div>
          ) : active ? (
            <ScratchCard key={active.id} card={active} username={me.username} more={waiting.length - 1} onDone={load} onGift={(c) => setGiftCard(c)} />
          ) : (
            <LockedCard needed={needed} first={cards.length === 0} />
          )}
        </section>

        <section className="mt-6 grid grid-cols-2 gap-3">
          <div className="glass rounded-2xl p-4 text-center">
            <div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Cashback earned · last {SCRATCH_HISTORY_DAYS} days</div>
            <div className="mt-1 font-display text-2xl font-bold text-primary">₹{cashback.toFixed(2)}</div>
          </div>
          <div className="glass rounded-2xl p-4 text-center">
            <div className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">Gifts earned · last {SCRATCH_HISTORY_DAYS} days</div>
            <div className="mt-1 font-display text-2xl font-bold text-gold">{gifts}</div>
          </div>
        </section>

        <section className="glass mt-6 rounded-3xl p-6">
          <h2 className="font-display text-lg font-bold">Gifts history</h2>
          <p className="text-xs text-muted-foreground">Your scratch card rewards from the last {SCRATCH_HISTORY_DAYS} days.</p>
          <div className="mt-4 space-y-2">
            {history.map((c) => (
              <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-background/40 p-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{c.reward_type === "gift" ? "Gift product won" : "Cashback won"}</div>
                  <div className="text-xs text-muted-foreground">{new Date(c.scratched_at ?? "").toLocaleString()}</div>
                </div>
                {c.reward_type === "gift" ? (
                  <button onClick={() => setGiftCard(c)} className="btn-ghost-emerald shrink-0 text-xs"><Gift className="h-3.5 w-3.5" /> Get gift</button>
                ) : (
                  <div className="shrink-0 font-display font-bold text-primary">+₹{Number(c.reward_amount ?? 0).toFixed(2)}</div>
                )}
              </div>
            ))}
            {history.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">No rewards yet. Unlock your first card to begin.</div>}
          </div>
        </section>
      </main>

      {giftCard && <GiftForm me={me} card={giftCard} whatsapp={whatsapp} onClose={() => setGiftCard(null)} />}
    </div>
  );
}

function LockedCard({ needed, first }: { needed: number; first: boolean }) {
  return (
    <div className="text-center">
      <div className="relative mx-auto aspect-square w-full max-w-[18rem] overflow-hidden rounded-3xl opacity-80 shadow-[0_30px_70px_-35px_rgba(0,0,0,0.9)]">
        <div className="scratch-gold absolute inset-0 grayscale-[55%]" />
        <div className="absolute inset-0 bg-background/55" />
        <div className="absolute inset-0 grid place-items-center">
          <div>
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-gold/50 bg-background/70 text-gold"><Lock className="h-7 w-7" /></div>
            <div className="mt-3 font-display text-sm font-bold uppercase tracking-[0.2em] text-foreground">Locked</div>
          </div>
        </div>
      </div>
      <h2 className="mt-6 font-display text-xl font-bold">
        {first ? `Top up ₹${needed} and unlock your scratch card` : `Top up ₹${needed.toLocaleString("en-IN")} or above and get your next scratch card`}
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        Make the top-up in one payment. Your card unlocks here as soon as admin approves it.
      </p>
      <Link to="/wallet" className="btn-premium mt-5 inline-flex"><Wallet className="h-4 w-4" /> Top up now</Link>
    </div>
  );
}

function paintFoil(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.globalCompositeOperation = "source-over";
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#8a6412");
  g.addColorStop(0.25, "#e9c45a");
  g.addColorStop(0.5, "#fff3bf");
  g.addColorStop(0.72, "#d9a938");
  g.addColorStop(1, "#7a560c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Fine brushed-metal lines
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = dpr;
  for (let x = -h; x < w; x += 7 * dpr) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke(); }
  // Luxury dot lattice
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#5c3f06";
  for (let y = 14 * dpr; y < h; y += 24 * dpr) for (let x = 14 * dpr; x < w; x += 24 * dpr) { ctx.beginPath(); ctx.arc(x, y, 1.6 * dpr, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(92,63,6,0.55)";
  ctx.lineWidth = 2 * dpr;
  ctx.strokeRect(10 * dpr, 10 * dpr, w - 20 * dpr, h - 20 * dpr);
  ctx.fillStyle = "#4a3204";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${Math.round(w * 0.085)}px Sora, system-ui, sans-serif`;
  ctx.fillText("SCRATCH HERE", w / 2, h / 2 - w * 0.03);
  ctx.font = `600 ${Math.round(w * 0.045)}px Sora, system-ui, sans-serif`;
  ctx.fillText("Rub to reveal your reward", w / 2, h / 2 + w * 0.07);
}

function ScratchCard({ card, username, more, onDone, onGift }: { card: Card; username: string; more: number; onDone: () => void; onGift: (c: Card) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparkRef = useRef<HTMLDivElement | null>(null);
  const requested = useRef(false);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const lastCheck = useRef(0);
  const lastSpark = useRef(0);
  const [prize, setPrize] = useState<Prize | null>(null);
  const [enough, setEnough] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [shown, setShown] = useState(0);

  useEffect(() => { if (canvasRef.current) paintFoil(canvasRef.current); }, []);

  const request = useCallback(async () => {
    if (requested.current) return;
    requested.current = true;
    const { data, error } = await supabase.rpc("dwc_scratch_card" as any, { p_username: username, p_card_id: card.id } as any);
    if (error || !data) {
      toast.error(/could not find the function/i.test(error?.message ?? "") ? "Scratch cards are not available yet. Please try again later." : (error?.message ?? "Could not open this card. Please try again."));
      requested.current = false;
      setEnough(false);
      if (canvasRef.current) paintFoil(canvasRef.current);
      return;
    }
    const d = data as any;
    setPrize({ reward_type: d.reward_type === "gift" ? "gift" : "cashback", reward_amount: Number(d.reward_amount ?? 0) });
  }, [card.id, username]);

  useEffect(() => {
    if (!prize || !enough || revealed) return;
    setRevealed(true);
  }, [prize, enough, revealed]);

  useEffect(() => {
    if (!revealed || !prize || prize.reward_type !== "cashback") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setShown(prize.reward_amount); return; }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      setShown(prize.reward_amount * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [revealed, prize]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    return { x: (e.clientX - rect.left) * scale, y: (e.clientY - rect.top) * scale, cx: e.clientX - rect.left, cy: e.clientY - rect.top, scale };
  }

  function scratchTo(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const p = point(e);
    const from = last.current ?? p;
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#000";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 46 * p.scale;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
    last.current = { x: p.x, y: p.y };

    const now = performance.now();
    if (sparkRef.current && now - lastSpark.current > 45) {
      lastSpark.current = now;
      const dot = document.createElement("span");
      dot.className = "scratch-spark";
      dot.style.left = `${p.cx - 3 + (Math.random() * 24 - 12)}px`;
      dot.style.top = `${p.cy - 3 + (Math.random() * 24 - 12)}px`;
      dot.addEventListener("animationend", () => dot.remove());
      sparkRef.current.appendChild(dot);
      if (sparkRef.current.childElementCount > 40) sparkRef.current.firstElementChild?.remove();
    }
    if (now - lastCheck.current > 180) { lastCheck.current = now; measure(canvas); }
  }

  function measure(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 24) { total++; if ((data[i] ?? 255) < 40) clear++; }
    if (total > 0 && clear / total >= 0.5) setEnough(true);
  }

  const confetti = useMemo(() => revealed ? Array.from({ length: 44 }, (_, i) => {
    const angle = (i / 44) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 110 + Math.random() * 150;
    const colors = ["var(--color-gold)", "var(--color-primary)", "var(--color-emerald-glow)", "var(--color-foreground)"];
    return {
      id: i,
      style: {
        background: colors[i % colors.length],
        animationDelay: `${Math.random() * 0.12}s`,
        "--dx": `${Math.cos(angle) * dist}px`,
        "--dy": `${Math.sin(angle) * dist + 60}px`,
        "--rot": `${Math.random() * 720 - 360}deg`,
      } as React.CSSProperties,
    };
  }) : [], [revealed]);

  return (
    <div className="text-center">
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1 text-xs font-semibold text-gold">
        <Sparkles className="h-3.5 w-3.5" /> {revealed ? "Reward revealed" : "Your scratch card is unlocked"}
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-[18rem]">
        <div className="absolute -inset-3 rounded-[2rem] bg-gold/20 blur-2xl" aria-hidden />
        <div className="relative h-full w-full overflow-hidden rounded-3xl border border-gold/40 bg-background shadow-[0_30px_70px_-30px_rgba(0,0,0,0.9)]">
          <div className="absolute inset-0 grid place-items-center p-5" aria-live="polite">
            {!prize ? (
              <div className="text-sm text-muted-foreground">Revealing your reward…</div>
            ) : prize.reward_type === "cashback" ? (
              <div className={revealed ? "scratch-pop" : ""}>
                <div className="text-[0.65rem] uppercase tracking-[0.25em] text-muted-foreground">You won cashback</div>
                <div className="mt-2 font-display text-5xl font-extrabold text-gradient-emerald">₹{revealed ? shown.toFixed(shown === prize.reward_amount && Number.isInteger(prize.reward_amount) ? 0 : 2) : prize.reward_amount}</div>
                <div className="mt-2 text-xs text-primary">Credited to your wallet</div>
              </div>
            ) : (
              <div className={revealed ? "scratch-pop" : ""}>
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gold/15 text-gold"><Gift className="h-8 w-8" /></div>
                <div className="mt-3 font-display text-xl font-extrabold text-gold">You won a gift!</div>
                <div className="mt-1 text-xs text-muted-foreground">A real product, delivered to you</div>
              </div>
            )}
          </div>
          <canvas
            ref={canvasRef}
            aria-label="Scratch card. Rub to reveal your reward."
            className={`absolute inset-0 h-full w-full cursor-grab touch-none select-none transition-opacity duration-700 active:cursor-grabbing ${revealed ? "pointer-events-none opacity-0" : "opacity-100"}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; last.current = null; void request(); scratchTo(e); }}
            onPointerMove={(e) => { if (drawing.current) scratchTo(e); }}
            onPointerUp={(e) => { drawing.current = false; last.current = null; measure(e.currentTarget); }}
            onPointerCancel={() => { drawing.current = false; last.current = null; }}
          />
          {!revealed && <div className="scratch-sheen" aria-hidden />}
          <div ref={sparkRef} className="pointer-events-none absolute inset-0" aria-hidden />
        </div>
        {revealed && <div className="pointer-events-none absolute inset-0" aria-hidden>{confetti.map((c) => <span key={c.id} className="scratch-confetti" style={c.style} />)}</div>}
      </div>

      {!revealed ? (
        <>
          <p className="mt-5 text-sm text-muted-foreground">Rub the gold foil with your finger or mouse to reveal your reward.</p>
          <button onClick={() => { setEnough(true); void request(); }} className="btn-soft mt-3 text-xs">Reveal without scratching</button>
          {more > 0 && <div className="mt-3 text-xs text-gold">+{more} more {more === 1 ? "card" : "cards"} waiting after this one</div>}
        </>
      ) : prize?.reward_type === "cashback" ? (
        <div className="scratch-pop mt-6">
          <h2 className="font-display text-2xl font-bold"><PartyPopper className="mr-1 inline h-6 w-6 text-gold" /> Congratulations!</h2>
          <p className="mt-1 text-sm text-muted-foreground">₹{prize.reward_amount} cashback has been added to your wallet instantly.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={onDone} className="btn-premium">{more > 0 ? "Scratch next card" : "Continue"}</button>
            <Link to="/wallet" className="btn-ghost-emerald"><Wallet className="h-4 w-4" /> View wallet</Link>
          </div>
        </div>
      ) : (
        <div className="scratch-pop mt-6">
          <h2 className="font-display text-2xl font-bold"><PartyPopper className="mr-1 inline h-6 w-6 text-gold" /> Congratulations!</h2>
          <p className="mt-1 text-sm text-muted-foreground">You won a gift product. Tell us where to deliver it.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => onGift({ ...card, scratched_at: new Date().toISOString(), reward_type: "gift" })} className="btn-premium"><Gift className="h-4 w-4" /> Enter delivery address</button>
            <button onClick={onDone} className="btn-ghost-emerald">Later</button>
          </div>
        </div>
      )}
    </div>
  );
}

function GiftForm({ me, card, whatsapp, onClose }: { me: any; card: Card; whatsapp: string; onClose: () => void }) {
  const [name, setName] = useState(String(me.name ?? ""));
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [district, setDistrict] = useState(String(me.district ?? ""));
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState(String(me.phone ?? ""));
  const number = whatsapp.replace(/[^0-9]/g, "");

  function send() {
    if (!name.trim() || !address.trim() || !landmark.trim() || !district.trim() || !phone.trim()) { toast.error("Please fill in all the details"); return; }
    if (!/^\d{6}$/.test(pincode.trim())) { toast.error("Enter a valid 6-digit pincode"); return; }
    if (!number) { toast.error("Admin has not set the WhatsApp number yet. Please try again later."); return; }
    const won = card.scratched_at ? new Date(card.scratched_at).toLocaleDateString() : new Date().toLocaleDateString();
    const text = `Hello Admin, I have won a gift product from my Bonus scratch card! 🎁\n\nUser ID: ${me.username}\nName: ${name.trim()}\nWon on: ${won}\n\nDelivery address:\n${address.trim()}\nLandmark: ${landmark.trim()}\nDistrict: ${district.trim()}\nPincode: ${pincode.trim()}\nMobile: ${phone.trim()}\n\nPlease send my gift to this address.`;
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    toast.success("WhatsApp opened — tap Send to claim your gift");
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={onClose}>
      <div className="glass max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gold/15 text-gold"><Gift className="h-6 w-6" /></div>
        <h3 className="mt-3 text-center font-display text-xl font-bold">You won a product!</h3>
        <p className="mt-1 text-center text-sm text-muted-foreground">Enter your full delivery address to get your gift.</p>
        <Field label="Full name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Full address (house name / number, street, place)"><textarea rows={3} className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <Field label="Landmark"><input className={inputCls} value={landmark} onChange={(e) => setLandmark(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="District"><input className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} /></Field>
          <Field label="Pincode"><input className={inputCls} inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
        </div>
        <Field label="Mobile number"><input className={inputCls} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <button onClick={send} className="btn-premium mt-5 flex w-full items-center justify-center gap-2"><MessageCircle className="h-4 w-4" /> Get gift</button>
        <p className="mt-3 text-center text-xs text-muted-foreground">This opens WhatsApp with your details ready. Tap Send there to complete your claim.</p>
      </div>
    </div>,
    document.body,
  );
}
