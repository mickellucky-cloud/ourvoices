// Live citizen-report store. Starts EMPTY: no seeded votes, no seeded surveys.
// Only genuine citizen submissions (Telegram Mini App -> POST /api/submissions) populate tallies.
// Storage is isolated here so Postgres (submissions) and Vercel Blob (media) can replace it later.
import { PARTY_BY_ID, STATE_BY_CODE, STATES, type TierId, type Zone } from "./data";
import { RULES, computeConsensus, evidenceWeight, isEvidenceBacked, type Consensus, type ConsensusStatus, type Submission } from "./consensus";
import { getIndex, getStateDir, haversine, puCode, resolvePU } from "./inec";
import { createHash } from "crypto";
import { CANDIDATES, raceFor, type Race } from "./candidates";
import { db, hasBlob, hasDb } from "./db";
import { ocrMismatches as diffOcr } from "./ec8a-parser";
import { PULSE_ALERT_TAGS, PULSE_TAGS, PULSE_HOURS, PULSE_WINDOW_MS, emptyPulseCounts, type PulseLogItem, type PulsePayload, type PulseStateSummary, type PulseTag } from "./pulse";
import { PRESIDENTIAL_THRESHOLD, computeSpread, governorshipThreshold, type Spread } from "./spread";

export interface SurveyResponse {
  id: string;
  puId: string;
  tier: TierId;
  votedFor: string | null;
  experience: string | null;
  issues: string[];
  createdAt: number;
}

interface Store {
  subs: Map<string, Submission[]>; // key: puCode::tier
  userKeys: Set<string>;
  mediaHashes: Map<string, string>;
  surveys: SurveyResponse[];
  cache: Map<string, Consensus>;
  liveSubmissions: number;
  updatedAt: number;
  bootedAt: number;
  pulses: PulseEvent[];
  pulseKeys: Set<string>;
  seen: Set<string>;
  seq: { s: number; e: number; x: number; p: number };
  syncedAt: number;
  dbError: string | null;
}

export interface PulseEvent {
  id: string;
  puCode: string;
  puName: string;
  stateCode: string;
  lga: string;
  tag: PulseTag;
  note: string | null;
  telegramVerified: boolean;
  gpsMatch: boolean;
  createdAt: number;
}

const g = globalThis as unknown as { __ourvoiceLive?: Store };
function getStore(): Store {
  g.__ourvoiceLive ??= { subs: new Map(), userKeys: new Set(), mediaHashes: new Map(), surveys: [], cache: new Map(), liveSubmissions: 0, updatedAt: Date.now(), bootedAt: Date.now(), pulses: [], pulseKeys: new Set(), seen: new Set(), seq: { s: 0, e: 0, x: 0, p: 0 }, syncedAt: 0, dbError: null };
  return g.__ourvoiceLive;
}

const key = (pu: string, tier: TierId) => pu + "::" + tier;
let idCounter = 0;
const newId = (p: string) => p + "_" + Date.now().toString(36) + "_" + (++idCounter).toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- persistence (Postgres write-through + incremental hydration) ----------
function applySubmission(sub: Submission, ukey: string) {
  const s = getStore();
  if (s.seen.has(sub.id)) return;
  s.seen.add(sub.id);
  const k = key(sub.puId, sub.tier);
  const list = s.subs.get(k) ?? [];
  list.push(sub);
  s.subs.set(k, list);
  s.cache.delete(k);
  s.userKeys.add(ukey);
  s.liveSubmissions += 1;
  s.updatedAt = Math.max(s.updatedAt, sub.createdAt);
}
function applyPulse(ev: PulseEvent, rlKey: string) {
  const s = getStore();
  if (s.seen.has(ev.id)) return;
  s.seen.add(ev.id);
  s.pulses.push(ev);
  s.pulseKeys.add(rlKey);
  s.updatedAt = Math.max(s.updatedAt, ev.createdAt);
}
function applySurvey(sv: SurveyResponse) {
  const s = getStore();
  if (s.seen.has(sv.id)) return;
  s.seen.add(sv.id);
  s.surveys.push(sv);
}

/** Pulls rows other serverless instances wrote since the last sync. No-op unless Postgres is explicitly enabled. */
async function sync(force = false) {
  const s = getStore();
  if (!hasDb()) {
    s.dbError = null;
    return;
  }
  if (!force && Date.now() - s.syncedAt < 2500) return;
  try {
    const p = await db();
    const [a, e, x, pl] = await Promise.all([
      p.query<{ seq: string; user_key: string; data: Submission }>("SELECT seq, user_key, data FROM submissions WHERE seq > $1 ORDER BY seq LIMIT 100000", [s.seq.s]),
      p.query<{ seq: string; sha256: string | null; user_id: string }>("SELECT seq, sha256, user_id FROM evidence WHERE seq > $1 ORDER BY seq LIMIT 200000", [s.seq.e]),
      p.query<{ seq: string; data: SurveyResponse }>("SELECT seq, data FROM exit_surveys WHERE seq > $1 ORDER BY seq LIMIT 100000", [s.seq.x]),
      p.query<{ seq: string; rl_key: string; data: PulseEvent }>("SELECT seq, rl_key, data FROM pulse_events WHERE seq > $1 ORDER BY seq LIMIT 200000", [s.seq.p]),
    ]);
    for (const r of a.rows) { applySubmission(r.data, r.user_key); s.seq.s = Math.max(s.seq.s, Number(r.seq)); }
    for (const r of e.rows) { if (r.sha256 && !s.mediaHashes.has(r.sha256)) s.mediaHashes.set(r.sha256, r.user_id); s.seq.e = Math.max(s.seq.e, Number(r.seq)); }
    for (const r of x.rows) { applySurvey(r.data); s.seq.x = Math.max(s.seq.x, Number(r.seq)); }
    for (const r of pl.rows) { applyPulse(r.data, r.rl_key); s.seq.p = Math.max(s.seq.p, Number(r.seq)); }
    s.syncedAt = Date.now();
    s.dbError = null;
  } catch (err) {
    s.dbError = (err as Error).message;
    console.error("[weRev] Postgres sync failed:", s.dbError);
  }
}

