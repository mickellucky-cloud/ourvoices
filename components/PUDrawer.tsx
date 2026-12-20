"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { PARTY_BY_ID, TIERS, type TierId } from "@/lib/data";
import { buildClientPUDetail } from "@/lib/aggregate";
import type { PUDetail } from "@/lib/store";
import { useLiveData } from "./LiveDataProvider";
import { PartyBadge, STATUS_META, StatusChip, fmt, pct } from "./ui";
import { ShareActions } from "./ShareButtons";
import { Button } from "./ui/button";

function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 text-[12px] border-b border-border/70 last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className={"tabular-nums text-foreground " + (mono ? "font-mono text-[11px]" : "")}>{v}</span>
    </div>
  );
}

export default function PUDrawer({
  puId,
  tier,
  onClose,
  refreshKey,
}: {
  puId: string;
  tier: TierId;
  onClose: () => void;
  refreshKey: number;
}) {
  const { submissions, liteMode } = useLiveData();
  const clientDetail = useMemo(() => buildClientPUDetail(submissions, puId, tier), [submissions, puId, tier]);
  const [fallbackDetail, setFallbackDetail] = useState<PUDetail | null>(null);
  const [loadedMediaIds, setLoadedMediaIds] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (clientDetail) {
      setErr(null);
      return;
    }
    let alive = true;
    setFallbackDetail(null);
    setErr(null);
    fetch("/api/polling-units?id=" + encodeURIComponent(puId) + "&tier=" + tier, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Polling unit not found"))))
      .then((j: PUDetail) => alive && setFallbackDetail(j))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [clientDetail, puId, tier, refreshKey]);

  const d = (clientDetail ?? fallbackDetail) as PUDetail | null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tierLabel = TIERS.find((t) => t.id === tier)?.label;
  const bd = d?.breakdown;
  const bdTotal = bd ? bd.video.weight + bd.photo.weight + bd.gps.weight : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-label="Close inspector"
      />
      <aside className="sheet-in relative flex h-full w-full max-w-[440px] flex-col overflow-y-auto border-l border-border bg-card shadow-2xl scroll-glass">
        <div className="sticky top-0 z-10 border-b border-border bg-card/95 px-5 py-4 backdrop-blur-md">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="label-caps">Polling Unit · {tierLabel}</p>
              <h3 className="mt-1 truncate text-[16px] font-bold text-foreground">{d?.pu.name ?? "Loading…"}</h3>
              {d && <p className="mt-0.5 font-mono text-[11px] text-emerald-300">{d.pu.code}</p>}
            </div>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {err && <p className="p-5 text-sm text-rose-300">{err}</p>}
        {!d && !err && (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-md bg-muted" />
            ))}
          </div>
        )}
        {d && (
          <div className="space-y-5 px-5 py-5">
            <section className="rounded-md border border-border bg-background/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <StatusChip status={d.status} boxed />
                {d.winner && (
                  <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    Leader <PartyBadge id={d.winner} small />
                  </span>
                )}
              </div>
              {d.ocr.mismatched > 0 && (
                <p className="mt-2.5 text-[11.5px] font-semibold text-amber-300">
                  EC8A OCR Mismatch · {d.ocr.mismatched} report{d.ocr.mismatched === 1 ? "" : "s"}
                </p>
              )}
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">{d.reason}</p>
              <div className="mt-3">
                <div className="flex justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
                  <span className="font-sans">Quorum progress</span>
                  <span>
                    wt {d.leadingWeight}/{d.rules.quorumWeight} · {d.matchingEvidence}/{d.rules.quorumCount} proofs
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-xs bg-muted">
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: Math.min(100, (d.leadingWeight / d.rules.quorumWeight) * 100) + "%",
                      backgroundColor: STATUS_META[d.status].hex,
                    }}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-md border border-border bg-background/50 p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="label-caps">Share Card</p>
                <a
                  href={"/share/pu/" + d.pu.code.replace(/\//g, "-") + "?tier=" + tier}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-info underline-offset-4 hover:underline"
                >
                  Proof page ↗
                </a>
              </div>
              <ShareActions scope="pu" id={d.pu.code} tier={tier} title={d.pu.name + " · " + d.pu.code} dense />
            </section>

            <section className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-background/50">
              {[
                { v: d.matchingEvidence, k: "Matching", c: "text-emerald-300" },
                { v: d.overruledUnsupported, k: "Overruled", c: "text-muted-foreground" },
                { v: d.totalSubmissions, k: "Reports", c: "text-foreground" },
              ].map((x) => (
                <div key={x.k} className="p-3 text-center">
                  <p className={"font-mono text-[19px] font-bold tabular-nums " + x.c}>{x.v}</p>
                  <p className="text-[10.5px] text-muted-foreground">{x.k}</p>
                </div>
              ))}
            </section>

            <section className="rounded-md border border-border bg-background/50 p-4">
              <p className="label-caps mb-1.5">Location hierarchy</p>
              <Row k="State" v={d.pu.stateName + " · " + d.pu.zone} />
              <Row k="LGA" v={d.pu.lga.name + " · " + d.pu.lga.code} />
              <Row k="Ward / RA" v={d.pu.ward.name + " · " + d.pu.ward.code} />
              <Row k="INEC code" v={d.pu.code} mono />
              <Row
                k="Coordinates"
                v={d.pu.lat != null && d.pu.lng != null ? d.pu.lat.toFixed(5) + ", " + d.pu.lng.toFixed(5) : "Not published"}
                mono
              />
              <Row k="INEC CVR id" v={d.pu.inecId} mono />
              {d.race && <Row k="Race" v={d.race} />}
            </section>

            {bd && (
              <section className="rounded-md border border-border bg-background/50 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="label-caps">Evidence weight</p>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{bdTotal} pts</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-xs bg-muted">
                  <div className="bg-verified" style={{ width: pct(bd.video.weight, bdTotal) }} />
                  <div className="bg-teal-400" style={{ width: pct(bd.photo.weight, bdTotal) }} />
                  <div className="bg-info" style={{ width: pct(bd.gps.weight, bdTotal) }} />
                </div>
                <div className="mt-3 space-y-1.5 text-[12px]">
                  {[
                    { k: "10s announcement video", w: "+45", c: "bg-verified", x: bd.video },
                    { k: "Form EC8A photo", w: "+40", c: "bg-teal-400", x: bd.photo },
                    { k: "GPS proximity", w: "+15", c: "bg-info", x: bd.gps },
                  ].map((r) => (
                    <div key={r.k} className="flex items-center gap-2">
                      <span className={"h-2 w-2 rounded-xs " + r.c} />
                      <span className="flex-1 text-foreground/90">
                        {r.k} <span className="text-muted-foreground">({r.w})</span>
                      </span>
                      <span className="font-mono tabular-nums text-muted-foreground">{r.x.count}×</span>
                      <span className="w-10 text-right font-mono font-semibold tabular-nums text-foreground">{r.x.weight}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-md border border-border bg-background/50 p-4">
              <p className="label-caps mb-3">Announced manual count</p>
              {d.votes ? (
                <>
                  <div className="space-y-2.5">
                    {Object.keys(d.votes ?? {})
                      .sort((a, b) => (d.votes?.[b] ?? 0) - (d.votes?.[a] ?? 0))
                      .map((pid) => {
                        const v = d.votes?.[pid] ?? 0;
                        const p = PARTY_BY_ID[pid] ?? { acronym: pid, color: "#64748b" };
                        return (
                          <div key={pid}>
                            <div className="flex items-center justify-between text-[12px]">
                              <PartyBadge id={pid} small />
                              <span className="font-mono tabular-nums text-foreground">
                                {fmt(v)} <span className="text-muted-foreground">{pct(v, d.valid ?? 0)}</span>
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-xs bg-muted">
                              <div className="h-full" style={{ width: pct(v, d.valid ?? 0), backgroundColor: p.color }} />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                  <div className="mt-3 grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-muted/40 text-center">
                    {[
                      ["Accredited", d.accredited],
                      ["Valid", d.valid],
                      ["Rejected", d.rejected],
                    ].map(([k, v]) => (
                      <div key={k as string} className="py-2">
                        <p className="font-mono text-[13.5px] font-semibold tabular-nums text-foreground">{fmt((v as number) ?? 0)}</p>
                        <p className="text-[10px] text-muted-foreground">{k as string}</p>
                      </div>
                    ))}
                  </div>
                  {d.status !== "verified" && (
                    <p className="mt-2 text-[11px] text-amber-300">Provisional leading cluster — excluded from verified tallies.</p>
                  )}
                </>
              ) : (
                <p className="text-[12.5px] text-muted-foreground">No evidence-backed count yet.</p>
              )}
            </section>

            {d.ocr.flags.length > 0 && (
              <section className="rounded-md border border-warning/35 bg-warning/[0.08] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="label-caps !text-amber-300">EC8A OCR Mismatch</p>
                  <span className="font-mono text-[10.5px] tabular-nums text-amber-200/80">
                    {d.ocr.mismatched} of {d.ocr.autoRead}
                  </span>
                </div>
                {d.ocr.flags.map((f) => (
                  <div key={f.submissionId} className="mb-2 overflow-hidden rounded-md border border-border bg-background/60 last:mb-0">
                    <div className="grid grid-cols-4 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>Party</span>
                      <span className="text-right">Typed</span>
                      <span className="text-right">OCR</span>
                      <span className="text-right">Δ</span>
                    </div>
                    {f.items.map((m) => (
                      <div key={m.party} className="grid grid-cols-4 items-center border-t border-border/70 px-3 py-1.5 font-mono text-[11.5px] tabular-nums">
                        <PartyBadge id={m.party} small />
                        <span className="text-right text-foreground">{fmt(m.submitted)}</span>
                        <span className="text-right text-amber-200">{fmt(m.ocr)}</span>
                        <span className="text-right font-semibold text-amber-300">
                          {m.submitted - m.ocr > 0 ? "+" : ""}
                          {fmt(m.submitted - m.ocr)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {d.rivals.length > 0 && (
              <section className="rounded-md border border-destructive/35 bg-destructive/10 p-4">
                <p className="label-caps mb-2 !text-rose-300">Conflicting evidence clusters</p>
                {d.rivals.slice(0, 3).map((r, i) => (
                  <p key={i} className="mb-1.5 font-mono text-[11px] leading-relaxed tabular-nums text-rose-100">
                    {r.evidenceCount} proofs · wt {r.weight} — {Object.entries(r.votes).map(([k, v]) => `${k} ${fmt(v)}`).join(" · ")}
                  </p>
                ))}
              </section>
            )}

            <section>
              <div className="mb-2 flex items-center justify-between">
                <p className="label-caps">Media evidence</p>
                <Link
                  href={"/miniapp?pu=" + encodeURIComponent(d.pu.code)}
                  className="text-[11.5px] font-semibold text-info underline-offset-4 hover:underline"
                >
                  {d.totalSubmissions > 0 ? "Corroborate PU →" : "Report PU →"}
                </Link>
              </div>
              {d.evidence.length === 0 && (
                <p className="text-[12.5px] text-muted-foreground">No media evidence yet.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                {d.evidence.map((e) => (
                  <div
                    key={e.id}
                    className={"overflow-hidden rounded-md border bg-background/50 " + (e.matchesConsensus ? "border-verified/30" : "border-destructive/40")}
                  >
                    <div className="relative flex aspect-video items-center justify-center bg-muted">
                      {liteMode && !loadedMediaIds[e.id] && (e.videoThumb || e.photoThumb) ? (
                        <button
                          type="button"
                          onClick={() => setLoadedMediaIds((prev) => ({ ...prev, [e.id]: true }))}
                          className="absolute inset-0 flex cursor-pointer items-center justify-center px-2 text-center text-[10.5px] font-semibold text-info hover:bg-accent/50"
                        >
                          Tap to load
                        </button>
                      ) : e.videoThumb || e.photoThumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={(e.videoThumb ?? e.photoThumb) as string} alt="Citizen evidence" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="text-lg text-muted-foreground">{e.hasVideo ? "▶" : "▤"}</span>
                      )}
                      {e.hasVideo && (
                        <span className="absolute bottom-1 right-1 rounded-xs bg-black/75 px-1.5 py-0.5 font-mono text-[9.5px] tabular-nums text-white">
                          0:{String(Math.round(e.videoSeconds ?? 10)).padStart(2, "0")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                      <span>
                        {[e.hasVideo ? "VID" : null, e.hasPhoto ? "EC8A" : null, e.gpsMatch ? "GPS" : null, e.ocrMismatch ? "OCR≠" : null]
                          .filter(Boolean)
                          .join("·")}
                      </span>
                      {(e.photoUrl || e.videoUrl) && (
                        <a href={(e.videoUrl ?? e.photoUrl) as string} target="_blank" rel="noreferrer" className="text-info hover:underline">
                          full↗
                        </a>
                      )}
                      <span className="ml-auto font-semibold tabular-nums text-foreground">{e.weight}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
