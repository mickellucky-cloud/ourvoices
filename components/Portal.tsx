"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FilePlus2, FlaskConical, X } from "lucide-react";
import { PARTIES, STATE_BY_CODE, STATES, TIERS, ZONES, titleCase, type TierId, type Zone } from "@/lib/data";
import { aggregatePulse, aggregateResults, type StoredSubmission } from "@/lib/aggregate";
import { computeConsensus, type ConsensusStatus } from "@/lib/consensus";
import { computeSpread, governorshipThreshold } from "@/lib/spread";
import type { LgaSummary } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import { NewsroomHeader } from "./NewsroomHeader";
import { t } from "@/lib/i18n";
import NigeriaMap, { ZoneGrid, type MapMode } from "./NigeriaMap";
import HeroScoreboard from "./HeroScoreboard";
import CandidateBars from "./CandidateBars";
import CandidateDirectory from "./CandidateDirectory";
import CandidateProfileModal, { type CandidateModalPayload } from "./CandidateProfileModal";
import EvidenceFeed from "./EvidenceFeed";
import ExitSurveyPanel from "./ExitSurveyPanel";
import PulseTimeline from "./PulseTimeline";
import PUDrawer from "./PUDrawer";
import SpreadTracker from "./SpreadTracker";
import { PulseStrip, WitnessQueue } from "./LiveOps";
import { PartyBadge, PartyLogo, StatusChip, fmt } from "./ui";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";

