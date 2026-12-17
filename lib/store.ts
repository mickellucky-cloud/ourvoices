// In-memory store with seeded ILLUSTRATIVE DEMO DATA + live runtime submissions.
// Storage is isolated behind this module so Postgres (submissions) and Vercel Blob
// (photo/video evidence) can replace it later without touching API routes or UI.
import {
  PARTIES,
  PARTY_IDS,
  PARTY_BY_ID,
  STATES,
  STATE_BY_CODE,
  TIERS,
  type TierId,
  type Zone,
} from "./data";
import {
  RULES,
  computeConsensus,
  evidenceWeight,
  haversineKm,
  isEvidenceBacked,
  type Consensus,
  type ConsensusStatus,
  type Submission,
} from "./consensus";

export interface PollingUnit {
  id: string;
  code: string;
  name: string;
  stateCode: string;
  lgaId: string;
  lga: string;
  wardId: string;
  ward: string;
  lat: number;
  lng: number;
  registered: number;
}

export interface SurveyResponse {
  id: string;
  puId: string;
  tier: TierId;
  votedFor: string | null;
  experience: string | null;
  issues: string[];
  seeded: boolean;
  createdAt: number;
}

interface Store {
  pus: PollingUnit[];
  puById: Map<string, PollingUnit>;
  subs: Map<string, Submission[]>;
  userKeys: Set<string>;
  mediaHashes: Map<string, string>;
  surveys: SurveyResponse[];
  cache: Map<string, Consensus>;
  liveSubmissions: number;
  updatedAt: number;
  bootedAt: number;
}

// ---------- deterministic RNG for reproducible demo seed ----------
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PU_PLACES = [
  "Primary School",
  "Town Hall",
  "Market Square",
  "Health Centre",
  "Community Hall",
  "Junior Secondary School",
  "Civic Centre",
  "Village Square",
];

const LGAS_PER_STATE = 2;
const WARDS_PER_LGA = 2;
const PUS_PER_WARD = 2;

function pad(n: number, w: number) {
  return String(n).padStart(w, "0");
}

function key(puId: string, tier: TierId) {
  return puId + "::" + tier;
}

let idCounter = 0;
function newId(prefix: string) {
  idCounter += 1;
  return prefix + "_" + Date.now().toString(36) + "_" + idCounter.toString(36);
}

function distribute(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sum) * total);
  const out = raw.map((r) => Math.floor(r));
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0; rem > 0; i = (i + 1) % order.length, rem--) out[order[i][1]] += 1;
  return out;
}

