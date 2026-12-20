"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { STATE_BY_CODE, titleCase, type TierId } from "@/lib/data";
import { aggregateWitnessQueue } from "@/lib/aggregate";
import { PULSE_BY_ID, PULSE_TAGS, type PulsePayload } from "@/lib/pulse";
import type { WitnessItem } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import { fmt } from "./ui";
import { Button } from "./ui/button";

function ago(ts: number, now: number | null) {
  if (now === null) return "";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s ago";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m ago" : Math.round(m / 60) + "h ago";
}

export function PulseStrip({
  pulse,
  stateCode,
  onMapPulse,
  mapPulse,
}: {
  pulse: PulsePayload | null;
  stateCode: string | null;
  onMapPulse: () => void;
  mapPulse: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const counts = stateCode ? pulse?.byState[stateCode]?.counts : pulse?.national;
  const total = stateCode ? pulse?.byState[stateCode]?.total ?? 0 : pulse?.total ?? 0;
  const last = pulse?.recent[0];

  return (
    <section className="grid overflow-hidden rounded-md border border-border bg-background/40 lg:grid-cols-12">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 lg:col-span-3 lg:flex-col lg:items-start lg:justify-center lg:border-r lg:border-border">
        <div>
          <p className="label-caps">
            {stateCode ? STATE_BY_CODE[stateCode]?.name : "Nationwide"} · <span className="font-mono text-foreground">{fmt(total)}</span>
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            08:00–14:30 WAT{pulse?.reportingPUs ? " · " + fmt(pulse.reportingPUs) + " PUs" : ""}
          </p>
        </div>
        <Button variant={mapPulse ? "secondary" : "outline"} size="xs" onClick={onMapPulse}>
          {mapPulse ? "Showing on map" : "Show on map"}
        </Button>
      </div>
      <div className="grid grid-cols-3 md:grid-cols-6 lg:col-span-9">
        {PULSE_TAGS.map((t, i) => {
          const n = counts?.[t.id] ?? 0;
          return (
            <div
              key={t.id}
              className={
                "px-3.5 py-3 " +
                (i % 3 ? "border-l border-border " : "") +
                (i >= 3 ? "border-t border-border md:border-t-0 " : "") +
                (i === 3 ? "md:border-l " : "")
              }
            >
              <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted-foreground">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: t.tone }} />
                {t.label}
              </p>
              <p className="mt-1 font-mono text-[20px] font-bold leading-none tabular-nums" style={{ color: n ? t.tone : "var(--foreground)" }}>
                {fmt(n)}
              </p>
            </div>
          );
        })}
        {last && (
          <p className="col-span-3 truncate border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground md:col-span-6">
            Latest · <span className="font-medium" style={{ color: PULSE_BY_ID[last.tag].tone }}>{PULSE_BY_ID[last.tag].label}</span> at {last.puName} · {titleCase(last.lga)}, {STATE_BY_CODE[last.stateCode]?.name}
            {now !== null ? " · " + ago(last.createdAt, now) : ""}
          </p>
        )}
      </div>
    </section>
  );
}

const W_META = {
  disputed: { label: "Disputed", cls: "text-rose-300", dot: "bg-destructive" },
  pending_verification: { label: "Needs 2nd witness", cls: "text-amber-300", dot: "bg-warning" },
  unreported: { label: "Unreported", cls: "text-muted-foreground", dot: "bg-slate-500" },
  verified: { label: "Verified", cls: "text-emerald-300", dot: "bg-verified" },
} as const;

export function WitnessBadge({ status }: { status: WitnessItem["status"] }) {
  const m = W_META[status];
  return (
    <span className={"inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold " + m.cls}>
      <span className={"h-1.5 w-1.5 rounded-full " + m.dot} />
      {m.label}
    </span>
  );
}

export function WitnessQueue({
  tier,
  stateCode,
  onOpenPU,
}: {
  tier: TierId;
  stateCode: string | null;
  onOpenPU: (code: string) => void;
}) {
  const { submissions } = useLiveData();
  const q = useMemo(() => aggregateWitnessQueue(submissions, tier, stateCode), [submissions, tier, stateCode]);
  const scope = stateCode ? STATE_BY_CODE[stateCode]?.name : "Nationwide";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid grid-cols-2 divide-x divide-border rounded-md border border-border bg-background/40">
        <div className="px-4 py-3">
          <p className="label-caps text-rose-300">Disputed</p>
          <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">{fmt(q.counts.disputed)}</p>
        </div>
        <div className="px-4 py-3">
          <p className="label-caps text-amber-300">Single witness</p>
          <p className="mt-1 font-mono text-[22px] font-bold leading-none tabular-nums text-foreground">{fmt(q.counts.pending_verification)}</p>
        </div>
      </div>

      <div className="mt-3 divide-y divide-border/70">
        {q.results.length === 0 && (
          <div className="rounded-md border border-dashed border-border bg-background/40 px-5 py-8 text-center">
            <p className="text-[13.5px] font-semibold text-foreground">0 polling units waiting · {scope}</p>
            <p className="mx-auto mt-1 max-w-md text-[12px] text-muted-foreground">
              When a polling unit has only one proof-backed report or conflicting evidence, it appears here so nearby observers can corroborate it.
            </p>
            <Button variant="outline" size="sm" asChild className="mt-4">
              <Link href="/miniapp">Open reporter</Link>
            </Button>
          </div>
        )}
        {q.results.map((it) => (
          <div key={it.code} className="flex flex-wrap items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <WitnessBadge status={it.status} />
                <span className="text-border">·</span>
                <span className="truncate text-[13px] font-semibold text-foreground">{it.name}</span>
              </div>
              <p className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground">
                {it.code} · {titleCase(it.lga)}, {it.stateName} · {it.reports} report{it.reports === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button variant="ghost" size="xs" onClick={() => onOpenPU(it.code)}>
                Inspect
              </Button>
              <Button variant="outline" size="xs" asChild>
                <Link href={"/miniapp?pu=" + encodeURIComponent(it.code)}>Witness</Link>
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11.5px] text-muted-foreground">
        <span>Priority: Disputed → single witness across {fmt(163168)} geolocated INEC PUs.</span>
        <Link href="/review" className="font-semibold text-info hover:text-sky-200">
          Open full review queue →
        </Link>
      </div>
    </div>
  );
}
