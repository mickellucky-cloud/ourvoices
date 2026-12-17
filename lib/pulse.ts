// Election-Day Pulse: structured pre-counting citizen signals (8:00 AM – 2:30 PM WAT).
// Client-safe constants only (no server imports).
export const PULSE_TAGS = [
  { id: "inec_arrived", label: "INEC Arrived", short: "INEC", tone: "#10b981", icon: "✓" },
  { id: "bvas_working", label: "BVAS Working", short: "BVAS OK", tone: "#38bdf8", icon: "◉" },
  { id: "bvas_issue", label: "BVAS Issue", short: "BVAS ✕", tone: "#f59e0b", icon: "!" },
  { id: "late_materials", label: "Late Materials", short: "Late", tone: "#fb923c", icon: "◷" },
  { id: "queue_moving", label: "Queue Moving", short: "Queue", tone: "#a78bfa", icon: "→" },
  { id: "incident", label: "Incident / Disruption", short: "Incident", tone: "#f43f5e", icon: "▲" },
] as const;

export type PulseTag = (typeof PULSE_TAGS)[number]["id"];
export const PULSE_TAG_IDS = PULSE_TAGS.map((t) => t.id) as PulseTag[];
export const PULSE_BY_ID = Object.fromEntries(PULSE_TAGS.map((t) => [t.id, t])) as Record<PulseTag, (typeof PULSE_TAGS)[number]>;
export function isPulseTag(v: unknown): v is PulseTag {
  return typeof v === "string" && (PULSE_TAG_IDS as string[]).includes(v);
}
/** One pulse per citizen per polling unit per tag in each window. */
export const PULSE_WINDOW_MS = 30 * 60 * 1000;
export const PULSE_HOURS = { open: "08:00", close: "14:30", zone: "WAT (UTC+1)" } as const;
/** Negative tags that light a state red/amber on the pulse map. */
export const PULSE_ALERT_TAGS: PulseTag[] = ["incident", "bvas_issue", "late_materials"];

export interface PulseCounts { inec_arrived: number; bvas_working: number; bvas_issue: number; late_materials: number; queue_moving: number; incident: number }
export const emptyPulseCounts = (): PulseCounts => ({ inec_arrived: 0, bvas_working: 0, bvas_issue: 0, late_materials: 0, queue_moving: 0, incident: 0 });

export interface PulseLogItem { id: string; tag: PulseTag; puCode: string; puName: string; stateCode: string; lga: string; note: string | null; telegramVerified: boolean; gpsMatch: boolean; createdAt: number }
export interface PulseStateSummary { counts: PulseCounts; total: number; alerts: number; incidents: number; lastAt: number }
export interface PulsePayload {
  tags: typeof PULSE_TAGS;
  hours: typeof PULSE_HOURS;
  national: PulseCounts;
  total: number;
  reportingPUs: number;
  byState: Record<string, PulseStateSummary>;
  scope: { state: string | null; pu: string | null; counts: PulseCounts; total: number };
  recent: PulseLogItem[];
  updatedAt: number;
}
