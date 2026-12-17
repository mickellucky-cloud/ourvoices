"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, type TierId } from "@/lib/data";
import type { PUTree } from "@/lib/store";
import type { ConsensusStatus } from "@/lib/consensus";
import { Emblem, PartyBadge, Ring, STATUS_META, StatusChip, fmt } from "./ui";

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
  telegramVerified: boolean;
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

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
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

export default function MiniApp() {
  const [tg, setTg] = useState<TgWebApp | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [tree, setTree] = useState<PUTree | null>(null);
  const [stateCode, setStateCode] = useState("");
  const [lgaId, setLgaId] = useState("");
  const [wardId, setWardId] = useState("");
  const [puId, setPuId] = useState("");
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState("");
  const [tier, setTier] = useState<TierId>("presidential");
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
  const [submittedAt, setSubmittedAt] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = window.Telegram?.WebApp;
    if (w && w.initData) {
      w.ready();
      w.expand();
      try {
        w.setHeaderColor?.("#07090D");
        w.setBackgroundColor?.("#07090D");
      } catch {}
      setTg(w);
    }
    fetch("/api/polling-units", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: PUTree) => setTree(j))
      .catch(() => setError("Could not load polling units. Check your connection."));
  }, []);

  const st = tree?.states.find((s) => s.code === stateCode);
  const lga = st?.lgas.find((l) => l.id === lgaId);
  const ward = lga?.wards.find((w) => w.id === wardId);
  const pu = ward?.pus.find((p) => p.id === puId);

  const nums = useMemo(() => {
    const v: Record<string, number> = {};
    for (const p of PARTIES) v[p.id] = Math.max(0, Math.floor(Number(votes[p.id] || 0)));
    const sum = Object.values(v).reduce((a, b) => a + b, 0);
    const a = Math.floor(Number(accredited || 0));
    const va = Math.floor(Number(valid || 0));
    const r = Math.floor(Number(rejected || 0));
    const errs: string[] = [];
    if (sum === 0) errs.push("Enter the votes announced for each party.");
    if (accredited === "" || valid === "" || rejected === "") errs.push("Enter accredited, valid and rejected totals.");
    if (valid !== "" && sum !== va) errs.push("Party votes total " + fmt(sum) + " but valid votes is " + fmt(va) + ".");
    if (accredited !== "" && va + r > a) errs.push("Valid + rejected (" + fmt(va + r) + ") exceeds accredited (" + fmt(a) + ").");
    const sorted = [...PARTIES].sort((x, y) => v[y.id] - v[x.id]);
    const winner = sum > 0 && v[sorted[0].id] !== v[sorted[1].id] ? sorted[0].id : null;
    return { v, sum, a, va, r, errs, winner, sumOk: valid !== "" && sum === va };
  }, [votes, accredited, valid, rejected]);

  const gpsOk = !!(gps && pu && km(gps, pu) <= 30);
  const weight = (video ? 45 : 0) + (photo ? 40 : 0) + (gpsOk ? 15 : 0);
  const meterColor = weight >= 85 ? "#22c55e" : weight >= 40 ? "#10b981" : weight > 0 ? "#f59e0b" : "#475569";

  function haptic(kind: "success" | "error" | "light" | "select") {
    const h = tg?.HapticFeedback;
    if (!h) return;
    if (kind === "light") h.impactOccurred("light");
    else if (kind === "select") h.selectionChanged?.();
    else h.notificationOccurred(kind);
  }

  function locate() {
    if (!navigator.geolocation) {
      setGpsMsg("GPS is not available on this device. Use the manual selector.");
      return;
    }
    setGpsMsg("Acquiring location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setGps(g);
        if (!tree) return;
        let best: { d: number; s: string; l: string; w: string; p: string; name: string } | null = null;
        for (const s of tree.states)
          for (const l of s.lgas)
            for (const w of l.wards)
              for (const p of w.pus) {
                const d = km(g, p);
                if (!best || d < best.d) best = { d, s: s.code, l: l.id, w: w.id, p: p.id, name: p.name };
              }
        if (best) {
          setStateCode(best.s);
          setLgaId(best.l);
          setWardId(best.w);
          setPuId(best.p);
          setGpsMsg("Nearest PU " + best.d.toFixed(1) + " km away. " + (best.d <= 30 ? "GPS proximity verified (+15)." : "Too far for GPS weight — confirm manually."));
          haptic("success");
        }
      },
      () => setGpsMsg("Location permission denied. Use the manual selector."),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function onVideo(file: File | undefined) {
    if (!file) return;
    setBusy("Processing video…");
    const [hash, info] = await Promise.all([sha256(file), videoInfo(file)]);
    setVideo({ hash, thumb: info.thumb, seconds: info.seconds, name: file.name });
    setBusy(null);
    haptic("light");
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ hash, thumb, seconds: null, name: file.name });
    setBusy(null);
    haptic("light");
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
        puId: pu.id,
        tier,
        initData: tg?.initData ?? "",
        telegramUserId: tg?.initDataUnsafe.user?.id,
        deviceId: deviceId(),
        votes: nums.v,
        accredited: nums.a,
        valid: nums.va,
        rejected: nums.r,
        hasVideo: !!video && (video.seconds == null || video.seconds <= 20),
        hasPhoto: !!photo,
        videoSeconds: video?.seconds ?? null,
        videoHash: video?.hash || null,
        photoHash: photo?.hash || null,
        videoThumb: video?.thumb ?? null,
        photoThumb: photo?.thumb ?? null,
        gps,
        survey: surveyOn ? { votedFor, experience, issues } : null,
      };
      const r = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json()) as SubmitResponse;
      if (!r.ok || !j.ok) throw new Error(j.error || "Submission failed");
      setResult(j);
      setSubmittedAt(Date.now());
      setStep(4);
      haptic("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
      haptic("error");
    } finally {
      setBusy(null);
    }
  }

  function again(newIdentity: boolean) {
    if (newIdentity) {
      try {
        localStorage.removeItem("ourvoice_device");
      } catch {}
    }
    setVideo(null);
    setPhoto(null);
    setResult(null);
    setError(null);
    setStep(newIdentity ? 2 : 1);
  }

  const sel =
    "w-full appearance-none rounded-2xl bg-white/[0.05] px-4 py-3.5 text-[15px] text-white outline-none hairline transition focus:bg-white/[0.08] disabled:text-slate-600";
  const numIn = "w-full bg-transparent text-center text-[22px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600";

  return (
    <div className="mx-auto min-h-screen max-w-md pb-36">
      {/* Sheet header + stepper */}
      <header className="sticky top-0 z-20 glass px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ borderWidth: "0 0 1px 0" }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Emblem size={32} />
            <div>
              <p className="text-[15px] font-semibold leading-tight text-white">weRev Reporter</p>
              <p className="text-[11px] text-slate-400">OurVoice · Citizen Election Monitor</p>
            </div>
          </div>
          <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] text-slate-300">
            {tg ? "TELEGRAM" + (tg.initDataUnsafe.user?.first_name ? " · " + tg.initDataUnsafe.user.first_name.toUpperCase() : "") : "BROWSER"}
          </span>
        </div>
        <ol className="mt-3 grid grid-cols-4 gap-1.5">
          {STEPS.map((s, i) => {
            const n = i + 1;
            return (
              <li key={s}>
                <div className="h-[3px] overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full rounded-full bg-emerald-400 transition-all duration-500" style={{ width: n <= step ? "100%" : "0%" }} />
                </div>
                <span className={"mt-1.5 block text-[11px] font-medium " + (n === step ? "text-white" : n < step ? "text-emerald-300/80" : "text-slate-500")}>{s}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <div className="mx-4 mt-3 flex items-center gap-2 rounded-2xl bg-amber-400/[0.07] px-3 py-2 text-[11px] text-amber-200/90 ring-1 ring-amber-400/20">
        <span className="font-semibold tracking-wide">UNOFFICIAL</span>
        <span className="text-amber-200/70">Demo parties are fictional. Report only what was publicly announced at your PU.</span>
      </div>

      <main className="space-y-4 px-4 pt-4">
        {step === 1 && (
          <section className="rise space-y-3">
            <h2 className="text-[28px] font-bold tracking-tight text-white">Locate your polling unit</h2>
            <button onClick={locate} className="flex w-full items-center justify-between rounded-[20px] bg-emerald-500 px-5 py-4 text-black transition active:scale-[0.98]">
              <span className="flex items-center gap-3 text-[15px] font-semibold">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="7.5" /></svg>
                Use my GPS location
              </span>
              <span className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-semibold">+15 trust</span>
            </button>
            {gpsMsg && (
              <p className="rounded-xl bg-white/[0.04] px-3 py-2 text-[12px] text-slate-300">
                {gpsMsg}
                {gps && <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-slate-500">{gps.lat.toFixed(5)}, {gps.lng.toFixed(5)} · ±{Math.round(gps.accuracy)}m</span>}
              </p>
            )}
            <p className="label-caps pt-2">Or select manually</p>
            <select className={sel} value={stateCode} onChange={(e) => { setStateCode(e.target.value); setLgaId(""); setWardId(""); setPuId(""); }}>
              <option value="">State</option>
              {tree?.states.map((s) => <option key={s.code} value={s.code}>{s.name} · {s.zone}</option>)}
            </select>
            <select className={sel} value={lgaId} disabled={!st} onChange={(e) => { setLgaId(e.target.value); setWardId(""); setPuId(""); }}>
              <option value="">Local Government Area</option>
              {st?.lgas.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select className={sel} value={wardId} disabled={!lga} onChange={(e) => { setWardId(e.target.value); setPuId(""); }}>
              <option value="">Ward</option>
              {lga?.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <select className={sel} value={puId} disabled={!ward} onChange={(e) => setPuId(e.target.value)}>
              <option value="">Polling unit</option>
              {ward?.pus.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
            {pu && (
              <Card className="rise p-4">
                <p className="label-caps !text-emerald-300/80">Selected polling unit</p>
                <p className="mt-1 text-[16px] font-semibold text-white">{pu.name}</p>
                <p className="font-mono text-[11px] text-slate-400">{pu.code}</p>
                <p className="mt-1 text-[12px] text-slate-500">{ward?.name} · {lga?.name} · {st?.name}</p>
                <p className="mt-1 font-mono text-[10px] tabular-nums text-slate-600">{pu.lat.toFixed(5)}, {pu.lng.toFixed(5)}</p>
              </Card>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="rise space-y-3">
            <h2 className="text-[28px] font-bold tracking-tight text-white">Announced count</h2>
            <div className="no-scrollbar -mx-4 overflow-x-auto px-4">
              <div className="inline-flex rounded-2xl bg-white/[0.05] p-1 hairline">
                {TIERS.map((t) => (
                  <button key={t.id} onClick={() => { setTier(t.id); haptic("select"); }} className={"shrink-0 rounded-xl px-3.5 py-2 text-[13px] font-medium transition " + (tier === t.id ? "bg-white/[0.14] text-white" : "text-slate-400")}>
                    {t.short}
                  </button>
                ))}
              </div>
            </div>

            <Card className="divide-y divide-white/[0.06]">
              {PARTIES.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-24">
                    <PartyBadge id={p.id} />
                    <p className="mt-1 truncate text-[11px] text-slate-500">{p.name}</p>
                  </div>
                  <div className="flex flex-1 items-center rounded-2xl bg-white/[0.04] hairline">
                    <button onClick={() => bump(p.id, -1)} className="h-12 w-12 shrink-0 text-xl text-slate-400 active:text-white" aria-label={"Decrease " + p.short}>−</button>
                    <input inputMode="numeric" pattern="[0-9]*" className={numIn} placeholder="0" value={votes[p.id] ?? ""} onChange={(e) => setVotes({ ...votes, [p.id]: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
                    <button onClick={() => bump(p.id, 1)} className="h-12 w-12 shrink-0 text-xl text-slate-400 active:text-white" aria-label={"Increase " + p.short}>+</button>
                  </div>
                </div>
              ))}
            </Card>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Accredited", accredited, setAccredited],
                  ["Valid", valid, setValid],
                  ["Rejected", rejected, setRejected],
                ] as [string, string, (v: string) => void][]
              ).map(([label, val, set]) => (
                <Card key={label} className="px-2 py-2.5 text-center">
                  <p className="label-caps">{label}</p>
                  <input inputMode="numeric" pattern="[0-9]*" className={numIn + " mt-1 !text-[18px]"} placeholder="0" value={val} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                </Card>
              ))}
            </div>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="label-caps">Live sum check</p>
                <p className="mt-1 text-[15px] font-semibold tabular-nums text-white">
                  {fmt(nums.sum)} <span className="text-slate-500">/ {valid === "" ? "—" : fmt(nums.va)} valid</span>
                </p>
              </div>
              {nums.sumOk ? (
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-300">✓ Balanced</span>
              ) : (
                <button onClick={() => setValid(String(nums.sum))} className="rounded-full bg-white/[0.08] px-3 py-1.5 text-[12px] font-medium text-white active:scale-95">Use {fmt(nums.sum)}</button>
              )}
            </Card>

            <Card className="p-4">
              <p className="label-caps">PU winner preview</p>
              <div className="mt-2 flex items-center justify-between">
                {nums.winner ? (
                  <span className="flex items-center gap-2 text-[16px] font-semibold text-white"><PartyBadge id={nums.winner} /> {PARTY_BY_ID[nums.winner].name}</span>
                ) : (
                  <span className="text-[14px] text-slate-500">{nums.sum > 0 ? "Tie at the top" : "Awaiting counts"}</span>
                )}
                {nums.winner && <span className="text-[13px] tabular-nums text-slate-400">{((nums.v[nums.winner] / Math.max(1, nums.sum)) * 100).toFixed(1)}%</span>}
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
                {PARTIES.map((p) => <div key={p.id} className="transition-all duration-500" style={{ width: (nums.sum ? (nums.v[p.id] / nums.sum) * 100 : 0) + "%", backgroundColor: p.color }} />)}
              </div>
            </Card>

            {nums.errs.length > 0 && (nums.sum > 0 || accredited !== "") && (
              <ul className="space-y-1 px-1 text-[12px] text-rose-300">
                {nums.errs.map((e) => <li key={e}>• {e}</li>)}
              </ul>
            )}
          </section>
        )}

        {step === 3 && (
          <section className="rise space-y-3">
            <h2 className="text-[28px] font-bold tracking-tight text-white">Capture proof</h2>

            <Card className="flex items-center gap-4 p-4">
              <Ring value={weight} color={meterColor} label="conf." />
              <div className="flex-1">
                <p className="text-[15px] font-semibold text-white">Evidence Confidence</p>
                <p className="mt-0.5 text-[12px] leading-snug text-slate-400">
                  {weight >= 40 ? "Evidence-backed — counts toward quorum." : "Text-only reports never lock or override a PU."}
                </p>
                <div className="mt-2 flex gap-1.5 text-[10px] font-semibold">
                  <span className={"rounded-full px-2 py-0.5 " + (video ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.05] text-slate-500")}>VIDEO 45</span>
                  <span className={"rounded-full px-2 py-0.5 " + (photo ? "bg-teal-300/15 text-teal-200" : "bg-white/[0.05] text-slate-500")}>EC8A 40</span>
                  <span className={"rounded-full px-2 py-0.5 " + (gpsOk ? "bg-sky-400/15 text-sky-300" : "bg-white/[0.05] text-slate-500")}>GPS 15</span>
                </div>
              </div>
            </Card>

            {[
              { kind: "video" as const, m: video, title: "10-second announcement video", hint: "Presiding officer announcing the PU result", pts: 45, accept: "video/*", icon: "M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14M5 18h8a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2z" },
              { kind: "photo" as const, m: photo, title: "Form EC8A / posted tally photo", hint: "Full sheet, signatures and stamp visible", pts: 40, accept: "image/*", icon: "M9 12h6M9 16h6M9 8h2M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" },
            ].map((x) => (
              <label key={x.kind} className={"flex cursor-pointer items-center gap-4 rounded-[20px] p-4 transition active:scale-[0.99] " + (x.m ? "bg-emerald-500/[0.08] ring-1 ring-emerald-400/30" : "bg-[#11161d] hairline")}>
                <input type="file" accept={x.accept} capture="environment" className="hidden" onChange={(e) => (x.kind === "video" ? onVideo(e.target.files?.[0]) : onPhoto(e.target.files?.[0]))} />
                <div className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.05]">
                  {x.m?.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.m.thumb} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={x.m ? "#34d399" : "#64748b"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={x.icon} /></svg>
                  )}
                  {x.kind === "video" && x.m?.seconds != null && <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[9px] tabular-nums text-white">{x.m.seconds}s</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-white">{x.title}</p>
                  <p className="truncate text-[12px] text-slate-400">{x.m ? (x.kind === "video" && x.m.seconds != null && x.m.seconds > 20 ? "Too long — keep it ~10s" : "Attached · tap to replace") : x.hint}</p>
                </div>
                <span className={"shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums " + (x.m ? "bg-emerald-400 text-black" : "bg-white/[0.06] text-slate-300")}>{x.m ? "✓ +" + x.pts : "+" + x.pts}</span>
              </label>
            ))}

            <Card className="flex items-center justify-between px-4 py-3">
              <span className="text-[13px] text-slate-300">GPS proximity</span>
              <span className={"text-[12px] font-medium " + (gpsOk ? "text-sky-300" : "text-slate-500")}>{gps && pu ? (gpsOk ? "Verified · " + km(gps, pu).toFixed(1) + " km · +15" : "Too far (0)") : "Not shared — add in Step 1"}</span>
            </Card>

            <Card className="p-4">
              <label className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-semibold text-white">Anonymous exit survey</span>
                  <span className="text-[12px] text-slate-400">Optional · stored separately · never added to tallies</span>
                </span>
                <span className={"relative h-[31px] w-[51px] shrink-0 rounded-full transition " + (surveyOn ? "bg-emerald-500" : "bg-white/[0.14]")}>
                  <input type="checkbox" checked={surveyOn} onChange={(e) => setSurveyOn(e.target.checked)} className="absolute inset-0 opacity-0" />
                  <span className={"absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all " + (surveyOn ? "left-[22px]" : "left-[2px]")} />
                </span>
              </label>
              {surveyOn && (
                <div className="rise mt-4 space-y-4">
                  <div>
                    <p className="label-caps mb-2">Who did you vote for?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[...PARTIES.map((p) => p.id), "prefer-not"].map((id) => (
                        <Chip key={id} on={votedFor === id} onClick={() => setVotedFor(votedFor === id ? null : id)}>{id === "prefer-not" ? "Prefer not to say" : PARTY_BY_ID[id].short}</Chip>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="label-caps mb-2">How was voting?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {EXPERIENCES.map((x) => <Chip key={x} on={experience === x} onClick={() => setExperience(experience === x ? null : x)}>{x}</Chip>)}
                    </div>
                  </div>
                  <div>
                    <p className="label-caps mb-2">Witnessed any of these?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ISSUES.map((x) => <Chip key={x} tone="rose" on={issues.includes(x)} onClick={() => setIssues(issues.includes(x) ? issues.filter((i) => i !== x) : [...issues, x])}>{x}</Chip>)}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </section>
        )}

        {step === 4 && result && (
          <section className="rise space-y-3">
            <div className="flex flex-col items-center pt-2 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: STATUS_META[result.consensus.status].hex + "22", boxShadow: "0 0 32px " + STATUS_META[result.consensus.status].hex + "55" }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={STATUS_META[result.consensus.status].hex} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </div>
              <h2 className="mt-3 text-[24px] font-bold tracking-tight text-white">Report received</h2>
              <p className="text-[13px] text-slate-400">Consensus Telemetry Receipt</p>
            </div>

            <Card className="overflow-hidden">
              <div className="flex items-center gap-4 p-4">
                <Ring value={result.weight} color={result.evidenceBacked ? "#22c55e" : "#f59e0b"} label="weight" />
                <div className="flex-1">
                  <StatusChip status={result.consensus.status} />
                  <p className="mt-2 text-[12px] leading-snug text-slate-400">{result.consensus.reason}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 divide-x divide-white/[0.06] hairline-t">
                {[
                  [result.matchingCitizens, "matched you"],
                  [result.consensus.matchingEvidence, "lead proofs"],
                  [result.consensus.totalSubmissions, "total reports"],
                ].map(([v, k]) => (
                  <div key={k as string} className="py-3 text-center">
                    <p className="text-[20px] font-semibold tabular-nums text-white">{v as number}</p>
                    <p className="text-[10px] text-slate-500">{k as string}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4 font-mono text-[11px]">
              {[
                ["RECEIPT", result.submissionId.slice(-12).toUpperCase()],
                ["TIMESTAMP", new Date(submittedAt).toISOString().replace("T", " ").slice(0, 19) + "Z"],
                ["PU", pu?.code ?? ""],
                ["TIER", (TIERS.find((t) => t.id === tier)?.label ?? "").toUpperCase()],
                ["VIDEO / EC8A / GPS", "+" + result.breakdown.video + " / +" + result.breakdown.photo + " / +" + result.breakdown.gps],
                ["GPS DISTANCE", result.gpsDistanceKm != null ? result.gpsDistanceKm + " KM" : "—"],
                ["IDENTITY", result.telegramVerified ? "TELEGRAM · SIGNED" : tg ? "TELEGRAM · UNSIGNED" : "BROWSER DEVICE"],
                ["CONSENSUS MATCH", result.consensus.youMatchConsensus ? "YES" : "NO · LOGGED"],
                ["PU WINNER", result.consensus.winner ? PARTY_BY_ID[result.consensus.winner].short : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-1 hairline-b last:border-0">
                  <span className="text-slate-500">{k}</span>
                  <span className="tabular-nums text-slate-200">{v}</span>
                </div>
              ))}
              {result.duplicateMedia && <p className="mt-2 text-rose-300">MEDIA MATCHED ANOTHER CITIZEN&apos;S UPLOAD · NO WEIGHT</p>}
            </Card>

            <Link href="/" className="block rounded-[20px] bg-emerald-500 py-4 text-center text-[15px] font-semibold text-black active:scale-[0.98]">View live results</Link>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => again(false)} className="rounded-[20px] bg-white/[0.06] py-3.5 text-[13px] font-medium text-white active:scale-[0.98]">Report another</button>
              {!tg && <button onClick={() => again(true)} className="rounded-[20px] bg-white/[0.06] py-3.5 text-[13px] font-medium text-white active:scale-[0.98]">Demo: new citizen</button>}
            </div>
          </section>
        )}

        {error && <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200 ring-1 ring-rose-500/25">{error}</p>}
      </main>

      {step < 4 && (
        <footer className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md glass px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3" style={{ borderWidth: "1px 0 0 0" }}>
          {busy && <p className="mb-2 text-center text-[12px] text-slate-400">{busy}</p>}
          <div className="flex gap-2">
            {step > 1 && (
              <button onClick={() => setStep((step - 1) as Step)} className="rounded-[18px] bg-white/[0.08] px-6 py-4 text-[15px] font-semibold text-white active:scale-[0.98]">Back</button>
            )}
            {step === 1 && <button disabled={!pu} onClick={() => setStep(2)} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:bg-white/[0.08] disabled:text-slate-500">Continue</button>}
            {step === 2 && <button disabled={nums.errs.length > 0} onClick={() => setStep(3)} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:bg-white/[0.08] disabled:text-slate-500">Continue</button>}
            {step === 3 && (
              <button disabled={!!busy} onClick={submit} className="flex-1 rounded-[18px] bg-emerald-500 py-4 text-[15px] font-semibold text-black transition active:scale-[0.98] disabled:opacity-50">
                {weight >= 40 ? "Submit · confidence " + weight : "Submit text-only report"}
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