function seed(): Store {
  const rng = mulberry32(2027);
  const pus: PollingUnit[] = [];
  for (const st of STATES) {
    for (let l = 1; l <= LGAS_PER_STATE; l++) {
      for (let w = 1; w <= WARDS_PER_LGA; w++) {
        for (let p = 1; p <= PUS_PER_WARD; p++) {
          const code = st.code + "/" + pad(l, 2) + "/" + pad(w, 2) + "/" + pad(p, 3);
          pus.push({
            id: st.code + "-" + l + "-" + w + "-" + p,
            code,
            name: "PU " + pad((l - 1) * 4 + (w - 1) * 2 + p, 3) + " - " + PU_PLACES[Math.floor(rng() * PU_PLACES.length)],
            stateCode: st.code,
            lgaId: st.code + "-" + l,
            lga: "Demo LGA " + pad(l, 2),
            wardId: st.code + "-" + l + "-" + w,
            ward: "Ward " + pad(w, 2),
            lat: +(st.lat + (rng() - 0.5) * 0.25).toFixed(5),
            lng: +(st.lng + (rng() - 0.5) * 0.25).toFixed(5),
            registered: 450 + Math.floor(rng() * 1100),
          });
        }
      }
    }
  }

  const subs = new Map<string, Submission[]>();
  const t0 = Date.now() - 1000 * 60 * 90;

  for (const tier of TIERS) {
    // state-level "lean" so the demo map shows variety (random, not based on any real party)
    const lean: Record<string, number[]> = {};
    for (const st of STATES) lean[st.code] = PARTIES.map(() => 0.3 + Math.pow(rng(), 2) * 2.2);

    for (const pu of pus) {
      const r = rng();
      if (r < 0.07) continue; // unreported
      const accredited = Math.floor(pu.registered * (0.32 + rng() * 0.3));
      const rejected = Math.floor(accredited * (0.005 + rng() * 0.03));
      const valid = accredited - rejected - Math.floor(rng() * 3);
      const weights = lean[pu.stateCode].map((w) => w * (0.7 + rng() * 0.6));
      const counts = distribute(valid, weights);
      const votes: Record<string, number> = {};
      PARTY_IDS.forEach((p, i) => (votes[p] = counts[i]));

      const list: Submission[] = [];
      const mk = (v: Record<string, number>, evidence: boolean): Submission => {
        let hasVideo = false;
        let hasPhoto = false;
        if (evidence) {
          const e = rng();
          hasVideo = e < 0.75;
          hasPhoto = e > 0.35 || !hasVideo;
        }
        const gpsMatch = rng() < 0.7;
        const vsum = Object.values(v).reduce((a, b) => a + b, 0);
        return {
          id: newId("seed"),
          puId: pu.id,
          tier: tier.id,
          userId: "seed-" + Math.floor(rng() * 1e9).toString(36),
          votes: v,
          accredited,
          valid: vsum,
          rejected,
          hasVideo,
          hasPhoto,
          videoSeconds: hasVideo ? 9 + Math.floor(rng() * 3) : null,
          gpsMatch,
          gpsDistanceKm: gpsMatch ? +(rng() * 0.4).toFixed(2) : null,
          weight: evidenceWeight({ hasVideo, hasPhoto, gpsMatch }),
          telegramVerified: true,
          seeded: true,
          createdAt: t0 + Math.floor(rng() * 1000 * 60 * 85),
        };
      };
      const alt = (): Record<string, number> => {
        const a = { ...votes };
        const sorted = [...PARTY_IDS].sort((x, y) => votes[y] - votes[x]);
        const [x, y] = sorted;
        a[x] = votes[y];
        a[y] = votes[x] + Math.floor(rng() * 40);
        return a;
      };

      if (r < 0.62) {
        const n = 3 + Math.floor(rng() * 6);
        for (let i = 0; i < n; i++) list.push(mk(votes, true));
        const t = Math.floor(rng() * 3);
        for (let i = 0; i < t; i++) list.push(mk(alt(), false));
      } else if (r < 0.88) {
        const n = 1 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) list.push(mk(votes, true));
        if (rng() < 0.4) list.push(mk(alt(), false));
      } else {
        for (let i = 0; i < 3; i++) list.push(mk(votes, true));
        const a = alt();
        const m = 2 + Math.floor(rng() * 2);
        for (let i = 0; i < m; i++) list.push(mk(a, true));
      }
      subs.set(key(pu.id, tier.id), list);
    }
  }

  // Seeded anonymous exit-survey pulse (fictional, kept separate from tallies)
  const surveys: SurveyResponse[] = [];
  const EXP = ["Smooth", "Long delays", "BVAS issues", "Irregularities seen"];
  const ISS = ["Vote buying", "Late materials", "Intimidation", "Result sheet not posted", "Over-voting"];
  for (const tier of TIERS) {
    const pw = PARTIES.map(() => 0.4 + rng() * 1.6);
    const pwSum = pw.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 480; i++) {
      let votedFor: string | null = "prefer-not";
      if (rng() > 0.14) {
        let x = rng() * pwSum;
        for (let j = 0; j < PARTIES.length; j++) {
          x -= pw[j];
          if (x <= 0) { votedFor = PARTIES[j].id; break; }
        }
      }
      const e = rng();
      const experience = e < 0.52 ? EXP[0] : e < 0.78 ? EXP[1] : e < 0.9 ? EXP[2] : EXP[3];
      const issues = ISS.filter(() => rng() < 0.09);
      const pu = pus[Math.floor(rng() * pus.length)];
      surveys.push({ id: newId("svy"), puId: pu.id, tier: tier.id, votedFor, experience, issues, seeded: true, createdAt: t0 + Math.floor(rng() * 1000 * 60 * 85) });
    }
  }

  return {
    pus,
    puById: new Map(pus.map((p) => [p.id, p])),
    subs,
    userKeys: new Set(),
    mediaHashes: new Map(),
    surveys,
    cache: new Map(),
    liveSubmissions: 0,
    updatedAt: Date.now(),
    bootedAt: Date.now(),
  };
}