export async function storageStatus() {
  const s = getStore();
  if (hasDb()) await sync(true);
  else s.dbError = null;
  return {
    primaryStore: "firestore" as const,
    storage: hasDb() ? ("postgres" as const) : ("memory" as const),
    postgresEnabled: hasDb(),
    blob: hasBlob() ? ("vercel-blob" as const) : ("inline" as const),
    databaseOk: hasDb() ? s.dbError == null : null,
    databaseError: hasDb() ? s.dbError : null,
    submissions: s.liveSubmissions,
    pulses: s.pulses.length,
    surveys: s.surveys.length,
    bootedAt: s.bootedAt,
  };
}

function consensusFor(pu: string, tier: TierId): Consensus {
  const s = getStore();
  const k = key(pu, tier);
  const hit = s.cache.get(k);
  if (hit) return hit;
  const c = computeConsensus(s.subs.get(k) ?? []);
  s.cache.set(k, c);
  return c;
}

export function statusFor(pu: string, tier: TierId): { status: ConsensusStatus; winner: string | null; submissions: number } {
  const c = consensusFor(pu, tier);
  return { status: c.status, winner: c.winner, submissions: c.totalSubmissions };
}

// ---------- aggregation ----------
export interface Tally {
  votes: Record<string, number>;
  totalValid: number;
  puTotal: number;
  reported: number;
  verified: number;
  pending: number;
  disputed: number;
  leader: string | null;
  leaderShare: number;
  coverage: number;
  confidence: number;
  confSum: number;
}

function emptyTally(puTotal: number): Tally {
  return { votes: {}, totalValid: 0, puTotal, reported: 0, verified: 0, pending: 0, disputed: 0, leader: null, leaderShare: 0, coverage: 0, confidence: 0, confSum: 0 };
}

function addPU(t: Tally, c: Consensus) {
  if (c.status === "unreported") return;
  t.reported += 1;
  const lw = c.leading?.weight ?? 0;
  t.confSum += c.status === "verified" ? Math.min(1, 0.6 + lw / 750) : c.status === "pending" ? Math.min(0.5, lw / 400) : 0.15;
  if (c.status === "pending") t.pending += 1;
  if (c.status === "disputed") t.disputed += 1;
  if (c.status === "verified" && c.votes) {
    t.verified += 1;
    for (const [p, v] of Object.entries(c.votes)) {
      t.votes[p] = (t.votes[p] ?? 0) + v;
      t.totalValid += v;
    }
  }
}

function finish(t: Tally): Tally {
  let leader: string | null = null;
  let best = 0;
  for (const [p, v] of Object.entries(t.votes)) if (v > best) { best = v; leader = p; }
  t.leader = leader;
  t.leaderShare = t.totalValid ? best / t.totalValid : 0;
  t.coverage = t.puTotal ? t.reported / t.puTotal : 0;
  t.confidence = t.reported ? Math.round((t.confSum / t.reported) * 100) : 0;
  return t;
}

export interface StateResult extends Tally {
  code: string;
  name: string;
  zone: Zone;
  lgas: number;
  wards: number;
  /** Leading party from pending (unverified) citizen reports when verified === 0. */
  pendingLeader: string | null;
  /** True on governorship tier for states not holding a 6 Feb 2027 governorship election (off-cycle or FCT). */
  govOffCycle?: boolean;
}

export interface PartySeatCount {
  party: string;
  won: number;
  leading: number;
}

export interface SeatsSummary {
  totalSeats: number;
  threshold: number | null;
  called: number;
  leadingTotal: number;
  unitLabel: "seats" | "states";
  offCycleStates?: string[];
  byParty: PartySeatCount[];
}

export interface LgaSummary { code: string; name: string; wards: number; pus: number; reported: number; verified: number; disputed: number; leader: string | null }

export interface ResultsPayload {
  tier: TierId;
  disclaimer: string;
  directory: { source: string; coordinatesSource: string; retrievedAt: string; totals: { states: number; lgas: number; wards: number; pollingUnits: number; withCoordinates: number } };
  national: Tally;
  states: StateResult[];
  race: Race;
  selectedState: null | { code: string; name: string; zone: Zone; tally: Tally; lgas: LgaSummary[] };
  liveSubmissions: number;
  updatedAt: number;
  rules: typeof RULES;
  survey: SurveySummary;
  spread: Spread | null;
  seats: SeatsSummary | null;
}

export const DISCLAIMER =
  "Unofficial citizen-monitored results. Figures are crowd-sourced polling-unit reports backed by photo/video evidence and are NOT official INEC results. Directory, parties and candidates come from official INEC publications.";

function puState(code: string) {
  const n = Number(code.slice(0, 2));
  return STATES.find((s) => s.inecId === n)?.code ?? null;
}

