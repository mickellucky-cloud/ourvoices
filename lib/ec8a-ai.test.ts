import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAiEc8aResult } from "./ec8a-ai";

test("normalizeAiEc8aResult accepts valid tallies and matches valid vote sum", () => {
  const res = normalizeAiEc8aResult(
    {
      tallies: [
        { party: "apc", votes: 120 },
        { party: "lp", votes: 85 },
        { party: "pdp", votes: 45 },
        { party: "UNKNOWN", votes: 999 },
      ],
      accredited: 270,
      valid: 250,
      rejected: 10,
      sheetCode: "24/11/01/005",
      confidence: 92,
      tamperingSignals: [],
      notes: "Clear presiding officer stamp and legible figures.",
    },
    ["APC", "LP", "PDP", "NNPP"],
  );

  assert.equal(res.engine, "gemini");
  assert.deepEqual(res.tallies, { APC: 120, LP: 85, PDP: 45 });
  assert.equal(res.found, 3);
  assert.equal(res.expected, 4);
  assert.equal(res.partySum, 250);
  assert.equal(res.sumMatchesValid, true);
  assert.equal(res.overvoting, false);
  assert.equal(res.level, "high");
  assert.equal(res.sheetCode, "24/11/01/005");
  assert.equal(res.tamperingSignals.length, 0);
});

test("normalizeAiEc8aResult flags arithmetic mismatches and overvoting", () => {
  const res = normalizeAiEc8aResult(
    {
      tallies: { APC: 200, LP: 150 },
      accredited: 300,
      valid: 320,
      rejected: 15,
      confidence: 95,
      tamperingSignals: ["Correction fluid visible near LP column"],
    },
    ["APC", "LP"],
  );

  assert.equal(res.partySum, 350);
  assert.equal(res.sumMatchesValid, false);
  assert.equal(res.overvoting, true);
  assert.ok(res.confidence <= 68);
  assert.equal(res.level, "medium");
  assert.ok(res.tamperingSignals.length >= 3);
});

test("normalizeAiEc8aResult handles malformed input safely", () => {
  const res = normalizeAiEc8aResult(null, ["APC", "LP"]);
  assert.equal(res.found, 0);
  assert.equal(res.partySum, 0);
  assert.equal(res.sumMatchesValid, null);
  assert.equal(res.level, "low");
});