const g = globalThis as unknown as { __ourvoiceStore?: Store };
export function getStore(): Store {
  if (!g.__ourvoiceStore) g.__ourvoiceStore = seed();
  return g.__ourvoiceStore;
}

export function consensusFor(puId: string, tier: TierId): Consensus {
  const s = getStore();
  const k = key(puId, tier);
  const hit = s.cache.get(k);
  if (hit) return hit;
  const c = computeConsensus(s.subs.get(k) ?? [], PARTY_IDS);
  s.cache.set(k, c);
  return c;
}

// ---------- candidates (placeholder profiles) ----------
export interface Candidate {
  id: string;
  partyId: string;
  name: string;
  office: string;
  constituency: string;
  bio: string;
}

export function candidatesFor(tier: TierId, stateCode?: string | null): Candidate[] {
  const t = TIERS.find((x) => x.id === tier)!;
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  const constituency =
    tier === "presidential"
      ? "Federal Republic of Nigeria"
      : st
        ? tier === "governorship"
          ? st.name + " State"
          : tier === "senate"
            ? st.name + " Senatorial District (demo)"
            : tier === "reps"
              ? st.name + " Federal Constituency (demo)"
              : st.name + " Ward (demo)"
        : "All constituencies (party aggregate)";
  return PARTIES.map((p) => ({
    id: tier + "-" + (st?.code ?? "NG") + "-" + p.id,
    partyId: p.id,
    name: p.short + " " + t.short + " Candidate",
    office: t.label,
    constituency,
    bio:
      "Placeholder profile for illustration. Replace with the INEC-published candidate name, photo and biography for " +
      constituency +
      ".",
  }));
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
  /** Consensus confidence 0-100 across reported PUs (evidence strength, penalised for disputes). */
  confidence: number;
  confSum: number;
}

function emptyTally(): Tally {
  const votes: Record<string, number> = {};
  PARTY_IDS.forEach((p) => (votes[p] = 0));
  return { votes, totalValid: 0, puTotal: 0, reported: 0, verified: 0, pending: 0, disputed: 0, leader: null, leaderShare: 0, coverage: 0, confidence: 0, confSum: 0 };
}

function addPU(t: Tally, c: Consensus) {
  t.puTotal += 1;
  if (c.status !== "unreported") t.reported += 1;
  const lw = c.leading?.weight ?? 0;
  t.confSum +=
    c.status === "verified" ? Math.min(1, 0.6 + lw / 750) : c.status === "pending" ? Math.min(0.5, lw / 400) : c.status === "disputed" ? 0.15 : 0;
  if (c.status === "pending") t.pending += 1;
  if (c.status === "disputed") t.disputed += 1;
  if (c.status === "verified" && c.votes) {
    t.verified += 1;
    for (const p of PARTY_IDS) {
      t.votes[p] += c.votes[p] ?? 0;
      t.totalValid += c.votes[p] ?? 0;
    }
  }
}

function finish(t: Tally): Tally {
  let leader: string | null = null;
  let best = 0;
  for (const p of PARTY_IDS) if (t.votes[p] > best) { best = t.votes[p]; leader = p; }
  t.leader = leader;
  t.leaderShare = t.totalValid ? best / t.totalValid : 0;
  t.coverage = t.puTotal ? t.reported / t.puTotal : 0;
  t.confidence = t.reported ? Math.round((t.confSum / t.reported) * 100) : 0;
  return t;
}

export interface PUSummary {
  id: string;
  code: string;
  name: string;
  status: ConsensusStatus;
  winner: string | null;
  submissions: number;
}

export interface StateResult extends Tally {
  code: string;
  name: string;
  zone: Zone;
}