export async function getResults(tier: TierId, stateCode?: string | null, constituency?: string | null): Promise<ResultsPayload> {
  await sync();
  const s = getStore();
  const idx = await getIndex();
  const national = emptyTally(idx.totals.pollingUnits);
  const byState = new Map<string, Tally>();
  const pendingVotesByState = new Map<string, Record<string, number>>();
  const raceVotes = new Map<string, { verified: Record<string, number>; pending: Record<string, number>; verifiedCount: number; pendingCount: number }>();
  for (const st of idx.states) {
    byState.set(st.code, emptyTally(st.pollingUnits));
    pendingVotesByState.set(st.code, {});
  }
  const race = raceFor(tier, stateCode, constituency);
  for (const [k] of s.subs) {
    const [pu, t] = k.split("::");
    if (t !== tier) continue;
    const c = consensusFor(pu, tier);
    addPU(national, c);
    const sc = puState(pu);
    if (sc) {
      addPU(byState.get(sc)!, c);
      if (c.status === "pending" && c.leading?.votes) {
        const pv = pendingVotesByState.get(sc)!;
        for (const [p, v] of Object.entries(c.leading.votes)) pv[p] = (pv[p] ?? 0) + v;
      }
    }
    if ((tier === "senate" || tier === "reps" || tier === "assembly") && c.leading?.submissions[0]?.race) {
      const rKey = c.leading.submissions[0].race;
      let rv = raceVotes.get(rKey);
      if (!rv) { rv = { verified: {}, pending: {}, verifiedCount: 0, pendingCount: 0 }; raceVotes.set(rKey, rv); }
      if (c.status === "verified" && c.votes) {
        rv.verifiedCount += 1;
        for (const [p, v] of Object.entries(c.votes)) rv.verified[p] = (rv.verified[p] ?? 0) + v;
      } else if (c.status === "pending" && c.leading?.votes) {
        rv.pendingCount += 1;
        for (const [p, v] of Object.entries(c.leading.votes)) rv.pending[p] = (rv.pending[p] ?? 0) + v;
      }
    }
  }
  const topOf = (m: Record<string, number>): string | null => {
    let best: string | null = null;
    let bestV = 0;
    for (const [p, v] of Object.entries(m)) if (v > bestV) { bestV = v; best = p; }
    return best;
  };
  const govStatesSet = new Set(Object.keys(CANDIDATES.governorship));
  const states: StateResult[] = idx.states.map((st) => {
    const fin = finish(byState.get(st.code)!);
    const pendingLeader = fin.leader ? null : topOf(pendingVotesByState.get(st.code) ?? {});
    return {
      code: st.code,
      name: STATE_BY_CODE[st.code].name,
      zone: STATE_BY_CODE[st.code].zone,
      lgas: st.lgas,
      wards: st.wards,
      ...fin,
      pendingLeader,
      govOffCycle: tier === "governorship" ? !govStatesSet.has(st.code) : tier === "assembly" ? st.code === "FC" : undefined,
    };
  });

  // Compute seat/state scoreboard summary for Senate, House of Reps, and Governorship
  let seats: SeatsSummary | null = null;
  if (tier === "senate" || tier === "reps" || tier === "assembly") {
    const counts = new Map<string, { won: number; leading: number }>();
    let called = 0, leadingTotal = 0;
    for (const rv of raceVotes.values()) {
      const w = rv.verifiedCount > 0 ? topOf(rv.verified) : null;
      if (w) {
        called += 1;
        const e = counts.get(w) ?? { won: 0, leading: 0 };
        e.won += 1;
        counts.set(w, e);
      } else if (rv.pendingCount > 0) {
        const l = topOf(rv.pending);
        if (l) {
          leadingTotal += 1;
          const e = counts.get(l) ?? { won: 0, leading: 0 };
          e.leading += 1;
          counts.set(l, e);
        }
      }
    }
    const byParty: PartySeatCount[] = [...counts.entries()]
      .map(([party, c]) => ({ party, ...c }))
      .sort((a, b) => b.won - a.won || b.leading - a.leading);
    seats = {
      totalSeats: tier === "senate" ? 109 : tier === "reps" ? 360 : 993,
      threshold: tier === "senate" ? 55 : tier === "reps" ? 181 : null,
      called,
      leadingTotal,
      unitLabel: "seats",
      offCycleStates: tier === "assembly" ? ["FC"] : undefined,
      byParty,
    };
  } else if (tier === "governorship") {
    const counts = new Map<string, { won: number; leading: number }>();
    let called = 0, leadingTotal = 0;
    const offCycleStates: string[] = [];
    for (const st of states) {
      if (st.govOffCycle) { offCycleStates.push(st.code); continue; }
      if (st.verified > 0 && st.leader) {
        called += 1;
        const e = counts.get(st.leader) ?? { won: 0, leading: 0 };
        e.won += 1;
        counts.set(st.leader, e);
      } else if (st.pending > 0 && st.pendingLeader) {
        leadingTotal += 1;
        const e = counts.get(st.pendingLeader) ?? { won: 0, leading: 0 };
        e.leading += 1;
        counts.set(st.pendingLeader, e);
      }
    }
    const byParty: PartySeatCount[] = [...counts.entries()]
      .map(([party, c]) => ({ party, ...c }))
      .sort((a, b) => b.won - a.won || b.leading - a.leading);
    seats = {
      totalSeats: govStatesSet.size,
      threshold: null,
      called,
      leadingTotal,
      unitLabel: "states",
      offCycleStates,
      byParty,
    };
  }

  let selectedState: ResultsPayload["selectedState"] = null;
  const lgaVotes: { code: string; name: string; votes: Record<string, number> }[] = [];
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  if (st) {
    const dir = await getStateDir(st.code);
    const lgas: LgaSummary[] = (dir?.lgas ?? []).map((l) => {
      let reported = 0, verified = 0, disputed = 0;
      const lv: Record<string, number> = {};
      for (const w of l.wards)
        for (const p of w.pus) {
          const code = puCode(st.inecId, l.code, w.code, p[1]);
          if (!s.subs.has(key(code, tier))) continue;
          const c = consensusFor(code, tier);
          if (c.status !== "unreported") reported++;
          if (c.status === "verified") { verified++; for (const [pp, v] of Object.entries(c.votes ?? {})) lv[pp] = (lv[pp] ?? 0) + v; }
          if (c.status === "disputed") disputed++;
        }
      lgaVotes.push({ code: l.code, name: l.name, votes: lv });
      const leader = Object.entries(lv).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return { code: l.code, name: l.name, wards: l.wards.length, pus: l.wards.reduce((n, w) => n + w.pus.length, 0), reported, verified, disputed, leader };
    });
    selectedState = { code: st.code, name: st.name, zone: st.zone, tally: finish(byState.get(st.code)!), lgas };
  }

  let spread: Spread | null = null;
  if (tier === "presidential") {
    const pres = raceFor("presidential", null, null);
    spread = computeSpread("presidential", "Nigeria", null, states.map((x) => ({ code: x.code, name: x.name, votes: x.votes })), PRESIDENTIAL_THRESHOLD, pres.parties);
  } else if (tier === "governorship" && selectedState) {
    spread = computeSpread("governorship", selectedState.name, selectedState.code, lgaVotes, governorshipThreshold(lgaVotes.length), race.parties);
  }

  return {
    tier,
    spread,
    disclaimer: DISCLAIMER,
    directory: { source: idx.source, coordinatesSource: idx.coordinatesSource, retrievedAt: idx.retrievedAt, totals: idx.totals },
    national: finish(national),
    states,
    race,
    selectedState,
    liveSubmissions: s.liveSubmissions,
    updatedAt: s.updatedAt,
    rules: RULES,
    survey: getSurveySummary(tier),
    seats,
  };
}

