"use client";

import Link from "next/link";
import NextImage from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, type PanInfo } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  CloudOff,
  Crosshair,
  FileText,
  Footprints,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  SignalHigh,
  Smartphone,
  Truck,
  User,
  Users,
  Video,
  Vote,
  X,
} from "lucide-react";
import { parseEc8a, ocrMismatches as diffOcr } from "@/lib/ec8a-parser";
import type { AiEc8aResult } from "@/lib/ec8a-ai";
import {
  PULSE_BY_ID,
  PULSE_TAGS,
  emptyPulseCounts,
  type PulseLogItem,
  type PulseTag,
} from "@/lib/pulse";
import type { WitnessItem } from "@/lib/store";
import { uploadEvidenceToStorage } from "@/lib/firebase-media";
import { computeConsensus, type ConsensusStatus } from "@/lib/consensus";
import { PARTIES, PARTY_BY_ID, STATES, TIERS, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import { cn } from "@/lib/utils";
import { filterPickerEntries, isReportStepAccessible } from "@/lib/miniapp-flow";
import { Ec8aScannerCard, type OcrScanState } from "./Ec8aScannerCard";
import { useLiveData } from "./LiveDataProvider";
import { MiniAppOnboarding } from "./MiniAppOnboarding";
import { WitnessBadge } from "./LiveOps";
import { ShareActions } from "./ShareButtons";
import { Emblem, PartyBadge, PartyLogo, Ring, STATUS_META, StatusChip, fmt } from "./ui";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; username?: string }; start_param?: string };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  HapticFeedback?: {
    notificationOccurred: (t: "success" | "error" | "warning") => void;
    impactOccurred: (s: "light" | "medium") => void;
    selectionChanged?: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

type Step = 1 | 2 | 3 | 4;
type SheetKind = "state" | "lga" | "ward" | "pu" | "constituency";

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
  consensus: {
    status: ConsensusStatus;
    reason: string;
    matchingEvidence: number;
    overruledUnsupported: number;
    totalSubmissions: number;
    winner: string | null;
    youMatchConsensus: boolean;
  };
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

interface Opt {
  code: string;
  name: string;
  n?: number;
}
interface PUOpt {
  code: string;
  name: string;
  lat: number | null;
  lng: number | null;
}
interface Near {
  code: string;
  name: string;
  stateCode: string;
  lga: string;
  ward: string;
  distanceKm: number;
}
interface SheetItem {
  code: string;
  label: string;
  sub?: string;
  meta?: string;
}

const ONBOARD_KEY = "werev_miniapp_onboarded_v1";
const STEP_NODES = [
  { id: 1 as Step, label: "Location" },
  { id: 2 as Step, label: "Report Details" },
  { id: 3 as Step, label: "Review" },
  { id: 4 as Step, label: "Submit" },
];
const STEPS = ["Locate PU", "Enter EC8A tallies", "Attach evidence", "Receipt"];
const EXPERIENCES = ["Smooth", "Long delays", "BVAS issues", "Irregularities seen"];
const ISSUES = ["Vote buying", "Late materials", "Intimidation", "Result sheet not posted", "Over-voting"];
const QUICK_STATES = ["LA", "FC", "KN", "RI", "OY", "KD", "EN", "AN"];

const fmtBytes = (b: number) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
const fmtDist = (km: number) => (km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " km");

async function uploadEvidence(file: File, kind: "video" | "photo", hash: string): Promise<string | null> {
  const res = await uploadEvidenceToStorage(file, kind, hash);
  return res.url;
}

/** Downscale phone photos for fast client OCR or compact server Gemini vision upload. */
function prepareImageData(file: File, grayscaleContrast: boolean): Promise<{ blob: Blob | File; dataUrl: string | null; mimeType: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = grayscaleContrast ? 2000 : 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve({ blob: file, dataUrl: null, mimeType: file.type || "image/jpeg" });
        return;
      }
      if (grayscaleContrast) ctx.filter = "grayscale(1) contrast(1.25)";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const mime = grayscaleContrast ? "image/png" : "image/jpeg";
      const dataUrl = grayscaleContrast ? null : c.toDataURL("image/jpeg", 0.84);
      c.toBlob(
        (b) => {
          URL.revokeObjectURL(url);
          resolve({ blob: b ?? file, dataUrl, mimeType: mime });
        },
        mime,
        grayscaleContrast ? undefined : 0.84,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ blob: file, dataUrl: null, mimeType: file.type || "image/jpeg" });
    };
    img.src = url;
  });
}

