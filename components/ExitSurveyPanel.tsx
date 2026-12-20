"use client";

import { useMemo } from "react";
import { ClipboardList, ShieldAlert, Smile } from "lucide-react";
import { PARTY_BY_ID, type TierId } from "@/lib/data";
import { aggregateSurveys } from "@/lib/aggregate";
import { t } from "@/lib/i18n";
import { useLiveData } from "./LiveDataProvider";
import { fmt } from "./ui";

const EXP_META: Record<string, { label: string; bar: string; text: string }> = {
  smooth: { label: "Smooth", bar: "bg-verified", text: "text-emerald-300" },
  delayed: { label: "Delayed", bar: "bg-warning", text: "text-amber-300" },
  poor: { label: "Disrupted / Poor", bar: "bg-destructive", text: "text-rose-300" },
};

const ISSUE_LABEL: Record<string, string> = {
  late_arrival: "Late materials / officials",
  bvas_failure: "BVAS malfunction",
  long_queue: "Long queue",
  intimidation: "Intimidation / disruption",
  violence: "Violence reported",
  vote_buying: "Vote-buying alleged",
  none: "No issue witnessed",
};

export default function ExitSurveyPanel({ tier, stateCode }: { tier: TierId; stateCode: string | null }) {
  const { surveys, demoMode, lang } = useLiveData();
  const labels = t(lang);

  const summary = useMemo(() => aggregateSurveys(surveys, tier, stateCode), [surveys, tier, stateCode]);

  const expRows = useMemo(
    () =>
      Object.entries(summary.experience)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => ({ key: k, count: v, pct: summary.responses ? Math.round((v / summary.responses) * 100) : 0 })),
    [summary],
  );

  const voteRows = useMemo(
    () =>
      Object.entries(summary.votedFor)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([party, count]) => ({
          party,
          count,
          pct: summary.responses ? Math.round((count / summary.responses) * 100) : 0,
        })),
    [summary],
  );

  const issueRows = useMemo(() => Object.entries(summary.issues).sort((a, b) => b[1] - a[1]), [summary]);

  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <p className="label-caps flex items-center gap-1.5 text-info">
            <ClipboardList className="h-3.5 w-3.5" />
            {demoMode ? "Demo preview · voluntary poll" : "Live voter sentiment"}
          </p>
          <h3 className="mt-0.5 text-[16px] font-bold text-foreground">{labels.exitSurveyTitle}</h3>
          <p className="mt-0.5 text-[12px] text-muted-foreground">{labels.exitSurveySub}</p>
        </div>
        <span className="font-mono text-[12px] font-semibold tabular-nums text-foreground">
          {fmt(summary.responses)} <span className="font-sans font-normal text-muted-foreground">response{summary.responses === 1 ? "" : "s"}</span>
        </span>
      </div>

      {summary.responses === 0 ? (
        <div className="mt-4 rounded-md border border-dashed border-border bg-background/40 px-4 py-6 text-center text-[12.5px] text-muted-foreground">
          No exit survey responses recorded in this scope yet. Citizens can opt in anonymously after submitting a polling-unit report.
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-3 md:divide-x md:divide-border">
          <div className="space-y-2.5 md:pr-4">
            <p className="label-caps flex items-center gap-1.5">
              <Smile className="h-3.5 w-3.5 text-verified" />
              Voting experience
            </p>
            {expRows.map((row) => {
              const meta = EXP_META[row.key] ?? {
                label: row.key.replace(/_/g, " "),
                bar: "bg-info",
                text: "text-sky-200",
              };
              return (
                <div key={row.key}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className={"font-medium capitalize " + meta.text}>{meta.label}</span>
                    <span className="font-mono tabular-nums text-foreground">
                      {row.count} <span className="text-muted-foreground">({row.pct}%)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-xs bg-muted">
                    <div className={"h-full transition-all " + meta.bar} style={{ width: row.pct + "%" }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5 md:px-4">
            <p className="label-caps">Voluntary exit preference</p>
            {voteRows.map((row) => {
              const color = PARTY_BY_ID[row.party]?.color ?? "#38bdf8";
              return (
                <div key={row.party}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: color }} />
                      {row.party}
                    </span>
                    <span className="font-mono tabular-nums text-foreground">
                      {row.pct}% <span className="text-muted-foreground">({row.count})</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-xs bg-muted">
                    <div className="h-full transition-all" style={{ width: row.pct + "%", backgroundColor: color }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5 md:pl-4">
            <p className="label-caps flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-warning" />
              Issues witnessed
            </p>
            {issueRows.length === 0 ? (
              <p className="text-[12px] text-emerald-300">No polling-unit issues flagged by respondents.</p>
            ) : (
              <div className="divide-y divide-border/70">
                {issueRows.map(([k, count]) => (
                  <div key={k} className="flex items-center justify-between py-1.5 text-[12px]">
                    <span className="text-foreground/90">{ISSUE_LABEL[k] ?? k.replace(/_/g, " ")}</span>
                    <span className="font-mono font-semibold tabular-nums text-amber-300">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
