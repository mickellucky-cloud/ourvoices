"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { collection, deleteDoc, doc, limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { auth, db, logOut, signInWithGoogle } from "@/lib/firebase";
import { handleFirestoreError, OperationType } from "@/lib/firestore-errors";
import { getDemoPulses, getDemoSubmissions, getDemoSurveys } from "@/lib/demo-data";
import { puStateFromCode, type StoredExitSurvey, type StoredPulse, type StoredSubmission } from "@/lib/aggregate";
import { computeConsensus } from "@/lib/consensus";
import type { LangCode } from "@/lib/i18n";
import { enqueueOfflineItem, readOfflineQueue, removeOfflineItem, type OfflineQueueItem, type QueuedPulsePayload, type QueuedSubmissionPayload } from "@/lib/offline-queue";

export type LiveStatus = "connecting" | "live" | "demo" | "error";

export interface DisputeAlertPayload {
  puCode: string;
  puName: string;
  stateName: string;
  tier: StoredSubmission["tier"];
  detectedAt: number;
}

export interface ModerationPatch {
  publicVisibility?: boolean;
  resolvedStatus?: "open" | "resolved_verified" | "dismissed_spam";
  adminNote?: string | null;
}

const ADMIN_EMAIL = "lovethmykel@gmail.com";
const DEMO_KEY = "werev_demo_mode_v1";
const LITE_KEY = "werev_lite_mode_v1";
const LANG_KEY = "werev_lang_v1";
const ALERTS_KEY = "werev_alerts_v1";

interface LiveDataContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  isAdmin: boolean;
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
  liteMode: boolean;
  setLiteMode: (on: boolean) => void;
  lang: LangCode;
  setLang: (lang: LangCode) => void;
  liveStatus: LiveStatus;
  liveError: string | null;
  submissions: StoredSubmission[];
  allSubmissions: StoredSubmission[];
  pulses: StoredPulse[];
  surveys: StoredExitSurvey[];
  liveCount: number;
  offlineQueue: OfflineQueueItem[];
  isOnline: boolean;
  syncingQueue: boolean;
  disputeAlert: DisputeAlertPayload | null;
  dismissDisputeAlert: () => void;
  notificationsEnabled: boolean;
  toggleNotifications: () => Promise<void>;
  signIn: (opts?: { adminHint?: boolean }) => Promise<User | null>;
  signOut: () => Promise<void>;
  submitToCloud: (payload: QueuedSubmissionPayload, photoUrl?: string | null, videoUrl?: string | null) => Promise<{ ok: true; id: string; queued: boolean } | { ok: false; error: string }>;
  pulseToCloud: (payload: QueuedPulsePayload) => Promise<{ ok: true; id: string; queued: boolean } | { ok: false; error: string }>;
  flushOfflineQueue: () => Promise<{ synced: number; remaining: number }>;
  moderateSubmission: (id: string, patch: ModerationPatch) => Promise<{ ok: true } | { ok: false; error: string }>;
  deleteSubmission: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const LiveDataContext = createContext<LiveDataContextValue | null>(null);

function safeId(prefix: string): string {
  return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

async function hashTag(uid: string): Promise<string> {
  try {
    const enc = new TextEncoder().encode("werev-citizen-v1:" + uid);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 6);
    return "Citizen #" + hex;
  } catch {
    return "Citizen #" + uid.slice(0, 6);
  }
}