async function fileToDataUrl(file: File): Promise<string | null> {
  const prepared = await prepareImageData(file, false);
  if (prepared.dataUrl) return prepared.dataUrl;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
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
  return c.toDataURL("image/jpeg", 0.65);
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

function PulseIcon({ id }: { id: PulseTag }) {
  switch (id) {
    case "inec_arrived":
      return <Truck className="h-4 w-4" />;
    case "bvas_working":
      return <Smartphone className="h-4 w-4" />;
    case "bvas_issue":
      return <AlertTriangle className="h-4 w-4" />;
    case "late_materials":
      return <Clock className="h-4 w-4" />;
    case "queue_moving":
      return <ArrowRight className="h-4 w-4" />;
    case "incident":
      return <AlertTriangle className="h-4 w-4" />;
  }
}

function PickerSheet({
  title,
  subtitle,
  items,
  value,
  onPick,
  onClose,
  placeholder,
}: {
  title: string;
  subtitle?: string;
  items: SheetItem[];
  value: string;
  onPick: (code: string) => void;
  onClose: () => void;
  placeholder: string;
}) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const list = useMemo(() => filterPickerEntries(items, q), [q, items]);

  const handleSheetDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 105 || info.velocity.y > 520) {
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.985 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0, scale: 0.985 }}
        transition={{ type: "spring", damping: 30, stiffness: 340 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.4 }}
        onDragEnd={handleSheetDragEnd}
        className="flex max-h-[84dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-2xl border border-white/15 bg-[#07140e] text-card-foreground shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-white/10 px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[16px] font-bold tracking-tight text-foreground">{title}</p>
              {subtitle && <p className="mt-0.5 truncate font-mono text-[11.5px] tabular-nums text-muted-foreground">{subtitle}</p>}
            </div>
            <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close picker">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={placeholder}
              autoFocus
              className="pl-9 pr-8"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto overscroll-contain scroll-glass pb-[max(16px,env(safe-area-inset-bottom))]">
          {list.length === 0 && (
            <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">No matches for &ldquo;{q}&rdquo;</p>
          )}
          {list.map((it) => {
            const on = it.code === value;
            return (
              <button
                key={it.code}
                type="button"
                onClick={() => {
                  onPick(it.code);
                  onClose();
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.05] active:scale-[0.995]",
                  on && "bg-[#10e87a]/12",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[14px]", on ? "font-semibold text-white" : "text-foreground/90")}>
                    {it.label}
                  </span>
                  {it.sub && <span className="block truncate font-mono text-[11px] tabular-nums text-muted-foreground">{it.sub}</span>}
                </span>
                {it.meta && <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-muted-foreground">{it.meta}</span>}
                <span className="flex w-5 shrink-0 justify-end text-[#10e87a]">{on ? <Check className="h-4 w-4" /> : null}</span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function MiniApp() {
  const { submitToCloud, pulseToCloud, offlineQueue, isOnline, syncingQueue, flushOfflineQueue, submissions, pulses, liveCount } =
    useLiveData();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tg, setTg] = useState<TgWebApp | null>(null);
  const [deviceId, setDeviceId] = useState<string>("device-anon");
  const tgUser = tg?.initDataUnsafe?.user ?? null;
  const hasTelegramAuth = !!tg?.initData || !!tgUser?.id;
  const reporterLabel = tgUser
    ? [tgUser.first_name, tgUser.username ? `@${tgUser.username}` : ""].filter(Boolean).join(" ") || "Telegram Reporter"
    : "Telegram Reporter";
  const reporterIdLabel = tgUser
    ? `Telegram ID: ${tgUser.id}`
    : isOnline
      ? "Telegram / Device session"
      : "Offline mode";
  const [queuedNotice, setQueuedNotice] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const goStep = useCallback((next: Step) => {
    setStepDirection(next >= step ? 1 : -1);
    setStep(next);
  }, [step]);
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
  const lastPhotoFileRef = useRef<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [surveyOn, setSurveyOn] = useState(false);
  const [votedFor, setVotedFor] = useState<string | null>(null);
  const [experience, setExperience] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"report" | "pulse">("report");
  const [witness, setWitness] = useState<{
    src: "gps" | "state";
    items: WitnessItem[];
    counts: { disputed: number; pending_verification: number; unreported?: number };
    radiusKm: number;
  } | null>(null);
  const [radius, setRadius] = useState(2);
  const [wAll, setWAll] = useState(false);
  const [ocr, setOcr] = useState<OcrScanState | null>(null);
  const [pulseNote, setPulseNote] = useState("");
  const [pulseMsg, setPulseMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [localPulses, setLocalPulses] = useState<PulseLogItem[]>([]);
  const [flash, setFlash] = useState<PulseTag | null>(null);
  const [sheet, setSheet] = useState<SheetKind | null>(null);

  useEffect(() => {
    try {
      let dId = localStorage.getItem("ourvoice_device_id");
      if (!dId || !/^[A-Za-z0-9_-]{8,64}$/.test(dId)) {
        dId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem("ourvoice_device_id", dId);
      }
      setDeviceId(dId);
    } catch {}
    const w = window.Telegram?.WebApp;
    if (w && (w.initData || w.initDataUnsafe?.user)) {
      w.ready();
      w.expand();
      try {
        w.setHeaderColor?.("#030a07");
        w.setBackgroundColor?.("#030a07");
      } catch {}
      setTg(w);
    }
    const qs = new URLSearchParams(window.location.search);
    const forceOnboard = qs.get("onboarding") === "1";
    const autostart = qs.get("autostart") === "1";
    const sp =
      qs.get("pu") ??
      (w?.initDataUnsafe.start_param?.startsWith("pu_") ? w.initDataUnsafe.start_param.slice(3).replace(/-/g, "/") : null);
    if (sp && /^\d{2}\/\d{2}\/\d{2}\/\d{3}$/.test(sp)) {
      const s0 = STATES.find((x) => x.inecId === Number(sp.slice(0, 2)));
      if (s0) {
        const [, l, wd] = sp.split("/");
        setPending({ l, w: wd, p: sp });
        setStateCode(s0.code);
      }
    }
    try {
      const seen = localStorage.getItem(ONBOARD_KEY) === "1";
      if (forceOnboard || (!seen && !sp && !autostart)) {
        setShowOnboarding(true);
      }
    } catch {}
    fetch("/api/inec/directory")
      .then((r) => r.json())
      .then((j: { totals: { lgas: number; wards: number; pollingUnits: number }; states: { code: string; lgas: number; wards: number; pollingUnits: number }[] }) => {
        setTotals(j.totals);
        setStateCounts(Object.fromEntries(j.states.map((s) => [s.code, s])));
      })
      .catch(() => setError("Could not reach the INEC directory. Check your connection."));
  }, []);

  useEffect(() => {
    setLgas([]);
    setLgaCode("");
    setWards([]);
    setWardCode("");
    setPus([]);
    setPuCode("");
    if (!stateCode) return;
    fetch("/api/inec/directory?state=" + stateCode)
      .then((r) => r.json())
      .then((j: { lgas: { code: string; name: string; pollingUnits: number }[] }) => {
        setLgas(j.lgas.map((x) => ({ code: x.code, name: x.name, n: x.pollingUnits })));
        if (pending) setLgaCode(pending.l);
      })
      .catch(() => setError("Could not load LGAs."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateCode]);

  useEffect(() => {
    setWards([]);
    setWardCode("");
    setPus([]);
    setPuCode("");
    if (!stateCode || !lgaCode) return;
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lgaCode)
      .then((r) => r.json())
      .then((j: { wards: { code: string; name: string; pollingUnits: number }[] }) => {
        setWards(j.wards.map((x) => ({ code: x.code, name: x.name, n: x.pollingUnits })));
        if (pending) setWardCode(pending.w);
      })
      .catch(() => setError("Could not load wards."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lgaCode]);

  useEffect(() => {
    setPus([]);
    setPuCode("");
    if (!stateCode || !lgaCode || !wardCode) return;
    fetch("/api/inec/directory?state=" + stateCode + "&lga=" + lgaCode + "&ward=" + wardCode)
      .then((r) => r.json())
      .then((j: { pollingUnits: PUOpt[] }) => {
        setPus(j.pollingUnits);
        if (pending) {
          setPuCode(pending.p);
          setPending(null);
        }
      })
      .catch(() => setError("Could not load polling units."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wardCode]);

  useEffect(() => {
    setConstituency("");
  }, [tier, stateCode]);

  useEffect(() => {
    let alive = true;
    if (gps) {
      fetch("/api/witness/nearby?lat=" + gps.lat + "&lng=" + gps.lng + "&radiusKm=" + radius + "&tier=" + tier, { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { results: WitnessItem[]; counts: { disputed: number; pending_verification: number; unreported: number }; radiusKm: number }) =>
          alive && j.results && setWitness({ src: "gps", items: j.results, counts: j.counts, radiusKm: j.radiusKm }),
        )
        .catch(() => {});
    } else if (stateCode) {
      fetch("/api/witness/queue?tier=" + tier + "&state=" + stateCode, { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { results: WitnessItem[]; counts: { disputed: number; pending_verification: number } }) =>
          alive && j.results && setWitness({ src: "state", items: j.results, counts: j.counts, radiusKm: 0 }),
        )
        .catch(() => {});
    } else {
      setWitness(null);
    }
    return () => {
      alive = false;
    };
  }, [gps, stateCode, radius, tier, result]);

  useEffect(() => {
    setPulseMsg(null);
  }, [puCode]);

  const { puPulse, pulseFeed } = useMemo(() => {
    const counts = emptyPulseCounts();
    if (!puCode) return { puPulse: counts, pulseFeed: [] as PulseLogItem[] };
    const byId = new Map<string, PulseLogItem>();
    for (const p of pulses) {
      if (p.puCode !== puCode) continue;
      byId.set(p.id, {
        id: p.id,
        tag: p.tag,
        puCode: p.puCode,
        puName: p.puName,
        stateCode: p.stateCode,
        lga: p.lga,
        note: p.note,
        telegramVerified: p.telegramVerified,
        gpsMatch: p.gpsMatch,
        createdAt: p.createdAt,
      });
    }
    for (const p of localPulses) {
      if (p.puCode !== puCode || byId.has(p.id)) continue;
      byId.set(p.id, p);
    }
    const items = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
    for (const item of items) counts[item.tag] = (counts[item.tag] ?? 0) + 1;
    return { puPulse: counts, pulseFeed: items.slice(0, 5) };
  }, [puCode, pulses, localPulses]);

  useEffect(() => {
    setRace(null);
    if (!stateCode && tier !== "presidential") return;
    const qs = "tier=" + tier + (stateCode ? "&state=" + stateCode : "") + (constituency ? "&constituency=" + encodeURIComponent(constituency) : "");
    fetch("/api/inec/candidates?" + qs)
      .then((r) => r.json())
      .then((j: Race) => {
        setRace(j);
        setVotes({});
      })
      .catch(() => setError("Could not load the INEC candidate list."));
  }, [tier, stateCode, constituency]);

  const st = STATES.find((s) => s.code === stateCode);
  const lga = lgas.find((l) => l.code === lgaCode);
  const ward = wards.find((w) => w.code === wardCode);
  const pu = pus.find((p) => p.code === puCode);
  const ballot = race && (race.status === "published" || race.status === "siec" || (race.status === "pending" && race.parties.length > 0)) ? race.parties : [];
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
  const meterColor = weight >= 85 ? "#10b981" : weight >= 40 ? "#38bdf8" : weight > 0 ? "#f59e0b" : "#64748b";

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
      if (lgaCode === l) {
        if (wardCode === w) {
          setPuCode(n.code);
          setPending(null);
        } else setWardCode(w);
      } else setLgaCode(l);
    } else setStateCode(n.stateCode);
    haptic("select");
  }

  function locate() {
    if (!navigator.geolocation) {
      setGpsMsg("GPS is not available on this device. Use the INEC selector below.");
      return;
    }
    setGpsMsg("Acquiring location…");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setGps(g);
        try {
          const r = await fetch("/api/inec/nearest?lat=" + g.lat + "&lng=" + g.lng, { cache: "no-store" });
          const j = (await r.json()) as { results?: Near[]; error?: string };
          if (!r.ok || !j.results?.length) {
            setGpsMsg(j.error ?? "No INEC polling unit with published coordinates near you. Use the selector.");
            return;
          }
          setNear(j.results);
          choose(j.results[0]);
          const d = j.results[0].distanceKm;
          setGpsMsg(
            "Nearest INEC PU is " +
              fmtDist(d) +
              " away. " +
              (d <= 0.5 ? "GPS proximity verified (+15 weight)." : "Outside the 500 m radius — no GPS weight."),
          );
          haptic("success");
        } catch {
          setGpsMsg("Could not search INEC polling units. Use the selector.");
        }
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
    setBusy(null);
    haptic("light");
    const url = await uploadEvidence(file, "video", hash);
    setVideo((v) => (v && v.hash === hash ? { ...v, url, uploading: false } : v));
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    lastPhotoFileRef.current = file;
    setBusy("Processing photo…");
    const [hash, thumb] = await Promise.all([sha256(file), imageThumb(file)]);
    setPhoto({ hash, thumb, seconds: null, name: file.name, url: null, uploading: true, size: file.size });
    setBusy(null);
    haptic("light");
    const url = await uploadEvidence(file, "photo", hash);
    setPhoto((v) => (v && v.hash === hash ? { ...v, url, uploading: false } : v));
  }

  function applyScannedNumbers(
    tallies: Record<string, number>,
    acc: number | null,
    val: number | null,
    rej: number | null,
  ) {
    if (Object.keys(tallies).length > 0) {
      setVotes((prev) => {
        const next = { ...prev };
        for (const [p, x] of Object.entries(tallies)) next[p] = String(x);
        return next;
      });
    }
    if (acc != null) setAccredited((a) => a || String(acc));
    if (val != null) setValid((v) => v || String(val));
    if (rej != null) setRejected((r) => r || String(rej));
  }

  async function runLocalOcr(file: File | undefined) {
    if (!file) return;
    if (!ballot.length) {
      setError("Choose the election first so weRev knows which parties are on the ballot.");
      return;
    }
    if (lastPhotoFileRef.current !== file) {
      void onPhoto(file);
    }
    setOcr({
      engine: "tesseract",
      status: "running",
      progress: 0.1,
      tallies: {},
      confidence: 0,
      level: "low",
      found: 0,
      expected: ballot.length,
      sumMatchesValid: null,
    });
    try {
      const [{ recognize }, prepared] = await Promise.all([import("tesseract.js"), prepareImageData(file, true)]);
      const res = await recognize(prepared.blob, "eng", {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") {
            setOcr((o) => (o ? { ...o, progress: m.progress } : o));
          }
        },
      });
      const parsed = parseEc8a(res.data.text, ballot, res.data.confidence);
      const tallies: Record<string, number> = {};
      for (const p of ballot) {
        if (parsed.tallies[p] != null) tallies[p] = parsed.tallies[p];
      }
      applyScannedNumbers(tallies, parsed.accredited, parsed.valid, parsed.rejected);
      setOcr({
        engine: "tesseract",
        status: "done",
        progress: 1,
        tallies,
        confidence: parsed.confidence,
        level: parsed.level,
        found: Object.keys(tallies).length,
        expected: ballot.length,
        sumMatchesValid: parsed.sumMatchesValid,
        overvoting:
          parsed.accredited != null &&
          parsed.valid != null &&
          parsed.valid + (parsed.rejected ?? 0) > parsed.accredited,
        message: Object.keys(tallies).length
          ? undefined
          : "No party rows recognised — retake the photo flat, in good light, or enter figures manually.",
      });
      haptic(Object.keys(tallies).length ? "success" : "error");
    } catch {
      setOcr({
        engine: "tesseract",
        status: "error",
        progress: 0,
        tallies: {},
        confidence: 0,
        level: "low",
        found: 0,
        expected: ballot.length,
        sumMatchesValid: null,
        message: "Offline OCR could not read this photo. Type the figures from the sheet.",
      });
    }
  }

  async function runAiScan(file: File | undefined) {
    if (!file) return;
    if (!ballot.length) {
      setError("Choose the election first so weRev knows which parties are on the ballot.");
      return;
    }
    void onPhoto(file);
    setOcr({
      engine: "gemini",
      status: "running",
      progress: 0.35,
      tallies: {},
      confidence: 0,
      level: "low",
      found: 0,
      expected: ballot.length,
      sumMatchesValid: null,
    });
    try {
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl) throw new Error("Could not read image data.");
      setOcr((o) => (o ? { ...o, progress: 0.65 } : o));
      const res = await fetch("/api/ec8a-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type || "image/jpeg",
          parties: ballot,
          raceLabel: race?.label ?? tier,
        }),
      });
      const payload = (await res.json()) as { ok: boolean; error?: string; code?: string; result?: AiEc8aResult };
      if (!res.ok || !payload.ok || !payload.result) {
        setOcr({
          engine: "gemini",
          status: "error",
          progress: 0,
          tallies: {},
          confidence: 0,
          level: "low",
          found: 0,
          expected: ballot.length,
          sumMatchesValid: null,
          fallbackAvailable: true,
          message: payload.error ?? "AI Form EC8A scan unavailable. You can run Offline OCR on this photo.",
        });
        haptic("error");
        return;
      }

      const r = payload.result;
      applyScannedNumbers(r.tallies, r.accredited, r.valid, r.rejected);
      setOcr({
        engine: "gemini",
        status: "done",
        progress: 1,
        tallies: r.tallies,
        confidence: r.confidence,
        level: r.level,
        found: r.found,
        expected: r.expected,
        sumMatchesValid: r.sumMatchesValid,
        overvoting: r.overvoting,
        sheetCode: r.sheetCode,
        tamperingSignals: r.tamperingSignals,
        notes: r.notes,
        message:
          r.found === 0
            ? "AI could not read clear vote rows — try brighter framing, run Offline OCR, or type figures."
            : undefined,
      });
      haptic(r.found > 0 ? "success" : "error");
    } catch {
      setOcr({
        engine: "gemini",
        status: "error",
        progress: 0,
        tallies: {},
        confidence: 0,
        level: "low",
        found: 0,
        expected: ballot.length,
        sumMatchesValid: null,
        fallbackAvailable: true,
        message: "Network issue reaching AI scanner. Run Offline OCR on this photo instead.",
      });
      haptic("error");
    }
  }

  async function sendPulse(tag: PulseTag) {
    if (!pu || !st) return;
    setPulseMsg(null);
    try {
      const gpsMatch = gpsOk;
      let pulseId = `pls_${Date.now()}`;
      let queued = false;
      let verified = hasTelegramAuth;

      if (isOnline) {
        const res = await fetch("/api/pulse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            puCode: pu.code,
            tag,
            note: pulseNote.trim() || null,
            gps: gpsMatch && gps ? { lat: gps.lat, lng: gps.lng } : null,
            initData: tg?.initData || undefined,
            telegramUserId: tgUser?.id,
            deviceId,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; id?: string; error?: string; telegramVerified?: boolean };
        if (!res.ok || !data.ok) throw new Error(data.error || "Could not log pulse");
        if (data.id) pulseId = data.id;
        if (typeof data.telegramVerified === "boolean") verified = data.telegramVerified;
      } else {
        const cloudRes = await pulseToCloud({
          puCode: pu.code,
          puName: pu.name,
          stateCode: st.code,
          lga: lga?.name ?? "",
          tag,
          note: pulseNote.trim() || null,
          gpsMatch,
        });
        if (!cloudRes.ok) throw new Error(cloudRes.error || "Could not log pulse");
        pulseId = cloudRes.id;
        queued = cloudRes.queued;
      }

      setLocalPulses((prev) => [
        {
          id: pulseId,
          tag,
          puCode: pu.code,
          puName: pu.name,
          stateCode: st.code,
          lga: lga?.name ?? "",
          note: pulseNote.trim() || null,
          telegramVerified: verified,
          gpsMatch,
          createdAt: Date.now(),
        },
        ...prev.filter((x) => x.id !== pulseId),
      ]);
      setPulseMsg({
        ok: true,
        text: queued
          ? `Saved offline: “${PULSE_BY_ID[tag].label}” queued for reconnect.`
          : `Logged “${PULSE_BY_ID[tag].label}” live at ${pu.name}${gpsMatch ? " · GPS verified" : ""}`,
      });
      setPulseNote("");
      haptic("success");
    } catch (e) {
      setPulseMsg({ ok: false, text: (e as Error).message });
      haptic("error");
    }
  }

  function corroborate(it: WitnessItem) {
    choose({ code: it.code, name: it.name, stateCode: it.stateCode, lga: it.lga, ward: it.ward, distanceKm: (it.distanceM ?? 0) / 1000 });
    setMode("report");
    goStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bump(id: string, d: number) {
    const cur = Math.max(0, Math.floor(Number(votes[id] || 0)));
    setVotes({ ...votes, [id]: String(Math.max(0, cur + d)) });
    haptic("select");
  }

  async function submit() {
    if (!pu || !st) return;
    setBusy(isOnline ? "Publishing report via Telegram ID…" : "Saving to offline queue…");
    setError(null);
    setQueuedNotice(false);
    try {
      const hasValidVideo = !!video && (video.seconds == null || video.seconds <= 20);
      const hasValidPhoto = !!photo;
      const ocrTallies = ocr?.status === "done" && ocr.found > 0 ? ocr.tallies : null;
      const mismatches = ocrTallies ? diffOcr(nums.v, ocrTallies) : [];
      const payload = {
        puCode: pu.code,
        puName: pu.name,
        stateCode: st.code,
        stateName: st.name,
        lgaCode,
        lgaName: lga?.name ?? lgaCode,
        wardCode,
        wardName: ward?.name ?? wardCode,
        tier,
        race: race?.label ?? tier.toUpperCase(),
        votes: nums.v,
        accredited: nums.a,
        valid: nums.va,
        rejected: nums.r,
        hasVideo: hasValidVideo,
        hasPhoto: hasValidPhoto,
        videoSeconds: video?.seconds ?? null,
        videoHash: video?.hash || null,
        photoHash: photo?.hash || null,
        videoThumb: video?.thumb ?? null,
        photoThumb: photo?.thumb ?? null,
        gpsMatch: gpsOk,
        gpsDistanceKm: gpsDist != null ? Math.round(gpsDist * 1000) / 1000 : null,
        weight,
        ocrConfidence: ocr?.status === "done" ? ocr.confidence : null,
        ocrMismatch: mismatches.length > 0,
        ocrMismatches: mismatches,
        survey: surveyOn ? { votedFor, experience, issues } : null,
      };

      if (isOnline) {
        const res = await fetch("/api/submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            gps: gpsOk && gps ? { lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy } : null,
            ocrTallies,
            photoUrl: photo?.url ?? null,
            videoUrl: video?.url ?? null,
            initData: tg?.initData || undefined,
            telegramUserId: tgUser?.id,
            deviceId,
          }),
        });
        const data = (await res.json()) as SubmitResponse & { ok?: boolean; id?: string; error?: string };
        if (!res.ok || !data.ok) throw new Error(data.error || "Submission failed");

        setQueuedNotice(false);
        setResult({
          ok: true,
          submissionId: data.submissionId ?? data.id ?? `sub_${Date.now()}`,
          weight: data.weight ?? weight,
          breakdown: data.breakdown ?? { video: hasValidVideo ? 45 : 0, photo: hasValidPhoto ? 40 : 0, gps: gpsOk ? 15 : 0 },
          evidenceBacked: data.evidenceBacked ?? (hasValidVideo || hasValidPhoto),
          gpsDistanceKm: data.gpsDistanceKm ?? payload.gpsDistanceKm,
          duplicateMedia: data.duplicateMedia ?? false,
          ocrMismatch: payload.ocrMismatch,
          ocrMismatches: mismatches,
          matchingCitizens: data.matchingCitizens ?? data.consensus?.matchingEvidence ?? 1,
          pu: data.pu ?? { code: pu.code, name: pu.name, ward: ward?.name ?? wardCode, lga: lga?.name ?? lgaCode, state: st.name },
          race: data.race ?? payload.race,
          consensus: data.consensus,
        });
      } else {
        const cloudRes = await submitToCloud(payload, photo?.url ?? null, video?.url ?? null);
        if (!cloudRes.ok) throw new Error(cloudRes.error || "Submission failed");

        const syntheticSub = {
          id: cloudRes.id,
          puId: pu.code,
          tier,
          race: payload.race,
          userId: tgUser ? `tg:${tgUser.id}` : deviceId,
          votes: nums.v,
          accredited: nums.a,
          valid: nums.va,
          rejected: nums.r,
          hasVideo: hasValidVideo,
          hasPhoto: hasValidPhoto,
          gpsMatch: gpsOk,
          weight,
          telegramVerified: hasTelegramAuth,
          seeded: false,
          createdAt: Date.now(),
        };
        const existingAtPu = submissions.filter((s) => s.puId === pu.code && s.tier === tier);
        const consensus = computeConsensus([...existingAtPu, syntheticSub]);
        setQueuedNotice(cloudRes.queued);

        setResult({
          ok: true,
          submissionId: cloudRes.id,
          weight,
          breakdown: { video: hasValidVideo ? 45 : 0, photo: hasValidPhoto ? 40 : 0, gps: gpsOk ? 15 : 0 },
          evidenceBacked: hasValidVideo || hasValidPhoto,
          gpsDistanceKm: payload.gpsDistanceKm,
          duplicateMedia: false,
          ocrMismatch: payload.ocrMismatch,
          ocrMismatches: mismatches,
          matchingCitizens: consensus.matchingEvidence,
          pu: { code: pu.code, name: pu.name, ward: ward?.name ?? wardCode, lga: lga?.name ?? lgaCode, state: st.name },
          race: payload.race,
          consensus: {
            status: consensus.status,
            reason: "Saved in your device's offline queue. It will publish automatically once your signal returns.",
            matchingEvidence: consensus.matchingEvidence,
            overruledUnsupported: consensus.overruledUnsupported,
            totalSubmissions: consensus.totalSubmissions,
            winner: consensus.winner,
            youMatchConsensus: true,
          },
        });
      }
      goStep(4);
      haptic("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
      haptic("error");
    } finally {
      setBusy(null);
    }
  }

  function again() {
    setVideo(null);
    setPhoto(null);
    lastPhotoFileRef.current = null;
    setResult(null);
    setError(null);
    setVotes({});
    setOcr(null);
    goStep(1);
  }

  const sc = stateCode ? stateCounts[stateCode] : undefined;
  const tap = () => haptic("light");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step, mode]);

  const puStatus = pu ? witness?.items.find((i) => i.code === pu.code)?.status : undefined;
  const dispDist = gpsDist ?? (near.length ? near[0].distanceKm : null);
  const cardUrl = result ? "/api/share-card?scope=pu&id=" + encodeURIComponent(result.pu.code.replace(/\//g, "-")) + "&tier=" + tier : "";

  function tapPulse(t: PulseTag) {
    haptic("light");
    setFlash(t);
    setTimeout(() => setFlash((f) => (f === t ? null : f)), 900);
    void sendPulse(t);
  }

  const sheetCfg: {
    title: string;
    subtitle?: string;
    items: SheetItem[];
    value: string;
    placeholder: string;
    onPick: (c: string) => void;
  } | null =
    sheet === "state"
      ? {
          title: "State",
          subtitle: "36 states + FCT · INEC directory",
          placeholder: "Search states",
          value: stateCode,
          items: [...STATES]
            .sort((x, y) => x.name.localeCompare(y.name))
            .map((s) => ({
              code: s.code,
              label: s.name,
              sub: s.zone,
              meta: stateCounts[s.code] ? fmt(stateCounts[s.code].pollingUnits) + " PUs" : undefined,
            })),
          onPick: (c) => {
            setPending(null);
            setStateCode(c);
          },
        }
      : sheet === "lga"
        ? {
            title: "Local Government Area",
            subtitle: (st?.name ?? "") + " · " + lgas.length + " LGAs",
            placeholder: "Search LGAs",
            value: lgaCode,
            items: lgas.map((l) => ({
              code: l.code,
              label: titleCase(l.name),
              sub: "LGA " + l.code,
              meta: fmt(l.n ?? 0) + " PUs",
            })),
            onPick: (c) => {
              setPending(null);
              setLgaCode(c);
            },
          }
        : sheet === "ward"
          ? {
              title: "Ward",
              subtitle: (lga ? titleCase(lga.name) : "") + " · " + wards.length + " registration areas",
              placeholder: "Search wards",
              value: wardCode,
              items: wards.map((w) => ({
                code: w.code,
                label: titleCase(w.name),
                sub: "RA " + w.code,
                meta: fmt(w.n ?? 0) + " PUs",
              })),
              onPick: (c) => {
                setPending(null);
                setWardCode(c);
              },
            }
          : sheet === "pu"
            ? {
                title: "Polling Unit",
                subtitle: (ward ? titleCase(ward.name) : "") + " · " + pus.length + " polling units",
                placeholder: "Search name or PU number",
                value: puCode,
                items: pus.map((p) => ({
                  code: p.code,
                  label: p.name,
                  sub: p.code,
                  meta: p.lat != null ? "GPS" : undefined,
                })),
                onPick: (c) => setPuCode(c),
              }
            : sheet === "constituency" && race
              ? {
                  title: tier === "senate" ? "Senatorial District" : tier === "assembly" ? "Assembly Constituency / LGA" : "Federal Constituency",
                  subtitle: (st?.name ?? "") + " · " + race.constituencies.length + " options",
                  placeholder: "Search constituency",
                  value: constituency,
                  items: race.constituencies.map((c) => ({ code: c, label: titleCase(c) })),
                  onPick: (c) => setConstituency(c),
                }
              : null;

  const valueLevel =
    weight >= 85 ? "High-evidence report" : weight >= 40 ? "Evidence-backed" : weight > 0 ? "Low evidence" : "No evidence yet";

  const locRows: {
    k: SheetKind;
    label: string;
    placeholder: string;
    icon: React.ReactNode;
    value: string;
    disabled: boolean;
  }[] = [
    {
      k: "state",
      label: "State",
      placeholder: "Select State",
      icon: <MapIcon className="h-4 w-4 text-[#10e87a]" />,
      value: st?.name ?? "",
      disabled: false,
    },
    {
      k: "lga",
      label: "LGA",
      placeholder: "Select LGA",
      icon: <MapPin className="h-4 w-4 text-[#10e87a]" />,
      value: lga ? titleCase(lga.name) : "",
      disabled: !lgas.length,
    },
    {
      k: "ward",
      label: "Ward",
      placeholder: "Select Ward",
      icon: <Layers className="h-4 w-4 text-[#10e87a]" />,
      value: ward ? titleCase(ward.name) : "",
      disabled: !wards.length,
    },
    {
      k: "pu",
      label: "Polling Unit",
      placeholder: "Polling Unit",
      icon: <Building2 className="h-4 w-4 text-[#10e87a]" />,
      value: pu ? pu.name : "",
      disabled: !pus.length,
    },
  ];

  const locationCard = (
    <div>
      <div className="mb-3 flex items-center gap-2 text-[14.5px] font-semibold text-white">
        <MapPin className="h-4 w-4 text-[#10e87a]" />
        <span>Select Manually</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {locRows.map((row) => (
          <button
            key={row.k}
            type="button"
            disabled={row.disabled}
            onClick={() => {
              tap();
              setSheet(row.k);
            }}
            className={cn(
              "flex min-h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45",
              row.value
                ? "border-[#10e87a]/40 bg-[#081c14] text-white"
                : "border-white/12 bg-[#07120e]/90 text-slate-200 hover:border-[#10e87a]/30 hover:bg-[#0a1d15]",
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10e87a]/25 bg-[#10e87a]/10">
              {row.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-[12.5px]", row.value ? "font-semibold text-white" : "font-medium text-slate-300")}>
                {row.value || row.placeholder}
              </span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  );

  const quickStates = (
    <div>
      <p className="label-caps mb-2">Quick state</p>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {QUICK_STATES.map((c) => {
          const s = STATES.find((x) => x.code === c);
          if (!s) return null;
          const on = stateCode === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => {
                setPending(null);
                setStateCode(c);
                haptic("light");
              }}
              className={cn(
                "h-8 shrink-0 cursor-pointer rounded-md border px-3 text-[12.5px] font-medium transition-colors",
                on
                  ? "border-info/50 bg-info/15 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {c === "FC" ? "FCT" : s.name}
            </button>
          );
        })}
      </div>
    </div>
  );

  const puStrip =
    pu && st ? (
      <div className="flex items-center gap-3 rounded-lg border border-verified/35 bg-verified/[0.08] p-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-verified/20 text-verified">
          <Check className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-foreground">{pu.name}</p>
          <p className="truncate font-mono text-[11px] tabular-nums text-muted-foreground">
            {pu.code} · {st.name}
            {gpsDist != null ? " · " + fmtDist(gpsDist) : ""}
          </p>
        </div>
        {mode === "pulse" ? (
          <Button type="button" variant="outline" size="xs" onClick={() => { tap(); setSheet("pu"); }}>
            Change
          </Button>
        ) : puStatus ? (
          <StatusChip status={puStatus === "pending_verification" ? "pending" : puStatus === "disputed" ? "disputed" : "unreported"} boxed small />
        ) : (
          <span className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-verified">Ready</span>
        )}
      </div>
    ) : null;

  const completeOnboarding = () => {
    try {
      localStorage.setItem(ONBOARD_KEY, "1");
    } catch {}
    setShowOnboarding(false);
  };

  const activePuLat = pu?.lat ?? gps?.lat ?? null;
  const activePuLng = pu?.lng ?? gps?.lng ?? null;
  const walkMinutes = dispDist != null ? Math.max(1, Math.round((dispDist * 1000) / 80)) : null;

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen bg-[#030a07] text-slate-50">
      {/* Layered emerald-cyan-gold atmospheric canvas scoped to MiniApp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_75%_45%_at_80%_2%,rgba(16,232,122,0.16),transparent_55%),radial-gradient(ellipse_55%_40%_at_12%_28%,rgba(45,212,191,0.08),transparent_58%),radial-gradient(ellipse_60%_45%_at_50%_95%,rgba(251,191,36,0.06),transparent_60%)]"
      />
      <div aria-hidden="true" className="miniapp-grid pointer-events-none fixed inset-0" />
      <div aria-hidden="true" className="miniapp-grain pointer-events-none fixed inset-0" />

      <AnimatePresence>
        {showOnboarding && (
          <MiniAppOnboarding
            key="miniapp-onboarding"
            onComplete={completeOnboarding}
            liveCount={liveCount}
            totalPollingUnits={totals?.pollingUnits ?? 0}
          />
        )}
      </AnimatePresence>

      {/* Header bar matching reference */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#030a07]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-[600px] px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center justify-between gap-2.5">
            <Link href="/" className="flex min-w-0 shrink-0 items-center gap-2.5">
              <Emblem size={30} />
              <div className="leading-tight">
                <p className="font-display text-[17px] font-bold tracking-[-0.02em] text-white">weRev Reporter</p>
                <p className="text-[11px] font-medium text-emerald-100/70">Nigeria Election Intelligence</p>
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white transition-colors hover:border-[#10e87a]/45 hover:bg-[#10e87a]/10"
              >
                <span className={cn("h-2 w-2 rounded-full", isOnline ? "bg-[#10e87a] live-dot" : "bg-warning")} />
                <span>Live Results</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#10e87a]" />
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Account and intro guide"
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-slate-200 transition-colors hover:border-[#10e87a]/45 hover:text-white"
                  >
                    <User className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 border-white/15 bg-[#07140e] text-slate-100">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-[12px] font-semibold text-white">
                      {reporterLabel}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {reporterIdLabel}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuItem onClick={() => setShowOnboarding(true)} className="cursor-pointer gap-2 text-slate-200 focus:bg-white/[0.08] focus:text-white">
                    <PlayCircle className="h-4 w-4 text-[#10e87a]" />
                    Replay Onboarding
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Segmented Pill Toggle */}
          <div className="mt-3 grid grid-cols-2 rounded-full border border-white/12 bg-white/[0.03] p-0.5">
            {(
              [
                ["report", "Report EC8A", ClipboardList],
                ["pulse", "Election Pulse", Activity],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    haptic("light");
                  }}
                  className={cn(
                    "relative flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-colors",
                    active ? "text-white" : "text-slate-400 hover:text-slate-200",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="miniapp-mode-pill"
                      transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                      className="absolute inset-0 rounded-full border border-[#10e87a]/55 bg-gradient-to-r from-[#10e87a]/22 via-[#10e87a]/14 to-[#0d4d31]/30 shadow-[0_0_20px_-6px_rgba(16,232,122,0.55)]"
                    />
                  )}
                  <Icon className={cn("relative z-10 h-4 w-4", active && "text-[#2ee88d]")} />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {/* 4-Node Circular Horizontal Stepper */}
          {mode === "report" && (
            <div className="px-2 pb-0.5 pt-3">
              <div className="flex items-start justify-between">
                {STEP_NODES.map((node, idx) => {
                  const done = node.id < step;
                  const current = node.id === step;
                  const clickable = isReportStepAccessible(node.id, step, !!pu, !!result);
                  return (
                    <div key={node.id} className="relative flex flex-1 flex-col items-center">
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute right-1/2 top-3.5 h-[2px] w-full -translate-y-1/2 overflow-hidden bg-white/15"
                        >
                          <motion.span
                            initial={false}
                            animate={{ scaleX: node.id <= step ? 1 : 0 }}
                            transition={{ type: "spring", damping: 28, stiffness: 320 }}
                            style={{ transformOrigin: "left center" }}
                            className="block h-full w-full bg-[#10e87a]"
                          />
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={() => {
                          if (!clickable) return;
                          tap();
                          goStep(node.id);
                        }}
                        className={cn(
                          "relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold transition-colors active:scale-95",
                          current
                            ? "text-[#031a0f]"
                            : done
                              ? "cursor-pointer border border-[#10e87a] bg-[#0a2b1c] text-[#2ee88d]"
                              : clickable
                                ? "cursor-pointer border border-white/35 bg-[#05100c] text-slate-200 hover:border-[#10e87a]/60"
                                : "border border-white/25 bg-[#05100c] text-slate-400",
                        )}
                      >
                        {current && (
                          <motion.span
                            layoutId="miniapp-step-ring"
                            transition={{ type: "spring", damping: 26, stiffness: 340 }}
                            className="absolute inset-0 rounded-full bg-[#10e87a] shadow-[0_0_16px_rgba(16,232,122,0.65)]"
                          />
                        )}
                        <span className="relative z-10 flex items-center justify-center">
                          {done ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : node.id}
                        </span>
                      </button>
                      <span
                        className={cn(
                          "mt-1 text-[10.5px] font-medium whitespace-nowrap transition-colors",
                          current ? "font-semibold text-white" : done ? "text-[#2ee88d]" : "text-slate-400",
                        )}
                      >
                        {node.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[600px] space-y-4 px-3.5 pb-40 pt-4 sm:px-5">
        {/* Connectivity / Offline Queue Bar */}
        {(!isOnline || offlineQueue.length > 0) && (
          <div className="rounded-xl border border-warning/35 bg-warning/[0.08] px-3.5 py-2.5 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-amber-100">
                {!isOnline ? (
                  <CloudOff className="h-4 w-4 shrink-0 text-warning" />
                ) : (
                  <RefreshCw className={cn("h-4 w-4 shrink-0 text-[#2ee88d]", syncingQueue && "animate-spin")} />
                )}
                <span className="truncate">
                  {!isOnline
                    ? `Offline mode · ${offlineQueue.length} queued locally`
                    : `${offlineQueue.length} queued report${offlineQueue.length === 1 ? "" : "s"} ready to sync`}
                </span>
              </div>
              {offlineQueue.length > 0 && isOnline && (
                <Button type="button" variant="outline" size="xs" disabled={syncingQueue} onClick={() => void flushOfflineQueue()}>
                  {syncingQueue ? "Syncing…" : "Sync now"}
                </Button>
              )}
            </div>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
        {mode === "report" && step === 1 && (
          <motion.section
            key="miniapp-step-1"
            initial={{ opacity: 0, x: stepDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: stepDirection * -18 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="space-y-4"
          >
            {/* Split Hero Banner — upgraded specular emerald/cyan/gold depth with floating ballot box */}
            <div className="miniapp-hero-card relative overflow-hidden rounded-2xl p-4 sm:p-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#10e87a]/22 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 left-8 h-32 w-32 rounded-full bg-amber-400/12 blur-2xl"
              />
              <div className="relative grid grid-cols-[1.18fr_0.82fr] items-center gap-3 sm:gap-5">
                <div className="relative z-10 min-w-0">
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/[0.09] px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300 live-dot" />
                    <span>Step 1 of 4</span>
                    <span className="text-amber-200/45">·</span>
                    <span className="text-emerald-100/90">Location</span>
                  </p>
                  <h1 className="font-display mt-2.5 text-[30px] font-extrabold leading-[1.03] tracking-[-0.03em] text-white sm:text-[36px]">
                    Locate your
                    <br />
                    <span className="bg-gradient-to-r from-[#6bf8ac] via-[#10e87a] to-[#2dd4bf] bg-clip-text text-transparent">
                      polling unit
                    </span>
                  </h1>
                  <p className="mt-2 max-w-[235px] text-[12.5px] leading-snug text-slate-300/90 sm:text-[13px]">
                    Match your official INEC polling location to file a verified report.
                  </p>
                </div>

                <div className="relative flex h-[136px] w-full items-center justify-center sm:h-[160px]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 bottom-2 h-7 rounded-full bg-[#10e87a]/30 blur-xl"
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 280, damping: 24 }}
                    className="miniapp-float relative h-full w-full"
                  >
                    <NextImage
                      src="/images/inec-ballot-box.png"
                      alt="Frosted INEC ballot box with Nigerian emblem and ballot paper"
                      fill
                      priority
                      quality={95}
                      referrerPolicy="no-referrer"
                      sizes="(max-width: 640px) 42vw, 220px"
                      className="object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.72)]"
                    />
                  </motion.div>
                </div>
              </div>
            </div>

            {/* Upgraded Glassmorphic Location Verification Card */}
            <div
              className={cn(
                "overflow-hidden rounded-2xl border backdrop-blur-md transition-colors",
                gps && dispDist != null && dispDist <= 0.5
                  ? "border-[#10e87a]/45 bg-[#071811]/90 shadow-[0_16px_40px_-20px_rgba(16,232,122,0.38)]"
                  : "border-white/12 bg-[#07140e]/92 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)]",
              )}
            >
              <div className="flex items-start gap-3.5 p-4">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#10e87a]/35 bg-[#10e87a]/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_0_22px_-6px_rgba(16,232,122,0.5)]">
                  {gps && dispDist != null && dispDist <= 0.5 ? (
                    <CheckCircle2 className="h-5.5 w-5.5 text-[#10e87a]" />
                  ) : (
                    <MapPin className="h-5.5 w-5.5 text-[#10e87a]" />
                  )}
                  {gps && dispDist != null && dispDist <= 0.5 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-xl border border-[#10e87a]/55 radar-ring"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[15.5px] font-bold tracking-tight text-white">
                      {gps && dispDist != null && dispDist <= 0.5
                        ? "Location Verified"
                        : gps && dispDist != null
                          ? "Outside 500 m Range"
                          : "Verify GPS Location"}
                    </h2>

                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                        gps && dispDist != null && dispDist <= 0.5
                          ? "border-[#10e87a]/40 bg-[#10e87a]/15 text-[#2ee88d]"
                          : gps
                            ? "border-amber-400/35 bg-amber-400/12 text-amber-300"
                            : "border-white/12 bg-white/[0.04] text-slate-300",
                      )}
                    >
                      <SignalHigh className="h-3 w-3" />
                      <span>
                        {gps && dispDist != null && dispDist <= 0.5
                          ? "+15 pts"
                          : gps
                            ? gps.accuracy <= 60
                              ? "Strong"
                              : "Active"
                            : "+15 weight"}
                      </span>
                    </span>
                  </div>

                  <p className="mt-1 text-[12.5px] leading-snug text-slate-300/90">
                    {gps && dispDist != null && dispDist <= 0.5
                      ? "You're within 500 m of an official INEC polling unit."
                      : gps && dispDist != null
                        ? "You can still choose your polling unit manually below."
                        : gpsMsg ||
                          `Match against ${totals ? fmt(totals.pollingUnits) : "177,299"} INEC polling units for +15 proximity weight.`}
                  </p>
                </div>
              </div>

              {(pu || near.length > 0) && (
                <div className="border-t border-white/10 bg-black/25 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[11px] font-medium text-[#2ee88d]">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{pu ? "Selected Polling Unit" : "Nearest Polling Unit"}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[14.5px] font-bold text-white">
                        {pu ? pu.name : near[0].name}
                      </p>
                      <p className="truncate text-[12px] text-slate-300/85">
                        {pu && st
                          ? `${ward ? titleCase(ward.name) + ", " : ""}${lga ? titleCase(lga.name) + ", " : ""}${st.name}`
                          : `${titleCase(near[0].ward)}, ${titleCase(near[0].lga)}`}
                      </p>
                    </div>
                    {dispDist != null && (
                      <div className="shrink-0 text-right">
                        <p className="flex items-center justify-end gap-1 font-mono text-[13px] font-bold tabular-nums text-white">
                          <Footprints className="h-3.5 w-3.5 text-[#2ee88d]" />
                          ≈ {fmtDist(dispDist)}
                        </p>
                        {walkMinutes != null && walkMinutes <= 45 && (
                          <p className="text-[11px] text-slate-400">(~ {walkMinutes} min walk)</p>
                        )}
                      </div>
                    )}
                  </div>

                  {activePuLat != null && activePuLng != null && (
                    <a
                      href={`https://www.google.com/maps?q=${activePuLat},${activePuLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex h-10 w-full items-center justify-between rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-[13px] font-semibold text-white transition-colors hover:border-[#10e87a]/40 hover:bg-[#10e87a]/10"
                    >
                      <span className="flex items-center gap-2">
                        <MapIcon className="h-4 w-4 text-[#2ee88d]" />
                        View on Map
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                    </a>
                  )}
                </div>
              )}

              <div className="border-t border-white/10 bg-[#04100b]/55 p-3">
                <button
                  type="button"
                  onClick={() => {
                    tap();
                    locate();
                  }}
                  className={cn(
                    "flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-[13.5px] font-bold transition-all active:scale-[0.98]",
                    gps
                      ? "border border-[#10e87a]/45 bg-[#10e87a]/12 text-[#6bf8ac] hover:bg-[#10e87a]/20"
                      : "bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#08cb6c] text-[#031a0f] shadow-[0_10px_26px_-10px_rgba(16,232,122,0.75)] hover:brightness-105",
                  )}
                >
                  <Crosshair className="h-4 w-4 stroke-[2.3]" />
                  {gps ? "Re-scan GPS Location" : "Detect Nearest Polling Unit"}
                </button>
              </div>

              {near.length > 1 && (
                <div className="divide-y divide-white/10 border-t border-white/10 bg-black/30">
                  {near.map((nn) => (
                    <button
                      key={nn.code}
                      type="button"
                      onClick={() => choose(nn)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-[12.5px] transition-colors hover:bg-white/[0.05]",
                        puCode === nn.code ? "bg-[#10e87a]/12 text-white" : "text-slate-300",
                      )}
                    >
                      <span className="min-w-0 truncate font-medium text-white">{nn.name}</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">{fmtDist(nn.distanceKm)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* OR Divider */}
            <div className="flex items-center gap-3 py-0.5">
              <span className="h-px flex-1 bg-white/12" />
              <span className="text-[11px] font-semibold tracking-[0.14em] text-slate-400">OR</span>
              <span className="h-px flex-1 bg-white/12" />
            </div>

            {/* 2×2 Manual Selector Grid */}
            {locationCard}

            {quickStates}

            {witness && (
              <div className="rounded-2xl border border-white/12 bg-[#07130e]/90 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/30 bg-warning/10 text-warning">
                      <Users className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-white">Needs a Second Witness</p>
                      <p className="truncate font-mono text-[11px] tabular-nums text-slate-400">
                        {witness.src === "gps"
                          ? `${fmt(witness.counts.disputed)} disputed · ${fmt(witness.counts.pending_verification)} single · ${witness.radiusKm} km`
                          : `${fmt(witness.counts.disputed)} disputed · ${fmt(witness.counts.pending_verification)} single-witness in ${st?.name ?? "state"}`}
                      </p>
                    </div>
                  </div>
                  {witness.src === "gps" ? (
                    <div className="inline-flex shrink-0 rounded-md border border-white/12 bg-black/35 p-0.5">
                      {[2, 5].map((km) => (
                        <button
                          key={km}
                          type="button"
                          onClick={() => setRadius(km)}
                          className={cn(
                            "cursor-pointer rounded-sm px-2 py-1 font-mono text-[11px] font-semibold",
                            radius === km ? "bg-[#10e87a]/20 text-[#2ee88d]" : "text-slate-400",
                          )}
                        >
                          {km} km
                        </button>
                      ))}
                    </div>
                  ) : witness.items.length === 0 ? (
                    <span className="text-[11px] font-medium text-slate-400">All clear</span>
                  ) : null}
                </div>

                {witness.items.length > 0 && (
                  <div className="mt-3 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-black/30">
                    {(wAll ? witness.items.slice(0, 15) : witness.items.slice(0, 2)).map((it) => (
                      <div key={it.code} className={cn("flex items-center gap-2.5 px-3 py-2.5", puCode === it.code && "bg-[#10e87a]/10")}>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <WitnessBadge status={it.status} />
                            {it.distanceM != null && (
                              <span className="font-mono text-[10.5px] tabular-nums text-slate-400">
                                {it.distanceM < 1000 ? `${it.distanceM} m` : `${(it.distanceM / 1000).toFixed(1)} km`}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[12.5px] font-semibold text-white">{it.name}</p>
                          <p className="truncate font-mono text-[10.5px] text-slate-400">
                            {it.code} · {titleCase(it.ward)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant={it.status === "unreported" ? "outline" : "default"}
                          size="xs"
                          onClick={() => {
                            tap();
                            corroborate(it);
                          }}
                        >
                          {it.status === "unreported" ? "Report" : "Corroborate"}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {witness.items.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setWAll(!wAll)}
                    className="mt-2.5 w-full cursor-pointer text-center text-[12px] font-semibold text-[#2ee88d] hover:underline"
                  >
                    {wAll ? "Show fewer" : `Show ${Math.min(15, witness.items.length)} nearest`}
                  </button>
                )}
              </div>
            )}
          </motion.section>
        )}

        {mode === "pulse" && (
          <motion.section
            key="miniapp-mode-pulse"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="space-y-4"
          >
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">Election-Day Pulse</h1>
              <p className="mt-1 text-[12.5px] text-muted-foreground">8:00 AM – 2:30 PM WAT · live field conditions before counting</p>
            </div>

            {puStrip ?? (
              <>
                {quickStates}
                {locationCard}
              </>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {PULSE_TAGS.map((t) => {
                const n = puPulse[t.id];
                const on = n > 0 || flash === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!pu}
                    onClick={() => tapPulse(t.id)}
                    className={cn(
                      "flex h-[108px] cursor-pointer flex-col justify-between rounded-lg border p-3.5 text-left transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45",
                      on ? "bg-card" : "border-border bg-card hover:bg-muted/40",
                    )}
                    style={on ? { borderColor: t.tone + "80", backgroundColor: t.tone + "14" } : undefined}
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-md border"
                        style={{ backgroundColor: t.tone + "20", borderColor: t.tone + "45", color: t.tone }}
                      >
                        <PulseIcon id={t.id} />
                      </span>
                      <span className="font-mono text-[13px] font-bold tabular-nums text-foreground">{fmt(n)}</span>
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold leading-tight text-foreground">
                        {t.id === "incident" ? "Incident" : t.label}
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-muted-foreground">
                        {n === 1 ? "1 report" : `${fmt(n)} reports`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center gap-2">
                <Input
                  value={pulseNote}
                  onChange={(e) => setPulseNote(e.target.value.slice(0, 140))}
                  disabled={!pu}
                  placeholder={pu ? "Add a brief field note (optional)…" : "Select your polling unit first"}
                  className="flex-1"
                />
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">{pulseNote.length}/140</span>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Tap any condition tile to log immediately · 1 signal per tag every 30 min{gps ? " · GPS attached" : ""}
              </p>
            </div>

            {pulseMsg && (
              <p
                className={cn(
                  "rounded-md border px-3.5 py-2.5 text-[12.5px]",
                  pulseMsg.ok
                    ? "border-verified/35 bg-verified/[0.08] text-emerald-100"
                    : "border-destructive/40 bg-destructive/10 text-rose-200",
                )}
              >
                {pulseMsg.text}
              </p>
            )}

            {pu && (
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <p className="label-caps border-b border-border px-4 py-2.5">Recent at this PU</p>
                {pulseFeed.length === 0 ? (
                  <p className="px-4 py-4 text-[12.5px] text-muted-foreground">No pulses at this polling unit yet — be the first.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {pulseFeed.map((f) => (
                      <div key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PULSE_BY_ID[f.tag].tone }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-foreground">{PULSE_BY_ID[f.tag].label}</span>
                          {f.note && <span className="block truncate text-[11.5px] text-muted-foreground">{f.note}</span>}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                          {new Date(f.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })} WAT
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {pu && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  tap();
                  setMode("report");
                  goStep(1);
                }}
              >
                Counting finished? Switch to Report EC8A →
              </Button>
            )}
          </motion.section>
        )}

        {mode === "report" && step === 2 && (
          <motion.section
            key="miniapp-step-2"
            initial={{ opacity: 0, x: stepDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: stepDirection * -18 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="space-y-4"
          >
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">Enter EC8A tallies</h1>
              <p className="mt-1 truncate text-[12.5px] text-muted-foreground">Figures announced at {pu?.name ?? "your polling unit"}</p>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTier(t.id);
                    haptic("light");
                  }}
                  className={cn(
                    "h-8 shrink-0 cursor-pointer rounded-md border px-3 text-[12.5px] font-semibold transition-colors",
                    tier === t.id
                      ? "border-info/50 bg-info/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {race && race.constituencies.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  tap();
                  setSheet("constituency");
                }}
                className="flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 text-left transition-colors hover:bg-muted/40"
              >
                <span className="text-[13px] text-muted-foreground">
                  {tier === "senate" ? "Senatorial district" : tier === "assembly" ? "Assembly area" : "Federal constituency"}
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className={cn("truncate text-[13.5px]", constituency ? "font-semibold text-foreground" : "text-muted-foreground")}>
                    {constituency ? titleCase(constituency) : "Select"}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </span>
              </button>
            )}

            {!race && <div className="h-28 animate-pulse rounded-lg border border-border bg-card" />}

            {race && ballot.length === 0 && (
              <div className="rounded-lg border border-border bg-card p-4">
                <p className="text-[14.5px] font-bold text-foreground">
                  {race.status === "select-constituency"
                    ? "Choose your constituency"
                    : race.status === "none"
                      ? "No INEC election here"
                      : "Official INEC Candidate List Pending"}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{race.note}</p>
              </div>
            )}

            {race && ballot.length > 0 && (
              <>
                <Ec8aScannerCard
                  ocr={ocr}
                  hasPhoto={!!lastPhotoFileRef.current}
                  onAiScan={runAiScan}
                  onLocalOcr={runLocalOcr}
                  onRetryLocalFromLastPhoto={() => {
                    if (lastPhotoFileRef.current) void runLocalOcr(lastPhotoFileRef.current);
                  }}
                />

                <div className="flex items-baseline justify-between px-0.5">
                  <p className="label-caps truncate">{race.label}</p>
                  <p className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {ballot.length} parties · {race.status === "siec" ? "SIEC" : "INEC"}
                  </p>
                </div>

                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {ballot.map((pid) => {
                    const c = candidateOf(pid);
                    const has = (votes[pid] ?? "") !== "" && Number(votes[pid]) > 0;
                    return (
                      <div key={pid} className={cn("flex items-center gap-3 px-3.5 py-2.5 transition-colors", has && "bg-verified/[0.04]")}>
                        <PartyLogo id={pid} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-bold text-foreground">{pid}</p>
                          <p className="truncate text-[11.5px] text-muted-foreground">
                            {c ? (c.name ? titleCase(c.name) : "Court order · name not listed") : PARTY_BY_ID[pid]?.name}
                          </p>
                          {ocr?.status === "done" && ocr.tallies[pid] != null && (
                            String(ocr.tallies[pid]) === (votes[pid] ?? "") ? (
                              <p className="font-mono text-[10.5px] font-medium text-emerald-300">
                                {ocr.engine === "gemini" ? "AI" : "OCR"} verified · {fmt(ocr.tallies[pid])}
                              </p>
                            ) : (
                              <p className="font-mono text-[10.5px] font-semibold text-amber-300">
                                {ocr.engine === "gemini" ? "AI reads" : "OCR reads"} {fmt(ocr.tallies[pid])}
                              </p>
                            )
                          )}
                        </div>
                        <div className="flex h-9 shrink-0 items-center rounded-lg border border-white/15 bg-[#040d09]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.85 }}
                            transition={{ type: "spring", stiffness: 500, damping: 24 }}
                            aria-label={"Decrease " + pid}
                            onClick={() => bump(pid, -1)}
                            className="flex h-9 w-8 cursor-pointer items-center justify-center text-[16px] text-slate-300 transition-colors hover:text-white"
                          >
                            −
                          </motion.button>
                          <motion.input
                            key={`${pid}-${votes[pid] ?? "0"}`}
                            initial={{ scale: 1.08 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 460, damping: 26 }}
                            aria-label={pid + " votes"}
                            inputMode="numeric"
                            value={votes[pid] ?? ""}
                            onChange={(e) => setVotes({ ...votes, [pid]: e.target.value.replace(/\D/g, "") })}
                            placeholder="0"
                            className="font-display w-14 bg-transparent text-center text-[16px] font-bold tabular-nums text-white outline-none placeholder:text-slate-500"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.85 }}
                            transition={{ type: "spring", stiffness: 500, damping: 24 }}
                            aria-label={"Increase " + pid}
                            onClick={() => bump(pid, 1)}
                            className="flex h-9 w-8 cursor-pointer items-center justify-center text-[16px] text-[#2ee88d] transition-colors hover:text-[#6bf8ac]"
                          >
                            +
                          </motion.button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {(
                    [
                      ["Accredited", accredited, setAccredited],
                      ["Valid", valid, setValid],
                      ["Rejected", rejected, setRejected],
                    ] as const
                  ).map(([k, v, set]) => (
                    <label key={k} className="block px-2.5 py-3">
                      <span className="label-caps block text-center">{k}</span>
                      <input
                        inputMode="numeric"
                        value={v}
                        onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
                        placeholder="0"
                        className="mt-1 w-full bg-transparent text-center font-mono text-[20px] font-bold tabular-nums text-foreground outline-none placeholder:text-muted-foreground/40"
                      />
                    </label>
                  ))}
                </div>

                {nums.errs.length > 0 && nums.sum > 0 && (
                  <div className="flex items-start gap-2 rounded-md border border-warning/35 bg-warning/[0.08] px-3 py-2 text-[12px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                    <span>{nums.errs[0]}</span>
                  </div>
                )}
              </>
            )}
          </motion.section>
        )}

        {mode === "report" && step === 3 && (
          <motion.section
            key="miniapp-step-3"
            initial={{ opacity: 0, x: stepDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: stepDirection * -18 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="space-y-4"
          >
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">Attach evidence</h1>
              <p className="mt-1 text-[12.5px] text-muted-foreground">Proof makes your report count toward polling-unit consensus.</p>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-4">
                <Ring value={weight} color={meterColor} size={68} />
                <div className="min-w-0 flex-1">
                  <p className="label-caps">Evidence weight</p>
                  <p className="mt-0.5 font-mono text-[24px] font-bold leading-none tabular-nums text-foreground">
                    {weight}
                    <span className="text-[14px] font-medium text-muted-foreground"> / 100</span>
                  </p>
                  <p className="mt-1 text-[12px] font-semibold" style={{ color: meterColor }}>
                    {valueLevel}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                {(
                  [
                    ["Video", 45, !!video],
                    ["EC8A photo", 40, !!photo],
                    ["GPS", 15, gpsOk],
                  ] as const
                ).map(([k, w, on]) => (
                  <div key={k} style={{ flex: w }}>
                    <div className="h-1.5 overflow-hidden rounded-sm bg-muted">
                      <div className={cn("h-full transition-all duration-300", on ? "w-full bg-verified" : "w-0")} />
                    </div>
                    <p className={cn("mt-1.5 truncate font-mono text-[10.5px] font-medium tabular-nums", on ? "text-emerald-300" : "text-muted-foreground")}>
                      {k} +{w}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["video", video, "Announcement video", "10 s oral result · +45", "video/*"],
                  ["photo", photo, "Form EC8A photo", "Posted result sheet · +40", "image/*"],
                ] as const
              ).map(([kind, m, title, sub, accept]) => (
                <label key={kind} onClick={tap} className="block cursor-pointer">
                  <div
                    className={cn(
                      "flex h-[186px] flex-col rounded-lg border bg-card p-2.5 transition-colors hover:bg-muted/30",
                      m ? "border-verified/45" : "border-border",
                    )}
                  >
                    <div className="relative flex h-[108px] items-center justify-center overflow-hidden rounded-md border border-border bg-muted/60 text-muted-foreground">
                      {m?.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.thumb} alt={title} className="h-full w-full object-cover" />
                      ) : kind === "video" ? (
                        <Video className="h-6 w-6" />
                      ) : (
                        <FileText className="h-6 w-6" />
                      )}
                      {m && (
                        <span className="absolute right-1.5 top-1.5 rounded-sm bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white">
                          {fmtBytes(m.size)}
                          {m.seconds != null ? ` · ${m.seconds}s` : ""}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 min-w-0 px-0.5">
                      <p className="truncate text-[13px] font-semibold text-foreground">{title}</p>
                      <p className={cn("truncate text-[11px]", m ? "text-emerald-300" : "text-muted-foreground")}>
                        {m ? (m.uploading ? "Uploading…" : m.url ? "Saved to Cloud ✓" : "SHA-256 + thumbnail kept") : sub}
                      </p>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept={accept}
                    capture="environment"
                    className="hidden"
                    onChange={(e) => (kind === "video" ? onVideo(e.target.files?.[0]) : onPhoto(e.target.files?.[0]))}
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3.5">
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border",
                  gpsOk ? "border-verified/40 bg-verified/15 text-verified" : "border-border bg-muted text-muted-foreground",
                )}
              >
                <Crosshair className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-foreground">GPS proximity</p>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {gpsDist == null ? "Use Detect Nearest on Step 1" : `${fmtDist(gpsDist)} from the INEC polling unit`}
                </p>
              </div>
              <span className={cn("font-mono text-[12px] font-bold tabular-nums", gpsOk ? "text-verified" : "text-muted-foreground")}>
                {gpsOk ? "+15" : "0"}
              </span>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <button
                type="button"
                onClick={() => {
                  tap();
                  setSurveyOn(!surveyOn);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
              >
                <span>
                  <span className="block text-[14px] font-semibold text-foreground">Optional exit survey</span>
                  <span className="text-[11.5px] text-muted-foreground">Anonymous · stored separately · never affects EC8A tallies</span>
                </span>
                <span
                  className={cn(
                    "h-6 w-11 shrink-0 rounded-full border p-0.5 transition-colors",
                    surveyOn ? "border-verified/60 bg-verified" : "border-border bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "block h-4.5 w-4.5 rounded-full bg-white transition-transform",
                      surveyOn ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </span>
              </button>

              <AnimatePresence initial={false}>
              {surveyOn && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-4 space-y-4 border-t border-border pt-4"
                >
                  <div>
                    <p className="mb-2 text-[12px] font-medium text-muted-foreground">Who did you vote for?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(ballot.length ? ballot : PARTIES.map((p) => p.acronym)).map((pid) => (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setVotedFor(pid)}
                          className={cn(
                            "cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors",
                            votedFor === pid
                              ? "border-info/50 bg-info/15 text-foreground"
                              : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {pid}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setVotedFor("prefer-not")}
                        className={cn(
                          "cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors",
                          votedFor === "prefer-not"
                            ? "border-info/50 bg-info/15 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Prefer not to say
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-[12px] font-medium text-muted-foreground">How was voting?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {EXPERIENCES.map((x) => (
                        <button
                          key={x}
                          type="button"
                          onClick={() => setExperience(x)}
                          className={cn(
                            "cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors",
                            experience === x
                              ? "border-info/50 bg-info/15 text-foreground"
                              : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-[12px] font-medium text-muted-foreground">Did you witness…</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ISSUES.map((x) => {
                        const active = issues.includes(x);
                        return (
                          <button
                            key={x}
                            type="button"
                            onClick={() => setIssues(active ? issues.filter((y) => y !== x) : [...issues, x])}
                            className={cn(
                              "cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors",
                              active
                                ? "border-destructive/50 bg-destructive/15 text-rose-200"
                                : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {x}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}

        {mode === "report" && step === 4 && result && (
          <motion.section
            key="miniapp-step-4"
            initial={{ opacity: 0, x: stepDirection * 18, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: stepDirection * -18 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="space-y-4"
          >
            <div className="miniapp-receipt overflow-hidden rounded-2xl">
              <div
                className="h-[3px] w-full bg-gradient-to-r from-[#10e87a] via-[#2dd4bf] to-[#fbbf24]"
                style={result.consensus.status !== "verified" ? { background: STATUS_META[result.consensus.status].hex } : undefined}
              />
              <div className="px-5 pb-4 pt-6 text-center">
                <div className="relative mx-auto flex h-14 w-14 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="radar-ring pointer-events-none absolute inset-0 rounded-full border border-[#10e87a]/45"
                  />
                  <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#6bf8ac]/50 bg-gradient-to-br from-[#10e87a]/25 to-[#0a2b1c] text-[#6bf8ac] shadow-[0_0_28px_-6px_rgba(16,232,122,0.65)]">
                    <ShieldCheck className="h-7 w-7" />
                  </span>
                </div>
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/[0.08] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">
                  Digital Verification Pass
                </p>
                <h1 className="font-display mt-2 text-[24px] font-extrabold tracking-[-0.025em] text-white">
                  {queuedNotice ? "Saved to offline queue" : "Report published live"}
                </h1>
                <p className="mt-1 truncate text-[13px] text-slate-300">{result.pu.name}</p>
                <div className="mt-3 flex justify-center">
                  <StatusChip status={result.consensus.status} boxed />
                </div>
                <div className="mt-4 grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/12 bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {[
                    ["Weight", String(result.weight), "text-amber-300"],
                    ["Matching", String(result.matchingCitizens), "text-[#6bf8ac]"],
                    ["Reports", String(result.consensus.totalSubmissions), "text-white"],
                  ].map(([k, v, cls]) => (
                    <div key={k} className="py-3">
                      <p className={cn("font-display text-[22px] font-extrabold tabular-nums leading-none", cls)}>{v}</p>
                      <p className="label-caps mt-1">{k}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-dashed border-border px-5 py-4 font-mono text-[11px] tabular-nums text-muted-foreground">
                <div className="flex justify-between gap-3">
                  <span>RACE</span>
                  <span className="truncate text-foreground">{result.race}</span>
                </div>
                <div className="flex justify-between">
                  <span>INEC CODE</span>
                  <span className="text-foreground">{result.pu.code}</span>
                </div>
                <div className="flex justify-between">
                  <span>LOCATION</span>
                  <span className="truncate pl-3 text-foreground">
                    {titleCase(result.pu.ward)} · {titleCase(result.pu.lga)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>EVIDENCE</span>
                  <span className="text-foreground">
                    VID {result.breakdown.video} · IMG {result.breakdown.photo} · GPS {result.breakdown.gps}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>RECEIPT</span>
                  <span className="text-foreground">{result.submissionId}</span>
                </div>
                {result.consensus.winner && (
                  <div className="flex items-center justify-between pt-0.5">
                    <span>LEADER</span>
                    <PartyBadge id={result.consensus.winner} small />
                  </div>
                )}
              </div>
              <p className="px-5 pb-4 text-[12px] leading-relaxed text-muted-foreground">{result.consensus.reason}</p>
              {result.duplicateMedia && (
                <p className="px-5 pb-4 text-[12px] text-amber-300">
                  This media hash already matched an earlier submission, so it earned no duplicate weight.
                </p>
              )}
            </div>

            {result.ocrMismatch && (
              <div className="rounded-lg border border-warning/35 bg-warning/[0.08] p-4">
                <p className="text-[13.5px] font-bold text-amber-200">EC8A Scan Mismatch Flag</p>
                <p className="mt-0.5 text-[12px] text-amber-100/80">
                  Your entered figures differ from what the Form EC8A scanner read. Reviewers will inspect both:
                </p>
                <div className="mt-2 space-y-1 font-mono text-[11.5px] tabular-nums">
                  {result.ocrMismatches.map((mm) => (
                    <div key={mm.party} className="flex justify-between">
                      <span className="text-foreground">{mm.party}</span>
                      <span>
                        typed {fmt(mm.submitted)} · <span className="text-amber-300">EC8A {fmt(mm.ocr)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="miniapp-glass rounded-2xl p-3.5">
              <div className="overflow-hidden rounded-xl border border-white/15 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cardUrl} alt={"Share card · " + result.pu.name} className="block aspect-[1200/630] w-full bg-muted object-cover" />
              </div>
              <div className="flex items-center justify-between px-0.5 pb-2.5 pt-3">
                <p className="font-display text-[14px] font-bold text-white">Share proof card</p>
                <span className="rounded-full border border-[#10e87a]/30 bg-[#10e87a]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6bf8ac]">SHA-256 · WAT</span>
              </div>
              <ShareActions scope="pu" id={result.pu.code} tier={tier} title={result.pu.name + " · " + result.pu.code} variant="tiles" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button asChild className="bg-verified text-verified-foreground hover:bg-verified/90">
                <Link href="/">View live results</Link>
              </Button>
              <Button type="button" variant="outline" onClick={() => { tap(); again(); }}>
                Report another race
              </Button>
            </div>
          </motion.section>
        )}
        </AnimatePresence>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[12.5px] text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span>{error}</span>
          </div>
        )}
      </main>

      {mode === "report" && step < 4 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/12 bg-[#030a07]/88 shadow-[0_-12px_32px_-16px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
          <div className="mx-auto max-w-[600px] px-3.5 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 sm:px-5">
            {busy && <p className="pb-1.5 text-center text-[12px] text-slate-300">{busy}</p>}
            {step === 2 && ballot.length > 0 && (
              <div className="flex items-center justify-between pb-2 text-[12px]">
                <span className="text-slate-400">
                  Party sum <span className="font-mono text-[14px] font-bold tabular-nums text-white">{fmt(nums.sum)}</span>
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold tabular-nums",
                    nums.sumOk ? "text-[#2ee88d]" : valid !== "" ? "text-amber-300" : "text-slate-400",
                  )}
                >
                  {valid === "" ? "Enter valid votes" : nums.sumOk ? `✓ Matches valid ${fmt(nums.va)}` : `≠ Valid ${fmt(nums.va)}`}
                </span>
              </div>
            )}
            <div className="flex gap-2">
              {step > 1 && (
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => {
                    tap();
                    goStep((step - 1) as Step);
                  }}
                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white transition-colors hover:bg-white/[0.1] active:scale-95"
                >
                  <ArrowLeft className="h-4.5 w-4.5" />
                </button>
              )}
              {step === 1 && (
                <button
                  type="button"
                  disabled={!pu}
                  onClick={() => {
                    tap();
                    goStep(2);
                  }}
                  className="miniapp-cta-sheen flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#2dd4bf] px-6 text-[15px] font-bold text-[#031a0f] shadow-[0_10px_30px_-8px_rgba(16,232,122,0.62)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/10 disabled:bg-none disabled:text-slate-400 disabled:shadow-none"
                >
                  <span>{pu ? "Continue to Step 2" : "Select your polling unit"}</span>
                  {pu && <ChevronRight className="h-4.5 w-4.5 stroke-[2.5]" />}
                </button>
              )}
              {step === 2 && (
                <button
                  type="button"
                  disabled={nums.errs.length > 0}
                  onClick={() => {
                    tap();
                    goStep(3);
                  }}
                  className="miniapp-cta-sheen flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#2dd4bf] px-6 text-[15px] font-bold text-[#031a0f] shadow-[0_10px_30px_-8px_rgba(16,232,122,0.62)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/10 disabled:bg-none disabled:text-slate-400 disabled:shadow-none"
                >
                  <span>Continue to Evidence</span>
                  <ChevronRight className="h-4.5 w-4.5 stroke-[2.5]" />
                </button>
              )}
              {step === 3 && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={submit}
                  className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#08cb6c] px-6 text-[15px] font-bold text-[#031a0f] shadow-[0_8px_28px_-8px_rgba(16,232,122,0.55)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/10 disabled:bg-none disabled:text-slate-400 disabled:shadow-none"
                >
                  {weight >= 40 ? `Submit · weight ${weight}` : "Submit text-only report"}
                </button>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10e87a]" />
                Trusted · Secure · Transparent
              </span>
              <span className="inline-flex items-center gap-1">
                Powered by <span className="font-semibold text-white">weRev</span>
                <Emblem size={14} />
              </span>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {sheetCfg && (
          <PickerSheet
            key={sheet}
            title={sheetCfg.title}
            subtitle={sheetCfg.subtitle}
            items={sheetCfg.items}
            value={sheetCfg.value}
            placeholder={sheetCfg.placeholder}
            onPick={(c) => {
              haptic("select");
              sheetCfg.onPick(c);
            }}
            onClose={() => setSheet(null)}
          />
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371,
    r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
