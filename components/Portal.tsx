"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PARTIES, STATE_BY_CODE, STATES, TIERS, titleCase, type TierId, type Zone } from "@/lib/data";
import type { LgaSummary, ResultsPayload } from "@/lib/store";
import type { ConsensusStatus } from "@/lib/consensus";
import type { PulsePayload } from "@/lib/pulse";
import NigeriaMap, { ZoneGrid, type MapMode } from "./NigeriaMap";
import HeroScoreboard from "./HeroScoreboard";
import CandidateBars from "./CandidateBars";
import EvidenceFeed from "./EvidenceFeed";
import PUDrawer from "./PUDrawer";
import SpreadTracker from "./SpreadTracker";
import { PulseStrip, WitnessQueue } from "./LiveOps";
import { Emblem, PartyBadge, PartyLogo, StatusChip, fmt } from "./ui";

const BOT_URL = "https://t.me/Ourvotesmustcount_bot";

function watTime(ts: number): string {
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
    return "WAT";
  }
}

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
  onPU,
}: {
  stateCode: string;
  stateName: string;
  tier: TierId;
  lgas: LgaSummary[];
  onPU: (code: string) => void;
}) {
  const [lga, setLga] = useState<string | null>(null);
  const [ward, setWard] = useState<string | null>(null);
  const [wards, setWards] = useState<WardRow[] | null>(null);
  const [pus, setPus] = useState<PuRow[] | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    setLga(null);
    setWard(null);
    setWards(null);
    setPus(null);
    setQ("");
  }, [stateCode, tier]);

  useEffect(() => {
    if (!lga) return;
    let alive = true;
    setWards(null);
    fetch("/api/polling-units?state=" + stateCode + "&lga=" + lga + "&tier=" + tier)
      .then((r) => r.json())
      .then((d) => {
        if (alive) setWards(d.wards ?? []);
      });
    return () => {
      alive = false;
    };
  }, [stateCode, lga, tier]);

  useEffect(() => {
    if (!lga || !ward) return;
    let alive = true;
    setPus(null);
    fetch("/api/polling-units?state=" + stateCode + "&lga=" + lga + "&ward=" + ward + "&tier=" + tier)
      .then((r) => r.json())
      .then((d) => {
        if (alive) setPus(d.pus ?? []);
      });
    return () => {
      alive = false;
    };
  }, [stateCode, lga, ward, tier]);

  const ql = q.trim().toLowerCase();
  const filt = <T extends { name: string }>(xs: T[]) => (ql ? xs.filter((x) => x.name.toLowerCase().includes(ql)) : xs);
  const lgaName = lgas.find((x) => x.code === lga)?.name;
  const wardName = wards?.find((x) => x.code === ward)?.name;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-400">
        <button
          onClick={() => {
            setLga(null);
            setWard(null);
            setQ("");
          }}
          className={!lga ? "font-semibold text-white" : "hover:text-white"}
        >
          {stateName} ({lgas.length} LGAs)
        </button>
        {lga && (
          <>
            <span className="text-slate-600">/</span>
            <button
              onClick={() => {
                setWard(null);
                setQ("");
              }}
              className={!ward ? "font-semibold text-white" : "hover:text-white"}
            >
              {titleCase(lgaName ?? lga)}
            </button>
          </>
        )}
        {ward && (
          <>
            <span className="text-slate-600">/</span>
            <span className="font-semibold text-white">{titleCase(wardName ?? ward)}</span>
          </>
        )}
      </div>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={lga ? (ward ? "Filter polling units..." : "Filter wards...") : "Filter LGAs..."}
        className="w-full rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[12px] text-white placeholder-slate-500 outline-none focus:border-white/25"
      />

      <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
        {!lga &&
          filt(lgas).map((l) => (
            <button
              key={l.code}
              onClick={() => {
                setLga(l.code);
                setQ("");
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-left transition hover:bg-white/[0.06]"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-white">{titleCase(l.name)}</span>
                <span className="text-[10.5px] text-slate-500">
                  {l.wards} wards · {fmt(l.pus)} PUs
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-slate-400">
                {l.leader && <PartyBadge id={l.leader} small />}
                {l.reported > 0 ? l.reported + "/" + l.pus : "0"}
              </span>
            </button>
          ))}

        {lga && !ward && (
          <>
            {!wards && <div className="h-14 animate-pulse rounded-xl bg-white/[0.03]" />}
            {wards &&
              filt(wards).map((w) => (
                <button
                  key={w.code}
                  onClick={() => {
                    setWard(w.code);
                    setQ("");
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-left transition hover:bg-white/[0.06]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-white">{titleCase(w.name)}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      RA {w.code} · {w.pus} PUs
                    </span>
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-400">{w.reported || "0"}</span>
                </button>
              ))}
          </>
        )}

        {lga && ward && (
          <>
            {!pus && <div className="h-14 animate-pulse rounded-xl bg-white/[0.03]" />}
            {pus &&
              filt(pus).map((p) => (
                <button
                  key={p.code}
                  onClick={() => onPU(p.code)}
                  className="group flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-left transition hover:bg-white/[0.06]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-medium text-slate-200 group-hover:text-white">
                      {p.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {p.code} · {p.submissions} reports
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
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
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [constituency, setConstituency] = useState<string | null>(null);
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [pulse, setPulse] = useState<PulsePayload | null>(null);
  const [mode, setMode] = useState<MapMode>("leader");
  const [zone, setZone] = useState<Zone | null>(null);
  const [puInspect, setPuInspect] = useState<{ code: string; tier: TierId } | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [showParties, setShowParties] = useState(false);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ tier });
    if (stateCode) q.set("state", stateCode);
    if (constituency) q.set("constituency", constituency);
    const pq = new URLSearchParams();
    if (stateCode) pq.set("state", stateCode);
    const [r, pr] = await Promise.all([
      fetch("/api/results?" + q.toString(), { cache: "no-store" }),
      fetch("/api/pulse?" + pq.toString(), { cache: "no-store" }),
    ]);
    if (r.ok) {
      setData((await r.json()) as ResultsPayload);
      setTick((n) => n + 1);
    }
    if (pr.ok) setPulse((await pr.json()) as PulsePayload);
  }, [tier, stateCode, constituency]);

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const currentTierMeta = TIERS.find((t) => t.id === tier) ?? TIERS[0];
  const scopeTally = data?.selectedState ? data.selectedState.tally : data?.national;
  const visibleStates = (data?.states ?? []).filter((s) => !zone || s.zone === zone);

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100">
      {/* 1. SLIM STICKY TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070a10]/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <Emblem size={30} />
              <span className="text-[17px] font-bold tracking-tight text-white">weRev</span>
            </Link>

            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-[0_0_16px_-2px_rgba(225,29,72,0.8)]">
              <span className="h-1.5 w-1.5 rounded-full bg-white live-dot" />
              Live
            </span>

            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-[12px] font-medium text-slate-300">
                Updated {watTime(data?.updatedAt ?? now)}
              </p>
              <p className="truncate text-[10.5px] text-slate-500">
                Unofficial citizen-monitored results · evidence-verified
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              href="/evidence"
              className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-[12px] font-semibold text-slate-200 transition hover:bg-white/[0.1] hover:text-white"
            >
              Live evidence
            </Link>
            <a
              href={BOT_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-[12px] font-semibold text-[#05140c] transition hover:bg-emerald-400"
            >
              <span className="sm:hidden">Report PU</span>
              <span className="hidden sm:inline">Report from your polling unit</span>
            </a>
          </div>
        </div>
      </header>

      {/* 2. GOOGLE-STYLE UNDERLINE TIER TABS */}
      <nav aria-label="Election tiers" className="border-b border-white/[0.08] bg-[#0a0e16]">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="-mb-px flex items-center gap-1 overflow-x-auto no-scrollbar sm:gap-2">
            {TIERS.map((t) => {
              const active = tier === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setTier(t.id);
                    setConstituency(null);
                  }}
                  className={
                    "shrink-0 border-b-[2.5px] px-3 py-3 text-[13.5px] font-semibold transition sm:px-4 " +
                    (active
                      ? "border-sky-400 text-white"
                      : "border-transparent text-slate-400 hover:border-white/20 hover:text-slate-200")
                  }
                >
                  {t.id === "reps" ? "House of Reps" : t.label}
                </button>
              );
            })}
          </div>

          <div className="hidden shrink-0 items-center gap-2 text-[11.5px] text-slate-400 md:flex">
            {currentTierMeta.electionDate ? (
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 tabular-nums">
                {currentTierMeta.electionDate} · <strong className="text-slate-200">{daysUntil(currentTierMeta.electionDate, now)}d</strong>
              </span>
            ) : (
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1">
                {currentTierMeta.conductedBy}
              </span>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile source & updated strip */}
      <div className="border-b border-white/[0.06] bg-[#080b12] px-4 py-1.5 text-[11px] text-slate-400 sm:hidden">
        <span>Updated {watTime(data?.updatedAt ?? now)}</span>
        <span className="mx-1.5 text-slate-600">·</span>
        <span>Unofficial citizen-monitored results</span>
      </div>

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-5 sm:space-y-7 sm:px-6 sm:py-7">
        {!data ? (
          <div className="space-y-5">
            <div className="h-[280px] animate-pulse rounded-[22px] bg-white/[0.03]" />
            <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr]">
              <div className="h-[420px] animate-pulse rounded-[22px] bg-white/[0.03]" />
              <div className="h-[420px] animate-pulse rounded-[22px] bg-white/[0.03]" />
            </div>
          </div>
        ) : (
          <>
            {/* 3. HERO SCOREBOARD */}
            <HeroScoreboard
              data={data}
              tier={tier}
              stateCode={stateCode}
              onClearState={() => {
                setStateCode(null);
                setConstituency(null);
              }}
            />

            {/* 4. MAP + STATE RESULTS ROW */}
            <section className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr] lg:items-start">
              {/* Left: Real-geography Nigeria Map coloured by leading party */}
              <div className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[17px] font-bold tracking-tight text-white">
                      {mode === "pulse" ? "Election-Day Pulse map" : "Results by state"}
                    </h2>
                    <p className="text-[12px] text-slate-400">
                      {zone ? "Filtered to " + zone + " · " : ""}
                      Tap any state to inspect its LGAs, wards and polling units
                    </p>
                  </div>
                  <div className="inline-flex rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5 text-[11.5px] font-semibold">
                    <button
                      onClick={() => setMode("leader")}
                      className={"rounded-full px-3 py-1 transition " + (mode !== "pulse" ? "bg-white text-[#0b101b]" : "text-slate-400 hover:text-white")}
                    >
                      Party
                    </button>
                    <button
                      onClick={() => setMode("pulse")}
                      className={"rounded-full px-3 py-1 transition " + (mode === "pulse" ? "bg-white text-[#0b101b]" : "text-slate-400 hover:text-white")}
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

              {/* Right: State Results list + "All states" dropdown */}
              <div className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-bold tracking-tight text-white">State results</h2>
                  <select
                    value={stateCode ?? ""}
                    onChange={(e) => {
                      setStateCode(e.target.value || null);
                      setConstituency(null);
                    }}
                    aria-label="Select state"
                    className="rounded-full border border-white/[0.15] bg-[#141d2e] px-3 py-1.5 text-[12px] font-semibold text-white outline-none focus:border-sky-400"
                  >
                    <option value="">All states (37)</option>
                    {STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Constituency picker when on Senate / House of Reps and a state is selected */}
                {data.selectedState && (tier === "senate" || tier === "reps") && data.race.constituencies.length > 0 && (
                  <div className="mt-3">
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {tier === "senate" ? "Senatorial district" : "Federal constituency"}
                    </label>
                    <select
                      value={constituency ?? ""}
                      onChange={(e) => setConstituency(e.target.value || null)}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#141d2e] px-3 py-2 text-[12.5px] text-white outline-none focus:border-sky-400"
                    >
                      <option value="">All districts in {data.selectedState.name}</option>
                      {data.race.constituencies.map((c) => (
                        <option key={c} value={c}>
                          {titleCase(c)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mt-3">
                  {data.selectedState ? (
                    <StateDrilldown
                      stateCode={data.selectedState.code}
                      stateName={data.selectedState.name}
                      tier={tier}
                      lgas={data.selectedState.lgas}
                      onPU={(code) => setPuInspect({ code, tier })}
                    />
                  ) : (
                    <div className="max-h-[430px] divide-y divide-white/[0.05] overflow-y-auto pr-1">
                      {visibleStates.map((st) => (
                        <button
                          key={st.code}
                          onClick={() => {
                            setStateCode(st.code);
                            setConstituency(null);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-1.5 py-2.5 text-left transition hover:bg-white/[0.04]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-white">
                              {st.name}
                              {st.govOffCycle && (
                                <span className="ml-1.5 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-normal text-slate-400">
                                  Off-cycle
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {st.zone} · {fmt(st.puTotal)} PUs
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-right">
                            {st.leader ? (
                              <PartyBadge id={st.leader} small />
                            ) : st.pendingLeader ? (
                              <PartyBadge id={st.pendingLeader} small />
                            ) : (
                              <span className="text-[11px] text-slate-500">No results</span>
                            )}
                            <span className="w-12 font-mono text-[11px] tabular-nums text-slate-400">
                              {st.reported > 0 ? Math.round(st.coverage * 100) + "%" : "0%"}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 5. CANDIDATE RACE BARS (Marketing Mind style) */}
            {scopeTally && <CandidateBars race={data.race} tally={scopeTally} tier={tier} />}

            {/* 6. LIVE EVIDENCE FEED (Public uploaded videos & Form EC8A photos) */}
            <EvidenceFeed
              stateCode={stateCode}
              tier={tier}
              onInspectPU={(code, t) => setPuInspect({ code, tier: t })}
            />

            {/* 7. SECONDARY / TERTIARY SECTIONS (Demoted below the fold, clean & compact) */}
            <div className="space-y-6 border-t border-white/[0.08] pt-8">
              {/* Election-Day Pulse + Needs-a-Second-Witness */}
              <div className="space-y-5">
                <section className="rounded-[20px] border border-white/[0.07] bg-[#0c111b] p-4 sm:p-5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Election-Day Pulse · 8:00 AM – 2:30 PM WAT
                  </p>
                  <h3 className="mt-0.5 text-[16px] font-bold text-white">Live polling-unit field signals</h3>
                  <div className="mt-3">
                    <PulseStrip
                      pulse={pulse}
                      stateCode={stateCode}
                      onMapPulse={() => setMode((m) => (m === "pulse" ? "leader" : "pulse"))}
                      mapPulse={mode === "pulse"}
                    />
                  </div>
                </section>

                <section className="rounded-[20px] border border-white/[0.07] bg-[#0c111b] p-4 sm:p-5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Corroboration radar
                  </p>
                  <h3 className="mt-0.5 text-[16px] font-bold text-white">Needs a second witness</h3>
                  <div className="mt-3">
                    <WitnessQueue
                      tier={tier}
                      stateCode={stateCode}
                      onOpenPU={(code) => setPuInspect({ code, tier })}
                    />
                  </div>
                </section>
              </div>

              {/* Detailed Constitutional 25% Spread Grid (for Presidential or selected Gov state) */}
              {data.spread && (
                <section className="rounded-[20px] border border-white/[0.07] bg-[#0c111b] p-4 sm:p-5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Constitutional 25% spread detail
                  </p>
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
                      onTier={(t) => {
                        setTier(t);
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

              {/* 6 Geopolitical Zones */}
              <section className="rounded-[20px] border border-white/[0.07] bg-[#0c111b] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Regional breakdown
                    </p>
                    <h3 className="mt-0.5 text-[16px] font-bold text-white">Six geopolitical zones</h3>
                  </div>
                  {zone && (
                    <button
                      onClick={() => setZone(null)}
                      className="text-[12px] font-medium text-sky-400 hover:text-sky-300"
                    >
                      Clear zone filter ×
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

              {/* Collapsible Registered Parties + Methodology Footer */}
              <footer className="space-y-4 rounded-[20px] border border-white/[0.07] bg-[#0b1019] p-5 text-[12px] text-slate-400">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => setShowParties((v) => !v)}
                    className="font-semibold text-slate-200 hover:text-white"
                  >
                    {showParties ? "Hide" : "Show"} all {PARTIES.length} INEC-registered political parties {showParties ? "↑" : "↓"}
                  </button>
                  <span className="font-mono text-[11px] text-slate-500">
                    {fmt(data.directory.totals.pollingUnits)} INEC PUs · {fmt(data.directory.totals.lgas)} LGAs · {fmt(data.directory.totals.wards)} Wards
                  </span>
                </div>

                {showParties && (
                  <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {PARTIES.map((p) => (
                      <div key={p.acronym} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                        <PartyLogo id={p.acronym} size={22} />
                        <div className="min-w-0">
                          <p className="truncate text-[11.5px] font-bold text-white">{p.acronym}</p>
                          <p className="truncate text-[10px] text-slate-500">{p.name}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-4 border-t border-white/[0.06] pt-4 md:grid-cols-3">
                  <div>
                    <p className="font-semibold text-slate-200">Consensus rules</p>
                    <p className="mt-1 leading-relaxed">
                      Evidence-weighted: video (45), Form EC8A photo (40), GPS ≤500m (15). Citizen-Verified requires ≥{data.rules.quorumCount} matching proof-backed reports (≥{data.rules.quorumWeight} pts). Conflicting proof flags Disputed.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-200">Official INEC reference data</p>
                    <p className="mt-1 leading-relaxed">
                      Parties &amp; logos from inecnigeria.org/parties; candidate lists from INEC final publications; 177,299 PUs from INEC CVR ({data.directory.retrievedAt}).
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-200">Disclaimer</p>
                    <p className="mt-1 leading-relaxed">{data.disclaimer}</p>
                  </div>
                </div>
              </footer>
            </div>
          </>
        )}
      </main>

      {puInspect && (
        <PUDrawer
          puId={puInspect.code}
          tier={puInspect.tier}
          onClose={() => setPuInspect(null)}
          refreshKey={tick}
        />
      )}
    </div>
  );
}