function mapSubmissionDoc(d: { id: string; data: () => Record<string, unknown> }): StoredSubmission {
  const x = d.data();
  const createdAt = typeof x.clientCreatedAt === "number" ? x.clientCreatedAt : Date.now();
  return {
    id: String(x.id ?? d.id),
    puId: String(x.puCode ?? ""),
    puName: String(x.puName ?? ""),
    stateCode: String(x.stateCode ?? ""),
    stateName: String(x.stateName ?? ""),
    lgaCode: String(x.lgaCode ?? ""),
    lgaName: String(x.lgaName ?? ""),
    wardCode: String(x.wardCode ?? ""),
    wardName: String(x.wardName ?? ""),
    tier: (x.tier as StoredSubmission["tier"]) ?? "presidential",
    race: String(x.race ?? "PRES-NG"),
    userId: String(x.authorUid ?? ""),
    authorUid: String(x.authorUid ?? ""),
    citizenTag: String(x.citizenTag ?? "Citizen"),
    votes: (x.votes as Record<string, number>) ?? {},
    accredited: Number(x.accredited ?? 0),
    valid: Number(x.valid ?? 0),
    rejected: Number(x.rejected ?? 0),
    hasVideo: Boolean(x.hasVideo),
    hasPhoto: Boolean(x.hasPhoto),
    videoSeconds: typeof x.videoSeconds === "number" ? x.videoSeconds : null,
    gpsMatch: Boolean(x.gpsMatch),
    gpsDistanceKm: typeof x.gpsDistanceKm === "number" ? x.gpsDistanceKm : null,
    weight: Number(x.weight ?? 0),
    photoThumb: typeof x.photoThumb === "string" ? x.photoThumb : null,
    videoThumb: typeof x.videoThumb === "string" ? x.videoThumb : null,
    photoUrl: typeof x.photoUrl === "string" ? x.photoUrl : null,
    videoUrl: typeof x.videoUrl === "string" ? x.videoUrl : null,
    photoHash: typeof x.photoHash === "string" ? x.photoHash : null,
    videoHash: typeof x.videoHash === "string" ? x.videoHash : null,
    publicVisibility: typeof x.publicVisibility === "boolean" ? x.publicVisibility : true,
    adminNote: typeof x.adminNote === "string" ? x.adminNote : null,
    resolvedStatus:
      x.resolvedStatus === "resolved_verified" || x.resolvedStatus === "dismissed_spam" || x.resolvedStatus === "open"
        ? x.resolvedStatus
        : "open",
    telegramVerified: true,
    seeded: false,
    createdAt,
    ocrMismatch: Boolean(x.ocrMismatch),
    ocrConfidence: typeof x.ocrConfidence === "number" ? x.ocrConfidence : null,
    ocrMismatches: Array.isArray(x.ocrMismatches) ? (x.ocrMismatches as { party: string; submitted: number; ocr: number }[]) : [],
  };
}

