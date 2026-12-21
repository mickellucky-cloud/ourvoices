"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ChevronRight,
  Compass,
  FilePlus2,
  FlaskConical,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { PARTIES, STATE_BY_CODE, STATES, TIERS, ZONES, titleCase, type TierId, type Zone } from "@/lib/data";
import { aggregatePulse, aggregateResults, type StoredSubmission } from "@/lib/aggregate";
import { computeConsensus, type ConsensusStatus } from "@/lib/consensus";
import { computeSpread, governorshipThreshold } from "@/lib/spread";
import type { LgaSummary } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import { NewsroomHeader } from "./NewsroomHeader";
import NigeriaMap, { ZoneGrid, type MapMode } from "./NigeriaMap";
import CandidateBars from "./CandidateBars";
import CandidateDirectory from "./CandidateDirectory";
import CandidateProfileModal, { type CandidateModalPayload } from "./CandidateProfileModal";
import ExitSurveyPanel from "./ExitSurveyPanel";
import PulseTimeline from "./PulseTimeline";
import PUDrawer from "./PUDrawer";
import SpreadTracker from "./SpreadTracker";
import StateLeaderboard from "./StateLeaderboard";
import { PulseStrip } from "./LiveOps";
import {
  CompactEvidenceStreamCard,
  CorroborationQueueCard,
  ExitSentimentCard,
  FieldSignalsCard,
  PortalHero,
  PortalResultsCard,
  ReportingProgressCard,
} from "./PortalOverviewCards";
import { Emblem, PartyBadge, PartyLogo, StatusChip, fmt } from "./ui";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";

type LocationScope = "state" | "zone" | "lga" | "ward" | "pu";

interface WardRow {
  code: string;
  name: string;
  pus: number;
  reported: number;
  verified: number;
}

interface PuRow {
  code: string;
  name: string;
  status: ConsensusStatus;
  winner: string | null;
  submissions: number;
}