export interface ResultsPayload {
  tier: TierId;
  disclaimer: string;
  demoNotice: string;
  national: Tally;
  states: StateResult[];
  candidates: Candidate[];
  selectedState: null | {
    code: string;
    name: string;
    zone: Zone;
    tally: Tally;
    lgas: { id: string; name: string; tally: Tally; wards: { id: string; name: string; pus: PUSummary[] }[] }[];
  };
  liveSubmissions: number;
  updatedAt: number;
  rules: typeof RULES;
}

export const DISCLAIMER =
  "Unofficial citizen-monitored results. These figures are crowd-sourced reports with photo/video evidence and are NOT official INEC results.";
export const DEMO_NOTICE =
  "Illustrative demo data: parties, candidates and seeded figures are fictional placeholders. Live citizen submissions update polling-unit and state tallies in real time.";

export function getResults(tier: TierId, stateCode?: string | null): ResultsPayload {
  const s = getStore();
  const national = emptyTally();
  const byState = new Map<string, Tally>();
  for (const st of STATES) byState.set(st.code, emptyTally());
  for (const pu of s.pus) {
    const c = consensusFor(pu.id, tier);
    addPU(national, c);
    addPU(byState.get(pu.stateCode)!, c);
  }
  const states: StateResult[] = STATES.map((st) => ({
    code: st.code,
    name: st.name,
    zone: st.zone,
    ...finish(byState.get(st.code)!),
  }));

  let selectedState: ResultsPayload["selectedState"] = null;
  const st = stateCode ? STATE_BY_CODE[stateCode] : undefined;
  if (st) {
    const lgaMap = new Map<string, { id: string; name: string; tally: Tally; wards: Map<string, { id: string; name: string; pus: PUSummary[] }> }>();
    for (const pu of s.pus.filter((p) => p.stateCode === st.code)) {
      const c = consensusFor(pu.id, tier);
      let lga = lgaMap.get(pu.lgaId);
      if (!lga) {
        lga = { id: pu.lgaId, name: pu.lga, tally: emptyTally(), wards: new Map() };
        lgaMap.set(pu.lgaId, lga);
      }
      addPU(lga.tally, c);
      let ward = lga.wards.get(pu.wardId);
      if (!ward) {
        ward = { id: pu.wardId, name: pu.ward, pus: [] };
        lga.wards.set(pu.wardId, ward);
      }
      ward.pus.push({ id: pu.id, code: pu.code, name: pu.name, status: c.status, winner: c.winner, submissions: c.totalSubmissions });
    }
    selectedState = {
      code: st.code,
      name: st.name,
      zone: st.zone,
      tally: finish(byState.get(st.code)!),
      lgas: [...lgaMap.values()].map((l) => ({ id: l.id, name: l.name, tally: finish(l.tally), wards: [...l.wards.values()] })),
    };
  }

  return {
    tier,
    disclaimer: DISCLAIMER,
    demoNotice: DEMO_NOTICE,
    national: finish(national),
    states,
    candidates: candidatesFor(tier, st?.code ?? null),
    selectedState,
    liveSubmissions: s.liveSubmissions,
    updatedAt: s.updatedAt,
    rules: RULES,
  };
}

// ---------- polling unit tree + evidence drawer ----------
export interface PUTree {
  states: {
    code: string;
    name: string;
    zone: Zone;
    lgas: { id: string; name: string; wards: { id: string; name: string; pus: { id: string; code: string; name: string; lat: number; lng: number }[] }[] }[];
  }[];
}

export function getTree(): PUTree {
  const s = getStore();
  return {
    states: STATES.map((st) => {
      const lgas: PUTree["states"][number]["lgas"] = [];
      for (const pu of s.pus.filter((p) => p.stateCode === st.code)) {
        let l = lgas.find((x) => x.id === pu.lgaId);
        if (!l) { l = { id: pu.lgaId, name: pu.lga, wards: [] }; lgas.push(l); }
        let w = l.wards.find((x) => x.id === pu.wardId);
        if (!w) { w = { id: pu.wardId, name: pu.ward, pus: [] }; l.wards.push(w); }
        w.pus.push({ id: pu.id, code: pu.code, name: pu.name, lat: pu.lat, lng: pu.lng });
      }
      return { code: st.code, name: st.name, zone: st.zone, lgas };
    }),
  };
}

