"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PARTIES, PARTY_BY_ID, STATE_BY_CODE, TIERS, titleCase, type TierId, type Zone } from "@/lib/data";
import type { InecCandidate, Race } from "@/lib/candidates";
import type { LgaSummary, ResultsPayload, SurveySummary, Tally } from "@/lib/store";
import type { ConsensusStatus } from "@/lib/consensus";
import NigeriaMap, { ZoneGrid, type MapMode } from "./NigeriaMap";
import PUDrawer from "./PUDrawer";
import SpreadTracker from "./SpreadTracker";
import ShareButton from "./ShareButtons";
import { PulseStrip, WitnessQueue } from "./LiveOps";
import type { PulsePayload } from "@/lib/pulse";
import { CandidateAvatar, Emblem, PartyBadge, PartyLogo, Segmented, StatusChip, fmt, pct } from "./ui";

const BOT_URL = "https://t.me/Ourvotesmustcount_bot";

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m" : Math.round(m / 60) + "h";
}
function countdown(iso: string, now: number) {
  const ms = Math.max(0, new Date(iso + "T08:00:00+01:00").getTime() - now);
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return { d, h, m };
}

function Panel({ title, kicker, right, children, className, bodyClass }: { title: string; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={"rounded-[24px] glass " + (className ?? "")}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
        <div className="min-w-0">
          {kicker && <p className="label-caps">{kicker}</p>}
          <h2 className="display mt-0.5 text-[17px] text-white">{title}</h2>
        </div>
        {right}
      </div>
      <div className={bodyClass ?? "p-5"}>{children}</div>
    </section>
  );
}

function rankCandidates(cs: InecCandidate[], t: Tally) {
  const tier = (c: InecCandidate) => (c.portrait ? 0 : c.name ? 1 : 2);
  return [...cs].sort((a, b) => {
    const dv = (t.votes[b.party] ?? 0) - (t.votes[a.party] ?? 0);
    if (dv) return dv;
    return tier(a) - tier(b);
  });
}