// ---------- ward listing with status overlay ----------
export async function wardPUs(stateCode: string, lgaCode: string, wardCode: string, tier: TierId) {
  await sync();
  const st = STATE_BY_CODE[stateCode];
  const d = st ? await getStateDir(st.code) : null;
  const l = d?.lgas.find((x) => x.code === lgaCode);
  const w = l?.wards.find((x) => x.code === wardCode);
  if (!st || !l || !w) return null;
  return {
    state: { code: st.code, name: st.name },
    lga: { code: l.code, name: l.name },
    ward: { code: w.code, name: w.name },
    pus: w.pus.map((p) => {
      const code = puCode(st.inecId, l.code, w.code, p[1]);
      const ss = statusFor(code, tier);
      return { code, name: p[2], lat: p[3], lng: p[4], ...ss };
    }),
  };
}

export async function lgaWards(stateCode: string, lgaCode: string, tier: TierId) {
  await sync();
  const st = STATE_BY_CODE[stateCode];
  const d = st ? await getStateDir(st.code) : null;
  const l = d?.lgas.find((x) => x.code === lgaCode);
  if (!st || !l) return null;
  const s = getStore();
  return {
    state: { code: st.code, name: st.name },
    lga: { code: l.code, name: l.name },
    wards: l.wards.map((w) => {
      let reported = 0, verified = 0;
      for (const p of w.pus) {
        const code = puCode(st.inecId, l.code, w.code, p[1]);
        if (!s.subs.has(key(code, tier))) continue;
        const c = consensusFor(code, tier);
        if (c.status !== "unreported") reported++;
        if (c.status === "verified") verified++;
      }
      return { code: w.code, name: w.name, pus: w.pus.length, reported, verified };
    }),
  };
}

// ---------- polling unit drawer ----------
export interface EvidenceItem {
  id: string;
  hasVideo: boolean;
  hasPhoto: boolean;
  videoSeconds: number | null;
  gpsMatch: boolean;
  weight: number;
  photoThumb: string | null;
  videoThumb: string | null;
  telegramVerified: boolean;
  createdAt: number;
  matchesConsensus: boolean;
  photoUrl: string | null;
  videoUrl: string | null;
  ocrMismatch: boolean;
}

export async function getPUDetail(code: string, tier: TierId) {
  const pu = await resolvePU(code);
  if (!pu) return null;
  await sync();
  const s = getStore();
  const c = consensusFor(code, tier);
  const all = s.subs.get(key(code, tier)) ?? [];
  const leadSet = new Set(c.leading?.submissions.map((x) => x.id) ?? []);
  const ev = (c.leading?.submissions ?? []).filter((x) => isEvidenceBacked(x));
  const st = STATE_BY_CODE[pu.stateCode];
  return {
    pu: { ...pu, zone: st.zone },
    tier,
    race: c.leading?.submissions[0]?.race ?? null,
    status: c.status,
    reason: c.reason,
    votes: c.votes,
    accredited: c.leading?.accredited ?? null,
    valid: c.leading?.valid ?? null,
    rejected: c.leading?.rejected ?? null,
    winner: c.winner,
    matchingEvidence: c.matchingEvidence,
    overruledUnsupported: c.overruledUnsupported,
    totalSubmissions: c.totalSubmissions,
    rivals: c.rivals.map((r) => ({ votes: r.votes, evidenceCount: r.evidenceCount, textOnlyCount: r.textOnlyCount, weight: r.weight })),
    leadingWeight: c.leading?.weight ?? 0,
    breakdown: {
      video: { count: ev.filter((x) => x.hasVideo).length, weight: ev.filter((x) => x.hasVideo).length * 45 },
      photo: { count: ev.filter((x) => x.hasPhoto).length, weight: ev.filter((x) => x.hasPhoto).length * 40 },
      gps: { count: ev.filter((x) => x.gpsMatch).length, weight: ev.filter((x) => x.gpsMatch).length * 15 },
    },
    evidence: all
      .filter((x) => isEvidenceBacked(x))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12)
      .map<EvidenceItem>((x) => ({ id: x.id, hasVideo: x.hasVideo, hasPhoto: x.hasPhoto, videoSeconds: x.videoSeconds ?? null, gpsMatch: x.gpsMatch, weight: x.weight, photoThumb: x.photoThumb ?? null, videoThumb: x.videoThumb ?? null, telegramVerified: x.telegramVerified, createdAt: x.createdAt, matchesConsensus: leadSet.has(x.id), photoUrl: x.photoUrl ?? null, videoUrl: x.videoUrl ?? null, ocrMismatch: !!x.ocrMismatch })),
    ocr: {
      autoRead: all.filter((x) => x.ocrTallies).length,
      mismatched: all.filter((x) => x.ocrMismatch).length,
      flags: all
        .filter((x) => x.ocrMismatch && x.ocrMismatches?.length)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5)
        .map((x) => ({ submissionId: x.id, createdAt: x.createdAt, confidence: x.ocrConfidence ?? null, items: x.ocrMismatches ?? [] })),
    },
    rules: RULES,
  };
}
export type PUDetail = NonNullable<Awaited<ReturnType<typeof getPUDetail>>>;

