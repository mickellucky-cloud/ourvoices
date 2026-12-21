import test from "node:test";
import assert from "node:assert/strict";
import {
  clampOnboardingIndex,
  resolveOnboardingSwipeDirection,
  filterPickerEntries,
  isReportStepAccessible,
  computeReportingProgress,
  computeExitSentimentSegments,
} from "./miniapp-flow";

test("clampOnboardingIndex bounds slide indices safely", () => {
  assert.equal(clampOnboardingIndex(-3), 0);
  assert.equal(clampOnboardingIndex(2.7), 2);
  assert.equal(clampOnboardingIndex(10), 3);
});

test("resolveOnboardingSwipeDirection handles drag distance and flick velocity", () => {
  assert.equal(resolveOnboardingSwipeDirection(-80, 0, 0), 1);
  assert.equal(resolveOnboardingSwipeDirection(0, -520, 1), 1);
  assert.equal(resolveOnboardingSwipeDirection(90, 0, 2), -1);
  assert.equal(resolveOnboardingSwipeDirection(-120, -600, 3), 0);
  assert.equal(resolveOnboardingSwipeDirection(100, 0, 0), 0);
  assert.equal(resolveOnboardingSwipeDirection(-18, -100, 1), 0);
});

test("filterPickerEntries matches label, code, and subtitle case-insensitively", () => {
  const entries = [
    { code: "LA", label: "Lagos", sub: "South West" },
    { code: "FC", label: "FCT Abuja", sub: "North Central" },
    { code: "KN", label: "Kano", sub: "North West" },
  ];
  assert.deepEqual(filterPickerEntries(entries, "  south  ").map((x) => x.code), ["LA"]);
  assert.deepEqual(filterPickerEntries(entries, "fc").map((x) => x.code), ["FC"]);
  assert.equal(filterPickerEntries(entries, "").length, 3);
});

test("isReportStepAccessible enforces polling unit selection and receipt gating", () => {
  assert.equal(isReportStepAccessible(1, 2, true, false), true);
  assert.equal(isReportStepAccessible(2, 1, false, false), false);
  assert.equal(isReportStepAccessible(2, 1, true, false), true);
  assert.equal(isReportStepAccessible(3, 1, true, false), false);
  assert.equal(isReportStepAccessible(4, 3, true, false), false);
  assert.equal(isReportStepAccessible(4, 2, true, true), true);
});

test("computeReportingProgress computes 0-state and live ring arc cleanly", () => {
  const zero = computeReportingProgress({ puTotal: 177299, reported: 0, pending: 0, disputed: 0, verified: 0 });
  assert.equal(zero.reportedPct, 0);
  assert.equal(zero.ringPercent, 0);

  const partial = computeReportingProgress({ puTotal: 177299, reported: 100, pending: 20, disputed: 5, verified: 75 });
  assert.equal(partial.reportedPct, 0.1);
  assert.equal(partial.ringPercent, 1.5);
});

test("computeExitSentimentSegments returns zeroed baseline and splits live percentages", () => {
  const colors = { APC: "#38bdf8", PDP: "#10e87a", NDC: "#fb923c" };
  const empty = computeExitSentimentSegments({ responses: 0, votedFor: {}, experience: {}, issues: {} }, colors);
  assert.deepEqual(
    empty.map((x) => [x.party, x.percent]),
    [["APC", 0], ["PDP", 0], ["Others", 0]],
  );

  const live = computeExitSentimentSegments(
    { responses: 10, votedFor: { PDP: 5, APC: 3, NDC: 2 }, experience: {}, issues: {} },
    colors,
  );
  assert.deepEqual(
    live.map((x) => [x.party, x.percent]),
    [["PDP", 50], ["APC", 30], ["Others", 20]],
  );
});
