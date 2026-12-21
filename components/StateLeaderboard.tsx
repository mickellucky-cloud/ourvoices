"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, ChevronRight, ChevronUp, MapPin, Search, Trophy, X } from "lucide-react";
import { PARTY_BY_ID, TIERS, ZONES, type TierId, type Zone } from "@/lib/data";
import type { StateResult } from "@/lib/store";
import {
  buildLeaderboardRows,
  summarizeLeaderboard,
  type LeaderboardSort,
  type LeaderboardStatus,
} from "@/lib/state-leaderboard";
import { ZONE_COLORS } from "./NigeriaMap";
import { PartyLogo, fmt } from "./ui";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";

/** Critically damped Apple-style springs: zero bounce, interruptible, velocity-preserving. */
const SPRING_ROW = { type: "spring", bounce: 0, duration: 0.38 } as const;
const SPRING_PILL = { type: "spring", bounce: 0, duration: 0.32 } as const;
const SPRING_BAR = { type: "spring", bounce: 0, duration: 0.48 } as const;

const SORT_OPTIONS: { id: LeaderboardSort; label: string }[] = [
  { id: "rank", label: "Rank" },
  { id: "votes", label: "Votes" },
  { id: "coverage", label: "Coverage" },
  { id: "name", label: "A–Z" },
];

const STATUS_META: Record<LeaderboardStatus, { label: string; dot: string; text: string; ring: string }> = {
  verified: {
    label: "Verified",
    dot: "bg-[#10e87a]",
    text: "text-[#2ee88d]",
    ring: "border-[#10e87a]/30 bg-[#10e87a]/10",
  },
  pending: {
    label: "Pending",
    dot: "bg-sky-400",
    text: "text-sky-300",
    ring: "border-sky-400/30 bg-sky-400/10",
  },
  disputed: {
    label: "Disputed",
    dot: "bg-amber-400",
    text: "text-amber-300",
    ring: "border-amber-400/30 bg-amber-400/10",
  },
  "off-cycle": {
    label: "Off-cycle",
    dot: "bg-slate-500",
    text: "text-slate-400",
    ring: "border-white/10 bg-white/[0.04]",
  },
  awaiting: {
    label: "Awaiting",
    dot: "bg-slate-600",
    text: "text-slate-400",
    ring: "border-white/10 bg-white/[0.03]",
  },
};

const COMPACT_LIMIT = 10;

