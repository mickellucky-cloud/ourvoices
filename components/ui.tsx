import { PARTY_BY_ID } from "@/lib/data";
import type { ConsensusStatus } from "@/lib/consensus";

export const STATUS_META: Record<ConsensusStatus, { label: string; cls: string; dot: string; hex: string }> = {
  verified: { label: "Citizen-Verified", cls: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/25", dot: "bg-emerald-400", hex: "#10b981" },
  pending: { label: "Pending Quorum", cls: "bg-amber-500/10 text-amber-300 ring-amber-400/25", dot: "bg-amber-400", hex: "#f59e0b" },
  disputed: { label: "Disputed", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/25", dot: "bg-rose-500", hex: "#e11d48" },
  unreported: { label: "Awaiting Election Day Reports", cls: "bg-white/5 text-slate-400 ring-white/10", dot: "bg-slate-500", hex: "#64748b" },
};

export function Emblem({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="weRev emblem" role="img">
      <defs>
        <linearGradient id="wr-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#059669" />
          <stop offset="1" stopColor="#4ade80" />
        </linearGradient>
        <radialGradient id="wr-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0.6" stopColor="#22c55e" stopOpacity="0" />
          <stop offset="1" stopColor="#22c55e" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill="#05070a" />
      <circle cx="32" cy="32" r="31" fill="url(#wr-glow)" />
      <circle cx="32" cy="32" r="30.5" fill="none" stroke="#22c55e" strokeOpacity="0.28" />
      <rect x="12" y="36" width="5" height="12" rx="1.5" fill="url(#wr-g)" />
      <rect x="19" y="30" width="5" height="18" rx="1.5" fill="url(#wr-g)" />
      <rect x="26" y="24" width="5" height="24" rx="1.5" fill="url(#wr-g)" />
      <path d="M33 16c4-2 9-2 13 0l4 4c2 1 4 3 4 6l-2 5 1 5-4 4-6 1-3 4-5-1-2-4z" fill="url(#wr-g)" />
      <path d="M37 22c3-1 6 0 8 2 2 2 2 5 0 7-2 2-5 2-8 1v6" fill="none" stroke="#05070a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function StatusChip({ status, small }: { status: ConsensusStatus; small?: boolean }) {
  const m = STATUS_META[status];
  return (
    <span className={"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 " + m.cls + (small ? " px-2 py-0.5 text-[10px]" : " px-2.5 py-1 text-xs")}>
      <span className={"h-1.5 w-1.5 rounded-full " + m.dot} />
      {m.label}
    </span>
  );
}

export function PartyLogo({ id, size = 28 }: { id: string; size?: number }) {
  const p = PARTY_BY_ID[id];
  if (!p) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.logo} alt={p.name + " logo (INEC)"} width={size} height={size} loading="lazy" className="shrink-0 rounded-md bg-white object-contain p-[2px]" style={{ width: size, height: size }} />
  );
}

export function PartyBadge({ id, small }: { id: string | null; small?: boolean }) {
  if (!id) return <span className="text-xs text-slate-500">—</span>;
  const p = PARTY_BY_ID[id];
  if (!p) return <span className="text-xs text-slate-400">{id}</span>;
  return (
    <span className={"inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] font-semibold tracking-wide text-slate-100 ring-1 ring-white/10 " + (small ? "py-0.5 pl-0.5 pr-1.5 text-[10px]" : "py-0.5 pl-0.5 pr-2 text-[11px]")}>
      <PartyLogo id={id} size={small ? 14 : 18} />
      {p.acronym}
    </span>
  );
}

export function Portrait({ src, partyId, label, size = 44 }: { src?: string | null; partyId: string; label: string; size?: number }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={"Portrait of " + label} width={size} height={size} loading="lazy" className="shrink-0 rounded-full object-cover object-top ring-1 ring-white/15" style={{ width: size, height: size }} />
    );
  }
  const p = PARTY_BY_ID[partyId];
  return (
    <div className="flex shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-white/15" style={{ width: size, height: size }} title={"No verified public-domain portrait — showing " + (p?.acronym ?? partyId) + " logo"}>
      {p && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.logo} alt={p.name + " logo"} className="rounded-full object-contain" style={{ width: size * 0.78, height: size * 0.78 }} />
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = "md" }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl bg-white/[0.04] p-1 hairline">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={
            "shrink-0 rounded-lg font-medium transition-all duration-200 " +
            (size === "sm" ? "px-2.5 py-1 text-[11px] " : "px-3.5 py-1.5 text-[13px] ") +
            (value === o.id ? "bg-white/[0.12] text-white shadow-[0_1px_2px_rgba(0,0,0,.4)]" : "text-slate-400 hover:text-slate-200")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Ring({ value, size = 88, stroke = 8, color = "#22c55e", label }: { value: number; size?: number; stroke?: number; color?: string; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: "stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1), stroke .3s" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold tabular-nums text-white">{Math.round(v)}</span>
        {label && <span className="text-[9px] uppercase tracking-widest text-slate-500">{label}</span>}
      </div>
    </div>
  );
}

export function fmt(n: number) {
  return n.toLocaleString("en-NG");
}

export function pct(n: number, d: number) {
  return d ? ((n / d) * 100).toFixed(1) + "%" : "0.0%";
}