export function LiveDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [demoMode, setDemoModeState] = useState(false);
  const [liteMode, setLiteModeState] = useState(false);
  const [lang, setLangState] = useState<LangCode>("en");
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("connecting");
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveSubs, setLiveSubs] = useState<StoredSubmission[]>([]);
  const [adminLiveSubs, setAdminLiveSubs] = useState<StoredSubmission[]>([]);
  const [livePulses, setLivePulses] = useState<StoredPulse[]>([]);
  const [liveSurveys, setLiveSurveys] = useState<StoredExitSurvey[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [disputeAlert, setDisputeAlert] = useState<DisputeAlertPayload | null>(null);
  const [demoOverrides, setDemoOverrides] = useState<Record<string, ModerationPatch>>({});
  const [demoDeleted, setDemoDeleted] = useState<string[]>([]);
  const seenDisputedRef = useRef<Set<string> | null>(null);

  const isAdmin = Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified);

  const rawDemoSubs = useMemo(() => getDemoSubmissions(), []);
  const demoPulses = useMemo(() => getDemoPulses(), []);
  const demoSurveys = useMemo(() => getDemoSurveys(), []);

  const demoAllSubs = useMemo(() => {
    const deletedSet = new Set(demoDeleted);
    return rawDemoSubs
      .filter((s) => !deletedSet.has(s.id))
      .map((s) => {
        const patch = demoOverrides[s.id];
        return patch ? { ...s, ...patch } : s;
      });
  }, [rawDemoSubs, demoOverrides, demoDeleted]);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setOfflineQueue(readOfflineQueue());
    try {
      if (window.localStorage.getItem(DEMO_KEY) === "1") setDemoModeState(true);
      if (window.localStorage.getItem(LITE_KEY) === "1") setLiteModeState(true);
      const savedLang = window.localStorage.getItem(LANG_KEY) as LangCode | null;
      if (savedLang && ["en", "pcm", "ha", "yo", "ig"].includes(savedLang)) setLangState(savedLang);
      if (window.localStorage.getItem(ALERTS_KEY) === "1" && typeof Notification !== "undefined" && Notification.permission === "granted") {
        setNotificationsEnabled(true);
      }
    } catch {
      // ignore storage errors
    }
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubAuth();
    };
  }, []);

  const setDemoMode = useCallback((on: boolean) => {
    setDemoModeState(on);
    try {
      window.localStorage.setItem(DEMO_KEY, on ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const setLiteMode = useCallback((on: boolean) => {
    setLiteModeState(on);
    try {
      window.localStorage.setItem(LITE_KEY, on ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const dismissDisputeAlert = useCallback(() => setDisputeAlert(null), []);

  const toggleNotifications = useCallback(async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      try {
        window.localStorage.setItem(ALERTS_KEY, "0");
      } catch {
        // ignore
      }
      return;
    }
    if (typeof Notification === "undefined") {
      setNotificationsEnabled(true);
      try {
        window.localStorage.setItem(ALERTS_KEY, "1");
      } catch {
        // ignore
      }
      return;
    }
    if (Notification.permission === "granted") {
      setNotificationsEnabled(true);
      try {
        window.localStorage.setItem(ALERTS_KEY, "1");
      } catch {
        // ignore
      }
      return;
    }
    if (Notification.permission !== "denied") {
      const res = await Notification.requestPermission();
      const on = res === "granted";
      setNotificationsEnabled(on);
      try {
        window.localStorage.setItem(ALERTS_KEY, on ? "1" : "0");
      } catch {
        // ignore
      }
    }
  }, [notificationsEnabled]);

  // Public real-time Firestore listeners (bounded with limit, no composite indexes)
  useEffect(() => {
    const subsQuery = query(
      collection(db, "submissions"),
      where("publicVisibility", "==", true),
      limit(250),
    );
    const unsubSubs = onSnapshot(
      subsQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => mapSubmissionDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }))
          .sort((a, b) => b.createdAt - a.createdAt);
        setLiveSubs(rows);
        setLiveStatus("live");
        setLiveError(null);
      },
      (error) => {
        setLiveStatus("error");
        setLiveError(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, "submissions");
        } catch {
          // surfaced cleanly via liveError
        }
      },
    );

    const pulseQuery = query(
      collection(db, "pulses"),
      where("publicVisibility", "==", true),
      limit(250),
    );
    const unsubPulses = onSnapshot(
      pulseQuery,
      (snap) => {
        const rows: StoredPulse[] = snap.docs
          .map((d) => {
            const x = d.data() as Record<string, unknown>;
            const createdAt = typeof x.clientCreatedAt === "number" ? x.clientCreatedAt : Date.now();
            return {
              id: String(x.id ?? d.id),
              puCode: String(x.puCode ?? ""),
              puName: String(x.puName ?? ""),
              stateCode: String(x.stateCode ?? ""),
              lga: String(x.lga ?? ""),
              tag: (x.tag as StoredPulse["tag"]) ?? "inec_arrived",
              note: typeof x.note === "string" ? x.note : null,
              telegramVerified: true,
              gpsMatch: Boolean(x.gpsMatch),
              createdAt,
              authorUid: String(x.authorUid ?? ""),
            };
          })
          .sort((a, b) => b.createdAt - a.createdAt);
        setLivePulses(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, "pulses");
        } catch {
          // ignore
        }
      },
    );

    const surveyQuery = query(
      collection(db, "exit_surveys"),
      where("publicVisibility", "==", true),
      limit(250),
    );
    const unsubSurveys = onSnapshot(
      surveyQuery,
      (snap) => {
        const rows: StoredExitSurvey[] = snap.docs
          .map((d) => {
            const x = d.data() as Record<string, unknown>;
            const puCode = String(x.puCode ?? "");
            const createdAt = typeof x.clientCreatedAt === "number" ? x.clientCreatedAt : Date.now();
            return {
              id: String(x.id ?? d.id),
              puCode,
              stateCode: typeof x.stateCode === "string" && x.stateCode ? x.stateCode : puStateFromCode(puCode) ?? "",
              tier: (x.tier as StoredExitSurvey["tier"]) ?? "presidential",
              votedFor: typeof x.votedFor === "string" ? x.votedFor : null,
              experience: typeof x.experience === "string" ? x.experience : null,
              issues: Array.isArray(x.issues) ? (x.issues as string[]) : [],
              createdAt,
              authorUid: String(x.authorUid ?? ""),
              publicVisibility: typeof x.publicVisibility === "boolean" ? x.publicVisibility : true,
            };
          })
          .sort((a, b) => b.createdAt - a.createdAt);
        setLiveSurveys(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, "exit_surveys");
        } catch {
          // ignore
        }
      },
    );

    return () => {
      unsubSubs();
      unsubPulses();
      unsubSurveys();
    };
  }, []);

  // Admin-only full submissions listener (includes hidden spam docs for restoration)
  useEffect(() => {
    if (!isAdmin) {
      setAdminLiveSubs([]);
      return;
    }
    const adminQ = query(collection(db, "submissions"), limit(250));
    const unsub = onSnapshot(
      adminQ,
      (snap) => {
        const rows = snap.docs
          .map((d) => mapSubmissionDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }))
          .sort((a, b) => b.createdAt - a.createdAt);
        setAdminLiveSubs(rows);
      },
      () => {
        // non-fatal fallback to public list
      },
    );
    return () => unsub();
  }, [isAdmin]);

  // Live disputed-PU alert watcher (ignores initial snapshot so users aren't spammed on load)
  useEffect(() => {
    if (liveStatus !== "live") return;
    const byPuTier = new Map<string, StoredSubmission[]>();
    for (const s of liveSubs) {
      const k = s.puId + "::" + s.tier;
      const arr = byPuTier.get(k);
      if (arr) arr.push(s);
      else byPuTier.set(k, [s]);
    }
    const current = new Set<string>();
    let newlyFound: DisputeAlertPayload | null = null;
    for (const [k, list] of byPuTier) {
      const c = computeConsensus(list);
      if (c.status === "disputed") {
        current.add(k);
        if (seenDisputedRef.current && !seenDisputedRef.current.has(k) && list[0]) {
          newlyFound = {
            puCode: list[0].puId,
            puName: list[0].puName,
            stateName: list[0].stateName,
            tier: list[0].tier,
            detectedAt: Date.now(),
          };
        }
      }
    }
    if (seenDisputedRef.current === null) {
      seenDisputedRef.current = current;
      return;
    }
    seenDisputedRef.current = current;
    if (newlyFound) {
      setDisputeAlert(newlyFound);
      if (notificationsEnabled && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification("weRev — Disputed Polling Unit", {
            body: `${newlyFound.puName} (${newlyFound.stateName}) · PU ${newlyFound.puCode}`,
            icon: "/pwa-192x192.png",
          });
        } catch {
          // ignore notification error
        }
      }
    }
  }, [liveSubs, liveStatus, notificationsEnabled]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signIn = useCallback(async (opts?: { adminHint?: boolean }) => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithGoogle(opts?.adminHint ? ADMIN_EMAIL : undefined);
      return cred.user;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (code === "auth/popup-blocked") {
        setAuthError("Popup was blocked by your browser. Allow popups for this site or open the app in a separate browser tab and try again.");
      } else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError("Sign-in window was closed before completing Google authentication.");
      } else if (code === "auth/unauthorized-domain") {
        setAuthError("This preview domain is not yet authorized in Firebase Authentication → Settings → Authorized domains.");
      } else {
        setAuthError(err instanceof Error ? err.message : "Google sign-in failed.");
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutFn = useCallback(async () => {
    setAuthError(null);
    await logOut();
  }, []);

  const writeSubmissionDoc = useCallback(
    async (id: string, payload: QueuedSubmissionPayload, activeUser: User, photoUrl?: string | null, videoUrl?: string | null) => {
      const citizenTag = await hashTag(activeUser.uid);
      const docData: Record<string, unknown> = {
        id,
        authorUid: activeUser.uid,
        citizenTag,
        puCode: payload.puCode,
        puName: payload.puName.slice(0, 200),
        stateCode: payload.stateCode,
        stateName: payload.stateName.slice(0, 60),
        lgaCode: payload.lgaCode.slice(0, 10),
        lgaName: payload.lgaName.slice(0, 100),
        wardCode: payload.wardCode.slice(0, 10),
        wardName: payload.wardName.slice(0, 100),
        tier: payload.tier,
        race: payload.race.slice(0, 120),
        votes: payload.votes,
        accredited: Math.max(0, Math.min(20000, Math.floor(payload.accredited))),
        valid: Math.max(0, Math.min(20000, Math.floor(payload.valid))),
        rejected: Math.max(0, Math.min(20000, Math.floor(payload.rejected))),
        hasVideo: Boolean(payload.hasVideo),
        hasPhoto: Boolean(payload.hasPhoto),
        gpsMatch: Boolean(payload.gpsMatch),
        weight: Math.max(0, Math.min(100, Math.floor(payload.weight))),
        ocrMismatch: Boolean(payload.ocrMismatch),
        publicVisibility: true,
        resolvedStatus: "open",
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
      };
      if (payload.videoSeconds != null) docData.videoSeconds = Math.max(0, Math.min(120, payload.videoSeconds));
      if (payload.videoHash) docData.videoHash = payload.videoHash.slice(0, 64);
      if (payload.photoHash) docData.photoHash = payload.photoHash.slice(0, 64);
      if (photoUrl) docData.photoUrl = photoUrl.slice(0, 1000);
      if (videoUrl) docData.videoUrl = videoUrl.slice(0, 1000);
      if (payload.photoThumb && payload.photoThumb.length <= 150_000) docData.photoThumb = payload.photoThumb;
      if (payload.videoThumb && payload.videoThumb.length <= 150_000) docData.videoThumb = payload.videoThumb;
      if (payload.gpsDistanceKm != null) docData.gpsDistanceKm = Math.max(0, Math.min(2000, payload.gpsDistanceKm));
      if (payload.ocrConfidence != null) docData.ocrConfidence = Math.max(0, Math.min(100, Math.round(payload.ocrConfidence)));
      if (payload.ocrMismatches?.length) docData.ocrMismatches = payload.ocrMismatches.slice(0, 25);

      try {
        await setDoc(doc(db, "submissions", id), docData);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `submissions/${id}`);
      }

      if (payload.survey) {
        const svId = safeId("svy");
        try {
          await setDoc(doc(db, "exit_surveys", svId), {
            id: svId,
            authorUid: activeUser.uid,
            puCode: payload.puCode,
            tier: payload.tier,
            votedFor: payload.survey.votedFor ? payload.survey.votedFor.slice(0, 20) : null,
            experience: payload.survey.experience ? payload.survey.experience.slice(0, 40) : null,
            issues: payload.survey.issues.slice(0, 8),
            publicVisibility: true,
            createdAt: serverTimestamp(),
            clientCreatedAt: Date.now(),
          });
        } catch {
          // Survey write failure does not fail the primary submission
        }
      }
    },
    [],
  );

  const writePulseDoc = useCallback(async (id: string, payload: QueuedPulsePayload, activeUser: User) => {
    const docData: Record<string, unknown> = {
      id,
      authorUid: activeUser.uid,
      puCode: payload.puCode,
      puName: payload.puName.slice(0, 200),
      stateCode: payload.stateCode,
      lga: payload.lga.slice(0, 100),
      tag: payload.tag,
      gpsMatch: Boolean(payload.gpsMatch),
      publicVisibility: true,
      createdAt: serverTimestamp(),
      clientCreatedAt: Date.now(),
    };
    if (payload.note) docData.note = payload.note.slice(0, 280);
    try {
      await setDoc(doc(db, "pulses", id), docData);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pulses/${id}`);
    }
  }, []);

  const moderateSubmission = useCallback(
    async (id: string, patch: ModerationPatch) => {
      if (demoMode) {
        setDemoOverrides((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
        return { ok: true as const };
      }
      if (!isAdmin) return { ok: false as const, error: "Admin sign-in required" };
      const sanitized: Record<string, unknown> = {};
      if (typeof patch.publicVisibility === "boolean") sanitized.publicVisibility = patch.publicVisibility;
      if (patch.resolvedStatus) sanitized.resolvedStatus = patch.resolvedStatus;
      if (patch.adminNote !== undefined) sanitized.adminNote = patch.adminNote ? patch.adminNote.slice(0, 280) : null;
      try {
        await updateDoc(doc(db, "submissions", id), sanitized);
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: (e as Error).message };
      }
    },
    [demoMode, isAdmin],
  );

  const deleteSubmission = useCallback(
    async (id: string) => {
      if (demoMode) {
        setDemoDeleted((prev) => (prev.includes(id) ? prev : [...prev, id]));
        return { ok: true as const };
      }
      if (!isAdmin) return { ok: false as const, error: "Admin sign-in required" };
      try {
        await deleteDoc(doc(db, "submissions", id));
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: (e as Error).message };
      }
    },
    [demoMode, isAdmin],
  );

  const submitToCloud = useCallback(
    async (payload: QueuedSubmissionPayload, photoUrl?: string | null, videoUrl?: string | null) => {
      const id = safeId("sub");
      if ((typeof navigator !== "undefined" && !navigator.onLine) || !auth.currentUser) {
        const next = enqueueOfflineItem({ id, kind: "submission", queuedAt: Date.now(), payload });
        setOfflineQueue(next);
        return { ok: true as const, id, queued: true };
      }
      try {
        await writeSubmissionDoc(id, payload, auth.currentUser, photoUrl, videoUrl);
        return { ok: true as const, id, queued: false };
      } catch (e) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const next = enqueueOfflineItem({ id, kind: "submission", queuedAt: Date.now(), payload });
          setOfflineQueue(next);
          return { ok: true as const, id, queued: true };
        }
        return { ok: false as const, error: (e as Error).message };
      }
    },
    [writeSubmissionDoc],
  );

  const pulseToCloud = useCallback(
    async (payload: QueuedPulsePayload) => {
      const id = safeId("pls");
      if ((typeof navigator !== "undefined" && !navigator.onLine) || !auth.currentUser) {
        const next = enqueueOfflineItem({ id, kind: "pulse", queuedAt: Date.now(), payload });
        setOfflineQueue(next);
        return { ok: true as const, id, queued: true };
      }
      try {
        await writePulseDoc(id, payload, auth.currentUser);
        return { ok: true as const, id, queued: false };
      } catch (e) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const next = enqueueOfflineItem({ id, kind: "pulse", queuedAt: Date.now(), payload });
          setOfflineQueue(next);
          return { ok: true as const, id, queued: true };
        }
        return { ok: false as const, error: (e as Error).message };
      }
    },
    [writePulseDoc],
  );

  const flushOfflineQueue = useCallback(async () => {
    const queue = readOfflineQueue();
    if (!queue.length || !auth.currentUser || (typeof navigator !== "undefined" && !navigator.onLine)) {
      return { synced: 0, remaining: queue.length };
    }
    setSyncingQueue(true);
    let synced = 0;
    try {
      for (const item of queue) {
        try {
          if (item.kind === "submission") await writeSubmissionDoc(item.id, item.payload, auth.currentUser);
          else await writePulseDoc(item.id, item.payload, auth.currentUser);
          const next = removeOfflineItem(item.id);
          setOfflineQueue(next);
          synced += 1;
        } catch {
          break;
        }
      }
    } finally {
      setSyncingQueue(false);
    }
    return { synced, remaining: readOfflineQueue().length };
  }, [writeSubmissionDoc, writePulseDoc]);

  useEffect(() => {
    if (isOnline && user && offlineQueue.length > 0 && !syncingQueue) {
      void flushOfflineQueue();
    }
  }, [isOnline, user, offlineQueue.length, syncingQueue, flushOfflineQueue]);

  const effectiveStatus: LiveStatus = demoMode ? "demo" : liveStatus;
  const visibleDemoSubs = useMemo(() => demoAllSubs.filter((s) => s.publicVisibility !== false), [demoAllSubs]);

  const value = useMemo<LiveDataContextValue>(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      clearAuthError,
      isAdmin,
      demoMode,
      setDemoMode,
      liteMode,
      setLiteMode,
      lang,
      setLang,
      liveStatus: effectiveStatus,
      liveError,
      submissions: demoMode ? visibleDemoSubs : liveSubs,
      allSubmissions: demoMode ? demoAllSubs : isAdmin && adminLiveSubs.length > 0 ? adminLiveSubs : liveSubs,
      pulses: demoMode ? demoPulses : livePulses,
      surveys: demoMode ? demoSurveys : liveSurveys,
      liveCount: liveSubs.length,
      offlineQueue,
      isOnline,
      syncingQueue,
      disputeAlert,
      dismissDisputeAlert,
      notificationsEnabled,
      toggleNotifications,
      signIn,
      signOut: signOutFn,
      submitToCloud,
      pulseToCloud,
      flushOfflineQueue,
      moderateSubmission,
      deleteSubmission,
    }),
    [
      user,
      authReady,
      authBusy,
      authError,
      clearAuthError,
      isAdmin,
      demoMode,
      setDemoMode,
      liteMode,
      setLiteMode,
      lang,
      setLang,
      effectiveStatus,
      liveError,
      visibleDemoSubs,
      demoAllSubs,
      adminLiveSubs,
      liveSubs,
      demoPulses,
      livePulses,
      demoSurveys,
      liveSurveys,
      offlineQueue,
      isOnline,
      syncingQueue,
      disputeAlert,
      dismissDisputeAlert,
      notificationsEnabled,
      toggleNotifications,
      signIn,
      signOutFn,
      submitToCloud,
      pulseToCloud,
      flushOfflineQueue,
      moderateSubmission,
      deleteSubmission,
    ],
  );

  return <LiveDataContext.Provider value={value}>{children}</LiveDataContext.Provider>;
}

export function useLiveData() {
  const ctx = useContext(LiveDataContext);
  if (!ctx) throw new Error("useLiveData must be used inside LiveDataProvider");
  return ctx;
}