// ---------- submissions ----------
export interface SubmissionInput {
  puCode: string;
  tier: TierId;
  constituency: string | null;
  userId: string;
  telegramVerified: boolean;
  votes: Record<string, number>;
  accredited: number;
  valid: number;
  rejected: number;
  hasVideo: boolean;
  hasPhoto: boolean;
  videoSeconds: number | null;
  videoHash: string | null;
  photoHash: string | null;
  photoThumb: string | null;
  videoThumb: string | null;
  gps: { lat: number; lng: number; accuracy?: number } | null;
  survey: { votedFor: string | null; experience: string | null; issues: string[] } | null;
  ocrTallies?: Record<string, number> | null;
  ocrConfidence?: number | null;
  photoUrl?: string | null;
  videoUrl?: string | null;
}

export async function addSubmission(input: SubmissionInput) {
  await sync(true);
  const s = getStore();
  const pu = await resolvePU(input.puCode);
  if (!pu) return { ok: false as const, status: 404, error: "Unknown INEC polling unit code." };
  const race = raceFor(input.tier, pu.stateCode, input.constituency);
  if (race.status !== "published" && race.status !== "siec") return { ok: false as const, status: 400, error: race.note };
  const ukey = input.userId + "|" + pu.code + "|" + input.tier;
  if (s.userKeys.has(ukey)) return { ok: false as const, status: 409, error: "You have already submitted a result for this polling unit and election." };

  const allowed = new Set(race.parties);
  const votes: Record<string, number> = {};
  for (const p of race.parties) votes[p] = 0;
  for (const [p, raw] of Object.entries(input.votes)) {
    if (!allowed.has(p)) return { ok: false as const, status: 400, error: "Party " + p + " is not on the official ballot for this race." };
    const v = Math.floor(Number(raw));
    if (!Number.isFinite(v) || v < 0 || v > 100000) return { ok: false as const, status: 400, error: "Invalid vote count for " + (PARTY_BY_ID[p]?.acronym ?? p) + "." };
    votes[p] = v;
  }
  const sum = Object.values(votes).reduce((a, b) => a + b, 0);
  if (sum !== input.valid) return { ok: false as const, status: 400, error: "Party votes (" + sum + ") must add up to total valid votes (" + input.valid + ")." };
  if (input.valid + input.rejected > input.accredited) return { ok: false as const, status: 400, error: "Valid + rejected votes cannot exceed accredited voters." };
  if (input.accredited > 20000) return { ok: false as const, status: 400, error: "Accredited voters look implausibly high for a single polling unit." };

  let duplicateMedia = false;
  let hasVideo = input.hasVideo;
  let hasPhoto = input.hasPhoto;
  for (const [h, kind] of [[input.videoHash, "v"], [input.photoHash, "p"]] as const) {
    if (!h) continue;
    const owner = s.mediaHashes.get(h);
    if (owner && owner !== input.userId) {
      duplicateMedia = true;
      if (kind === "v") hasVideo = false;
      else hasPhoto = false;
    }
  }
  if (hasVideo && input.videoSeconds != null && input.videoSeconds > 20) hasVideo = false;

  let gpsDistanceKm: number | null = null;
  let gpsMatch = false;
  if (input.gps && pu.lat != null && pu.lng != null) {
    gpsDistanceKm = +haversine(input.gps.lat, input.gps.lng, pu.lat, pu.lng).toFixed(3);
    gpsMatch = gpsDistanceKm <= RULES.gpsRadiusKm;
  }

  const weight = evidenceWeight({ hasVideo, hasPhoto, gpsMatch });
  let ocrTallies: Record<string, number> | null = null;
  if (input.ocrTallies) {
    ocrTallies = {};
    for (const [p, v] of Object.entries(input.ocrTallies)) if (allowed.has(p) && Number.isFinite(v) && v >= 0 && v <= 100000) ocrTallies[p] = Math.floor(v);
    if (Object.keys(ocrTallies).length === 0) ocrTallies = null;
  }
  const mism = diffOcr(votes, ocrTallies);
  const sub: Submission = {
    id: newId("sub"),
    puId: pu.code,
    tier: input.tier,
    race: race.raceId ?? input.tier,
    userId: input.userId,
    votes,
    accredited: input.accredited,
    valid: input.valid,
    rejected: input.rejected,
    hasVideo,
    hasPhoto,
    videoSeconds: input.videoSeconds,
    gpsMatch,
    gpsDistanceKm,
    weight,
    photoThumb: hasPhoto ? input.photoThumb : null,
    videoThumb: hasVideo ? input.videoThumb : null,
    duplicateMedia,
    telegramVerified: input.telegramVerified,
    seeded: false,
    createdAt: Date.now(),
    ocrTallies,
    ocrConfidence: ocrTallies ? input.ocrConfidence ?? null : null,
    ocrMismatch: mism.length > 0,
    ocrMismatches: mism,
    photoUrl: hasPhoto ? input.photoUrl ?? null : null,
    videoUrl: hasVideo ? input.videoUrl ?? null : null,
  };
  const survey: SurveyResponse | null = input.survey ? { id: newId("svy"), puId: pu.code, tier: input.tier, votedFor: input.survey.votedFor, experience: input.survey.experience, issues: input.survey.issues.slice(0, 8), createdAt: Date.now() } : null;
  if (hasDb()) {
    try {
      const p = await db();
      const ins = await p.query("INSERT INTO submissions (id, pu_code, tier, user_key, ocr_mismatch, data) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_key) DO NOTHING RETURNING seq", [sub.id, sub.puId, sub.tier, ukey, sub.ocrMismatch, JSON.stringify(sub)]);
      if (ins.rowCount === 0) return { ok: false as const, status: 409, error: "You have already submitted a result for this polling unit and election." };
      const ev: [string, string | null, string | null][] = [];
      if (hasVideo) ev.push(["video", input.videoHash, sub.videoUrl ?? null]);
      if (hasPhoto) ev.push(["photo", input.photoHash, sub.photoUrl ?? null]);
      for (const [kind, sha, url] of ev) await p.query("INSERT INTO evidence (submission_id, kind, sha256, user_id, url) VALUES ($1,$2,$3,$4,$5)", [sub.id, kind, sha, input.userId, url]);
      if (survey) await p.query("INSERT INTO exit_surveys (id, pu_code, tier, data) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING", [survey.id, survey.puId, survey.tier, JSON.stringify(survey)]);
    } catch (err) {
      console.error("[weRev] Postgres write failed:", (err as Error).message);
      return { ok: false as const, status: 503, error: "Storage is temporarily unavailable. Please retry in a moment." };
    }
  }
  applySubmission(sub, ukey);
  if (input.videoHash && hasVideo) s.mediaHashes.set(input.videoHash, input.userId);
  if (input.photoHash && hasPhoto) s.mediaHashes.set(input.photoHash, input.userId);
  if (survey) applySurvey(survey);
  s.updatedAt = Date.now();

  const c = consensusFor(pu.code, input.tier);
  const myCluster = [c.leading, ...c.rivals].find((cl) => cl?.submissions.some((x) => x.id === sub.id)) ?? null;
  return {
    ok: true as const,
    submissionId: sub.id,
    pu: { code: pu.code, name: pu.name, ward: pu.ward.name, lga: pu.lga.name, state: pu.stateName },
    race: race.label,
    weight,
    breakdown: { video: hasVideo ? 45 : 0, photo: hasPhoto ? 40 : 0, gps: gpsMatch ? 15 : 0 },
    evidenceBacked: isEvidenceBacked(sub),
    gpsDistanceKm,
    duplicateMedia,
    ocrMismatch: sub.ocrMismatch ?? false,
    ocrMismatches: sub.ocrMismatches ?? [],
    matchingCitizens: myCluster ? myCluster.submissions.length - 1 : 0,
    consensus: { status: c.status, reason: c.reason, matchingEvidence: c.matchingEvidence, overruledUnsupported: c.overruledUnsupported, totalSubmissions: c.totalSubmissions, winner: c.winner, youMatchConsensus: !!c.leading?.submissions.some((x) => x.id === sub.id) },
  };
}