function StateDrilldown({
  stateCode,
  stateName,
  tier,
  lgas,
  submissions,
  q,
  lga,
  ward,
  onSelectLga,
  onSelectWard,
  onPU,
  onClearState,
}: {
  stateCode: string;
  stateName: string;
  tier: TierId;
  lgas: LgaSummary[];
  submissions: StoredSubmission[];
  q: string;
  lga: string | null;
  ward: string | null;
  onSelectLga: (code: string | null) => void;
  onSelectWard: (code: string | null) => void;
  onPU: (code: string) => void;
  onClearState: () => void;
}) {
  const [rawWards, setRawWards] = useState<{ code: string; name: string; pollingUnits: number }[] | null>(null);
  const [rawPus, setRawPus] = useState<{ code: string; name: string }[] | null>(null);

  useEffect(() => {
    if (!lga) return;
    let alive = true;
    setRawWards(null);
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lga)
      .then((r) => r.json())
      .then((d: { wards?: { code: string; name: string; pollingUnits: number }[] }) => {
        if (alive) setRawWards(d.wards ?? []);
      })
      .catch(() => {
        if (alive) setRawWards([]);
      });
    return () => {
      alive = false;
    };
  }, [stateCode, lga]);

  useEffect(() => {
    if (!lga || !ward) return;
    let alive = true;
    setRawPus(null);
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lga + "&ward=" + ward)
      .then((r) => r.json())
      .then((d: { pollingUnits?: { code: string; name: string }[] }) => {
        if (alive) setRawPus(d.pollingUnits ?? []);
      })
      .catch(() => {
        if (alive) setRawPus([]);
      });
    return () => {
      alive = false;
    };
  }, [stateCode, lga, ward]);

  const scopedByPu = useMemo(() => {
    const map = new Map<string, StoredSubmission[]>();
    for (const s of submissions) {
      if (s.stateCode !== stateCode || s.tier !== tier) continue;
      const arr = map.get(s.puId);
      if (arr) arr.push(s);
      else map.set(s.puId, [s]);
    }
    return map;
  }, [submissions, stateCode, tier]);

  const wards: WardRow[] | null = useMemo(() => {
    if (!rawWards || !lga) return null;
    return rawWards.map((w) => {
      let reported = 0;
      let verified = 0;
      for (const list of scopedByPu.values()) {
        if (list[0]?.lgaCode === lga && list[0]?.wardCode === w.code) {
          const c = computeConsensus(list);
          if (c.status !== "unreported") reported += 1;
          if (c.status === "verified") verified += 1;
        }
      }
      return { code: w.code, name: w.name, pus: w.pollingUnits, reported, verified };
    });
  }, [rawWards, lga, scopedByPu]);

  const pus: PuRow[] | null = useMemo(() => {
    if (!rawPus) return null;
    return rawPus.map((p) => {
      const list = scopedByPu.get(p.code);
      if (!list?.length) return { code: p.code, name: p.name, status: "unreported", winner: null, submissions: 0 };
      const c = computeConsensus(list);
      return { code: p.code, name: p.name, status: c.status, winner: c.winner, submissions: c.totalSubmissions };
    });
  }, [rawPus, scopedByPu]);

  const ql = q.trim().toLowerCase();
  const filt = <T extends { name: string }>(xs: T[]) => (ql ? xs.filter((x) => x.name.toLowerCase().includes(ql)) : xs);
  const lgaName = lgas.find((x) => x.code === lga)?.name;
  const wardName = wards?.find((x) => x.code === ward)?.name;

  return (
    <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#04100b]/85 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-400">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onClearState}
            className="cursor-pointer font-medium text-[#2ee88d] hover:underline"
          >
            All Nigeria
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={() => {
              onSelectLga(null);
              onSelectWard(null);
            }}
            className={cn("cursor-pointer", !lga ? "font-semibold text-white" : "hover:text-white")}
          >
            {stateName} ({lgas.length} LGAs)
          </button>
          {lga && (
            <>
              <span>/</span>
              <button
                type="button"
                onClick={() => onSelectWard(null)}
                className={cn("cursor-pointer", !ward ? "font-semibold text-white" : "hover:text-white")}
              >
                {titleCase(lgaName ?? lga)}
              </button>
            </>
          )}
          {ward && (
            <>
              <span>/</span>
              <span className="font-semibold text-white">{titleCase(wardName ?? ward)}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClearState}
          className="cursor-pointer text-[11px] font-medium text-slate-400 hover:text-white"
        >
          Back to map ×
        </button>
      </div>

      <div className="max-h-[260px] divide-y divide-white/10 overflow-y-auto pr-1 scroll-glass">
        {!lga &&
          filt(lgas).map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => onSelectLga(l.code)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2 text-left transition-colors hover:bg-white/[0.05]"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-white">{titleCase(l.name)}</span>
                <span className="text-[11px] text-slate-400">
                  {l.wards} wards · {fmt(l.pus)} PUs
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-slate-300">
                {l.leader && <PartyBadge id={l.leader} small />}
                <span>{l.reported > 0 ? l.reported + "/" + l.pus : "0"}</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              </span>
            </button>
          ))}

        {lga && !ward && (
          <>
            {!wards && <div className="h-14 animate-pulse rounded-md bg-white/5" />}
            {wards &&
              filt(wards).map((w) => (
                <button
                  key={w.code}
                  type="button"
                  onClick={() => onSelectWard(w.code)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-white">{titleCase(w.name)}</span>
                    <span className="font-mono text-[10.5px] text-slate-400">
                      RA {w.code} · {w.pus} PUs
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-300">
                    <span>{w.reported || "0"}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                  </span>
                </button>
              ))}
          </>
        )}

        {lga && ward && (
          <>
            {!pus && <div className="h-14 animate-pulse rounded-md bg-white/5" />}
            {pus &&
              filt(pus).map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => onPU(p.code)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-medium text-white">{p.name}</span>
                    <span className="font-mono text-[10.5px] text-slate-400">
                      {p.code} · {p.submissions} report{p.submissions === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {p.winner && <PartyBadge id={p.winner} small />}
                    <StatusChip status={p.status} small />
                  </span>
                </button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}

const MAP_LEGEND_ITEMS = [
  { label: "Citizen-Verified", dot: "bg-[#10e87a]" },
  { label: "Leading", dot: "bg-[#38bdf8]" },
  { label: "Disputed", dot: "bg-[#f59e0b]" },
  { label: "No Results", dot: "bg-[#475569]" },
] as const;

export default function Portal() {
  const { submissions, pulses, demoMode, setDemoMode, liveCount } = useLiveData();
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [selectedLga, setSelectedLga] = useState<string | null>(null);
  const [selectedWard, setSelectedWard] = useState<string | null>(null);
  const [constituency, setConstituency] = useState<string | null>(null);
  const [mode, setMode] = useState<MapMode>("leader");
  const [locationScope, setLocationScope] = useState<LocationScope>("state");
  const [stateSearch, setStateSearch] = useState("");
  const [zone, setZone] = useState<Zone | null>(null);
  const [puInspect, setPuInspect] = useState<{ code: string; tier: TierId } | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateModalPayload | null>(null);
  const [showParties, setShowParties] = useState(false);
  const [dismissedEmptyBanner, setDismissedEmptyBanner] = useState(false);
  const [showTimelineDetail, setShowTimelineDetail] = useState(false);
  const [showSentimentDetail, setShowSentimentDetail] = useState(false);
  const [rawStateLgas, setRawStateLgas] = useState<{ code: string; name: string; wards: number; pollingUnits: number }[]>([]);

  useEffect(() => {
    setSelectedLga(null);
    setSelectedWard(null);
    if (!stateCode) {
      setRawStateLgas([]);
      return;
    }
    let alive = true;
    fetch("/api/inec/directory?state=" + stateCode)
      .then((r) => r.json())
      .then((d: { lgas?: { code: string; name: string; wards: number; pollingUnits: number }[] }) => {
        if (alive) setRawStateLgas(d.lgas ?? []);
      })
      .catch(() => {
        if (alive) setRawStateLgas([]);
      });
    return () => {
      alive = false;
    };
  }, [stateCode]);

  const data = useMemo(() => {
    const base = aggregateResults(submissions, tier, stateCode, constituency);
    if (base.selectedState && rawStateLgas.length > 0) {
      const grouped = new Map<string, StoredSubmission[]>();
      for (const s of submissions) {
        if (s.stateCode !== base.selectedState.code || s.tier !== tier) continue;
        const arr = grouped.get(s.puId);
        if (arr) arr.push(s);
        else grouped.set(s.puId, [s]);
      }
      base.selectedState.lgas = rawStateLgas.map((l) => {
        let reported = 0;
        let verified = 0;
        let disputed = 0;
        const votes: Record<string, number> = {};
        for (const list of grouped.values()) {
          if (list[0]?.lgaCode !== l.code) continue;
          const c = computeConsensus(list);
          if (c.status !== "unreported") reported += 1;
          if (c.status === "disputed") disputed += 1;
          if (c.status === "verified" && c.votes) {
            verified += 1;
            for (const [p, v] of Object.entries(c.votes)) votes[p] = (votes[p] ?? 0) + v;
          }
        }
        let leader: string | null = null;
        let best = 0;
        for (const [p, v] of Object.entries(votes)) {
          if (v > best) {
            best = v;
            leader = p;
          }
        }
        return { code: l.code, name: l.name, wards: l.wards, pus: l.pollingUnits, reported, verified, disputed, leader };
      });
      if (tier === "governorship") {
        const lgaVotesInputs = rawStateLgas.map((l) => {
          const votes: Record<string, number> = {};
          for (const list of grouped.values()) {
            if (list[0]?.lgaCode !== l.code) continue;
            const c = computeConsensus(list);
            if (c.status === "verified" && c.votes) {
              for (const [p, v] of Object.entries(c.votes)) votes[p] = (votes[p] ?? 0) + v;
            }
          }
          return { code: l.code, name: l.name, votes };
        });
        base.spread = computeSpread(
          "governorship",
          base.selectedState.name,
          base.selectedState.code,
          lgaVotesInputs,
          governorshipThreshold(rawStateLgas.length),
          base.race.parties,
        );
      }
    }
    return base;
  }, [submissions, tier, stateCode, constituency, rawStateLgas]);

  const pulse = useMemo(() => aggregatePulse(pulses, stateCode), [pulses, stateCode]);
  const scopeTally = data.selectedState ? data.selectedState.tally : data.national;

  const matchingStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return [];
    return data.states.filter(
      (st) => st.name.toLowerCase().includes(q) || st.code.toLowerCase() === q || st.zone.toLowerCase().includes(q),
    );
  }, [data.states, stateSearch]);

  const handleSelectState = (code: string | null) => {
    setStateCode(code);
    setConstituency(null);
    if (code) setLocationScope("lga");
    else setLocationScope("state");
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-[#030a07] text-slate-50">
        <NewsroomHeader
          active="home"
          activeTier={tier}
          onSelectTier={(nextTier) => {
            setTier(nextTier);
            setConstituency(null);
          }}
          onInspectPU={(code) => setPuInspect({ code, tier })}
        />

        <main className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-3.5 pb-10 pt-3 sm:gap-5 sm:px-6 sm:pt-5">
          {/* Mobile Horizontal Tier Bar — placed directly above the Results card it controls */}
          <div className="order-2 -mx-3.5 px-3.5 lg:hidden">
            <div role="tablist" aria-label="Election tiers" className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {TIERS.map((item) => {
                const active = tier === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTier(item.id);
                      setConstituency(null);
                    }}
                    className={cn(
                      "shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors",
                      active
                        ? "border-[#10e87a]/65 bg-[#10e87a]/15 text-[#2ee88d]"
                        : "border-white/10 bg-[#07140e] text-slate-300 hover:text-white",
                    )}
                  >
                    {item.id === "reps" ? "House of Reps" : item.id === "assembly" ? "State Assembly" : item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slim Empty-State Live Zeroes + Demo Preview Trigger (above Hero on desktop, neatly below Results on mobile) */}
          {!demoMode && liveCount === 0 && !dismissedEmptyBanner && (
            <div
              role="region"
              aria-label="Live database status and demo preview"
              className="order-4 flex flex-col gap-2.5 rounded-xl border border-sky-400/25 bg-[#071915]/90 px-4 py-2.5 text-[12.5px] text-slate-200 sm:flex-row sm:items-center sm:justify-between sm:gap-3 lg:order-1"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-sky-400 sm:mt-0" />
                <p className="min-w-0 leading-snug sm:truncate">
                  <span className="font-semibold text-white">Live database has 0 verified reports.</span>{" "}
                  <span className="hidden text-slate-400 sm:inline">Preview 37-state synthetic sample data locally or submit a Form EC8A report.</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => setDemoMode(true)}
                    className="bg-sky-400 font-semibold text-[#03131d] hover:bg-sky-300"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Preview Demo Data
                  </Button>
                  <Button type="button" variant="outline" size="xs" asChild className="border-white/15 bg-white/[0.03] text-white">
                    <Link href="/miniapp">
                      <FilePlus2 className="h-3.5 w-3.5 text-[#10e87a]" />
                      Submit EC8A
                    </Link>
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedEmptyBanner(true)}
                  aria-label="Dismiss demo preview notice"
                  className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* HERO SECTION */}
          <div className="order-1 lg:order-2">
            <PortalHero
              totals={data.directory.totals}
              selectedState={stateCode}
              onSelectState={(code) => handleSelectState(stateCode === code ? null : code)}
              demoMode={demoMode}
            />
          </div>

          {/* BENTO ROW 1: Results Overview (Left) + Reporting Progress Ring (Right) */}
          <div className="order-3 grid gap-3.5 sm:gap-5 lg:grid-cols-[1.28fr_0.72fr] lg:items-stretch">
            <PortalResultsCard
              data={data}
              tier={tier}
              scopeTally={scopeTally}
              onClearState={() => handleSelectState(null)}
              onSelectCandidate={setSelectedCandidate}
            />
            <ReportingProgressCard tally={scopeTally} />
          </div>

          {/* BENTO ROW 2: Explore Results by Location (Left) + Evidence Stream (Right) */}
          <div id="location-explorer" className="order-5 grid scroll-mt-20 gap-5 lg:grid-cols-[1.22fr_0.78fr] lg:items-stretch">
            <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#10e87a]/12 text-[#10e87a]">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <h2 className="text-[16.5px] font-bold tracking-tight text-white">Explore Results by Location</h2>
                  </div>

                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <div className="relative w-full sm:w-48">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <Input
                        value={stateSearch}
                        onChange={(e) => setStateSearch(e.target.value)}
                        placeholder="Search state..."
                        aria-label="Search state"
                        className="h-8 rounded-full border-white/12 bg-[#04100b] pl-8 pr-7 text-[12px] text-white placeholder:text-slate-400"
                      />
                      {stateSearch && (
                        <button
                          type="button"
                          onClick={() => setStateSearch("")}
                          aria-label="Clear state search"
                          className="absolute right-2.5 top-2 cursor-pointer text-slate-400 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setMode((m) => (m === "pulse" ? "leader" : "pulse"))}
                      className={cn(
                        "hidden h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors sm:inline-flex",
                        mode === "pulse"
                          ? "border-[#10e87a]/50 bg-[#10e87a]/15 text-[#2ee88d]"
                          : "border-white/12 bg-[#04100b] text-slate-300 hover:text-white",
                      )}
                    >
                      {mode === "pulse" ? "Pulse overlay" : "Results map"}
                    </button>
                  </div>
                </div>

                {/* 5 Scope Pills */}
                <div className="no-scrollbar mt-3.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      ["state", "State"],
                      ["zone", "Geo-Political Zone"],
                      ["lga", "LGA"],
                      ["ward", "Ward"],
                      ["pu", "Polling Unit"],
                    ] as const
                  ).map(([id, label]) => {
                    const active = locationScope === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLocationScope(id)}
                        className={cn(
                          "shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors",
                          active
                            ? "border-[#10e87a] bg-[#10e87a] text-[#031a0f] shadow-[0_0_16px_-4px_rgba(16,232,122,0.7)]"
                            : "border-white/12 bg-[#04100b]/80 text-slate-300 hover:border-[#10e87a]/40 hover:text-white",
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* Instant Search Matches */}
                {stateSearch.trim().length > 0 && (
                  <div className="mt-3 max-h-44 divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/12 bg-[#04100b] scroll-glass">
                    {matchingStates.length === 0 ? (
                      <p className="px-3.5 py-3 text-[12px] text-slate-400">No state matches &ldquo;{stateSearch}&rdquo;</p>
                    ) : (
                      matchingStates.map((st) => (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => {
                            handleSelectState(st.code);
                            setStateSearch("");
                          }}
                          className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2 text-left text-[12.5px] hover:bg-white/[0.06]"
                        >
                          <span className="font-semibold text-white">
                            {st.name} <span className="font-normal text-slate-400">· {st.zone}</span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[#2ee88d]">
                            {fmt(st.puTotal)} PUs
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Zone Breakdown when Geo-Political Zone pill is active */}
              {locationScope === "zone" && !data.selectedState ? (
                <div className="mt-4 space-y-3">
                  <ZoneGrid
                    states={data.states}
                    zone={zone}
                    onZone={setZone}
                    stateZone={(c) => STATE_BY_CODE[c]?.zone}
                  />
                  {zone && (
                    <div className="grid max-h-[180px] gap-1.5 overflow-y-auto pt-1 sm:grid-cols-2 scroll-glass">
                      {data.states
                        .filter((s) => s.zone === zone)
                        .map((st) => (
                          <button
                            key={st.code}
                            type="button"
                            onClick={() => handleSelectState(st.code)}
                            className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#04100b] px-3 py-2 text-left text-[12px] hover:border-[#10e87a]/45"
                          >
                            <span className="font-semibold text-white">{st.name}</span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">{fmt(st.puTotal)} PUs</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {/* Map + Vertical Legend on Desktop */}
                  <div className="grid items-center gap-4 md:grid-cols-[1.45fr_0.55fr]">
                    <div className="relative">
                      <NigeriaMap
                        states={data.states}
                        selected={stateCode}
                        onSelect={(c) => handleSelectState(stateCode === c ? null : c)}
                        mode={mode}
                        zone={zone}
                        pulse={pulse?.byState}
                        tier={tier}
                        hideLegend
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-3 left-3 hidden h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#04100b]/85 text-[9.5px] font-bold text-slate-300 sm:flex"
                      >
                        <Compass className="h-3.5 w-3.5 text-[#10e87a]" />
                      </span>
                    </div>

                    {/* Desktop Vertical Status Legend matching reference */}
                    <div className="hidden space-y-2.5 text-[12px] md:block">
                      {MAP_LEGEND_ITEMS.map((item) => (
                        <div key={item.label} className="flex items-center gap-2.5 text-slate-200">
                          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", item.dot)} />
                          <span>{item.label}</span>
                        </div>
                      ))}
                      {!data.selectedState && (
                        <div className="pt-2">
                          <select
                            value={stateCode ?? ""}
                            onChange={(e) => handleSelectState(e.target.value || null)}
                            aria-label="Select state"
                            className="h-8 w-full rounded-lg border border-white/12 bg-[#04100b] px-2 text-[11.5px] font-medium text-slate-200 outline-none focus:border-[#10e87a]"
                          >
                            <option value="">All 37 states</option>
                            {STATES.map((s) => (
                              <option key={s.code} value={s.code}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mobile Horizontal Dot Legend matching iPhone reference */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-300 md:hidden">
                    {MAP_LEGEND_ITEMS.map((item) => (
                      <span key={item.label} className="inline-flex items-center gap-1.5">
                        <span className={cn("h-2 w-2 rounded-full", item.dot)} />
                        <span>{item.label === "Citizen-Verified" ? "Verified" : item.label}</span>
                      </span>
                    ))}
                  </div>

                  {/* Selected State / LGA / Ward / PU Drilldown */}
                  {data.selectedState ? (
                    <div className="space-y-2">
                      {(tier === "senate" || tier === "reps" || tier === "assembly") && data.race.constituencies.length > 0 && (
                        <select
                          value={constituency ?? ""}
                          onChange={(e) => setConstituency(e.target.value || null)}
                          className="h-8 w-full rounded-lg border border-white/12 bg-[#04100b] px-2.5 text-[12px] text-white outline-none focus:border-[#10e87a]"
                        >
                          <option value="">All {tier === "assembly" ? "LGAs" : "districts"} in {data.selectedState.name}</option>
                          {data.race.constituencies.map((c) => (
                            <option key={c} value={c}>
                              {titleCase(c)}
                            </option>
                          ))}
                        </select>
                      )}
                      <StateDrilldown
                        stateCode={data.selectedState.code}
                        stateName={data.selectedState.name}
                        tier={tier}
                        lgas={data.selectedState.lgas}
                        submissions={submissions}
                        q={stateSearch}
                        lga={selectedLga}
                        ward={selectedWard}
                        onSelectLga={(code) => {
                          setSelectedLga(code);
                          setSelectedWard(null);
                          if (code) setLocationScope("ward");
                        }}
                        onSelectWard={(code) => {
                          setSelectedWard(code);
                          if (code) setLocationScope("pu");
                        }}
                        onPU={(code) => setPuInspect({ code, tier })}
                        onClearState={() => handleSelectState(null)}
                      />
                    </div>
                  ) : (
                    (locationScope === "lga" || locationScope === "ward" || locationScope === "pu") && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#04100b]/80 px-3.5 py-2.5 text-[12px] text-slate-300">
                        <span>Tap any state on the map or pick below to browse {locationScope.toUpperCase()}s:</span>
                        <select
                          value=""
                          onChange={(e) => handleSelectState(e.target.value || null)}
                          aria-label="Pick state to drill down"
                          className="h-8 rounded-lg border border-white/12 bg-[#07140e] px-2.5 text-[12px] text-white outline-none focus:border-[#10e87a]"
                        >
                          <option value="">Choose state…</option>
                          {STATES.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  )}
                </div>
              )}
            </section>

            <CompactEvidenceStreamCard
              tier={tier}
              stateCode={stateCode}
              submissions={submissions}
              onInspectPU={(code, tId) => setPuInspect({ code, tier: tId })}
            />
          </div>

          <div className="order-6 flex flex-col gap-3.5 sm:gap-5">
            {/* BENTO ROW 3: Field Signals · Corroboration Queue · Exit-Poll Sentiment */}
            <div className="grid gap-3.5 sm:gap-5 md:grid-cols-3">
            <FieldSignalsCard
              pulse={pulse}
              stateCode={stateCode}
              timelineOpen={showTimelineDetail}
              onToggleTimeline={() => setShowTimelineDetail((v) => !v)}
            />
            <CorroborationQueueCard
              tier={tier}
              stateCode={stateCode}
              submissions={submissions}
              onInspectPU={(code) => setPuInspect({ code, tier })}
            />
            <ExitSentimentCard
              tier={tier}
              stateCode={stateCode}
              detailOpen={showSentimentDetail}
              onToggleDetail={() => setShowSentimentDetail((v) => !v)}
            />
          </div>

          {/* Optional Expandable Pulse Timeline & Full Exit Survey Breakdown */}
          <AnimatePresence initial={false}>
            {showTimelineDetail && (
              <motion.section
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5"
              >
                <p className="label-caps text-[#2ee88d]">Election-Day Pulse · 08:00 – 14:30 WAT</p>
                <div className="mt-3">
                  <PulseStrip
                    pulse={pulse}
                    stateCode={stateCode}
                    onMapPulse={() => setMode((m) => (m === "pulse" ? "leader" : "pulse"))}
                    mapPulse={mode === "pulse"}
                  />
                </div>
                <PulseTimeline pulses={pulses} stateCode={stateCode} />
              </motion.section>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {showSentimentDetail && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
              >
                <ExitSurveyPanel tier={tier} stateCode={stateCode} />
              </motion.div>
            )}
          </AnimatePresence>

          {/* LIVE PARTY STANDINGS / VOTE TABLE (shown when results exist or non-presidential detail) */}
          {scopeTally && scopeTally.reported > 0 && (
            <CandidateBars
              race={data.race}
              tally={scopeTally}
              tier={tier}
              stateName={data.selectedState?.name ?? null}
              onSelectCandidate={setSelectedCandidate}
            />
          )}

          {/* CONSTITUTIONAL 25% SPREAD DETAIL (shown when spread data has reported states or user inspects) */}
          {data.spread && scopeTally.reported > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5">
              <p className="label-caps text-[#2ee88d]">Constitutional 25% spread detail</p>
              <h3 className="mt-0.5 text-[16px] font-bold text-white">
                {data.spread.kind === "presidential"
                  ? "36 states + FCT breakdown (24 needed)"
                  : data.spread.scopeName + " LGA breakdown (" + data.spread.threshold + " of " + data.spread.units + " needed)"}
              </h3>
              <div className="mt-3">
                <SpreadTracker
                  spread={data.spread}
                  tier={tier}
                  race={data.race}
                  stateCode={stateCode}
                  onTier={(tId) => {
                    setTier(tId);
                    setConstituency(null);
                  }}
                  onPickState={(code) => {
                    if (data.spread?.kind === "presidential") {
                      handleSelectState(code);
                    }
                  }}
                />
              </div>
            </section>
          )}

          {/* STATE-BY-STATE LEADERBOARD */}
          <StateLeaderboard
            states={data.states}
            tier={tier}
            zone={zone}
            selectedState={stateCode}
            onSelectTier={(nextTier) => {
              setTier(nextTier);
              setConstituency(null);
            }}
            onSelectZone={setZone}
            onSelectState={(code) => {
              handleSelectState(stateCode === code ? null : code);
              if (stateCode !== code) {
                document.getElementById("location-explorer")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          />

          {/* SEARCHABLE INEC CANDIDATE & SLATE DIRECTORY */}
          <CandidateDirectory
            activeTier={tier}
            stateCode={stateCode}
            tally={scopeTally}
            onSelectCandidate={setSelectedCandidate}
          />

          {/* REFERENCE FOOTER */}
          <footer className="space-y-4 rounded-2xl border border-white/10 bg-[#07140e]/90 p-5 text-[12px] text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowParties((v) => !v)}
                className="cursor-pointer font-semibold text-white hover:text-[#2ee88d]"
              >
                {showParties ? "Hide" : "Show"} all {PARTIES.length} INEC-registered parties {showParties ? "↑" : "↓"}
              </button>
              <span className="font-mono text-[11px] tabular-nums">
                {fmt(data.directory.totals.pollingUnits)} INEC PUs · {fmt(data.directory.totals.lgas)} LGAs · {fmt(data.directory.totals.wards)} Wards
              </span>
            </div>

            {showParties && (
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {PARTIES.map((p) => (
                  <div key={p.acronym} className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#04100b] px-2.5 py-2">
                    <PartyLogo id={p.acronym} size={20} />
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-bold text-white">{p.acronym}</p>
                      <p className="truncate text-[10px] text-slate-400">{p.name}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 border-t border-white/10 pt-4 md:grid-cols-3">
              <div>
                <p className="font-semibold text-white">Consensus rules</p>
                <p className="mt-1 leading-relaxed">
                  Evidence-weighted: video (45), Form EC8A photo (40), GPS ≤500m (15). Citizen-Verified requires ≥{data.rules.quorumCount} matching proof-backed reports (≥{data.rules.quorumWeight} pts). Conflicting proof flags Disputed.
                </p>
              </div>
              <div>
                <p className="font-semibold text-white">Official INEC reference data</p>
                <p className="mt-1 leading-relaxed">
                  Parties &amp; logos from inecnigeria.org/parties; candidate lists from INEC final publications; 177,299 PUs from INEC CVR ({data.directory.retrievedAt}).
                </p>
              </div>
              <div>
                <p className="font-semibold text-white">Disclaimer</p>
                <p className="mt-1 leading-relaxed">{data.disclaimer}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[12px]">
              <div className="flex items-center gap-2.5">
                <Emblem size={22} />
                <span className="font-bold text-white">weRev</span>
                <span className="text-white/20">|</span>
                <span className="text-slate-300">Trusted. Transparent. For a Better Nigeria.</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-400">
                <span>Powered by</span>
                <span className="font-bold text-white">weRev</span>
                <Emblem size={16} />
              </div>
            </div>
            </footer>
          </div>
        </main>

        {puInspect && (
          <PUDrawer
            puId={puInspect.code}
            tier={puInspect.tier}
            onClose={() => setPuInspect(null)}
            refreshKey={submissions.length}
          />
        )}

        {selectedCandidate && (
          <CandidateProfileModal
            key={selectedCandidate.candidate.party + selectedCandidate.tier + (selectedCandidate.stateName ?? "")}
            item={selectedCandidate}
            onClose={() => setSelectedCandidate(null)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
