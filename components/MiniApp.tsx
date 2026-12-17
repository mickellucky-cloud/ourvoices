"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PARTIES, PARTY_BY_ID, TIERS, type TierId } from "@/lib/data";
import type { PUTree } from "@/lib/store";
import type { ConsensusStatus } from "@/lib/consensus";
import { PartyBadge, StatusChip, fmt } from "./ui";

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string } };
  colorScheme?: "light" | "dark";
  platform?: string;
  ready: () => void;
  expand: () => void;
  HapticFeedback?: { notificationOccurred: (t: "success" | "error" | "warning") => void; impactOccurred: (s: "light" | "medium") => void };
  BackButton?: { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void };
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
  file: File;
  hash: string;
  thumb: string | null;
  seconds: number | null;
}

async function sha256(file: File): Promise<string> {
  try {
    const buf = await file.arrayBuffer();
    const d = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return "";
  }
}

function drawThumb(src: CanvasImageSource, w: number, h: number): string | null {
  const max = 360;
  const scale = Math.min(1, max / Math.max(w, h));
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

const STEPS = ["Locate", "Count", "Proof", "Status"];
const EXPERIENCES = ["Smooth", "Long delays", "BVAS issues", "Irregularities seen"];
const ISSUES = ["Vote buying", "Late materials", "Intimidation", "Result sheet not posted", "Over-voting"];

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = window.Telegram?.WebApp;
    if (w && w.initData) {
      w.ready();
      w.expand();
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
    if (valid !== "" && sum !== va) errs.push("Party votes add up to " + fmt(sum) + " but valid votes is " + fmt(va) + ".");
    if (accredited !== "" && va + r > a) errs.push("Valid + rejected (" + fmt(va + r) + ") exceeds accredited voters (" + fmt(a) + ").");
    if (accredited === "" || valid === "" || rejected === "") errs.push("Enter accredited, valid and rejected totals.");
    if (sum === 0) errs.push("Enter the votes announced for each party.");
    const sorted = [...PARTIES].sort((x, y) => v[y.id] - v[x.id]);
    const winner = sum > 0 && v[sorted[0].id] !== v[sorted[1].id] ? sorted[0].id : null;
    return { v, sum, a, va, r, errs, winner };
  }, [votes, accredited, valid, rejected]);

  const weight = (video ? 45 : 0) + (photo ? 40 : 0) + (gps && pu && km(gps, pu) <= 30 ? 15 : 0);

  function haptic(kind: "success" | "error" | "light") {
    const h = tg?.HapticFeedback;
    if (!h) return;
    if (kind === "light") h.impactOccurred("light");
    else h.notificationOccurred(kind);
  }

  function locate() {
    if (!navigator.geolocation) {
      setGpsMsg("GPS not available on this device. Use the manual selector.");
      return;
    }
    setGpsMsg("Getting your location…");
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
          setGpsMsg("Nearest polling unit: " + best.name + " (" + best.d.toFixed(1) + " km). " + (best.d <= 30 ? "GPS proximity +15 trust weight." : "Too far for GPS weight — confirm manually."));
          haptic("success");
        }
      },
      () => setGpsMsg("Location permission denied. Use the manual selector below."),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function onVideo(file: File | undefined) {
    if (!file) return;
    setBusy("Processing video…");
    const [hash, info] = await Promise.all([sha256(file), videoInfo(file)]);
    setVideo({ file, hash, thumb: info.thumb, seconds: info.seconds });
    setBusy(null);
    haptic("light");
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ file, hash, thumb, seconds: null });
    setBusy(null);
    haptic("light");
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
      setStep(4);
      haptic("success");
    } catch (e) {
      setError((e as Error).message);
      haptic("error");
    } finally {
      setBusy(null);
    }
  }

  function resetForNewReport(newIdentity: boolean) {
    if (newIdentity) {
      try {
        localStorage.removeItem("ourvoice_device");
      } catch {}
    }
    setVideo(null);
    setPhoto(null);
    setResult(null);
    setStep(newIdentity ? 2 : 1);
  }

  const sel = "w-full rounded-xl border-0 bg-white px-3 py-3 text-sm ring-1 ring-slate-200 focus:ring-2 focus:ring-[#008751] disabled:bg-slate-50 disabled:text-slate-400";
  const inp = "w-full rounded-xl border-0 bg-white px-3 py-2.5 text-right text-base font-semibold tabular-nums ring-1 ring-slate-200 focus:ring-2 focus:ring-[#008751]";

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#f6f8f7] pb-28">
      <header className="sticky top-0 z-20 bg-[#008751] px-4 pb-3 pt-4 text-white shadow">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">OurVoice Reporter</p>
            <h1 className="text-base font-extrabold">Citizen Polling Unit Report</h1>
          </div>
          <span className="rounded-full bg-white/15 px-2 py-1 text-[10px] font-semibold">
            {tg ? "✈ Telegram" + (tg.initDataUnsafe.user?.first_name ? " · " + tg.initDataUnsafe.user.first_name : "") : "🌐 Browser mode"}
          </span>
        </div>
        <ol className="mt-3 grid grid-cols-4 gap-1.5">
          {STEPS.map((s, i) => (
            <li key={s} className="text-center">
              <div className={"h-1.5 rounded-full " + (i + 1 <= step ? "bg-white" : "bg-white/25")} />
              <span className={"mt-1 block text-[10px] font-semibold " + (i + 1 === step ? "text-white" : "text-white/60")}>
                {i + 1}. {s}
              </span>
            </li>
          ))}
        </ol>
      </header>

      <p className="mx-4 mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800 ring-1 ring-amber-200">
        Unofficial citizen monitoring. Parties shown are fictional demo placeholders. Report only what was publicly announced at your polling unit.
      </p>

      <main className="space-y-4 px-4 pt-4">
        {step === 1 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Step 1 — Locate your polling unit</h2>
            <button onClick={locate} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white">
              📍 Use my GPS location <span className="rounded bg-white/15 px-1.5 text-[10px]">+15 trust</span>
            </button>
            {gpsMsg && <p className="text-xs text-slate-600">{gpsMsg}</p>}
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />or select manually<span className="h-px flex-1 bg-slate-200" />
            </div>
            <select className={sel} value={stateCode} onChange={(e) => { setStateCode(e.target.value); setLgaId(""); setWardId(""); setPuId(""); }}>
              <option value="">State…</option>
              {tree?.states.map((s) => (
                <option key={s.code} value={s.code}>{s.name} ({s.zone})</option>
              ))}
            </select>
            <select className={sel} value={lgaId} disabled={!st} onChange={(e) => { setLgaId(e.target.value); setWardId(""); setPuId(""); }}>
              <option value="">Local Government Area…</option>
              {st?.lgas.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select className={sel} value={wardId} disabled={!lga} onChange={(e) => { setWardId(e.target.value); setPuId(""); }}>
              <option value="">Ward…</option>
              {lga?.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <select className={sel} value={puId} disabled={!ward} onChange={(e) => setPuId(e.target.value)}>
              <option value="">Polling unit…</option>
              {ward?.pus.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
            {pu && (
              <div className="rounded-2xl bg-white p-3 text-sm ring-1 ring-emerald-200">
                <p className="font-bold">{pu.name}</p>
                <p className="text-xs text-slate-500">{pu.code} · {ward?.name}, {lga?.name}, {st?.name}</p>
              </div>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Step 2 — Enter the announced count</h2>
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {TIERS.map((t) => (
                <button key={t.id} onClick={() => setTier(t.id)} className={"shrink-0 rounded-xl px-3 py-2 text-xs font-bold " + (tier === t.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200")}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="space-y-2 rounded-2xl bg-white p-3 ring-1 ring-slate-100">
              {PARTIES.map((p) => (
                <label key={p.id} className="flex items-center gap-3">
                  <span className="flex w-36 items-center gap-2">
                    <PartyBadge id={p.id} />
                    <span className="truncate text-xs text-slate-500">{p.name}</span>
                  </span>
                  <input inputMode="numeric" pattern="[0-9]*" className={inp} placeholder="0" value={votes[p.id] ?? ""} onChange={(e) => setVotes({ ...votes, [p.id]: e.target.value.replace(/\D/g, "") })} />
                </label>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                ["Accredited", accredited, setAccredited],
                ["Valid", valid, setValid],
                ["Rejected", rejected, setRejected],
              ].map(([label, val, set]) => (
                <label key={label as string} className="text-xs font-semibold text-slate-500">
                  {label as string}
                  <input inputMode="numeric" pattern="[0-9]*" className={inp + " mt-1"} placeholder="0" value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value.replace(/\D/g, ""))} />
                </label>
              ))}
            </div>
            <button onClick={() => setValid(String(nums.sum))} className="text-xs font-semibold text-[#008751]">↺ Auto-fill valid votes from party sum ({fmt(nums.sum)})</button>
            <div className="rounded-2xl bg-slate-900 p-3 text-white">
              <p className="text-[10px] uppercase tracking-wider text-white/60">Live PU winner preview</p>
              <div className="mt-1 flex items-center justify-between">
                {nums.winner ? (
                  <span className="flex items-center gap-2 text-sm font-bold"><PartyBadge id={nums.winner} /> {PARTY_BY_ID[nums.winner].name}</span>
                ) : (
                  <span className="text-sm text-white/60">{nums.sum > 0 ? "Tie at the top" : "Enter counts…"}</span>
                )}
                <span className="text-xs text-white/70">{fmt(nums.sum)} party votes</span>
              </div>
            </div>
            {nums.errs.length > 0 && (
              <ul className="space-y-1 text-xs text-rose-600">
                {nums.errs.map((e) => <li key={e}>⚠ {e}</li>)}
              </ul>
            )}
          </section>
        )}

        {step === 3 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Step 3 — Capture proof</h2>
            <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Evidence weight</span>
                <span className={weight >= 40 ? "text-emerald-600" : "text-amber-600"}>{weight} / 100</span>
              </div>
              <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-slate-100">
                <div className="bg-emerald-500 transition-all" style={{ width: (video ? 45 : 0) + "%" }} />
                <div className="bg-emerald-400 transition-all" style={{ width: (photo ? 40 : 0) + "%" }} />
                <div className="bg-sky-400 transition-all" style={{ width: (weight - (video ? 45 : 0) - (photo ? 40 : 0)) + "%" }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {weight >= 40 ? "Evidence-backed ✓ — your report counts toward quorum." : "Text-only reports are recorded but can never lock or override a polling unit."}
              </p>
            </div>

            <label className="block rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 text-center">
              <input type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => onVideo(e.target.files?.[0])} />
              {video ? (
                <div className="flex items-center gap-3 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {video.thumb ? <img src={video.thumb} alt="" className="h-14 w-20 rounded-lg object-cover" /> : <span className="text-3xl">🎬</span>}
                  <div className="text-sm">
                    <p className="font-bold">Announcement video ✓ <span className="text-emerald-600">+45</span></p>
                    <p className="text-xs text-slate-500">{video.seconds != null ? video.seconds + "s" : "length unknown"}{video.seconds != null && video.seconds > 20 ? " — too long, keep it ~10s" : ""} · tap to replace</p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-2xl">🎬</p>
                  <p className="text-sm font-bold">Record 10-second result announcement</p>
                  <p className="text-xs text-slate-500">Video of the presiding officer announcing the count · +45</p>
                </>
              )}
            </label>

            <label className="block rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 text-center">
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
              {photo ? (
                <div className="flex items-center gap-3 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {photo.thumb ? <img src={photo.thumb} alt="" className="h-14 w-20 rounded-lg object-cover" /> : <span className="text-3xl">🧾</span>}
                  <div className="text-sm">
                    <p className="font-bold">Result sheet photo ✓ <span className="text-emerald-600">+40</span></p>
                    <p className="text-xs text-slate-500">tap to replace</p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-2xl">🧾</p>
                  <p className="text-sm font-bold">Photo of Form EC8A / posted PU tally</p>
                  <p className="text-xs text-slate-500">Clear, full sheet with signatures · +40</p>
                </>
              )}
            </label>
            <p className="text-[11px] text-slate-500">GPS proximity: {gps && pu ? (km(gps, pu) <= 30 ? "matched ✓ +15" : "too far from this PU (0)") : "not shared (0) — go back to Step 1 to add it"}</p>

            <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
              <label className="flex items-center justify-between">
                <span>
                  <span className="block text-sm font-bold">Optional anonymous exit survey</span>
                  <span className="text-[11px] text-slate-500">Stored separately — never added to the vote tally.</span>
                </span>
                <input type="checkbox" checked={surveyOn} onChange={(e) => setSurveyOn(e.target.checked)} className="h-5 w-5 accent-[#008751]" />
              </label>
              {surveyOn && (
                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <p className="mb-1 font-semibold text-slate-600">Who did you vote for? (optional)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[...PARTIES.map((p) => p.id), "prefer-not"].map((id) => (
                        <button key={id} onClick={() => setVotedFor(votedFor === id ? null : id)} className={"rounded-lg px-2.5 py-1.5 font-semibold ring-1 " + (votedFor === id ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200")}>
                          {id === "prefer-not" ? "Prefer not to say" : PARTY_BY_ID[id].short}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-slate-600">How was voting at your PU?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {EXPERIENCES.map((x) => (
                        <button key={x} onClick={() => setExperience(experience === x ? null : x)} className={"rounded-lg px-2.5 py-1.5 font-semibold ring-1 " + (experience === x ? "bg-slate-900 text-white ring-slate-900" : "bg-white ring-slate-200")}>{x}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-slate-600">Did you witness any of these?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ISSUES.map((x) => (
                        <button key={x} onClick={() => setIssues(issues.includes(x) ? issues.filter((i) => i !== x) : [...issues, x])} className={"rounded-lg px-2.5 py-1.5 font-semibold ring-1 " + (issues.includes(x) ? "bg-rose-600 text-white ring-rose-600" : "bg-white ring-slate-200")}>{x}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {step === 4 && result && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Step 4 — Consensus status</h2>
            <div className="rounded-3xl bg-white p-4 text-center ring-1 ring-slate-100">
              <p className="text-xs text-slate-500">Your evidence weight</p>
              <p className={"text-5xl font-black " + (result.evidenceBacked ? "text-emerald-600" : "text-amber-500")}>{result.weight}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Video +{result.breakdown.video} · Photo +{result.breakdown.photo} · GPS +{result.breakdown.gps}
              </p>
              {result.duplicateMedia && <p className="mt-1 text-[11px] text-rose-600">Some media matched another citizen&apos;s upload and earned no weight.</p>}
              {!result.telegramVerified && <p className="mt-1 text-[10px] text-slate-400">Identity: {tg ? "Telegram (unverified signature)" : "anonymous browser device"}</p>}
            </div>
            <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">{pu?.name}</p>
                <StatusChip status={result.consensus.status} />
              </div>
              <p className="mt-2 text-sm text-slate-600">{result.consensus.reason}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold text-emerald-600">{result.matchingCitizens}</p><p className="text-[10px] text-slate-500">citizens matched you</p></div>
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold">{result.consensus.matchingEvidence}</p><p className="text-[10px] text-slate-500">evidence-backed in lead</p></div>
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold">{result.consensus.totalSubmissions}</p><p className="text-[10px] text-slate-500">total reports</p></div>
              </div>
              <p className="mt-3 text-xs">
                {result.consensus.youMatchConsensus ? "✅ Your count matches the leading evidence-backed consensus." : "⚠ Your count differs from the leading consensus. It is logged and will be reviewed against other evidence."}
              </p>
              {result.consensus.winner && <p className="mt-1 text-xs text-slate-500">Consensus PU winner: <PartyBadge id={result.consensus.winner} small /></p>}
            </div>
            <Link href="/" className="block rounded-2xl bg-[#008751] py-3 text-center text-sm font-bold text-white">🌍 View live results portal</Link>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => resetForNewReport(false)} className="rounded-2xl bg-white py-3 text-xs font-bold ring-1 ring-slate-200">Report another tier / PU</button>
              {!tg && <button onClick={() => resetForNewReport(true)} className="rounded-2xl bg-white py-3 text-xs font-bold ring-1 ring-slate-200">Demo: act as new citizen</button>}
            </div>
          </section>
        )}

        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
      </main>

      {step < 4 && (
        <footer className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
          {busy && <p className="mb-2 text-center text-xs text-slate-500">{busy}</p>}
          <div className="flex gap-2">
            {step > 1 && (
              <button onClick={() => setStep((step - 1) as Step)} className="rounded-2xl bg-slate-100 px-5 py-3.5 text-sm font-bold text-slate-700">Back</button>
            )}
            {step === 1 && (
              <button disabled={!pu} onClick={() => setStep(2)} className="flex-1 rounded-2xl bg-[#008751] py-3.5 text-sm font-bold text-white disabled:opacity-40">Continue to count →</button>
            )}
            {step === 2 && (
              <button disabled={nums.errs.length > 0} onClick={() => setStep(3)} className="flex-1 rounded-2xl bg-[#008751] py-3.5 text-sm font-bold text-white disabled:opacity-40">Continue to proof →</button>
            )}
            {step === 3 && (
              <button disabled={!!busy} onClick={submit} className="flex-1 rounded-2xl bg-[#008751] py-3.5 text-sm font-bold text-white disabled:opacity-40">
                {weight >= 40 ? "Submit evidence-backed report" : "Submit text-only report"}
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
