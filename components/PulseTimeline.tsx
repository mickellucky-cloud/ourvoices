"use client";

import { useMemo, useState } from "react";
import { aggregatePulseTimeline, type StoredPulse } from "@/lib/aggregate";
import { t } from "@/lib/i18n";
import { useLiveData } from "./LiveDataProvider";

export default function PulseTimeline({
  pulses,
  stateCode,
}: {
  pulses: StoredPulse[];
  stateCode: string | null;
}) {
  const { lang } = useLiveData();
  const labels = t(lang);
  const [hovered, setHovered] = useState<number | null>(null);

  const buckets = useMemo(() => aggregatePulseTimeline(pulses, stateCode), [pulses, stateCode]);
  const maxTotal = useMemo(() => Math.max(1, ...buckets.map((b) => b.total)), [buckets]);
  const totalSignals = useMemo(() => buckets.reduce((acc, b) => acc + b.total, 0), [buckets]);
  const activeBucket = hovered !== null ? buckets.find((b) => b.hour === hovered) ?? null : null;

  return (
    <div className="mt-4 rounded-md border border-border bg-background/40 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="label-caps">{labels.pulseTimelineTitle}</p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {activeBucket
              ? `${activeBucket.label} WAT · ${activeBucket.smooth} smooth · ${activeBucket.alerts} alert${activeBucket.alerts === 1 ? "" : "s"} · ${activeBucket.incidents} incident${activeBucket.incidents === 1 ? "" : "s"}`
              : totalSignals > 0
                ? `${totalSignals} signal${totalSignals === 1 ? "" : "s"} · 08:00–18:00 WAT`
                : "No hourly pulse signals logged yet in this scope"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-verified" />
            Smooth
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-warning" />
            Alerts
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-destructive" />
            Incidents
          </span>
        </div>
      </div>

      <div className="grid h-[116px] grid-cols-11 items-end gap-1.5 sm:gap-2.5">
        {buckets.map((b) => {
          const totalPct = (b.total / maxTotal) * 100;
          const smoothPct = b.total ? (b.smooth / b.total) * 100 : 0;
          const alertPct = b.total ? (b.alerts / b.total) * 100 : 0;
          const incidentPct = b.total ? (b.incidents / b.total) * 100 : 0;
          const isHov = hovered === b.hour;

          return (
            <button
              key={b.hour}
              type="button"
              onMouseEnter={() => setHovered(b.hour)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(b.hour)}
              onBlur={() => setHovered(null)}
              aria-label={`${b.label} WAT: ${b.total} signals (${b.smooth} smooth, ${b.alerts} alerts, ${b.incidents} incidents)`}
              className="group flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 focus:outline-none"
            >
              <span className={"font-mono text-[10px] tabular-nums transition-colors " + (b.total > 0 ? (isHov ? "font-bold text-foreground" : "text-muted-foreground") : "text-transparent")}>
                {b.total}
              </span>
              <div className="flex h-[78px] w-full max-w-[34px] items-end rounded-t-xs bg-muted/60">
                {b.total > 0 && (
                  <div
                    className={"flex w-full flex-col-reverse overflow-hidden rounded-t-xs transition-all " + (isHov ? "ring-1 ring-foreground/50" : "")}
                    style={{ height: Math.max(8, totalPct) + "%" }}
                  >
                    {b.smooth > 0 && <div className="w-full bg-verified" style={{ height: smoothPct + "%" }} />}
                    {b.alerts > 0 && <div className="w-full bg-warning" style={{ height: alertPct + "%" }} />}
                    {b.incidents > 0 && <div className="w-full bg-destructive" style={{ height: incidentPct + "%" }} />}
                  </div>
                )}
              </div>
              <span className={"font-mono text-[9.5px] sm:text-[10px] " + (isHov ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {String(b.hour).padStart(2, "0")}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
