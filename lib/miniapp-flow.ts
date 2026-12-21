import type { Tally } from "./store";
import type { SurveySummary } from "./aggregate";

export type FlowStep = 1 | 2 | 3 | 4;

export interface PickerEntry {
  code: string;
  label: string;
  sub?: string;
  meta?: string;
}

export interface ReportingProgressSummary {
  reportedPct: number;
  ringPercent: number;
  reported: number;
  pending: number;
  disputed: number;
  verified: number;
  puTotal: number;
}

export interface ExitSentimentSegment {
  party: string;
  count: number;
  percent: number;
  color: string;
}

export function clampOnboardingIndex(next: number, totalSlides = 4): number {
  const safeTotal = Math.max(1, Math.floor(totalSlides));
  return Math.max(0, Math.min(safeTotal - 1, Math.floor(next)));
}

export function resolveOnboardingSwipeDirection(
  offsetX: number,
  velocityX: number,
  currentIndex: number,
  totalSlides = 4,
  offsetThreshold = 56,
  velocityThreshold = 420,
): -1 | 0 | 1 {
  if (offsetX < -offsetThreshold || velocityX < -velocityThreshold) {
    return currentIndex < totalSlides - 1 ? 1 : 0;
  }
  if (offsetX > offsetThreshold || velocityX > velocityThreshold) {
    return currentIndex > 0 ? -1 : 0;
  }
  return 0;
}

export function filterPickerEntries<T extends PickerEntry>(items: readonly T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...items];
  return items.filter((item) =>
    `${item.label} ${item.code} ${item.sub ?? ""}`.toLowerCase().includes(needle),
  );
}

export function isReportStepAccessible(
  targetStep: FlowStep,
  currentStep: FlowStep,
  hasPollingUnit: boolean,
  hasReceipt: boolean,
): boolean {
  if (targetStep === currentStep) return true;
  if (targetStep === 4) return hasReceipt;
  if (targetStep < currentStep) return true;
  if (targetStep === 2) return hasPollingUnit;
  return false;
}

export function computeReportingProgress(tally: Pick<Tally, "puTotal" | "reported" | "pending" | "disputed" | "verified">): ReportingProgressSummary {
  const puTotal = Math.max(0, tally.puTotal);
  const reported = Math.max(0, tally.reported);
  const pending = Math.max(0, tally.pending);
  const disputed = Math.max(0, tally.disputed);
  const verified = Math.max(0, tally.verified);
  const rawPct = puTotal > 0 ? (reported / puTotal) * 100 : 0;
  const reportedPct = Number(rawPct.toFixed(1));
  const ringPercent = reported > 0 ? Math.max(1.5, Math.min(100, rawPct)) : 0;
  return { reportedPct, ringPercent, reported, pending, disputed, verified, puTotal };
}

export function computeExitSentimentSegments(
  summary: SurveySummary,
  partyColors: Record<string, string>,
): ExitSentimentSegment[] {
  const entries = Object.entries(summary.votedFor)
    .filter(([party, count]) => party !== "prefer-not" && count > 0)
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    return [
      { party: "APC", count: 0, percent: 0, color: partyColors.APC ?? "#38bdf8" },
      { party: "PDP", count: 0, percent: 0, color: partyColors.PDP ?? "#10e87a" },
      { party: "Others", count: 0, percent: 0, color: "#f59e0b" },
    ];
  }

  const totalVotes = entries.reduce((sum, [, count]) => sum + count, 0);
  const top = entries.slice(0, 2);
  const restCount = entries.slice(2).reduce((sum, [, count]) => sum + count, 0);

  const segments: ExitSentimentSegment[] = top.map(([party, count]) => ({
    party,
    count,
    percent: Math.round((count / totalVotes) * 100),
    color: partyColors[party] ?? (party === "APC" ? "#38bdf8" : "#10e87a"),
  }));

  if (restCount > 0 || segments.length < 3) {
    const usedPct = segments.reduce((acc, s) => acc + s.percent, 0);
    segments.push({
      party: "Others",
      count: restCount,
      percent: restCount > 0 ? Math.max(0, 100 - usedPct) : 0,
      color: "#f59e0b",
    });
  }

  return segments;
}
