"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Video, X } from "lucide-react";
import { PARTY_BY_ID, STATES, TIERS, type TierId } from "@/lib/data";
import { aggregateEvidenceFeed } from "@/lib/aggregate";
import type { EvidenceFeedItem, EvidenceKind } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import ShareButton from "./ShareButtons";
import { StatusChip, fmt } from "./ui";
import { Button } from "./ui/button";

const TIER_LABEL: Record<TierId, string> = {
  presidential: "Presidential",
  governorship: "Governorship",
  senate: "Senate",
  reps: "House of Reps",
  assembly: "State Assembly",
  councillorship: "Councillorship",
};

function watClock(ts: number): string {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(ts)) + " WAT"
    );
  } catch {
    return "";
  }
}

function timeAgo(ts: number, now: number | null): string {
  if (now === null) return "";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s ago";
  const m = Math.round(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.round(m / 60);
  if (h < 24) return h + "h ago";
  return Math.round(h / 24) + "d ago";
}

function EvidenceCard({
  item,
  now,
  liteMode,
  onInspectPU,
  onOpenLightbox,
}: {
  item: EvidenceFeedItem;
  now: number | null;
  liteMode: boolean;
  onInspectPU?: (puCode: string, tier: TierId) => void;
  onOpenLightbox: (item: EvidenceFeedItem) => void;
}) {
  const [loadedInLite, setLoadedInLite] = useState(false);
  const photoSrc = item.photoUrl || item.photoThumb;
  const videoSrc = item.videoUrl;
  const posterSrc = item.videoThumb || item.photoThumb || undefined;
  const skipMedia = liteMode && !loadedInLite;

  const evidenceTags = [
    item.hasVideo ? `Video${item.videoSeconds ? " " + Math.round(item.videoSeconds) + "s" : ""}` : null,
    item.hasPhoto ? "EC8A" : null,
    item.gpsMatch ? "GPS ≤500m" : null,
    item.telegramVerified ? "Verified bot" : null,
  ].filter(Boolean) as string[];

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-border bg-background/50 transition-colors hover:border-foreground/25">
      {/* Media frame */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted/40">
        {skipMedia && (videoSrc || photoSrc || item.videoThumb) ? (
          <button
            type="button"
            onClick={() => setLoadedInLite(true)}
            className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 px-4 text-center transition-colors hover:bg-accent/50"
          >
            <span className="text-[12px] font-semibold text-info">
              Lite Mode · Tap to load {item.hasVideo ? "video" : "EC8A photo"}
            </span>
            <span className="font-mono text-[10.5px] text-muted-foreground">PU {item.puCode}</span>
          </button>
        ) : item.hasVideo && videoSrc ? (
          <video
            src={videoSrc}
            poster={posterSrc}
            controls
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        ) : photoSrc ? (
          <button
            type="button"
            onClick={() => onOpenLightbox(item)}
            className="group relative block h-full w-full cursor-pointer text-left focus:outline-none"
            aria-label={"Open EC8A photo for " + item.puName}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoSrc}
              alt={"Form EC8A evidence · " + item.puName}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute bottom-2 right-2 rounded-sm bg-black/75 px-2 py-0.5 text-[10.5px] font-medium text-white">
              Enlarge
            </span>
          </button>
        ) : item.videoThumb ? (
          <button
            type="button"
            onClick={() => onOpenLightbox(item)}
            className="group relative block h-full w-full cursor-pointer text-left focus:outline-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.videoThumb} alt={"Video evidence · " + item.puName} className="h-full w-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/35">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-background/90 text-foreground">
                ▶
              </span>
            </span>
          </button>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center">
            <span className="text-[12px] font-medium text-foreground">
              {item.hasVideo ? "Announcement video logged" : "Form EC8A photo logged"}
            </span>
            <span className="text-[11px] text-muted-foreground">SHA-256 hash recorded on submission</span>
          </div>
        )}

        {/* Top-right compact status tag for crisp contrast over bright photos */}
        <div className="pointer-events-none absolute right-2 top-2 rounded-sm bg-background/90 px-2 py-0.5 backdrop-blur-sm">
          <StatusChip status={item.consensusStatus} small />
        </div>
      </div>

      {/* Body — zero pill scatter, clean typographic metadata joined by · */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-foreground" title={item.puName}>
              {item.puName}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
              {item.lga}, {item.stateName} · {TIER_LABEL[item.tier]}
            </p>
          </div>
        </div>

        <p className="mt-1.5 font-mono text-[10.5px] tabular-nums text-muted-foreground">
          {item.puCode}
          {now !== null ? ` · ${timeAgo(item.createdAt, now)}` : ""}
          {" · "}
          {watClock(item.createdAt)}
          {" · "}
          {item.citizenTag}
        </p>

        {evidenceTags.length > 0 && (
          <p className="mt-2 text-[11px] font-medium text-foreground/80">
            {evidenceTags.join(" · ")}
          </p>
        )}

        {item.ocrMismatch && (
          <div className="mt-2.5 rounded-md border border-warning/35 bg-warning/10 px-2.5 py-2 text-[11px] text-amber-200">
            <p className="font-semibold text-amber-300">EC8A OCR Mismatch</p>
            {item.ocrMismatches.length > 0 && (
              <p className="mt-0.5 font-mono tabular-nums text-amber-100/90">
                {item.ocrMismatches
                  .slice(0, 2)
                  .map((m) => `${m.party}: ${m.submitted} vs ${m.ocr}`)
                  .join(" · ")}
              </p>
            )}
          </div>
        )}

        {item.topVotes.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/80 pt-2.5 text-[11.5px]">
            {item.topVotes.map((tv) => (
              <span key={tv.party} className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: PARTY_BY_ID[tv.party]?.color ?? "#94a3b8" }} />
                <span className="font-semibold text-foreground">{tv.party}</span>
                <span className="font-mono text-muted-foreground">{fmt(tv.votes)}</span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          {onInspectPU ? (
            <button
              type="button"
              onClick={() => onInspectPU(item.puCode, item.tier)}
              className="cursor-pointer text-[12px] font-semibold text-info transition-colors hover:text-sky-200"
            >
              Inspect PU →
            </button>
          ) : (
            <span className="font-mono text-[11px] text-muted-foreground">
              {item.totalSubmissions} report{item.totalSubmissions === 1 ? "" : "s"}
            </span>
          )}
          <ShareButton scope="pu" id={item.puCode} tier={item.tier} title={item.puName + " · EC8A evidence"} up />
        </div>
      </div>
    </article>
  );
}

export default function EvidenceFeed({
  stateCode,
  tier,
  fullPage = false,
  onInspectPU,
}: {
  stateCode?: string | null;
  tier?: TierId | null;
  fullPage?: boolean;
  onInspectPU?: (puCode: string, tier: TierId) => void;
}) {
  const { submissions, demoMode, liteMode, lang } = useLiveData();
  const labels = t(lang);
  const [kind, setKind] = useState<EvidenceKind>("all");
  const [localState, setLocalState] = useState<string>(stateCode ?? "");
  const [usePortalState, setUsePortalState] = useState<boolean>(true);
  const [lga, setLga] = useState<string>("");
  const [localTier, setLocalTier] = useState<string>(tier ?? "");
  const [visibleLimit, setVisibleLimit] = useState<number>(fullPage ? 18 : 6);
  const [lightbox, setLightbox] = useState<EvidenceFeedItem | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const activeState = fullPage ? localState || null : usePortalState ? stateCode ?? null : null;
  const activeTier = fullPage ? ((localTier || null) as TierId | null) : null;

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const payload = useMemo(
    () =>
      aggregateEvidenceFeed(submissions, {
        limit: visibleLimit,
        kind,
        state: activeState,
        lga: fullPage && lga.trim() ? lga.trim() : null,
        tier: activeTier,
      }),
    [submissions, visibleLimit, kind, activeState, fullPage, lga, activeTier],
  );

  const items = payload.items;
  const counts = payload.counts;
  const chips: { id: EvidenceKind; label: string; count: number }[] = [
    { id: "all", label: "All", count: counts.total },
    { id: "video", label: "Videos", count: counts.video },
    { id: "photo", label: "EC8A sheets", count: counts.photo },
    { id: "disputed", label: "Disputed", count: counts.disputed },
  ];

  return (
    <section className={fullPage ? "" : "rounded-lg border border-border bg-card p-4 sm:p-5"}>
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3.5">
        <div>
          <p className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            <span className={cn("h-1.5 w-1.5 rounded-full", demoMode ? "bg-info" : "bg-verified")} />
            <span className={demoMode ? "text-info" : "text-emerald-300"}>
              {demoMode ? "Demo preview stream" : "Real-time evidence stream"}
            </span>
          </p>
          <h2 className={cn("mt-0.5 font-bold tracking-tight text-foreground", fullPage ? "text-[24px] sm:text-[28px]" : "text-[17px] sm:text-[19px]")}>
            {labels.liveEvidenceTitle}
          </h2>
        </div>

        {!fullPage && (
          <Button variant="outline" size="sm" asChild>
            <Link href="/evidence">{labels.openFullFeed}</Link>
          </Button>
        )}
      </div>

      {/* Filters (underline tabs + clean slate selects) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 border-b border-border">
          {chips.map((c) => {
            const on = kind === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setKind(c.id)}
                className={cn(
                  "cursor-pointer border-b-2 px-3 py-2 text-[12.5px] font-medium transition-colors",
                  on
                    ? c.id === "disputed"
                      ? "border-destructive text-foreground"
                      : "border-info text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {c.label}
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">{c.count}</span>
              </button>
            );
          })}
        </div>

        {!fullPage && stateCode && (
          <button
            type="button"
            onClick={() => setUsePortalState((v) => !v)}
            className="cursor-pointer text-[12px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {usePortalState
              ? `Filtered: ${STATES.find((s) => s.code === stateCode)?.name ?? stateCode} · Show all`
              : `Showing All · Filter ${stateCode}`}
          </button>
        )}

        {fullPage && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={localState}
              onChange={(e) => setLocalState(e.target.value)}
              aria-label="Filter by state"
              className="h-8 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground outline-none focus:border-info"
            >
              <option value="">All 36 states + FCT</option>
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              value={lga}
              onChange={(e) => setLga(e.target.value)}
              placeholder="Filter LGA..."
              className="h-8 w-36 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground placeholder:text-muted-foreground outline-none focus:border-info"
            />
            <select
              value={localTier}
              onChange={(e) => setLocalTier(e.target.value)}
              aria-label="Filter by election tier"
              className="h-8 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground outline-none focus:border-info"
            >
              <option value="">All tiers</option>
              {TIERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Grid or empty state */}
      {items.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-md border border-dashed border-border bg-background/40 px-6 py-12 text-center">
          <Video className="h-7 w-7 text-muted-foreground" />
          <p className="mt-3 max-w-md text-[14.5px] font-semibold text-foreground">{labels.noEvidenceYet}</p>
          <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
            Evidence appears here in real time the moment citizens submit announcement videos and Form EC8A photos from their polling units.
          </p>
          <Button variant="outline" size="sm" asChild className="mt-4">
            <Link href="/miniapp">{labels.reportFull}</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <EvidenceCard
                key={item.id}
                item={item}
                now={now}
                liteMode={liteMode}
                onInspectPU={onInspectPU}
                onOpenLightbox={setLightbox}
              />
            ))}
          </div>

          {fullPage && payload.hasMore && (
            <div className="mt-6 flex justify-center">
              <Button variant="outline" onClick={() => setVisibleLimit((n) => n + 18)}>
                Load more evidence
              </Button>
            </div>
          )}
        </>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Evidence image preview"
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-foreground">{lightbox.puName}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  PU {lightbox.puCode} · {lightbox.lga}, {lightbox.stateName} · {watClock(lightbox.createdAt)} · {lightbox.citizenTag}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => setLightbox(null)} aria-label="Close lightbox">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.photoUrl || lightbox.photoThumb || lightbox.videoThumb || ""}
                alt={"Form EC8A · " + lightbox.puName}
                className="max-h-[72vh] w-auto rounded-md object-contain"
              />
            </div>
            {lightbox.ocrMismatch && lightbox.ocrMismatches.length > 0 && (
              <div className="border-t border-warning/30 bg-warning/10 px-4 py-2.5 text-[12px] text-amber-200">
                <strong className="text-amber-300">EC8A OCR Mismatch:</strong>{" "}
                {lightbox.ocrMismatches.map((m) => `${m.party} (typed ${m.submitted} vs sheet ${m.ocr})`).join(" · ")}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
