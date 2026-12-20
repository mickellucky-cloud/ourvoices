// Client-side anti-fraud & integrity analyzer for citizen election reports.
// Detects duplicate media SHA-256 hashes, over-voting / abnormal turnout anomalies,
// rapid burst submissions, and cross-state suspicious reporter patterns.
import type { StoredSubmission } from "./aggregate";

export type FraudSeverity = "high" | "medium" | "low";

export interface DuplicateMediaFlag {
  hash: string;
  mediaKind: "photo" | "video";
  severity: FraudSeverity;
  puCodes: string[];
  submissionIds: string[];
  reporters: string[];
  summary: string;
}

export interface AnomalyFlag {
  submissionId: string;
  puCode: string;
  puName: string;
  stateName: string;
  citizenTag: string;
  kind: "over_voting" | "extreme_turnout" | "single_party_sweep" | "round_numbers";
  severity: FraudSeverity;
  detail: string;
}

export interface SuspiciousReporterFlag {
  reporterKey: string;
  citizenTag: string;
  submissionCount: number;
  states: string[];
  burstCount10m: number;
  severity: FraudSeverity;
  reason: string;
  submissionIds: string[];
}

export interface StateRateMetric {
  stateCode: string;
  stateName: string;
  total: number;
  lastHour: number;
  hidden: number;
  flagged: boolean;
}

export interface FraudReport {
  duplicates: DuplicateMediaFlag[];
  anomalies: AnomalyFlag[];
  suspiciousReporters: SuspiciousReporterFlag[];
  stateRates: StateRateMetric[];
  totalFlags: number;
  highCount: number;
}

