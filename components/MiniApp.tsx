"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PARTIES, PARTY_BY_ID, STATES, TIERS, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import type { ConsensusStatus } from "@/lib/consensus";
import { Emblem, PartyBadge, PartyLogo, Portrait, Ring, STATUS_META, StatusChip, fmt } from "./ui";

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string } };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  HapticFeedback?: { notificationOccurred: (t: "success" | "error" | "warning") => void; impactOccurred: (s: "light" | "medium") => void; selectionChanged?: () => void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

type Step = 1 | 2 | 3 | 4;

interface SubmitResponse {
  ok: boolean;
  error?: string;
  submissionId: string;
  weight: number;
  breakdown: { video: number; photo: number; gps: number };
  evidenceBacked: boolean;
  gpsDistanceKm: number | null;
  duplicateMedia: boolean;
  matchingCitizens: number;
  pu: { code: string; name: string; ward: string; lga: string; state: string };
  race: string;
  consensus: { status: ConsensusStatus; reason: string; matchingEvidence: number; overruledUnsupported: number; totalSubmissions: number; winner: string | null; youMatchConsensus: boolean };
}

interface Media {
  hash: string;
  thumb: string | null;
  seconds: number | null;
  name: string;
}

async function sha256(file: File): Promise<string> {
  try {
    const d = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return "";
  }
}

function drawThumb(src: CanvasImageSource, w: number, h: number): string | null {
  const scale = Math.min(1, 360 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.6);
}

function imageThumb(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve(drawThumb(img, img.naturalWidth, img.naturalHeight));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function videoInfo(file: File): Promise<{ seconds: number | null; thumb: string | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.playsInline = true;
    let seconds: number | null = null;
    const done = (thumb: string | null) => {
      resolve({ seconds, thumb });
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => done(null), 6000);
    v.onloadedmetadata = () => {
      seconds = Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : null;
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
    };
    v.onseeked = () => {
      clearTimeout(timer);
      done(drawThumb(v, v.videoWidth || 320, v.videoHeight || 180));
    };
    v.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    v.src = url;
  });
}

function deviceId(): string {
  try {
    let id = localStorage.getItem("ourvoice_device");
    if (!id) {
      id = "d" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
      localStorage.setItem("ourvoice_device", id);
    }
    return id;
  } catch {
    return "d" + Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  }
}


const STEPS = ["Locate", "Count", "Proof", "Receipt"];
const EXPERIENCES = ["Smooth", "Long delays", "BVAS issues", "Irregularities seen"];
const ISSUES = ["Vote buying", "Late materials", "Intimidation", "Result sheet not posted", "Over-voting"];

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={"rounded-[20px] bg-[#11161d] hairline " + (className ?? "")}>{children}</div>;
}

function Chip({ on, onClick, children, tone }: { on: boolean; onClick: () => void; children: React.ReactNode; tone?: "rose" }) {
  return (
    <button
      onClick={onClick}
      className={
        "rounded-full px-3 py-2 text-[13px] font-medium transition active:scale-95 " +
        (on ? (tone === "rose" ? "bg-rose-500 text-white" : "bg-emerald-500 text-black") : "bg-white/[0.06] text-slate-300")
      }
    >
      {children}
    </button>
  );
}

interface Opt { code: string; name: string; n?: number }
interface PUOpt { code: string; name: string; lat: number | null; lng: number | null }
interface Near { code: string; name: string; stateCode: string; lga: string; ward: string; distanceKm: number }

