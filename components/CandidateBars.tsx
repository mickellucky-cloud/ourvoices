"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { BookOpen, ChevronDown, ChevronUp, Search } from "lucide-react";
import { PARTIES, PARTY_BY_ID, titleCase, type TierId } from "@/lib/data";
import { buildCandidateBio, type InecCandidate, type Race } from "@/lib/candidates";
import type { Tally } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import { CandidateAvatar } from "./CandidateAvatar";
import type { CandidateModalPayload } from "./CandidateProfileModal";
import { rankCandidates } from "./HeroScoreboard";
import { PartyLogo, fmt } from "./ui";
import { Input } from "./ui/input";

export default function CandidateBars({
  race,
  tally,
  tier,
  stateName,
  onSelectCandidate,
}: {
  race: Race;
  tally: Tally;
  tier: TierId;
  stateName?: string | null;
  onSelectCandidate?: (payload: CandidateModalPayload) => void;
}) {
  const [selectedParty, setSelectedParty] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");

  const hasCandidates = race.status === "published" && race.candidates.length > 0;
  const rankedCandidates = hasCandidates ? rankCandidates(race.candidates, tally) : [];

  const rows = hasCandidates
    ? rankedCandidates.slice(0, 8).map((c) => ({
        key: c.party,
        party: c.party,
        fullName: c.isSlate
          ? `${PARTY_BY_ID[c.party]?.name ?? c.party}`
          : c.name
            ? titleCase(c.name)
            : "Pending court order",
        runningMate: c.runningMate ? titleCase(c.runningMate) : null,
        portrait: c.portrait?.src ?? null,
        votes: tally.votes[c.party] ?? 0,
        candidate: c as InecCandidate | null,
      }))
    : [...PARTIES]
        .sort((a, b) => (tally.votes[b.acronym] ?? 0) - (tally.votes[a.acronym] ?? 0))
        .slice(0, 8)
        .map((p) => ({
          key: p.acronym,
          party: p.acronym,
          fullName: p.name,
          runningMate: null,
          portrait: null,
          votes: tally.votes[p.acronym] ?? 0,
          candidate: null as InecCandidate | null,
        }));

  if (tier === "councillorship" || rows.length === 0) return null;

  const maxVotes = Math.max(0, ...rows.map((r) => r.votes));
  const activeItem = selectedParty ? rows.find((r) => r.party === selectedParty) : null;

  const filteredAll = hasCandidates
    ? rankedCandidates.filter((c) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.party.toLowerCase().includes(q) ||
          (c.bio ?? "").toLowerCase().includes(q) ||
          (PARTY_BY_ID[c.party]?.name.toLowerCase().includes(q) ?? false)
        );
      })
    : [];

  const openModal = (c: InecCandidate) => {
    if (!onSelectCandidate) return;
    onSelectCandidate({
      candidate: c,
      tier,
      raceLabel: race.label,
      stateName: stateName ?? null,
      votes: tally.votes[c.party] ?? 0,
      totalValid: tally.totalValid,
    });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 280, delay: 0.06 }}
      className="broadcast-card overflow-hidden rounded-2xl"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 px-5 py-4">
        <div>
          <p className="label-caps text-[#2ee88d]">
            {tier === "assembly"
              ? "Assembly Party Tickets & Vote Share"
              : hasCandidates
                ? "Broadcast Vote Table"
                : "Party Vote Share"}
          </p>
          <h2 className="font-display mt-0.5 text-[18px] font-bold tracking-[-0.015em] text-white sm:text-[21px]">
            {hasCandidates
              ? race.label
              : tier === "assembly"
                ? "State House of Assembly · party vote share"
                : tier === "reps"
                  ? "House of Representatives · party vote share"
                  : "National vote share by party"}
          </h2>
        </div>
        <span className="font-mono text-[11.5px] tabular-nums text-slate-400">
          {maxVotes > 0 ? `${fmt(tally.totalValid)} citizen-verified valid votes` : "0 verified votes · awaiting reports"}
        </span>
      </div>

      <div className="hidden grid-cols-[minmax(180px,1.4fr)_minmax(180px,2fr)_110px_72px] items-center gap-4 border-b border-white/10 bg-black/25 px-5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 sm:grid">
        <span>{tier === "assembly" ? "Party Assembly Slate" : "Candidate / Party"}</span>
        <span>Share of verified votes</span>
        <span className="text-right">Votes</span>
        <span className="text-right">Share</span>
      </div>

      <div className="divide-y divide-border/80">
        {rows.map((item, idx) => {
          const p = PARTY_BY_ID[item.party];
          const color = p?.color ?? "#38bdf8";
          const isSelected = selectedParty === item.party;
          const shareNum = tally.totalValid ? (item.votes / tally.totalValid) * 100 : 0;
          const barPct = maxVotes > 0 ? (item.votes / maxVotes) * 100 : 0;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedParty(isSelected ? null : item.party)}
              className={cn(
                "grid w-full cursor-pointer grid-cols-1 items-center gap-2.5 px-5 py-3 text-left transition-colors sm:grid-cols-[minmax(180px,1.4fr)_minmax(180px,2fr)_110px_72px] sm:gap-4",
                isSelected ? "bg-accent/70" : "hover:bg-muted/40",
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="hidden w-4 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground sm:inline">
                  {idx + 1}
                </span>
                {hasCandidates ? (
                  <CandidateAvatar
                    src={item.portrait}
                    partyId={item.party}
                    label={item.candidate?.name ? item.fullName : ""}
                    size={36}
                    isSlate={item.candidate?.isSlate}
                  />
                ) : (
                  <PartyLogo id={item.party} size={28} />
                )}
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-foreground">{item.fullName}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground/85">{item.party}</span>
                    {item.candidate?.isSlate
                      ? ` · ${item.candidate.seatsCount ?? 993} assembly seats`
                      : p?.name && hasCandidates
                        ? ` · ${p.name}`
                        : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  {barPct > 0 && (
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ type: "spring", damping: 28, stiffness: 220, delay: Math.min(0.32, idx * 0.045) }}
                      style={{
                        transformOrigin: "left center",
                        width: barPct + "%",
                        background: `linear-gradient(90deg, ${color}b3, ${color})`,
                        boxShadow: idx === 0 ? `0 0 12px ${color}66` : undefined,
                      }}
                      className="h-full rounded-full"
                    />
                  )}
                </div>
                <span className="w-12 shrink-0 text-right font-mono text-[12px] font-semibold tabular-nums text-foreground sm:hidden">
                  <AnimatedNumber value={shareNum} decimals={1} suffix="%" />
                </span>
              </div>

              <div className="flex items-center justify-between text-[12.5px] sm:block sm:text-right">
                <span className="text-[11px] text-muted-foreground sm:hidden">Verified votes</span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  <AnimatedNumber value={item.votes} />
                </span>
              </div>
              <div className="hidden text-right font-mono text-[12.5px] font-semibold tabular-nums text-slate-300 sm:block">
                <AnimatedNumber value={shareNum} decimals={1} suffix="%" />
              </div>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 px-5 py-3.5 text-[12.5px]">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <CandidateAvatar
              src={activeItem.portrait}
              partyId={activeItem.party}
              label={activeItem.candidate?.name ? activeItem.fullName : ""}
              size={40}
              isSlate={activeItem.candidate?.isSlate}
            />
            <div className="min-w-0">
              <p className="font-semibold text-foreground">
                {activeItem.fullName}{" "}
                <span className="font-normal text-muted-foreground">· {PARTY_BY_ID[activeItem.party]?.name}</span>
              </p>
              {activeItem.runningMate && (
                <p className="text-[11.5px] text-muted-foreground">Running mate: {activeItem.runningMate}</p>
              )}
              {activeItem.candidate && (
                <p className="mt-1 line-clamp-2 max-w-2xl text-[11.5px] leading-relaxed text-muted-foreground">
                  {buildCandidateBio(activeItem.candidate, race.label)}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="text-right font-mono text-[13px] tabular-nums text-foreground">
              <strong>{fmt(activeItem.votes)}</strong>{" "}
              <span className="font-sans text-[12px] text-muted-foreground">votes</span>
            </div>
            {activeItem.candidate && onSelectCandidate && (
              <button
                type="button"
                onClick={() => openModal(activeItem.candidate!)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-info transition-colors hover:border-info/50 hover:bg-accent"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Bio &amp; Profile
              </button>
            )}
          </div>
        </div>
      )}

      {hasCandidates && rankedCandidates.length > 8 && (
        <div className="border-t border-border px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {showAll ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Hide full candidate list
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  View all {rankedCandidates.length} {tier === "assembly" ? "INEC party assembly slates" : "INEC candidates"}
                </>
              )}
            </button>
            <span className="font-mono text-[11px] text-muted-foreground">
              {rankedCandidates.filter((c) => Boolean(c.bio)).length} / {rankedCandidates.length} bios ·{" "}
              {rankedCandidates.filter((c) => Boolean(c.portrait?.src)).length} photo portraits
            </span>
          </div>

          {showAll && (
            <div className="mt-3 space-y-3">
              <div className="relative max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Filter ${rankedCandidates.length} entries...`}
                  className="h-8 pl-8 text-[12.5px]"
                />
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAll.map((c) => {
                  const v = tally.votes[c.party] ?? 0;
                  const display = c.isSlate
                    ? PARTY_BY_ID[c.party]?.name ?? c.party
                    : c.name
                      ? titleCase(c.name)
                      : "Pending court order";
                  return (
                    <button
                      key={c.party + c.name}
                      type="button"
                      onClick={() => openModal(c)}
                      className="flex cursor-pointer items-center justify-between gap-2.5 rounded-md border border-border bg-background/40 px-3 py-2 text-left transition-colors hover:border-info/40 hover:bg-muted/40"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CandidateAvatar
                          src={c.portrait?.src}
                          partyId={c.party}
                          label={c.name ? display : ""}
                          size={32}
                          isSlate={c.isSlate}
                        />
                        <div className="min-w-0">
                          <p className={cn("truncate text-[12.5px] font-medium", c.name ? "text-foreground" : "italic text-muted-foreground")}>
                            {display}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {c.party} · {c.bioSource ?? "Bio ready"}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-foreground">
                        {fmt(v)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </motion.section>
  );
}
