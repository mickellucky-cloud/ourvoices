import { PARTY_BY_ID } from "@/lib/data";
import type { ConsensusStatus } from "@/lib/consensus";

export const STATUS_META: Record<ConsensusStatus, { label: string; cls: string; dot: string }> = {
  verified: { label: "Citizen-Verified", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  pending: { label: "Pending Quorum", cls: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  disputed: { label: "Disputed", cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  unreported: { label: "No reports yet", cls: "bg-slate-50 text-slate-500 ring-slate-200", dot: "bg-slate-300" },
};

export function StatusChip({ status, small }: { status: ConsensusStatus; small?: boolean }) {
  const m = STATUS_META[status];
  return (
    <span className={"inline-flex items-center gap-1.5 rounded-full ring-1 font-medium " + m.cls + (small ? " px-2 py-0.5 text-[10px]" : " px-2.5 py-1 text-xs")}>
      <span className={"h-1.5 w-1.5 rounded-full " + m.dot} />
      {m.label}
    </span>
  );
}

export function PartyBadge({ id, small }: { id: string | null; small?: boolean }) {
  if (!id) return <span className="text-xs text-slate-400">—</span>;
  const p = PARTY_BY_ID[id];
  return (
    <span
      className={"inline-flex items-center rounded-md font-bold text-white " + (small ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs")}
      style={{ backgroundColor: p.color }}
    >
      {p.short}
    </span>
  );
}

export function Avatar({ partyId, label, size = 48 }: { partyId: string; label: string; size?: number }) {
  const p = PARTY_BY_ID[partyId];
  const initials = label
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <div
      className="relative flex shrink-0 items-center justify-center rounded-2xl text-white shadow-inner"
      style={{ width: size, height: size, background: "linear-gradient(135deg, " + p.color + ", #0b1220)" }}
      aria-label={"Portrait placeholder for " + label}
    >
      <svg viewBox="0 0 24 24" className="absolute h-3/4 w-3/4 opacity-20" fill="currentColor" aria-hidden>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" />
      </svg>
      <span className="relative text-sm font-bold">{initials}</span>
    </div>
  );
}

export function fmt(n: number) {
  return n.toLocaleString("en-NG");
}

export function pct(n: number, d: number) {
  return d ? ((n / d) * 100).toFixed(1) + "%" : "0%";
}
