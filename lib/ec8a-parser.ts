// Deterministic parser for OCR text of INEC Form EC8A (polling-unit result sheet).
// Extracts the registered party acronyms with their vote figures, plus accredited / valid / rejected totals.
// OCR output is noisy, so digits are repaired for common confusions (O->0, I/l->1, S->5, B->8 ...).

export interface Ec8aParse {
  tallies: Record<string, number>;
  found: number;
  expected: number;
  accredited: number | null;
  valid: number | null;
  rejected: number | null;
  partySum: number;
  sumMatchesValid: boolean | null;
  /** 0-100 combined confidence (coverage of ballot parties, OCR engine confidence, arithmetic check). */
  confidence: number;
  level: "high" | "medium" | "low";
}

const FIX: Record<string, string> = { O: "0", D: "0", Q: "0", U: "0", I: "1", L: "1", "|": "1", "!": "1", Z: "2", S: "5", B: "8", G: "6", T: "7" };

export function toNumber(raw: string): number | null {
  const tok = raw.replace(/[,.'`"()\[\]:;_\-]/g, "").toUpperCase();
  if (!tok || tok.length > 6) return null;
  if (/^\d+$/.test(tok)) return Number(tok);
  if (tok === "O" || tok === "NIL" || tok === "NILL") return 0;
  if (!/\d/.test(tok)) return null; // need at least one real digit to repair
  let out = "";
  for (const ch of tok) {
    if (/\d/.test(ch)) out += ch;
    else if (FIX[ch]) out += FIX[ch];
    else return null;
  }
  return Number(out);
}

const clean = (t: string) => t.replace(/[^A-Za-z]/g, "").toUpperCase();

function lastNumber(tokens: string[]): number | null {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const n = toNumber(tokens[i]);
    if (n != null) return n;
  }
  return null;
}

export function parseEc8a(text: string, parties: string[], ocrConfidence = 70): Ec8aParse {
  const set = new Set(parties.map((p) => p.toUpperCase()));
  const tallies: Record<string, number> = {};
  let accredited: number | null = null;
  let valid: number | null = null;
  let rejected: number | null = null;
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const U = line.toUpperCase();
    const tokens = line.split(/\s+/);
    if (/ACCREDIT/.test(U)) { const n = lastNumber(tokens); if (n != null && accredited == null) accredited = n; continue; }
    if (/REJECT/.test(U)) { const n = lastNumber(tokens); if (n != null && rejected == null) rejected = n; continue; }
    if (/VALID/.test(U) && !/INVALID/.test(U)) { const n = lastNumber(tokens); if (n != null && valid == null) valid = n; continue; }
    for (let i = 0; i < tokens.length; i++) {
      const acr = clean(tokens[i]);
      if (!set.has(acr) || acr in tallies) continue;
      // One/two-letter acronyms (A, AA, BP, LP, YP) must sit near the start of the row (after the serial number).
      if (acr.length <= 2 && i > 2) continue;
      let val: number | null = null;
      for (let j = i + 1; j < Math.min(tokens.length, i + 8); j++) {
        if (set.has(clean(tokens[j])) && clean(tokens[j]).length > 1) break; // next party on the same line
        const n = toNumber(tokens[j]);
        if (n != null) { val = n; break; }
      }
      if (val != null && val <= 100000) tallies[acr] = val;
      break;
    }
  }
  const found = Object.keys(tallies).length;
  const expected = Math.max(1, parties.length);
  const partySum = Object.values(tallies).reduce((a, b) => a + b, 0);
  const sumMatchesValid = valid == null ? null : partySum === valid;
  let confidence = Math.round(60 * (found / expected) + 0.4 * Math.max(0, Math.min(100, ocrConfidence)));
  if (sumMatchesValid === true) confidence += 10;
  if (sumMatchesValid === false) confidence -= 10;
  confidence = Math.max(0, Math.min(100, confidence));
  return { tallies, found, expected, accredited, valid, rejected, partySum, sumMatchesValid, confidence, level: confidence >= 75 ? "high" : confidence >= 45 ? "medium" : "low" };
}

export interface OcrMismatch { party: string; submitted: number; ocr: number }
/** Compare OCR-read party counts with what the citizen finally submitted. */
export function ocrMismatches(submitted: Record<string, number>, ocr: Record<string, number> | null | undefined): OcrMismatch[] {
  if (!ocr) return [];
  const out: OcrMismatch[] = [];
  for (const [party, o] of Object.entries(ocr)) {
    const s = submitted[party] ?? 0;
    if (s !== o) out.push({ party, submitted: s, ocr: o });
  }
  return out;
}
