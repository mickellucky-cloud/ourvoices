import test from "node:test";
import assert from "node:assert/strict";
import type { StateResult } from "./store";
import { buildLeaderboardRows, classifyStateStatus, summarizeLeaderboard } from "./state-leaderboard";

function makeState(overrides: Partial<StateResult> & Pick<StateResult, "code" | "name" | "zone">): StateResult {
  return {
    lgas: 20,
    wards: 200,
    votes: {},
    totalValid: 0,
    puTotal: 1000,
    reported: 0,
    verified: 0,
    pending: 0,
    disputed: 0,
    leader: null,
    pendingLeader: null,
    leaderShare: 0,
    coverage: 0,
    confidence: 0,
    confSum: 0,
    ...overrides,
  };
}

const SAMPLE_STATES: StateResult[] = [
  makeState({ code: "LA", name: "Lagos", zone: "South West", puTotal: 13325, reported: 500, verified: 350, totalValid: 120000, leader: "APC", leaderShare: 0.48, coverage: 500 / 13325 }),
  makeState({ code: "KN", name: "Kano", zone: "North West", puTotal: 11222, reported: 200, verified: 0, pending: 200, pendingLeader: "NNPP", coverage: 200 / 11222 }),
  makeState({ code: "OY", name: "Oyo", zone: "South West", puTotal: 6390, reported: 80, verified: 0, disputed: 10, pending: 70, coverage: 80 / 6390 }),
  makeState({ code: "FC", name: "FCT Abuja", zone: "North Central", puTotal: 2822, govOffCycle: true }),
  makeState({ code: "ED", name: "Edo", zone: "South South", puTotal: 4519 }),
];

test("classifyStateStatus prioritizes off-cycle, verified, disputed, pending, awaiting", () => {
  assert.equal(classifyStateStatus(SAMPLE_STATES[3]), "off-cycle");
  assert.equal(classifyStateStatus(SAMPLE_STATES[0]), "verified");
  assert.equal(classifyStateStatus(SAMPLE_STATES[2]), "disputed");
  assert.equal(classifyStateStatus(SAMPLE_STATES[1]), "pending");
  assert.equal(classifyStateStatus(SAMPLE_STATES[4]), "awaiting");
});

test("buildLeaderboardRows filters by geopolitical zone and sorts active ahead of off-cycle", () => {
  const sw = buildLeaderboardRows(SAMPLE_STATES, { zone: "South West", sortBy: "rank" });
  assert.deepEqual(sw.map((r) => r.state.code), ["LA", "OY"]);
  assert.equal(sw[0].rank, 1);
  assert.equal(sw[1].rank, 2);

  const allRank = buildLeaderboardRows(SAMPLE_STATES, { zone: null, sortBy: "rank" });
  assert.equal(allRank[allRank.length - 1].state.code, "FC");
});

test("buildLeaderboardRows sorts by votes, coverage, and name with search filter", () => {
  const byVotes = buildLeaderboardRows(SAMPLE_STATES, { zone: null, sortBy: "votes" });
  assert.equal(byVotes[0].state.code, "LA");

  const byCoverage = buildLeaderboardRows(SAMPLE_STATES, { zone: null, sortBy: "coverage" });
  assert.equal(byCoverage[0].state.code, "LA");
  assert.equal(byCoverage[1].state.code, "KN");

  const byName = buildLeaderboardRows(SAMPLE_STATES, { zone: null, sortBy: "name" });
  assert.equal(byName[0].state.name, "Edo");

  const searched = buildLeaderboardRows(SAMPLE_STATES, { zone: null, sortBy: "rank", search: "lag" });
  assert.deepEqual(searched.map((r) => r.state.code), ["LA"]);
});

test("summarizeLeaderboard aggregates counts accurately per zone", () => {
  const sw = summarizeLeaderboard(SAMPLE_STATES, "South West");
  assert.equal(sw.totalStates, 2);
  assert.equal(sw.verifiedStates, 1);
  assert.equal(sw.reportingStates, 2);
  assert.equal(sw.totalVotes, 120000);
  assert.equal(sw.totalReported, 580);
  assert.equal(sw.totalPollingUnits, 13325 + 6390);
});
