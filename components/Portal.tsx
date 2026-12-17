"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, type TierId, type Zone } from "@/lib/data";
import type { Candidate, ResultsPayload, SurveySummary, Tally } from "@/lib/store";
import NigeriaMap, { ZoneFilter, type MapMode } from "./NigeriaMap";
import PUDrawer from "./PUDrawer";
import { Avatar, Emblem, PartyBadge, Segmented, StatusChip, fmt, pct } from "./ui";

type Payload = ResultsPayload & { survey: SurveySummary };

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m" : Math.round(m / 60) + "h";
}

function Metric({ k, v, sub, tone, bar, barColor }: { k: string; v: string; sub?: string; tone?: string; bar?: number; barColor?: string }) {
  return (
    <div className="min-w-[132px] flex-1 px-4 py-3">
      <p className="label-caps">{k}</p>
      <p className={"mt-1 text-[22px] font-semibold leading-none tabular-nums " + (tone ?? "text-white")}>{v}</p>
      {bar !== undefined && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full transition-all duration-700" style={{ width: Math.min(100, bar * 100) + "%", backgroundColor: barColor ?? "#22c55e" }} />
        </div>
      )}
      {sub && <p className="mt-1.5 text-[10px] tabular-nums text-slate-500">{sub}</p>}
    </div>
  );
}

