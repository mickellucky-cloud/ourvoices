import type { Zone } from "./data";
import type { StateResult } from "./store";

export type LeaderboardSort = "rank" | "votes" | "coverage" | "name";
export type LeaderboardStatus = "verified" | "pending" | "disputed" | "off-cycle" | "awaiting";

export interface LeaderboardRow {
  rank: number;
  state: StateResult;
  status: LeaderboardStatus;
  displayLeader: string | null;
  leaderIsPending: boolean;
  leaderSharePct: number;
  coveragePct: number;
}

export interface LeaderboardSummary {
  totalStates: number;
  verifiedStates: number;
  reportingStates: number;
  offCycleStates: number;
  totalVotes: number;
  totalReported: number;
  totalPollingUnits: number;
  coveragePct: number;
}

export function classifyStateStatus(state: StateResult): LeaderboardStatus {
  if (state.govOffCycle) return "off-cycle";
  if (state.verified > 0) return "verified";
  if (state.disputed > 0) return "disputed";
  if (state.pending > 0 || state.reported > 0) return "pending";
  return "awaiting";
}

export function buildLeaderboardRows(
  states: StateResult[],
  opts: {
    zone: Zone | null;
    sortBy: LeaderboardSort;
    search?: string;
  },
): LeaderboardRow[] {
  const q = (opts.search ?? "").trim().toLowerCase();

  const filtered = states.filter((st) => {
    if (opts.zone && st.zone !== opts.zone) return false;
    if (!q) return true;
    return (
      st.name.toLowerCase().includes(q) ||
      st.code.toLowerCase() === q ||
      st.zone.toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered].sort((a, b) => {
    const aOff = a.govOffCycle ? 1 : 0;
    const bOff = b.govOffCycle ? 1 : 0;

    if (opts.sortBy === "name") {
      return a.name.localeCompare(b.name);
    }
    if (opts.sortBy === "votes") {
      if (aOff !== bOff) return aOff - bOff;
      return b.totalValid - a.totalValid || b.reported - a.reported || a.name.localeCompare(b.name);
    }
    if (opts.sortBy === "coverage") {
      if (aOff !== bOff) return aOff - bOff;
      return b.coverage - a.coverage || b.reported - a.reported || a.name.localeCompare(b.name);
    }

    if (aOff !== bOff) return aOff - bOff;
    return (
      b.verified - a.verified ||
      b.totalValid - a.totalValid ||
      b.reported - a.reported ||
      b.puTotal - a.puTotal ||
      a.name.localeCompare(b.name)
    );
  });

  return sorted.map((st, idx) => {
    const status = classifyStateStatus(st);
    const displayLeader = st.leader ?? st.pendingLeader ?? null;
    const leaderIsPending = !st.leader && Boolean(st.pendingLeader);
    return {
      rank: idx + 1,
      state: st,
      status,
      displayLeader,
      leaderIsPending,
      leaderSharePct: st.totalValid > 0 ? st.leaderShare * 100 : 0,
      coveragePct: st.puTotal > 0 ? (st.reported / st.puTotal) * 100 : 0,
    };
  });
}

export function summarizeLeaderboard(states: StateResult[], zone: Zone | null): LeaderboardSummary {
  const scoped = zone ? states.filter((s) => s.zone === zone) : states;
  let verifiedStates = 0;
  let reportingStates = 0;
  let offCycleStates = 0;
  let totalVotes = 0;
  let totalReported = 0;
  let totalPollingUnits = 0;

  for (const s of scoped) {
    totalPollingUnits += s.puTotal;
    totalReported += s.reported;
    totalVotes += s.totalValid;
    if (s.govOffCycle) offCycleStates += 1;
    if (s.verified > 0) verifiedStates += 1;
    if (s.reported > 0) reportingStates += 1;
  }

  return {
    totalStates: scoped.length,
    verifiedStates,
    reportingStates,
    offCycleStates,
    totalVotes,
    totalReported,
    totalPollingUnits,
    coveragePct: totalPollingUnits > 0 ? (totalReported / totalPollingUnits) * 100 : 0,
  };
}
