"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseEc8a } from "@/lib/ec8a-parser";
import { PULSE_BY_ID, PULSE_TAGS, emptyPulseCounts, type PulseCounts, type PulseLogItem, type PulsePayload, type PulseTag } from "@/lib/pulse";
import type { WitnessItem } from "@/lib/store";
import { ShareActions } from "./ShareButtons";
import { WitnessBadge } from "./LiveOps";
import { PARTIES, PARTY_BY_ID, STATES, TIERS, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import type { ConsensusStatus } from "@/lib/consensus";
import { Emblem, PartyBadge, PartyLogo, Ring, STATUS_META, StatusChip, fmt } from "./ui";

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
  size: number;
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



const STEPS = ["Locate PU", "Enter EC8A tallies", "Attach evidence", "Receipt"];
const EXPERIENCES = ["Smooth", "Long delays", "BVAS issues", "Irregularities seen"];
const ISSUES = ["Vote buying", "Late materials", "Intimidation", "Result sheet not posted", "Over-voting"];
const QUICK_STATES = ["LA", "FC", "KN", "RI", "OY", "KD", "EN", "AN"];

type SheetKind = "state" | "lga" | "ward" | "pu" | "constituency";

function Glass({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div className={"lg rounded-[26px] " + (className ?? "")} style={style}>{children}</div>;
}

function Chip({ on, onClick, children, tone }: { on: boolean; onClick: () => void; children: React.ReactNode; tone?: "rose" }) {
  return (
    <button
      onClick={onClick}
      className={"tap rounded-full px-3.5 py-2 text-[13px] font-medium " + (on ? (tone === "rose" ? "bg-rose-500/25 text-rose-100 ring-1 ring-rose-400/50" : "lg-emerald text-white") : "lg-pill text-slate-300")}
    >
      {children}
    </button>
  );
}

const fmtBytes = (b: number) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
const fmtDist = (km: number) => (km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " km");

function Svg({ size = 18, children, sw = 2 }: { size?: number; children: React.ReactNode; sw?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
}
const Ico = {
  pin: (s = 16) => <Svg size={s}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Svg>,
  building: (s = 16) => <Svg size={s}><path d="M4 21V8l8-5 8 5v13" /><path d="M9 21v-6h6v6M4 21h16" /></Svg>,
  grid: (s = 16) => <Svg size={s}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></Svg>,
  ballot: (s = 16) => <Svg size={s}><path d="M4 13h16v7H4z" /><path d="M8 13V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v8" /><path d="m10 8.5 1.5 1.5L14 7.5" /></Svg>,
  chev: (s = 14) => <Svg size={s} sw={2.4}><path d="m9 6 6 6-6 6" /></Svg>,
  back: (s = 18) => <Svg size={s} sw={2.4}><path d="m15 6-6 6 6 6" /></Svg>,
  check: (s = 16) => <Svg size={s} sw={2.6}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>,
  search: (s = 16) => <Svg size={s}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></Svg>,
  x: (s = 14) => <Svg size={s} sw={2.4}><path d="M6 6l12 12M18 6 6 18" /></Svg>,
  out: (s = 12) => <Svg size={s} sw={2.4}><path d="M8 16 16 8M9 8h7v7" /></Svg>,
  gps: (s = 18) => <Svg size={s}><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" /></Svg>,
  scan: (s = 22) => <Svg size={s}><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 9h8M8 12h8M8 15h5" /></Svg>,
  video: (s = 26) => <Svg size={s} sw={1.8}><rect x="3" y="6" width="13" height="12" rx="3" /><path d="m16 10.5 5-3v9l-5-3" /></Svg>,
  doc: (s = 26) => <Svg size={s} sw={1.8}><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5" /></Svg>,
  pulse: (s = 15) => <Svg size={s} sw={2.2}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></Svg>,
  form: (s = 15) => <Svg size={s} sw={2.2}><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M9 8h6M9 12h6M9 16h3" /></Svg>,
  people: (s = 16) => <Svg size={s}><circle cx="9" cy="8" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9" r="2.4" /><path d="M15.5 14.2A4.6 4.6 0 0 1 21 18.6" /></Svg>,
};

function PulseIcon({ id }: { id: PulseTag }) {
  switch (id) {
    case "inec_arrived": return <Svg size={19} sw={2.1}><path d="M3 16V8.5h10V16" /><path d="M13 11h4l3 3v2h-7" /><circle cx="7" cy="17" r="1.8" /><circle cx="16.5" cy="17" r="1.8" /></Svg>;
    case "bvas_working": return <Svg size={19} sw={2.1}><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="m9.2 12.2 2 2 3.8-4" /></Svg>;
    case "bvas_issue": return <Svg size={19} sw={2.1}><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M12 8v4.5M12 16h.01" /></Svg>;
    case "late_materials": return <Svg size={19} sw={2.1}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9.5 2.5h5" /></Svg>;
    case "queue_moving": return <Svg size={19} sw={2.1}><circle cx="6" cy="7" r="2" /><circle cx="12" cy="7" r="2" /><path d="M3.5 14a2.5 2.5 0 0 1 5 0M9.5 14a2.5 2.5 0 0 1 5 0" /><path d="M15 18h6m-2.5-2.5L21 18l-2.5 2.5" /></Svg>;
    case "incident": return <Svg size={19} sw={2.1}><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9.5v4M12 17h.01" /></Svg>;
  }
}

interface SheetItem { code: string; label: string; sub?: string; meta?: string }

/** iOS Liquid Glass bottom sheet picker: spring in, drag-to-dismiss, sticky search. */
function Sheet({ title, subtitle, items, value, onPick, onClose, placeholder }: { title: string; subtitle?: string; items: SheetItem[]; value: string; onPick: (code: string) => void; onClose: () => void; placeholder: string }) {
  const [q, setQ] = useState("");
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const close = useCallback(() => { setClosing(true); setTimeout(onClose, 250); }, [onClose]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", k); };
  }, [close]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((i) => (i.label + " " + i.code + " " + (i.sub ?? "")).toLowerCase().includes(s)) : items;
  }, [q, items]);
  const style: React.CSSProperties | undefined = closing
    ? { transform: "translate3d(0,100%,0)", transition: "transform 250ms cubic-bezier(0.4,0,1,1)" }
    : !entered ? undefined
    : drag ? { transform: "translate3d(0," + drag + "px,0)", transition: "none" }
    : { transform: "translate3d(0,0,0)", transition: "transform 320ms cubic-bezier(0.32,0.72,0,1)" };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div onClick={close} className={"absolute inset-0 bg-black/55 " + (closing ? "fade-out" : "fade-in")} />
      <div onAnimationEnd={() => setEntered(true)} className={"sheet-surface relative flex max-h-[84dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[32px] " + (entered ? "" : "sheet-up")} style={style}>
        <div
          className="shrink-0 touch-none px-5 pb-3 pt-2.5"
          onTouchStart={(e) => { startY.current = e.touches[0].clientY; }}
          onTouchMove={(e) => { if (startY.current != null) setDrag(Math.max(0, e.touches[0].clientY - startY.current)); }}
          onTouchEnd={() => { startY.current = null; if (drag > 110) close(); else setDrag(0); }}
        >
          <div className="mx-auto h-[5px] w-10 rounded-full bg-white/25" />
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[20px] font-bold tracking-[-0.02em] text-white">{title}</p>
              {subtitle && <p className="mt-0.5 truncate text-[12.5px] tabular-nums text-slate-400">{subtitle}</p>}
            </div>
            <button onClick={close} aria-label="Close" className="tap lg-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-200">{Ico.x(13)}</button>
          </div>
          <div className="lg-inset mt-3 flex h-11 items-center gap-2 rounded-[14px] px-3 text-slate-400 focus-within:ring-1 focus-within:ring-emerald-400/40">
            {Ico.search(16)}
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-slate-500" />
            {q && <button onClick={() => setQ("")} aria-label="Clear search" className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[#0b0f16]">{Ico.x(10)}</button>}
          </div>
        </div>
        <div className="lg-rows min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(20px,env(safe-area-inset-bottom))]">
          {list.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-slate-500">No matches for “{q}”</p>}
          {list.map((it) => {
            const on = it.code === value;
            return (
              <button key={it.code} onClick={() => { onPick(it.code); close(); }} className={"flex w-full items-center gap-3 px-5 py-3 text-left transition-colors active:bg-white/[0.06] " + (on ? "bg-emerald-400/[0.07]" : "")}>
                <span className="min-w-0 flex-1">
                  <span className={"block truncate text-[15.5px] " + (on ? "font-semibold text-white" : "text-slate-100")}>{it.label}</span>
                  {it.sub && <span className="block truncate font-mono text-[11px] tabular-nums text-slate-500">{it.sub}</span>}
                </span>
                {it.meta && <span className="shrink-0 text-[12px] tabular-nums text-slate-400">{it.meta}</span>}
                <span className="flex w-5 shrink-0 justify-end text-emerald-300">{on ? Ico.check(17) : null}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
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
  const [pulseFeed, setPulseFeed] = useState<PulseLogItem[]>([]);
  const [flash, setFlash] = useState<PulseTag | null>(null);
  const [sheet, setSheet] = useState<SheetKind | null>(null);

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
    if (!puCode) { setPuPulse(emptyPulseCounts()); setPulseFeed([]); return; }
    fetch("/api/pulse?pu=" + encodeURIComponent(puCode), { cache: "no-store" }).then((r) => r.json()).then((j: PulsePayload) => { setPuPulse(j.scope.counts); setPulseFeed((j.recent ?? []).filter((x) => x.puCode === puCode).slice(0, 5)); }).catch(() => {});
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
    setVideo({ hash, thumb: info.thumb, seconds: info.seconds, name: file.name, url: null, uploading: true, size: file.size });
    setBusy(null); haptic("light");
    const url = await uploadEvidence(file, "video", hash);
    setVideo((v) => (v && v.hash === hash ? { ...v, url, uploading: false } : v));
  }
  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ hash, thumb, seconds: null, name: file.name, url: null, uploading: true, size: file.size });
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
      setPulseFeed((f) => [{ id: "local-" + Date.now(), tag, puCode: pu.code, puName: pu.name, stateCode, lga: lga?.name ?? "", note: pulseNote || null, telegramVerified: !!tg?.initData, gpsMatch: !!j.pulse?.gpsMatch, createdAt: Date.now() }, ...f].slice(0, 5));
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


  const sc = stateCode ? stateCounts[stateCode] : undefined;
  const tap = () => haptic("light");
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [step, mode]);
  const puStatus = pu ? witness?.items.find((i) => i.code === pu.code)?.status : undefined;
  const dispDist = gpsDist ?? (near.length ? near[0].distanceKm : null);
  const cardUrl = result ? "/api/share-card?scope=pu&id=" + encodeURIComponent(result.pu.code.replace(/\//g, "-")) + "&tier=" + tier : "";

  function tapPulse(t: PulseTag) {
    haptic("light");
    setFlash(t);
    setTimeout(() => setFlash((f) => (f === t ? null : f)), 900);
    void sendPulse(t);
  }

  const sheetCfg: { title: string; subtitle?: string; items: SheetItem[]; value: string; placeholder: string; onPick: (c: string) => void } | null =
    sheet === "state" ? { title: "State", subtitle: "36 states + FCT · INEC directory", placeholder: "Search states", value: stateCode, items: [...STATES].sort((x, y) => x.name.localeCompare(y.name)).map((s) => ({ code: s.code, label: s.name, sub: s.zone, meta: stateCounts[s.code] ? fmt(stateCounts[s.code].pollingUnits) + " PUs" : undefined })), onPick: (c) => { setPending(null); setStateCode(c); } }
    : sheet === "lga" ? { title: "Local Government Area", subtitle: (st?.name ?? "") + " · " + lgas.length + " LGAs", placeholder: "Search LGAs", value: lgaCode, items: lgas.map((l) => ({ code: l.code, label: titleCase(l.name), sub: "LGA " + l.code, meta: fmt(l.n ?? 0) + " PUs" })), onPick: (c) => { setPending(null); setLgaCode(c); } }
    : sheet === "ward" ? { title: "Ward", subtitle: (lga ? titleCase(lga.name) : "") + " · " + wards.length + " registration areas", placeholder: "Search wards", value: wardCode, items: wards.map((w) => ({ code: w.code, label: titleCase(w.name), sub: "RA " + w.code, meta: fmt(w.n ?? 0) + " PUs" })), onPick: (c) => { setPending(null); setWardCode(c); } }
    : sheet === "pu" ? { title: "Polling Unit", subtitle: (ward ? titleCase(ward.name) : "") + " · " + pus.length + " polling units", placeholder: "Search name or PU number", value: puCode, items: pus.map((p) => ({ code: p.code, label: p.name, sub: p.code, meta: p.lat != null ? "GPS" : undefined })), onPick: (c) => setPuCode(c) }
    : sheet === "constituency" && race ? { title: tier === "senate" ? "Senatorial District" : "Federal Constituency", subtitle: (st?.name ?? "") + " · " + race.constituencies.length + " options", placeholder: "Search", value: constituency, items: race.constituencies.map((c) => ({ code: c, label: titleCase(c) })), onPick: (c) => setConstituency(c) }
    : null;

  const locRow = (k: SheetKind, label: string, icon: React.ReactNode, tint: string, value: string, hint: string | undefined, disabled: boolean) => (
    <button key={k} disabled={disabled} onClick={() => { tap(); setSheet(k); }} className="flex min-h-[58px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors active:bg-white/[0.05] disabled:opacity-40">
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px]" style={{ background: tint + "22", color: tint, boxShadow: "inset 0 0 0 1px " + tint + "40" }}>{icon}</span>
      <span className="w-[70px] shrink-0 text-[14px] text-slate-300">{label}</span>
      <span className="min-w-0 flex-1 text-right">
        <span className={"block truncate text-[14.5px] " + (value ? "font-semibold text-white" : "text-slate-500")}>{value || "Select"}</span>
        {hint && <span className="block truncate text-[11px] tabular-nums text-slate-500">{hint}</span>}
      </span>
      <span className="shrink-0 text-slate-500">{Ico.chev(14)}</span>
    </button>
  );

  const locationCard = (
    <div>
      <p className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Polling unit location</p>
      <Glass className="lg-rows overflow-hidden !rounded-[22px]">
        {locRow("state", "State", Ico.pin(15), "#34d399", st?.name ?? "", sc ? fmt(sc.lgas) + " LGAs · " + fmt(sc.pollingUnits) + " PUs" : "36 states + FCT", false)}
        {locRow("lga", "LGA", Ico.building(15), "#38bdf8", lga ? titleCase(lga.name) : "", lga ? "LGA " + lga.code + " · " + fmt(lga.n ?? 0) + " PUs" : lgas.length ? lgas.length + " LGAs" : undefined, !lgas.length)}
        {locRow("ward", "Ward", Ico.grid(15), "#a78bfa", ward ? titleCase(ward.name) : "", ward ? "RA " + ward.code + " · " + fmt(ward.n ?? 0) + " PUs" : wards.length ? wards.length + " wards" : undefined, !wards.length)}
        {locRow("pu", "Unit", Ico.ballot(15), "#fbbf24", pu ? pu.name : "", pu ? pu.code : pus.length ? pus.length + " polling units" : undefined, !pus.length)}
      </Glass>
    </div>
  );

  const quickStates = (
    <div>
      <p className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Quick state</p>
      <div className="fade-x no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1">
        {QUICK_STATES.map((c) => {
          const s = STATES.find((x) => x.code === c);
          if (!s) return null;
          const on = stateCode === c;
          return <button key={c} onClick={() => { setPending(null); setStateCode(c); haptic("light"); }} className={"tap h-9 shrink-0 snap-start rounded-full px-4 text-[13.5px] font-medium " + (on ? "pill-on" : "lg-pill text-slate-200")}>{c === "FC" ? "FCT" : s.name}</button>;
        })}
        <span className="w-2 shrink-0" />
      </div>
    </div>
  );

  const puStrip = pu && st ? (
    <div className="rise lg-emerald flex items-center gap-3 rounded-[22px] p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/25 text-emerald-200 shadow-[0_0_22px_rgba(52,211,153,0.45)] ring-1 ring-emerald-300/40">{Ico.check(18)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-white">{pu.name}</p>
        <p className="truncate font-mono text-[11px] tabular-nums text-emerald-100/70">{pu.code} · {st.name}{gpsDist != null ? " · " + fmtDist(gpsDist) : ""}</p>
      </div>
      {mode === "pulse" ? (
        <button onClick={() => { tap(); setSheet("pu"); }} className="tap shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white ring-1 ring-white/15">Change</button>
      ) : puStatus ? <WitnessBadge status={puStatus} /> : <span className="shrink-0 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 ring-1 ring-emerald-300/30">Ready</span>}
    </div>
  ) : null;

  const radarCard = (
    <Glass className="overflow-hidden p-4">
      <div className="pointer-events-none absolute -right-14 -top-20 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
      <div className="relative flex items-center gap-4">
        <div className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center">
          <span className="radar-ring absolute inset-0 rounded-full border border-emerald-300/60" />
          <span className="radar-ring d2 absolute inset-0 rounded-full border border-emerald-300/60" />
          <span className="radar-ring d3 absolute inset-0 rounded-full border border-emerald-300/60" />
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full text-emerald-200 shadow-[0_0_24px_rgba(52,211,153,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] ring-1 ring-emerald-300/50" style={{ background: "radial-gradient(circle at 35% 30%, rgba(110,231,183,0.55), rgba(16,185,129,0.25) 60%, rgba(6,78,59,0.4))" }}>{Ico.gps(20)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold tracking-[-0.01em] text-white">GPS Radar</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-slate-400">{gpsMsg || "Match your location against " + (totals ? fmt(totals.pollingUnits) + " " : "") + "INEC polling units. Within 500 m adds evidence weight."}</p>
        </div>
      </div>
      {gps && dispDist != null && (
        <div className={"rise relative mt-3.5 flex items-center gap-3 rounded-[18px] px-3 py-2.5 " + (dispDist <= 0.5 ? "lg-emerald" : "bg-amber-400/10 ring-1 ring-amber-300/30")}>
          <span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-full " + (dispDist <= 0.5 ? "bg-emerald-400 text-[#022c1c] shadow-[0_0_18px_rgba(52,211,153,0.7)]" : "bg-amber-400/25 text-amber-200")}>{dispDist <= 0.5 ? Ico.check(15) : Ico.gps(15)}</span>
          <div className="min-w-0 flex-1">
            <p className={"text-[13.5px] font-semibold " + (dispDist <= 0.5 ? "text-emerald-50" : "text-amber-100")}>{dispDist <= 0.5 ? "GPS-Verified" : "Outside 500 m radius"} · <span className="tabular-nums">{fmtDist(dispDist)}</span></p>
            <p className="truncate text-[11.5px] text-slate-300/70">{dispDist <= 0.5 ? "+15 evidence weight" : "No GPS weight · reporting still allowed"}</p>
          </div>
          {dispDist <= 0.5 && <span className="shrink-0 rounded-full bg-emerald-300/20 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-100">+15</span>}
        </div>
      )}
      <button onClick={() => { tap(); locate(); }} className="lg-btn relative mt-3.5 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15.5px] font-semibold">{Ico.gps(18)}{gps ? "Re-scan Location" : "Detect Nearest Polling Unit"}</button>
      {near.length > 1 && (
        <div className="lg-inset lg-rows relative mt-3 overflow-hidden rounded-[16px]">
          {near.map((nn) => (
            <button key={nn.code} onClick={() => choose(nn)} className={"flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[12.5px] transition-colors " + (puCode === nn.code ? "bg-emerald-400/10 text-white" : "text-slate-300")}>
              <span className="min-w-0 truncate">{nn.name}</span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">{fmtDist(nn.distanceKm)}</span>
            </button>
          ))}
        </div>
      )}
    </Glass>
  );

  const witnessCard = witness ? (
    <Glass className="p-3.5 !rounded-[22px]">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-amber-400/12 text-amber-200 ring-1 ring-amber-300/30">{Ico.people(17)}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-white">Needs a Second Witness</p>
          <p className="truncate text-[11.5px] tabular-nums text-slate-400">
            {witness.src === "gps"
              ? fmt(witness.counts.disputed) + " disputed · " + fmt(witness.counts.pending_verification) + " single · " + fmt(witness.counts.unreported ?? 0) + " unreported · " + witness.radiusKm + " km"
              : fmt(witness.counts.disputed) + " disputed · " + fmt(witness.counts.pending_verification) + " single-witness in " + (st?.name ?? "this state")}
          </p>
        </div>
        {witness.src === "gps" ? (
          <div className="flex shrink-0 rounded-full bg-black/25 p-0.5 ring-1 ring-white/[0.06]">
            {[2, 5].map((km) => <button key={km} onClick={() => setRadius(km)} className={"rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all " + (radius === km ? "lg-thumb text-white" : "text-slate-400")}>{km} km</button>)}
          </div>
        ) : witness.items.length === 0 ? <span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-medium text-slate-400">All clear</span> : null}
      </div>
      {witness.items.length > 0 && (
        <div className="lg-inset lg-rows mt-3 overflow-hidden rounded-[16px]">
          {(wAll ? witness.items.slice(0, 15) : witness.items.slice(0, 2)).map((it) => (
            <div key={it.code} className={"flex items-center gap-2.5 px-3 py-2.5 " + (puCode === it.code ? "bg-emerald-400/10" : "")}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5"><WitnessBadge status={it.status} />{it.distanceM != null && <span className="font-mono text-[10.5px] tabular-nums text-slate-400">{it.distanceM < 1000 ? it.distanceM + " m" : (it.distanceM / 1000).toFixed(1) + " km"}</span>}</div>
                <p className="mt-0.5 truncate text-[12.5px] font-medium text-white">{it.name}</p>
                <p className="truncate font-mono text-[10px] text-slate-500">{it.code} · {titleCase(it.ward)}</p>
              </div>
              <button onClick={() => { tap(); corroborate(it); }} className={"tap shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold " + (it.status === "unreported" ? "lg-pill text-white" : "lg-btn")}>{it.status === "unreported" ? "Report" : "Corroborate"}</button>
            </div>
          ))}
        </div>
      )}
      {witness.items.length > 2 && <button onClick={() => setWAll(!wAll)} className="mt-2 w-full text-center text-[12px] font-medium text-slate-400">{wAll ? "Show fewer" : "Show " + Math.min(15, witness.items.length) + " nearest"}</button>}
    </Glass>
  ) : null;

  const segLabel = (id: "pulse" | "report") => (id === "pulse" ? <>{Ico.pulse(14)}Election Pulse</> : <>{Ico.form(14)}Report EC8A</>);
  const valueLevel = weight >= 85 ? "High-evidence report" : weight >= 40 ? "Evidence-backed" : weight > 0 ? "Low evidence" : "No evidence yet";

  return (
    <div className="mini-root relative mx-auto flex min-h-[100dvh] max-w-[430px] flex-col">
      <div className="aurora" aria-hidden><i className="o1" /><i className="o2" /><i className="o3" /></div>

      <header className="sticky top-0 z-30 px-3 pb-2 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="top-fade pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+24px)]" />
        <div className="lg-bar relative rounded-[26px] p-2">
          <div className="flex items-center justify-between pl-1 pr-0.5">
            <div className="flex items-center gap-2.5">
              <Emblem size={30} />
              <div className="leading-none">
                <p className="text-[17px] font-bold tracking-[-0.025em] text-white">weRev</p>
                <p className="mt-[3px] flex items-center gap-1.5 text-[10.5px] font-medium text-slate-400"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />{tg ? "Telegram · " + (tg.initDataUnsafe.user?.first_name ?? "Citizen") : "Citizen Reporter · INEC"}</p>
              </div>
            </div>
            <Link href="/" className="tap lg-pill flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold text-slate-100">Portal{Ico.out(11)}</Link>
          </div>
          <div className="relative mt-2 grid grid-cols-2 rounded-full bg-black/30 p-[3px] ring-1 ring-white/[0.06]">
            <span className="lg-thumb absolute bottom-[3px] left-[3px] top-[3px] w-[calc(50%-3px)] rounded-full transition-transform duration-300 ease-out" style={{ transform: mode === "report" ? "translateX(100%)" : "translateX(0)" }} />
            {(["pulse", "report"] as const).map((id) => (
              <button key={id} onClick={() => { setMode(id); haptic("light"); }} className={"relative z-10 flex h-9 items-center justify-center gap-1.5 text-[13.5px] font-semibold transition-colors duration-300 " + (mode === id ? "text-white" : "text-slate-400")}>{segLabel(id)}</button>
            ))}
          </div>
          {mode === "report" && (
            <div className="px-1.5 pb-0.5 pt-2.5">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/[0.09]">
                    <span className="block h-full rounded-full bg-gradient-to-r from-emerald-300 to-emerald-500 shadow-[0_0_8px_rgba(52,211,153,0.8)] transition-all duration-500 ease-out" style={{ width: i <= step ? "100%" : "0%" }} />
                  </span>
                ))}
              </div>
              <p className="mt-1.5 flex items-center justify-between text-[11.5px]">
                <span className="font-semibold text-slate-200">Step {step} of 4 <span className="font-medium text-slate-400">· {STEPS[step - 1]}</span></span>
                {pu && step > 1 && <span className="max-w-[45%] truncate font-mono text-[10.5px] tabular-nums text-slate-500">{pu.code}</span>}
              </p>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1 space-y-4 px-4 pb-36 pt-2">
        {mode === "report" && step === 1 && (
          <section className="space-y-4 rise">
            <div className="px-1 pt-1">
              <h1 className="title-ios text-white">Locate your polling unit</h1>
              <p className="mt-1.5 text-[13.5px] tabular-nums text-slate-400">{totals ? fmt(totals.pollingUnits) + " official INEC units · " + fmt(totals.wards) + " wards · " + fmt(totals.lgas) + " LGAs" : "Loading INEC directory…"}</p>
            </div>
            {radarCard}
            {quickStates}
            {locationCard}
            {puStrip}
            {witnessCard}
          </section>
        )}

        {mode === "pulse" && (
          <section className="space-y-4 rise">
            <div className="px-1 pt-1">
              <h1 className="title-ios text-white">Election-Day Pulse</h1>
              <p className="mt-1.5 text-[13.5px] text-slate-400">8:00 AM – 2:30 PM WAT · before counting starts</p>
            </div>
            {puStrip ?? (<>{quickStates}{locationCard}</>)}
            <div className="grid grid-cols-2 gap-3">
              {PULSE_TAGS.map((t) => {
                const n = puPulse[t.id];
                const on = n > 0 || flash === t.id;
                return (
                  <button
                    key={t.id}
                    disabled={!pu}
                    onClick={() => tapPulse(t.id)}
                    className={"tap relative flex h-[116px] flex-col justify-between overflow-hidden rounded-[26px] p-3.5 text-left active:scale-[0.97] disabled:opacity-45 " + (on ? "" : "lg ") + (flash === t.id ? "glow-pop" : "")}
                    style={on ? { background: "linear-gradient(160deg, " + t.tone + "45 0%, " + t.tone + "14 60%, " + t.tone + "2a 100%)", border: "1px solid " + t.tone + "70", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 16px 34px -14px " + t.tone + "aa", backdropFilter: "blur(28px) saturate(180%)", WebkitBackdropFilter: "blur(28px) saturate(180%)" } : undefined}
                  >
                    <div className="flex items-start justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full transition-all duration-300" style={on ? { background: t.tone, color: "#05070b", boxShadow: "0 0 20px " + t.tone + "b0, inset 0 1px 0 rgba(255,255,255,0.5)" } : { background: t.tone + "1f", color: t.tone, boxShadow: "inset 0 0 0 1px " + t.tone + "50" }}><PulseIcon id={t.id} /></span>
                      <span className={"min-w-[26px] rounded-full px-2 py-0.5 text-center text-[11.5px] font-bold tabular-nums " + (on ? "bg-white/90 text-[#05070b]" : "bg-white/[0.07] text-slate-400")}>{fmt(n)}</span>
                    </div>
                    <div>
                      <p className="text-[14.5px] font-semibold leading-tight tracking-[-0.01em] text-white">{t.id === "incident" ? "Incident" : t.label}</p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">{n === 1 ? "1 report" : fmt(n) + " reports"} at this PU</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <Glass className="p-2 !rounded-[22px]">
              <div className="flex items-center gap-2">
                <input value={pulseNote} onChange={(e) => setPulseNote(e.target.value.slice(0, 140))} disabled={!pu} placeholder={pu ? "Add a short note (optional)" : "Select your polling unit first"} className="lg-inset h-11 min-w-0 flex-1 rounded-full px-4 text-[14px] text-white outline-none placeholder:text-slate-500 disabled:opacity-50" />
                <span className="shrink-0 pr-2 text-[11px] tabular-nums text-slate-500">{pulseNote.length}/140</span>
              </div>
              <p className="px-2 pb-1 pt-2 text-[11px] text-slate-500">Tap a tile to log instantly · one signal per tag every 30 min{gps ? " · GPS attached" : ""}</p>
            </Glass>
            {pulseMsg && <p className={"rise rounded-[16px] px-3.5 py-2.5 text-[12.5px] " + (pulseMsg.ok ? "lg-emerald text-emerald-50" : "bg-rose-500/10 text-rose-200 ring-1 ring-rose-500/25")}>{pulseMsg.text}</p>}
            {pu && (
              <Glass className="overflow-hidden !rounded-[22px]">
                <p className="px-4 pb-2 pt-3.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Recent at this PU</p>
                {pulseFeed.length === 0 ? <p className="px-4 pb-4 text-[13px] text-slate-400">No pulses at this polling unit yet — be the first.</p> : (
                  <div className="lg-rows pb-1">
                    {pulseFeed.map((f) => (
                      <div key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PULSE_BY_ID[f.tag].tone, boxShadow: "0 0 10px " + PULSE_BY_ID[f.tag].tone }} />
                        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-white">{PULSE_BY_ID[f.tag].label}</span>{f.note && <span className="block truncate text-[11.5px] text-slate-400">{f.note}</span>}</span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">{new Date(f.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })} WAT</span>
                      </div>
                    ))}
                  </div>
                )}
              </Glass>
            )}
            {pu && <button onClick={() => { tap(); setMode("report"); setStep(1); }} className="w-full text-center text-[12.5px] font-medium text-slate-400">Counting finished? Switch to Report EC8A →</button>}
          </section>
        )}

        {mode === "report" && step === 2 && (
          <section className="space-y-4 rise">
            <div className="px-1 pt-1">
              <h1 className="title-ios text-white">Enter EC8A tallies</h1>
              <p className="mt-1.5 truncate text-[13.5px] text-slate-400">Figures announced at {pu?.name ?? "your polling unit"}</p>
            </div>
            <div className="fade-x no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
              {TIERS.map((t) => <button key={t.id} onClick={() => { setTier(t.id); haptic("light"); }} className={"tap h-9 shrink-0 snap-start rounded-full px-4 text-[13.5px] font-medium " + (tier === t.id ? "pill-on" : "lg-pill text-slate-300")}>{t.label}</button>)}
              <span className="w-2 shrink-0" />
            </div>
            {race && race.constituencies.length > 0 && (
              <Glass className="overflow-hidden !rounded-[20px]">
                <button onClick={() => { tap(); setSheet("constituency"); }} className="flex min-h-[54px] w-full items-center gap-3 px-4 text-left active:bg-white/[0.05]">
                  <span className="flex-1 text-[14px] text-slate-300">{tier === "senate" ? "Senatorial district" : "Federal constituency"}</span>
                  <span className={"max-w-[55%] truncate text-[14.5px] " + (constituency ? "font-semibold text-white" : "text-slate-500")}>{constituency ? titleCase(constituency) : "Select"}</span>
                  <span className="text-slate-500">{Ico.chev(14)}</span>
                </button>
              </Glass>
            )}
            {!race && <div className="lg h-28 animate-pulse rounded-[26px]" />}
            {race && ballot.length === 0 && (
              <Glass className="p-4">
                <p className="text-[15px] font-semibold text-white">{race.status === "select-constituency" ? "Choose your constituency" : race.status === "none" ? "No INEC election here" : "Official INEC Candidate List Pending"}</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{race.note}</p>
              </Glass>
            )}
            {race && ballot.length > 0 && (
              <>
                <Glass className="overflow-hidden p-4">
                  <div className="pointer-events-none absolute -left-12 -top-16 h-44 w-44 rounded-full bg-teal-400/20 blur-3xl" />
                  <div className="relative flex items-center gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] text-teal-50 shadow-[0_8px_24px_-8px_rgba(45,212,191,0.7),inset_0_1px_0_rgba(255,255,255,0.4)]" style={{ background: "linear-gradient(160deg, #2dd4bf 0%, #0d9488 60%, #115e59 100%)" }}>{Ico.scan(24)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[15.5px] font-semibold text-white">EC8A Auto-Read<span className="rounded-full bg-teal-300/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-teal-200 ring-1 ring-teal-300/30">On-device</span></p>
                      <p className="mt-0.5 text-[12px] leading-snug text-slate-400">Snap the posted result sheet — every party figure is pre-filled for you to confirm.</p>
                    </div>
                  </div>
                  {ocr?.status === "running" ? (
                    <div className="relative mt-3.5">
                      <div className="flex justify-between text-[11.5px] text-slate-300"><span>Reading Form EC8A…</span><span className="tabular-nums">{Math.round(ocr.progress * 100)}%</span></div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.07]"><div className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-teal-300 to-emerald-400 transition-all duration-300" style={{ width: Math.max(4, ocr.progress * 100) + "%" }}><span className="shimmer absolute inset-0" /></div></div>
                    </div>
                  ) : (
                    <label onClick={tap} className="lg-btn relative mt-3.5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[15px] font-semibold">
                      {Ico.scan(18)}{ocr ? "Re-scan Form EC8A Photo" : "Scan Form EC8A Photo"}
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => autoRead(e.target.files?.[0])} />
                    </label>
                  )}
                  {ocr?.status === "done" && ocr.found > 0 && (
                    <div className="relative mt-3 flex flex-wrap items-center gap-2 text-[11.5px]">
                      <span className={"rounded-full px-2.5 py-1 font-semibold ring-1 " + (ocr.level === "high" ? "bg-emerald-500/12 text-emerald-300 ring-emerald-400/30" : ocr.level === "medium" ? "bg-amber-500/12 text-amber-300 ring-amber-400/30" : "bg-rose-500/12 text-rose-300 ring-rose-400/30")}>{ocr.level === "high" ? "High" : ocr.level === "medium" ? "Medium" : "Low"} confidence · {ocr.confidence}%</span>
                      <span className="text-slate-400">Read {ocr.found}/{ocr.expected} parties · review every row</span>
                    </div>
                  )}
                  {ocr?.status === "done" && ocr.sumMatchesValid === false && <p className="relative mt-2 text-[11.5px] text-amber-300">The sheet&apos;s party figures don&apos;t add up to its valid-votes line — check carefully.</p>}
                  {ocr?.message && <p className="relative mt-2 text-[11.5px] text-amber-300">{ocr.message}</p>}
                </Glass>
                <div className="flex items-baseline justify-between px-1">
                  <p className="truncate text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">{race.label}</p>
                  <p className="shrink-0 text-[11.5px] tabular-nums text-slate-500">{ballot.length} parties · {race.status === "siec" ? "SIEC" : "INEC"}</p>
                </div>
                <Glass className="lg-rows overflow-hidden !rounded-[24px]">
                  {ballot.map((pid) => {
                    const c = candidateOf(pid);
                    const has = (votes[pid] ?? "") !== "" && Number(votes[pid]) > 0;
                    return (
                      <div key={pid} className={"flex items-center gap-3 px-3 py-2.5 transition-colors " + (has ? "bg-emerald-400/[0.05]" : "")}>
                        <span className="shrink-0 overflow-hidden rounded-[11px] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.6)] ring-1 ring-white/20"><PartyLogo id={pid} size={40} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] font-semibold tracking-[-0.01em] text-white">{pid}</p>
                          <p className="truncate text-[11.5px] text-slate-400">{c ? (c.name ? titleCase(c.name) : "Court order · name not listed") : PARTY_BY_ID[pid]?.name}</p>
                          {ocr?.status === "done" && ocr.tallies[pid] != null && (String(ocr.tallies[pid]) === (votes[pid] ?? "") ? <p className="text-[10.5px] font-medium text-emerald-300">EC8A ✓ {fmt(ocr.tallies[pid])}</p> : <p className="text-[10.5px] font-semibold text-amber-300">EC8A reads {fmt(ocr.tallies[pid])}</p>)}
                        </div>
                        <div className="lg-inset flex h-10 shrink-0 items-center rounded-full">
                          <button aria-label={"Decrease " + pid} onClick={() => bump(pid, -1)} className="flex h-10 w-9 items-center justify-center rounded-full text-[19px] text-slate-300 active:scale-90 active:bg-white/10">−</button>
                          <input aria-label={pid + " votes"} inputMode="numeric" value={votes[pid] ?? ""} onChange={(e) => setVotes({ ...votes, [pid]: e.target.value.replace(/\D/g, "") })} placeholder="0" className="w-[52px] bg-transparent text-center text-[17px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600" />
                          <button aria-label={"Increase " + pid} onClick={() => bump(pid, 1)} className="flex h-10 w-9 items-center justify-center rounded-full text-[19px] text-slate-300 active:scale-90 active:bg-white/10">+</button>
                        </div>
                      </div>
                    );
                  })}
                </Glass>
                <Glass className="grid grid-cols-3 overflow-hidden !rounded-[22px]">
                  {([["Accredited", accredited, setAccredited], ["Valid", valid, setValid], ["Rejected", rejected, setRejected]] as const).map(([k, v, set], i) => (
                    <label key={k} className={"block px-2 py-3 " + (i ? "shadow-[inset_0.5px_0_0_rgba(255,255,255,0.08)]" : "")}>
                      <span className="block text-center text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">{k}</span>
                      <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ""))} placeholder="0" className="mt-1 w-full bg-transparent text-center text-[22px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600" />
                    </label>
                  ))}
                </Glass>
                {nums.errs.length > 0 && nums.sum > 0 && <p className="px-1 text-[12px] text-amber-300">{nums.errs[0]}</p>}
              </>
            )}
          </section>
        )}

        {mode === "report" && step === 3 && (
          <section className="space-y-4 rise">
            <div className="px-1 pt-1">
              <h1 className="title-ios text-white">Attach evidence</h1>
              <p className="mt-1.5 text-[13.5px] text-slate-400">Proof makes your report count toward consensus.</p>
            </div>
            <Glass className="overflow-hidden p-4">
              <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full blur-3xl" style={{ background: meterColor + "40" }} />
              <div className="relative flex items-center gap-4">
                <Ring value={weight} color={meterColor} size={72} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Evidence weight</p>
                  <p className="mt-0.5 text-[26px] font-bold leading-none tracking-[-0.02em] tabular-nums text-white">{weight}<span className="text-[15px] font-semibold text-slate-500"> / 100</span></p>
                  <p className="mt-1 text-[12px] font-medium" style={{ color: weight > 0 ? meterColor : "#94a3b8" }}>{valueLevel}</p>
                </div>
              </div>
              <div className="relative mt-4 flex gap-1.5">
                {([["Video", 45, !!video], ["EC8A photo", 40, !!photo], ["GPS", 15, gpsOk]] as const).map(([k, w, on]) => (
                  <div key={k} style={{ flex: w }}>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full transition-all duration-500 ease-out" style={{ width: on ? "100%" : "0%", background: "linear-gradient(90deg, #6ee7b7, #10b981)", boxShadow: "0 0 10px rgba(52,211,153,0.8)" }} /></div>
                    <p className={"mt-1.5 truncate text-[10.5px] font-medium tabular-nums " + (on ? "text-emerald-300" : "text-slate-500")}>{k} +{w}</p>
                  </div>
                ))}
              </div>
            </Glass>
            <div className="grid grid-cols-2 gap-3">
              {([["video", video, "Announcement video", "10 s oral result · +45", "video/*"], ["photo", photo, "Form EC8A photo", "Posted result sheet · +40", "image/*"]] as const).map(([kind, m, title, sub, accept]) => (
                <label key={kind} onClick={tap} className="block cursor-pointer">
                  <Glass className={"tap flex h-[196px] flex-col p-2.5 !rounded-[24px] active:scale-[0.97] " + (m ? "ring-1 ring-emerald-400/50" : "")}>
                    <div className="lg-inset relative flex h-[110px] items-center justify-center overflow-hidden rounded-[17px] text-slate-300">
                      {m?.thumb ? <img src={m.thumb} alt="" className="h-full w-full object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.07] ring-1 ring-white/10">{kind === "video" ? Ico.video(24) : Ico.doc(24)}</span>}
                      {m && <span className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white backdrop-blur">{fmtBytes(m.size)}{m.seconds != null ? " · " + m.seconds + " s" : ""}</span>}
                      {m?.uploading && <span className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-white/20"><span className="shimmer block h-full w-full" /></span>}
                    </div>
                    <div className="mt-2 min-w-0 px-1">
                      <p className="truncate text-[13.5px] font-semibold text-white">{title}</p>
                      <p className={"truncate text-[11px] " + (m ? "text-emerald-300" : "text-slate-500")}>{m ? (m.uploading ? "Uploading to Vercel Blob…" : m.url ? "Saved to Vercel Blob ✓" : "SHA-256 + thumbnail kept") : sub}</p>
                    </div>
                  </Glass>
                  <input type="file" accept={accept} capture="environment" className="hidden" onChange={(e) => (kind === "video" ? onVideo(e.target.files?.[0]) : onPhoto(e.target.files?.[0]))} />
                </label>
              ))}
            </div>
            <Glass className="flex items-center gap-3 p-3.5 !rounded-[22px]">
              <span className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] " + (gpsOk ? "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40" : "bg-white/[0.06] text-slate-400")}>{Ico.gps(17)}</span>
              <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold text-white">GPS proximity</p><p className="truncate text-[11.5px] text-slate-400">{gpsDist == null ? "Use Detect Nearest on step 1" : fmtDist(gpsDist) + " from the INEC polling unit"}</p></div>
              <span className={"shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold tabular-nums " + (gpsOk ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-slate-500")}>{gpsOk ? "+15" : "0"}</span>
            </Glass>
            <Glass className="p-4 !rounded-[22px]">
              <button onClick={() => { tap(); setSurveyOn(!surveyOn); }} className="flex w-full items-center justify-between gap-3 text-left">
                <span><span className="block text-[14.5px] font-semibold text-white">Optional exit survey</span><span className="text-[11.5px] text-slate-500">Anonymous · kept separate · never added to tallies</span></span>
                <span className={"h-[31px] w-[51px] shrink-0 rounded-full p-[2px] transition-colors duration-300 " + (surveyOn ? "bg-emerald-500" : "bg-white/[0.14]")}><span className={"block h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.35)] transition-transform duration-300 ease-out " + (surveyOn ? "translate-x-5" : "")} /></span>
              </button>
              {surveyOn && (
                <div className="mt-4 space-y-4 rise">
                  <div>
                    <p className="mb-2 text-[12.5px] text-slate-400">Who did you vote for?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(ballot.length ? ballot : PARTIES.map((p) => p.acronym)).map((pid) => <Chip key={pid} on={votedFor === pid} onClick={() => setVotedFor(pid)}>{pid}</Chip>)}
                      <Chip on={votedFor === "prefer-not"} onClick={() => setVotedFor("prefer-not")}>Prefer not to say</Chip>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-[12.5px] text-slate-400">How was voting?</p>
                    <div className="flex flex-wrap gap-1.5">{EXPERIENCES.map((x) => <Chip key={x} on={experience === x} onClick={() => setExperience(x)}>{x}</Chip>)}</div>
                  </div>
                  <div>
                    <p className="mb-2 text-[12.5px] text-slate-400">Did you witness…</p>
                    <div className="flex flex-wrap gap-1.5">{ISSUES.map((x) => <Chip key={x} tone="rose" on={issues.includes(x)} onClick={() => setIssues(issues.includes(x) ? issues.filter((y) => y !== x) : [...issues, x])}>{x}</Chip>)}</div>
                  </div>
                </div>
              )}
            </Glass>
          </section>
        )}

        {mode === "report" && step === 4 && result && (
          <section className="space-y-4 rise">
            <Glass className="overflow-hidden !rounded-[28px]">
              <div className="pointer-events-none absolute -left-10 -top-16 h-56 w-56 rounded-full blur-3xl" style={{ background: STATUS_META[result.consensus.status].hex + "45" }} />
              <div className="relative flex flex-col items-center px-5 pb-4 pt-6 text-center">
                <span className="lg-emerald flex h-16 w-16 items-center justify-center rounded-full text-emerald-100 shadow-[0_0_40px_rgba(52,211,153,0.55)]">{Ico.check(30)}</span>
                <h1 className="mt-3 text-[26px] font-bold tracking-[-0.025em] text-white">Report submitted</h1>
                <p className="mt-1 max-w-full truncate text-[13px] text-slate-400">{result.pu.name}</p>
                <div className="mt-2.5"><StatusChip status={result.consensus.status} /></div>
                <div className="mt-4 grid w-full grid-cols-3 gap-2">
                  {[["Weight", String(result.weight)], ["Matching", String(result.matchingCitizens)], ["Reports", String(result.consensus.totalSubmissions)]].map(([k, v]) => (
                    <div key={k} className="lg-inset rounded-[16px] py-2.5"><p className="text-[20px] font-bold tabular-nums text-white">{v}</p><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{k}</p></div>
                  ))}
                </div>
              </div>
              <div className="relative mx-5 border-t border-dashed border-white/15" />
              <div className="relative space-y-1.5 px-5 py-4 font-mono text-[11px] tabular-nums text-slate-400">
                <div className="flex justify-between gap-3"><span>RACE</span><span className="truncate text-slate-200">{result.race}</span></div>
                <div className="flex justify-between"><span>INEC CODE</span><span className="text-slate-200">{result.pu.code}</span></div>
                <div className="flex justify-between"><span>LOCATION</span><span className="truncate pl-3 text-slate-200">{titleCase(result.pu.ward)} · {titleCase(result.pu.lga)}</span></div>
                <div className="flex justify-between"><span>EVIDENCE</span><span className="text-slate-200">VID {result.breakdown.video} · IMG {result.breakdown.photo} · GPS {result.breakdown.gps}</span></div>
                <div className="flex justify-between"><span>RECEIPT</span><span className="text-slate-200">{result.submissionId}</span></div>
                {result.consensus.winner && <div className="flex items-center justify-between"><span>LEADER</span><PartyBadge id={result.consensus.winner} small /></div>}
              </div>
              <p className="relative px-5 pb-5 text-[12px] leading-relaxed text-slate-400">{result.consensus.reason}</p>
              {result.duplicateMedia && <p className="relative px-5 pb-5 text-[12px] text-amber-300">This media was already used by another reporter, so it earned no weight.</p>}
            </Glass>
            {result.ocrMismatch && (
              <Glass className="p-4 ring-1 ring-amber-400/30">
                <p className="text-[13.5px] font-semibold text-amber-300">EC8A OCR Mismatch Flag</p>
                <p className="mt-0.5 text-[11.5px] text-slate-400">Your typed figures differ from what was read off the sheet. Reviewers will see both:</p>
                <div className="mt-2 space-y-1 font-mono text-[11.5px] tabular-nums">
                  {result.ocrMismatches.map((mm) => <div key={mm.party} className="flex justify-between"><span className="text-slate-300">{mm.party}</span><span className="text-white">typed {fmt(mm.submitted)} · <span className="text-amber-300">EC8A {fmt(mm.ocr)}</span></span></div>)}
                </div>
              </Glass>
            )}
            <Glass className="p-3 !rounded-[26px]">
              <div className="overflow-hidden rounded-[18px] ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cardUrl} alt={"Share card · " + result.pu.name} className="block aspect-[1200/630] w-full bg-white/[0.03] object-cover" />
              </div>
              <div className="flex items-center justify-between px-1.5 pb-2.5 pt-3"><p className="text-[14px] font-semibold text-white">Share proof card</p><span className="text-[10.5px] font-medium text-slate-500">SHA-256 · WAT</span></div>
              <ShareActions scope="pu" id={result.pu.code} tier={tier} title={result.pu.name + " · " + result.pu.code} variant="tiles" />
            </Glass>
            <div className="grid grid-cols-2 gap-2.5">
              <Link href="/" className="lg-btn flex h-12 items-center justify-center rounded-full text-[14px] font-semibold">View live results</Link>
              <button onClick={() => { tap(); again(); }} className="tap lg-pill h-12 rounded-full text-[14px] font-semibold text-white">Report another race</button>
            </div>
          </section>
        )}

        {error && <p className="rounded-[16px] bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200 ring-1 ring-rose-500/25">{error}</p>}
      </main>

      {mode === "report" && step < 4 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px]">
          <div className="bottom-fade absolute inset-x-0 bottom-0 h-32" />
          <div className="pointer-events-auto relative px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="lg-bar rounded-[30px] p-2">
              {busy && <p className="px-3 pb-2 pt-1 text-center text-[12px] text-slate-300">{busy}</p>}
              {step === 2 && ballot.length > 0 && (
                <div className="flex items-center justify-between px-3 pb-2 pt-1 text-[12.5px]">
                  <span className="text-slate-400">Party total <span className="text-[15px] font-bold tabular-nums text-white">{fmt(nums.sum)}</span></span>
                  <span className={"font-medium tabular-nums " + (nums.sumOk ? "text-emerald-300" : valid !== "" ? "text-amber-300" : "text-slate-500")}>{valid === "" ? "Enter valid votes" : nums.sumOk ? "✓ Matches valid " + fmt(nums.va) : "≠ Valid " + fmt(nums.va)}</span>
                </div>
              )}
              <div className="flex gap-2">
                {step > 1 && <button aria-label="Back" onClick={() => { tap(); setStep((step - 1) as Step); }} className="tap lg-pill flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">{Ico.back(20)}</button>}
                {step === 1 && <button disabled={!pu} onClick={() => { tap(); setStep(2); }} className="lg-btn h-12 flex-1 rounded-full text-[15.5px] font-semibold">{pu ? "Continue" : "Select your polling unit"}</button>}
                {step === 2 && <button disabled={nums.errs.length > 0} onClick={() => { tap(); setStep(3); }} className="lg-btn h-12 flex-1 rounded-full text-[15.5px] font-semibold">Continue to evidence</button>}
                {step === 3 && <button disabled={!!busy} onClick={submit} className="lg-btn h-12 flex-1 rounded-full text-[15.5px] font-semibold">{weight >= 40 ? "Submit · weight " + weight : "Submit text-only report"}</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {sheetCfg && <Sheet key={sheet} title={sheetCfg.title} subtitle={sheetCfg.subtitle} items={sheetCfg.items} value={sheetCfg.value} placeholder={sheetCfg.placeholder} onPick={(c) => { haptic("select"); sheetCfg.onPick(c); }} onClose={() => setSheet(null)} />}
    </div>
  );
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371, r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
