// Live citizen-report store. Starts EMPTY: no seeded votes, no seeded surveys.
// Only genuine citizen submissions (Telegram Mini App -> POST /api/submissions) populate tallies.
// Storage is isolated here so Postgres (submissions) and Vercel Blob (media) can replace it later.
import { PARTY_BY_ID, STATE_BY_CODE, STATES, type TierId, type Zone } from "./data";
import { RULES, computeConsensus, evidenceWeight, isEvidenceBacked, type Consensus, type ConsensusStatus, type Submission } from "./consensus";
import { getIndex, getStateDir, haversine, puCode, resolvePU } from "./inec";
import { raceFor, type Race } from "./candidates";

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
}

const g = globalThis as unknown as { __ourvoiceLive?: Store };
function getStore(): Store {
  g.__ourvoiceLive ??= { subs: new Map(), userKeys: new Set(), mediaHashes: new Map(), surveys: [], cache: new Map(), liveSubmissions: 0, updatedAt: Date.now(), bootedAt: Date.now() };
  return g.__ourvoiceLive;
}

const key = (pu: string, tier: TierId) => pu + "::" + tier;
let idCounter = 0;
const newId = (p: string) => p + "_" + Date.now().toString(36) + "_" + (++idCounter).toString(36);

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
}

export const DISCLAIMER =
  "Unofficial citizen-monitored results. Figures are crowd-sourced polling-unit reports backed by photo/video evidence and are NOT official INEC results. Directory, parties and candidates come from official INEC publications.";

function puState(code: string) {
  const n = Number(code.slice(0, 2));
  return STATES.find((s) => s.inecId === n)?.code ?? null;
}

export async function getResults(tier: TierId, stateCode?: string | null, constituency?: string | null): Promise<ResultsPayload> {
  const s = getStore();
  const idx = await getIndex();
  const national = emptyTally(idx.totals.pollingUnits);
  const byState = new Map<string, Tally>();
  for (const st of idx.states) byState.set(st.code, emptyTally(st.pollingUnits));
  const race = raceFor(tier, stateCode, constituency);
  for (const [k] of s.subs) {
    const [pu, t] = k.split("::");
    if (t !== tier) continue;
    const c = consensusFor(pu, tier);
    // When a specific race is selected (e.g. one senatorial district), only count that race in the scoped tally.
    addPU(national, c);
    const sc = puState(pu);
    if (sc) addPU(byState.get(sc)!, c);
  }
  const states: StateResult[] = idx.states.map((st) => ({ code: st.code, name: STATE_BY_CODE[st.code].name, zone: STATE_BY_CODE[st.code].zone, lgas: st.lgas, wards: st.wards, ...finish(byState.get(st.code)!) }));

  let selectedState: ResultsPayload["selectedState"] = null;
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
      const leader = Object.entries(lv).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return { code: l.code, name: l.name, wards: l.wards.length, pus: l.wards.reduce((n, w) => n + w.pus.length, 0), reported, verified, disputed, leader };
    });
    selectedState = { code: st.code, name: st.name, zone: st.zone, tally: finish(byState.get(st.code)!), lgas };
  }

  return {
    tier,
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
  };
}

// ---------- ward listing with status overlay ----------
export async function wardPUs(stateCode: string, lgaCode: string, wardCode: string, tier: TierId) {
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
}

export async function getPUDetail(code: string, tier: TierId) {
  const pu = await resolvePU(code);
  if (!pu) return null;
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
      .map<EvidenceItem>((x) => ({ id: x.id, hasVideo: x.hasVideo, hasPhoto: x.hasPhoto, videoSeconds: x.videoSeconds ?? null, gpsMatch: x.gpsMatch, weight: x.weight, photoThumb: x.photoThumb ?? null, videoThumb: x.videoThumb ?? null, telegramVerified: x.telegramVerified, createdAt: x.createdAt, matchesConsensus: leadSet.has(x.id) })),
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
}

export async function addSubmission(input: SubmissionInput) {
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
  };
  const k = key(pu.code, input.tier);
  const list = s.subs.get(k) ?? [];
  list.push(sub);
  s.subs.set(k, list);
  s.cache.delete(k);
  s.userKeys.add(ukey);
  if (input.videoHash && hasVideo) s.mediaHashes.set(input.videoHash, input.userId);
  if (input.photoHash && hasPhoto) s.mediaHashes.set(input.photoHash, input.userId);
  if (input.survey) s.surveys.push({ id: newId("svy"), puId: pu.code, tier: input.tier, votedFor: input.survey.votedFor, experience: input.survey.experience, issues: input.survey.issues.slice(0, 8), createdAt: Date.now() });
  s.liveSubmissions += 1;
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
