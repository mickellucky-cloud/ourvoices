"use client";

import { useState } from "react";
import { PARTIES, PARTY_BY_ID, titleCase, type TierId } from "@/lib/data";
import type { InecCandidate, Race } from "@/lib/candidates";
import type { Tally } from "@/lib/store";
import { rankCandidates } from "./HeroScoreboard";
import { CandidateAvatar, PartyLogo, fmt } from "./ui";

function compactCount(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 10_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toLocaleString("en-NG");
}

export default function CandidateBars({
  race,
  tally,
  tier,
}: {
  race: Race;
  tally: Tally;
  tier: TierId;
}) {
  const [selectedParty, setSelectedParty] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");

  const hasCandidates = race.status === "published" && race.candidates.length > 0;
  const rankedCandidates = hasCandidates ? rankCandidates(race.candidates, tally) : [];

  const barItems = hasCandidates
    ? rankedCandidates.slice(0, 6).map((c) => {
        const surname = c.name ? titleCase(c.name.split(" ")[0]) : "Court order";
        return {
          key: c.party,
          party: c.party,
          label: surname,
          fullName: c.name ? titleCase(c.name) : "Court-order slot",
          runningMate: c.runningMate ? titleCase(c.runningMate) : null,
          portrait: c.portrait?.src ?? null,
          votes: tally.votes[c.party] ?? 0,
          candidate: c,
        };
      })
    : [...PARTIES]
        .sort((a, b) => (tally.votes[b.acronym] ?? 0) - (tally.votes[a.acronym] ?? 0))
        .slice(0, 6)
        .map((p) => ({
          key: p.acronym,
          party: p.acronym,
          label: p.acronym,
          fullName: p.name,
          runningMate: null,
          portrait: null,
          votes: tally.votes[p.acronym] ?? 0,
          candidate: null as InecCandidate | null,
        }));

  if (tier === "councillorship" || barItems.length === 0) return null;

  const maxVotes = Math.max(0, ...barItems.map((b) => b.votes));
  const activeItem = selectedParty ? barItems.find((b) => b.party === selectedParty) : null;

  const filteredAll = hasCandidates
    ? rankedCandidates.filter((c) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.party.toLowerCase().includes(q) ||
          (PARTY_BY_ID[c.party]?.name.toLowerCase().includes(q) ?? false)
        );
      })
    : [];

  return (
    <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {hasCandidates ? "Candidate race" : "Leading parties"}
          </p>
          <h2 className="mt-0.5 text-[19px] font-bold tracking-tight text-white sm:text-[22px]">
            {hasCandidates ? race.label : "National vote share by party"}
          </h2>
        </div>
        <span className="text-[12px] text-slate-400">
          {maxVotes > 0 ? "Bar height proportional to citizen-verified votes" : "All tallies at 0 · awaiting polling-unit reports"}
        </span>
      </div>

      <div className="mt-5 flex items-end gap-3 overflow-x-auto pb-2 pt-8 sm:grid sm:grid-cols-6 sm:gap-4 sm:overflow-visible">
        {barItems.map((item) => {
          const p = PARTY_BY_ID[item.party];
          const color = p?.color ?? "#38bdf8";
          const isSelected = selectedParty === item.party;
          const barHeight = maxVotes > 0 ? Math.round(130 + (item.votes / maxVotes) * 120) : 168;
          const share = tally.totalValid ? ((item.votes / tally.totalValid) * 100).toFixed(1) + "%" : "0.0%";

          return (
            <button
              key={item.key}
              onClick={() => setSelectedParty(isSelected ? null : item.party)}
              className="group flex w-[112px] shrink-0 flex-col items-center focus:outline-none sm:w-auto"
            >
              <div
                className={
                  "relative flex w-full flex-col items-center justify-end rounded-t-[44px] rounded-b-[16px] pb-3 transition-all duration-500 " +
                  (isSelected ? "ring-2 ring-white/80" : "group-hover:brightness-110")
                }
                style={{
                  height: barHeight + "px",
                  background: "linear-gradient(180deg, " + color + " 0%, " + color + "bb 58%, rgba(12,17,27,0.94) 100%)",
                  boxShadow: "0 14px 30px -16px " + color + "99",
                }}
              >
                <div className="absolute -top-6 left-1/2 flex h-[54px] w-[54px] -translate-x-1/2 flex-col items-center justify-center rounded-full bg-white text-[#0b101b] shadow-[0_8px_20px_rgba(0,0,0,0.45)] ring-4 ring-[#0e1420] sm:h-[60px] sm:w-[60px]">
                  <span className="text-[15px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[17px]">
                    {compactCount(item.votes)}
                  </span>
                  {maxVotes > 0 && (
                    <span className="mt-0.5 text-[9px] font-bold text-slate-500 tabular-nums">{share}</span>
                  )}
                </div>

                <div className="relative mt-auto">
                  {item.portrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.portrait}
                      alt={item.fullName}
                      className="h-[68px] w-[68px] rounded-[16px] object-cover object-top shadow-lg ring-2 ring-black/40 sm:h-[78px] sm:w-[78px]"
                    />
                  ) : (
                    <div className="flex h-[68px] w-[68px] items-center justify-center rounded-[16px] bg-[#0e1420]/75 text-base font-bold text-white ring-2 ring-white/20 sm:h-[78px] sm:w-[78px]">
                      {item.party}
                    </div>
                  )}
                  {p && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.logo}
                      alt={p.acronym + " logo"}
                      className="absolute -bottom-3 left-1/2 h-8 w-8 -translate-x-1/2 rounded-full bg-white object-contain p-0.5 shadow-md ring-2 ring-[#0e1420]"
                    />
                  )}
                </div>
              </div>

              <div className="mt-4 w-full text-center">
                <p className="truncate text-[13px] font-bold text-white">{item.label}</p>
                <p className="text-[11px] font-semibold" style={{ color }}>
                  {item.party}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-[12.5px]">
          <div className="flex items-center gap-3">
            <PartyLogo id={activeItem.party} size={28} />
            <div>
              <p className="font-semibold text-white">
                {activeItem.fullName}{" "}
                <span className="font-normal text-slate-400">· {PARTY_BY_ID[activeItem.party]?.name}</span>
              </p>
              {activeItem.runningMate && (
                <p className="text-[11.5px] text-slate-400">Running mate: {activeItem.runningMate}</p>
              )}
            </div>
          </div>
          <div className="text-right tabular-nums">
            <span className="text-[16px] font-bold text-white">{fmt(activeItem.votes)}</span>
            <span className="ml-1.5 text-slate-400">citizen-verified votes</span>
          </div>
        </div>
      )}

      {hasCandidates && rankedCandidates.length > 6 && (
        <div className="mt-4 border-t border-white/[0.06] pt-3">
          <button
            onClick={() => setShowAll((v) => !v)}
            className="text-[12.5px] font-semibold text-slate-300 hover:text-white"
          >
            {showAll ? "Hide full candidate list ↑" : "View all " + rankedCandidates.length + " INEC candidates ↓"}
          </button>

          {showAll && (
            <div className="mt-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={"Filter " + rankedCandidates.length + " candidates or parties..."}
                className="mb-3 w-full max-w-sm rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[12.5px] text-white placeholder-slate-500 outline-none focus:border-white/25"
              />
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAll.map((c) => {
                  const v = tally.votes[c.party] ?? 0;
                  const display = c.name ? titleCase(c.name) : "Court-order slot";
                  return (
                    <div
                      key={c.party + c.name}
                      className="flex items-center justify-between gap-2.5 rounded-[12px] border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CandidateAvatar src={c.portrait?.src} partyId={c.party} label={c.name ? display : ""} size={34} />
                        <div className="min-w-0">
                          <p className={"truncate text-[12.5px] font-semibold " + (c.name ? "text-white" : "italic text-slate-400")}>
                            {display}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">{c.party}</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[12.5px] font-bold tabular-nums text-white">{fmt(v)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