export interface EvidenceItem {
  id: string;
  hasVideo: boolean;
  hasPhoto: boolean;
  videoSeconds: number | null;
  gpsMatch: boolean;
  weight: number;
  photoThumb: string | null;
  videoThumb: string | null;
  seeded: boolean;
  telegramVerified: boolean;
  createdAt: number;
  matchesConsensus: boolean;
}

export interface PUDetail {
  pu: PollingUnit & { stateName: string; zone: Zone };
  tier: TierId;
  status: ConsensusStatus;
  reason: string;
  votes: Record<string, number> | null;
  accredited: number | null;
  valid: number | null;
  rejected: number | null;
  winner: string | null;
  matchingEvidence: number;
  overruledUnsupported: number;
  totalSubmissions: number;
  rivals: { votes: Record<string, number>; evidenceCount: number; textOnlyCount: number; weight: number }[];
  evidence: EvidenceItem[];
  leadingWeight: number;
  breakdown: { video: { count: number; weight: number }; photo: { count: number; weight: number }; gps: { count: number; weight: number } };
  rules: typeof RULES;
}

export function getPUDetail(puId: string, tier: TierId): PUDetail | null {
  const s = getStore();
  const pu = s.puById.get(puId);
  if (!pu) return null;
  const c = consensusFor(puId, tier);
  const all = s.subs.get(key(puId, tier)) ?? [];
  const leadSet = new Set(c.leading?.submissions.map((x) => x.id) ?? []);
  const evidence: EvidenceItem[] = all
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
      seeded: x.seeded,
      telegramVerified: x.telegramVerified,
      createdAt: x.createdAt,
      matchesConsensus: leadSet.has(x.id),
    }));
  const st = STATE_BY_CODE[pu.stateCode];
  return {
    pu: { ...pu, stateName: st.name, zone: st.zone },
    tier,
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
    evidence,
    leadingWeight: c.leading?.weight ?? 0,
    breakdown: (() => {
      const ev = (c.leading?.submissions ?? []).filter((x) => isEvidenceBacked(x));
      const v = ev.filter((x) => x.hasVideo).length;
      const p = ev.filter((x) => x.hasPhoto).length;
      const gp = ev.filter((x) => x.gpsMatch).length;
      return { video: { count: v, weight: v * 45 }, photo: { count: p, weight: p * 40 }, gps: { count: gp, weight: gp * 15 } };
    })(),
    rules: RULES,
  };
}

// ---------- submissions ----------
export interface SubmissionInput {
  puId: string;
  tier: TierId;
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

export type SubmitResult =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      submissionId: string;
      weight: number;
      breakdown: { video: number; photo: number; gps: number };
      evidenceBacked: boolean;
      gpsDistanceKm: number | null;
      duplicateMedia: boolean;
      matchingCitizens: number;
      consensus: { status: ConsensusStatus; reason: string; matchingEvidence: number; overruledUnsupported: number; totalSubmissions: number; winner: string | null; youMatchConsensus: boolean };
    };