export interface SurveySummary { responses: number; votedFor: Record<string, number>; experience: Record<string, number>; issues: Record<string, number> }

export function getSurveySummary(tier: TierId): SurveySummary {
  const rows = getStore().surveys.filter((x) => x.tier === tier);
  const out: SurveySummary = { responses: rows.length, votedFor: {}, experience: {}, issues: {} };
  for (const r of rows) {
    if (r.votedFor) out.votedFor[r.votedFor] = (out.votedFor[r.votedFor] ?? 0) + 1;
    if (r.experience) out.experience[r.experience] = (out.experience[r.experience] ?? 0) + 1;
    for (const x of r.issues) out.issues[x] = (out.issues[x] ?? 0) + 1;
  }
  return out;
}


// ---------- Election-Day Pulse ----------
export interface PulseInput { puCode: string; tag: PulseTag; userId: string; telegramVerified: boolean; note: string | null; gps: { lat: number; lng: number } | null }

export async function addPulse(input: PulseInput) {
  await sync(true);
  const s = getStore();
  const pu = await resolvePU(input.puCode);
  if (!pu) return { ok: false as const, status: 404, error: "Unknown INEC polling unit code." };
  const now = Date.now();
  const rlKey = input.userId + "|" + pu.code + "|" + input.tag + "|" + Math.floor(now / PULSE_WINDOW_MS);
  if (s.pulseKeys.has(rlKey)) return { ok: false as const, status: 429, error: "You already logged this signal for this polling unit in the last 30 minutes." };
  let gpsMatch = false;
  if (input.gps && pu.lat != null && pu.lng != null) gpsMatch = haversine(input.gps.lat, input.gps.lng, pu.lat, pu.lng) <= RULES.gpsRadiusKm;
  const ev: PulseEvent = { id: newId("pls"), puCode: pu.code, puName: pu.name, stateCode: pu.stateCode, lga: pu.lga.name, tag: input.tag, note: input.note, telegramVerified: input.telegramVerified, gpsMatch, createdAt: now };
  if (hasDb()) {
    try {
      const p = await db();
      const ins = await p.query("INSERT INTO pulse_events (id, rl_key, pu_code, state_code, tag, user_key, note, lat, lng, data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (rl_key) DO NOTHING RETURNING seq", [ev.id, rlKey, ev.puCode, ev.stateCode, ev.tag, input.userId, ev.note, input.gps?.lat ?? null, input.gps?.lng ?? null, JSON.stringify(ev)]);
      if (ins.rowCount === 0) return { ok: false as const, status: 429, error: "You already logged this signal for this polling unit in the last 30 minutes." };
    } catch (err) {
      console.error("[weRev] Postgres pulse write failed:", (err as Error).message);
      return { ok: false as const, status: 503, error: "Storage is temporarily unavailable. Please retry." };
    }
  }
  applyPulse(ev, rlKey);
  return { ok: true as const, pulse: { id: ev.id, tag: ev.tag, puCode: ev.puCode, puName: ev.puName, stateCode: ev.stateCode, gpsMatch, createdAt: ev.createdAt } };
}

