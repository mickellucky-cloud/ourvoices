"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileText,
  Handshake,
  Landmark,
  MapPin,
  Radio,
  ShieldCheck,
  TrendingUp,
  Users,
  Video,
  Vote,
  XCircle,
} from "lucide-react";
import { PARTY_BY_ID, STATE_BY_CODE, type TierId } from "@/lib/data";
import { MAP_HEIGHT, MAP_WIDTH, STATE_PATHS } from "@/lib/nigeriaPaths";
import { aggregateEvidenceFeed, aggregateSurveys, aggregateWitnessQueue, type StoredSubmission } from "@/lib/aggregate";
import { computeExitSentimentSegments, computeReportingProgress } from "@/lib/miniapp-flow";
import type { PulsePayload } from "@/lib/pulse";
import type { ResultsPayload, Tally } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import HeroScoreboard from "./HeroScoreboard";
import type { CandidateModalPayload } from "./CandidateProfileModal";
import { fmt } from "./ui";
import { cn } from "@/lib/utils";

const HERO_NODES: { cx: number; cy: number; code: string }[] = [
  { cx: 145, cy: 132, code: "SO" },
  { cx: 282, cy: 120, code: "KT" },
  { cx: 356, cy: 152, code: "KN" },
  { cx: 562, cy: 154, code: "BO" },
  { cx: 266, cy: 254, code: "KD" },
  { cx: 292, cy: 318, code: "FC" },
  { cx: 394, cy: 300, code: "PL" },
  { cx: 486, cy: 316, code: "TA" },
  { cx: 124, cy: 406, code: "OY" },
  { cx: 112, cy: 472, code: "LA" },
  { cx: 238, cy: 446, code: "ED" },
  { cx: 316, cy: 462, code: "EN" },
  { cx: 274, cy: 540, code: "RI" },
  { cx: 356, cy: 506, code: "AK" },
];