function daysUntil(iso: string, now: number): number {
  const ms = Math.max(0, new Date(iso + "T08:00:00+01:00").getTime() - now);
  return Math.floor(ms / 86_400_000);
}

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
  onPU,
}: {
  stateCode: string;
  stateName: string;
  tier: TierId;
  lgas: LgaSummary[];
  submissions: StoredSubmission[];
  onPU: (code: string) => void;
}) {
  const [lga, setLga] = useState<string | null>(null);
  const [ward, setWard] = useState<string | null>(null);
  const [rawWards, setRawWards] = useState<{ code: string; name: string; pollingUnits: number }[] | null>(null);
  const [rawPus, setRawPus] = useState<{ code: string; name: string }[] | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    setLga(null);
    setWard(null);
    setRawWards(null);
    setRawPus(null);
    setQ("");
  }, [stateCode, tier]);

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
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
        <button
          type="button"
          onClick={() => {
            setLga(null);
            setWard(null);
            setQ("");
          }}
          className={cn("cursor-pointer", !lga ? "font-semibold text-foreground" : "hover:text-foreground")}
        >
          {stateName} ({lgas.length} LGAs)
        </button>
        {lga && (
          <>
            <span>/</span>
            <button
              type="button"
              onClick={() => {
                setWard(null);
                setQ("");
              }}
              className={cn("cursor-pointer", !ward ? "font-semibold text-foreground" : "hover:text-foreground")}
            >
              {titleCase(lgaName ?? lga)}
            </button>
          </>
        )}
        {ward && (
          <>
            <span>/</span>
            <span className="font-semibold text-foreground">{titleCase(wardName ?? ward)}</span>
          </>
        )}
      </div>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={lga ? (ward ? "Filter polling units..." : "Filter wards...") : "Filter LGAs..."}
        className="h-8 text-[12px]"
      />

      <div className="max-h-[360px] divide-y divide-border/70 overflow-y-auto pr-1 scroll-glass">
        {!lga &&
          filt(lgas).map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setLga(l.code);
                setQ("");
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2.5 text-left transition-colors hover:bg-muted/50"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-foreground">{titleCase(l.name)}</span>
                <span className="text-[11px] text-muted-foreground">
                  {l.wards} wards · {fmt(l.pus)} PUs
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                {l.leader && <PartyBadge id={l.leader} small />}
                {l.reported > 0 ? l.reported + "/" + l.pus : "0"}
              </span>
            </button>
          ))}

        {lga && !ward && (
          <>
            {!wards && <div className="h-14 animate-pulse rounded-md bg-muted" />}
            {wards &&
              filt(wards).map((w) => (
                <button
                  key={w.code}
                  type="button"
                  onClick={() => {
                    setWard(w.code);
                    setQ("");
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2.5 text-left transition-colors hover:bg-muted/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-foreground">{titleCase(w.name)}</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">
                      RA {w.code} · {w.pus} PUs
                    </span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{w.reported || "0"}</span>
                </button>
              ))}
          </>
        )}

        {lga && ward && (
          <>
            {!pus && <div className="h-14 animate-pulse rounded-md bg-muted" />}
            {pus &&
              filt(pus).map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => onPU(p.code)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-2.5 text-left transition-colors hover:bg-muted/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-medium text-foreground">{p.name}</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">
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

export default function Portal() {
  const { submissions, pulses, lang, demoMode, setDemoMode, liveCount } = useLiveData();
  const labels = t(lang);
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [constituency, setConstituency] = useState<string | null>(null);
  const [mode, setMode] = useState<MapMode>("leader");
  const [zone, setZone] = useState<Zone | null>(null);
  const [puInspect, setPuInspect] = useState<{ code: string; tier: TierId } | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateModalPayload | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [showParties, setShowParties] = useState(false);
  const [dismissedEmptyBanner, setDismissedEmptyBanner] = useState(false);
  const [rawStateLgas, setRawStateLgas] = useState<{ code: string; name: string; wards: number; pollingUnits: number }[]>([]);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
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

  const currentTierMeta = TIERS.find((x) => x.id === tier) ?? TIERS[0];
  const scopeTally = data.selectedState ? data.selectedState.tally : data.national;
  const visibleStates = data.states.filter((s) => !zone || s.zone === zone);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* SINGLE COMPACT STICKY NEWSROOM TOP BAR (replaces 4 stacked strips) */}
      <NewsroomHeader active="home" onInspectPU={(code) => setPuInspect({ code, tier })} />

      <main className="mx-auto max-w-[1440px] space-y-6 px-3.5 py-4 sm:px-6 sm:py-6">
        {/* Inline underline election tier bar — zero extra sticky chrome */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <div role="tablist" aria-label="Election tiers" className="-mb-px flex items-center gap-1 overflow-x-auto no-scrollbar sm:gap-2">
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
                    "shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-2.5 pb-2.5 pt-1 text-[13px] font-semibold transition-colors sm:px-3",
                    active
                      ? "border-info text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                  )}
                >
                  {item.id === "reps" ? "House of Reps" : item.id === "assembly" ? "State Assembly" : item.label}
                </button>
              );
            })}
          </div>

          <div className="hidden items-center gap-3 pb-2 text-[11.5px] text-muted-foreground md:flex">
            {currentTierMeta.electionDate ? (
              <span className="font-mono tabular-nums">
                {currentTierMeta.electionDate}
                {now !== null && (
                  <>
                    {" · "}
                    <span className="font-semibold text-foreground">{daysUntil(currentTierMeta.electionDate, now)}d</span>
                  </>
                )}
              </span>
            ) : (
              <span>{currentTierMeta.conductedBy}</span>
            )}
            {!demoMode && scopeTally.reported === 0 && (
              <>
                <span className="text-border">·</span>
                <button
                  type="button"
                  onClick={() => setDemoMode(true)}
                  className="cursor-pointer font-medium text-info underline-offset-4 hover:underline"
                >
                  Preview Demo Data
                </button>
              </>
            )}
          </div>
        </div>

        {/* 0. EMPTY-STATE LIVE ZEROES BANNER */}
        {!demoMode && liveCount === 0 && !dismissedEmptyBanner && (
          <div
            role="region"
            aria-label="Live database status and demo preview"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/35 bg-info/[0.08] px-4 py-3 text-[12.5px] text-sky-100"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-info" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">
                  Live 2027 Election-Day counts are at 0 pending polling-unit submissions
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  Preview synthetic 37-state reports locally across all INEC tiers, or submit the first verified Form EC8A report.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => setDemoMode(true)}
                className="bg-info text-info-foreground hover:bg-info/90"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Preview Demo Data
              </Button>
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href="/miniapp">
                  <FilePlus2 className="h-3.5 w-3.5 text-verified" />
                  Submit PU Report
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setDismissedEmptyBanner(true)}
                aria-label="Dismiss demo preview notice"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* 1. HERO SCOREBOARD (immediately above the fold) */}
        <HeroScoreboard
          data={data}
          tier={tier}
          stateCode={stateCode}
          onClearState={() => {
            setStateCode(null);
            setConstituency(null);
          }}
          onSelectCandidate={setSelectedCandidate}
        />

        {/* 2. MAP + STATE RESULTS ROW */}
        <section className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr] lg:items-start">
          <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="text-[16px] font-bold tracking-tight text-foreground">
                  {mode === "pulse" ? "Election-Day Pulse map" : labels.resultsByState}
                </h2>
                <p className="text-[12px] text-muted-foreground">
                  {zone ? "Filtered to " + zone + " · " : ""}
                  Select any state to inspect LGAs, wards and polling units
                </p>
              </div>
              <div className="inline-flex rounded-md border border-border bg-muted p-0.5 text-[11.5px] font-medium">
                <button
                  type="button"
                  onClick={() => setMode("leader")}
                  className={cn(
                    "cursor-pointer rounded-sm px-2.5 py-1 transition-colors",
                    mode !== "pulse" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Party
                </button>
                <button
                  type="button"
                  onClick={() => setMode("pulse")}
                  className={cn(
                    "cursor-pointer rounded-sm px-2.5 py-1 transition-colors",
                    mode === "pulse" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Pulse
                </button>
              </div>
            </div>

            <NigeriaMap
              states={data.states}
              selected={stateCode}
              onSelect={(c) => {
                setStateCode((prev) => (prev === c ? null : c));
                setConstituency(null);
              }}
              mode={mode}
              zone={zone}
              pulse={pulse?.byState}
              tier={tier}
            />
          </div>

          <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="text-[16px] font-bold tracking-tight text-foreground">{labels.stateResults}</h2>
              <select
                value={stateCode ?? ""}
                onChange={(e) => {
                  setStateCode(e.target.value || null);
                  setConstituency(null);
                }}
                aria-label="Select state"
                className="h-8 rounded-md border border-input bg-background px-2.5 text-[12px] font-medium text-foreground outline-none focus:border-info"
              >
                <option value="">All states (37)</option>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {data.selectedState && (tier === "senate" || tier === "reps" || tier === "assembly") && data.race.constituencies.length > 0 && (
              <div className="mt-3">
                <label className="label-caps mb-1 block">
                  {tier === "senate" ? "Senatorial district" : tier === "assembly" ? "Assembly area / LGA" : "Federal constituency"}
                </label>
                <select
                  value={constituency ?? ""}
                  onChange={(e) => setConstituency(e.target.value || null)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-[12.5px] text-foreground outline-none focus:border-info"
                >
                  <option value="">All {tier === "assembly" ? "LGAs" : "districts"} in {data.selectedState.name}</option>
                  {data.race.constituencies.map((c) => (
                    <option key={c} value={c}>
                      {titleCase(c)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!data.selectedState && (
              <div className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setZone(null)}
                  className={cn(
                    "shrink-0 cursor-pointer rounded-sm border px-2 py-1 text-[11px] font-medium transition-colors",
                    !zone
                      ? "border-info/50 bg-info/15 text-foreground"
                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                  )}
                >
                  All (37)
                </button>
                {ZONES.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZone((prev) => (prev === z ? null : z))}
                    className={cn(
                      "shrink-0 cursor-pointer rounded-sm border px-2 py-1 text-[11px] font-medium transition-colors",
                      zone === z
                        ? "border-info/50 bg-info/15 text-foreground"
                        : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {z.replace("North ", "N. ").replace("South ", "S. ")}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3">
              {data.selectedState ? (
                <StateDrilldown
                  stateCode={data.selectedState.code}
                  stateName={data.selectedState.name}
                  tier={tier}
                  lgas={data.selectedState.lgas}
                  submissions={submissions}
                  onPU={(code) => setPuInspect({ code, tier })}
                />
              ) : (
                <div className="max-h-[400px] divide-y divide-border/70 overflow-y-auto pr-1 scroll-glass">
                  {visibleStates.map((st) => {
                    const statusLabel =
                      tier === "assembly"
                        ? st.code === "FC"
                          ? "No Assembly"
                          : null
                        : tier === "governorship" && st.govOffCycle
                          ? st.code === "FC"
                            ? "FCT"
                            : "Off-cycle"
                          : null;
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => {
                          setStateCode(st.code);
                          setConstituency(null);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-1.5 py-2.5 text-left transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-foreground">
                            {st.name}
                            {statusLabel && (
                              <span className="ml-2 text-[10.5px] font-normal text-muted-foreground">
                                {statusLabel}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {st.zone} · {fmt(st.puTotal)} PUs
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 text-right">
                          {st.leader ? (
                            <PartyBadge id={st.leader} small />
                          ) : st.pendingLeader ? (
                            <PartyBadge id={st.pendingLeader} small />
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                          <span className="w-10 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                            {st.reported > 0 ? Math.round(st.coverage * 100) + "%" : "0%"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3. BROADCAST CANDIDATE VOTE TABLE (flat horizontal meters) */}
        {scopeTally && (
          <CandidateBars
            race={data.race}
            tally={scopeTally}
            tier={tier}
            stateName={data.selectedState?.name ?? null}
            onSelectCandidate={setSelectedCandidate}
          />
        )}

        {/* 3b. SEARCHABLE CANDIDATE & SLATE DIRECTORY (Presidential, Governorship, Senate, Reps & State Assembly) */}
        <CandidateDirectory
          activeTier={tier}
          stateCode={stateCode}
          tally={scopeTally}
          onSelectCandidate={setSelectedCandidate}
        />

        {/* 4. LIVE EVIDENCE FEED */}
        <EvidenceFeed
          stateCode={stateCode}
          tier={tier}
          onInspectPU={(code, tId) => setPuInspect({ code, tier: tId })}
        />

        {/* 5. SECONDARY SECTIONS */}
        <div className="space-y-5 border-t border-border pt-6">
          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <p className="label-caps">Election-Day Pulse · 08:00 – 14:30 WAT</p>
            <h3 className="mt-0.5 text-[16px] font-bold text-foreground">{labels.pulseTitle}</h3>
            <div className="mt-3">
              <PulseStrip
                pulse={pulse}
                stateCode={stateCode}
                onMapPulse={() => setMode((m) => (m === "pulse" ? "leader" : "pulse"))}
                mapPulse={mode === "pulse"}
              />
            </div>
            <PulseTimeline pulses={pulses} stateCode={stateCode} />
          </section>

          <ExitSurveyPanel tier={tier} stateCode={stateCode} />

          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <p className="label-caps">Corroboration radar</p>
            <h3 className="mt-0.5 text-[16px] font-bold text-foreground">{labels.witnessTitle}</h3>
            <div className="mt-3">
              <WitnessQueue
                tier={tier}
                stateCode={stateCode}
                onOpenPU={(code) => setPuInspect({ code, tier })}
              />
            </div>
          </section>

          {data.spread && (
            <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
              <p className="label-caps">Constitutional 25% spread detail</p>
              <h3 className="mt-0.5 text-[16px] font-bold text-foreground">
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
                      setStateCode(code);
                      setConstituency(null);
                    }
                  }}
                />
              </div>
            </section>
          )}

          <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="label-caps">Regional breakdown</p>
                <h3 className="mt-0.5 text-[16px] font-bold text-foreground">Six geopolitical zones</h3>
              </div>
              {zone && (
                <button
                  type="button"
                  onClick={() => setZone(null)}
                  className="cursor-pointer text-[12px] font-medium text-info hover:text-sky-200"
                >
                  Clear filter ×
                </button>
              )}
            </div>
            <ZoneGrid
              states={data.states}
              zone={zone}
              onZone={setZone}
              stateZone={(c) => STATE_BY_CODE[c]?.zone}
            />
          </section>

          <footer className="space-y-4 rounded-lg border border-border bg-card p-5 text-[12px] text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowParties((v) => !v)}
                className="cursor-pointer font-semibold text-foreground hover:text-info"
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
                  <div key={p.acronym} className="flex items-center gap-2 rounded-md border border-border bg-background/40 px-2.5 py-2">
                    <PartyLogo id={p.acronym} size={20} />
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-bold text-foreground">{p.acronym}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{p.name}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-3">
              <div>
                <p className="font-semibold text-foreground">Consensus rules</p>
                <p className="mt-1 leading-relaxed">
                  Evidence-weighted: video (45), Form EC8A photo (40), GPS ≤500m (15). Citizen-Verified requires ≥{data.rules.quorumCount} matching proof-backed reports (≥{data.rules.quorumWeight} pts). Conflicting proof flags Disputed.
                </p>
              </div>
              <div>
                <p className="font-semibold text-foreground">Official INEC reference data</p>
                <p className="mt-1 leading-relaxed">
                  Parties &amp; logos from inecnigeria.org/parties; candidate lists from INEC final publications; 177,299 PUs from INEC CVR ({data.directory.retrievedAt}).
                </p>
              </div>
              <div>
                <p className="font-semibold text-foreground">Disclaimer</p>
                <p className="mt-1 leading-relaxed">{data.disclaimer}</p>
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
  );
}