function Panel({ title, kicker, right, children, className }: { title: string; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={"rounded-2xl glass " + (className ?? "")}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <div>
          {kicker && <p className="label-caps">{kicker}</p>}
          <h2 className="text-[15px] font-semibold text-white">{title}</h2>
        </div>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function ResultsBoard({ t, candidates }: { t: Tally; candidates: Candidate[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = [...candidates].sort((a, b) => t.votes[b.partyId] - t.votes[a.partyId]);
  const topShare = t.totalValid ? t.votes[rows[0].partyId] / t.totalValid : 0;
  return (
    <div className="space-y-1">
      {rows.map((c, i) => {
        const v = t.votes[c.partyId];
        const share = t.totalValid ? v / t.totalValid : 0;
        const delta = i === 0 ? (rows[1] && t.totalValid ? share - t.votes[rows[1].partyId] / t.totalValid : 0) : share - topShare;
        const p = PARTY_BY_ID[c.partyId];
        const isOpen = open === c.id;
        return (
          <div key={c.id} className={"rounded-xl transition " + (isOpen ? "bg-white/[0.04]" : "hover:bg-white/[0.025]")}>
            <button onClick={() => setOpen(isOpen ? null : c.id)} className="flex w-full items-center gap-3 px-2.5 py-2.5 text-left">
              <Avatar partyId={c.partyId} label={c.name} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-white">{c.name}</span>
                    <PartyBadge id={c.partyId} small />
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold tabular-nums text-white">{(share * 100).toFixed(1)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: share * 100 + "%", backgroundColor: p.color, boxShadow: "0 0 12px " + p.color + "66" }} />
                </div>
                <div className="mt-1 flex justify-between text-[11px] tabular-nums">
                  <span className="text-slate-400">{fmt(v)} votes</span>
                  <span className={i === 0 ? "text-emerald-300" : "text-slate-500"}>{i === 0 ? (t.totalValid ? "▲ +" + (delta * 100).toFixed(1) + " pts lead" : "—") : "▼ " + (delta * 100).toFixed(1) + " pts"}</span>
                </div>
              </div>
              <span className={"text-slate-500 transition " + (isOpen ? "rotate-90" : "")}>›</span>
            </button>
            {isOpen && (
              <div className="rise mx-2.5 mb-2.5 rounded-lg hairline bg-black/20 p-3 text-[12px]">
                <div className="grid grid-cols-2 gap-y-1 tabular-nums">
                  <span className="text-slate-500">Office</span><span className="text-right text-slate-200">{c.office}</span>
                  <span className="text-slate-500">Constituency</span><span className="text-right text-slate-200">{c.constituency}</span>
                  <span className="text-slate-500">Party</span><span className="text-right" style={{ color: p.color }}>{p.name}</span>
                </div>
                <p className="mt-2 leading-relaxed text-slate-400">{c.bio}</p>
              </div>
            )}
          </div>
        );
      })}
      <p className="px-2.5 pt-2 text-[11px] text-slate-500">
        Counting <span className="text-emerald-300">Citizen-Verified</span> PUs only · <span className="tabular-nums">{fmt(t.verified)}/{fmt(t.puTotal)}</span> PUs · <span className="tabular-nums">{fmt(t.totalValid)}</span> valid votes
      </p>
    </div>
  );
}

function SurveyPulse({ s }: { s: SurveySummary }) {
  const vf = Object.values(s.votedFor).reduce((a, b) => a + b, 0);
  const ex = Object.values(s.experience).reduce((a, b) => a + b, 0);
  const expColors: Record<string, string> = { Smooth: "#22c55e", "Long delays": "#f59e0b", "BVAS issues": "#38bdf8", "Irregularities seen": "#e11d48" };
  const issues = Object.entries(s.issues).sort((a, b) => b[1] - a[1]);
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <div>
        <p className="mb-2 text-[12px] font-medium text-slate-300">Self-reported vote (anonymous)</p>
        <div className="space-y-2">
          {[...PARTIES.map((p) => p.id), "prefer-not"].map((id) => {
            const n = s.votedFor[id] ?? 0;
            const color = id === "prefer-not" ? "#64748b" : PARTY_BY_ID[id].color;
            return (
              <div key={id} className="flex items-center gap-2 text-[11px]">
                <span className="w-20 truncate text-slate-400">{id === "prefer-not" ? "Prefer not" : PARTY_BY_ID[id].short}</span>
                <div className="h-5 flex-1 overflow-hidden rounded-md bg-white/[0.04]">
                  <div className="h-full rounded-md" style={{ width: pct(n, vf), backgroundColor: color + "99" }} />
                </div>
                <span className="w-12 text-right tabular-nums text-slate-300">{pct(n, vf)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[12px] font-medium text-slate-300">Voting experience</p>
        <div className="flex h-3 overflow-hidden rounded-full bg-white/[0.04]">
          {Object.entries(expColors).map(([k, c]) => <div key={k} style={{ width: pct(s.experience[k] ?? 0, ex), backgroundColor: c }} />)}
        </div>
        <div className="mt-3 space-y-1.5">
          {Object.entries(expColors).map(([k, c]) => (
            <div key={k} className="flex items-center gap-2 text-[11px]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
              <span className="flex-1 text-slate-400">{k}</span>
              <span className="tabular-nums text-slate-200">{pct(s.experience[k] ?? 0, ex)}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[12px] font-medium text-slate-300">Witnessed incidents</p>
        <div className="flex flex-wrap gap-1.5">
          {issues.length === 0 && <span className="text-[11px] text-slate-500">None reported.</span>}
          {issues.map(([k, n]) => (
            <span key={k} className="rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 ring-1 ring-rose-400/20">
              {k} <span className="tabular-nums text-rose-300/70">{pct(n, s.responses)}</span>
            </span>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
          <span className="tabular-nums">{fmt(s.responses)}</span> responses (<span className="tabular-nums">{fmt(s.live)}</span> live). Pulse data is self-reported and is never added to verified vote tallies.
        </p>
      </div>
    </div>
  );
}

export default function Portal() {
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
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
      setData((await r.json()) as Payload);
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
  const scope = sel?.tally ?? n;
  const tierInfo = TIERS.find((t) => t.id === tier)!;
  const verifyRate = n && n.reported ? n.verified / n.reported : 0;

  return (
    <div className="min-h-screen pb-20">
      {/* Operational status header */}
      <header className="sticky top-0 z-30 glass" style={{ borderWidth: "0 0 1px 0" }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Emblem size={38} />
            <div className="min-w-0">
              <h1 className="flex items-baseline gap-2 text-[17px] font-semibold tracking-tight text-white">
                weRev <span className="hidden truncate text-[13px] font-normal text-slate-400 sm:inline">OurVoice · Nigerian Citizen Election Monitor</span>
              </h1>
              <p className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-emerald-300/90">
                <span className={"live-dot h-1.5 w-1.5 rounded-full " + (error ? "bg-rose-500" : "bg-emerald-400")} />
                CITIZEN TELEMETRY · UNOFFICIAL
                <span className="text-slate-500">{error ? "· RECONNECTING" : data ? "· T−" + ago(data.updatedAt, now) : "· SYNCING"}</span>
              </p>
            </div>
          </div>
          <Link href="/miniapp" className="flex shrink-0 items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-black shadow-[0_0_24px_rgba(16,185,129,.35)] transition hover:bg-emerald-400">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.9 4.6 18.7 19.7c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.4l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 3.1c.9-.3 1.6.2 1.4 1.5z" /></svg>
            Report a result
          </Link>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 pb-3">
          <span className="rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/25">Unofficial Citizen-Monitored Results</span>
          <span className="rounded-full bg-sky-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300 ring-1 ring-sky-400/25">Illustrative Demo Data</span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented value={tier} onChange={setTier} options={TIERS.map((t) => ({ id: t.id, label: t.label }))} />
          <p className="text-[11px] text-slate-500">{tierInfo.scope} · updates every 5s</p>
        </div>

        {/* Telemetry strip */}
        <section className="flex flex-wrap divide-x divide-white/[0.06] overflow-hidden rounded-2xl glass">
          <Metric k="PU reporting" v={n ? pct(n.reported, n.puTotal) : "—"} bar={n ? n.reported / Math.max(1, n.puTotal) : 0} sub={n ? fmt(n.reported) + " / " + fmt(n.puTotal) + " demo PUs" : undefined} />
          <Metric k="Verification rate" v={n ? (verifyRate * 100).toFixed(1) + "%" : "—"} tone="text-emerald-300" bar={verifyRate} sub={n ? fmt(n.verified) + " citizen-verified" : undefined} />
          <Metric k="Consensus confidence" v={n ? String(n.confidence) : "—"} bar={n ? n.confidence / 100 : 0} barColor="#38bdf8" sub="evidence strength · 0–100" />
          <Metric k="Pending quorum" v={n ? fmt(n.pending) : "—"} tone="text-amber-300" sub="awaiting proofs" />
          <Metric k="Disputed" v={n ? fmt(n.disputed) : "—"} tone="text-rose-400" sub="conflicting evidence" />
          <Metric k="Live uploads" v={fmt(data?.liveSubmissions ?? 0)} tone="text-sky-300" sub="since instance start" />
        </section>

        <div className="grid gap-4 lg:grid-cols-12">
          <Panel
            className="lg:col-span-7"
            kicker={"Choropleth grid · " + tierInfo.label}
            title="Nigeria · 36 States + FCT"
            right={<Segmented size="sm" value={mode} onChange={setMode} options={[{ id: "leader", label: "Leading party" }, { id: "coverage", label: "Coverage" }]} />}
          >
            <ZoneFilter zone={zone} onZone={setZone} />
            <div className="mt-3">
              {data ? (
                <NigeriaMap states={data.states} selected={stateCode} onSelect={(c) => setStateCode(c === stateCode ? null : c)} mode={mode} zone={zone} />
              ) : (
                <div className="aspect-[8/7] animate-pulse rounded-xl bg-white/[0.03]" />
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              {mode === "leader" ? (
                PARTIES.map((p) => (
                  <span key={p.id} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ backgroundColor: p.color }} />{p.short}</span>
                ))
              ) : (
                <span className="flex items-center gap-2 tabular-nums">0%<span className="h-1.5 w-28 rounded-full" style={{ background: "linear-gradient(90deg,#22c55e10,#22c55e)" }} />100%</span>
              )}
              <span className="ml-auto">Intensity = reporting coverage · hatched = no reports</span>
            </div>
          </Panel>

          <Panel
            className="lg:col-span-5"
            kicker="Candidate & party results"
            title={(sel ? sel.name : "National") + " · " + tierInfo.label}
            right={sel && <button onClick={() => setStateCode(null)} className="rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.14]">← National</button>}
          >
            {scope && data ? <ResultsBoard t={scope} candidates={data.candidates} /> : <div className="h-72 animate-pulse rounded-xl bg-white/[0.03]" />}
          </Panel>
        </div>

        {sel && (
          <Panel kicker={sel.zone + " · drill-down"} title={sel.name + " — LGAs, wards & polling units"} right={<span className="text-[11px] tabular-nums text-slate-500">confidence {sel.tally.confidence}</span>}>
            <div className="grid gap-3 md:grid-cols-2">
              {sel.lgas.map((l) => (
                <div key={l.id} className="rounded-xl hairline bg-white/[0.02]">
                  <div className="flex items-center justify-between px-3 py-2.5 hairline-b">
                    <span className="text-[13px] font-medium text-white">{l.name}</span>
                    <span className="flex items-center gap-2 text-[11px] tabular-nums text-slate-500">
                      <PartyBadge id={l.tally.leader} small /> {pct(l.tally.reported, l.tally.puTotal)} reporting
                    </span>
                  </div>
                  {l.wards.map((w) => (
                    <div key={w.id} className="px-3 py-2">
                      <p className="label-caps mb-1">{w.name}</p>
                      {w.pus.map((p) => (
                        <button key={p.id} onClick={() => setPu(p.id)} className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition hover:bg-white/[0.04]">
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] text-slate-200 group-hover:text-white">{p.name}</span>
                            <span className="font-mono text-[10px] text-slate-500">{p.code} · {p.submissions} reports</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <PartyBadge id={p.winner} small />
                            <StatusChip status={p.status} small />
                            <span className="text-slate-600 group-hover:text-slate-300">›</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Panel>
        )}
        {!sel && (
          <p className="text-center text-[12px] text-slate-500">Select a state on the grid to inspect its LGAs, wards and polling-unit evidence.</p>
        )}

        <Panel kicker="Exit survey pulse · separate from tallies" title="Citizen Pulse" right={<span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Not a vote count</span>}>
          {data ? <SurveyPulse s={data.survey} /> : <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />}
        </Panel>

        <div className="grid gap-4 md:grid-cols-2">
          <Panel kicker="Methodology" title="Evidence-weighted collective consensus">
            <ul className="space-y-2 text-[13px] leading-relaxed text-slate-400">
              <li><span className="text-white">Weights</span> — 10s announcement video <span className="tabular-nums text-emerald-300">+45</span>, Form EC8A photo <span className="tabular-nums text-emerald-300">+40</span>, GPS proximity <span className="tabular-nums text-emerald-300">+15</span>.</li>
              <li><span className="text-white">Quorum</span> — no single upload can lock a PU: ≥ <span className="tabular-nums">{data?.rules.quorumCount ?? 3}</span> matching evidence-backed reports with combined weight ≥ <span className="tabular-nums">{data?.rules.quorumWeight ?? 200}</span>.</li>
              <li><span className="text-white">Integrity</span> — text-only claims never overwrite proof; conflicting high-evidence reports flag <span className="text-rose-400">Disputed</span>; one report per citizen per PU per tier; reused media earns no weight.</li>
            </ul>
          </Panel>
          <Panel kicker="Disclaimer" title="Unofficial citizen monitoring">
            <p className="text-[13px] leading-relaxed text-slate-400">{data?.disclaimer}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-400">{data?.demoNotice}</p>
          </Panel>
        </div>
      </main>

      {pu && <PUDrawer puId={pu} tier={tier} onClose={() => setPu(null)} refreshKey={tick} />}
    </div>
  );
}
