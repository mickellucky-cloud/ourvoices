// Evidence-Weighted Collective Consensus Engine (pure functions, storage-agnostic).
import type { TierId } from "./data";

export const WEIGHTS = { video: 45, photo: 40, gps: 15 } as const;

export const RULES = {
  /** Minimum weight for a submission to count as evidence-backed (photo or video). */
  evidenceMin: 40,
  /** Matching evidence-backed submissions required before a PU can be Citizen-Verified. */
  quorumCount: 3,
  /** Combined evidence weight required in the leading cluster. */
  quorumWeight: 200,
  /** A rival evidence-backed cluster with at least this many reports can trigger Disputed. */
  disputeMinCount: 2,
  /** ...if its weight is at least this share of the leading cluster's weight. */
  disputeRatio: 0.5,
  /** GPS proximity radius (km) to the INEC polling-unit coordinates. */
  gpsRadiusKm: 0.5,
} as const;

export type ConsensusStatus = "verified" | "pending" | "disputed" | "unreported";

export interface Submission {
  id: string;
  puId: string;
  tier: TierId;
  /** Race identifier, e.g. PRES-NG, GOV-LA, SEN-LA-LAGOS CENTRAL */
  race: string;
  userId: string;
  votes: Record<string, number>;
  accredited: number;
  valid: number;
  rejected: number;
  hasVideo: boolean;
  hasPhoto: boolean;
  videoSeconds?: number | null;
  gpsMatch: boolean;
  gpsDistanceKm?: number | null;
  weight: number;
  photoThumb?: string | null;
  videoThumb?: string | null;
  duplicateMedia?: boolean;
  telegramVerified: boolean;
  seeded: boolean;
  createdAt: number;
  /** Party counts auto-read from the Form EC8A photo (OCR), if the citizen used Auto-read. */
  ocrTallies?: Record<string, number> | null;
  ocrConfidence?: number | null;
  ocrMismatch?: boolean;
  ocrMismatches?: { party: string; submitted: number; ocr: number }[];
  /** Full-resolution media in Vercel Blob (when configured). */
  photoUrl?: string | null;
  videoUrl?: string | null;
}

export function evidenceWeight(e: { hasVideo: boolean; hasPhoto: boolean; gpsMatch: boolean }): number {
  return (e.hasVideo ? WEIGHTS.video : 0) + (e.hasPhoto ? WEIGHTS.photo : 0) + (e.gpsMatch ? WEIGHTS.gps : 0);
}

export function isEvidenceBacked(s: Pick<Submission, "weight" | "hasVideo" | "hasPhoto">): boolean {
  return (s.hasVideo || s.hasPhoto) && s.weight >= RULES.evidenceMin;
}

export function signature(race: string, votes: Record<string, number>): string {
  return race + "#" + Object.keys(votes).sort().map((p) => p + ":" + (votes[p] ?? 0)).join("|");
}

export interface Cluster {
  signature: string;
  votes: Record<string, number>;
  accredited: number;
  valid: number;
  rejected: number;
  submissions: Submission[];
  evidenceCount: number;
  textOnlyCount: number;
  weight: number;
}

export interface Consensus {
  status: ConsensusStatus;
  reason: string;
  leading: Cluster | null;
  rivals: Cluster[];
  matchingEvidence: number;
  overruledUnsupported: number;
  totalSubmissions: number;
  votes: Record<string, number> | null;
  winner: string | null;
}

function winnerOf(votes: Record<string, number>): string | null {
  let best: string | null = null;
  let bestV = -1;
  let tie = false;
  for (const [k, v] of Object.entries(votes)) {
    if (v > bestV) {
      best = k;
      bestV = v;
      tie = false;
    } else if (v === bestV) tie = true;
  }
  return tie || bestV <= 0 ? null : best;
}

export function computeConsensus(subs: Submission[]): Consensus {
  if (subs.length === 0) {
    return {
      status: "unreported",
      reason: "No citizen reports yet for this polling unit.",
      leading: null,
      rivals: [],
      matchingEvidence: 0,
      overruledUnsupported: 0,
      totalSubmissions: 0,
      votes: null,
      winner: null,
    };
  }

  const map = new Map<string, Cluster>();
  for (const s of subs) {
    const sig = signature(s.race, s.votes);
    let c = map.get(sig);
    if (!c) {
      c = {
        signature: sig,
        votes: { ...s.votes },
        accredited: s.accredited,
        valid: s.valid,
        rejected: s.rejected,
        submissions: [],
        evidenceCount: 0,
        textOnlyCount: 0,
        weight: 0,
      };
      map.set(sig, c);
    }
    c.submissions.push(s);
    if (isEvidenceBacked(s)) {
      c.evidenceCount += 1;
      c.weight += s.weight;
    } else {
      c.textOnlyCount += 1;
    }
  }

  const clusters = [...map.values()];
  const evidenceClusters = clusters
    .filter((c) => c.evidenceCount > 0)
    .sort((a, b) => b.evidenceCount - a.evidenceCount || b.weight - a.weight);

  if (evidenceClusters.length === 0) {
    return {
      status: "pending",
      reason: "Only unsupported text-only claims so far. Text claims can never lock a polling unit.",
      leading: null,
      rivals: [],
      matchingEvidence: 0,
      overruledUnsupported: 0,
      totalSubmissions: subs.length,
      votes: null,
      winner: null,
    };
  }

  const leading = evidenceClusters[0];
  const rivals = evidenceClusters.slice(1);
  const overruledUnsupported = clusters
    .filter((c) => c !== leading)
    .reduce((n, c) => n + c.textOnlyCount, 0);

  const strongRival = rivals.find(
    (r) => r.evidenceCount >= RULES.disputeMinCount && r.weight >= leading.weight * RULES.disputeRatio,
  );

  let status: ConsensusStatus;
  let reason: string;
  if (strongRival) {
    status = "disputed";
    reason =
      "Conflicting evidence-backed reports: " +
      leading.evidenceCount +
      " vs " +
      strongRival.evidenceCount +
      " citizens with photo/video proof disagree on the count.";
  } else if (leading.evidenceCount >= RULES.quorumCount && leading.weight >= RULES.quorumWeight) {
    status = "verified";
    reason =
      leading.evidenceCount +
      " independent citizens submitted matching counts with photo/video evidence (quorum reached).";
  } else {
    status = "pending";
    reason =
      "Waiting for quorum: " +
      leading.evidenceCount +
      "/" +
      RULES.quorumCount +
      " matching evidence-backed reports, weight " +
      leading.weight +
      "/" +
      RULES.quorumWeight +
      ".";
  }

  return {
    status,
    reason,
    leading,
    rivals,
    matchingEvidence: leading.evidenceCount,
    overruledUnsupported,
    totalSubmissions: subs.length,
    votes: leading.votes,
    winner: winnerOf(leading.votes),
  };
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
