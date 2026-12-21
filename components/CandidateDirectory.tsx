"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, ChevronRight, Search, Users } from "lucide-react";
import { PARTIES, PARTY_BY_ID, STATES, titleCase, type TierId } from "@/lib/data";
import { buildCandidateBio, getCandidateDirectory, type DirectoryEntry, type DirectoryTierFilter } from "@/lib/candidates";
import type { Tally } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CandidateAvatar } from "./CandidateAvatar";
import type { CandidateModalPayload } from "./CandidateProfileModal";
import { fmt } from "./ui";
import { Input } from "./ui/input";

function toDirectoryTier(tier: TierId): DirectoryTierFilter {
  if (tier === "governorship" || tier === "senate" || tier === "reps" || tier === "assembly") {
    return tier;
  }
  return "presidential";
}

export default function CandidateDirectory({
  activeTier,
  stateCode,
  tally,
  onSelectCandidate,
}: {
  activeTier: TierId;
  stateCode: string | null;
  tally: Tally | null;
  onSelectCandidate: (payload: CandidateModalPayload) => void;
}) {
  const [scope, setScope] = useState<DirectoryTierFilter>(() => toDirectoryTier(activeTier));
  const [filterState, setFilterState] = useState<string>(stateCode ?? "");
  const [filterParty, setFilterParty] = useState<string>("");
  const [portraitsOnly, setPortraitsOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(18);

  useEffect(() => {
    setScope(toDirectoryTier(activeTier));
    setLimit(18);
  }, [activeTier]);

  useEffect(() => {
    setFilterState(stateCode ?? "");
    setLimit(18);
  }, [stateCode]);

  const effectiveState = filterState || null;

  const entries = useMemo(() => {
    const raw = getCandidateDirectory(scope, effectiveState);
    const q = search.trim().toLowerCase();
    const filtered = raw.filter((e) => {
      if (filterParty && e.candidate.party !== filterParty) return false;
      if (portraitsOnly && !e.candidate.portrait?.src) return false;
      if (!q) return true;
      const hay = [
        e.candidate.name,
        e.candidate.party,
        PARTY_BY_ID[e.candidate.party]?.name ?? "",
        e.stateName,
        e.constituency ?? "",
        e.raceLabel,
        e.candidate.runningMate ?? "",
        e.candidate.bio ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    return [...filtered].sort((a, b) => {
      const va = a.tier === activeTier ? (tally?.votes[a.candidate.party] ?? 0) : 0;
      const vb = b.tier === activeTier ? (tally?.votes[b.candidate.party] ?? 0) : 0;
      if (vb !== va) return vb - va;
      const pa = a.candidate.portrait?.src ? 0 : a.candidate.name ? 1 : 2;
      const pb = b.candidate.portrait?.src ? 0 : b.candidate.name ? 1 : 2;
      if (pa !== pb) return pa - pb;
      return (a.candidate.name || "ZZZ").localeCompare(b.candidate.name || "ZZZ");
    });
  }, [scope, effectiveState, filterParty, portraitsOnly, search, tally, activeTier]);

  const portraitCount = useMemo(
    () => entries.filter((e) => Boolean(e.candidate.portrait?.src)).length,
    [entries],
  );

  const shown = entries.slice(0, limit);

  const openEntry = (e: DirectoryEntry) => {
    const useTally = e.tier === activeTier && (!e.stateCode || e.stateCode === stateCode);
    onSelectCandidate({
      candidate: e.candidate,
      tier: e.tier,
      raceLabel: e.raceLabel,
      stateName: e.stateName,
      votes: useTally ? (tally?.votes[e.candidate.party] ?? 0) : 0,
      totalValid: useTally ? (tally?.totalValid ?? 0) : 0,
    });
  };

  const isNigerRepsPending = scope === "reps" && filterState === "NI";

  return (
    <section id="directory" className="rounded-2xl border border-white/10 bg-[#07140e]/92 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 px-4 py-4 sm:gap-4 sm:px-5">
        <div>
          <p className="label-caps flex items-center gap-1.5 text-[#2ee88d]">
            <Users className="h-3.5 w-3.5" />
            2027 INEC Candidate &amp; Slate Directory
          </p>
          <h2 className="mt-1 text-[17.5px] font-bold tracking-tight text-white sm:text-[20px]">
            Candidates, Portraits &amp; Verified Bios
          </h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-slate-400 sm:text-[12.5px]">
            Tap any candidate or ticket across Presidential, Governorship (28 states), Senate (109 districts), House of Reps (360 seats), and State Assembly (993 seats) to open their profile.
          </p>
        </div>

        <div className="flex w-full items-center gap-5 border-t border-white/10 pt-3 font-mono text-[11px] tabular-nums text-slate-400 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0 sm:text-right sm:text-[11.5px]">
          <div className="flex items-baseline gap-1.5 sm:block">
            <span className="text-[15px] font-bold text-white sm:block">{fmt(entries.length)}</span>
            <span>Entries</span>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-white/10 pl-4 sm:block">
            <span className="text-[15px] font-bold text-[#2ee88d] sm:block">{fmt(portraitCount)}</span>
            <span>Photo Portraits</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-b border-white/10 bg-black/20 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#030a07]/70 p-1 lg:w-auto">
          {(
            [
              ["presidential", "Presidential (19)"],
              ["governorship", "Governorship (28)"],
              ["senate", "Senate (109)"],
              ["reps", "House of Reps (360)"],
              ["assembly", "State Assembly (993)"],
              ["all", "All Races"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setScope(id);
                setLimit(18);
              }}
              className={cn(
                "shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1 text-[11.5px] font-semibold transition-colors sm:text-[12px]",
                scope === id ? "bg-[#10e87a] text-[#031a0f] shadow-sm" : "text-slate-300 hover:text-white",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setLimit(18);
              }}
              placeholder="Search name, district, party..."
              className="h-8 w-full pl-8 text-[12px]"
            />
          </div>

          <div className="flex items-center gap-2">
            {scope !== "presidential" && (
              <select
                value={filterState}
                onChange={(e) => {
                  setFilterState(e.target.value);
                  setLimit(18);
                }}
                aria-label="Filter directory by state"
                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground outline-none focus:border-info sm:flex-none"
              >
                <option value="">All states</option>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={filterParty}
              onChange={(e) => {
                setFilterParty(e.target.value);
                setLimit(18);
              }}
              aria-label="Filter directory by party"
              className="h-8 min-w-0 flex-1 rounded-md border border-input bg-card px-2.5 text-[12px] text-foreground outline-none focus:border-info sm:flex-none"
            >
              <option value="">All 22 parties</option>
              {PARTIES.map((p) => (
                <option key={p.acronym} value={p.acronym}>
                  {p.acronym} · {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setPortraitsOnly((v) => !v)}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[12px] font-medium transition-colors",
                portraitsOnly
                  ? "border-verified/45 bg-verified/15 text-emerald-200"
                  : "border-input bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Photos only
            </button>
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-[14px] font-semibold text-foreground">
            {isNigerRepsPending
              ? "Official INEC Candidate List Pending for Niger House of Representatives"
              : "No matching candidates or slates found"}
          </p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {isNigerRepsPending
              ? "Niger State's 10 federal constituencies are not yet included in the bundled INEC National Assembly list. Party vote reporting remains active."
              : `Clear your search or switch off the Photos-only filter to browse all ${scope} records.`}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border/80">
          {shown.map((e, i) => {
            const c = e.candidate;
            const party = PARTY_BY_ID[c.party];
            const display = c.isSlate
              ? `${party?.name ?? c.party} (${c.party})`
              : c.name
                ? titleCase(c.name)
                : "Pending court order";
            const bio = buildCandidateBio(c, e.raceLabel);

            return (
              <button
                key={e.id}
                type="button"
                onClick={() => openEntry(e)}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span className="hidden w-6 shrink-0 font-mono text-[11.5px] tabular-nums text-muted-foreground sm:inline">
                    {i + 1}.
                  </span>

                  <CandidateAvatar
                    src={c.portrait?.src}
                    partyId={c.party}
                    label={c.name ? display : ""}
                    size={42}
                    isSlate={c.isSlate}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-bold text-foreground group-hover:text-info">
                        {display}
                      </span>
                      {c.portrait?.src && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-label="Verified portrait" />
                      )}
                      <span className="font-mono text-[11px] font-semibold text-muted-foreground">· {c.party}</span>
                      {e.tier !== "presidential" && (
                        <span className="text-[11px] text-muted-foreground">
                          · {e.constituency ? `${titleCase(e.constituency)} (${e.stateName})` : e.stateName}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">{bio}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {c.bioSource === "Wikipedia + INEC" && (
                    <span className="hidden items-center gap-1 text-[11px] font-medium text-emerald-300 md:inline-flex">
                      <BookOpen className="h-3 w-3" />
                      Bio
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 px-2.5 py-1 text-[11.5px] font-semibold text-foreground transition-colors group-hover:border-info/40 group-hover:text-info">
                    Profile
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {entries.length > shown.length && (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-[12px]">
          <span className="font-mono text-muted-foreground">
            Showing {shown.length} of {fmt(entries.length)}
          </span>
          <button
            type="button"
            onClick={() => setLimit((n) => n + 24)}
            className="cursor-pointer font-semibold text-info hover:underline"
          >
            Load more candidates ({fmt(entries.length - shown.length)} remaining) →
          </button>
        </div>
      )}
    </section>
  );
}
