// Tamper-evident share snapshots for a polling unit, a state or the whole country.
import { createHash } from "crypto";
import { PARTY_BY_ID, STATE_BY_CODE, TIERS, titleCase, type TierId } from "./data";
import { getPUDetail, getResults, witnessCount } from "./store";

export type ShareScope = "pu" | "state" | "national";
export type SnapStatus = "verified" | "disputed" | "pending" | "unreported";
export const SITE_URL = (process.env.APP_URL || "https://ourvoice-omega.vercel.app").replace(/\/$/, "");
export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");

export interface Snapshot {
  scope: ShareScope;
  id: string;
  shareId: string;
  tier: TierId;
  tierLabel: string;
  title: string;
  subtitle: string;
  status: SnapStatus;
  statusLabel: string;
  witnesses: number;
  reported: number;
  verified: number;
  puTotal: number;
  totalValid: number;
  provisional: boolean;
  top: { party: string; votes: number; share: number; color: string }[];
  generatedAt: number;
  timestampWAT: string;
  fingerprint: string;
  proofPath: string;
  cardPath: string;
}

export const STATUS_LABEL: Record<SnapStatus, string> = { verified: "Citizen-Verified", disputed: "Disputed", pending: "Pending Quorum", unreported: "Awaiting Reports" };
export const isScope = (v: unknown): v is ShareScope => v === "pu" || v === "state" || v === "national";

export function formatWAT(ts: number) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ts)) + " WAT (UTC+1)";
}

/** "25/01/01/001" <-> "25-01-01-001" (URL-safe PU ids). */
export const puToShareId = (code: string) => code.replace(/\//g, "-");
export const shareIdToPu = (id: string) => decodeURIComponent(id).replace(/-/g, "/");

function topOf(votes: Record<string, number> | null | undefined) {
  const total = Object.values(votes ?? {}).reduce((a, b) => a + b, 0);
  return {
    total,
    top: Object.entries(votes ?? {})
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([party, v]) => ({ party, votes: v, share: total ? v / total : 0, color: PARTY_BY_ID[party]?.color ?? "#64748b" })),
  };
}

function aggStatus(t: { reported: number; verified: number; disputed: number }): SnapStatus {
  if (t.reported === 0) return "unreported";
  if (t.verified > 0) return "verified";
  if (t.disputed > 0) return "disputed";
  return "pending";
}

export async function getSnapshot(scope: ShareScope, rawId: string, tier: TierId): Promise<Snapshot | null> {
  const tierLabel = TIERS.find((t) => t.id === tier)?.label ?? tier;
  let base: Omit<Snapshot, "fingerprint" | "generatedAt" | "timestampWAT" | "proofPath" | "cardPath" | "statusLabel" | "tierLabel">;
  if (scope === "pu") {
    const code = shareIdToPu(rawId);
    const d = await getPUDetail(code, tier);
    if (!d) return null;
    const { total, top } = topOf(d.votes);
    base = {
      scope, id: code, shareId: puToShareId(code), tier,
      title: [d.pu.stateName, titleCase(d.pu.lga.name), "Ward " + d.pu.ward.code, "PU " + code.split("/")[3]].join(" · ").toUpperCase(),
      subtitle: d.pu.name,
      status: d.status, witnesses: d.totalSubmissions, reported: d.status === "unreported" ? 0 : 1, verified: d.status === "verified" ? 1 : 0, puTotal: 1,
      totalValid: total, provisional: d.status !== "verified" && total > 0, top,
    };
  } else if (scope === "state") {
    const code = rawId.toUpperCase();
    const st = STATE_BY_CODE[code];
    if (!st) return null;
    const r = await getResults(tier, code);
    const t = r.selectedState?.tally ?? r.states.find((x) => x.code === code)!;
    const { total, top } = topOf(t.votes);
    base = {
      scope, id: code, shareId: code, tier,
      title: (st.name + " · " + tierLabel).toUpperCase(),
      subtitle: st.zone + " · " + (r.selectedState?.lgas.length ?? 0) + " LGAs · " + t.puTotal.toLocaleString("en-US") + " INEC polling units",
      status: aggStatus(t), witnesses: await witnessCount(tier, code), reported: t.reported, verified: t.verified, puTotal: t.puTotal,
      totalValid: total, provisional: false, top,
    };
  } else {
    const r = await getResults(tier, null);
    const t = r.national;
    const { total, top } = topOf(t.votes);
    base = {
      scope, id: "NG", shareId: "NG", tier,
      title: ("Nigeria · " + tierLabel).toUpperCase(),
      subtitle: "36 states + FCT · " + t.puTotal.toLocaleString("en-US") + " INEC polling units",
      status: aggStatus(t), witnesses: await witnessCount(tier, null), reported: t.reported, verified: t.verified, puTotal: t.puTotal,
      totalValid: total, provisional: false, top,
    };
  }
  const canon = JSON.stringify({ v: 1, scope: base.scope, id: base.id, tier, status: base.status, witnesses: base.witnesses, reported: base.reported, verified: base.verified, votes: base.top.map((x) => [x.party, x.votes]), totalValid: base.totalValid });
  const fingerprint = createHash("sha256").update(canon).digest("hex");
  const now = Date.now();
  const q = "?tier=" + tier;
  return {
    ...base,
    tierLabel,
    statusLabel: STATUS_LABEL[base.status],
    generatedAt: now,
    timestampWAT: formatWAT(now),
    fingerprint,
    proofPath: "/share/" + scope + "/" + base.shareId + q,
    cardPath: "/api/share-card?scope=" + scope + "&id=" + encodeURIComponent(base.shareId) + "&tier=" + tier,
  };
}
