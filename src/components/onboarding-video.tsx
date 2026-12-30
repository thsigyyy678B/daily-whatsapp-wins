import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Spinner } from "@/components/ui-kit";
import { videoUnlockSeconds, youtubeId } from "@/lib/onboarding-video";

type YTPlayer = {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; getDuration(): number; getIframe(): HTMLIFrameElement; destroy(): void;
};
type Status = "loading" | "ready" | "playing" | "buffering" | "paused" | "ended" | "error";

let apiPromise: Promise<any> | null = null;
function loadYouTubeApi(): Promise<any> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const w = window as any;
    if (w.YT?.Player) { resolve(w.YT); return; }
    const previous = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { previous?.(); resolve(w.YT); };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => { apiPromise = null; reject(new Error("Video player could not load")); };
    document.head.appendChild(script);
  });
  return apiPromise;
}

function clock(total: number) {
  const t = Math.max(0, Math.floor(total));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * Plays a YouTube video inside the platform only. YouTube's own controls are off and a
 * shield covers the player, so the title, logo and suggested videos can never be clicked.
 * Real playing time is counted quietly; onUnlock fires once 95% of the required time is watched.
 */
export function PlatformVideo({ url, adminSeconds, allowSeek = false, onUnlock }: {
  url: string; adminSeconds?: number; allowSeek?: boolean; onUnlock?: () => void;
}) {
  const id = youtubeId(url);
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const watched = useRef(0);
  const unlocked = useRef(false);
  const unlockCb = useRef(onUnlock);
  unlockCb.current = onUnlock;
  const [status, setStatus] = useState<Status>("loading");
  const [started, setStarted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);

  useEffect(() => {
    const host = holder.current;
    if (!id || !host) return;
    let cancelled = false;
    setStatus("loading");
    setStarted(false);
    watched.current = 0;
    unlocked.current = false;
    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      const mount = document.createElement("div");
      host.appendChild(mount);
      player.current = new YT.Player(mount, {
        host: "https://www.youtube-nocookie.com",
        videoId: id,
        width: "100%",
        height: "100%",
        playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: window.location.origin },
        events: {
          onReady: (e: any) => {
            if (cancelled) return;
            try { e.target.getIframe().tabIndex = -1; } catch { /* ignore */ }
            setDuration(Number(e.target.getDuration()) || 0);
            setStatus("ready");
          },
          onStateChange: (e: any) => {
            if (cancelled) return;
            const d = Number(e.target.getDuration()) || 0;
            if (d > 0) setDuration(d);
            if (e.data === 1) { setStarted(true); setStatus("playing"); }
            else if (e.data === 2) setStatus("paused");
            else if (e.data === 0) setStatus("ended");
            else if (e.data === 3) setStatus("buffering");
          },
          onError: () => { if (!cancelled) setStatus("error"); },
        },
      }) as YTPlayer;
    }).catch(() => { if (!cancelled) setStatus("error"); });
    return () => {
      cancelled = true;
      try { player.current?.destroy(); } catch { /* ignore */ }
      player.current = null;
      host.innerHTML = "";
    };
  }, [id]);

  // Count only real playing time; a sleeping tab cannot add a big jump.
  useEffect(() => {
    if (status !== "playing") return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      watched.current += Math.min(now - last, 1500) / 1000;
      last = now;
      const need = videoUnlockSeconds(adminSeconds, duration);
      if (!unlocked.current && need !== null && watched.current >= need) {
        unlocked.current = true;
        unlockCb.current?.();
      }
      if (allowSeek) setPosition(Number(player.current?.getCurrentTime()) || 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [status, adminSeconds, duration, allowSeek]);

  const play = useCallback(() => { try { player.current?.playVideo(); } catch { /* ignore */ } }, []);
  const pause = useCallback(() => { try { player.current?.pauseVideo(); } catch { /* ignore */ } }, []);
  const seek = useCallback((to: number) => {
    try {
      const p = player.current;
      if (!p) return;
      const target = Math.max(0, Math.min(to, Math.max(0, (Number(p.getDuration()) || 0) - 1)));
      p.seekTo(target, true);
      setPosition(target);
    } catch { /* ignore */ }
  }, []);

  if (!id) {
    return <div className="grid aspect-video w-full place-items-center rounded-2xl border border-border bg-background/40 px-6 text-center text-sm text-muted-foreground">The video has not been added by the administrator yet.</div>;
  }

  const stopped = status === "paused" || status === "ended";
  const active = status === "playing" || status === "buffering";
  // Covered from the first moment anything happens in the player, even before playback is confirmed.
  const covered = started || status === "buffering" || stopped;

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-background" onContextMenu={(e) => e.preventDefault()}>
        <div ref={holder} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />

        {status === "loading" && <div className="absolute inset-0 grid place-items-center bg-background/80"><Spinner /></div>}

        {status === "error" && (
          <div className="absolute inset-0 grid place-items-center bg-background/95 px-6 text-center">
            <div>
              <AlertTriangle className="mx-auto h-6 w-6 text-destructive" />
              <p className="mt-2 text-sm text-muted-foreground">The video could not be loaded. Check your internet connection and try again.</p>
              <button type="button" className="btn-soft mt-3" onClick={() => window.location.reload()}>Reload</button>
            </div>
          </div>
        )}

        {/* Before the first play only the middle play button can be touched; the title and links stay covered. */}
        {status === "ready" && !started && (
          <>
            <button type="button" aria-label="Play video" onClick={play} className="absolute inset-x-0 top-0 h-[30%] cursor-pointer" />
            <button type="button" aria-label="Play video" onClick={play} className="absolute inset-x-0 bottom-0 h-[30%] cursor-pointer" />
            <button type="button" aria-label="Play video" onClick={play} className="absolute left-0 top-[30%] h-[40%] w-[33%] cursor-pointer" />
            <button type="button" aria-label="Play video" onClick={play} className="absolute right-0 top-[30%] h-[40%] w-[33%] cursor-pointer" />
          </>
        )}

        {/* Once playing, the whole player is covered: nothing inside it can be clicked. */}
        {covered && (
          <button type="button" aria-label={active ? "Pause video" : "Continue video"} onClick={active ? pause : play}
            className={`absolute inset-0 grid place-items-center ${stopped ? "bg-background/95" : ""}`}>
            {stopped && (
              <span className="flex flex-col items-center gap-3">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="h-7 w-7" /></span>
                <span className="text-sm font-semibold">{status === "ended" ? "Video finished — tap to watch again" : "Paused — tap to continue"}</span>
              </span>
            )}
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {active ? (
          <button type="button" className="btn-soft" onClick={pause}><Pause className="h-4 w-4" /> Pause</button>
        ) : (
          <button type="button" className="btn-premium" disabled={status === "loading" || status === "error"} onClick={play}><Play className="h-4 w-4" /> {started ? "Continue" : "Play video"}</button>
        )}
        {allowSeek && started && (
          <>
            <button type="button" className="btn-soft" onClick={() => seek(position - 10)}><SkipBack className="h-4 w-4" /> 10s</button>
            <button type="button" className="btn-soft" onClick={() => seek(position + 10)}>10s <SkipForward className="h-4 w-4" /></button>
            <button type="button" className="btn-soft" onClick={() => { seek(0); play(); }}><RotateCcw className="h-4 w-4" /> Restart</button>
            <span className="ml-auto font-mono text-xs text-muted-foreground">{clock(position)} / {clock(duration)}</span>
          </>
        )}
        {!started && status === "ready" && <span className="text-xs text-muted-foreground">Tap the play button in the middle of the video to start.</span>}
      </div>
      {allowSeek && started && duration > 0 && (
        <input type="range" aria-label="Video position" min={0} max={Math.floor(duration)} value={Math.floor(position)} onChange={(e) => seek(Number(e.target.value))} className="mt-3 w-full accent-primary" />
      )}
    </div>
  );
}

/** Signup step: the account can be created only after the video is watched and the box is ticked. */
export function VideoGate({ eyebrow, url, adminSeconds, onBack, onNext, nextLabel, busy }: {
  eyebrow: string; url: string; adminSeconds: number; onBack: () => void; onNext: () => void; nextLabel: string; busy?: boolean;
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [checked, setChecked] = useState(false);
  return (
    <>
      <div className="eyebrow">{eyebrow}</div>
      <h1 className="mt-3 font-display text-3xl font-bold">Watch the platform video</h1>
      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div>
          <div className="font-bold uppercase tracking-wide">You must watch the full video in one stretch to get access</div>
          <p className="mt-1.5 leading-6 text-muted-foreground">
            This video explains exactly how tasks, proofs and payouts work on this platform. Earners who skip it make mistakes and
            get their tasks rejected. Do not close, refresh or leave this page while it plays — the video will start again from
            the beginning. The confirmation box below opens only after you finish watching.
          </p>
        </div>
      </div>
      <div className="mt-6"><PlatformVideo url={url} adminSeconds={adminSeconds} onUnlock={() => setUnlocked(true)} /></div>
      <label className={`mt-6 flex items-start gap-3 rounded-2xl border border-border bg-background/40 p-4 text-sm transition ${unlocked ? "cursor-pointer hover:border-primary/30" : "cursor-not-allowed opacity-60"}`}>
        <input type="checkbox" disabled={!unlocked} checked={checked} onChange={(e) => setChecked(e.target.checked)} className="check-premium mt-0.5" />
        <span className="text-muted-foreground">
          I have watched the full video and I agree to follow all the platform rules and conditions explained in it.
          {!unlocked && <span className="mt-1 block text-xs">This box unlocks after you finish watching the video.</span>}
        </span>
      </label>
      <div className="mt-8 flex flex-wrap justify-between gap-3">
        <button className="btn-soft" onClick={onBack}>Back</button>
        <button className="btn-premium px-7 py-3" disabled={!unlocked || !checked || busy} onClick={onNext}>
          {busy && <Spinner />} {nextLabel}
        </button>
      </div>
    </>
  );
}