export function HeroNigeriaWireframe({
  selectedState,
  onSelectState,
}: {
  selectedState: string | null;
  onSelectState: (code: string) => void;
}) {
  return (
    <div className="relative flex items-center justify-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(16,232,122,0.18),transparent_68%)] blur-2xl"
      />
      <svg
        viewBox={`-8 -8 ${MAP_WIDTH + 16} ${MAP_HEIGHT + 16}`}
        className="relative h-auto w-full max-w-[440px] select-none drop-shadow-[0_0_24px_rgba(16,232,122,0.22)]"
        role="img"
        aria-label="Interactive Nigeria 37-state wireframe outline"
      >
        <defs>
          <linearGradient id="heroEmeraldFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10e87a" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#072216" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <g>
          {STATE_PATHS.map((sp) => {
            const active = selectedState === sp.code;
            return (
              <path
                key={sp.code}
                d={sp.d}
                onClick={() => onSelectState(sp.code)}
                fill={active ? "rgba(16,232,122,0.34)" : "url(#heroEmeraldFill)"}
                stroke="#10e87a"
                strokeOpacity={active ? 1 : 0.68}
                strokeWidth={active ? 1.8 : 1.05}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className="cursor-pointer transition-all duration-200 hover:fill-[#10e87a]/25 hover:stroke-opacity-100"
              >
                <title>{sp.title}</title>
              </path>
            );
          })}
        </g>
        <g pointerEvents="none" opacity={0.75}>
          {HERO_NODES.map((n, i) => (
            <g key={n.code}>
              {i < HERO_NODES.length - 1 && (
                <line
                  x1={n.cx}
                  y1={n.cy}
                  x2={HERO_NODES[i + 1].cx}
                  y2={HERO_NODES[i + 1].cy}
                  stroke="#34d399"
                  strokeOpacity="0.22"
                  strokeWidth="0.9"
                />
              )}
              <circle cx={n.cx} cy={n.cy} r="3" fill="#6ee7b7" />
              <circle cx={n.cx} cy={n.cy} r="7" fill="#10e87a" fillOpacity="0.18" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

export function PortalHero({
  totals,
  selectedState,
  onSelectState,
  demoMode,
}: {
  totals: { pollingUnits: number; lgas: number; wards: number };
  selectedState: string | null;
  onSelectState: (code: string) => void;
  demoMode: boolean;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 260 }}
      className="portal-hero-card relative overflow-hidden rounded-2xl px-4 py-4 sm:px-7 sm:py-7"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#10e87a]/14 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-10 h-52 w-52 rounded-full bg-amber-400/10 blur-3xl"
      />
      <div className="relative grid items-center gap-5 lg:grid-cols-[1.18fr_0.82fr] lg:gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10e87a]/35 bg-[#10e87a]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#6bf8ac] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:gap-2 sm:px-3 sm:py-1 sm:text-[11.5px]">
            <Radio className="h-3 w-3 live-dot sm:h-3.5 sm:w-3.5" />
            <span>{demoMode ? "Demo 2027 Simulation" : "Live 2027 Elections"}</span>
          </div>

          <h1 className="font-display mt-2.5 max-w-2xl text-[32px] font-extrabold leading-[1.04] tracking-[-0.03em] text-white sm:mt-4 sm:text-[48px] lg:text-[54px]">
            Election results,
            <br />
            from{" "}
            <span className="bg-gradient-to-r from-[#6bf8ac] via-[#10e87a] to-[#2dd4bf] bg-clip-text text-transparent">
              polling unit
            </span>{" "}
            to nation
          </h1>

          <p className="mt-2 max-w-xl text-[13px] leading-snug text-slate-300/90 sm:mt-3 sm:text-[15px] sm:leading-relaxed">
            Real-time, transparent and credible election intelligence across Nigeria.
          </p>

          {/* Primary full-width mobile CTA matching mobile reference */}
          <Link
            href="/miniapp"
            className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#08cb6c] px-5 text-[14px] font-bold text-[#031a0f] shadow-[0_10px_28px_-8px_rgba(16,232,122,0.6)] transition-all hover:brightness-105 active:scale-[0.98] sm:hidden"
          >
            <FileText className="h-4 w-4 stroke-[2.2]" />
            <span>Report Polling-Unit Results</span>
            <ArrowRight className="h-4 w-4 stroke-[2.5]" />
          </Link>

          {/* Unified 3-stat horizontal bar */}
          <div className="mt-3.5 grid max-w-[540px] grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/12 bg-[#07140e]/85 backdrop-blur-md sm:mt-5">
            <div className="flex flex-col items-center gap-0.5 px-2 py-2.5 text-center sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3 sm:text-left">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a] sm:flex">
                <Landmark className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[15px] font-bold leading-none tabular-nums text-white sm:text-[20px]">
                  {fmt(totals.pollingUnits)}
                </p>
                <p className="mt-1 truncate text-[10px] text-slate-400 sm:text-[10.5px]">
                  <span className="sm:hidden">Polling Units</span>
                  <span className="hidden sm:inline">INEC Polling Units</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-0.5 px-2 py-2.5 text-center sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3 sm:text-left">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a] sm:flex">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[15px] font-bold leading-none tabular-nums text-white sm:text-[20px]">
                  {fmt(totals.lgas)}
                </p>
                <p className="mt-1 truncate text-[10px] text-slate-400 sm:text-[10.5px]">LGAs</p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-0.5 px-2 py-2.5 text-center sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3 sm:text-left">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a] sm:flex">
                <Building2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[15px] font-bold leading-none tabular-nums text-white sm:text-[20px]">
                  {fmt(totals.wards)}
                </p>
                <p className="mt-1 truncate text-[10px] text-slate-400 sm:text-[10.5px]">Wards</p>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden lg:block">
          <HeroNigeriaWireframe selectedState={selectedState} onSelectState={onSelectState} />
        </div>
      </div>
    </motion.section>
  );
}

function FrostedBallotBoxVisual() {
  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center sm:h-32 sm:w-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 bottom-1 h-5 rounded-full bg-[#10e87a]/22 blur-xl"
      />
      <div className="relative h-full w-full">
        <Image
          src="/images/inec-ballot-box.png"
          alt="Frosted INEC ballot box with a ballot paper being inserted"
          fill
          sizes="(max-width: 640px) 96px, 128px"
          quality={95}
          priority
          referrerPolicy="no-referrer"
          className="object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.55)]"
        />
      </div>
    </div>
  );
}

const TIER_RESULT_TITLES: Record<TierId, string> = {
  presidential: "Presidential Results",
  governorship: "Governorship Results",
  senate: "Senate Results",
  reps: "House of Reps Results",
  assembly: "State Assembly Results",
  councillorship: "Councillorship Results",
};

export function PortalResultsCard({
  data,
  tier,
  scopeTally,
  onClearState,
  onSelectCandidate,
}: {
  data: ResultsPayload;
  tier: TierId;
  scopeTally: Tally;
  onClearState: () => void;
  onSelectCandidate: (payload: CandidateModalPayload) => void;
}) {
  if (scopeTally.reported > 0 || tier === "senate" || tier === "reps" || tier === "assembly") {
    if (scopeTally.reported > 0) {
      return (
        <HeroScoreboard
          data={data}
          tier={tier}
          stateCode={data.selectedState?.code ?? null}
          onClearState={onClearState}
          onSelectCandidate={onSelectCandidate}
        />
      );
    }
  }

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 sm:pb-3.5">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#10e87a]/30 bg-[#10e87a]/10 text-[#10e87a] sm:h-8 sm:w-8">
            <Landmark className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </span>
          <h2 className="text-[15.5px] font-bold tracking-tight text-white sm:text-[17px]">
            {TIER_RESULT_TITLES[tier]}
            {data.selectedState ? ` · ${data.selectedState.name}` : ""}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {data.selectedState && (
            <button
              type="button"
              onClick={onClearState}
              className="cursor-pointer rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.1]"
            >
              All states ×
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-slate-300 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
            <XCircle className="h-3 w-3 text-slate-400 sm:h-3.5 sm:w-3.5" />
            No results yet
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center sm:flex-row sm:gap-5 sm:py-6 sm:text-left">
        <FrostedBallotBoxVisual />
        <div className="hidden h-20 w-px bg-white/10 sm:block" aria-hidden="true" />
        <div className="max-w-xs">
          <h3 className="text-[15.5px] font-bold tracking-tight text-white sm:text-[17px]">No verified results yet</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-400 sm:mt-1.5 sm:text-[13px]">
            Results will appear here once verified reports are submitted from polling units.
          </p>
        </div>
      </div>

      {/* Compact mobile status legend matching iPhone reference */}
      <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[10.5px] text-slate-300 sm:hidden">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#10e87a]" />
          Verified
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-400" />
          Leading
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Disputed
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-500" />
          No Results
        </span>
      </div>
    </section>
  );
}

export function ReportingProgressCard({ tally }: { tally: Tally }) {
  const summary = useMemo(() => computeReportingProgress(tally), [tally]);
  const r = 42;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - summary.ringPercent / 100);

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a]">
          <BarChart3 className="h-4 w-4" />
        </span>
        <h2 className="text-[17px] font-bold tracking-tight text-white">Reporting Progress</h2>
      </div>

      <div className="my-4 flex items-center justify-between gap-5">
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
          <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
            <circle cx="56" cy="56" r={r} stroke="rgba(255,255,255,0.09)" strokeWidth="8" fill="none" />
            <motion.circle
              cx="56"
              cy="56"
              r={r}
              stroke="#10e87a"
              strokeWidth="8"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={c}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-[22px] font-bold leading-none tabular-nums text-white">
              {summary.reported > 0 && summary.reportedPct < 0.1
                ? "<0.1%"
                : `${summary.reportedPct % 1 === 0 ? summary.reportedPct.toFixed(0) : summary.reportedPct.toFixed(1)}%`}
            </span>
            <span className="mt-1 text-[9.5px] leading-tight text-slate-400">
              Polling Units
              <br />
              Reported
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="h-2 w-2 rounded-full bg-[#10e87a]" />
              Reported
            </span>
            <span className="font-mono font-bold tabular-nums text-white">{fmt(summary.reported)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Pending
            </span>
            <span className="font-mono font-bold tabular-nums text-white">{fmt(summary.pending)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Disputed
            </span>
            <span className="font-mono font-bold tabular-nums text-white">{fmt(summary.disputed)}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-[#10e87a]/20 bg-[#04140c] px-3.5 py-2.5 text-[11.5px] text-slate-300">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#10e87a]" />
        <span>Results are unofficial and not official INEC results.</span>
      </div>
    </section>
  );
}

export function CompactEvidenceStreamCard({
  tier,
  stateCode,
  submissions,
  onInspectPU,
}: {
  tier: TierId;
  stateCode: string | null;
  submissions: StoredSubmission[];
  onInspectPU: (puCode: string, t: TierId) => void;
}) {
  const feed = useMemo(
    () => aggregateEvidenceFeed(submissions, { tier, state: stateCode ?? undefined, limit: 2 }),
    [submissions, tier, stateCode],
  );
  const { demoMode } = useLiveData();

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a]">
            <Camera className="h-4 w-4" />
          </span>
          <h2 className="text-[16px] font-bold tracking-tight text-white">Evidence Stream</h2>
        </div>

        <Link
          href="/evidence"
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2ee88d] transition-colors hover:text-[#6bf8ac]"
        >
          <span>View All</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-4 flex-1 space-y-2.5">
        {feed.items.length === 0 ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-sky-300">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-white">Form EC8A Sheets</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {demoMode ? "0 matching items" : "0 uploads in live database"}
                  </p>
                </div>
              </div>
              <Link
                href="/miniapp"
                className="shrink-0 rounded-lg border border-[#10e87a]/35 bg-[#10e87a]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2ee88d] hover:bg-[#10e87a]/20"
              >
                Upload
              </Link>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-slate-300">
                  <Video className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-white">Polling Unit Videos</p>
                  <p className="truncate text-[11px] text-slate-400">10s announcement clips appear live</p>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">0</span>
            </div>
          </div>
        ) : (
          feed.items.map((item) => {
            const thumb = item.photoThumb || item.photoUrl || item.videoThumb;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onInspectPU(item.puCode, item.tier)}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-2.5 text-left transition-colors hover:border-[#10e87a]/40 hover:bg-black/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-[#2ee88d]">
                    {item.hasVideo ? <Video className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-white group-hover:text-[#2ee88d]">
                      {item.hasVideo ? "Polling Unit Video" : "Form EC8A"} · {item.stateName}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {item.puName} · {item.puCode}
                    </p>
                  </div>
                </div>

                {thumb ? (
                  <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumb}
                      alt={`Evidence from ${item.puName}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

export function FieldSignalsCard({
  pulse,
  stateCode,
  onToggleTimeline,
  timelineOpen,
}: {
  pulse: PulsePayload | null;
  stateCode: string | null;
  onToggleTimeline: () => void;
  timelineOpen: boolean;
}) {
  const counts = stateCode ? pulse?.byState[stateCode]?.counts : pulse?.national;

  const rows: { label: string; value: number; dotColor: string }[] = [
    { label: "INEC Arrival", value: counts?.inec_arrived ?? 0, dotColor: "bg-amber-400" },
    { label: "Queue Movement", value: counts?.queue_moving ?? 0, dotColor: "bg-sky-400" },
    { label: "BVAS Working", value: counts?.bvas_working ?? 0, dotColor: "bg-[#10e87a]" },
    { label: "BVAS Issue", value: counts?.bvas_issue ?? 0, dotColor: "bg-orange-400" },
    { label: "Late Materials", value: counts?.late_materials ?? 0, dotColor: "bg-amber-400" },
    { label: "Incidents", value: counts?.incident ?? 0, dotColor: "bg-rose-400" },
  ];

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#10e87a]" />
          <h2 className="text-[15.5px] font-bold tracking-tight text-white">Field Signals</h2>
        </div>

        <button
          type="button"
          onClick={onToggleTimeline}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#10e87a]/35 bg-[#10e87a]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#2ee88d] transition-colors hover:bg-[#10e87a]/20"
        >
          <span>{timelineOpen ? "Hide timeline" : "Live"}</span>
        </button>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-slate-300">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", r.dotColor)} />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="font-mono font-semibold tabular-nums text-white">{fmt(r.value)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CorroborationQueueCard({
  tier,
  stateCode,
  submissions,
  onInspectPU,
}: {
  tier: TierId;
  stateCode: string | null;
  submissions: StoredSubmission[];
  onInspectPU: (puCode: string) => void;
}) {
  const q = useMemo(() => aggregateWitnessQueue(submissions, tier, stateCode, 3), [submissions, tier, stateCode]);
  const firstPending = q.results[0];

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#10e87a]" />
          <h2 className="text-[15.5px] font-bold tracking-tight text-white">Corroboration Queue</h2>
        </div>
        <Link
          href="/review"
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2ee88d] transition-colors hover:text-[#6bf8ac]"
        >
          <span>View All</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-12 min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-[#10e87a]/35 bg-[#10e87a]/10 px-2.5 font-mono text-[24px] font-bold tabular-nums text-[#2ee88d]">
            {fmt(q.total)}
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-slate-200">Reports requiring a second witness</p>
            {firstPending ? (
              <button
                type="button"
                onClick={() => onInspectPU(firstPending.code)}
                className="mt-0.5 block max-w-full cursor-pointer truncate text-[11px] text-[#2ee88d] hover:underline"
              >
                Verify {firstPending.name} →
              </button>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-400">
                {stateCode ? `No unverified reports in ${STATE_BY_CODE[stateCode]?.name ?? stateCode}` : "All reported units meet quorum or awaiting reports"}
              </p>
            )}
          </div>
        </div>

        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200">
          <Handshake className="h-5 w-5" />
        </span>
      </div>
    </section>
  );
}

export function ExitSentimentCard({
  tier,
  stateCode,
  onToggleDetail,
  detailOpen,
}: {
  tier: TierId;
  stateCode: string | null;
  onToggleDetail: () => void;
  detailOpen: boolean;
}) {
  const { surveys } = useLiveData();
  const summary = useMemo(() => aggregateSurveys(surveys, tier, stateCode), [surveys, tier, stateCode]);
  const partyColorMap = useMemo(
    () => Object.fromEntries(Object.entries(PARTY_BY_ID).map(([k, v]) => [k, v.color])),
    [],
  );
  const segments = useMemo(() => computeExitSentimentSegments(summary, partyColorMap), [summary, partyColorMap]);
  const hasResponses = summary.responses > 0;

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TrendingUp className="h-4 w-4 shrink-0 text-[#10e87a]" />
          <h2 className="truncate text-[15.5px] font-bold tracking-tight text-white">
            Exit-Poll Sentiment <span className="text-[12.5px] font-normal text-slate-400">(Anonymous)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={onToggleDetail}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#2ee88d] hover:underline"
        >
          {detailOpen ? "Hide" : `${fmt(summary.responses)}`}
        </button>
      </div>

      <div className="mt-4">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.08]">
          {hasResponses ? (
            segments.map((seg) => (
              <div
                key={seg.party}
                style={{ width: `${seg.percent}%`, backgroundColor: seg.color }}
                className="h-full transition-all duration-500"
              />
            ))
          ) : (
            <>
              <div className="h-full w-1/3 bg-[#38bdf8]/45" />
              <div className="h-full w-1/3 bg-[#10e87a]/45" />
              <div className="h-full w-1/3 bg-white/[0.06]" />
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          {segments.map((seg) => (
            <span key={seg.party} className="inline-flex items-center gap-1.5 text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
              <span className="font-semibold">{seg.party}</span>
              <span className="font-mono text-slate-400 tabular-nums">{seg.percent}%</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
