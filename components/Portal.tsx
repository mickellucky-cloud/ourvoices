"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, type TierId, type Zone } from "@/lib/data";
import type { ResultsPayload, Tally } from "@/lib/store";
import NigeriaMap, { ZoneLegend, type MapMode } from "./NigeriaMap";
import PUDrawer from "./PUDrawer";
import { Avatar, PartyBadge, StatusChip, fmt, pct } from "./ui";

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s ago";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m ago" : Math.round(m / 60) + "h ago";
}

function TallyBars({ t }: { t: Tally }) {
  const sorted = [...PARTIES].sort((a, b) => t.votes[b.id] - t.votes[a.id]);
  return (
    <div className="space-y-2.5">
      {sorted.map((p, i) => (
        <div key={p.id}>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2">
              <PartyBadge id={p.id} small />
              <span className="font-medium text-slate-700">{p.name}</span>
              {i === 0 && t.totalValid > 0 && <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-bold text-emerald-700">LEADING</span>}
            </span>
            <span className="tabular-nums">
              <b>{fmt(t.votes[p.id])}</b> <span className="text-xs text-slate-400">{pct(t.votes[p.id], t.totalValid)}</span>
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: pct(t.votes[p.id], t.totalValid), backgroundColor: p.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={"text-xl font-extrabold tabular-nums " + (tone ?? "")}>{value}</p>
      {sub && <p className="text-[10px] text-slate-400">{sub}</p>}
    </div>
  );
}

export default function Portal() {
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [mode, setMode] = useState<MapMode>("leader");
  const [zone, setZone] = useState<Zone | null>(null);
  const [pu, setPu] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/results?tier=" + tier + (stateCode ? "&state=" + stateCode : ""), { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData((await r.json()) as ResultsPayload);
      setError(false);
    } catch {
      setError(true);
    }
  }, [tier, stateCode]);

  useEffect(() => {
    load();
    const id = setInterval(() => {
      load();
      setTick((t) => t + 1);
    }, 5000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const n = data?.national;
  const sel = data?.selectedState;
  const scopeTally = sel?.tally ?? n;
  const tierInfo = TIERS.find((t) => t.id === tier)!;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <header className="sticky top-0 z-30 -mx-4 mb-4 border-b border-slate-200/70 bg-[#f6f8f7]/90 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#008751] text-lg font-black text-white">OV</div>
            <div>
              <h1 className="text-lg font-extrabold leading-tight">OurVoice <span className="font-semibold text-slate-400">· Citizen Election Monitor</span></h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-200">Unofficial Citizen-Monitored Results</span>
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-200">Illustrative Demo Data</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={"live-dot h-2 w-2 rounded-full " + (error ? "bg-rose-500" : "bg-emerald-500")} />
              {error ? "Reconnecting…" : data ? "Live · updated " + ago(data.updatedAt, now) : "Connecting…"}
            </span>
            <Link href="/miniapp" className="rounded-xl bg-[#229ED9] px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:brightness-110">
              ✈ Open Reporter Mini App
            </Link>
          </div>
        </div>
        <nav className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          {TIERS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTier(t.id)}
              className={"shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition " + (tier === t.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50")}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {n && (
        <section className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="PUs reporting" value={pct(n.reported, n.puTotal)} sub={fmt(n.reported) + " of " + fmt(n.puTotal) + " demo PUs"} />
          <Stat label="Citizen-Verified" value={fmt(n.verified)} tone="text-emerald-600" sub="counted in tally" />
          <Stat label="Pending Quorum" value={fmt(n.pending)} tone="text-amber-600" sub="awaiting evidence" />
          <Stat label="Disputed" value={fmt(n.disputed)} tone="text-rose-600" sub="conflicting proof" />
          <Stat label="Verified valid votes" value={fmt(n.totalValid)} />
          <Stat label="Live citizen uploads" value={fmt(data?.liveSubmissions ?? 0)} tone="text-sky-600" sub="since server start" />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="rounded-3xl bg-white p-4 ring-1 ring-slate-100 lg:col-span-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold">Nigeria · {tierInfo.label}</h2>
              <p className="text-xs text-slate-500">36 states + FCT, tile map by geopolitical zone. Tap a state to drill down.</p>
            </div>
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(["leader", "coverage"] as MapMode[]).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={"rounded-lg px-3 py-1.5 " + (mode === m ? "bg-white shadow-sm" : "text-slate-500")}>
                  {m === "leader" ? "Leading party" : "Reporting heatmap"}
                </button>
              ))}
            </div>
          </div>
          <ZoneLegend zone={zone} onZone={setZone} />
          <div className="mt-3">
            {data ? (
              <NigeriaMap states={data.states} selected={stateCode} onSelect={(c) => setStateCode(c === stateCode ? null : c)} mode={mode} zone={zone} />
            ) : (
              <div className="aspect-[8/7] animate-pulse rounded-2xl bg-slate-100" />
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            {mode === "leader" ? (
              PARTIES.map((p) => (
                <span key={p.id} className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded" style={{ backgroundColor: p.color }} />
                  {p.short}
                </span>
              ))
            ) : (
              <span className="flex items-center gap-2">
                0%
                <span className="h-2.5 w-28 rounded" style={{ background: "linear-gradient(90deg, #00875120, #008751)" }} />
                100% of PUs reporting
              </span>
            )}
            <span className="ml-auto">Shade intensity = {mode === "leader" ? "leader's vote share" : "reporting coverage"}</span>
          </div>
        </section>

        <section className="rounded-3xl bg-white p-4 ring-1 ring-slate-100 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Live running tally</p>
              <h2 className="font-bold">{sel ? sel.name + " · " + sel.zone : "National"} — {tierInfo.label}</h2>
            </div>
            {sel && (
              <button onClick={() => setStateCode(null)} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold">
                ← National
              </button>
            )}
          </div>
          {scopeTally ? (
            <>
              <TallyBars t={scopeTally} />
              <p className="mt-3 text-[11px] text-slate-500">
                Only <b>Citizen-Verified</b> polling units are counted · {fmt(scopeTally.verified)} of {fmt(scopeTally.puTotal)} PUs verified.
              </p>
            </>
          ) : (
            <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
          )}
        </section>
      </div>

      <section className="mt-4 rounded-3xl bg-white p-4 ring-1 ring-slate-100">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">Candidates · {tierInfo.label}</h2>
          <span className="text-[11px] text-slate-400">{data?.candidates[0]?.constituency}</span>
        </div>
        <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible">
          {data?.candidates.map((c) => {
            const v = scopeTally?.votes[c.partyId] ?? 0;
            return (
              <article key={c.id} className="w-60 shrink-0 rounded-2xl p-3 ring-1 ring-slate-100 sm:w-auto">
                <div className="flex items-center gap-3">
                  <Avatar partyId={c.partyId} label={c.name} />
                  <div className="min-w-0">
                    <PartyBadge id={c.partyId} small />
                    <p className="mt-1 truncate text-sm font-bold">{c.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{PARTY_BY_ID[c.partyId].name}</p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-slate-500">{c.bio}</p>
                <p className="mt-2 text-sm">
                  <b className="tabular-nums">{fmt(v)}</b> <span className="text-xs text-slate-400">votes · {pct(v, scopeTally?.totalValid ?? 0)}</span>
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {sel && (
        <section className="mt-4 rounded-3xl bg-white p-4 ring-1 ring-slate-100">
          <h2 className="font-bold">{sel.name}: LGAs, wards &amp; polling units</h2>
          <p className="mb-3 text-xs text-slate-500">Tap any polling unit to open its evidence drawer.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {sel.lgas.map((l) => (
              <div key={l.id} className="rounded-2xl bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{l.name}</h3>
                  <span className="text-[11px] text-slate-500">
                    Leading: <PartyBadge id={l.tally.leader} small /> · {pct(l.tally.reported, l.tally.puTotal)} reporting
                  </span>
                </div>
                {l.wards.map((w) => (
                  <div key={w.id} className="mt-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{w.name}</p>
                    <div className="mt-1 space-y-1.5">
                      {w.pus.map((p) => (
                        <button key={p.id} onClick={() => setPu(p.id)} className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left ring-1 ring-slate-100 hover:ring-slate-300">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">{p.name}</span>
                            <span className="text-[10px] text-slate-400">{p.code} · {p.submissions} reports</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <PartyBadge id={p.winner} small />
                            <StatusChip status={p.status} small />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-slate-900 p-5 text-slate-100">
          <h2 className="font-bold">How citizen consensus works</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            <li>• Evidence weights: 10-second announcement video <b>+45</b>, Form EC8A / result sheet photo <b>+40</b>, GPS proximity <b>+15</b>.</li>
            <li>• No single upload can lock a polling unit: it needs <b>{data?.rules.quorumCount ?? 3}+</b> matching evidence-backed reports with combined weight ≥ <b>{data?.rules.quorumWeight ?? 200}</b>.</li>
            <li>• Unsupported text-only claims never overwrite verified proof. Conflicting high-evidence reports mark a PU <b>Disputed</b>.</li>
            <li>• One report per citizen per polling unit per election tier; duplicate media earns no weight.</li>
          </ul>
        </div>
        <div className="rounded-3xl bg-amber-50 p-5 text-amber-900 ring-1 ring-amber-200">
          <h2 className="font-bold">Disclaimer</h2>
          <p className="mt-2 text-sm">{data?.disclaimer}</p>
          <p className="mt-2 text-sm">{data?.demoNotice}</p>
        </div>
      </section>

      {pu && <PUDrawer puId={pu} tier={tier} onClose={() => setPu(null)} refreshKey={tick} />}
    </div>
  );
}
