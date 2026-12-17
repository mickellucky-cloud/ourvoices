"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { parseEc8a } from "@/lib/ec8a-parser";
import { PULSE_BY_ID, PULSE_TAGS, emptyPulseCounts, type PulseCounts, type PulsePayload, type PulseTag } from "@/lib/pulse";
import type { WitnessItem } from "@/lib/store";
import { ShareActions } from "./ShareButtons";
import { WitnessBadge } from "./LiveOps";
import { PARTIES, PARTY_BY_ID, STATES, TIERS, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import type { ConsensusStatus } from "@/lib/consensus";
import { Emblem, PartyBadge, PartyLogo, Portrait, Ring, STATUS_META, StatusChip, fmt } from "./ui";

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string }; start_param?: string };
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
  ocrMismatch: boolean;
  ocrMismatches: { party: string; submitted: number; ocr: number }[];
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
  url: string | null;
  uploading: boolean;
}

interface OcrState { status: "running" | "done" | "error"; progress: number; tallies: Record<string, number>; confidence: number; level: "high" | "medium" | "low"; found: number; expected: number; sumMatchesValid: boolean | null; message?: string }

/** Content-addressed upload of evidence to Vercel Blob (client upload, no 4.5 MB function limit). */
async function uploadEvidence(file: File, kind: "video" | "photo", hash: string): Promise<string | null> {
  if (!hash) return null;
  try {
    const st = (await fetch("/api/upload").then((r) => r.json())) as { blob: string };
    if (st.blob !== "vercel-blob") return null;
    const ext = (file.name.split(".").pop() || (kind === "video" ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || (kind === "video" ? "mp4" : "jpg");
    const { upload } = await import("@vercel/blob/client");
    const b = await upload("evidence/" + kind + "/" + hash + "." + (ext.length < 2 ? "bin" : ext), file, { access: "public", handleUploadUrl: "/api/upload", contentType: file.type || undefined });
    return b.url;
  } catch {
    return null;
  }
}

/** Downscale big phone photos before OCR (faster, steadier on low-end Android). */
function ocrImage(file: File): Promise<Blob | File> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext("2d");
      if (!ctx) { resolve(file); return; }
      ctx.filter = "grayscale(1) contrast(1.25)";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => { resolve(b ?? file); URL.revokeObjectURL(url); }, "image/png");
    };
    img.onerror = () => resolve(file);
    img.src = url;
  });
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
  return <div className={"rounded-[20px] glass " + (className ?? "")}>{children}</div>;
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
  const [stateCounts, setStateCounts] = useState<Record<string, { lgas: number; wards: number; pollingUnits: number }>>({});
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
  const [mode, setMode] = useState<"report" | "pulse">("report");
  const [witness, setWitness] = useState<{ src: "gps" | "state"; items: WitnessItem[]; counts: { disputed: number; pending_verification: number; unreported?: number }; radiusKm: number } | null>(null);
  const [radius, setRadius] = useState(2);
  const [wAll, setWAll] = useState(false);
  const [ocr, setOcr] = useState<OcrState | null>(null);
  const [pulseNote, setPulseNote] = useState("");
  const [pulseMsg, setPulseMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [puPulse, setPuPulse] = useState<PulseCounts>(emptyPulseCounts());

  useEffect(() => {
    const w = window.Telegram?.WebApp;
    if (w && w.initData) {
      w.ready();
      w.expand();
      try { w.setHeaderColor?.("#07090D"); w.setBackgroundColor?.("#07090D"); } catch {}
      setTg(w);
    }
    const sp = new URLSearchParams(window.location.search).get("pu") ?? (w?.initDataUnsafe.start_param?.startsWith("pu_") ? w.initDataUnsafe.start_param.slice(3).replace(/-/g, "/") : null);
    if (sp && /^\d{2}\/\d{2}\/\d{2}\/\d{3}$/.test(sp)) {
      const s0 = STATES.find((x) => x.inecId === Number(sp.slice(0, 2)));
      if (s0) { const [, l, wd] = sp.split("/"); setPending({ l, w: wd, p: sp }); setStateCode(s0.code); }
    }
    fetch("/api/inec/directory").then((r) => r.json()).then((j: { totals: { lgas: number; wards: number; pollingUnits: number }; states: { code: string; lgas: number; wards: number; pollingUnits: number }[] }) => { setTotals(j.totals); setStateCounts(Object.fromEntries(j.states.map((s) => [s.code, s]))); }).catch(() => setError("Could not reach the INEC directory. Check your connection."));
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

  // "Needs a Second Witness" radar: GPS-centred when locked, otherwise the selected state's queue.
  useEffect(() => {
    let alive = true;
    if (gps) {
      fetch("/api/witness/nearby?lat=" + gps.lat + "&lng=" + gps.lng + "&radiusKm=" + radius + "&tier=" + tier, { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { results: WitnessItem[]; counts: { disputed: number; pending_verification: number; unreported: number }; radiusKm: number }) => alive && j.results && setWitness({ src: "gps", items: j.results, counts: j.counts, radiusKm: j.radiusKm }))
        .catch(() => {});
    } else if (stateCode) {
      fetch("/api/witness/queue?tier=" + tier + "&state=" + stateCode, { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { results: WitnessItem[]; counts: { disputed: number; pending_verification: number } }) => alive && j.results && setWitness({ src: "state", items: j.results, counts: j.counts, radiusKm: 0 }))
        .catch(() => {});
    } else setWitness(null);
    return () => { alive = false; };
  }, [gps, stateCode, radius, tier, result]);

  useEffect(() => {
    setPulseMsg(null);
    if (!puCode) { setPuPulse(emptyPulseCounts()); return; }
    fetch("/api/pulse?pu=" + encodeURIComponent(puCode), { cache: "no-store" }).then((r) => r.json()).then((j: PulsePayload) => setPuPulse(j.scope.counts)).catch(() => {});
  }, [puCode]);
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
    setVideo({ hash, thumb: info.thumb, seconds: info.seconds, name: file.name, url: null, uploading: true });
    setBusy(null); haptic("light");
    const url = await uploadEvidence(file, "video", hash);
    setVideo((v) => (v && v.hash === hash ? { ...v, url, uploading: false } : v));
  }
  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ hash, thumb, seconds: null, name: file.name, url: null, uploading: true });
    setBusy(null); haptic("light");
    const url = await uploadEvidence(file, "photo", hash);
    setPhoto((v) => (v && v.hash === hash ? { ...v, url, uploading: false } : v));
  }

  async function autoRead(file: File | undefined) {
    if (!file) return;
    if (!ballot.length) { setError("Choose the election first so weRev knows which parties are on the ballot."); return; }
    void onPhoto(file); // the EC8A photo also counts as proof (+40)
    setOcr({ status: "running", progress: 0, tallies: {}, confidence: 0, level: "low", found: 0, expected: ballot.length, sumMatchesValid: null });
    try {
      const [{ recognize }, img] = await Promise.all([import("tesseract.js"), ocrImage(file)]);
      const res = await recognize(img, "eng", { logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") setOcr((o) => (o ? { ...o, progress: m.progress } : o)); } });
      const parsed = parseEc8a(res.data.text, ballot, res.data.confidence);
      const tallies: Record<string, number> = {};
      for (const p of ballot) if (parsed.tallies[p] != null) tallies[p] = parsed.tallies[p];
      if (Object.keys(tallies).length) setVotes((v) => { const n = { ...v }; for (const [p, x] of Object.entries(tallies)) n[p] = String(x); return n; });
      if (parsed.accredited != null) setAccredited((a) => a || String(parsed.accredited));
      if (parsed.valid != null) setValid((a) => a || String(parsed.valid));
      if (parsed.rejected != null) setRejected((a) => a || String(parsed.rejected));
      setOcr({ status: "done", progress: 1, tallies, confidence: parsed.confidence, level: parsed.level, found: Object.keys(tallies).length, expected: ballot.length, sumMatchesValid: parsed.sumMatchesValid, message: Object.keys(tallies).length ? undefined : "No party rows recognised — retake the photo flat, in good light, or type the figures." });
      haptic(Object.keys(tallies).length ? "success" : "error");
    } catch {
      setOcr({ status: "error", progress: 0, tallies: {}, confidence: 0, level: "low", found: 0, expected: ballot.length, sumMatchesValid: null, message: "OCR could not run on this device. Type the figures from the sheet." });
    }
  }

  async function sendPulse(tag: PulseTag) {
    if (!pu) return;
    setPulseMsg(null);
    try {
      const r = await fetch("/api/pulse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ puCode: pu.code, tag, note: pulseNote || null, gps, initData: tg?.initData ?? "", telegramUserId: tg?.initDataUnsafe.user?.id, deviceId: deviceId() }) });
      const j = (await r.json()) as { ok: boolean; error?: string; pulse?: { gpsMatch: boolean } };
      if (!r.ok || !j.ok) throw new Error(j.error || "Could not log pulse");
      setPuPulse((c) => ({ ...c, [tag]: c[tag] + 1 }));
      setPulseMsg({ ok: true, text: "Logged “" + PULSE_BY_ID[tag].label + "” at " + pu.name + (j.pulse?.gpsMatch ? " · GPS verified" : "") });
      setPulseNote("");
      haptic("success");
    } catch (e) { setPulseMsg({ ok: false, text: (e as Error).message }); haptic("error"); }
  }

  function corroborate(it: WitnessItem) {
    choose({ code: it.code, name: it.name, stateCode: it.stateCode, lga: it.lga, ward: it.ward, distanceKm: (it.distanceM ?? 0) / 1000 });
    setMode("report"); setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
        ocrTallies: ocr?.status === "done" && ocr.found > 0 ? ocr.tallies : null, ocrConfidence: ocr?.status === "done" ? ocr.confidence : null,
        photoUrl: photo?.url ?? null, videoUrl: video?.url ?? null,
      };
      const r = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json()) as SubmitResponse;
      if (!r.ok || !j.ok) throw new Error(j.error || "Submission failed");
      setResult(j); setStep(4); haptic("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setError((e as Error).message); haptic("error"); } finally { setBusy(null); }
  }

  function again() { setVideo(null); setPhoto(null); setResult(null); setError(null); setVotes({}); setOcr(null); setStep(1); }

  const sel = "w-full appearance-none rounded-2xl bg-white/[0.05] px-4 py-3.5 text-[15px] text-white outline-none hairline transition focus:bg-white/[0.08] disabled:text-slate-600";
  const numIn = "w-full bg-transparent text-center text-[22px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600";

  const Row = ({ label, value, hint, disabled, children }: { label: string; value: string; hint?: string; disabled?: boolean; children: React.ReactNode }) => (
    <label className={"relative flex min-h-[52px] items-center gap-3 px-4 py-2.5 " + (disabled ? "opacity-45" : "active:bg-white/[0.04]")}>
      <span className="w-[86px] shrink-0 text-[13px] text-slate-400">{label}</span>
      <span className="min-w-0 flex-1 text-right">
        <span className={"block truncate text-[14.5px] " + (value ? "font-medium text-white" : "text-slate-500")}>{value || "Select"}</span>
        {hint && <span className="block text-[10.5px] tabular-nums text-slate-500">{hint}</span>}
      </span>
      <span className="text-[17px] text-slate-600">›</span>
      {children}
    </label>
  );
  const overlay = "absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed";
  const sc = stateCode ? stateCounts[stateCode] : undefined;

  return (
    <div className="mx-auto min-h-screen max-w-[430px] pb-32 md:my-6 md:min-h-[calc(100vh-48px)] md:overflow-hidden md:rounded-[36px] md:glass">
      <header className="sticky top-0 z-20 glass-strong px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ borderWidth: "0 0 1px 0", borderRadius: 0 }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Emblem size={32} />
            <div>
              <p className="display text-[16px] leading-tight text-white">weRev Reporter</p>
              <p className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.12em] text-emerald-300/90"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />{tg ? "TELEGRAM · " + (tg.initDataUnsafe.user?.first_name ?? "CITIZEN").toUpperCase() : "WEB REPORTER · INEC DIRECTORY"}</p>
            </div>
          </div>
          <Link href="/" className="glide press rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium text-slate-200 hairline">Live results</Link>
        </div>
        <div className="relative mt-3 grid grid-cols-2 rounded-[14px] bg-white/[0.05] p-1 hairline">
          <span className="glide absolute bottom-1 top-1 rounded-[10px] bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]" style={{ left: mode === "pulse" ? "4px" : "calc(50% + 2px)", width: "calc(50% - 6px)" }} />
          {([["pulse", "Election Pulse", "8 AM – 2:30 PM"], ["report", "Report Result", "Form EC8A"]] as const).map(([id, label, sub]) => (
            <button key={id} onClick={() => { setMode(id); haptic("select"); }} className={"relative z-10 py-1.5 text-center " + (mode === id ? "text-white" : "text-slate-400")}>
              <span className="block text-[13px] font-semibold">{label}</span>
              <span className={"block text-[9.5px] font-medium tracking-wide " + (mode === id ? (id === "pulse" ? "text-sky-300" : "text-emerald-300") : "text-slate-500")}>{sub}</span>
            </button>
          ))}
        </div>
        {mode === "report" && <div className="relative mt-2 grid grid-cols-4 rounded-full bg-white/[0.05] p-1 hairline">
          <span className="glide absolute bottom-1 top-1 rounded-full bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]" style={{ left: "calc(" + (step - 1) * 25 + "% + 4px)", width: "calc(25% - 8px)" }} />
          {STEPS.map((s, i) => (
            <span key={s} className={"relative z-10 py-1 text-center text-[11.5px] font-medium " + (i + 1 === step ? "text-white" : i + 1 < step ? "text-emerald-300" : "text-slate-500")}>{i + 1 < step ? "✓ " : ""}{s}</span>
          ))}
        </div>}
      </header>

      <main className="space-y-3 px-4 pt-4">
        {(step === 1 || mode === "pulse") && (
          <section className="space-y-3 rise">
            <div className="px-1">
              <h2 className="display text-[26px] leading-tight text-white">{mode === "pulse" ? "Election-Day Pulse" : "Your polling unit"}</h2>
              <p className="mt-0.5 text-[12.5px] tabular-nums text-slate-400">INEC directory · {totals ? fmt(totals.pollingUnits) + " PUs · " + fmt(totals.wards) + " wards · " + fmt(totals.lgas) + " LGAs" : "loading…"}</p>
            </div>

            <Card className="relative overflow-hidden p-4">
              <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-emerald-500/15 blur-2xl" />
              <div className="flex items-center gap-4">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <span className="radar-ring absolute inset-0 rounded-full border border-emerald-400/60" />
                  <span className="radar-ring d2 absolute inset-0 rounded-full border border-emerald-400/60" />
                  <span className="radar-ring d3 absolute inset-0 rounded-full border border-emerald-400/60" />
                  <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/20 ring-1 ring-emerald-400/50">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-white">GPS radar</p>
                  <p className="text-[12px] leading-snug text-slate-400">{gpsMsg || "Match your location to " + (totals ? fmt(totals.pollingUnits) : "") + " INEC PUs · within 500 m earns +15."}</p>
                </div>
              </div>
              <button onClick={locate} className="cta press mt-3.5 w-full rounded-full py-3 text-[15px] font-semibold">Find nearest INEC polling unit</button>
              {near.length > 1 && (
                <div className="sep mt-3 overflow-hidden rounded-[14px] card-inset">
                  {near.map((nn) => (
                    <button key={nn.code} onClick={() => choose(nn)} className={"glide flex w-full items-center justify-between px-3 py-2 text-left text-[12px] " + (puCode === nn.code ? "bg-emerald-500/15 text-white" : "text-slate-300")}>
                      <span className="min-w-0 truncate">{nn.name}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10.5px] tabular-nums text-slate-500">{nn.distanceKm < 1 ? Math.round(nn.distanceKm * 1000) + " m" : nn.distanceKm.toFixed(1) + " km"}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>

            {witness && (
              <Card className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/15 text-[10px] font-bold text-amber-200 ring-1 ring-amber-300/40">2×</span>Needs a Second Witness</p>
                    <p className="mt-0.5 text-[11.5px] tabular-nums text-slate-400">
                      {witness.src === "gps"
                        ? fmt(witness.counts.disputed) + " disputed · " + fmt(witness.counts.pending_verification) + " single-witness · " + fmt(witness.counts.unreported ?? 0) + " unreported within " + witness.radiusKm + " km"
                        : fmt(witness.counts.disputed) + " disputed · " + fmt(witness.counts.pending_verification) + " single-witness in " + (st?.name ?? "this state")}
                    </p>
                  </div>
                  {witness.src === "gps" && (
                    <div className="flex shrink-0 rounded-full bg-white/[0.05] p-0.5 hairline">
                      {[2, 5].map((km) => <button key={km} onClick={() => setRadius(km)} className={"glide rounded-full px-2.5 py-1 text-[11px] font-semibold " + (radius === km ? "bg-white/[0.14] text-white" : "text-slate-400")}>{km} km</button>)}
                    </div>
                  )}
                </div>
                {witness.items.length === 0 ? (
                  <p className="mt-3 rounded-[14px] card-inset px-3 py-2.5 text-[12px] leading-relaxed text-slate-400">{witness.src === "gps" ? "Every polling unit around you is verified. Thank you!" : "0 polling units in " + (st?.name ?? "this state") + " need a second witness yet. Lock GPS to see unreported PUs near you."}</p>
                ) : (
                  <div className="sep mt-3 overflow-hidden rounded-[14px] card-inset">
                    {(wAll ? witness.items.slice(0, 15) : witness.items.slice(0, 4)).map((it) => (
                      <div key={it.code} className={"flex items-center gap-2.5 px-3 py-2.5 " + (puCode === it.code ? "bg-emerald-500/10" : "")}>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5"><WitnessBadge status={it.status} />{it.distanceM != null && <span className="font-mono text-[10.5px] tabular-nums text-slate-400">{it.distanceM < 1000 ? it.distanceM + " m" : (it.distanceM / 1000).toFixed(1) + " km"}</span>}</div>
                          <p className="mt-0.5 truncate text-[12.5px] font-medium text-white">{it.name}</p>
                          <p className="truncate font-mono text-[10px] text-slate-500">{it.code} · {titleCase(it.ward)}</p>
                        </div>
                        <button onClick={() => corroborate(it)} className={"press shrink-0 rounded-full px-3 py-2 text-[11.5px] font-semibold " + (it.status === "unreported" ? "bg-white/[0.08] text-white hairline" : "cta")}>{it.status === "unreported" ? "Report this PU" : "Corroborate this PU"}</button>
                      </div>
                    ))}
                  </div>
                )}
                {witness.items.length > 4 && <button onClick={() => setWAll(!wAll)} className="mt-2 w-full text-center text-[11.5px] text-slate-400">{wAll ? "Show fewer" : "Show " + Math.min(15, witness.items.length) + " nearest"}</button>}
              </Card>
            )}

            <div>
              <p className="label-caps mb-1.5 px-1">Quick state</p>
              <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                {["LA", "FC", "KN", "RI", "OY", "KD", "EN"].map((c) => {
                  const s = STATES.find((x) => x.code === c)!;
                  return <button key={c} onClick={() => { setPending(null); setStateCode(c); haptic("select"); }} className={"glide press shrink-0 rounded-full px-3.5 py-2 text-[13px] font-medium " + (stateCode === c ? "cta" : "bg-white/[0.06] text-slate-200 hairline")}>{c === "FC" ? "FCT" : s.name}</button>;
                })}
              </div>
            </div>

            <div>
              <p className="label-caps mb-1.5 px-1">Or select manually</p>
              <div className="sep overflow-hidden rounded-2xl glass">
                <Row label="State" value={st?.name ?? ""} hint={sc ? fmt(sc.lgas) + " LGAs · " + fmt(sc.wards) + " wards · " + fmt(sc.pollingUnits) + " PUs" : "36 states + FCT"}>
                  <select className={overlay} value={stateCode} onChange={(e) => { setPending(null); setStateCode(e.target.value); }}>
                    <option value="">State…</option>
                    {[...STATES].sort((x, y) => x.name.localeCompare(y.name)).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                </Row>
                <Row label="LGA" value={lga ? titleCase(lga.name) : ""} hint={lga ? "LGA " + lga.code + " · " + fmt(lga.n ?? 0) + " PUs" : lgas.length ? lgas.length + " LGAs" : undefined} disabled={!lgas.length}>
                  <select className={overlay} value={lgaCode} disabled={!lgas.length} onChange={(e) => { setPending(null); setLgaCode(e.target.value); }}>
                    <option value="">Local Government Area…</option>
                    {lgas.map((l) => <option key={l.code} value={l.code}>{l.code} · {titleCase(l.name)}</option>)}
                  </select>
                </Row>
                <Row label="Ward" value={ward ? titleCase(ward.name) : ""} hint={ward ? "RA " + ward.code + " · " + fmt(ward.n ?? 0) + " PUs" : wards.length ? wards.length + " wards" : undefined} disabled={!wards.length}>
                  <select className={overlay} value={wardCode} disabled={!wards.length} onChange={(e) => { setPending(null); setWardCode(e.target.value); }}>
                    <option value="">Ward / Registration Area…</option>
                    {wards.map((w) => <option key={w.code} value={w.code}>{w.code} · {titleCase(w.name)}</option>)}
                  </select>
                </Row>
                <Row label="Polling unit" value={pu ? pu.name : ""} hint={pu ? pu.code : pus.length ? pus.length + " polling units" : undefined} disabled={!pus.length}>
                  <select className={overlay} value={puCode} disabled={!pus.length} onChange={(e) => setPuCode(e.target.value)}>
                    <option value="">Polling Unit…</option>
                    {pus.map((p) => <option key={p.code} value={p.code}>{p.code.split("/")[3]} · {p.name}</option>)}
                  </select>
                </Row>
              </div>
            </div>

            {pu && st ? (
              <div className="rise flex items-center gap-3 rounded-full glass-strong py-2 pl-2 pr-4 ring-1 ring-emerald-400/30">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">✓</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">{pu.name}</p>
                  <p className="truncate font-mono text-[10.5px] tabular-nums text-slate-400">{pu.code} · {st.name}{gpsDist != null ? " · " + (gpsDist < 1 ? Math.round(gpsDist * 1000) + " m" : gpsDist.toFixed(1) + " km") : ""}</p>
                </div>
              </div>
            ) : mode === "pulse" ? null : (
              <div className="grid grid-cols-3 gap-2">
                {[["1", "Locate PU"], ["2", "Enter count"], ["3", "Add proof"]].map(([k, v]) => (
                  <div key={k} className="card-inset px-3 py-2.5">
                    <p className="font-mono text-[10px] text-emerald-300">STEP {k}</p>
                    <p className="text-[12px] font-medium text-slate-200">{v}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {mode === "pulse" && (
          <Card className="relative overflow-hidden p-4">
            <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sky-500/15 blur-2xl" />
            <p className="text-[15px] font-semibold text-white">{pu ? "Log a pulse · 2 seconds" : "Select your polling unit to log a pulse"}</p>
            <p className="text-[11.5px] leading-snug text-slate-400">Structured signals from 8:00 AM to 2:30 PM WAT, before counting starts. One tap per signal every 30 min.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {PULSE_TAGS.map((t) => (
                <button key={t.id} disabled={!pu} onClick={() => sendPulse(t.id)} className="glide press flex items-center gap-2.5 rounded-[14px] card-inset px-3 py-3 text-left disabled:opacity-40">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold" style={{ backgroundColor: t.tone + "26", color: t.tone, boxShadow: "inset 0 0 0 1px " + t.tone + "55" }}>{t.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-white">{t.label}</span>
                    <span className="block text-[10.5px] tabular-nums text-slate-500">{fmt(puPulse[t.id])} at this PU</span>
                  </span>
                </button>
              ))}
            </div>
            <input value={pulseNote} onChange={(e) => setPulseNote(e.target.value.slice(0, 140))} disabled={!pu} placeholder="Optional short note (e.g. 'BVAS restarted at 9:10')" className="mt-2.5 w-full rounded-full bg-white/[0.05] px-4 py-2.5 text-[13px] text-white outline-none hairline placeholder:text-slate-500 disabled:opacity-40" />
            {pulseMsg && <p className={"mt-2.5 rounded-[12px] px-3 py-2 text-[12px] " + (pulseMsg.ok ? "bg-emerald-500/10 text-emerald-200 ring-1 ring-emerald-400/25" : "bg-rose-500/10 text-rose-200 ring-1 ring-rose-500/25")}>{pulseMsg.text}</p>}
            {pu && <button onClick={() => { setMode("report"); setStep(1); }} className="mt-2.5 w-full text-center text-[12px] text-slate-400">Counting finished? Switch to Report Result (EC8A) →</button>}
          </Card>
        )}

        {mode === "report" && step === 2 && (
          <section className="space-y-3 rise">
            <div>
              <h2 className="text-[24px] font-semibold tracking-tight text-white">Announced result</h2>
              <p className="mt-1 text-[13px] text-slate-400">Copy the figures read out at {pu?.name ?? "your PU"}.</p>
            </div>
            <div className="no-scrollbar -mx-4 overflow-x-auto px-4">
              <div className="inline-flex rounded-full bg-white/[0.05] p-1 hairline">
                {TIERS.map((t) => <button key={t.id} onClick={() => setTier(t.id)} className={"glide shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium " + (tier === t.id ? "bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]" : "text-slate-400")}>{t.label}</button>)}
              </div>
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
                <Card className="relative overflow-hidden p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-teal-400/15 text-[18px] ring-1 ring-teal-300/30">📄</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-white">Auto-read EC8A photo</p>
                      <p className="text-[11.5px] leading-snug text-slate-400">Snap the posted result sheet — weRev reads each party&apos;s figure on-device for you to confirm.</p>
                    </div>
                  </div>
                  {ocr?.status === "running" ? (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-slate-400"><span>Reading Form EC8A…</span><span className="tabular-nums">{Math.round(ocr.progress * 100)}%</span></div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="glide h-full rounded-full bg-teal-300" style={{ width: Math.max(4, ocr.progress * 100) + "%" }} /></div>
                    </div>
                  ) : (
                    <label className="cta press mt-3 block w-full cursor-pointer rounded-full py-2.5 text-center text-[14px] font-semibold">
                      {ocr ? "Re-scan EC8A photo" : "Auto-read EC8A photo"}
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => autoRead(e.target.files?.[0])} />
                    </label>
                  )}
                  {ocr?.status === "done" && ocr.found > 0 && (
                    <div className="mt-3 flex items-center gap-2 text-[11.5px]">
                      <span className={"rounded-full px-2 py-0.5 font-semibold ring-1 " + (ocr.level === "high" ? "bg-emerald-500/12 text-emerald-300 ring-emerald-400/30" : ocr.level === "medium" ? "bg-amber-500/12 text-amber-300 ring-amber-400/30" : "bg-rose-500/12 text-rose-300 ring-rose-400/30")}>{ocr.level === "high" ? "High" : ocr.level === "medium" ? "Medium" : "Low"} confidence · {ocr.confidence}%</span>
                      <span className="text-slate-400">Read {ocr.found}/{ocr.expected} parties · review every row</span>
                    </div>
                  )}
                  {ocr?.status === "done" && ocr.sumMatchesValid === false && <p className="mt-2 text-[11.5px] text-amber-300">The sheet&apos;s party figures don&apos;t add up to its valid-votes line — check carefully.</p>}
                  {ocr?.message && <p className="mt-2 text-[11.5px] text-amber-300">{ocr.message}</p>}
                </Card>
                <p className="px-1 text-[11px] text-slate-500">{race.label} · {ballot.length} parties on the {race.status === "siec" ? "SIEC" : "INEC"} ballot</p>
                <Card className="sep overflow-hidden">
                  {ballot.map((pid) => {
                    const c = candidateOf(pid);
                    return (
                      <div key={pid} className="flex items-center gap-3 px-3 py-2.5">
                        {c ? <Portrait src={c.portrait?.src} partyId={pid} label={c.name} size={36} /> : <PartyLogo id={pid} size={36} />}
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-white">{pid}</p>
                          <p className="truncate text-[11px] text-slate-400">{c ? (c.name ? titleCase(c.name) : "Court order · name not listed") : PARTY_BY_ID[pid]?.name}</p>
                          {ocr?.status === "done" && ocr.tallies[pid] != null && (String(ocr.tallies[pid]) === (votes[pid] ?? "") ? <p className="text-[10px] font-medium text-emerald-300">EC8A ✓ {fmt(ocr.tallies[pid])}</p> : <p className="text-[10px] font-semibold text-amber-300">EC8A reads {fmt(ocr.tallies[pid])}</p>)}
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
                <div className={"sticky bottom-[92px] z-10 flex items-center justify-between rounded-full px-4 py-2.5 text-[12.5px] glass-strong " + (nums.sumOk ? "ring-1 ring-emerald-400/40" : "")}>
                  <span className="text-slate-400">Party total <span className="font-semibold tabular-nums text-white">{fmt(nums.sum)}</span></span>
                  <span className={"tabular-nums " + (nums.sumOk ? "text-emerald-300" : valid !== "" ? "text-amber-300" : "text-slate-500")}>{valid === "" ? "enter valid votes" : nums.sumOk ? "✓ matches valid " + fmt(nums.va) : "≠ valid " + fmt(nums.va)}</span>
                </div>
                {nums.errs.length > 0 && nums.sum > 0 && <p className="px-1 text-[12px] text-amber-300">{nums.errs[0]}</p>}
              </>
            )}
          </section>
        )}

        {mode === "report" && step === 3 && (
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
            {(video || photo) && (
              <p className="px-1 text-[11px] text-slate-500">Full-resolution evidence: {[video && ("video " + (video.uploading ? "uploading…" : video.url ? "saved to Vercel Blob ✓" : "kept as SHA-256 + thumbnail")), photo && ("EC8A photo " + (photo.uploading ? "uploading…" : photo.url ? "saved to Vercel Blob ✓" : "kept as SHA-256 + thumbnail"))].filter(Boolean).join(" · ")}</p>
            )}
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

        {mode === "report" && step === 4 && result && (
          <section className="space-y-3 rise">
            <div className="relative overflow-hidden rounded-[24px] glass-strong">
              <div className="pointer-events-none absolute -left-10 -top-16 h-48 w-48 rounded-full blur-3xl" style={{ background: STATUS_META[result.consensus.status].hex + "40" }} />
              <div className="relative flex items-center justify-between px-5 pt-5">
                <div className="flex items-center gap-2"><Emblem size={26} /><span className="text-[13px] font-semibold text-white">weRev Citizen Pass</span></div>
                <StatusChip status={result.consensus.status} small />
              </div>
              <div className="relative px-5 pb-4 pt-4">
                <p className="label-caps">Polling unit</p>
                <p className="display mt-0.5 text-[20px] leading-tight text-white">{result.pu.name}</p>
                <p className="mt-0.5 text-[12px] text-slate-400">{titleCase(result.pu.ward)} · {titleCase(result.pu.lga)} · {result.pu.state}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[["Weight", String(result.weight)], ["Matching", String(result.matchingCitizens)], ["Reports", String(result.consensus.totalSubmissions)]].map(([k, v]) => (
                    <div key={k} className="card-inset py-2"><p className="text-[18px] font-semibold tabular-nums text-white">{v}</p><p className="text-[9.5px] uppercase tracking-wider text-slate-500">{k}</p></div>
                  ))}
                </div>
              </div>
              <div className="relative mx-5 border-t border-dashed border-white/15" />
              <div className="relative space-y-1.5 px-5 py-4 font-mono text-[11px] tabular-nums text-slate-400">
                <div className="flex justify-between"><span>RACE</span><span className="text-slate-200">{result.race}</span></div>
                <div className="flex justify-between"><span>INEC CODE</span><span className="text-slate-200">{result.pu.code}</span></div>
                <div className="flex justify-between"><span>EVIDENCE</span><span className="text-slate-200">VID {result.breakdown.video} · IMG {result.breakdown.photo} · GPS {result.breakdown.gps}</span></div>
                <div className="flex justify-between"><span>RECEIPT</span><span className="text-slate-200">{result.submissionId}</span></div>
                {result.consensus.winner && <div className="flex items-center justify-between"><span>LEADER</span><PartyBadge id={result.consensus.winner} small /></div>}
              </div>
              <p className="relative px-5 pb-5 text-[12px] leading-relaxed text-slate-400">{result.consensus.reason}</p>
              {result.duplicateMedia && <p className="relative px-5 pb-5 text-[12px] text-amber-300">This media was already used by another reporter, so it earned no weight.</p>}
            </div>
            {result.ocrMismatch && (
              <Card className="p-4 ring-1 ring-amber-400/30">
                <p className="text-[13px] font-semibold text-amber-300">EC8A OCR Mismatch Flag</p>
                <p className="mt-0.5 text-[11.5px] text-slate-400">Your typed figures differ from what was read off the sheet. Reviewers will see both:</p>
                <div className="mt-2 space-y-1 font-mono text-[11.5px] tabular-nums">
                  {result.ocrMismatches.map((m) => <div key={m.party} className="flex justify-between"><span className="text-slate-300">{m.party}</span><span className="text-white">typed {fmt(m.submitted)} · <span className="text-amber-300">EC8A {fmt(m.ocr)}</span></span></div>)}
                </div>
              </Card>
            )}
            <Card className="p-4">
              <div className="mb-2.5 flex items-center justify-between"><p className="text-[14px] font-semibold text-white">Share your PU&apos;s proof card</p><span className="text-[10.5px] text-slate-500">SHA-256 · WAT</span></div>
              <ShareActions scope="pu" id={result.pu.code} tier={tier} title={result.pu.name + " · " + result.pu.code} />
            </Card>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/" className="cta press rounded-full py-3.5 text-center text-[13px] font-semibold">View live results</Link>
              <button onClick={again} className="glide press rounded-full bg-white/[0.07] py-3.5 text-[13px] font-medium text-white hairline">Report another race</button>
            </div>
          </section>
        )}

        {error && <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200 ring-1 ring-rose-500/25">{error}</p>}
      </main>

      {mode === "report" && step < 4 && (
        <footer className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[430px] glass-strong px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3" style={{ borderWidth: "1px 0 0 0", borderRadius: 0 }}>
          {busy && <p className="mb-2 text-center text-[12px] text-slate-400">{busy}</p>}
          <div className="flex gap-2">
            {step > 1 && <button onClick={() => setStep((step - 1) as Step)} className="glide press rounded-full bg-white/[0.08] px-6 py-3.5 text-[15px] font-semibold text-white hairline">Back</button>}
            {step === 1 && <button disabled={!pu} onClick={() => setStep(2)} className="cta press flex-1 rounded-full py-3.5 text-[15px] font-semibold">{pu ? "Continue" : "Select your polling unit"}</button>}
            {step === 2 && <button disabled={nums.errs.length > 0} onClick={() => setStep(3)} className="cta press flex-1 rounded-full py-3.5 text-[15px] font-semibold">Continue</button>}
            {step === 3 && <button disabled={!!busy} onClick={submit} className="cta press flex-1 rounded-full py-3.5 text-[15px] font-semibold">{weight >= 40 ? "Submit · confidence " + weight : "Submit text-only report"}</button>}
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