export default function StateLeaderboard({
  states,
  tier,
  zone,
  selectedState,
  onSelectTier,
  onSelectZone,
  onSelectState,
}: {
  states: StateResult[];
  tier: TierId;
  zone: Zone | null;
  selectedState: string | null;
  onSelectTier: (tier: TierId) => void;
  onSelectZone: (zone: Zone | null) => void;
  onSelectState: (code: string) => void;
}) {
  const [sortBy, setSortBy] = useState<LeaderboardSort>("rank");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);

  const tierInfo = TIERS.find((t) => t.id === tier) ?? TIERS[0];

  const rows = useMemo(
    () => buildLeaderboardRows(states, { zone, sortBy, search }),
    [states, zone, sortBy, search],
  );

  const summary = useMemo(() => summarizeLeaderboard(states, zone), [states, zone]);
  const showAll = expanded || zone !== null || search.trim().length > 0;
  const visibleRows = showAll ? rows : rows.slice(0, COMPACT_LIMIT);
  const canExpand = !zone && search.trim().length === 0 && rows.length > COMPACT_LIMIT;

  const zoneCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of states) {
      map[s.zone] = (map[s.zone] ?? 0) + 1;
    }
    return map;
  }, [states]);

  return (
    <section
      aria-label="State-by-state election leaderboard"
      className="overflow-hidden rounded-2xl border border-white/10 bg-[#07140e]/92 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md"
    >
      <div className="border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#10e87a]/30 bg-[#10e87a]/10 text-[#10e87a]">
                <Trophy className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-[16.5px] font-bold tracking-tight text-white sm:text-[18px]">
                State-by-State Leaderboard
              </h2>
            </div>

            <div className="mt-1 min-h-[18px] overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={`${tier}-${zone ?? "all"}`}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={SPRING_PILL}
                  className="text-[12px] text-slate-400"
                >
                  <span className="font-semibold text-[#2ee88d]">{tierInfo.label}</span>
                  {" · "}
                  <span>{zone ?? "All 6 geopolitical zones"}</span>
                  {" · "}
                  <span className="font-mono tabular-nums text-slate-300">
                    {summary.totalStates} {summary.totalStates === 1 ? "state" : "states"}
                  </span>
                  {summary.offCycleStates > 0 && (
                    <span className="text-slate-500"> · {summary.offCycleStates} off-cycle</span>
                  )}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-[#04100b]/85 text-center sm:flex sm:shrink-0 sm:items-center sm:divide-x sm:text-left">
            <div className="px-3 py-2 sm:px-4">
              <p className="font-mono text-[14px] font-bold leading-none tabular-nums text-white sm:text-[15px]">
                {fmt(summary.totalVotes)}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">Verified Votes</p>
            </div>
            <div className="px-3 py-2 sm:px-4">
              <p className="font-mono text-[14px] font-bold leading-none tabular-nums text-[#2ee88d] sm:text-[15px]">
                {summary.verifiedStates}
                <span className="font-normal text-slate-500">/{summary.totalStates}</span>
              </p>
              <p className="mt-1 text-[10px] text-slate-400">States Verified</p>
            </div>
            <div className="px-3 py-2 sm:px-4">
              <p className="font-mono text-[14px] font-bold leading-none tabular-nums text-white sm:text-[15px]">
                {summary.totalReported > 0 && summary.coveragePct < 0.1
                  ? "<0.1%"
                  : `${summary.coveragePct.toFixed(summary.coveragePct % 1 === 0 ? 0 : 1)}%`}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">PU Coverage</p>
            </div>
          </div>
        </div>

        {/* Tier Filter Bar with Shared-Element Spring Pill */}
        <div className="no-scrollbar mt-4 flex items-center gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Leaderboard election tier">
          {TIERS.map((item) => {
            const active = tier === item.id;
            const shortLabel =
              item.id === "reps" ? "House of Reps" : item.id === "assembly" ? "State Assembly" : item.label;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTier(item.id)}
                className={cn(
                  "relative shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors active:scale-[0.97]",
                  active ? "text-[#031a0f]" : "text-slate-300 hover:text-white",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="leaderboardTierPill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-[#10e87a] shadow-[0_0_16px_-4px_rgba(16,232,122,0.65)]"
                  />
                )}
                <span className="relative z-10">{shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Geopolitical Zone Pills + Search + Sort */}
        <div className="mt-3 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter states by geopolitical zone">
            <button
              type="button"
              role="tab"
              aria-selected={zone === null}
              onClick={() => onSelectZone(null)}
              className={cn(
                "relative shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97]",
                zone === null ? "border-[#10e87a]/55 text-[#2ee88d]" : "border-white/10 text-slate-300 hover:border-white/25 hover:text-white",
              )}
            >
              {zone === null && (
                <motion.span
                  layoutId="leaderboardZonePill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-full bg-[#10e87a]/14"
                />
              )}
              <span className="relative z-10">All Zones ({states.length})</span>
            </button>

            {ZONES.map((z) => {
              const active = zone === z;
              const zColor = ZONE_COLORS[z];
              return (
                <button
                  key={z}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectZone(active ? null : z)}
                  className={cn(
                    "relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors active:scale-[0.97]",
                    active ? "border-white/30 text-white" : "border-white/10 text-slate-300 hover:border-white/25 hover:text-white",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="leaderboardZonePill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full"
                      style={{ backgroundColor: `${zColor}26`, boxShadow: `inset 0 0 0 1px ${zColor}66` }}
                    />
                  )}
                  <span className="relative z-10 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: zColor }} />
                  <span className="relative z-10">{z}</span>
                  <span className="relative z-10 font-mono text-[10px] opacity-65">{zoneCounts[z] ?? 0}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-44">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter state..."
                aria-label="Filter leaderboard by state name"
                className="h-7.5 rounded-full border-white/12 bg-[#04100b] pl-8 pr-7 text-[12px] text-white placeholder:text-slate-400"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear leaderboard search"
                  className="absolute right-2.5 top-2 cursor-pointer text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 self-start rounded-full border border-white/10 bg-[#04100b] p-0.5 sm:self-auto">
              {SORT_OPTIONS.map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={cn(
                      "relative cursor-pointer rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
                      active ? "text-white" : "text-slate-400 hover:text-slate-200",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="leaderboardSortPill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-white/12"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Column Headers (Desktop) */}
      <div className="hidden grid-cols-[44px_minmax(170px,1.45fr)_minmax(130px,1fr)_110px_minmax(150px,1.2fr)_104px_24px] items-center gap-3 border-b border-white/10 bg-black/25 px-6 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 md:grid">
        <span>#</span>
        <span>State / Zone</span>
        <span>Leader</span>
        <span className="text-right">Verified Votes</span>
        <span>Reporting Progress</span>
        <span className="text-right">Status</span>
        <span />
      </div>

      {/* Animated State Rows */}
      <div className="relative divide-y divide-white/[0.07]">
        <AnimatePresence mode="popLayout" initial={false}>
          {visibleRows.length === 0 ? (
            <motion.div
              key="empty"
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_ROW}
              className="flex flex-col items-center justify-center px-6 py-10 text-center text-[13px] text-slate-400"
            >
              <MapPin className="mb-2 h-5 w-5 text-slate-500" />
              <p>No states match &ldquo;{search}&rdquo;{zone ? ` in ${zone}` : ""}.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  onSelectZone(null);
                }}
                className="mt-2 cursor-pointer text-[12px] font-semibold text-[#2ee88d] hover:underline"
              >
                Reset filters
              </button>
            </motion.div>
          ) : (
            visibleRows.map((row) => {
              const st = row.state;
              const statusMeta = STATUS_META[row.status];
              const party = row.displayLeader ? PARTY_BY_ID[row.displayLeader] : null;
              const zoneColor = ZONE_COLORS[st.zone];
              const active = selectedState === st.code;
              const barColor =
                row.status === "verified"
                  ? party?.color ?? "#10e87a"
                  : row.status === "disputed"
                    ? "#f59e0b"
                    : row.status === "pending"
                      ? "#38bdf8"
                      : "#334155";
              const barScale = Math.min(1, Math.max(st.reported > 0 ? 0.03 : 0, row.coveragePct / 100));

              return (
                <motion.button
                  key={st.code}
                  type="button"
                  layout="position"
                  initial={{ opacity: 0, y: 10, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.99 }}
                  transition={SPRING_ROW}
                  onClick={() => onSelectState(st.code)}
                  className={cn(
                    "group grid w-full cursor-pointer grid-cols-1 items-center gap-2 px-4 py-3 text-left transition-colors md:grid-cols-[44px_minmax(170px,1.45fr)_minmax(130px,1fr)_110px_minmax(150px,1.2fr)_104px_24px] md:gap-3 md:px-6 md:py-3",
                    active ? "bg-[#10e87a]/[0.09]" : "hover:bg-white/[0.035]",
                  )}
                >
                  <span className="hidden font-mono text-[12px] font-semibold tabular-nums text-slate-400 md:inline">
                    {String(row.rank).padStart(2, "0")}
                  </span>

                  <div className="flex items-center justify-between gap-2 md:block md:min-w-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-500 md:hidden">
                        {String(row.rank).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-white group-hover:text-[#2ee88d]">
                          <span className="truncate">{st.name}</span>
                          <span className="shrink-0 font-mono text-[10px] font-medium text-slate-500">
                            {st.code === "FC" ? "FCT" : st.code}
                          </span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: zoneColor }} />
                          <span className="truncate">{st.zone}</span>
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold md:hidden",
                        statusMeta.ring,
                        statusMeta.text,
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dot)} />
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pl-7 md:pl-0">
                    <div className="flex min-w-0 items-center gap-2">
                      {row.displayLeader ? (
                        <>
                          <PartyLogo id={row.displayLeader} size={20} />
                          <div className="min-w-0">
                            <span className="block truncate text-[12.5px] font-bold text-white">
                              {row.displayLeader}
                              {row.leaderIsPending && (
                                <span className="ml-1 text-[10px] font-medium text-sky-300">(lead)</span>
                              )}
                            </span>
                            {row.leaderSharePct > 0 && (
                              <span className="block font-mono text-[10.5px] tabular-nums text-slate-400">
                                {row.leaderSharePct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <span className="font-mono text-[12px] text-slate-500">—</span>
                      )}
                    </div>

                    <span className="font-mono text-[12px] font-semibold tabular-nums text-white md:hidden">
                      {fmt(st.totalValid)} <span className="font-sans text-[10px] font-normal text-slate-500">votes</span>
                    </span>
                  </div>

                  <div className="hidden text-right font-mono text-[13px] font-semibold tabular-nums text-white md:block">
                    {fmt(st.totalValid)}
                  </div>

                  <div className="pl-7 md:pl-0">
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-mono tabular-nums text-slate-300">
                        {fmt(st.reported)}
                        <span className="text-slate-500"> / {fmt(st.puTotal)} PUs</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-300">
                        {st.reported > 0 && row.coveragePct < 0.1
                          ? "<0.1%"
                          : `${row.coveragePct.toFixed(row.coveragePct % 1 === 0 ? 0 : 1)}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <motion.div
                        initial={false}
                        animate={{ scaleX: barScale }}
                        transition={SPRING_BAR}
                        style={{ backgroundColor: barColor, transformOrigin: "0% 50%" }}
                        className="h-full w-full rounded-full"
                      />
                    </div>
                  </div>

                  <div className="hidden justify-end md:flex">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        statusMeta.ring,
                        statusMeta.text,
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dot)} />
                      {statusMeta.label}
                    </span>
                  </div>

                  <ChevronRight className="hidden h-4 w-4 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#2ee88d] md:block" />
                </motion.button>
              );
            })
          )}
        </AnimatePresence>
      </div>

      {canExpand && (
        <div className="border-t border-white/10 bg-black/20 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 py-1 text-[12px] font-semibold text-slate-300 transition-colors hover:text-[#2ee88d]"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Show top {COMPACT_LIMIT} states
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Show all {rows.length} states ({rows.length - COMPACT_LIMIT} more)
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
