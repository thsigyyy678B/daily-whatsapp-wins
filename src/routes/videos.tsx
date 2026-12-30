import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { PageShell, Spinner } from "@/components/ui-kit";
import { PlatformVideo } from "@/components/onboarding-video";
import { getSession } from "@/lib/session";
import { getPublicSettings } from "@/lib/settings-cache";
import { VIDEO_URL_SETTING, youtubeId } from "@/lib/onboarding-video";
import { PlayCircle } from "lucide-react";

export const Route = createFileRoute("/videos")({
  head: () => ({
    meta: [
      { title: "Videos — Daily WhatsApp Challenge" },
      { name: "description", content: "Watch the platform guide video again anytime: how tasks, proofs and payouts work." },
      { property: "og:title", content: "Videos — Daily WhatsApp Challenge" },
      { property: "og:description", content: "Watch the platform guide video again anytime: how tasks, proofs and payouts work." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VideosPage,
});

function VideosPage() {
  const nav = useNavigate();
  const [url, setUrl] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const s = getSession();
    if (!s || s.role !== "user") { nav({ to: "/login" }); return; }
    getPublicSettings([VIDEO_URL_SETTING]).then((rows) => {
      setUrl(String(rows.find((r) => r.key === VIDEO_URL_SETTING)?.value ?? ""));
      setReady(true);
    });
  }, [nav]);

  return (
    <PageShell>
      <SiteHeader />
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8">
        <div className="eyebrow">Videos</div>
        <h1 className="mt-3 flex items-center gap-2 font-display text-3xl font-bold"><PlayCircle className="h-7 w-7 text-primary" /> Platform guide video</h1>
        <p className="mt-2 text-sm text-muted-foreground">Watch it again anytime to recheck how tasks, proofs and payouts work.</p>
        <div className="glass mt-7 rounded-[1.75rem] p-5 sm:p-7">
          {!ready ? (
            <div className="grid aspect-video place-items-center"><Spinner /></div>
          ) : youtubeId(url) ? (
            <PlatformVideo url={url} allowSeek />
          ) : (
            <div className="grid aspect-video place-items-center px-6 text-center text-sm text-muted-foreground">No video has been added yet. Please check back soon.</div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
