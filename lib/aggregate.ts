// Client-safe real-time election aggregation helpers shared across Portal, Evidence, Review, Audit, and PUDrawer.
import indexFile from "@/data/inec/index.json";
import { CANDIDATES, raceFor } from "./candidates";
import { RULES, computeConsensus, isEvidenceBacked, type Consensus, type ConsensusStatus, type Submission } from "./consensus";
import { PARTY_BY_ID, STATE_BY_CODE, STATES, type TierId } from "./data";
import { PULSE_ALERT_TAGS, PULSE_HOURS, PULSE_TAGS, emptyPulseCounts, type PulseLogItem, type PulsePayload, type PulseStateSummary, type PulseTag } from "./pulse";
import { PRESIDENTIAL_THRESHOLD, computeSpread, governorshipThreshold, type Spread } from "./spread";
import type { EvidenceFeedItem, EvidenceFeedPayload, EvidenceKind, PartySeatCount, ResultsPayload, SeatsSummary, StateResult, Tally, WitnessItem, WitnessStatus } from "./store";

export interface StoredSubmission extends Submission {
  puName: string;
  stateCode: string;
  stateName: string;
  lgaCode: string;
  lgaName: string;
  wardCode: string;
  wardName: string;
  citizenTag: string;
  authorUid?: string;
  photoHash?: string | null;
  videoHash?: string | null;
  publicVisibility?: boolean;
  adminNote?: string | null;
  resolvedStatus?: "open" | "resolved_verified" | "dismissed_spam" | null;
  demo?: boolean;
}

export interface StoredExitSurvey {
  id: string;
  puCode: string;
  stateCode: string;
  tier: TierId;
  votedFor: string | null;
  experience: string | null;
  issues: string[];
  createdAt: number;
  authorUid?: string;
  publicVisibility?: boolean;
  demo?: boolean;
}

export interface StoredPulse {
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
  authorUid?: string;
  demo?: boolean;
}

interface IndexMeta {
  source: string;
  coordinatesSource: string;
  retrievedAt: string;
  totals: { states: number; lgas: number; wards: number; pollingUnits: number; withCoordinates: number };
  states: { code: string; inecId: number; name: string; lgas: number; wards: number; pollingUnits: number }[];
}

export const INEC_INDEX = indexFile as unknown as IndexMeta;

export const LIVE_DISCLAIMER =
  "Unofficial citizen-monitored results. Figures are crowd-sourced polling-unit reports backed by photo/video evidence and are NOT official INEC results. Directory, parties and candidates come from official INEC publications.";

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
  for (const [p, v] of Object.entries(t.votes)) {
    if (v > best) {
      best = v;
      leader = p;
    }
  }
  t.leader = leader;
  t.leaderShare = t.totalValid ? best / t.totalValid : 0;
  t.coverage = t.puTotal ? t.reported / t.puTotal : 0;
  t.confidence = t.reported ? Math.round((t.confSum / t.reported) * 100) : 0;
  return t;
}

function topOf(m: Record<string, number>): string | null {
  let best: string | null = null;
  let bestV = 0;
  for (const [p, v] of Object.entries(m)) {
    if (v > bestV) {
      bestV = v;
      best = p;
    }
  }
  return best;
}

function groupByPuTier(subs: StoredSubmission[]) {
  const map = new Map<string, StoredSubmission[]>();
  for (const s of subs) {
    const k = s.puId + "::" + s.tier;
    const arr = map.get(k);
    if (arr) arr.push(s);
    else map.set(k, [s]);
  }
  return map;
}

export function puStateFromCode(code: string): string | null {
  const n = Number(code.slice(0, 2));
  return STATES.find((s) => s.inecId === n)?.code ?? null;
}

