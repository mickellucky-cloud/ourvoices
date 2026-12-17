"use client";

import { useEffect, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, type TierId } from "@/lib/data";
import type { PUDetail } from "@/lib/store";
import { PartyBadge, StatusChip, fmt, pct } from "./ui";

export default function PUDrawer({ puId, tier, onClose, refreshKey }: { puId: string; tier: TierId; onClose: () => void; refreshKey: number }) {
  const [d, setD] = useState<PUDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/polling-units?id=" + encodeURIComponent(puId) + "&tier=" + tier, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Not found"))))
      .then((j: PUDetail) => alive && setD(j))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [puId, tier, refreshKey]);

  const tierLabel = TIERS.find((t) => t.id === tier)?.label;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} aria-label="Close" />
      <aside className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Polling Unit Evidence · {tierLabel}</p>
            <h3 className="mt-0.5 text-lg font-bold leading-tight">{d?.pu.name ?? "Loading…"}</h3>
            {d && (
              <p className="text-xs text-slate-500">
                {d.pu.code} · {d.pu.ward}, {d.pu.lga}, {d.pu.stateName}
              </p>
            )}
          </div>
          <button onClick={onClose} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600">✕</button>
        </div>

        {err && <p className="p-5 text-sm text-rose-600">{err}</p>}
        {d && (
          <div className="space-y-5 px-5 py-5">
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <StatusChip status={d.status} />
                {d.winner && (
                  <span className="text-xs text-slate-500">
                    PU winner: <PartyBadge id={d.winner} small />
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-600">{d.reason}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white p-2 ring-1 ring-slate-100">
                  <p className="text-lg font-bold text-emerald-600">{d.matchingEvidence}</p>
                  <p className="text-[10px] leading-tight text-slate-500">matching evidence-backed</p>
                </div>
                <div className="rounded-xl bg-white p-2 ring-1 ring-slate-100">
                  <p className="text-lg font-bold text-slate-500">{d.overruledUnsupported}</p>
                  <p className="text-[10px] leading-tight text-slate-500">unsupported claims overruled</p>
                </div>
                <div className="rounded-xl bg-white p-2 ring-1 ring-slate-100">
                  <p className="text-lg font-bold">{d.totalSubmissions}</p>
                  <p className="text-[10px] leading-tight text-slate-500">total citizen reports</p>
                </div>
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Quorum weight</span>
                  <span>
                    {d.leadingWeight}/{d.rules.quorumWeight} · {d.matchingEvidence}/{d.rules.quorumCount} reports
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: Math.min(100, (d.leadingWeight / d.rules.quorumWeight) * 100) + "%" }} />
                </div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-bold">Manual count (as announced at the PU)</h4>
              {d.votes ? (
                <div className="space-y-2">
                  {PARTIES.map((p) => {
                    const v = d.votes?.[p.id] ?? 0;
                    return (
                      <div key={p.id} className="flex items-center gap-2">
                        <PartyBadge id={p.id} small />
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full" style={{ width: pct(v, d.valid ?? 0), backgroundColor: p.color }} />
                        </div>
                        <span className="w-14 text-right text-sm font-semibold tabular-nums">{fmt(v)}</span>
                      </div>
                    );
                  })}
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-slate-50 p-2"><b>{fmt(d.accredited ?? 0)}</b><br />Accredited</div>
                    <div className="rounded-lg bg-slate-50 p-2"><b>{fmt(d.valid ?? 0)}</b><br />Valid</div>
                    <div className="rounded-lg bg-slate-50 p-2"><b>{fmt(d.rejected ?? 0)}</b><br />Rejected</div>
                  </div>
                  {d.status !== "verified" && <p className="text-[11px] text-amber-600">Provisional: leading evidence cluster, not yet counted in the tally.</p>}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No evidence-backed count yet.</p>
              )}
            </div>

            {d.rivals.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-bold">Conflicting evidence-backed counts</h4>
                {d.rivals.slice(0, 3).map((r, i) => (
                  <div key={i} className="mb-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                    {r.evidenceCount} report(s), weight {r.weight}:{" "}
                    {PARTIES.map((p) => PARTY_BY_ID[p.id].short + " " + fmt(r.votes[p.id] ?? 0)).join(" · ")}
                  </div>
                ))}
              </div>
            )}

            <div>
              <h4 className="mb-2 text-sm font-bold">Photo &amp; 10-second announcement proof</h4>
              {d.evidence.length === 0 && <p className="text-sm text-slate-500">No media evidence yet.</p>}
              <div className="grid grid-cols-2 gap-2">
                {d.evidence.map((e) => (
                  <div key={e.id} className={"overflow-hidden rounded-xl ring-1 " + (e.matchesConsensus ? "ring-emerald-200" : "ring-rose-200")}>
                    <div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-white">
                      {e.videoThumb || e.photoThumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={(e.videoThumb ?? e.photoThumb) as string} alt="Citizen evidence" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="text-2xl opacity-60">{e.hasVideo ? "▶" : "🧾"}</span>
                      )}
                      {e.hasVideo && <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[10px]">▶ {e.videoSeconds ?? 10}s</span>}
                      {e.seeded && <span className="absolute left-1 top-1 rounded bg-white/80 px-1 text-[9px] font-semibold text-slate-700">DEMO</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 p-2 text-[10px] text-slate-600">
                      {e.hasVideo && <span className="rounded bg-slate-100 px-1">Video +45</span>}
                      {e.hasPhoto && <span className="rounded bg-slate-100 px-1">EC8A +40</span>}
                      {e.gpsMatch && <span className="rounded bg-slate-100 px-1">GPS +15</span>}
                      <span className="ml-auto font-bold">{e.weight}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400">Demo previews: full-resolution media storage (e.g. Vercel Blob) plugs into the store module.</p>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