function CandidateRow({ c, t, rank, isOpen, onToggle }: { c: InecCandidate; t: Tally; rank: number; isOpen: boolean; onToggle: () => void }) {
  const v = t.votes[c.party] ?? 0;
  const share = t.totalValid ? v / t.totalValid : 0;
  const p = PARTY_BY_ID[c.party];
  const display = c.name ? titleCase(c.name) : "Court-order slot";
  return (
    <div className={"glide rounded-[14px] " + (isOpen ? "bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "hover:bg-white/[0.035]")}>
      <button onClick={onToggle} className="flex w-full items-center gap-3.5 px-3 py-3 text-left">
        <CandidateAvatar src={c.portrait?.src} partyId={c.party} label={c.name ? display : ""} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className={"truncate text-[14px] font-semibold tracking-tight " + (c.name ? "text-white" : "italic text-slate-400")}>{display}</span>
            <span className="shrink-0 text-[14px] font-semibold tabular-nums text-white">{t.totalValid ? (share * 100).toFixed(1) + "%" : <span className="text-slate-600">0.0%</span>}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate text-slate-400"><span className="font-semibold text-slate-200">{c.party}</span> · {p?.name ?? c.party}</span>
            <span className="shrink-0 tabular-nums text-slate-500">{fmt(v)}</span>
          </div>
          <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-white/[0.06]">
            <div className="glide h-full rounded-full" style={{ width: share * 100 + "%", backgroundColor: p?.color ?? "#64748b" }} />
          </div>
          {c.runningMate && <p className="mt-1.5 truncate text-[11px] text-slate-500">Running mate · <span className="text-slate-300">{titleCase(c.runningMate)}</span></p>}
        </div>
        <span className={"glide text-[18px] text-slate-500 " + (isOpen ? "rotate-90 text-slate-300" : "")}>›</span>
      </button>
      {isOpen && (
        <div className="rise mx-3 mb-3 rounded-[12px] card-inset p-3 text-[12px]">
          <div className="grid grid-cols-2 gap-y-1.5 tabular-nums">
            <span className="text-slate-500">As listed by INEC</span><span className="text-right text-slate-200">{c.name || "—"}</span>
            {c.age && (<><span className="text-slate-500">Age · Gender</span><span className="text-right text-slate-200">{c.age} · {c.gender}</span></>)}
            {c.runningMate !== undefined && (<><span className="text-slate-500">Running mate</span><span className="text-right text-slate-200">{c.runningMate ? titleCase(c.runningMate) + (c.runningMateAge ? " (" + c.runningMateAge + ")" : "") : "—"}</span></>)}
            {c.remarks && (<><span className="text-slate-500">INEC remarks</span><span className="text-right text-amber-300">{c.remarks}</span></>)}
            <span className="text-slate-500">Rank (citizen tally)</span><span className="text-right text-slate-200">{t.totalValid ? "#" + (rank + 1) : "Awaiting reports"}</span>
          </div>
          {c.runningMatePortrait && (
            <div className="mt-2.5 flex items-center gap-2">
              <CandidateAvatar src={c.runningMatePortrait.src} partyId={c.party} label={c.runningMate ?? ""} size={30} />
              <span className="text-[10.5px] text-slate-500">Running mate portrait</span>
            </div>
          )}
          {c.portrait && (
            <p className="mt-2.5 text-[10.5px] text-slate-500">
              Portrait: <a className="underline decoration-dotted hover:text-slate-300" href={c.portrait.commonsPage} target="_blank" rel="noreferrer">Wikimedia Commons</a> · {c.portrait.artist} · {c.portrait.license}
            </p>
          )}
          {!c.name && <p className="mt-2 text-[11px] text-slate-400">INEC&apos;s final list shows this party&apos;s slot by court order with no candidate name printed.</p>}
        </div>
      )}
    </div>
  );
}

function RaceBoard({ race, t, onConstituency }: { race: Race; t: Tally; onConstituency: (c: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const sorted = useMemo(() => rankCandidates(race.candidates, t), [race.candidates, t]);
  const shown = q ? sorted.filter((c) => (c.name + " " + c.party + " " + (PARTY_BY_ID[c.party]?.name ?? "") + " " + (c.runningMate ?? "")).toLowerCase().includes(q.toLowerCase())) : sorted;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 px-5 pb-3">
        {race.constituencies.length > 0 && (
          <select value={race.constituency ?? ""} onChange={(e) => onConstituency(e.target.value)} className="glide w-full appearance-none rounded-full bg-white/[0.06] px-4 py-2.5 text-[13px] text-white outline-none hairline focus:bg-white/[0.09]">
            <option value="">{race.tier === "senate" ? "Select senatorial district…" : "Select federal constituency…"}</option>
            {race.constituencies.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </select>
        )}
        {race.status === "published" && (
          <div className="relative">
            <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={"Search " + race.candidates.length + " candidates or parties"} className="glide w-full rounded-full bg-white/[0.06] py-2.5 pl-9 pr-4 text-[13px] text-white outline-none hairline placeholder:text-slate-500 focus:bg-white/[0.09]" />
          </div>
        )}
      </div>
      <div className="scroll-glass min-h-0 flex-1 overflow-y-auto px-2 pb-2 hairline-t">
        {race.status !== "published" ? (
          <div className="m-3 rounded-[14px] card-inset p-4">
            <p className="text-[14px] font-semibold text-white">{race.status === "pending" || race.status === "siec" ? "Official INEC Candidate List Pending" : race.status === "none" ? "No INEC election for this office here" : race.label}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{race.note}</p>
            {race.status === "siec" && <div className="mt-3 flex flex-wrap gap-1.5">{PARTIES.map((p) => <PartyBadge key={p.acronym} id={p.acronym} small />)}</div>}
          </div>
        ) : (
          <div className="space-y-0.5 pt-2">
            {shown.map((c, i) => <CandidateRow key={c.party + c.name} c={c} t={t} rank={i} isOpen={open === c.party} onToggle={() => setOpen(open === c.party ? null : c.party)} />)}
            {shown.length === 0 && <p className="p-4 text-center text-[12px] text-slate-500">No candidate or party matches “{q}”.</p>}
          </div>
        )}
      </div>
      <p className="px-5 py-3 text-[11px] leading-relaxed text-slate-500 hairline-t">
        {t.totalValid ? (<>Counting <span className="text-emerald-300">Citizen-Verified</span> PUs only · <span className="tabular-nums">{fmt(t.verified)}</span> PUs · <span className="tabular-nums">{fmt(t.totalValid)}</span> valid votes</>) : (<>0 citizen-verified PUs yet — tallies begin on election day.</>)}
        {race.source && (<> · <a href={race.source} target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-slate-300">INEC source ↗</a></>)}
      </p>
    </div>
  );
}

function SurveyPulse({ s }: { s: SurveySummary }) {
  if (s.responses === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl card-inset px-4 py-8 text-center">
        <p className="text-[28px] font-semibold tabular-nums text-white">0</p>
        <p className="text-[12px] text-slate-400">anonymous exit-survey responses</p>
        <p className="mt-2 max-w-md text-[11px] leading-relaxed text-slate-500">The optional exit survey opens with the Telegram reporter on election day. Responses are self-reported, anonymous and never added to verified vote tallies.</p>
      </div>
    );
  }
  const vf = Object.values(s.votedFor).reduce((a, b) => a + b, 0);
  const ex = Object.values(s.experience).reduce((a, b) => a + b, 0);
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <div className="space-y-1.5">
        <p className="mb-2 text-[12px] font-medium text-slate-300">Self-reported vote</p>
        {Object.entries(s.votedFor).sort((a, b) => b[1] - a[1]).map(([id, n]) => (
          <div key={id} className="flex items-center gap-2 text-[11px]">
            <span className="w-14 text-slate-400">{id === "prefer-not" ? "Private" : id}</span>
            <div className="h-4 flex-1 overflow-hidden rounded bg-white/[0.04]"><div className="h-full rounded" style={{ width: pct(n, vf), backgroundColor: (PARTY_BY_ID[id]?.color ?? "#64748b") + "aa" }} /></div>
            <span className="w-12 text-right tabular-nums text-slate-300">{pct(n, vf)}</span>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <p className="mb-2 text-[12px] font-medium text-slate-300">Voting experience</p>
        {Object.entries(s.experience).map(([k, n]) => (
          <div key={k} className="flex justify-between text-[11px]"><span className="text-slate-400">{k}</span><span className="tabular-nums text-slate-200">{pct(n, ex)}</span></div>
        ))}
      </div>
      <div>
        <p className="mb-2 text-[12px] font-medium text-slate-300">Witnessed incidents</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(s.issues).map(([k, n]) => <span key={k} className="rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 ring-1 ring-rose-400/20">{k} <span className="tabular-nums">{n}</span></span>)}
        </div>
        <p className="mt-3 text-[10px] text-slate-500"><span className="tabular-nums">{fmt(s.responses)}</span> responses · never added to vote tallies.</p>
      </div>
    </div>
  );
}

interface WardRow { code: string; name: string; pus: number; reported: number; verified: number }
interface PURow { code: string; name: string; status: ConsensusStatus; winner: string | null; submissions: number }

function Drilldown({ state, lgas, tier, onPU }: { state: { code: string; name: string }; lgas: LgaSummary[]; tier: TierId; onPU: (c: string) => void }) {
  const [lga, setLga] = useState<string | null>(null);
  const [ward, setWard] = useState<string | null>(null);
  const [wards, setWards] = useState<WardRow[] | null>(null);
  const [pus, setPus] = useState<PURow[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { setLga(null); setWard(null); }, [state.code]);
  useEffect(() => {
    setWards(null); setWard(null);
    if (!lga) return;
    fetch("/api/polling-units?state=" + state.code + "&lga=" + lga + "&tier=" + tier).then((r) => r.json()).then((j: { wards: WardRow[] }) => setWards(j.wards)).catch(() => setWards([]));
  }, [lga, state.code, tier]);
  useEffect(() => {
    setPus(null);
    if (!lga || !ward) return;
    fetch("/api/polling-units?state=" + state.code + "&lga=" + lga + "&ward=" + ward + "&tier=" + tier).then((r) => r.json()).then((j: { pus: PURow[] }) => setPus(j.pus)).catch(() => setPus([]));
  }, [lga, ward, state.code, tier]);
  const L = lgas.find((l) => l.code === lga);
  const W = wards?.find((w) => w.code === ward);
  const crumb = "rounded-full px-2.5 py-1 text-[11px] font-medium transition hairline ";
  const filt = <T extends { name: string }>(xs: T[]) => (q ? xs.filter((x) => x.name.toLowerCase().includes(q.toLowerCase())) : xs);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <button onClick={() => { setLga(null); setWard(null); }} className={crumb + (!lga ? "bg-white/[0.12] text-white" : "text-slate-400")}>{state.name} · {lgas.length} LGAs</button>
        {L && <button onClick={() => setWard(null)} className={crumb + (!ward ? "bg-white/[0.12] text-white" : "text-slate-400")}>{titleCase(L.name)} · {L.wards} wards</button>}
        {W && <span className={crumb + "bg-white/[0.12] text-white"}>{titleCase(W.name)} · {W.pus} PUs</span>}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" className="ml-auto w-36 rounded-full bg-white/[0.05] px-3 py-1 text-[12px] text-white outline-none hairline placeholder:text-slate-600" />
      </div>
      {!lga && (
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {filt(lgas).map((l) => (
            <button key={l.code} onClick={() => { setLga(l.code); setQ(""); }} className="flex items-center justify-between rounded-xl card-inset px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
              <span className="min-w-0">
                <span className="block truncate text-[13px] text-white">{titleCase(l.name)}</span>
                <span className="font-mono text-[10px] text-slate-500">LGA {l.code} · {l.wards} wards · {fmt(l.pus)} PUs</span>
              </span>
              <span className="text-right text-[11px] tabular-nums text-slate-400">{l.reported ? fmt(l.reported) + " reported" : "—"}</span>
            </button>
          ))}
        </div>
      )}
      {lga && !ward && (
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {!wards && <div className="h-16 animate-pulse rounded-xl bg-white/[0.03]" />}
          {wards && filt(wards).map((w) => (
            <button key={w.code} onClick={() => { setWard(w.code); setQ(""); }} className="flex items-center justify-between rounded-xl card-inset px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
              <span className="min-w-0"><span className="block truncate text-[13px] text-white">{titleCase(w.name)}</span><span className="font-mono text-[10px] text-slate-500">RA {w.code} · {w.pus} PUs</span></span>
              <span className="text-[11px] tabular-nums text-slate-400">{w.reported || "—"}</span>
            </button>
          ))}
        </div>
      )}
      {lga && ward && (
        <div className="space-y-1">
          {!pus && <div className="h-16 animate-pulse rounded-xl bg-white/[0.03]" />}
          {pus && filt(pus).map((p) => (
            <button key={p.code} onClick={() => onPU(p.code)} className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition hover:bg-white/[0.04]">
              <span className="min-w-0"><span className="block truncate text-[13px] text-slate-200 group-hover:text-white">{p.name}</span><span className="font-mono text-[10px] text-slate-500">{p.code} · {p.submissions} reports</span></span>
              <span className="flex shrink-0 items-center gap-1.5">{p.winner && <PartyBadge id={p.winner} small />}<StatusChip status={p.status} small /></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Portal() {
  const [tier, setTier] = useState<TierId>("presidential");
  const [stateCode, setStateCode] = useState<string | null>(null);
  const [constituency, setConstituency] = useState<string | null>(null);
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [mode, setMode] = useState<MapMode>("coverage");
  const [zone, setZone] = useState<Zone | null>(null);
  const [pu, setPu] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState(false);
  const [partyOpen, setPartyOpen] = useState<string | null>(null);
  const [pulse, setPulse] = useState<PulsePayload | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = "tier=" + tier + (stateCode ? "&state=" + stateCode : "") + (constituency ? "&constituency=" + encodeURIComponent(constituency) : "");
      const r = await fetch("/api/results?" + qs, { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData((await r.json()) as ResultsPayload);
      setError(false);
    } catch { setError(true); }
  }, [tier, stateCode, constituency]);

  useEffect(() => {
    load();
    const id = setInterval(() => { load(); setTick((t) => t + 1); }, 6000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    let alive = true;
    const lp = () => fetch("/api/pulse", { cache: "no-store" }).then((r) => r.json()).then((j: PulsePayload) => alive && setPulse(j)).catch(() => {});
    lp();
    const id = setInterval(lp, 8000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  useEffect(() => setConstituency(null), [tier, stateCode]);

  const n = data?.national;
  const sel = data?.selectedState;
  const scope = sel?.tally ?? n;
  const tierInfo = TIERS.find((t) => t.id === tier)!;
  const tot = data?.directory.totals;
  const reporting = n && n.reported > 0;

  return (
    <div className="min-h-screen pb-20">
      {/* Floating Liquid Glass navigation */}
      <div className="sticky top-0 z-30 px-3 pt-3">
        <header className="mx-auto flex max-w-7xl items-center gap-3 rounded-full glass-strong py-2 pl-2.5 pr-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Emblem size={34} />
            <div className="hidden min-w-0 sm:block">
              <p className="display text-[16px] leading-tight text-white">weRev</p>
              <p suppressHydrationWarning className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.12em] text-emerald-300/90">
                <span className={"live-dot h-1.5 w-1.5 rounded-full " + (error ? "bg-rose-500" : "bg-emerald-400")} />
                {error ? "RECONNECTING" : data ? "LIVE · T−" + ago(data.updatedAt, now) : "SYNCING"}
              </p>
            </div>
          </div>
          <div className="mx-auto hidden min-w-0 lg:block">
            <Segmented value={tier} onChange={setTier} options={TIERS.map((t) => ({ id: t.id, label: t.label }))} />
          </div>
          <ShareButton scope="national" id="NG" tier={tier} title={"Nigeria · " + tierInfo.label} label="Share" className="ml-auto hidden sm:block lg:ml-0" />
          <a href={BOT_URL} target="_blank" rel="noreferrer" className="cta press ml-auto flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold sm:ml-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.9 4.6 18.7 19.7c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.4l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 3.1c.9-.3 1.6.2 1.4 1.5z" /></svg>
            Open @Ourvotesmustcount_bot
          </a>
        </header>
        <div className="mx-auto mt-2 flex max-w-7xl justify-center lg:hidden">
          <Segmented value={tier} onChange={setTier} options={TIERS.map((t) => ({ id: t.id, label: t.label }))} />
        </div>
      </div>

      <main className="mx-auto max-w-7xl space-y-4 px-4 pt-5">
        {/* Compact hero telemetry strip */}
        <section className="grid gap-3 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-[24px] glass p-5 lg:col-span-7">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/25">Unofficial Citizen-Monitored Results · Powered by Official INEC Directory</span>
            </div>
            <h1 className="display mt-3 text-[28px] leading-[1.1] text-white sm:text-[32px]">{reporting ? "Citizen reports streaming in" : "Awaiting Citizen Reports"}</h1>
            <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-slate-400">
              {reporting ? fmt(n!.reported) + " polling units reported so far across Nigeria." : <>Every INEC polling unit starts at 0 votes. On election day, open <a href={BOT_URL} target="_blank" rel="noreferrer" className="font-medium text-emerald-300 hover:text-emerald-200">@Ourvotesmustcount_bot</a> at your PU to report the announced result with video and Form EC8A proof.</>}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/miniapp" className="glide press rounded-full bg-white/[0.08] px-4 py-2 text-[12.5px] font-medium text-white hairline hover:bg-white/[0.12]">Open web reporter</Link>
              <span className="rounded-full px-1 py-2 text-[12px] text-slate-500">{tierInfo.scope} · conducted by {tierInfo.conductedBy}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {[["Presidential & NASS", "2027-01-16"], ["Governorship", "2027-02-06"]].map(([k, d]) => {
              const c = countdown(d, now);
              return (
                <div key={k} className="flex flex-col justify-between rounded-[24px] glass p-5">
                  <p className="label-caps">{k}</p>
                  <div className="mt-3">
                    <p suppressHydrationWarning className="display text-[44px] leading-none tabular-nums text-white">{c.d}<span className="ml-1.5 text-[14px] font-medium tracking-normal text-slate-500">days</span></p>
                    <p suppressHydrationWarning className="mt-1.5 font-mono text-[12px] tabular-nums text-slate-400">{String(c.h).padStart(2, "0")}h {String(c.m).padStart(2, "0")}m</p>
                  </div>
                  <p className="mt-3 text-[11.5px] tabular-nums text-slate-500">{new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* KPI ribbon */}
        <section className="grid grid-cols-2 overflow-hidden rounded-[22px] glass md:grid-cols-4">
          {[
            ["INEC polling units", tot ? fmt(tot.pollingUnits) : "—", tot ? fmt(tot.withCoordinates) + " geolocated" : "", "text-white"],
            ["Local governments", tot ? fmt(tot.lgas) : "—", "36 states + FCT", "text-white"],
            ["Wards (RAs)", tot ? fmt(tot.wards) : "—", "INEC registration areas", "text-white"],
            ["Live citizen reports", fmt(data?.liveSubmissions ?? 0), n ? fmt(n.verified) + " verified · " + fmt(n.disputed) + " disputed" : "", "text-emerald-300"],
          ].map(([k, v, s, tone], i) => (
            <div key={k} className={"px-5 py-4 " + (i % 2 ? "border-l border-white/[0.07] " : "") + (i >= 2 ? "border-t border-white/[0.07] md:border-t-0 " : "") + (i === 2 ? "md:border-l " : "")}>
              <p className="label-caps">{k}</p>
              <p className={"display mt-1.5 text-[26px] leading-none tabular-nums " + tone}>{v}</p>
              <p className="mt-1.5 text-[11px] tabular-nums text-slate-500">{s}</p>
            </div>
          ))}
        </section>

        <PulseStrip pulse={pulse} stateCode={stateCode} mapPulse={mode === "pulse"} onMapPulse={() => setMode(mode === "pulse" ? "coverage" : "pulse")} />

        {/* Balanced command center */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Panel kicker={"Geospatial · " + tierInfo.label} title="Nigeria · 36 States + FCT" bodyClass="px-5 pb-5 pt-4"
              right={<Segmented size="sm" value={mode} onChange={setMode} options={[{ id: "coverage", label: "Vote Tallies" }, { id: "leader", label: "Leading" }, { id: "pulse", label: "Election Pulse" }]} />}>
              {data ? <NigeriaMap states={data.states} selected={stateCode} onSelect={(c) => setStateCode(c === stateCode ? null : c)} mode={mode} zone={zone} pulse={pulse?.byState} tier={tier} /> : <div className="aspect-[5/4] animate-pulse rounded-[18px] bg-white/[0.03]" />}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#172233] ring-1 ring-slate-400/40" />{mode === "pulse" ? "No pulse yet" : "Awaiting reports"}</span>
                {mode === "pulse" ? (<>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#38bdf8]" />Active</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#f59e0b]" />BVAS / late materials</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#f43f5e]" />Incident</span>
                </>) : <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#22c55e]" />Reporting</span>}
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#10b981] shadow-[0_0_8px_#10b981]" />Selected</span>
                <span className="ml-auto">Drag to pan when zoomed · tap a state to drill down</span>
              </div>
            </Panel>
            <Panel kicker="6 geopolitical zones · tap to filter map" title="Zone Telemetry" bodyClass="px-5 pb-5 pt-4"
              right={zone && <button onClick={() => setZone(null)} className="glide rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.14]">Clear filter</button>}>
              {data ? <ZoneGrid states={data.states} zone={zone} onZone={setZone} stateZone={(c) => STATE_BY_CODE[c]?.zone} /> : <div className="h-40 animate-pulse rounded-[14px] bg-white/[0.03]" />}
            </Panel>
          </div>

          <div className="relative lg:col-span-5">
            <section className="flex max-h-[760px] flex-col rounded-[24px] glass lg:absolute lg:inset-0 lg:max-h-none">
              <div className="flex items-start justify-between gap-2 px-5 pb-3 pt-5">
                <div className="min-w-0">
                  <p className="label-caps">Official INEC candidates · citizen results</p>
                  <h2 className="display mt-0.5 truncate text-[17px] text-white">{(sel ? sel.name : "National") + " · " + tierInfo.label}</h2>
                  {data?.race.status === "published" && <p className="mt-0.5 truncate text-[11.5px] text-slate-500">{data.race.label} · {data.race.candidates.length} on INEC&apos;s final list</p>}
                </div>
                {sel && <button onClick={() => setStateCode(null)} className="glide shrink-0 rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.14]">← National</button>}
              </div>
              {scope && data ? <RaceBoard race={data.race} t={scope} onConstituency={(c) => setConstituency(c || null)} /> : <div className="m-5 h-72 animate-pulse rounded-[14px] bg-white/[0.03]" />}
            </section>
          </div>
        </div>

        {/* Constitutional spread + witness queue */}
        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-7" kicker={"Constitutional 25% spread · " + (tier === "governorship" ? (sel ? sel.name + " · ⌈⅔ of LGAs⌉" : "⅔ of LGAs") : "24 of 36 states + FCT")} title="Spread Tracker"
            right={data?.spread && <span className={"rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider " + (data.spread.totalValid ? "bg-emerald-400/10 text-emerald-300" : "bg-white/[0.06] text-slate-400")}>{data.spread.totalValid ? "Live" : "Awaiting reports"}</span>}>
            {data ? <SpreadTracker spread={data.spread} tier={tier} race={data.race} stateCode={stateCode} onPickState={(c) => setStateCode(c)} onTier={setTier} /> : <div className="h-72 animate-pulse rounded-[14px] bg-white/[0.03]" />}
          </Panel>
          <div className="relative lg:col-span-5">
            <section className="flex max-h-[640px] min-h-[420px] flex-col rounded-[24px] glass lg:absolute lg:inset-0 lg:max-h-none lg:min-h-0">
              <div className="flex items-start justify-between gap-2 px-5 pb-3 pt-5">
                <div className="min-w-0">
                  <p className="label-caps">Needs a second witness · live queue</p>
                  <h2 className="display mt-0.5 truncate text-[17px] text-white">{(sel ? sel.name : "Nationwide") + " · " + tierInfo.label}</h2>
                </div>
                <span className="shrink-0 rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">Corroborate</span>
              </div>
              <WitnessQueue tier={tier} stateCode={stateCode} onOpenPU={setPu} />
            </section>
          </div>
        </div>

        {sel ? (
          <Panel kicker={sel.zone + " · INEC directory drill-down"} title={sel.name + " — LGAs, wards & polling units"}>
            <Drilldown state={{ code: sel.code, name: sel.name }} lgas={sel.lgas} tier={tier} onPU={setPu} />
          </Panel>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-[18px] card-inset px-4 py-3 text-[12.5px] text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Polling Unit Explorer — select a state on the map to browse its official INEC LGAs, wards and polling units.
          </div>
        )}

        <Panel kicker={"INEC register · " + PARTIES.length + " recognized political parties"} title="Registered Political Parties" right={<a href="https://inecnigeria.org/parties" target="_blank" rel="noreferrer" className="text-[11.5px] text-slate-400 underline decoration-dotted hover:text-white">inecnigeria.org/parties ↗</a>}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            {PARTIES.map((p) => (
              <button key={p.acronym} onClick={() => setPartyOpen(partyOpen === p.acronym ? null : p.acronym)} className={"glide press rounded-[14px] p-2.5 text-left " + (partyOpen === p.acronym ? "bg-white/[0.08] ring-1 ring-white/15" : "card-inset hover:bg-white/[0.06]")}>
                <div className="flex items-center gap-2.5">
                  <PartyLogo id={p.acronym} size={34} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white">{p.acronym}</p>
                    <p className="truncate text-[10.5px] text-slate-400">{p.name}</p>
                  </div>
                </div>
                {partyOpen === p.acronym && (
                  <div className="rise mt-2.5 space-y-1 text-[11px] leading-snug text-slate-400">
                    <p><span className="text-slate-500">Chairman:</span> <span className="text-slate-200">{p.chairman}</span></p>
                    <p><span className="text-slate-500">Secretary:</span> <span className="text-slate-200">{p.secretary}</span></p>
                    <p><span className="text-slate-500">HQ:</span> {p.address}</p>
                    <a href={p.inecProfile} target="_blank" rel="noreferrer" className="inline-block pt-1 text-emerald-300 underline decoration-dotted">INEC profile ↗</a>
                  </div>
                )}
              </button>
            ))}
          </div>
        </Panel>

        <Panel kicker="Exit survey pulse · separate from tallies" title="Citizen Pulse" right={<span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Not a vote count</span>}>
          {data ? <SurveyPulse s={data.survey} /> : <div className="h-40 animate-pulse rounded-[14px] bg-white/[0.03]" />}
        </Panel>

        <div className="grid gap-4 md:grid-cols-3">
          <Panel kicker="Methodology" title="Evidence-weighted consensus">
            <ul className="space-y-2 text-[13px] leading-relaxed text-slate-400">
              <li><span className="text-white">Weights</span> — 10s announcement video <span className="tabular-nums text-emerald-300">+45</span>, Form EC8A photo <span className="tabular-nums text-emerald-300">+40</span>, GPS within {Math.round((data?.rules.gpsRadiusKm ?? 0.5) * 1000)} m of the INEC PU <span className="tabular-nums text-emerald-300">+15</span>.</li>
              <li><span className="text-white">Quorum</span> — ≥ <span className="tabular-nums">{data?.rules.quorumCount ?? 3}</span> matching evidence-backed reports with weight ≥ <span className="tabular-nums">{data?.rules.quorumWeight ?? 200}</span>. No single upload can lock a PU.</li>
              <li><span className="text-white">Integrity</span> — text-only claims never overwrite proof; conflicting proof flags <span className="text-rose-400">Disputed</span>; one report per citizen per PU per election.</li>
            </ul>
          </Panel>
          <Panel kicker="Data sources" title="Official INEC publications">
            <ul className="space-y-1.5 text-[12px] leading-relaxed text-slate-400">
              <li>Parties &amp; logos — <a className="underline decoration-dotted" href="https://inecnigeria.org/parties" target="_blank" rel="noreferrer">inecnigeria.org/parties</a></li>
              <li>Candidates — INEC final lists (Presidential, Governorship, Senate, House of Reps) on <a className="underline decoration-dotted" href="https://inecnigeria.org/press" target="_blank" rel="noreferrer">inecnigeria.org/press</a></li>
              <li>Polling units — <a className="underline decoration-dotted" href="https://cvr.inecnigeria.org/pu" target="_blank" rel="noreferrer">INEC CVR public API</a>{data ? " (snapshot " + data.directory.retrievedAt + ")" : ""}</li>
              <li>PU coordinates — INEC CVR PU locator, via <a className="underline decoration-dotted" href="https://github.com/kcemenike/find-my-polling-unit" target="_blank" rel="noreferrer">find-my-polling-unit</a></li>
              <li>Portraits — Wikimedia Commons (licensed); others show initials with the party logo badge</li>
            </ul>
          </Panel>
          <Panel kicker="Disclaimer" title="Unofficial citizen monitoring">
            <p className="text-[13px] leading-relaxed text-slate-400">{data?.disclaimer}</p>
          </Panel>
        </div>
      </main>

      {pu && <PUDrawer puId={pu} tier={tier} onClose={() => setPu(null)} refreshKey={tick} />}
    </div>
  );
}