export function aggregateResults(
  subs: StoredSubmission[],
  tier: TierId,
  stateCode?: string | null,
  constituency?: string | null,
): ResultsPayload {
  const grouped = groupByPuTier(subs);
  const national = emptyTally(INEC_INDEX.totals.pollingUnits);
  const byState = new Map<string, Tally>();
  const pendingVotesByState = new Map<string, Record<string, number>>();
  const raceVotes = new Map<string, { verified: Record<string, number>; pending: Record<string, number>; verifiedCount: number; pendingCount: number }>();

  for (const st of INEC_INDEX.states) {
    byState.set(st.code, emptyTally(st.pollingUnits));
    pendingVotesByState.set(st.code, {});
  }

  let updatedAt = 0;
  for (const s of subs) {
    if (s.createdAt > updatedAt) updatedAt = s.createdAt;
  }

  const race = raceFor(tier, stateCode, constituency);
  for (const [k, list] of grouped) {
    const [pu, t] = k.split("::");
    if (t !== tier) continue;
    const c = computeConsensus(list);
    addPU(national, c);
    const sc = list[0]?.stateCode ?? puStateFromCode(pu);
    if (sc && byState.has(sc)) {
      addPU(byState.get(sc)!, c);
      if (c.status === "pending" && c.leading?.votes) {
        const pv = pendingVotesByState.get(sc)!;
        for (const [p, v] of Object.entries(c.leading.votes)) pv[p] = (pv[p] ?? 0) + v;
      }
    }
    if ((tier === "senate" || tier === "reps" || tier === "assembly") && c.leading?.submissions[0]?.race) {
      const rKey = c.leading.submissions[0].race;
      let rv = raceVotes.get(rKey);
      if (!rv) {
        rv = { verified: {}, pending: {}, verifiedCount: 0, pendingCount: 0 };
        raceVotes.set(rKey, rv);
      }
      if (c.status === "verified" && c.votes) {
        rv.verifiedCount += 1;
        for (const [p, v] of Object.entries(c.votes)) rv.verified[p] = (rv.verified[p] ?? 0) + v;
      } else if (c.status === "pending" && c.leading?.votes) {
        rv.pendingCount += 1;
        for (const [p, v] of Object.entries(c.leading.votes)) rv.pending[p] = (rv.pending[p] ?? 0) + v;
      }
    }
  }

  const govStatesSet = new Set(Object.keys(CANDIDATES.governorship));
  const states: StateResult[] = INEC_INDEX.states.map((st) => {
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

  let seats: SeatsSummary | null = null;
  if (tier === "senate" || tier === "reps" || tier === "assembly") {
    const counts = new Map<string, { won: number; leading: number }>();
    let called = 0;
    let leadingTotal = 0;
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
    const totalSeats = tier === "senate" ? 109 : tier === "reps" ? 360 : 993;
    const threshold = tier === "senate" ? 55 : tier === "reps" ? 181 : null;
    seats = { totalSeats, threshold, called, leadingTotal, unitLabel: "seats", offCycleStates: tier === "assembly" ? ["FC"] : undefined, byParty };
  } else if (tier === "governorship") {
    const counts = new Map<string, { won: number; leading: number }>();
    let called = 0;
    let leadingTotal = 0;
    const offCycleStates: string[] = [];
    for (const st of states) {
      if (st.govOffCycle) {
        offCycleStates.push(st.code);
        continue;
      }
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
    seats = { totalSeats: govStatesSet.size, threshold: null, called, leadingTotal, unitLabel: "states", offCycleStates, byParty };
  }

  let spread: Spread | null = null;
  if (tier === "presidential") {
    const pres = raceFor("presidential", null, null);
    spread = computeSpread("presidential", "Nigeria", null, states.map((x) => ({ code: x.code, name: x.name, votes: x.votes })), PRESIDENTIAL_THRESHOLD, pres.parties);
  } else if (tier === "governorship" && stateCode && STATE_BY_CODE[stateCode]) {
    const st = STATE_BY_CODE[stateCode];
    const lgaMap = new Map<string, { code: string; name: string; votes: Record<string, number> }>();
    for (const [k, list] of grouped) {
      const [, t] = k.split("::");
      if (t !== tier) continue;
      const first = list[0];
      if (!first || first.stateCode !== stateCode) continue;
      const c = computeConsensus(list);
      if (c.status !== "verified" || !c.votes) continue;
      const lv = lgaMap.get(first.lgaCode) ?? { code: first.lgaCode, name: first.lgaName, votes: {} };
      for (const [p, v] of Object.entries(c.votes)) lv.votes[p] = (lv.votes[p] ?? 0) + v;
      lgaMap.set(first.lgaCode, lv);
    }
    const lgaVotes = [...lgaMap.values()];
    const idxState = INEC_INDEX.states.find((x) => x.code === stateCode);
    spread = computeSpread("governorship", st.name, st.code, lgaVotes, governorshipThreshold(idxState?.lgas ?? Math.max(1, lgaVotes.length)), race.parties);
  }

  const selectedState = stateCode && STATE_BY_CODE[stateCode]
    ? { code: stateCode, name: STATE_BY_CODE[stateCode].name, zone: STATE_BY_CODE[stateCode].zone, tally: finish(byState.get(stateCode)!), lgas: [] }
    : null;

  return {
    tier,
    disclaimer: LIVE_DISCLAIMER,
    directory: { source: INEC_INDEX.source, coordinatesSource: INEC_INDEX.coordinatesSource, retrievedAt: INEC_INDEX.retrievedAt, totals: INEC_INDEX.totals },
    national: finish(national),
    states,
    race,
    selectedState,
    liveSubmissions: subs.length,
    updatedAt,
    rules: RULES,
    survey: { responses: 0, votedFor: {}, experience: {}, issues: {} },
    spread,
    seats,
  };
}

export function aggregatePulse(pulses: StoredPulse[], stateCode?: string | null, puCode?: string | null): PulsePayload {
  const national = emptyPulseCounts();
  const byState: Record<string, PulseStateSummary> = {};
  const scoped = emptyPulseCounts();
  let scopedTotal = 0;
  let updatedAt = 0;
  const pus = new Set<string>();

  for (const e of pulses) {
    national[e.tag] += 1;
    pus.add(e.puCode);
    if (e.createdAt > updatedAt) updatedAt = e.createdAt;
    const b = (byState[e.stateCode] ??= { counts: emptyPulseCounts(), total: 0, alerts: 0, incidents: 0, lastAt: 0 });
    b.counts[e.tag] += 1;
    b.total += 1;
    if (PULSE_ALERT_TAGS.includes(e.tag)) b.alerts += 1;
    if (e.tag === "incident") b.incidents += 1;
    b.lastAt = Math.max(b.lastAt, e.createdAt);
    if ((!stateCode || e.stateCode === stateCode) && (!puCode || e.puCode === puCode)) {
      scoped[e.tag] += 1;
      scopedTotal += 1;
    }
  }

  const recent: PulseLogItem[] = [...pulses]
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((e) => (!stateCode || e.stateCode === stateCode) && (!puCode || e.puCode === puCode))
    .slice(0, 25)
    .map((e) => ({
      id: e.id,
      tag: e.tag,
      puCode: e.puCode,
      puName: e.puName,
      stateCode: e.stateCode,
      lga: e.lga,
      note: e.note,
      telegramVerified: e.telegramVerified,
      gpsMatch: e.gpsMatch,
      createdAt: e.createdAt,
    }));

  return { tags: PULSE_TAGS, hours: PULSE_HOURS, national, total: pulses.length, reportingPUs: pus.size, byState, scope: { state: stateCode ?? null, pu: puCode ?? null, counts: scoped, total: scopedTotal }, recent, updatedAt };
}

export function aggregateEvidenceFeed(
  subs: StoredSubmission[],
  opts: { limit?: number; before?: number | null; state?: string | null; lga?: string | null; tier?: TierId | null; kind?: EvidenceKind },
): EvidenceFeedPayload {
  const limit = Math.max(1, Math.min(60, Math.floor(opts.limit ?? 24)));
  const stateFilter = opts.state ? opts.state.toUpperCase() : null;
  const lgaFilter = opts.lga ? opts.lga.trim().toLowerCase() : null;
  const tierFilter = opts.tier ?? null;
  const kind: EvidenceKind = opts.kind ?? "all";
  const before = opts.before && Number.isFinite(opts.before) ? opts.before : null;

  const grouped = groupByPuTier(subs);
  const counts = { total: 0, video: 0, photo: 0, disputed: 0 };
  const candidates: { sub: StoredSubmission; c: Consensus }[] = [];
  let updatedAt = 0;

  for (const [, list] of grouped) {
    const c = computeConsensus(list);
    for (const sub of list) {
      if (sub.createdAt > updatedAt) updatedAt = sub.createdAt;
      if (tierFilter && sub.tier !== tierFilter) continue;
      if (stateFilter && sub.stateCode !== stateFilter) continue;
      if (!sub.hasVideo && !sub.hasPhoto) continue;
      counts.total += 1;
      if (sub.hasVideo) counts.video += 1;
      if (sub.hasPhoto) counts.photo += 1;
      if (c.status === "disputed") counts.disputed += 1;
      if (kind === "video" && !sub.hasVideo) continue;
      if (kind === "photo" && !sub.hasPhoto) continue;
      if (kind === "disputed" && c.status !== "disputed") continue;
      if (lgaFilter && !sub.lgaName.toLowerCase().includes(lgaFilter) && sub.lgaCode !== lgaFilter) continue;
      if (before !== null && sub.createdAt >= before) continue;
      candidates.push({ sub, c });
    }
  }

  candidates.sort((a, b) => b.sub.createdAt - a.sub.createdAt);
  const sliced = candidates.slice(0, limit);
  const hasMore = candidates.length > limit;

  const items: EvidenceFeedItem[] = sliced.map(({ sub, c }) => ({
    id: sub.id,
    puCode: sub.puId,
    puName: sub.puName,
    ward: sub.wardName,
    lga: sub.lgaName,
    lgaCode: sub.lgaCode,
    stateCode: sub.stateCode,
    stateName: sub.stateName,
    tier: sub.tier,
    race: sub.race,
    createdAt: sub.createdAt,
    citizenTag: sub.citizenTag,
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
    topVotes: Object.entries(sub.votes)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([party, votes]) => ({ party, votes })),
    totalValid: sub.valid,
  }));

  return {
    items,
    counts,
    hasMore,
    nextBefore: hasMore && items.length > 0 ? items[items.length - 1].createdAt : null,
    updatedAt,
  };
}

const W_PRIORITY: Record<WitnessStatus, number> = { disputed: 0, pending_verification: 1, unreported: 2, verified: 3 };
const toWitness = (c: ConsensusStatus): WitnessStatus => (c === "pending" ? "pending_verification" : c);

export function aggregateWitnessQueue(subs: StoredSubmission[], tier: TierId, stateCode?: string | null, limit = 40) {
  const grouped = groupByPuTier(subs);
  const items: WitnessItem[] = [];
  const counts = { disputed: 0, pending_verification: 0 };
  let updatedAt = 0;

  for (const [, list] of grouped) {
    const first = list[0];
    if (!first || first.tier !== tier) continue;
    if (stateCode && first.stateCode !== stateCode) continue;
    for (const s of list) if (s.createdAt > updatedAt) updatedAt = s.createdAt;
    const c = computeConsensus(list);
    if (c.status !== "disputed" && c.status !== "pending") continue;
    const status = toWitness(c.status);
    counts[status as "disputed" | "pending_verification"] += 1;
    items.push({
      code: first.puId,
      name: first.puName,
      stateCode: first.stateCode,
      stateName: first.stateName,
      lga: first.lgaName,
      ward: first.wardName,
      lat: null,
      lng: null,
      distanceM: null,
      status,
      reports: c.totalSubmissions,
      matchingEvidence: c.matchingEvidence,
    });
  }

  items.sort((a, b) => W_PRIORITY[a.status] - W_PRIORITY[b.status] || b.reports - a.reports);
  return { tier, state: stateCode ?? null, counts, total: items.length, results: items.slice(0, limit), updatedAt };
}

export interface ReviewDisputeItem {
  puCode: string;
  puName: string;
  stateCode: string;
  stateName: string;
  lga: string;
  ward: string;
  tier: TierId;
  status: ConsensusStatus;
  reason: string;
  totalSubmissions: number;
  matchingEvidence: number;
  leadingWeight: number;
  leadingVotes: Record<string, number> | null;
  rivals: { evidenceCount: number; weight: number; votes: Record<string, number> }[];
  latestAt: number;
  sampleThumb: string | null;
  ocrMismatchCount: number;
}

export interface ReviewOcrItem {
  id: string;
  puCode: string;
  puName: string;
  stateCode: string;
  stateName: string;
  lga: string;
  ward: string;
  tier: TierId;
  citizenTag: string;
  createdAt: number;
  confidence: number | null;
  mismatches: { party: string; submitted: number; ocr: number }[];
  photoThumb: string | null;
  photoUrl: string | null;
  consensusStatus: ConsensusStatus;
}

export function aggregateReviewData(subs: StoredSubmission[]) {
  const grouped = groupByPuTier(subs);
  const disputes: ReviewDisputeItem[] = [];
  const ocrFlags: ReviewOcrItem[] = [];
  let pendingCount = 0;
  let verifiedCount = 0;

  for (const [, list] of grouped) {
    const first = list[0];
    if (!first) continue;
    const c = computeConsensus(list);
    if (c.status === "pending") pendingCount += 1;
    if (c.status === "verified") verifiedCount += 1;

    const latestAt = Math.max(...list.map((s) => s.createdAt));
    const sampleThumb = list.find((s) => s.photoThumb)?.photoThumb ?? list.find((s) => s.videoThumb)?.videoThumb ?? null;
    const ocrMismatchCount = list.filter((s) => s.ocrMismatch).length;

    if (c.status === "disputed") {
      disputes.push({
        puCode: first.puId,
        puName: first.puName,
        stateCode: first.stateCode,
        stateName: first.stateName,
        lga: first.lgaName,
        ward: first.wardName,
        tier: first.tier,
        status: c.status,
        reason: c.reason,
        totalSubmissions: c.totalSubmissions,
        matchingEvidence: c.matchingEvidence,
        leadingWeight: c.leading?.weight ?? 0,
        leadingVotes: c.leading?.votes ?? null,
        rivals: c.rivals.map((r) => ({ evidenceCount: r.evidenceCount, weight: r.weight, votes: r.votes })),
        latestAt,
        sampleThumb,
        ocrMismatchCount,
      });
    }

    for (const s of list) {
      if (s.ocrMismatch && s.ocrMismatches && s.ocrMismatches.length > 0) {
        ocrFlags.push({
          id: s.id,
          puCode: s.puId,
          puName: s.puName,
          stateCode: s.stateCode,
          stateName: s.stateName,
          lga: s.lgaName,
          ward: s.wardName,
          tier: s.tier,
          citizenTag: s.citizenTag,
          createdAt: s.createdAt,
          confidence: s.ocrConfidence ?? null,
          mismatches: s.ocrMismatches,
          photoThumb: s.photoThumb ?? null,
          photoUrl: s.photoUrl ?? null,
          consensusStatus: c.status,
        });
      }
    }
  }

  disputes.sort((a, b) => b.latestAt - a.latestAt);
  ocrFlags.sort((a, b) => b.createdAt - a.createdAt);

  return { disputes, ocrFlags, pendingCount, verifiedCount, totalPUsReported: grouped.size };
}

export function buildClientPUDetail(subs: StoredSubmission[], puCode: string, tier: TierId) {
  const list = subs.filter((s) => s.puId === puCode && s.tier === tier);
  if (list.length === 0) return null;
  const first = list[0];
  const st = STATE_BY_CODE[first.stateCode];
  const c = computeConsensus(list);
  const leadSet = new Set(c.leading?.submissions.map((x) => x.id) ?? []);
  const ev = (c.leading?.submissions ?? []).filter((x) => isEvidenceBacked(x));

  return {
    pu: {
      code: first.puId,
      inecId: first.puId.replace(/\//g, ""),
      name: first.puName,
      lat: null,
      lng: null,
      stateCode: first.stateCode,
      stateName: first.stateName,
      zone: st?.zone ?? ("North Central" as const),
      lga: { code: first.lgaCode, name: first.lgaName },
      ward: { code: first.wardCode, name: first.wardName },
    },
    tier,
    race: first.race,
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
    evidence: [...list]
      .filter((x) => isEvidenceBacked(x))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12)
      .map((x) => ({
        id: x.id,
        hasVideo: x.hasVideo,
        hasPhoto: x.hasPhoto,
        videoSeconds: x.videoSeconds ?? null,
        gpsMatch: x.gpsMatch,
        weight: x.weight,
        photoThumb: x.photoThumb ?? null,
        videoThumb: x.videoThumb ?? null,
        telegramVerified: x.telegramVerified,
        createdAt: x.createdAt,
        matchesConsensus: leadSet.has(x.id),
        photoUrl: x.photoUrl ?? null,
        videoUrl: x.videoUrl ?? null,
        ocrMismatch: !!x.ocrMismatch,
      })),
    ocr: {
      autoRead: list.filter((x) => x.ocrTallies).length,
      mismatched: list.filter((x) => x.ocrMismatch).length,
      flags: list
        .filter((x) => x.ocrMismatch && x.ocrMismatches?.length)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5)
        .map((x) => ({ submissionId: x.id, createdAt: x.createdAt, confidence: x.ocrConfidence ?? null, items: x.ocrMismatches ?? [] })),
    },
    rules: RULES,
    partyColor: (id: string) => PARTY_BY_ID[id]?.color ?? "#64748b",
  };
}

export interface SurveySummary {
  responses: number;
  votedFor: Record<string, number>;
  experience: Record<string, number>;
  issues: Record<string, number>;
}

export function aggregateSurveys(
  surveys: StoredExitSurvey[],
  tier?: TierId | null,
  stateCode?: string | null,
): SurveySummary {
  const votedFor: Record<string, number> = {};
  const experience: Record<string, number> = {};
  const issues: Record<string, number> = {};
  let responses = 0;

  for (const s of surveys) {
    if (s.publicVisibility === false) continue;
    if (tier && s.tier !== tier) continue;
    if (stateCode && s.stateCode !== stateCode) continue;
    responses += 1;
    if (s.votedFor) votedFor[s.votedFor] = (votedFor[s.votedFor] ?? 0) + 1;
    if (s.experience) experience[s.experience] = (experience[s.experience] ?? 0) + 1;
    for (const iss of s.issues ?? []) {
      if (iss) issues[iss] = (issues[iss] ?? 0) + 1;
    }
  }

  return { responses, votedFor, experience, issues };
}

export interface PulseTimelineBucket {
  hour: number;
  label: string;
  smooth: number;
  alerts: number;
  incidents: number;
  total: number;
}

export function aggregatePulseTimeline(pulses: StoredPulse[], stateCode?: string | null): PulseTimelineBucket[] {
  const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  const map = new Map<number, PulseTimelineBucket>();
  for (const h of hours) {
    map.set(h, {
      hour: h,
      label: String(h).padStart(2, "0") + ":00",
      smooth: 0,
      alerts: 0,
      incidents: 0,
      total: 0,
    });
  }

  const fmtHour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    hour12: false,
  });

  for (const p of pulses) {
    if (stateCode && p.stateCode !== stateCode) continue;
    const rawH = Number(fmtHour.format(new Date(p.createdAt)));
    const bucketH = Math.max(8, Math.min(18, Number.isFinite(rawH) ? rawH : 12));
    const b = map.get(bucketH);
    if (!b) continue;
    b.total += 1;
    if (p.tag === "incident") b.incidents += 1;
    else if (PULSE_ALERT_TAGS.includes(p.tag)) b.alerts += 1;
    else b.smooth += 1;
  }

  return hours.map((h) => map.get(h)!);
}
