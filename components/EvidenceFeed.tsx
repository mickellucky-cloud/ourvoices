"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PARTY_BY_ID, STATES, TIERS, type TierId } from "@/lib/data";
import type { EvidenceFeedItem, EvidenceFeedPayload, EvidenceKind } from "@/lib/store";
import ShareButton from "./ShareButtons";
import { StatusChip, fmt } from "./ui";

const BOT_URL = "https://t.me/Ourvotesmustcount_bot";

const TIER_LABEL: Record<TierId, string> = {
  presidential: "Presidential",
  governorship: "Governorship",
  senate: "Senate",
  reps: "House of Reps",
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

function timeAgo(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s ago";
  const m = Math.round(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.round(m / 60);
  if (h < 24) return h + "h ago";
  return Math.round(h / 24) + "d ago";
}

function EvidenceStatusBadge({ status }: { status: EvidenceFeedItem["consensusStatus"] }) {
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/30">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Pending 2nd witness
      </span>
    );
  }
  return <StatusChip status={status} small />;
}

function EvidenceCard({
  item,
  now,
  onInspectPU,
  onOpenLightbox,
}: {
  item: EvidenceFeedItem;
  now: number;
  onInspectPU?: (puCode: string, tier: TierId) => void;
  onOpenLightbox: (item: EvidenceFeedItem) => void;
}) {
  const photoSrc = item.photoUrl || item.photoThumb;
  const videoSrc = item.videoUrl;
  const posterSrc = item.videoThumb || item.photoThumb || undefined;

  return (
    <article className="flex flex-col overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#111827] transition hover:border-white/[0.16]">
      {/* Media Header */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1a]">
        {item.hasVideo && videoSrc ? (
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
            className="group relative block h-full w-full text-left focus:outline-none"
            aria-label={"Open EC8A photo for " + item.puName}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoSrc}
              alt={"Form EC8A evidence · " + item.puName}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-1 text-[10.5px] font-semibold text-white backdrop-blur-md">
              Tap to enlarge
            </span>
          </button>
        ) : item.videoThumb ? (
          <button
            type="button"
            onClick={() => onOpenLightbox(item)}
            className="group relative block h-full w-full text-left focus:outline-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.videoThumb} alt={"Video evidence · " + item.puName} className="h-full w-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/30">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[#0a0f1a] shadow-lg">
                ▶
              </span>
            </span>
          </button>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.12),transparent_70%)] px-4 text-center">
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-slate-200">
              {item.hasVideo ? "Announcement Video Verified" : "Form EC8A Photo Verified"}
            </span>
            <span className="text-[11px] text-slate-500">Cryptographic proof logged on submission</span>
          </div>
        )}

        {/* Top-left media type badge */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {item.hasVideo && (
            <span className="rounded-full bg-black/75 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-300 backdrop-blur-md ring-1 ring-white/15">
              Video{item.videoSeconds ? " · " + Math.round(item.videoSeconds) + "s" : ""}
            </span>
          )}
          {item.hasPhoto && (
            <span className="rounded-full bg-black/75 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-300 backdrop-blur-md ring-1 ring-white/15">
              EC8A Sheet
            </span>
          )}
        </div>

        {/* Top-right consensus badge with dark frosted pill for crisp contrast over white EC8A sheets */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-[#090d16]/90 p-0.5 shadow-md backdrop-blur-md">
          <EvidenceStatusBadge status={item.consensusStatus} />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-bold text-white" title={item.puName}>
              {item.puName}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] text-slate-400">
              {item.lga}, {item.stateName}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-semibold text-slate-300">
            {TIER_LABEL[item.tier]}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10.5px] text-slate-500">
          <span>PU {item.puCode}</span>
          <span>·</span>
          <span>{timeAgo(item.createdAt, now)} ({watClock(item.createdAt)})</span>
          <span>·</span>
          <span className="text-slate-400">{item.citizenTag}</span>
        </div>

        {/* Evidence verification badges */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {item.hasVideo && (
            <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-medium text-sky-300 ring-1 ring-inset ring-sky-500/25">
              Video
            </span>
          )}
          {item.hasPhoto && (
            <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300 ring-1 ring-inset ring-emerald-500/25">
              EC8A
            </span>
          )}
          {item.gpsMatch && (
            <span className="rounded-md bg-teal-500/10 px-2 py-0.5 text-[10.5px] font-medium text-teal-300 ring-1 ring-inset ring-teal-500/25">
              GPS ≤500m
            </span>
          )}
          {item.telegramVerified && (
            <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-[10.5px] font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/25">
              Telegram-verified
            </span>
          )}
        </div>

        {/* OCR Mismatch flag */}
        {item.ocrMismatch && (
          <div className="mt-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-[11px] text-amber-200">
            <p className="font-semibold text-amber-300">EC8A OCR Mismatch Flag</p>
            {item.ocrMismatches.length > 0 && (
              <p className="mt-0.5 text-amber-200/90">
                {item.ocrMismatches
                  .slice(0, 2)
                  .map((m) => m.party + ": typed " + m.submitted + " vs sheet " + m.ocr)
                  .join(" · ")}
              </p>
            )}
          </div>
        )}

        {/* Top votes reported in this submission */}
        {item.topVotes.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
            {item.topVotes.map((tv) => (
              <span
                key={tv.party}
                className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-2 py-0.5 text-[11px] tabular-nums text-slate-200"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PARTY_BY_ID[tv.party]?.color ?? "#94a3b8" }} />
                <span className="font-semibold">{tv.party}</span>
                <span className="text-slate-400">{fmt(tv.votes)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          {onInspectPU ? (
            <button
              type="button"
              onClick={() => onInspectPU(item.puCode, item.tier)}
              className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-200 transition hover:bg-white/[0.12] hover:text-white"
            >
              Inspect PU →
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">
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
  const [kind, setKind] = useState<EvidenceKind>("all");
  const [localState, setLocalState] = useState<string>(stateCode ?? "");
  const [usePortalState, setUsePortalState] = useState<boolean>(true);
  const [lga, setLga] = useState<string>("");
  const [localTier, setLocalTier] = useState<string>(tier ?? "");
  const [payload, setPayload] = useState<EvidenceFeedPayload | null>(null);
  const [items, setItems] = useState<EvidenceFeedItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [lightbox, setLightbox] = useState<EvidenceFeedItem | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const activeState = fullPage ? localState || null : usePortalState ? stateCode ?? null : null;
  const activeTier = fullPage ? ((localTier || null) as TierId | null) : null;
  const pageLimit = fullPage ? 18 : 6;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const fetchFeed = useCallback(
    async (before: number | null = null, append = false) => {
      const q = new URLSearchParams({ limit: String(pageLimit), kind });
      if (activeState) q.set("state", activeState);
      if (fullPage && lga.trim()) q.set("lga", lga.trim());
      if (activeTier) q.set("tier", activeTier);
      if (before !== null) q.set("before", String(before));
      try {
        const res = await fetch("/api/evidence?" + q.toString(), { cache: "no-store" });
        if (!res.ok) return;
        const d = (await res.json()) as EvidenceFeedPayload;
        setPayload(d);
        setItems((prev) => {
          if (!append) return d.items;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...d.items.filter((x) => !seen.has(x.id))];
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [pageLimit, kind, activeState, fullPage, lga, activeTier],
  );

  useEffect(() => {
    setLoading(true);
    fetchFeed(null, false);
    const id = setInterval(() => fetchFeed(null, false), 15_000);
    return () => clearInterval(id);
  }, [fetchFeed]);

  const counts = payload?.counts ?? { total: 0, video: 0, photo: 0, disputed: 0 };
  const chips: { id: EvidenceKind; label: string; count: number }[] = [
    { id: "all", label: "All", count: counts.total },
    { id: "video", label: "Videos", count: counts.video },
    { id: "photo", label: "EC8A sheets", count: counts.photo },
    { id: "disputed", label: "Disputed", count: counts.disputed },
  ];

  return (
    <section className={fullPage ? "" : "rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-6"}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-rose-500 live-dot" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-400">
              Live public feed · refreshes every 15s
            </p>
          </div>
          <h2 className={"mt-0.5 font-bold tracking-tight text-white " + (fullPage ? "text-[26px] sm:text-[32px]" : "text-[20px] sm:text-[24px]")}>
            Live evidence from polling units
          </h2>
        </div>

        {!fullPage && (
          <Link
            href="/evidence"
            className="rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-white/[0.1]"
          >
            Open full feed →
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => {
            const on = kind === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setKind(c.id)}
                className={
                  "rounded-full px-3 py-1.5 text-[12px] font-semibold transition " +
                  (on
                    ? "bg-white text-[#0b101b]"
                    : "border border-white/[0.1] bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white")
                }
              >
                {c.label}
                <span className={"ml-1.5 tabular-nums " + (on ? "text-slate-600" : "text-slate-500")}>
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Inline state scope toggle (portal) OR full filters (dedicated /evidence page) */}
        {!fullPage && stateCode && (
          <button
            type="button"
            onClick={() => setUsePortalState((v) => !v)}
            className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-[11.5px] font-medium text-slate-300 hover:text-white"
          >
            {usePortalState ? "Showing: " + (STATES.find((s) => s.code === stateCode)?.name ?? stateCode) + " · Switch to All Nigeria" : "Showing: All Nigeria · Filter by " + stateCode}
          </button>
        )}

        {fullPage && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={localState}
              onChange={(e) => setLocalState(e.target.value)}
              aria-label="Filter by state"
              className="rounded-xl border border-white/[0.12] bg-[#131b2b] px-3 py-1.5 text-[12.5px] text-white outline-none focus:border-white/30"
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
              className="w-36 rounded-xl border border-white/[0.12] bg-[#131b2b] px-3 py-1.5 text-[12.5px] text-white placeholder-slate-500 outline-none focus:border-white/30"
            />
            <select
              value={localTier}
              onChange={(e) => setLocalTier(e.target.value)}
              aria-label="Filter by election tier"
              className="rounded-xl border border-white/[0.12] bg-[#131b2b] px-3 py-1.5 text-[12.5px] text-white outline-none focus:border-white/30"
            >
              <option value="">All tiers</option>
              {TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Feed Grid or Honest Empty State */}
      {loading && items.length === 0 ? (
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-[18px] bg-white/[0.03]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-[18px] border border-dashed border-white/[0.12] bg-white/[0.02] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-slate-300 ring-1 ring-white/[0.1]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </div>
          <p className="mt-3.5 max-w-md text-[15px] font-semibold text-white">
            No evidence uploaded yet
          </p>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-slate-400">
            Evidence appears here the moment citizens submit 10-second announcement videos and Form EC8A photos from their polling units.
          </p>
          <a
            href={BOT_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-[12.5px] font-semibold text-[#06130d] transition hover:bg-emerald-400"
          >
            Report from your polling unit
          </a>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <EvidenceCard
                key={item.id}
                item={item}
                now={now}
                onInspectPU={onInspectPU}
                onOpenLightbox={setLightbox}
              />
            ))}
          </div>

          {fullPage && payload?.hasMore && payload.nextBefore !== null && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  setLoadingMore(true);
                  fetchFeed(payload.nextBefore, true);
                }}
                className="rounded-full border border-white/[0.14] bg-white/[0.05] px-5 py-2 text-[13px] font-semibold text-white transition hover:bg-white/[0.1] disabled:opacity-50"
              >
                {loadingMore ? "Loading..." : "Load older evidence"}
              </button>
            </div>
          )}
        </>
      )}

      {/* Fullscreen Lightbox for EC8A photos */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Evidence image preview"
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[22px] border border-white/15 bg-[#0e1420] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-white">{lightbox.puName}</p>
                <p className="truncate font-mono text-[11px] text-slate-400">
                  PU {lightbox.puCode} · {lightbox.lga}, {lightbox.stateName} · {watClock(lightbox.createdAt)} · {lightbox.citizenTag}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-slate-200 hover:bg-white/[0.16]"
                aria-label="Close lightbox"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.photoUrl || lightbox.photoThumb || lightbox.videoThumb || ""}
                alt={"Form EC8A · " + lightbox.puName}
                className="max-h-[72vh] w-auto rounded-lg object-contain"
              />
            </div>
            {lightbox.ocrMismatch && lightbox.ocrMismatches.length > 0 && (
              <div className="border-t border-amber-400/25 bg-amber-400/10 px-4 py-2.5 text-[12px] text-amber-200">
                <strong className="text-amber-300">EC8A OCR Mismatch:</strong>{" "}
                {lightbox.ocrMismatches.map((m) => m.party + " (typed " + m.submitted + " vs sheet " + m.ocr + ")").join(" · ")}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
