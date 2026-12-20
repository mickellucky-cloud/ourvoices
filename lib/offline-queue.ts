// Client-side offline queue for weak mobile networks on Election Day.
// Stores pending submissions and pulse signals in localStorage until connectivity returns.
import type { TierId } from "./data";
import type { PulseTag } from "./pulse";

export interface QueuedSubmissionPayload {
  puCode: string;
  puName: string;
  stateCode: string;
  stateName: string;
  lgaCode: string;
  lgaName: string;
  wardCode: string;
  wardName: string;
  tier: TierId;
  race: string;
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
  gpsMatch: boolean;
  gpsDistanceKm: number | null;
  weight: number;
  ocrConfidence: number | null;
  ocrMismatch: boolean;
  ocrMismatches: { party: string; submitted: number; ocr: number }[];
  survey: { votedFor: string | null; experience: string | null; issues: string[] } | null;
}

export interface QueuedPulsePayload {
  puCode: string;
  puName: string;
  stateCode: string;
  lga: string;
  tag: PulseTag;
  note: string | null;
  gpsMatch: boolean;
}

export type OfflineQueueItem =
  | { id: string; kind: "submission"; queuedAt: number; payload: QueuedSubmissionPayload }
  | { id: string; kind: "pulse"; queuedAt: number; payload: QueuedPulsePayload };

const STORAGE_KEY = "werev_offline_queue_v1";

export function readOfflineQueue(): OfflineQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueueItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-50)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function enqueueOfflineItem(item: OfflineQueueItem): OfflineQueueItem[] {
  const next = [...readOfflineQueue(), item];
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineItem(id: string): OfflineQueueItem[] {
  const next = readOfflineQueue().filter((x) => x.id !== id);
  saveOfflineQueue(next);
  return next;
}