export async function getPulse(stateCode?: string | null, puCode?: string | null): Promise<PulsePayload> {
  await sync();
  const s = getStore();
  const national = emptyPulseCounts();
  const byState: Record<string, PulseStateSummary> = {};
  const scoped = emptyPulseCounts();
  let scopedTotal = 0;
  const pus = new Set<string>();
  for (const e of s.pulses) {
    national[e.tag] += 1;
    pus.add(e.puCode);
    const b = (byState[e.stateCode] ??= { counts: emptyPulseCounts(), total: 0, alerts: 0, incidents: 0, lastAt: 0 });
    b.counts[e.tag] += 1;
    b.total += 1;
    if (PULSE_ALERT_TAGS.includes(e.tag)) b.alerts += 1;
    if (e.tag === "incident") b.incidents += 1;
    b.lastAt = Math.max(b.lastAt, e.createdAt);
    if ((!stateCode || e.stateCode === stateCode) && (!puCode || e.puCode === puCode)) { scoped[e.tag] += 1; scopedTotal += 1; }
  }
  const recent: PulseLogItem[] = s.pulses
    .filter((e) => (!stateCode || e.stateCode === stateCode) && (!puCode || e.puCode === puCode))
    .slice(-25)
    .reverse()
    .map((e) => ({ id: e.id, tag: e.tag, puCode: e.puCode, puName: e.puName, stateCode: e.stateCode, lga: e.lga, note: e.note, telegramVerified: e.telegramVerified, gpsMatch: e.gpsMatch, createdAt: e.createdAt }));
  return { tags: PULSE_TAGS, hours: PULSE_HOURS, national, total: s.pulses.length, reportingPUs: pus.size, byState, scope: { state: stateCode ?? null, pu: puCode ?? null, counts: scoped, total: scopedTotal }, recent, updatedAt: s.updatedAt };
}

// ---------- "Needs a Second Witness" radar ----------
export type WitnessStatus = "disputed" | "pending_verification" | "unreported" | "verified";
const W_PRIORITY: Record<WitnessStatus, number> = { disputed: 0, pending_verification: 1, unreported: 2, verified: 3 };
const toWitness = (c: ConsensusStatus): WitnessStatus => (c === "pending" ? "pending_verification" : c);

export interface WitnessItem { code: string; name: string; stateCode: string; stateName: string; lga: string; ward: string; lat: number | null; lng: number | null; distanceM: number | null; status: WitnessStatus; reports: number; matchingEvidence: number }

export async function nearbyWitness(lat: number, lng: number, radiusKm: number, tier: TierId, limit = 30) {
  await sync();
  const s = getStore();
  const idx = await getIndex();
  const pad = radiusKm / 100 + 0.02;
  const cand = idx.states.filter((x) => x.bbox && lat >= x.bbox[0] - pad && lat <= x.bbox[2] + pad && lng >= x.bbox[1] - pad && lng <= x.bbox[3] + pad);
  const dLat = radiusKm / 110.5;
  const dLng = radiusKm / (111.3 * Math.cos((lat * Math.PI) / 180));
  const all: WitnessItem[] = [];
  const counts = { disputed: 0, pending_verification: 0, unreported: 0, verified: 0 };
  for (const st of cand) {
    const d = await getStateDir(st.code);
    if (!d) continue;
    for (const l of d.lgas)
      for (const w of l.wards)
        for (const p of w.pus) {
          if (p[3] == null || p[4] == null) continue;
          if (Math.abs(p[3] - lat) > dLat || Math.abs(p[4] - lng) > dLng) continue;
          const km = haversine(lat, lng, p[3], p[4]);
          if (km > radiusKm) continue;
          const code = puCode(d.inecId, l.code, w.code, p[1]);
          const has = s.subs.has(key(code, tier));
          const c = has ? consensusFor(code, tier) : null;
          const status = toWitness(c?.status ?? "unreported");
          counts[status] += 1;
          if (status === "verified") continue;
          all.push({ code, name: p[2], stateCode: d.code, stateName: STATE_BY_CODE[d.code].name, lga: l.name, ward: w.name, lat: p[3], lng: p[4], distanceM: Math.round(km * 1000), status, reports: c?.totalSubmissions ?? 0, matchingEvidence: c?.matchingEvidence ?? 0 });
        }
  }
  all.sort((a, b) => W_PRIORITY[a.status] - W_PRIORITY[b.status] || (a.distanceM ?? 0) - (b.distanceM ?? 0));
  return { center: { lat, lng }, radiusKm, tier, counts: { ...counts, scanned: counts.disputed + counts.pending_verification + counts.unreported + counts.verified }, results: all.slice(0, limit) };
}

export async function witnessQueue(tier: TierId, stateCode?: string | null, limit = 40) {
  await sync();
  const s = getStore();
  const items: WitnessItem[] = [];
  const counts = { disputed: 0, pending_verification: 0 };
  for (const [k] of s.subs) {
    const [code, t] = k.split("::");
    if (t !== tier) continue;
    if (stateCode && puState(code) !== stateCode) continue;
    const c = consensusFor(code, tier);
    if (c.status !== "disputed" && c.status !== "pending") continue;
    const status = toWitness(c.status);
    counts[status as "disputed" | "pending_verification"] += 1;
    const pu = await resolvePU(code);
    if (!pu) continue;
    items.push({ code, name: pu.name, stateCode: pu.stateCode, stateName: pu.stateName, lga: pu.lga.name, ward: pu.ward.name, lat: pu.lat, lng: pu.lng, distanceM: null, status, reports: c.totalSubmissions, matchingEvidence: c.matchingEvidence });
  }
  items.sort((a, b) => W_PRIORITY[a.status] - W_PRIORITY[b.status] || b.reports - a.reports);
  return { tier, state: stateCode ?? null, counts, total: items.length, results: items.slice(0, limit), updatedAt: s.updatedAt };
}

