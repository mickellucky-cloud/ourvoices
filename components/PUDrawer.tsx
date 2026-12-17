"use client";

import { useEffect, useState } from "react";
import { PARTY_BY_ID, TIERS, type TierId } from "@/lib/data";
import type { PUDetail } from "@/lib/store";
import { PartyBadge, STATUS_META, StatusChip, fmt, pct } from "./ui";
import { ShareActions } from "./ShareButtons";

function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-xs hairline-b last:border-0">
      <span className="text-slate-500">{k}</span>
      <span className={"tabular-nums text-slate-200 " + (mono ? "font-mono text-[11px]" : "")}>{v}</span>
    </div>
  );
}

export default function PUDrawer({ puId, tier, onClose, refreshKey }: { puId: string; tier: TierId; onClose: () => void; refreshKey: number }) {
  const [d, setD] = useState<PUDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/polling-units?id=" + encodeURIComponent(puId) + "&tier=" + tier, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Polling unit not found"))))
      .then((j: PUDetail) => alive && setD(j))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [puId, tier, refreshKey]);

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
      <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-label="Close inspector" />
      <aside className="sheet-in relative flex h-full w-full max-w-[440px] flex-col overflow-y-auto bg-[#0b0f14]/95 backdrop-blur-xl" style={{ borderLeft: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="sticky top-0 z-10 glass px-5 py-4" style={{ borderWidth: "0 0 1px 0" }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="label-caps">Polling Unit Intelligence · {tierLabel}</p>
              <h3 className="mt-1 truncate text-[17px] font-semibold text-white">{d?.pu.name ?? "Loading…"}</h3>
              {d && <p className="mt-0.5 font-mono text-[11px] text-emerald-300/90">{d.pu.code}</p>}
            </div>
            <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-slate-300 hover:bg-white/[0.14]" aria-label="Close">
              ✕
            </button>
          </div>
        </div>

        {err && <p className="p-5 text-sm text-rose-400">{err}</p>}
        {!d && !err && (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/[0.04]" />)}
          </div>
        )}
        {d && (
          <div className="space-y-4 px-5 py-5">
            <section className="rounded-2xl hairline bg-white/[0.02] p-4">
              <div className="flex items-center justify-between">
                <StatusChip status={d.status} />
                {d.winner && (
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    PU winner <PartyBadge id={d.winner} small />
                  </span>
                )}
              </div>
              {d.ocr.mismatched > 0 && (
                <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/12 px-2.5 py-1 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/35">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />EC8A OCR Mismatch Flag · {d.ocr.mismatched} report{d.ocr.mismatched === 1 ? "" : "s"}
                </span>
              )}
              <p className="mt-2.5 text-[13px] leading-relaxed text-slate-300">{d.reason}</p>
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Quorum progress</span>
                  <span className="tabular-nums">
                    weight {d.leadingWeight}/{d.rules.quorumWeight} · proofs {d.matchingEvidence}/{d.rules.quorumCount}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: Math.min(100, (d.leadingWeight / d.rules.quorumWeight) * 100) + "%", backgroundColor: STATUS_META[d.status].hex }} />
                </div>
              </div>
            </section>

            <section className="rounded-2xl hairline bg-white/[0.02] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="label-caps">Share Card · tamper-evident</p>
                <a href={"/share/pu/" + d.pu.code.replace(/\//g, "-") + "?tier=" + tier} target="_blank" rel="noreferrer" className="text-[11px] text-slate-400 underline decoration-dotted hover:text-white">Proof page ↗</a>
              </div>
              <ShareActions scope="pu" id={d.pu.code} tier={tier} title={d.pu.name + " · " + d.pu.code} dense />
            </section>

            <section className="grid grid-cols-3 gap-2">
              {[
                { v: d.matchingEvidence, k: "Matching proofs", c: "text-emerald-300" },
                { v: d.overruledUnsupported, k: "Overruled claims", c: "text-slate-300" },
                { v: d.totalSubmissions, k: "Total reports", c: "text-white" },
              ].map((x) => (
                <div key={x.k} className="rounded-xl hairline bg-white/[0.02] p-2.5">
                  <p className={"text-xl font-semibold tabular-nums " + x.c}>{x.v}</p>
                  <p className="text-[10px] text-slate-500">{x.k}</p>
                </div>
              ))}
            </section>

            <section className="rounded-2xl hairline bg-white/[0.02] p-4">
              <p className="label-caps mb-2">Location hierarchy</p>
              <Row k="State" v={d.pu.stateName + " · " + d.pu.zone} />
              <Row k="LGA" v={d.pu.lga.name + " · " + d.pu.lga.code} />
              <Row k="Ward / RA" v={d.pu.ward.name + " · " + d.pu.ward.code} />
              <Row k="INEC delimitation code" v={d.pu.code} mono />
              <Row k="Coordinates" v={d.pu.lat != null && d.pu.lng != null ? d.pu.lat.toFixed(5) + ", " + d.pu.lng.toFixed(5) : "Not published"} mono />
              <Row k="INEC CVR PU id" v={d.pu.inecId} mono />
              {d.race && <Row k="Race" v={d.race} />}
            </section>

            {bd && (
              <section className="rounded-2xl hairline bg-white/[0.02] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="label-caps">Evidence weight breakdown</p>
                  <span className="text-[11px] tabular-nums text-slate-400">{bdTotal} pts</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="bg-emerald-400" style={{ width: pct(bd.video.weight, bdTotal) }} />
                  <div className="bg-teal-300" style={{ width: pct(bd.photo.weight, bdTotal) }} />
                  <div className="bg-sky-400" style={{ width: pct(bd.gps.weight, bdTotal) }} />
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  {[
                    { k: "10s announcement video", w: "+45", c: "bg-emerald-400", x: bd.video },
                    { k: "Form EC8A photo", w: "+40", c: "bg-teal-300", x: bd.photo },
                    { k: "GPS proximity", w: "+15", c: "bg-sky-400", x: bd.gps },
                  ].map((r) => (
                    <div key={r.k} className="flex items-center gap-2">
                      <span className={"h-2 w-2 rounded-sm " + r.c} />
                      <span className="flex-1 text-slate-300">{r.k} <span className="text-slate-500">({r.w})</span></span>
                      <span className="tabular-nums text-slate-400">{r.x.count}×</span>
                      <span className="w-12 text-right tabular-nums text-white">{r.x.weight}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-2xl hairline bg-white/[0.02] p-4">
              <p className="label-caps mb-3">Announced manual count</p>
              {d.votes ? (
                <>
                  <div className="space-y-2.5">
                    {Object.keys(d.votes ?? {}).sort((a, b) => (d.votes?.[b] ?? 0) - (d.votes?.[a] ?? 0)).map((pid) => {
                      const v = d.votes?.[pid] ?? 0;
                      const p = PARTY_BY_ID[pid] ?? { acronym: pid, color: "#64748b" };
                      return (
                        <div key={pid}>
                          <div className="flex items-center justify-between text-xs">
                            <PartyBadge id={pid} small />
                            <span className="tabular-nums text-slate-200">{fmt(v)} <span className="text-slate-500">{pct(v, d.valid ?? 0)}</span></span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                            <div className="h-full rounded-full" style={{ width: pct(v, d.valid ?? 0), backgroundColor: p.color }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[["Accredited", d.accredited], ["Valid", d.valid], ["Rejected", d.rejected]].map(([k, v]) => (
                      <div key={k as string} className="rounded-lg bg-white/[0.03] py-2">
                        <p className="text-sm font-semibold tabular-nums text-white">{fmt((v as number) ?? 0)}</p>
                        <p className="text-[10px] text-slate-500">{k as string}</p>
                      </div>
                    ))}
                  </div>
                  {d.status !== "verified" && <p className="mt-2 text-[11px] text-amber-300/80">Provisional leading cluster — not yet added to tallies.</p>}
                </>
              ) : (
                <p className="text-sm text-slate-500">No evidence-backed count yet.</p>
              )}
            </section>

            {d.ocr.autoRead > 0 && d.ocr.mismatched === 0 && (
              <section className="flex items-center gap-2 rounded-2xl bg-emerald-500/[0.06] px-4 py-3 text-[12px] text-emerald-200 ring-1 ring-emerald-400/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Form EC8A OCR auto-read matched the typed counts on {d.ocr.autoRead} report{d.ocr.autoRead === 1 ? "" : "s"}.
              </section>
            )}

            {d.ocr.flags.length > 0 && (
              <section className="rounded-2xl bg-amber-400/[0.06] p-4 ring-1 ring-amber-400/30">
                <div className="mb-2 flex items-center justify-between">
                  <p className="label-caps !text-amber-300">EC8A OCR Mismatch Flag</p>
                  <span className="text-[10.5px] tabular-nums text-amber-200/70">{d.ocr.mismatched} of {d.ocr.autoRead} auto-read</span>
                </div>
                <p className="mb-3 text-[11.5px] leading-relaxed text-amber-100/80">The numbers read from the uploaded Form EC8A photo differ from what the citizen typed. Compare against the sheet before trusting this report.</p>
                {d.ocr.flags.map((f) => (
                  <div key={f.submissionId} className="mb-2 overflow-hidden rounded-xl bg-black/20 ring-1 ring-white/[0.06] last:mb-0">
                    <div className="grid grid-cols-4 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <span>Party</span><span className="text-right">Typed</span><span className="text-right">EC8A OCR</span><span className="text-right">Δ</span>
                    </div>
                    {f.items.map((m) => (
                      <div key={m.party} className="grid grid-cols-4 items-center px-3 py-1.5 text-[12px] tabular-nums hairline-t">
                        <PartyBadge id={m.party} small />
                        <span className="text-right text-white">{fmt(m.submitted)}</span>
                        <span className="text-right text-amber-200">{fmt(m.ocr)}</span>
                        <span className="text-right font-semibold text-amber-300">{m.submitted - m.ocr > 0 ? "+" : ""}{fmt(m.submitted - m.ocr)}</span>
                      </div>
                    ))}
                    <p className="px-3 py-1.5 font-mono text-[9.5px] text-slate-500 hairline-t">{f.submissionId}{f.confidence != null ? " · OCR confidence " + f.confidence + "%" : ""}</p>
                  </div>
                ))}
              </section>
            )}

            {d.rivals.length > 0 && (
              <section className="rounded-2xl p-4 ring-1 ring-rose-500/25 bg-rose-500/[0.06]">
                <p className="label-caps mb-2 !text-rose-300">Conflicting evidence clusters</p>
                {d.rivals.slice(0, 3).map((r, i) => (
                  <p key={i} className="mb-1.5 text-[11px] leading-relaxed tabular-nums text-rose-200/90">
                    {r.evidenceCount} proofs · weight {r.weight} — {Object.entries(r.votes).map(([k, v]) => k + " " + fmt(v)).join(" · ")}
                  </p>
                ))}
              </section>
            )}

            <section>
              <p className="label-caps mb-2">Media evidence</p>
              {d.evidence.length === 0 && <p className="text-sm text-slate-500">No media evidence yet — awaiting citizen uploads via @Ourvotesmustcount_bot.</p>}
              <div className="grid grid-cols-2 gap-2">
                {d.evidence.map((e) => (
                  <div key={e.id} className={"overflow-hidden rounded-xl bg-white/[0.02] ring-1 " + (e.matchesConsensus ? "ring-emerald-400/25" : "ring-rose-500/30")}>
                    <div className="relative flex aspect-video items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#1f2937,#05070a)]">
                      {e.videoThumb || e.photoThumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={(e.videoThumb ?? e.photoThumb) as string} alt="Citizen evidence" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="text-xl text-white/40">{e.hasVideo ? "▶" : "▤"}</span>
                      )}
                      {e.hasVideo && <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] tabular-nums text-white">▶ 0:{String(Math.round(e.videoSeconds ?? 10)).padStart(2, "0")}</span>}
                      {e.telegramVerified && <span className="absolute left-1.5 top-1.5 rounded bg-sky-500/20 px-1 text-[9px] font-semibold tracking-wider text-sky-200 backdrop-blur">TG ✓</span>}
                    </div>
                    <div className="flex items-center gap-1 px-2 py-1.5 text-[10px] text-slate-400">
                      {e.hasVideo && <span className="rounded bg-emerald-400/10 px-1 text-emerald-300">VID</span>}
                      {e.hasPhoto && <span className="rounded bg-teal-300/10 px-1 text-teal-200">EC8A</span>}
                      {e.gpsMatch && <span className="rounded bg-sky-400/10 px-1 text-sky-300">GPS</span>}
                      {e.ocrMismatch && <span className="rounded bg-amber-400/15 px-1 text-amber-300">OCR≠</span>}
                      {(e.photoUrl || e.videoUrl) && <a href={(e.videoUrl ?? e.photoUrl) as string} target="_blank" rel="noreferrer" className="rounded bg-white/[0.06] px-1 text-slate-200 hover:text-white">full ↗</a>}
                      <span className="ml-auto font-semibold tabular-nums text-white">{e.weight}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-slate-600">Thumbnails of citizen uploads · full-resolution 10 s videos and Form EC8A photos are content-addressed (SHA-256) in Vercel Blob.</p>
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
