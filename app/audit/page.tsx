"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, FileJson, FileSpreadsheet, FileText, Printer, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { STATES, TIERS, type TierId } from "@/lib/data";
import { aggregatePulse, aggregateResults, aggregateReviewData, aggregateSurveys } from "@/lib/aggregate";
import { useLiveData } from "@/components/LiveDataProvider";
import { NewsroomHeader } from "@/components/NewsroomHeader";
import { fmt } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: string | number | null | undefined): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function AuditPage() {
  const { submissions, pulses, surveys, demoMode } = useLiveData();
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string>("");
  const [generatedAt, setGeneratedAt] = useState<string>("—");
  const [fingerprint, setFingerprint] = useState<string>("computing…");

  const results = useMemo(() => aggregateResults(submissions, tier, stateCode || null), [submissions, tier, stateCode]);
  const pulse = useMemo(() => aggregatePulse(pulses, stateCode || null), [pulses, stateCode]);
  const surveySummary = useMemo(() => aggregateSurveys(surveys, tier, stateCode || null), [surveys, tier, stateCode]);
  const review = useMemo(
    () => aggregateReviewData(submissions.filter((s) => s.tier === tier && (!stateCode || s.stateCode === stateCode))),
    [submissions, tier, stateCode],
  );

  const scopeTally = results.selectedState ? results.selectedState.tally : results.national;
  const partyRows = useMemo(
    () =>
      Object.entries(scopeTally.votes)
        .sort((a, b) => b[1] - a[1])
        .map(([party, votes]) => ({
          party,
          votes,
          share: scopeTally.totalValid > 0 ? ((votes / scopeTally.totalValid) * 100).toFixed(2) : "0.00",
        })),
    [scopeTally],
  );

  const canonicalSnapshot = useMemo(
    () => ({
      app: "weRev / OurVoice",
      mode: demoMode ? "DEMO_PREVIEW" : "LIVE_FIRESTORE",
      tier,
      scope: stateCode || "NATIONAL",
      disclaimer: results.disclaimer,
      totals: {
        submissions: submissions.filter((s) => s.tier === tier && (!stateCode || s.stateCode === stateCode)).length,
        pulses: pulse.scope.total,
        puTotal: scopeTally.puTotal,
        reported: scopeTally.reported,
        verified: scopeTally.verified,
        pending: scopeTally.pending,
        disputed: scopeTally.disputed,
        totalValidVotes: scopeTally.totalValid,
        ocrMismatchFlags: review.ocrFlags.length,
        exitSurveyResponses: surveySummary.responses,
      },
      exitSurvey: surveySummary,
      parties: partyRows,
      states: results.states
        .filter((s) => !stateCode || s.code === stateCode)
        .map((s) => ({
          code: s.code,
          name: s.name,
          zone: s.zone,
          puTotal: s.puTotal,
          reported: s.reported,
          verified: s.verified,
          pending: s.pending,
          disputed: s.disputed,
          totalValid: s.totalValid,
          leader: s.leader,
          pendingLeader: s.pendingLeader,
        })),
      disputes: review.disputes.map((d) => ({
        puCode: d.puCode,
        puName: d.puName,
        state: d.stateName,
        lga: d.lga,
        reason: d.reason,
        leadingWeight: d.leadingWeight,
        rivals: d.rivals,
      })),
      ocrFlags: review.ocrFlags.map((o) => ({
        id: o.id,
        puCode: o.puCode,
        puName: o.puName,
        state: o.stateName,
        confidence: o.confidence,
        mismatches: o.mismatches,
      })),
    }),
    [demoMode, tier, stateCode, results, submissions, pulse.scope.total, scopeTally, review, partyRows, surveySummary],
  );

  useEffect(() => {
    try {
      setGeneratedAt(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Lagos",
          dateStyle: "medium",
          timeStyle: "medium",
        }).format(new Date()) + " WAT",
      );
    } catch {
      setGeneratedAt(new Date().toISOString());
    }
    let alive = true;
    (async () => {
      try {
        const enc = new TextEncoder().encode(JSON.stringify(canonicalSnapshot));
        const buf = await crypto.subtle.digest("SHA-256", enc);
        const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (alive) setFingerprint(hex);
      } catch {
        if (alive) setFingerprint("unavailable");
      }
    })();
    return () => {
      alive = false;
    };
  }, [canonicalSnapshot]);

  const exportJson = () => {
    const payload = { ...canonicalSnapshot, generatedAt, sha256: fingerprint };
    triggerDownload(
      `werev-audit-${demoMode ? "demo" : "live"}-${tier}-${stateCode || "NG"}.json`,
      JSON.stringify(payload, null, 2),
      "application/json",
    );
    toast("JSON audit snapshot downloaded");
  };

  const exportCsv = () => {
    const header = ["State Code", "State Name", "Zone", "Total PUs", "Reported", "Verified", "Pending", "Disputed", "Valid Votes", "Leader", "Pending Leader"];
    const rows = canonicalSnapshot.states.map((s) =>
      [s.code, s.name, s.zone, s.puTotal, s.reported, s.verified, s.pending, s.disputed, s.totalValid, s.leader ?? "", s.pendingLeader ?? ""]
        .map(csvCell)
        .join(","),
    );
    const csv = [
      `# weRev Audit Snapshot (${demoMode ? "DEMO PREVIEW" : "LIVE FIRESTORE"}) · ${tier} · ${stateCode || "NATIONAL"} · SHA-256: ${fingerprint}`,
      header.map(csvCell).join(","),
      ...rows,
    ].join("\n");
    triggerDownload(`werev-audit-${demoMode ? "demo" : "live"}-${tier}-${stateCode || "NG"}.csv`, csv, "text/csv;charset=utf-8");
    toast("CSV audit snapshot downloaded");
  };

  const copyFingerprint = async () => {
    try {
      await navigator.clipboard.writeText(fingerprint);
      toast("SHA-256 fingerprint copied");
    } catch {
      toast.error("Unable to copy fingerprint");
    }
  };

  const activeTierLabel = TIERS.find((t) => t.id === tier)?.label ?? tier;
  const activeStateName = stateCode ? STATES.find((s) => s.code === stateCode)?.name ?? stateCode : "All 36 States + FCT";

  return (
    <div className="min-h-screen bg-background text-foreground print:bg-white print:text-slate-900">
      <NewsroomHeader active="audit" showSearch={false} hideOnPrint />

      <main className="mx-auto max-w-[1200px] space-y-5 px-3.5 py-5 sm:px-6 sm:py-7 print:max-w-none print:p-0">
        {/* Export Controls */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3.5 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as TierId)}
              aria-label="Election tier"
              className="h-9 rounded-md border border-input bg-background px-3 text-[12.5px] font-medium text-foreground outline-none focus:border-info"
            >
              {TIERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              aria-label="Scope state"
              className="h-9 rounded-md border border-input bg-background px-3 text-[12.5px] font-medium text-foreground outline-none focus:border-info"
            >
              <option value="">All 36 states + FCT</option>
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <FileSpreadsheet className="h-4 w-4 text-verified" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportJson}>
              <FileJson className="h-4 w-4 text-info" />
              JSON
            </Button>
          </div>
        </section>

        {/* Printable Audit Sheet */}
        <article className="space-y-6 rounded-lg border border-border bg-card p-5 sm:p-7 print:rounded-none print:border-0 print:bg-white print:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5 print:border-slate-300">
            <div>
              <p className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-info print:text-slate-600">
                <FileText className="h-3.5 w-3.5" />
                weRev · Tamper-Evident Election Audit Ledger
              </p>
              <h1 className="mt-1.5 text-[24px] font-bold tracking-tight text-foreground print:text-slate-900">
                {activeTierLabel} — {activeStateName}
              </h1>
              <p className="mt-1 text-[12.5px] text-muted-foreground print:text-slate-600">
                Generated {generatedAt} · Mode:{" "}
                <strong className={demoMode ? "text-info print:text-sky-700" : "text-emerald-300 print:text-emerald-700"}>
                  {demoMode ? "DEMO PREVIEW (Synthetic Sample Data)" : "LIVE FIRESTORE"}
                </strong>
              </p>
            </div>

            <div className="max-w-sm rounded-md border border-border bg-background/60 px-3.5 py-2.5 print:border-slate-300 print:bg-slate-50">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 print:text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  SHA-256 Fingerprint
                </p>
                <button
                  type="button"
                  onClick={() => void copyFingerprint()}
                  className="cursor-pointer text-muted-foreground hover:text-foreground print:hidden"
                  aria-label="Copy SHA-256 fingerprint"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-[10px] text-muted-foreground print:text-slate-700">{fingerprint}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-y divide-border rounded-md border border-border bg-background/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0 print:border-slate-300 print:bg-slate-50">
            {[
              ["Reported PUs", `${fmt(scopeTally.reported)} / ${fmt(scopeTally.puTotal)}`],
              ["Citizen-Verified PUs", fmt(scopeTally.verified)],
              ["Pending / Disputed", `${fmt(scopeTally.pending)} / ${fmt(scopeTally.disputed)}`],
              ["Verified Valid Votes", fmt(scopeTally.totalValid)],
            ].map(([label, val]) => (
              <div key={label} className="px-4 py-3.5">
                <p className="label-caps print:text-slate-600">{label}</p>
                <p className="mt-1 font-mono text-[19px] font-bold tabular-nums text-foreground print:text-slate-900">{val}</p>
              </div>
            ))}
          </div>

          {surveySummary.responses > 0 && (
            <div className="rounded-md border border-info/25 bg-info/[0.06] px-4 py-3 text-[12px] text-sky-100 print:border-slate-300 print:bg-slate-50 print:text-slate-700">
              <strong className="text-sky-200 print:text-slate-900">Voluntary Exit Survey:</strong>{" "}
              {fmt(surveySummary.responses)} anonymous response{surveySummary.responses === 1 ? "" : "s"} recorded (separate from verified vote tallies)
              {Object.entries(surveySummary.experience).length > 0
                ? " · Experience: " +
                  Object.entries(surveySummary.experience)
                    .map(([k, v]) => `${k} (${v})`)
                    .join(", ")
                : ""}
              .
            </div>
          )}

          {/* Party Totals */}
          <section>
            <h2 className="mb-2.5 text-[14.5px] font-bold text-foreground print:text-slate-900">Citizen-Verified Party Totals</h2>
            {partyRows.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-4 py-5 text-[13px] text-muted-foreground print:border-slate-300 print:text-slate-600">
                No Citizen-Verified votes recorded in this scope yet.
              </p>
            ) : (
              <div className="overflow-hidden rounded-md border border-border print:border-slate-300">
                <Table>
                  <TableHeader className="print:bg-slate-100">
                    <TableRow className="print:border-slate-300">
                      <TableHead className="print:text-slate-700">Party</TableHead>
                      <TableHead className="text-right print:text-slate-700">Verified Votes</TableHead>
                      <TableHead className="text-right print:text-slate-700">Vote Share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="print:divide-slate-200">
                    {partyRows.map((row) => (
                      <TableRow key={row.party} className="print:border-slate-200">
                        <TableCell className="font-semibold text-foreground print:text-slate-900">{row.party}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-foreground print:text-slate-800">{fmt(row.votes)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums text-muted-foreground print:text-slate-700">{row.share}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          {/* State Breakdown */}
          <section>
            <h2 className="mb-2.5 text-[14.5px] font-bold text-foreground print:text-slate-900">
              State-by-State Coverage &amp; Consensus Breakdown
            </h2>
            <div className="overflow-hidden rounded-md border border-border print:border-slate-300">
              <Table className="text-[12px]">
                <TableHeader className="print:bg-slate-100">
                  <TableRow className="print:border-slate-300">
                    <TableHead className="print:text-slate-700">State</TableHead>
                    <TableHead className="text-right print:text-slate-700">Total PUs</TableHead>
                    <TableHead className="text-right print:text-slate-700">Reported</TableHead>
                    <TableHead className="text-right print:text-slate-700">Verified</TableHead>
                    <TableHead className="text-right print:text-slate-700">Pending</TableHead>
                    <TableHead className="text-right print:text-slate-700">Disputed</TableHead>
                    <TableHead className="text-right print:text-slate-700">Valid Votes</TableHead>
                    <TableHead className="print:text-slate-700">Leader</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {canonicalSnapshot.states.map((s) => (
                    <TableRow key={s.code} className="print:border-slate-200">
                      <TableCell className="py-2 font-medium text-foreground print:text-slate-900">{s.name}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-muted-foreground print:text-slate-600">{fmt(s.puTotal)}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-foreground print:text-slate-800">{fmt(s.reported)}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-emerald-300 print:text-emerald-700">{fmt(s.verified)}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-amber-300 print:text-amber-700">{fmt(s.pending)}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-rose-300 print:text-rose-700">{fmt(s.disputed)}</TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums text-foreground print:text-slate-800">{fmt(s.totalValid)}</TableCell>
                      <TableCell className="py-2 font-semibold text-foreground print:text-slate-900">
                        {s.leader ?? (s.pendingLeader ? `${s.pendingLeader}*` : "—")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground print:text-slate-600">
              * Pending leader based on unverified single-witness submission(s); excluded from verified totals.
            </p>
          </section>

          {(review.disputes.length > 0 || review.ocrFlags.length > 0) && (
            <section className="grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-destructive/30 bg-destructive/[0.05] p-4 print:border-slate-300 print:bg-white">
                <h3 className="text-[13.5px] font-bold text-rose-300 print:text-slate-900">
                  Disputed Polling Units ({review.disputes.length})
                </h3>
                <ul className="mt-2 divide-y divide-border/70 text-[12px] print:divide-slate-200">
                  {review.disputes.map((d) => (
                    <li key={d.puCode} className="py-2">
                      <span className="font-semibold text-foreground print:text-slate-900">{d.puName}</span>{" "}
                      <span className="font-mono text-[10.5px] text-muted-foreground print:text-slate-600">({d.puCode})</span>
                      <p className="text-[11px] text-muted-foreground print:text-slate-600">{d.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-warning/30 bg-warning/[0.05] p-4 print:border-slate-300 print:bg-white">
                <h3 className="text-[13.5px] font-bold text-amber-300 print:text-slate-900">
                  OCR Mismatch Flags ({review.ocrFlags.length})
                </h3>
                <ul className="mt-2 divide-y divide-border/70 text-[12px] print:divide-slate-200">
                  {review.ocrFlags.map((o) => (
                    <li key={o.id} className="py-2">
                      <span className="font-semibold text-foreground print:text-slate-900">{o.puName}</span>{" "}
                      <span className="font-mono text-[10.5px] text-muted-foreground print:text-slate-600">({o.puCode})</span>
                      <p className="text-[11px] font-mono tabular-nums text-muted-foreground print:text-slate-700">
                        {o.mismatches.map((m) => `${m.party}: ${m.submitted} vs OCR ${m.ocr}`).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <footer className="border-t border-border pt-4 text-[11px] leading-relaxed text-muted-foreground print:border-slate-300 print:text-slate-600">
            <p className="font-semibold text-foreground print:text-slate-900">Disclaimer</p>
            <p className="mt-1">{results.disclaimer}</p>
          </footer>
        </article>
      </main>
    </div>
  );
}