/** Number of citizen reports (witnesses) for a tier, optionally within a state. */
export async function witnessCount(tier: TierId, stateCode?: string | null) {
  await sync();
  const s = getStore();
  let n = 0;
  for (const [k, list] of s.subs) {
    const [code, t] = k.split("::");
    if (t !== tier) continue;
    if (stateCode && puState(code) !== stateCode) continue;
    n += list.length;
  }
  return n;
}



// ---------- Public Live Evidence Feed ----------
export type EvidenceKind = "all" | "video" | "photo" | "disputed";

export interface EvidenceFeedItem {
  id: string;
  puCode: string;
  puName: string;
  ward: string;
  lga: string;
  lgaCode: string;
  stateCode: string;
  stateName: string;
  tier: TierId;
  race: string;
  createdAt: number;
  citizenTag: string;
  hasVideo: boolean;
  hasPhoto: boolean;
  videoSeconds: number | null;
  photoThumb: string | null;
  videoThumb: string | null;
  photoUrl: string | null;
  videoUrl: string | null;
  gpsMatch: boolean;
  gpsDistanceKm: number | null;
  telegramVerified: boolean;
  weight: number;
  consensusStatus: ConsensusStatus;
  matchingEvidence: number;
  totalSubmissions: number;
  ocrMismatch: boolean;
  ocrMismatches: { party: string; submitted: number; ocr: number }[];
  topVotes: { party: string; votes: number }[];
  totalValid: number;
}

export interface EvidenceFeedPayload {
  items: EvidenceFeedItem[];
  counts: { total: number; video: number; photo: number; disputed: number };
  hasMore: boolean;
  nextBefore: number | null;
  updatedAt: number;
}

function anonymizeCitizen(userId: string): string {
  const h = createHash("sha256").update("werev-citizen-v1:" + userId).digest("hex").slice(0, 6);
  return "Citizen #" + h;
}

export async function getEvidenceFeed(opts: {
  limit?: number;
  before?: number | null;
  state?: string | null;
  lga?: string | null;
  tier?: TierId | null;
  kind?: EvidenceKind;
}): Promise<EvidenceFeedPayload> {
  await sync();
  const s = getStore();
  const limit = Math.max(1, Math.min(60, Math.floor(opts.limit ?? 24)));
  const stateFilter = opts.state ? opts.state.toUpperCase() : null;
  const lgaFilter = opts.lga ? opts.lga.trim().toLowerCase() : null;
  const tierFilter = opts.tier ?? null;
  const kind: EvidenceKind = opts.kind ?? "all";
  const before = opts.before && Number.isFinite(opts.before) ? opts.before : null;

  const counts = { total: 0, video: 0, photo: 0, disputed: 0 };
  const candidates: { sub: Submission; c: Consensus }[] = [];

  for (const [k, list] of s.subs) {
    const [pu, t] = k.split("::");
    if (tierFilter && t !== tierFilter) continue;
    if (stateFilter && puState(pu) !== stateFilter) continue;
    const c = consensusFor(pu, t as TierId);
    for (const sub of list) {
      if (!sub.hasVideo && !sub.hasPhoto) continue;
      counts.total += 1;
      if (sub.hasVideo) counts.video += 1;
      if (sub.hasPhoto) counts.photo += 1;
      if (c.status === "disputed") counts.disputed += 1;
      if (kind === "video" && !sub.hasVideo) continue;
      if (kind === "photo" && !sub.hasPhoto) continue;
      if (kind === "disputed" && c.status !== "disputed") continue;
      if (before !== null && sub.createdAt >= before) continue;
      candidates.push({ sub, c });
    }
  }

  candidates.sort((a, b) => b.sub.createdAt - a.sub.createdAt);

  const items: EvidenceFeedItem[] = [];
  let scanned = 0;
  let hasMore = false;

  for (const { sub, c } of candidates) {
    const pu = await resolvePU(sub.puId);
    if (!pu) continue;
    if (lgaFilter && !pu.lga.name.toLowerCase().includes(lgaFilter) && pu.lga.code !== lgaFilter) continue;
    if (items.length >= limit) {
      hasMore = true;
      break;
    }
    scanned += 1;
    const topVotes = Object.entries(sub.votes)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([party, votes]) => ({ party, votes }));
    items.push({
      id: sub.id,
      puCode: sub.puId,
      puName: pu.name,
      ward: pu.ward.name,
      lga: pu.lga.name,
      lgaCode: pu.lga.code,
      stateCode: pu.stateCode,
      stateName: pu.stateName,
      tier: sub.tier,
      race: sub.race,
      createdAt: sub.createdAt,
      citizenTag: anonymizeCitizen(sub.userId),
      hasVideo: sub.hasVideo,
      hasPhoto: sub.hasPhoto,
      videoSeconds: sub.videoSeconds ?? null,
      photoThumb: sub.photoThumb ?? null,
      videoThumb: sub.videoThumb ?? null,
      photoUrl: sub.photoUrl ?? null,
      videoUrl: sub.videoUrl ?? null,
      gpsMatch: sub.gpsMatch,
      gpsDistanceKm: sub.gpsDistanceKm ?? null,
      telegramVerified: sub.telegramVerified,
      weight: sub.weight,
      consensusStatus: c.status,
      matchingEvidence: c.matchingEvidence,
      totalSubmissions: c.totalSubmissions,
      ocrMismatch: !!sub.ocrMismatch,
      ocrMismatches: sub.ocrMismatches ?? [],
      topVotes,
      totalValid: sub.valid,
    });
  }

  void scanned;
  const nextBefore = hasMore && items.length > 0 ? items[items.length - 1].createdAt : null;
  return { items, counts, hasMore, nextBefore, updatedAt: s.updatedAt };
}