export function addSubmission(input: SubmissionInput): SubmitResult {
  const s = getStore();
  const pu = s.puById.get(input.puId);
  if (!pu) return { ok: false, status: 404, error: "Unknown polling unit." };

  const ukey = input.userId + "|" + input.puId + "|" + input.tier;
  if (s.userKeys.has(ukey)) {
    return { ok: false, status: 409, error: "You have already submitted a result for this polling unit and election tier." };
  }

  const votes: Record<string, number> = {};
  for (const p of PARTY_IDS) {
    const v = Math.floor(Number(input.votes[p] ?? 0));
    if (!Number.isFinite(v) || v < 0 || v > 100000) return { ok: false, status: 400, error: "Invalid vote count for " + PARTY_BY_ID[p].short + "." };
    votes[p] = v;
  }
  const sum = PARTY_IDS.reduce((a, p) => a + votes[p], 0);
  if (sum !== input.valid) return { ok: false, status: 400, error: "Party votes (" + sum + ") must add up to total valid votes (" + input.valid + ")." };
  if (input.valid + input.rejected > input.accredited) return { ok: false, status: 400, error: "Valid + rejected votes cannot exceed accredited voters." };
  if (input.accredited > pu.registered * 2) return { ok: false, status: 400, error: "Accredited voters look implausibly high for this polling unit." };

  // duplicate media check: the same file submitted by a different citizen earns no weight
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
  if (hasVideo && input.videoSeconds != null && input.videoSeconds > 20) hasVideo = false; // must be a short announcement clip

  let gpsDistanceKm: number | null = null;
  let gpsMatch = false;
  if (input.gps && Number.isFinite(input.gps.lat) && Number.isFinite(input.gps.lng)) {
    gpsDistanceKm = +haversineKm(input.gps, pu).toFixed(2);
    gpsMatch = gpsDistanceKm <= RULES.gpsRadiusKm;
  }

  const weight = evidenceWeight({ hasVideo, hasPhoto, gpsMatch });
  const sub: Submission = {
    id: newId("sub"),
    puId: pu.id,
    tier: input.tier,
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

  const k = key(pu.id, input.tier);
  const list = s.subs.get(k) ?? [];
  list.push(sub);
  s.subs.set(k, list);
  s.cache.delete(k);
  s.userKeys.add(ukey);
  if (input.videoHash && hasVideo) s.mediaHashes.set(input.videoHash, input.userId);
  if (input.photoHash && hasPhoto) s.mediaHashes.set(input.photoHash, input.userId);
  if (input.survey) {
    // Exit survey is stored separately and NEVER touches the tally.
    s.surveys.push({ id: newId("svy"), puId: pu.id, tier: input.tier, votedFor: input.survey.votedFor, experience: input.survey.experience, issues: input.survey.issues.slice(0, 8), seeded: false, createdAt: Date.now() });
  }
  s.liveSubmissions += 1;
  s.updatedAt = Date.now();

  const c = consensusFor(pu.id, input.tier);
  const myCluster = [c.leading, ...c.rivals].find((cl) => cl?.submissions.some((x) => x.id === sub.id)) ?? null;
  const matchingCitizens = myCluster ? myCluster.submissions.filter((x) => x.id !== sub.id).length : list.filter((x) => x.id !== sub.id && x.votes && PARTY_IDS.every((p) => x.votes[p] === votes[p])).length;

  return {
    ok: true,
    submissionId: sub.id,
    weight,
    breakdown: { video: hasVideo ? 45 : 0, photo: hasPhoto ? 40 : 0, gps: gpsMatch ? 15 : 0 },
    evidenceBacked: isEvidenceBacked(sub),
    gpsDistanceKm,
    duplicateMedia,
    matchingCitizens,
    consensus: {
      status: c.status,
      reason: c.reason,
      matchingEvidence: c.matchingEvidence,
      overruledUnsupported: c.overruledUnsupported,
      totalSubmissions: c.totalSubmissions,
      winner: c.winner,
      youMatchConsensus: !!c.leading?.submissions.some((x) => x.id === sub.id),
    },
  };
}

export interface SurveySummary {
  responses: number;
  live: number;
  votedFor: Record<string, number>;
  experience: Record<string, number>;
  issues: Record<string, number>;
}

export function getSurveySummary(tier: TierId): SurveySummary {
  const s = getStore();
  const rows = s.surveys.filter((x) => x.tier === tier);
  const out: SurveySummary = { responses: rows.length, live: rows.filter((r) => !r.seeded).length, votedFor: {}, experience: {}, issues: {} };
  for (const r of rows) {
    if (r.votedFor) out.votedFor[r.votedFor] = (out.votedFor[r.votedFor] ?? 0) + 1;
    if (r.experience) out.experience[r.experience] = (out.experience[r.experience] ?? 0) + 1;
    for (const x of r.issues) out.issues[x] = (out.issues[x] ?? 0) + 1;
  }
  return out;
}
