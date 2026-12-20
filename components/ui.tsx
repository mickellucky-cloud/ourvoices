import { PARTY_BY_ID } from "@/lib/data";
import type { ConsensusStatus } from "@/lib/consensus";

export const STATUS_META: Record<ConsensusStatus, { label: string; cls: string; textCls: string; dot: string; hex: string }> = {
  verified: {
    label: "Citizen-Verified",
    cls: "bg-verified/12 text-emerald-300 border-verified/30",
    textCls: "text-emerald-300",
    dot: "bg-verified",
    hex: "#10b981",
  },
  pending: {
    label: "Pending Quorum",
    cls: "bg-warning/12 text-amber-300 border-warning/30",
    textCls: "text-amber-300",
    dot: "bg-warning",
    hex: "#f59e0b",
  },
  disputed: {
    label: "Disputed",
    cls: "bg-destructive/15 text-rose-200 border-destructive/40",
    textCls: "text-rose-300",
    dot: "bg-destructive",
    hex: "#e11d48",
  },
  unreported: {
    label: "Awaiting Reports",
    cls: "bg-muted text-muted-foreground border-border",
    textCls: "text-muted-foreground",
    dot: "bg-slate-500",
    hex: "#64748b",
  },
};

export function Emblem({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="weRev emblem" role="img" className="shrink-0">
      <defs>
        <linearGradient id="wr-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#059669" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30.5" fill="#0f1622" stroke="#10b981" strokeOpacity="0.4" strokeWidth="1.5" />
      <rect x="13" y="36" width="5" height="12" rx="1" fill="url(#wr-g)" />
      <rect x="20" y="30" width="5" height="18" rx="1" fill="url(#wr-g)" />
      <rect x="27" y="24" width="5" height="24" rx="1" fill="url(#wr-g)" />
      <path d="M34 16c4-2 9-2 13 0l4 4c2 1 4 3 4 6l-2 5 1 5-4 4-6 1-3 4-5-1-2-4z" fill="url(#wr-g)" />
      <path d="M38 22c3-1 6 0 8 2 2 2 2 5 0 7-2 2-5 2-8 1v6" fill="none" stroke="#0f1622" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Crisp newsroom inline status label (zero pill bubble clutter). */
export function StatusChip({ status, small, boxed }: { status: ConsensusStatus; small?: boolean; boxed?: boolean }) {
  const m = STATUS_META[status];
  if (boxed) {
    return (
      <span
        className={
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border font-medium " +
          m.cls +
          (small ? " px-1.5 py-0.5 text-[10px]" : " px-2 py-0.5 text-[11px]")
        }
      >
        <span className={"h-1.5 w-1.5 rounded-full " + m.dot} />
        {m.label}
      </span>
    );
  }
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 whitespace-nowrap font-medium " +
        m.textCls +
        (small ? " text-[11px]" : " text-[12px]")
      }
    >
      <span className={"h-1.5 w-1.5 rounded-full " + m.dot} />
      {m.label}
    </span>
  );
}

export function PartyLogo({ id, size = 26 }: { id: string; size?: number }) {
  const p = PARTY_BY_ID[id];
  if (!p) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={p.logo}
      alt={p.name + " logo (INEC)"}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-sm bg-white object-contain p-[1.5px]"
      style={{ width: size, height: size }}
    />
  );
}

export function PartyBadge({ id, small }: { id: string | null; small?: boolean }) {
  if (!id) return <span className="text-xs text-muted-foreground">—</span>;
  const p = PARTY_BY_ID[id];
  if (!p) return <span className="text-xs text-muted-foreground">{id}</span>;
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tracking-wide text-foreground " +
        (small ? "text-[11px]" : "text-[12px]")
      }
    >
      <PartyLogo id={id} size={small ? 14 : 16} />
      {p.acronym}
    </span>
  );
}

export function Portrait({ src, partyId, label, size = 44 }: { src?: string | null; partyId: string; label: string; size?: number }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={"Portrait of " + label}
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-md object-cover object-top ring-1 ring-border"
        style={{ width: size, height: size }}
      />
    );
  }
  const p = PARTY_BY_ID[partyId];
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-md bg-white ring-1 ring-border"
      style={{ width: size, height: size }}
      title={"No verified public-domain portrait — showing " + (p?.acronym ?? partyId) + " logo"}
    >
      {p && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={p.logo}
          alt={p.name + " logo"}
          referrerPolicy="no-referrer"
          className="object-contain"
          style={{ width: size * 0.78, height: size * 0.78 }}
        />
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "md",
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-md border border-border bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={
            "shrink-0 cursor-pointer whitespace-nowrap rounded-sm font-medium transition-colors " +
            (size === "sm" ? "px-2.5 py-1 text-[11.5px] " : "px-3.5 py-1.5 text-[12.5px] ") +
            (value === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CandidateAvatar({ src, partyId, label, size = 40 }: { src?: string | null; partyId: string; label: string; size?: number }) {
  const p = PARTY_BY_ID[partyId];
  const badge = Math.round(size * 0.44);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={"Portrait of " + label}
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full rounded-md object-cover object-top ring-1 ring-border"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center rounded-md bg-muted text-[12px] font-semibold text-foreground ring-1 ring-border/80"
          style={{
            boxShadow: `inset 0 2px 0 ${p?.color ?? "#64748b"}`,
            background: p?.color ? `linear-gradient(180deg, ${p.color}22 0%, rgba(15,23,42,0.92) 100%)` : undefined,
          }}
          title={label ? "No freely-licensed portrait available yet" : "Candidate pending court order"}
        >
          {label ? label.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("") : "CO"}
        </div>
      )}
      {p && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={p.logo}
          alt={p.acronym + " logo"}
          referrerPolicy="no-referrer"
          className="absolute -bottom-1 -right-1 rounded-sm bg-white object-contain p-[1px] ring-2 ring-card"
          style={{ width: badge, height: badge }}
        />
      )}
    </div>
  );
}

export function Ring({ value, size = 84, stroke = 7, color = "#10b981", label }: { value: number; size?: number; stroke?: number; color?: string; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(148,163,184,0.14)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: "stroke-dashoffset .5s cubic-bezier(.2,.8,.2,1), stroke .25s" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-lg font-semibold tabular-nums text-foreground">{Math.round(v)}</span>
        {label && <span className="text-[9px] uppercase tracking-widest text-muted-foreground">{label}</span>}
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
