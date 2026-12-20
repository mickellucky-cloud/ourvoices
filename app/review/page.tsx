"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FilePlus2, ScanSearch, Search, ShieldAlert, X } from "lucide-react";
import { STATES, TIERS, titleCase, type TierId } from "@/lib/data";
import { aggregateReviewData, type ReviewDisputeItem, type ReviewOcrItem } from "@/lib/aggregate";
import { cn } from "@/lib/utils";
import { useLiveData } from "@/components/LiveDataProvider";
import { NewsroomHeader } from "@/components/NewsroomHeader";
import PUDrawer from "@/components/PUDrawer";
import { PartyBadge, StatusChip, fmt } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ReviewTab = "all" | "disputed" | "ocr";

function formatWat(ts: number): string {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(ts)) + " WAT"
    );
  } catch {
    return "";
  }
}

function DisputeCard({
  item,
  liteMode,
  onInspect,
}: {
  item: ReviewDisputeItem;
  liteMode: boolean;
  onInspect: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const leadEntries = Object.entries(item.leadingVotes ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4);

  return (
    <article className="rounded-lg border border-destructive/35 bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <StatusChip status={item.status} small boxed />
            <span className="text-muted-foreground">
              {TIERS.find((t) => t.id === item.tier)?.label ?? item.tier}
            </span>
            {item.ocrMismatchCount > 0 && (
              <>
                <span className="text-border">·</span>
                <span className="font-semibold text-amber-300">
                  {item.ocrMismatchCount} OCR mismatch{item.ocrMismatchCount === 1 ? "" : "es"}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-2 text-[15.5px] font-bold text-foreground">{item.puName}</h3>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {item.puCode} · {titleCase(item.ward)}, {titleCase(item.lga)}, {item.stateName} · {formatWat(item.latestAt)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="xs" onClick={onInspect}>
            Inspect PU
          </Button>
          <Button variant="outline" size="xs" asChild>
            <Link href={"/miniapp?pu=" + encodeURIComponent(item.puCode)}>
              <FilePlus2 className="h-3.5 w-3.5 text-verified" />
              Corroborate
            </Link>
          </Button>
        </div>
      </div>

      <p className="mt-2.5 text-[12.5px] leading-relaxed text-rose-100/90">{item.reason}</p>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_160px]">
        <div className="rounded-md border border-verified/25 bg-verified/[0.05] p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wide text-emerald-300">Leading cluster</span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {item.matchingEvidence} proof{item.matchingEvidence === 1 ? "" : "s"} · wt {item.leadingWeight}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1.5">
            {leadEntries.map(([party, votes]) => (
              <span key={party} className="inline-flex items-center gap-1.5 text-[12px] font-mono tabular-nums text-foreground">
                <PartyBadge id={party} small />
                <strong>{fmt(votes)}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-destructive/30 bg-destructive/[0.06] p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wide text-rose-300">Conflicting cluster</span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {item.rivals[0]?.evidenceCount ?? 0} proof{(item.rivals[0]?.evidenceCount ?? 0) === 1 ? "" : "s"} · wt{" "}
              {item.rivals[0]?.weight ?? 0}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1.5">
            {item.rivals[0] ? (
              Object.entries(item.rivals[0].votes)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([party, votes]) => (
                  <span key={party} className="inline-flex items-center gap-1.5 text-[12px] font-mono tabular-nums text-rose-100">
                    <PartyBadge id={party} small />
                    <strong>{fmt(votes)}</strong>
                  </span>
                ))
            ) : (
              <span className="text-[12px] text-muted-foreground">No rival breakdown</span>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-border bg-muted/40">
          {liteMode && !loaded && item.sampleThumb ? (
            <button
              type="button"
              onClick={() => setLoaded(true)}
              className="flex h-full min-h-[84px] w-full cursor-pointer items-center justify-center px-3 text-center text-[11px] font-semibold text-info hover:bg-accent/50"
            >
              Lite Mode · Load
            </button>
          ) : item.sampleThumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.sampleThumb} alt={"Evidence for " + item.puName} className="h-full min-h-[84px] w-full object-cover" />
          ) : (
            <div className="flex h-full min-h-[84px] items-center justify-center px-3 text-center text-[11px] text-muted-foreground">
              No preview sheet
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function OcrFlagCard({
  item,
  liteMode,
  onInspect,
  onPreview,
}: {
  item: ReviewOcrItem;
  liteMode: boolean;
  onInspect: () => void;
  onPreview: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <article className="rounded-lg border border-warning/35 bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <Badge variant="pending">
              <ScanSearch className="h-3 w-3" />
              OCR Mismatch
            </Badge>
            <StatusChip status={item.consensusStatus} small />
            {item.confidence != null && (
              <span className="font-mono text-muted-foreground">· confidence {item.confidence}%</span>
            )}
          </div>
          <h3 className="mt-2 text-[15px] font-bold text-foreground">{item.puName}</h3>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {item.puCode} · {titleCase(item.ward)}, {titleCase(item.lga)}, {item.stateName} · {item.citizenTag} ·{" "}
            {formatWat(item.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="xs" onClick={onInspect}>
            Inspect PU
          </Button>
          <Button variant="outline" size="xs" asChild>
            <Link href={"/miniapp?pu=" + encodeURIComponent(item.puCode)}>
              <FilePlus2 className="h-3.5 w-3.5 text-verified" />
              Corroborate
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_200px]">
        <div className="overflow-hidden rounded-md border border-border bg-background/50">
          <div className="grid grid-cols-4 border-b border-border bg-muted/40 px-3 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Party</span>
            <span className="text-right">Typed</span>
            <span className="text-right">OCR sheet</span>
            <span className="text-right">Delta</span>
          </div>
          {item.mismatches.map((m) => {
            const delta = m.submitted - m.ocr;
            return (
              <div
                key={m.party}
                className="grid grid-cols-4 items-center border-b border-border/70 px-3 py-2 font-mono text-[12px] tabular-nums last:border-b-0"
              >
                <PartyBadge id={m.party} small />
                <span className="text-right font-semibold text-foreground">{fmt(m.submitted)}</span>
                <span className="text-right text-amber-200">{fmt(m.ocr)}</span>
                <span className={cn("text-right font-bold", delta > 0 ? "text-rose-300" : "text-sky-300")}>
                  {delta > 0 ? "+" : ""}
                  {fmt(delta)}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            if (liteMode && !loaded && (item.photoUrl || item.photoThumb)) {
              setLoaded(true);
              return;
            }
            onPreview();
          }}
          disabled={!item.photoUrl && !item.photoThumb}
          className="group relative cursor-pointer overflow-hidden rounded-md border border-border bg-muted/40 text-left disabled:cursor-default"
        >
          {liteMode && !loaded && (item.photoUrl || item.photoThumb) ? (
            <div className="flex h-full min-h-[110px] items-center justify-center p-3 text-center text-[11px] font-semibold text-info hover:bg-accent/50">
              Lite Mode · Load EC8A
            </div>
          ) : item.photoUrl || item.photoThumb ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={(item.photoUrl || item.photoThumb) as string}
                alt={"Form EC8A for " + item.puName}
                className="h-full min-h-[110px] w-full object-cover transition group-hover:scale-[1.02]"
              />
              <span className="absolute bottom-2 right-2 rounded-sm bg-black/75 px-2 py-0.5 text-[10px] font-medium text-white">
                Enlarge
              </span>
            </>
          ) : (
            <div className="flex h-full min-h-[110px] items-center justify-center p-3 text-center text-[11px] text-muted-foreground">
              No EC8A preview
            </div>
          )}
        </button>
      </div>
    </article>
  );
}

export default function ReviewPage() {
  const { submissions, demoMode, liteMode } = useLiveData();
  const [tab, setTab] = useState<ReviewTab>("all");
  const [stateFilter, setStateFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [q, setQ] = useState("");
  const [inspect, setInspect] = useState<{ puCode: string; tier: TierId } | null>(null);
  const [lightbox, setLightbox] = useState<ReviewOcrItem | null>(null);

  const review = useMemo(() => aggregateReviewData(submissions), [submissions]);

  const ql = q.trim().toLowerCase();
  const filteredDisputes = useMemo(
    () =>
      review.disputes.filter(
        (d) =>
          (!stateFilter || d.stateCode === stateFilter) &&
          (!tierFilter || d.tier === tierFilter) &&
          (!ql || (d.puName + " " + d.puCode + " " + d.lga + " " + d.stateName).toLowerCase().includes(ql)),
      ),
    [review.disputes, stateFilter, tierFilter, ql],
  );

  const filteredOcr = useMemo(
    () =>
      review.ocrFlags.filter(
        (o) =>
          (!stateFilter || o.stateCode === stateFilter) &&
          (!tierFilter || o.tier === tierFilter) &&
          (!ql || (o.puName + " " + o.puCode + " " + o.lga + " " + o.stateName).toLowerCase().includes(ql)),
      ),
    [review.ocrFlags, stateFilter, tierFilter, ql],
  );

  const showDisputes = tab === "all" || tab === "disputed";
  const showOcr = tab === "all" || tab === "ocr";
  const totalVisible = (showDisputes ? filteredDisputes.length : 0) + (showOcr ? filteredOcr.length : 0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NewsroomHeader
        active="review"
        onInspectPU={(puCode) => setInspect({ puCode, tier: "presidential" })}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-3.5 py-5 sm:px-6 sm:py-7">
        {/* Heading + flat KPI strip */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="label-caps flex items-center gap-1.5 text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              {demoMode ? "Demo preview · integrity queue" : "Real-time integrity review queue"}
            </p>
            <h1 className="mt-1 text-[24px] font-bold tracking-tight text-foreground sm:text-[28px]">
              Disputed PUs &amp; OCR Mismatches
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] text-muted-foreground">
              Compare conflicting evidence clusters side by side and inspect typed figures that disagree with Form EC8A OCR scans.
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-card">
            <div className="px-4 py-2.5">
              <p className="label-caps text-rose-300">Disputed</p>
              <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">{review.disputes.length}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="label-caps text-amber-300">OCR Flags</p>
              <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">{review.ocrFlags.length}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="label-caps text-emerald-300">Verified</p>
              <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">{review.verifiedCount}</p>
            </div>
          </div>
        </div>

        {/* Underline tab bar + filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="-mb-3 flex flex-wrap items-center gap-1">
            {(
              [
                ["all", `All flagged`, review.disputes.length + review.ocrFlags.length],
                ["disputed", `Disputed PUs`, review.disputes.length],
                ["ocr", `OCR mismatches`, review.ocrFlags.length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "cursor-pointer border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors",
                  tab === id ? "border-info text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
                <span className="ml-1.5 font-mono text-[11.5px] tabular-nums text-muted-foreground">{count}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filter PU or LGA..."
                className="h-8 w-40 pl-8 text-[12px]"
              />
            </div>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter by state"
              className="h-8 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground outline-none focus:border-info"
            >
              <option value="">All states</option>
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              aria-label="Filter by tier"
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
        </div>

        {totalVisible === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 px-6 py-16 text-center">
            <CheckCircle2 className="h-8 w-8 text-verified" />
            <h2 className="mt-3 text-[16px] font-bold text-foreground">No flagged polling units match</h2>
            <p className="mt-1 max-w-md text-[13px] text-muted-foreground">
              When conflicting evidence arrives or an EC8A OCR scan disagrees with typed figures, it appears here immediately for review.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/">Back to Results</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {showDisputes && filteredDisputes.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  Disputed Polling Units ({filteredDisputes.length})
                </h2>
                <div className="space-y-3">
                  {filteredDisputes.map((item) => (
                    <DisputeCard
                      key={item.puCode + "::" + item.tier}
                      item={item}
                      liteMode={liteMode}
                      onInspect={() => setInspect({ puCode: item.puCode, tier: item.tier })}
                    />
                  ))}
                </div>
              </section>
            )}

            {showOcr && filteredOcr.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
                  <ScanSearch className="h-4 w-4 text-warning" />
                  EC8A OCR Mismatch Flags ({filteredOcr.length})
                </h2>
                <div className="space-y-3">
                  {filteredOcr.map((item) => (
                    <OcrFlagCard
                      key={item.id}
                      item={item}
                      liteMode={liteMode}
                      onInspect={() => setInspect({ puCode: item.puCode, tier: item.tier })}
                      onPreview={() => setLightbox(item)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {inspect && (
        <PUDrawer
          puId={inspect.puCode}
          tier={inspect.tier}
          onClose={() => setInspect(null)}
          refreshKey={submissions.length}
        />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-foreground">{lightbox.puName}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {lightbox.puCode} · {lightbox.lga}, {lightbox.stateName}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => setLightbox(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={(lightbox.photoUrl || lightbox.photoThumb || "") as string}
                alt={"Form EC8A · " + lightbox.puName}
                className="max-h-[72vh] w-auto rounded-md object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