export function analyzeFraud(subs: StoredSubmission[], nowMs?: number): FraudReport {
  const refNow = nowMs ?? (subs.length ? Math.max(...subs.map((s) => s.createdAt)) : 0);
  const duplicates: DuplicateMediaFlag[] = [];
  const anomalies: AnomalyFlag[] = [];
  const suspiciousReporters: SuspiciousReporterFlag[] = [];

  // 1. Duplicate media SHA-256 hashes across different PUs or reporters
  const hashMap = new Map<string, { kind: "photo" | "video"; items: StoredSubmission[] }>();
  for (const s of subs) {
    if (s.photoHash && s.photoHash.length >= 16) {
      const k = "photo:" + s.photoHash;
      const e = hashMap.get(k) ?? { kind: "photo" as const, items: [] };
      e.items.push(s);
      hashMap.set(k, e);
    }
    if (s.videoHash && s.videoHash.length >= 16) {
      const k = "video:" + s.videoHash;
      const e = hashMap.get(k) ?? { kind: "video" as const, items: [] };
      e.items.push(s);
      hashMap.set(k, e);
    }
  }

  for (const [k, { kind, items }] of hashMap) {
    if (items.length < 2) continue;
    const hash = k.split(":")[1];
    const puCodes = [...new Set(items.map((x) => x.puId))];
    const reporters = [...new Set(items.map((x) => x.citizenTag))];
    if (puCodes.length > 1 || reporters.length > 1) {
      duplicates.push({
        hash,
        mediaKind: kind,
        severity: puCodes.length > 1 ? "high" : "medium",
        puCodes,
        submissionIds: items.map((x) => x.id),
        reporters,
        summary:
          puCodes.length > 1
            ? `Identical ${kind} SHA-256 reused across ${puCodes.length} different polling units (${puCodes.join(", ")}).`
            : `Identical ${kind} SHA-256 submitted by ${reporters.length} distinct accounts at ${puCodes[0]}.`,
      });
    }
  }

  // 2. Over-voting & abnormal turnout / sweep / copy-paste round-number anomalies
  for (const s of subs) {
    const cast = s.valid + s.rejected;
    if (cast > s.accredited) {
      anomalies.push({
        submissionId: s.id,
        puCode: s.puId,
        puName: s.puName,
        stateName: s.stateName,
        citizenTag: s.citizenTag,
        kind: "over_voting",
        severity: "high",
        detail: `Valid (${s.valid}) + Rejected (${s.rejected}) = ${cast}, exceeding Accredited (${s.accredited}).`,
      });
    }

    if (s.accredited >= 500 && s.valid / s.accredited >= 0.98) {
      anomalies.push({
        submissionId: s.id,
        puCode: s.puId,
        puName: s.puName,
        stateName: s.stateName,
        citizenTag: s.citizenTag,
        kind: "extreme_turnout",
        severity: "medium",
        detail: `${Math.round((s.valid / s.accredited) * 100)}% valid-to-accredited ratio (${s.valid}/${s.accredited}) — verify physical EC8A sheet.`,
      });
    }

    const entries = Object.entries(s.votes).filter(([, v]) => v > 0);
    const maxVote = entries.reduce((m, [, v]) => Math.max(m, v), 0);
    if (s.valid >= 100 && maxVote / s.valid >= 0.92) {
      const winner = entries.sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Top party";
      anomalies.push({
        submissionId: s.id,
        puCode: s.puId,
        puName: s.puName,
        stateName: s.stateName,
        citizenTag: s.citizenTag,
        kind: "single_party_sweep",
        severity: "medium",
        detail: `${winner} accounts for ${Math.round((maxVote / s.valid) * 100)}% of ${s.valid} valid votes — confirm independent witnesses.`,
      });
    }

    if (entries.length >= 3 && entries.every(([, v]) => v >= 50 && v % 50 === 0)) {
      anomalies.push({
        submissionId: s.id,
        puCode: s.puId,
        puName: s.puName,
        stateName: s.stateName,
        citizenTag: s.citizenTag,
        kind: "round_numbers",
        severity: "low",
        detail: `All ${entries.length} reported party counts are exact multiples of 50 (${entries.map(([p, v]) => `${p}:${v}`).join(", ")}).`,
      });
    }
  }

  // 3. Suspicious reporter rate-limit & cross-state travel check
  const byReporter = new Map<string, StoredSubmission[]>();
  for (const s of subs) {
    const key = s.authorUid || s.userId || s.citizenTag;
    const arr = byReporter.get(key) ?? [];
    arr.push(s);
    byReporter.set(key, arr);
  }

  for (const [key, list] of byReporter) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt);
    const states = [...new Set(list.map((x) => x.stateCode))];

    let maxBurst10m = 1;
    for (let i = 0; i < sorted.length; i++) {
      let count = 1;
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].createdAt - sorted[i].createdAt <= 10 * 60_000) count += 1;
        else break;
      }
      if (count > maxBurst10m) maxBurst10m = count;
    }

    let crossStateQuick = false;
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].createdAt - sorted[i].createdAt <= 30 * 60_000 && sorted[j].stateCode !== sorted[i].stateCode) {
          crossStateQuick = true;
          break;
        }
      }
      if (crossStateQuick) break;
    }

    if (crossStateQuick || maxBurst10m >= 4) {
      const reasons: string[] = [];
      if (crossStateQuick) reasons.push(`Submitted across ${states.join(", ")} within 30 minutes`);
      if (maxBurst10m >= 4) reasons.push(`${maxBurst10m} reports within a 10-minute burst`);
      suspiciousReporters.push({
        reporterKey: key,
        citizenTag: list[0].citizenTag,
        submissionCount: list.length,
        states,
        burstCount10m: maxBurst10m,
        severity: crossStateQuick ? "high" : "medium",
        reason: reasons.join(" · "),
        submissionIds: list.map((x) => x.id),
      });
    }
  }

  // 4. Per-state hourly submission velocity
  const stateMap = new Map<string, StateRateMetric>();
  for (const s of subs) {
    const e = stateMap.get(s.stateCode) ?? {
      stateCode: s.stateCode,
      stateName: s.stateName,
      total: 0,
      lastHour: 0,
      hidden: 0,
      flagged: false,
    };
    e.total += 1;
    if (s.publicVisibility === false) e.hidden += 1;
    if (refNow - s.createdAt <= 60 * 60_000) e.lastHour += 1;
    stateMap.set(s.stateCode, e);
  }
  const stateRates = [...stateMap.values()]
    .map((r) => ({ ...r, flagged: r.lastHour >= 20 || r.hidden >= 2 }))
    .sort((a, b) => b.lastHour - a.lastHour || b.total - a.total);

  const sevOrder: Record<FraudSeverity, number> = { high: 0, medium: 1, low: 2 };
  duplicates.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  anomalies.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  suspiciousReporters.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

  const totalFlags = duplicates.length + anomalies.length + suspiciousReporters.length;
  const highCount =
    duplicates.filter((x) => x.severity === "high").length +
    anomalies.filter((x) => x.severity === "high").length +
    suspiciousReporters.filter((x) => x.severity === "high").length;

  return { duplicates, anomalies, suspiciousReporters, stateRates, totalFlags, highCount };
}