export default function MiniApp() {
  const [tg, setTg] = useState<TgWebApp | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [stateCode, setStateCode] = useState("");
  const [lgaCode, setLgaCode] = useState("");
  const [wardCode, setWardCode] = useState("");
  const [puCode, setPuCode] = useState("");
  const [lgas, setLgas] = useState<Opt[]>([]);
  const [wards, setWards] = useState<Opt[]>([]);
  const [pus, setPus] = useState<PUOpt[]>([]);
  const [near, setNear] = useState<Near[]>([]);
  const [totals, setTotals] = useState<{ lgas: number; wards: number; pollingUnits: number } | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState("");
  const [pending, setPending] = useState<{ l: string; w: string; p: string } | null>(null);
  const [tier, setTier] = useState<TierId>("presidential");
  const [constituency, setConstituency] = useState("");
  const [race, setRace] = useState<Race | null>(null);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [accredited, setAccredited] = useState("");
  const [valid, setValid] = useState("");
  const [rejected, setRejected] = useState("");
  const [video, setVideo] = useState<Media | null>(null);
  const [photo, setPhoto] = useState<Media | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [surveyOn, setSurveyOn] = useState(false);
  const [votedFor, setVotedFor] = useState<string | null>(null);
  const [experience, setExperience] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = window.Telegram?.WebApp;
    if (w && w.initData) {
      w.ready();
      w.expand();
      try { w.setHeaderColor?.("#07090D"); w.setBackgroundColor?.("#07090D"); } catch {}
      setTg(w);
    }
    fetch("/api/inec/directory").then((r) => r.json()).then((j: { totals: { lgas: number; wards: number; pollingUnits: number } }) => setTotals(j.totals)).catch(() => setError("Could not reach the INEC directory. Check your connection."));
  }, []);

  useEffect(() => {
    setLgas([]); setLgaCode(""); setWards([]); setWardCode(""); setPus([]); setPuCode("");
    if (!stateCode) return;
    fetch("/api/inec/directory?state=" + stateCode).then((r) => r.json()).then((j: { lgas: { code: string; name: string; pollingUnits: number }[] }) => {
      setLgas(j.lgas.map((x) => ({ code: x.code, name: x.name, n: x.pollingUnits })));
      if (pending) setLgaCode(pending.l);
    }).catch(() => setError("Could not load LGAs."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateCode]);
  useEffect(() => {
    setWards([]); setWardCode(""); setPus([]); setPuCode("");
    if (!stateCode || !lgaCode) return;
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lgaCode).then((r) => r.json()).then((j: { wards: { code: string; name: string; pollingUnits: number }[] }) => {
      setWards(j.wards.map((x) => ({ code: x.code, name: x.name, n: x.pollingUnits })));
      if (pending) setWardCode(pending.w);
    }).catch(() => setError("Could not load wards."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lgaCode]);
  useEffect(() => {
    setPus([]); setPuCode("");
    if (!stateCode || !lgaCode || !wardCode) return;
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lgaCode + "&ward=" + wardCode).then((r) => r.json()).then((j: { pollingUnits: PUOpt[] }) => {
      setPus(j.pollingUnits);
      if (pending) { setPuCode(pending.p); setPending(null); }
    }).catch(() => setError("Could not load polling units."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wardCode]);

  useEffect(() => { setConstituency(""); }, [tier, stateCode]);
  useEffect(() => {
    setRace(null);
    if (!stateCode && tier !== "presidential") return;
    const qs = "tier=" + tier + (stateCode ? "&state=" + stateCode : "") + (constituency ? "&constituency=" + encodeURIComponent(constituency) : "");
    fetch("/api/inec/candidates?" + qs).then((r) => r.json()).then((j: Race) => { setRace(j); setVotes({}); }).catch(() => setError("Could not load the INEC candidate list."));
  }, [tier, stateCode, constituency]);

  const st = STATES.find((s) => s.code === stateCode);
  const lga = lgas.find((l) => l.code === lgaCode);
  const ward = wards.find((w) => w.code === wardCode);
  const pu = pus.find((p) => p.code === puCode);
  const ballot = race && (race.status === "published" || race.status === "siec") ? race.parties : [];
  const candidateOf = (pid: string) => race?.candidates.find((c) => c.party === pid);

  const nums = useMemo(() => {
    const v: Record<string, number> = {};
    for (const p of ballot) v[p] = Math.max(0, Math.floor(Number(votes[p] || 0)));
    const sum = Object.values(v).reduce((a, b) => a + b, 0);
    const a = Math.floor(Number(accredited || 0));
    const va = Math.floor(Number(valid || 0));
    const r = Math.floor(Number(rejected || 0));
    const errs: string[] = [];
    if (ballot.length === 0) errs.push("No official ballot for this election here yet.");
    if (sum === 0) errs.push("Enter the votes announced for each party.");
    if (accredited === "" || valid === "" || rejected === "") errs.push("Enter accredited, valid and rejected totals.");
    if (valid !== "" && sum !== va) errs.push("Party votes total " + fmt(sum) + " but valid votes is " + fmt(va) + ".");
    if (accredited !== "" && va + r > a) errs.push("Valid + rejected (" + fmt(va + r) + ") exceeds accredited (" + fmt(a) + ").");
    const sorted = [...ballot].sort((x, y) => v[y] - v[x]);
    const winner = sum > 0 && (sorted.length < 2 || v[sorted[0]] !== v[sorted[1]]) ? sorted[0] : null;
    return { v, sum, a, va, r, errs, winner, sumOk: valid !== "" && sum === va };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [votes, accredited, valid, rejected, race]);

  const gpsDist = gps && pu && pu.lat != null && pu.lng != null ? haversineKm(gps.lat, gps.lng, pu.lat, pu.lng) : null;
  const gpsOk = gpsDist != null && gpsDist <= 0.5;
  const weight = (video ? 45 : 0) + (photo ? 40 : 0) + (gpsOk ? 15 : 0);
  const meterColor = weight >= 85 ? "#22c55e" : weight >= 40 ? "#10b981" : weight > 0 ? "#f59e0b" : "#475569";

  function haptic(kind: "success" | "error" | "light" | "select") {
    const h = tg?.HapticFeedback;
    if (!h) return;
    if (kind === "light") h.impactOccurred("light");
    else if (kind === "select") h.selectionChanged?.();
    else h.notificationOccurred(kind);
  }

  function choose(n: Near) {
    const [, l, w] = n.code.split("/");
    setPending({ l, w, p: n.code });
    if (n.stateCode === stateCode) {
      // same state: drive the cascade from LGA
      if (lgaCode === l) { if (wardCode === w) { setPuCode(n.code); setPending(null); } else setWardCode(w); } else setLgaCode(l);
    } else setStateCode(n.stateCode);
    haptic("select");
  }

  function locate() {
    if (!navigator.geolocation) { setGpsMsg("GPS is not available on this device. Use the INEC selector below."); return; }
    setGpsMsg("Acquiring location…");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setGps(g);
        try {
          const r = await fetch("/api/inec/nearest?lat=" + g.lat + "&lng=" + g.lng, { cache: "no-store" });
          const j = (await r.json()) as { results?: Near[]; error?: string };
          if (!r.ok || !j.results?.length) { setGpsMsg(j.error ?? "No INEC polling unit with published coordinates near you. Use the selector."); return; }
          setNear(j.results);
          choose(j.results[0]);
          const d = j.results[0].distanceKm;
          setGpsMsg("Nearest INEC PU is " + (d < 1 ? Math.round(d * 1000) + " m" : d.toFixed(1) + " km") + " away. " + (d <= 0.5 ? "GPS proximity verified (+15)." : "Outside the 500 m radius — no GPS weight."));
          haptic("success");
        } catch { setGpsMsg("Could not search INEC polling units. Use the selector."); }
      },
      () => setGpsMsg("Location permission denied. Use the INEC selector below."),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function onVideo(file: File | undefined) {
    if (!file) return;
    setBusy("Processing video…");
    const [hash, info] = await Promise.all([sha256(file), videoInfo(file)]);
    setVideo({ hash, thumb: info.thumb, seconds: info.seconds, name: file.name });
    setBusy(null); haptic("light");
  }
  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ hash, thumb, seconds: null, name: file.name });
    setBusy(null); haptic("light");
  }
  function bump(id: string, d: number) {
    const cur = Math.max(0, Math.floor(Number(votes[id] || 0)));
    setVotes({ ...votes, [id]: String(Math.max(0, cur + d)) });
    haptic("select");
  }

  async function submit() {
    if (!pu) return;
    setBusy("Submitting to citizen consensus…");
    setError(null);
    try {
      const body = {
        puCode: pu.code, tier, constituency: constituency || null,
        initData: tg?.initData ?? "", telegramUserId: tg?.initDataUnsafe.user?.id, deviceId: deviceId(),
        votes: nums.v, accredited: nums.a, valid: nums.va, rejected: nums.r,
        hasVideo: !!video && (video.seconds == null || video.seconds <= 20), hasPhoto: !!photo,
        videoSeconds: video?.seconds ?? null, videoHash: video?.hash || null, photoHash: photo?.hash || null,
        videoThumb: video?.thumb ?? null, photoThumb: photo?.thumb ?? null,
        gps, survey: surveyOn ? { votedFor, experience, issues } : null,
      };
      const r = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json()) as SubmitResponse;
      if (!r.ok || !j.ok) throw new Error(j.error || "Submission failed");
      setResult(j); setStep(4); haptic("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setError((e as Error).message); haptic("error"); } finally { setBusy(null); }
  }

  function again() { setVideo(null); setPhoto(null); setResult(null); setError(null); setVotes({}); setStep(1); }

  const sel = "w-full appearance-none rounded-2xl bg-white/[0.05] px-4 py-3.5 text-[15px] text-white outline-none hairline transition focus:bg-white/[0.08] disabled:text-slate-600";
  const numIn = "w-full bg-transparent text-center text-[22px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600";

  return (
    <div className="mx-auto min-h-screen max-w-md pb-36">
      <header className="sticky top-0 z-20 glass px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ borderWidth: "0 0 1px 0" }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Emblem size={32} />
            <div>
              <p className="text-[15px] font-semibold leading-tight text-white">weRev Reporter</p>
              <p className="font-mono text-[10px] tracking-[0.12em] text-emerald-300/90">{tg ? "TELEGRAM · " + (tg.initDataUnsafe.user?.first_name ?? "CITIZEN").toUpperCase() : "WEB REPORTER"}</p>
            </div>
          </div>
          <Link href="/" className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[12px] font-medium text-slate-300">Live results</Link>
        </div>
        <div className="mt-3 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={"h-1 rounded-full transition " + (i + 1 <= step ? "bg-emerald-400" : "bg-white/[0.08]")} />
              <p className={"mt-1 text-[10px] font-medium " + (i + 1 === step ? "text-white" : "text-slate-500")}>{s}</p>
            </div>
          ))}
        </div>
      </header>

      <main className="space-y-3 px-4 pt-4">
        {step === 1 && (
          <section className="space-y-3 rise">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-white">Your polling unit</h2>
              <p className="mt-1 text-[13px] text-slate-400">Official INEC directory · {totals ? fmt(totals.pollingUnits) + " PUs · " + fmt(totals.wards) + " wards · " + fmt(totals.lgas) + " LGAs" : "loading…"}</p>
            </div>
            <Card className="p-4">
              <button onClick={locate} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-[15px] font-semibold text-black active:scale-[0.98]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
                Find nearest INEC polling unit
              </button>
              {gpsMsg && <p className="mt-2 text-center text-[12px] text-slate-400">{gpsMsg}</p>}
              {near.length > 1 && (
                <div className="mt-3 space-y-1">
                  {near.map((n) => (
                    <button key={n.code} onClick={() => choose(n)} className={"flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[12px] transition " + (puCode === n.code ? "bg-emerald-500/15 text-white" : "bg-white/[0.03] text-slate-300")}>
                      <span className="min-w-0 truncate">{n.name}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-500">{n.distanceKm < 1 ? Math.round(n.distanceKm * 1000) + " m" : n.distanceKm.toFixed(1) + " km"}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
            <Card className="space-y-2 p-4">
              <p className="label-caps">Or select manually</p>
              <select className={sel} value={stateCode} onChange={(e) => { setPending(null); setStateCode(e.target.value); }}>
                <option value="">State…</option>
                {[...STATES].sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
              <select className={sel} value={lgaCode} disabled={!lgas.length} onChange={(e) => { setPending(null); setLgaCode(e.target.value); }}>
                <option value="">Local Government Area…</option>
                {lgas.map((l) => <option key={l.code} value={l.code}>{l.code} · {titleCase(l.name)}</option>)}
              </select>
              <select className={sel} value={wardCode} disabled={!wards.length} onChange={(e) => { setPending(null); setWardCode(e.target.value); }}>
                <option value="">Ward / Registration Area…</option>
                {wards.map((w) => <option key={w.code} value={w.code}>{w.code} · {titleCase(w.name)}</option>)}
              </select>
              <select className={sel} value={puCode} disabled={!pus.length} onChange={(e) => setPuCode(e.target.value)}>
                <option value="">Polling Unit…</option>
                {pus.map((p) => <option key={p.code} value={p.code}>{p.code.split("/")[3]} · {p.name}</option>)}
              </select>
            </Card>
            {pu && st && (
              <Card className="p-4 rise">
                <p className="label-caps">Selected · INEC code</p>
                <p className="mt-1 font-mono text-[15px] text-emerald-300">{pu.code}</p>
                <p className="mt-1 text-[14px] font-medium text-white">{pu.name}</p>
                <p className="text-[12px] text-slate-400">{ward && titleCase(ward.name)} · {lga && titleCase(lga.name)} · {st.name}</p>
                <p className="mt-2 text-[11px] text-slate-500">{pu.lat != null ? "INEC coordinates " + pu.lat.toFixed(4) + ", " + pu.lng?.toFixed(4) + (gpsDist != null ? " · you are " + (gpsDist < 1 ? Math.round(gpsDist * 1000) + " m" : gpsDist.toFixed(1) + " km") + " away" : "") : "INEC has not published coordinates for this PU — GPS weight unavailable."}</p>
                <p className="mt-2 text-[11px] text-slate-500">Status: Awaiting Election Day Reports until citizens submit.</p>
              </Card>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3 rise">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-white">Announced result</h2>
              <p className="mt-1 text-[13px] text-slate-400">Copy the figures read out at {pu?.name ?? "your PU"}.</p>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {TIERS.map((t) => <Chip key={t.id} on={tier === t.id} onClick={() => setTier(t.id)}>{t.label}</Chip>)}
            </div>
            {race && race.constituencies.length > 0 && (
              <select className={sel} value={constituency} onChange={(e) => setConstituency(e.target.value)}>
                <option value="">{tier === "senate" ? "Your senatorial district…" : "Your federal constituency…"}</option>
                {race.constituencies.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
              </select>
            )}
            {!race && <div className="h-24 animate-pulse rounded-[20px] bg-white/[0.03]" />}
            {race && ballot.length === 0 && (
              <Card className="p-4">
                <p className="text-[14px] font-semibold text-white">{race.status === "select-constituency" ? "Choose your constituency" : race.status === "none" ? "No INEC election here" : "Official INEC Candidate List Pending"}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{race.note}</p>
              </Card>
            )}
            {race && ballot.length > 0 && (
              <>
                <p className="px-1 text-[11px] text-slate-500">{race.label} · {ballot.length} parties on the {race.status === "siec" ? "SIEC" : "INEC"} ballot</p>
                <Card className="divide-y divide-white/[0.05]">
                  {ballot.map((pid) => {
                    const c = candidateOf(pid);
                    return (
                      <div key={pid} className="flex items-center gap-3 px-3 py-2.5">
                        {c ? <Portrait src={c.portrait?.src} partyId={pid} label={c.name} size={36} /> : <PartyLogo id={pid} size={36} />}
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-white">{pid}</p>
                          <p className="truncate text-[11px] text-slate-400">{c ? (c.name ? titleCase(c.name) : "Court order · name not listed") : PARTY_BY_ID[pid]?.name}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button onClick={() => bump(pid, -1)} className="h-9 w-9 rounded-full bg-white/[0.06] text-[18px] text-slate-300 active:scale-90">−</button>
                          <input inputMode="numeric" value={votes[pid] ?? ""} onChange={(e) => setVotes({ ...votes, [pid]: e.target.value.replace(/\D/g, "") })} placeholder="0" className="w-16 bg-transparent text-center text-[18px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600" />
                          <button onClick={() => bump(pid, 1)} className="h-9 w-9 rounded-full bg-white/[0.06] text-[18px] text-slate-300 active:scale-90">+</button>
                        </div>
                      </div>
                    );
                  })}
                </Card>
                <div className="grid grid-cols-3 gap-2">
                  {([["Accredited", accredited, setAccredited], ["Valid", valid, setValid], ["Rejected", rejected, setRejected]] as const).map(([k, v, set]) => (
                    <Card key={k} className="px-2 py-3">
                      <p className="text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500">{k}</p>
                      <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ""))} placeholder="0" className={numIn} />
                    </Card>
                  ))}
                </div>
                <p className={"px-1 text-[12px] " + (nums.sumOk ? "text-emerald-300" : "text-slate-500")}>Party total {fmt(nums.sum)}{valid !== "" ? (nums.sumOk ? " ✓ matches valid votes" : " ≠ valid " + fmt(nums.va)) : ""}</p>
                {nums.errs.length > 0 && nums.sum > 0 && <p className="px-1 text-[12px] text-amber-300">{nums.errs[0]}</p>}
              </>
            )}
          </section>
        )}

        {step === 3 && (
          <section className="space-y-3 rise">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-white">Proof</h2>
              <p className="mt-1 text-[13px] text-slate-400">Evidence makes your report count toward consensus.</p>
            </div>
            <Card className="flex items-center gap-4 p-4">
              <Ring value={weight} color={meterColor} size={64} />
              <div className="text-[12px] text-slate-400">
                <p className="text-[14px] font-semibold text-white">Confidence {weight}/100</p>
                <p>Video +45 · Form EC8A photo +40 · GPS ≤ 500 m +15</p>
              </div>
            </Card>
            <div className="grid grid-cols-2 gap-2">
              <label className="block cursor-pointer">
                <Card className={"flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden p-2 text-center " + (video ? "ring-1 ring-emerald-400/50" : "")}>
                  {video?.thumb ? <img src={video.thumb} alt="" className="h-full w-full rounded-xl object-cover" /> : (<><span className="text-[26px]">🎥</span><span className="text-[12px] font-medium text-white">Announcement video</span><span className="text-[10px] text-slate-500">≤ 20 s · +45</span></>)}
                </Card>
                <input type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => onVideo(e.target.files?.[0])} />
              </label>
              <label className="block cursor-pointer">
                <Card className={"flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden p-2 text-center " + (photo ? "ring-1 ring-emerald-400/50" : "")}>
                  {photo?.thumb ? <img src={photo.thumb} alt="" className="h-full w-full rounded-xl object-cover" /> : (<><span className="text-[26px]">📄</span><span className="text-[12px] font-medium text-white">Form EC8A photo</span><span className="text-[10px] text-slate-500">result sheet · +40</span></>)}
                </Card>
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
              </label>
            </div>
            <Card className="flex items-center justify-between p-4">
              <div className="text-[12px]"><p className="font-medium text-white">GPS proximity</p><p className="text-slate-500">{gpsDist == null ? "Use “Find nearest” on step 1" : (gpsDist < 1 ? Math.round(gpsDist * 1000) + " m" : gpsDist.toFixed(1) + " km") + " from the INEC PU"}</p></div>
              <span className={"rounded-full px-2.5 py-1 text-[11px] font-semibold " + (gpsOk ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.06] text-slate-500")}>{gpsOk ? "+15" : "0"}</span>
            </Card>
            <Card className="p-4">
              <button onClick={() => setSurveyOn(!surveyOn)} className="flex w-full items-center justify-between text-left">
                <span><span className="block text-[14px] font-medium text-white">Optional exit survey</span><span className="text-[11px] text-slate-500">Anonymous · never added to tallies</span></span>
                <span className={"h-6 w-10 rounded-full p-0.5 transition " + (surveyOn ? "bg-emerald-500" : "bg-white/[0.1]")}><span className={"block h-5 w-5 rounded-full bg-white transition " + (surveyOn ? "translate-x-4" : "")} /></span>
              </button>
              {surveyOn && (
                <div className="mt-3 space-y-3 rise">
                  <div>
                    <p className="mb-1.5 text-[12px] text-slate-400">Who did you vote for?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(ballot.length ? ballot : PARTIES.map((p) => p.acronym)).map((pid) => <Chip key={pid} on={votedFor === pid} onClick={() => setVotedFor(pid)}>{pid}</Chip>)}
                      <Chip on={votedFor === "prefer-not"} onClick={() => setVotedFor("prefer-not")}>Prefer not to say</Chip>
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[12px] text-slate-400">How was voting?</p>
                    <div className="flex flex-wrap gap-1.5">{EXPERIENCES.map((x) => <Chip key={x} on={experience === x} onClick={() => setExperience(x)}>{x}</Chip>)}</div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[12px] text-slate-400">Did you witness…</p>
                    <div className="flex flex-wrap gap-1.5">{ISSUES.map((x) => <Chip key={x} tone="rose" on={issues.includes(x)} onClick={() => setIssues(issues.includes(x) ? issues.filter((y) => y !== x) : [...issues, x])}>{x}</Chip>)}</div>
                  </div>
                </div>
              )}
            </Card>
          </section>
        )}

        {step === 4 && result && (
          <section className="space-y-3 rise">
            <Card className="p-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-[26px] text-emerald-300">✓</div>
              <h2 className="mt-3 text-[22px] font-semibold text-white">Report received</h2>
              <p className="mt-1 text-[12px] text-slate-400">{result.race} · {result.pu.name}</p>
              <p className="font-mono text-[11px] text-slate-500">{result.pu.code} · {result.submissionId}</p>
            </Card>
            <Card className="space-y-2 p-4 text-[13px]">
              <div className="flex items-center justify-between"><span className="text-slate-400">PU status</span><StatusChip status={result.consensus.status} /></div>
              <p className="text-[12px] text-slate-500">{result.consensus.reason}</p>
              <div className="flex justify-between"><span className="text-slate-400">Your evidence weight</span><span className="tabular-nums text-white">{result.weight} (video {result.breakdown.video} · photo {result.breakdown.photo} · GPS {result.breakdown.gps})</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Citizens matching you</span><span className="tabular-nums text-white">{result.matchingCitizens}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Reports at this PU</span><span className="tabular-nums text-white">{result.consensus.totalSubmissions}</span></div>
              {result.consensus.winner && <div className="flex justify-between"><span className="text-slate-400">Consensus leader</span><PartyBadge id={result.consensus.winner} small /></div>}
              {result.duplicateMedia && <p className="text-[12px] text-amber-300">This media was already used by another reporter, so it earned no weight.</p>}
              <p className="pt-1 text-[11px]" style={{ color: STATUS_META[result.consensus.status].hex }}>{STATUS_META[result.consensus.status].label}</p>
            </Card>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/" className="rounded-[20px] bg-emerald-500 py-3.5 text-center text-[13px] font-semibold text-black">View live results</Link>
              <button onClick={again} className="rounded-[20px] bg-white/[0.06] py-3.5 text-[13px] font-medium text-white active:scale-[0.98]">Report another race</button>
            </div>
          </section>
        )}

        {error && <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200 ring-1 ring-rose-500/25">{error}</p>}
      </main>

      {step < 4 && (
        <footer className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md glass px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3" style={{ borderWidth: "1px 0 0 0" }}>
          {busy && <p className="mb-2 text-center text-[12px] text-slate-400">{busy}</p>}
          <div className="flex gap-2">
            {step > 1 && <button onClick={() => setStep((step - 1) as Step)} className="rounded-[18px] bg-white/[0.08] px-6 py-4 text-[15px] font-semibold text-white active:scale-[0.98]">Back</button>}
            {step === 1 && <button disabled={!pu} onClick={() => setStep(2)} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:bg-white/[0.08] disabled:text-slate-500">Continue</button>}
            {step === 2 && <button disabled={nums.errs.length > 0} onClick={() => setStep(3)} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:bg-white/[0.08] disabled:text-slate-500">Continue</button>}
            {step === 3 && <button disabled={!!busy} onClick={submit} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:opacity-50">{weight >= 40 ? "Submit · confidence " + weight : "Submit text-only report"}</button>}
          </div>
        </footer>
      )}
    </div>
  );
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371, r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
