// Pure normalization, validation, and tampering/arithmetic checks for Gemini AI Form EC8A scans.

export interface AiEc8aResult {
  engine: "gemini" | "tesseract";
  tallies: Record<string, number>;
  found: number;
  expected: number;
  accredited: number | null;
  valid: number | null;
  rejected: number | null;
  partySum: number;
  sumMatchesValid: boolean | null;
  overvoting: boolean;
  confidence: number;
  level: "high" | "medium" | "low";
  sheetCode: string | null;
  tamperingSignals: string[];
  notes: string;
}

function cleanInt(v: unknown): number | null {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0 || v > 100_000) return null;
    return Math.round(v);
  }
  if (typeof v === "string") {
    const trimmed = v.replace(/[,\s]/g, "");
    if (!/^\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 && n <= 100_000 ? n : null;
  }
  return null;
}

export function normalizeAiEc8aResult(raw: unknown, ballotParties: string[]): AiEc8aResult {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const allowed = new Map<string, string>();
  for (const p of ballotParties) {
    allowed.set(p.trim().toUpperCase(), p.trim().toUpperCase());
  }

  const tallies: Record<string, number> = {};
  if (Array.isArray(data.tallies)) {
    for (const item of data.tallies) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const acr = typeof row.party === "string" ? row.party.trim().toUpperCase() : "";
      const canonical = allowed.get(acr);
      const votes = cleanInt(row.votes);
      if (canonical && votes !== null && !(canonical in tallies)) {
        tallies[canonical] = votes;
      }
    }
  } else if (data.tallies && typeof data.tallies === "object") {
    for (const [k, v] of Object.entries(data.tallies as Record<string, unknown>)) {
      const canonical = allowed.get(k.trim().toUpperCase());
      const votes = cleanInt(v);
      if (canonical && votes !== null && !(canonical in tallies)) {
        tallies[canonical] = votes;
      }
    }
  }

  const accredited = cleanInt(data.accredited);
  const valid = cleanInt(data.valid);
  const rejected = cleanInt(data.rejected);

  const found = Object.keys(tallies).length;
  const expected = Math.max(1, ballotParties.length);
  const partySum = Object.values(tallies).reduce((sum, n) => sum + n, 0);
  const sumMatchesValid = valid !== null ? partySum === valid : null;
  const overvoting = accredited !== null && valid !== null && valid + (rejected ?? 0) > accredited;

  const rawSignals = Array.isArray(data.tamperingSignals)
    ? data.tamperingSignals
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 5)
    : [];

  if (sumMatchesValid === false) {
    const msg = `Party votes (${partySum}) do not equal stated valid votes (${valid}).`;
    if (!rawSignals.some((s) => s.toLowerCase().includes("valid"))) {
      rawSignals.unshift(msg);
    }
  }
  if (overvoting) {
    const msg = `Valid + rejected (${(valid ?? 0) + (rejected ?? 0)}) exceeds accredited voters (${accredited}).`;
    if (!rawSignals.some((s) => s.toLowerCase().includes("accredit"))) {
      rawSignals.unshift(msg);
    }
  }

  const rawConf = typeof data.confidence === "number" && Number.isFinite(data.confidence)
    ? Math.max(0, Math.min(100, Math.round(data.confidence)))
    : Math.round(65 * (found / expected) + (sumMatchesValid === true ? 25 : 10));

  let confidence = rawConf;
  if (sumMatchesValid === false || overvoting) {
    confidence = Math.min(confidence, 68);
  }
  if (found === 0) {
    confidence = Math.min(confidence, 25);
  }
  confidence = Math.max(0, Math.min(100, confidence));

  const level: AiEc8aResult["level"] =
    confidence >= 75 && rawSignals.length === 0 ? "high" : confidence >= 45 ? "medium" : "low";

  const sheetCode =
    typeof data.sheetCode === "string" && data.sheetCode.trim().length > 0
      ? data.sheetCode.trim().slice(0, 32)
      : null;

  const notes =
    typeof data.notes === "string" && data.notes.trim().length > 0
      ? data.notes.trim().slice(0, 220)
      : found > 0
        ? `Extracted ${found} of ${expected} ballot party tallies from Form EC8A.`
        : "No legible party vote rows could be confirmed from the photo.";

  return {
    engine: "gemini",
    tallies,
    found,
    expected,
    accredited,
    valid,
    rejected,
    partySum,
    sumMatchesValid,
    overvoting,
    confidence,
    level,
    sheetCode,
    tamperingSignals: rawSignals.slice(0, 5),
    notes,
  };
}
