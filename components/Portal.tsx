"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, titleCase, type TierId, type Zone } from "@/lib/data";
import type { InecCandidate, Race } from "@/lib/candidates";
import type { LgaSummary, ResultsPayload, SurveySummary, Tally } from "@/lib/store";
import type { ConsensusStatus } from "@/lib/consensus";
import NigeriaMap, { ZoneFilter, type MapMode } from "./NigeriaMap";
import PUDrawer from "./PUDrawer";
import { Emblem, PartyBadge, PartyLogo, Portrait, Segmented, StatusChip, fmt, pct } from "./ui";

const BOT_URL = "https://t.me/Ourvotesmustcount_bot";

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return s + "s";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m" : Math.round(m / 60) + "h";
}
function daysTo(iso: string, now: number) {
  return Math.max(0, Math.ceil((new Date(iso + "T08:00:00+01:00").getTime() - now) / 86400000));
}

function Metric({ k, v, sub, tone, bar, barColor }: { k: string; v: string; sub?: string; tone?: string; bar?: number; barColor?: string }) {
  return (
    <div className="min-w-[140px] flex-1 px-4 py-3">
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

function CandidateRow({ c, t, rank, isOpen, onToggle }: { c: InecCandidate; t: Tally; rank: number; isOpen: boolean; onToggle: () => void }) {
  const v = t.votes[c.party] ?? 0;
  const share = t.totalValid ? v / t.totalValid : 0;
  const p = PARTY_BY_ID[c.party];
  const display = c.name ? titleCase(c.name) : "Name not listed by INEC";
  return (
    <div className={"rounded-xl transition " + (isOpen ? "bg-white/[0.04]" : "hover:bg-white/[0.025]")}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-2.5 py-2.5 text-left">
        <Portrait src={c.portrait?.src} partyId={c.party} label={display} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className={"truncate text-[13px] font-medium " + (c.name ? "text-white" : "italic text-slate-400")}>{display}</span>
              <PartyBadge id={c.party} small />
            </span>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-white">{t.totalValid ? (share * 100).toFixed(1) + "%" : "—"}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: share * 100 + "%", backgroundColor: p?.color ?? "#64748b" }} />
          </div>
          <div className="mt-1 flex justify-between text-[11px] tabular-nums">
            <span className="truncate text-slate-500">{p?.name ?? c.party}</span>
            <span className={v ? "text-slate-300" : "text-slate-600"}>{fmt(v)} votes{rank === 0 && t.totalValid ? " · leading" : ""}</span>
          </div>
        </div>
        <span className={"text-slate-500 transition " + (isOpen ? "rotate-90" : "")}>›</span>
      </button>
      {isOpen && (
        <div className="rise mx-2.5 mb-2.5 rounded-lg hairline bg-black/20 p-3 text-[12px]">
          <div className="grid grid-cols-2 gap-y-1 tabular-nums">
            <span className="text-slate-500">INEC listing</span><span className="text-right text-slate-200">{c.name || "—"}</span>
            {c.age && (<><span className="text-slate-500">Age · Gender</span><span className="text-right text-slate-200">{c.age} · {c.gender}</span></>)}
            {c.runningMate !== undefined && (<><span className="text-slate-500">Running mate</span><span className="text-right text-slate-200">{c.runningMate ? titleCase(c.runningMate) + (c.runningMateAge ? " (" + c.runningMateAge + ")" : "") : "—"}</span></>)}
            {c.remarks && (<><span className="text-slate-500">INEC remarks</span><span className="text-right text-amber-300">{c.remarks}</span></>)}
          </div>
          {c.runningMatePortrait && (
            <div className="mt-2 flex items-center gap-2">
              <Portrait src={c.runningMatePortrait.src} partyId={c.party} label={c.runningMate ?? ""} size={28} />
              <span className="text-[10px] text-slate-500">Running mate portrait</span>
            </div>
          )}
          {c.portrait && (
            <p className="mt-2 text-[10px] text-slate-500">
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
  const sorted = [...race.candidates].sort((a, b) => (t.votes[b.party] ?? 0) - (t.votes[a.party] ?? 0));
  return (
    <div className="space-y-2">
      {race.constituencies.length > 0 && (
        <select value={race.constituency ?? ""} onChange={(e) => onConstituency(e.target.value)} className="w-full appearance-none rounded-xl bg-white/[0.05] px-3 py-2.5 text-[13px] text-white outline-none hairline">
          <option value="">{race.tier === "senate" ? "Select senatorial district…" : "Select federal constituency…"}</option>
          {race.constituencies.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
        </select>
      )}
      {race.status !== "published" ? (
        <div className="rounded-xl hairline bg-white/[0.02] p-4">
          <p className="text-[13px] font-semibold text-white">{race.status === "pending" || race.status === "siec" ? "Official INEC Candidate List Pending" : race.status === "none" ? "No INEC election for this office here" : race.label}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{race.note}</p>
          {race.status === "siec" && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {PARTIES.map((p) => <PartyBadge key={p.acronym} id={p.acronym} small />)}
            </div>
          )}
        </div>
      ) : (
        <>
          <p className="px-1 text-[11px] text-slate-500">{race.label} · {race.candidates.length} candidates on INEC&apos;s final list</p>
          <div className="space-y-1">
            {sorted.map((c, i) => <CandidateRow key={c.party + c.name} c={c} t={t} rank={i} isOpen={open === c.party} onToggle={() => setOpen(open === c.party ? null : c.party)} />)}
          </div>
        </>
      )}
      <p className="px-1 pt-1 text-[11px] text-slate-500">
        {t.totalValid ? (
          <>Counting <span className="text-emerald-300">Citizen-Verified</span> PUs only · <span className="tabular-nums">{fmt(t.verified)}</span> PUs · <span className="tabular-nums">{fmt(t.totalValid)}</span> valid votes</>
        ) : (
          <>0 citizen-verified polling units yet — tallies start when citizens report from their PU on election day.</>
        )}
        {race.source && (<> · <a href={race.source} target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-slate-300">INEC source</a></>)}
      </p>
    </div>
  );
}

function SurveyPulse({ s }: { s: SurveySummary }) {
  if (s.responses === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl hairline bg-white/[0.02] px-4 py-8 text-center">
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
            <button key={l.code} onClick={() => { setLga(l.code); setQ(""); }} className="flex items-center justify-between rounded-xl hairline bg-white/[0.02] px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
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
            <button key={w.code} onClick={() => { setWard(w.code); setQ(""); }} className="flex items-center justify-between rounded-xl hairline bg-white/[0.02] px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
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

  const load = useCallback(async () => {
    try {
      const qs = "tier=" + tier + (stateCode ? "&state=" + stateCode : "") + (constituency ? "&constituency=" + encodeURIComponent(constituency) : "");
      const r = await fetch("/api/results?" + qs, { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData((await r.json()) as ResultsPayload);
      setError(false);
    } catch {
      setError(true);
    }
  }, [tier, stateCode, constituency]);

  useEffect(() => {
    load();
    const id = setInterval(() => { load(); setTick((t) => t + 1); }, 6000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => setConstituency(null), [tier, stateCode]);

  const n = data?.national;
  const sel = data?.selectedState;
  const scope = sel?.tally ?? n;
  const tierInfo = TIERS.find((t) => t.id === tier)!;
  const tot = data?.directory.totals;

  return (
    <div className="min-h-screen pb-20">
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
          <a href={BOT_URL} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-black shadow-[0_0_24px_rgba(16,185,129,.35)] transition hover:bg-emerald-400">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.9 4.6 18.7 19.7c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.4l-4.8-1.5c-1-.3-1.1-1 .2-1.5L20.5 3.1c.9-.3 1.6.2 1.4 1.5z" /></svg>
            <span className="hidden sm:inline">Report via</span> @Ourvotesmustcount_bot
          </a>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 pb-3">
          <span className="rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/25">Unofficial Citizen-Monitored Results · Powered by Official INEC Directory</span>
          <Link href="/miniapp" className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300 ring-1 ring-white/10 hover:text-white">Open web reporter</Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 pt-4">
        {/* Election countdown + awaiting state */}
        <section className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl glass p-4 md:col-span-2">
            <p className="label-caps">Status</p>
            <p className="mt-1 text-[18px] font-semibold text-white">{n && n.reported > 0 ? "Citizen reports streaming in" : "Awaiting Citizen Reports"}</p>
            <p className="mt-1 text-[13px] text-slate-400">
              {n && n.reported > 0 ? fmt(n.reported) + " polling units reported so far." : "Every one of INEC's polling units starts at 0 votes. On election day, open @Ourvotesmustcount_bot at your polling unit to report the announced result with video and Form EC8A proof."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[["Presidential & NASS", "2027-01-16"], ["Governorship", "2027-02-06"]].map(([k, d]) => (
              <div key={k} className="rounded-2xl glass p-4">
                <p className="label-caps">{k}</p>
                <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-white">{daysTo(d, now)}<span className="ml-1 text-[12px] font-normal text-slate-500">days</span></p>
                <p className="mt-1 text-[10px] tabular-nums text-slate-500">{new Date(d + "T12:00:00Z").toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented value={tier} onChange={setTier} options={TIERS.map((t) => ({ id: t.id, label: t.label }))} />
          <p className="text-[11px] text-slate-500">{tierInfo.scope} · conducted by {tierInfo.conductedBy}</p>
        </div>

        <section className="flex flex-wrap divide-x divide-white/[0.06] overflow-hidden rounded-2xl glass">
          <Metric k="INEC polling units" v={tot ? fmt(tot.pollingUnits) : "—"} sub={tot ? fmt(tot.lgas) + " LGAs · " + fmt(tot.wards) + " wards · 37 states" : undefined} />
          <Metric k="PU reporting" v={n ? pct(n.reported, n.puTotal) : "—"} bar={n ? n.reported / Math.max(1, n.puTotal) : 0} sub={n ? fmt(n.reported) + " reported" : undefined} />
          <Metric k="Verification rate" v={n && n.reported ? ((n.verified / n.reported) * 100).toFixed(1) + "%" : "—"} tone="text-emerald-300" sub={n ? fmt(n.verified) + " citizen-verified" : undefined} />
          <Metric k="Consensus confidence" v={n && n.reported ? String(n.confidence) : "—"} bar={n ? n.confidence / 100 : 0} barColor="#38bdf8" sub="evidence strength · 0–100" />
          <Metric k="Disputed" v={n ? fmt(n.disputed) : "—"} tone="text-rose-400" sub={n ? fmt(n.pending) + " pending quorum" : undefined} />
          <Metric k="Live uploads" v={fmt(data?.liveSubmissions ?? 0)} tone="text-sky-300" sub="citizen submissions" />
        </section>

        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-7" kicker={"Geographic map · " + tierInfo.label} title="Nigeria · 36 States + FCT"
            right={<Segmented size="sm" value={mode} onChange={setMode} options={[{ id: "coverage", label: "Reporting" }, { id: "leader", label: "Leading party" }]} />}>
            <ZoneFilter zone={zone} onZone={setZone} />
            <div className="mt-3">
              {data ? <NigeriaMap states={data.states} selected={stateCode} onSelect={(c) => setStateCode(c === stateCode ? null : c)} mode={mode} zone={zone} /> : <div className="aspect-[5/4] animate-pulse rounded-xl bg-white/[0.03]" />}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-2 tabular-nums">0%<span className="h-1.5 w-28 rounded-full" style={{ background: "linear-gradient(90deg,#22c55e22,#22c55e)" }} />reporting</span>
              <span className="ml-auto">Hatched = awaiting citizen reports · tap a state to drill into its INEC LGAs, wards &amp; PUs</span>
            </div>
          </Panel>

          <Panel className="lg:col-span-5" kicker="Official INEC candidates & citizen results" title={(sel ? sel.name : "National") + " · " + tierInfo.label}
            right={sel && <button onClick={() => setStateCode(null)} className="rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.14]">← National</button>}>
            {scope && data ? <RaceBoard race={data.race} t={scope} onConstituency={(c) => setConstituency(c || null)} /> : <div className="h-72 animate-pulse rounded-xl bg-white/[0.03]" />}
          </Panel>
        </div>

        {sel ? (
          <Panel kicker={sel.zone + " · INEC directory drill-down"} title={sel.name + " — LGAs, wards & polling units"}>
            <Drilldown state={{ code: sel.code, name: sel.name }} lgas={sel.lgas} tier={tier} onPU={setPu} />
          </Panel>
        ) : (
          <p className="text-center text-[12px] text-slate-500">Select a state on the map to browse its official INEC LGAs, registration areas (wards) and polling units.</p>
        )}

        <Panel kicker={"INEC register · " + PARTIES.length + " recognized political parties"} title="Registered Political Parties" right={<a href="https://inecnigeria.org/parties" target="_blank" rel="noreferrer" className="text-[11px] text-slate-400 underline decoration-dotted hover:text-white">inecnigeria.org/parties</a>}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PARTIES.map((p) => (
              <button key={p.acronym} onClick={() => setPartyOpen(partyOpen === p.acronym ? null : p.acronym)} className={"rounded-xl p-3 text-left transition hairline " + (partyOpen === p.acronym ? "bg-white/[0.06]" : "bg-white/[0.02] hover:bg-white/[0.04]")}>
                <div className="flex items-center gap-3">
                  <PartyLogo id={p.acronym} size={40} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white">{p.acronym}</p>
                    <p className="truncate text-[11px] text-slate-400">{p.name}</p>
                  </div>
                </div>
                {partyOpen === p.acronym && (
                  <div className="rise mt-3 space-y-1 text-[11px] leading-snug text-slate-400">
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

        <Panel kicker="Exit survey pulse · separate from tallies" title="Citizen Pulse" right={<span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Not a vote count</span>}>
          {data ? <SurveyPulse s={data.survey} /> : <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />}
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
              <li>Portraits — Wikimedia Commons (licensed); others show the party logo</li>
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
