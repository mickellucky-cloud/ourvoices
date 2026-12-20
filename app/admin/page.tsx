"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  FlaskConical,
  Gauge,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import type { StoredSubmission } from "@/lib/aggregate";
import { analyzeFraud, type FraudSeverity } from "@/lib/fraud";
import { cn } from "@/lib/utils";
import { useLiveData } from "@/components/LiveDataProvider";
import { NewsroomHeader } from "@/components/NewsroomHeader";
import { fmt } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AdminTab = "overview" | "queue" | "duplicates" | "anomalies" | "reporters";
type QueueFilter = "all" | "open" | "hidden" | "resolved";
type RowActionKind = "hide" | "restore" | "resolve" | "reopen" | "delete";

const QUEUE_SPRING = { type: "spring" as const, bounce: 0, duration: 0.34 };
const EXIT_SLIDE_X: Record<RowActionKind, number> = {
  hide: -44,
  restore: 36,
  resolve: 44,
  reopen: -32,
  delete: -64,
};

const SEV_BADGE: Record<FraudSeverity, string> = {
  high: "bg-destructive/20 text-rose-200 border border-destructive/45",
  medium: "bg-warning/18 text-amber-200 border border-warning/40",
  low: "bg-info/15 text-sky-200 border border-info/35",
};

/* Preserved moderator-attention pulse strictly on high-severity duplicate hash & anomaly badges */
const SEV_HIGH_PULSE = "ring-1 ring-rose-400/65 shadow-[0_0_14px_rgba(244,63,94,0.45)] motion-safe:animate-pulse";

function sevBadgeClass(severity: FraudSeverity, pulseHigh = false): string {
  return `${SEV_BADGE[severity]}${pulseHigh && severity === "high" ? " " + SEV_HIGH_PULSE : ""}`;
}

function fmtTime(ts: number): string {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(ts)) + " WAT"
    );
  } catch {
    return "";
  }
}

export default function AdminPage() {
  const {
    user,
    authReady,
    authBusy,
    authError,
    isAdmin,
    demoMode,
    setDemoMode,
    allSubmissions,
    signIn,
    signOut,
    moderateSubmission,
    deleteSubmission,
  } = useLiveData();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [filterText, setFilterText] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoredSubmission | null>(null);
  const [pendingActionById, setPendingActionById] = useState<Record<string, RowActionKind>>({});
  const [settlingActionById, setSettlingActionById] = useState<Record<string, { kind: RowActionKind; seq: number }>>({});
  const lastActionByIdRef = useRef<Record<string, RowActionKind>>({});
  const settleTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = settleTimerRef.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  const fraud = useMemo(() => analyzeFraud(allSubmissions), [allSubmissions]);

  const hiddenCount = useMemo(
    () => allSubmissions.filter((s) => s.publicVisibility === false).length,
    [allSubmissions],
  );
  const resolvedCount = useMemo(
    () => allSubmissions.filter((s) => s.resolvedStatus === "resolved_verified").length,
    [allSubmissions],
  );
  const openCount = useMemo(
    () => allSubmissions.filter((s) => s.publicVisibility !== false && (s.resolvedStatus ?? "open") === "open").length,
    [allSubmissions],
  );

  const q = filterText.trim().toLowerCase();
  const filteredSubs = useMemo(
    () =>
      allSubmissions.filter((s) => {
        const isHidden = s.publicVisibility === false;
        const status = s.resolvedStatus ?? "open";
        if (queueFilter === "hidden" && !isHidden) return false;
        if (queueFilter === "resolved" && (isHidden || status !== "resolved_verified")) return false;
        if (queueFilter === "open" && (isHidden || status !== "open")) return false;
        if (!q) return true;
        return (s.puId + " " + s.puName + " " + s.stateName + " " + s.citizenTag + " " + s.id)
          .toLowerCase()
          .includes(q);
      }),
    [allSubmissions, q, queueFilter],
  );

  const canModerate = demoMode || isAdmin;

  const scheduleSettleFeedback = (id: string, kind: RowActionKind) => {
    lastActionByIdRef.current[id] = kind;
    setSettlingActionById((prev) => ({
      ...prev,
      [id]: { kind, seq: (prev[id]?.seq ?? 0) + 1 },
    }));
    const existing = settleTimerRef.current[id];
    if (existing) clearTimeout(existing);
    settleTimerRef.current[id] = setTimeout(() => {
      setSettlingActionById((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 360);
  };

  const waitBriefFrame = () =>
    new Promise<void>((resolve) => setTimeout(resolve, 180));

  const runModeration = async (
    s: StoredSubmission,
    patch: Parameters<typeof moderateSubmission>[1],
    okMsg: string,
    actionKind?: RowActionKind,
  ) => {
    setBusyId(s.id);
    if (actionKind) {
      lastActionByIdRef.current[s.id] = actionKind;
      setPendingActionById((prev) => ({ ...prev, [s.id]: actionKind }));
    }
    const willLeaveFilteredView =
      !!actionKind &&
      queueFilter !== "all" &&
      ((queueFilter === "open" && (actionKind === "hide" || actionKind === "resolve")) ||
        (queueFilter === "hidden" && actionKind === "restore") ||
        (queueFilter === "resolved" && (actionKind === "reopen" || actionKind === "hide")));

    if (actionKind && !willLeaveFilteredView) {
      // Let the slide/fade-dip begin seamlessly right on click
      scheduleSettleFeedback(s.id, actionKind);
      await waitBriefFrame();
    }

    const res = await moderateSubmission(s.id, patch);
    setBusyId(null);
    setPendingActionById((prev) => {
      if (!prev[s.id]) return prev;
      const next = { ...prev };
      delete next[s.id];
      return next;
    });
    if (res.ok) {
      toast.success(demoMode ? `[Demo Sandbox] ${okMsg}` : okMsg);
    } else {
      setSettlingActionById((prev) => {
        if (!prev[s.id]) return prev;
        const next = { ...prev };
        delete next[s.id];
        return next;
      });
      toast.error(res.error);
    }
  };

  const runDelete = async (id: string) => {
    setBusyId(id);
    lastActionByIdRef.current[id] = "delete";
    setPendingActionById((prev) => ({ ...prev, [id]: "delete" }));
    setDeleteTarget(null);
    await waitBriefFrame();
    const res = await deleteSubmission(id);
    setBusyId(null);
    setPendingActionById((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (res.ok) {
      toast.success(demoMode ? "[Demo Sandbox] Report removed from local preview." : "Report permanently deleted from Firestore.");
    } else {
      toast.error(res.error);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-background text-foreground">
      <NewsroomHeader active="admin" showSearch={false} />

      <main className="mx-auto max-w-[1440px] space-y-6 px-3.5 py-5 sm:px-6 sm:py-7">
        {/* Header + Flat KPI strip */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="label-caps flex items-center gap-1.5 text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {demoMode ? "Demo moderation sandbox (local only)" : "Election integrity & anti-fraud console"}
            </p>
            <h1 className="mt-1 text-[24px] font-bold tracking-tight text-foreground sm:text-[28px]">
              Admin Moderation &amp; Anti-Fraud
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] text-muted-foreground">
              Detect duplicate SHA-256 media, over-voting &amp; turnout anomalies, burst/cross-state reporters, and moderate disputed or spam reports.
            </p>
          </div>

          <div className="grid grid-cols-2 divide-y divide-border rounded-md border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { label: "Total Flags", value: fraud.totalFlags, color: fraud.highCount > 0 ? "text-rose-300" : "text-foreground" },
              { label: "Duplicate Hashes", value: fraud.duplicates.length, color: "text-amber-300" },
              { label: "Anomalies", value: fraud.anomalies.length, color: "text-sky-300" },
              { label: "Hidden / Resolved", value: `${hiddenCount} / ${resolvedCount}`, color: "text-emerald-300" },
            ].map((k) => (
              <div key={k.label} className="px-4 py-2.5">
                <p className="label-caps">{k.label}</p>
                <p className={cn("mt-1 font-mono text-[20px] font-bold leading-none tabular-nums", k.color)}>{k.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Admin Session & Login Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5 text-[12.5px]">
            {isAdmin ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-verified" />
                <span className="truncate font-semibold text-foreground">
                  Admin signed in: <span className="font-mono text-emerald-300">{user?.email}</span>
                </span>
              </>
            ) : user ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-warning" />
                <span className="truncate text-amber-200">
                  Signed in as <span className="font-mono">{user.email}</span> (read-only · non-admin)
                </span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">
                  Not signed in to Admin Google session{demoMode ? " · viewing Demo Sandbox" : ""}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <>
                <Button variant="outline" size="xs" disabled={authBusy} onClick={() => void signIn({ adminHint: true })}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Switch Account
                </Button>
                <Button variant="ghost" size="xs" onClick={() => void signOut()}>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="xs"
                  disabled={authBusy}
                  onClick={async () => {
                    const u = await signIn({ adminHint: true });
                    if (u?.emailVerified && u.email === "lovethmykel@gmail.com") {
                      setDemoMode(false);
                      toast.success("Signed in as Admin");
                    } else if (u) {
                      toast.error(`Signed in as ${u.email}, which is not the authorized admin account.`);
                    }
                  }}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {authBusy ? "Signing in..." : user ? "Switch to Admin Account" : "Admin Sign in"}
                </Button>
                {user && (
                  <Button variant="ghost" size="xs" onClick={() => void signOut()}>
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </Button>
                )}
              </>
            )}
          </div>
        </section>

        {authError && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-[12.5px] text-rose-200">
            {authError}
          </div>
        )}

        {/* Access Gate Notice */}
        {!canModerate && (
          <section className="rounded-lg border border-warning/35 bg-warning/[0.07] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                  <Lock className="h-4 w-4 text-amber-300" />
                  Admin login required for live Firestore moderation
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-amber-100/90">
                  {authReady && user
                    ? `Your current Google session (${user.email}) does not match the authorized moderator account in firestore.rules.`
                    : "Sign in with the verified admin Google account to resolve disputes, restore or hide spam reports, and inspect full moderation queues."}{" "}
                  You can also explore all anti-fraud detectors safely in Demo Mode.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={authBusy}
                  onClick={async () => {
                    const u = await signIn({ adminHint: true });
                    if (u?.emailVerified && u.email === "lovethmykel@gmail.com") {
                      setDemoMode(false);
                      toast.success("Signed in as Admin");
                    } else if (u) {
                      toast.error(`Signed in as ${u.email}, which is not the authorized admin account.`);
                    }
                  }}
                >
                  <LogIn className="h-4 w-4" />
                  {authBusy ? "Opening Google..." : user ? "Switch to Admin Google Account" : "Sign in as Admin"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDemoMode(true)}>
                  <FlaskConical className="h-4 w-4 text-info" />
                  Try in Demo Mode
                </Button>
              </div>
            </div>
          </section>
        )}

        {/* Underline Tabs */}
        <div className="flex flex-wrap items-center gap-1 overflow-x-auto no-scrollbar border-b border-border">
          {(
            [
              ["overview", "Overview & Fraud", fraud.totalFlags, ShieldAlert],
              ["queue", "Moderation Queue", allSubmissions.length, CheckCircle2],
              ["duplicates", "Duplicate Hashes", fraud.duplicates.length, Fingerprint],
              ["anomalies", "Anomalies", fraud.anomalies.length, AlertTriangle],
              ["reporters", "Reporters & Rates", fraud.suspiciousReporters.length, Gauge],
            ] as const
          ).map(([id, label, count, Icon]) => {
            const on = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors",
                  on ? "border-info text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
                <span className="font-mono text-[11.5px] tabular-nums text-muted-foreground">{count}</span>
              </button>
            );
          })}
        </div>

        {/* OVERVIEW */}
        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-lg border border-border bg-card p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                <Fingerprint className="h-4 w-4 text-amber-300" />
                Duplicate SHA-256 Media Alerts ({fraud.duplicates.length})
              </h2>
              {fraud.duplicates.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-muted-foreground">No duplicate photo or video SHA-256 hashes detected.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {fraud.duplicates.slice(0, 4).map((d) => (
                    <div key={d.mediaKind + d.hash} className="rounded-md border border-destructive/30 bg-destructive/[0.06] p-3 text-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] text-rose-200">{d.hash.slice(0, 18)}…</span>
                        <span className={cn("rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase", sevBadgeClass(d.severity, true))}>
                          {d.severity}
                        </span>
                      </div>
                      <p className="mt-1.5 text-foreground/90">{d.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-border bg-card p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                <AlertTriangle className="h-4 w-4 text-sky-300" />
                Over-Voting &amp; Turnout Anomalies ({fraud.anomalies.length})
              </h2>
              {fraud.anomalies.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-muted-foreground">No statistical anomalies flagged.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {fraud.anomalies.slice(0, 4).map((a, i) => (
                    <div key={a.submissionId + a.kind + i} className="rounded-md border border-warning/30 bg-warning/[0.06] p-3 text-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-foreground">{a.puCode} · {a.stateName}</span>
                        <span className={cn("rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase", sevBadgeClass(a.severity, true))}>
                          {a.kind.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-foreground/90">{a.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-border bg-card p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                <UserX className="h-4 w-4 text-rose-300" />
                Suspicious Reporter Flags ({fraud.suspiciousReporters.length})
              </h2>
              {fraud.suspiciousReporters.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-muted-foreground">No rapid burst submissions or cross-state jumps detected.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {fraud.suspiciousReporters.map((r) => (
                    <div key={r.reporterKey} className="rounded-md border border-destructive/30 bg-destructive/[0.06] p-3 text-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-foreground">{r.reporterKey.slice(0, 20)}</span>
                        <span className={cn("rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase", SEV_BADGE[r.severity])}>
                          {r.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-foreground/90">{r.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-border bg-card p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                <Activity className="h-4 w-4 text-verified" />
                Per-State Submission Velocity
              </h2>
              {fraud.stateRates.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-muted-foreground">No state submissions recorded yet.</p>
              ) : (
                <div className="mt-3 overflow-hidden rounded-md border border-border">
                  <Table className="text-[12px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>State</TableHead>
                        <TableHead className="text-right">Last Hour</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Hidden</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fraud.stateRates.slice(0, 8).map((st) => (
                        <TableRow key={st.stateCode}>
                          <TableCell className="py-2 font-medium text-foreground">{st.stateName}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{st.lastHour}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums text-muted-foreground">{st.total}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums text-amber-300">{st.hidden}</TableCell>
                          <TableCell className="py-2 text-right">
                            <Badge variant={st.flagged ? "destructive" : "verified"}>
                              {st.flagged ? "Spike" : "Normal"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* DUPLICATES TAB */}
        {tab === "duplicates" && (
          <section className="space-y-3">
            {fraud.duplicates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-card/50 p-10 text-center text-[13px] text-muted-foreground">
                No duplicate photo or video SHA-256 hashes detected.
              </div>
            ) : (
              fraud.duplicates.map((d) => (
                <article key={d.mediaKind + d.hash} className="rounded-lg border border-destructive/35 bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all font-mono text-[11.5px] font-semibold text-rose-200">
                      {d.mediaKind.toUpperCase()} SHA-256: {d.hash}
                    </span>
                    <span className={cn("rounded-sm px-2 py-0.5 text-[10.5px] font-bold uppercase", sevBadgeClass(d.severity, true))}>
                      {d.severity}
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-foreground">{d.summary}</p>
                  <p className="mt-1.5 font-mono text-[11px] text-muted-foreground">
                    Submissions: {d.submissionIds.join(", ")} · Reporters: {d.reporters.join(", ")}
                  </p>
                </article>
              ))
            )}
          </section>
        )}

        {/* ANOMALIES TAB */}
        {tab === "anomalies" && (
          <section className="space-y-3">
            {fraud.anomalies.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-card/50 p-10 text-center text-[13px] text-muted-foreground">
                No statistical voting anomalies detected.
              </div>
            ) : (
              fraud.anomalies.map((a, i) => (
                <article key={a.submissionId + a.kind + i} className="rounded-lg border border-warning/35 bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-bold text-foreground">
                      {a.puName}{" "}
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        ({a.puCode} · {a.stateName})
                      </span>
                    </span>
                    <span className={cn("rounded-sm px-2 py-0.5 text-[10.5px] font-bold uppercase", sevBadgeClass(a.severity, true))}>
                      {a.kind.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-amber-100/90">{a.detail}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    ID: {a.submissionId} · Reporter: {a.citizenTag}
                  </p>
                </article>
              ))
            )}
          </section>
        )}

        {/* REPORTERS & RATES TAB */}
        {tab === "reporters" && (
          <div className="space-y-5">
            <section className="space-y-3">
              <h2 className="text-[15.5px] font-bold text-foreground">Flagged Reporters ({fraud.suspiciousReporters.length})</h2>
              {fraud.suspiciousReporters.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-card/50 p-8 text-center text-[13px] text-muted-foreground">
                  No suspicious burst or cross-state accounts flagged.
                </div>
              ) : (
                fraud.suspiciousReporters.map((r) => (
                  <article key={r.reporterKey} className="rounded-lg border border-destructive/35 bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[13px] font-bold text-foreground">{r.reporterKey}</span>
                      <span className={cn("rounded-sm px-2 py-0.5 text-[10.5px] font-bold uppercase", SEV_BADGE[r.severity])}>
                        {r.severity}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-rose-100">{r.reason}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      {r.submissionCount} reports · Max 10m burst: {r.burstCount10m} · States: {r.states.join(", ")}
                    </p>
                  </article>
                ))
              )}
            </section>

            <section className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="border-b border-border px-5 py-3.5">
                <h2 className="text-[15px] font-bold text-foreground">Per-State Rate Limit Monitor</h2>
              </div>
              <Table className="text-[12.5px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>State</TableHead>
                    <TableHead className="text-right">Last 60m</TableHead>
                    <TableHead className="text-right">Total Reports</TableHead>
                    <TableHead className="text-right">Hidden Spam</TableHead>
                    <TableHead className="text-right">Alert</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fraud.stateRates.map((st) => (
                    <TableRow key={st.stateCode}>
                      <TableCell className="font-medium text-foreground">{st.stateName}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{st.lastHour}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-muted-foreground">{st.total}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-amber-300">{st.hidden}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant={st.flagged ? "destructive" : "verified"}>
                          {st.flagged ? "Rate Spike" : "OK"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          </div>
        )}

        {/* MODERATION QUEUE TAB */}
        {tab === "queue" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <Input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter by PU code, name, state, reporter, or ID..."
                  className="max-w-md"
                />
                <div className="inline-flex items-center rounded-md border border-border bg-card p-0.5 text-[11.5px]">
                  {(
                    [
                      ["all", "All", allSubmissions.length],
                      ["open", "Open", openCount],
                      ["hidden", "Hidden", hiddenCount],
                      ["resolved", "Resolved", resolvedCount],
                    ] as const
                  ).map(([id, label, count]) => {
                    const activeFilter = queueFilter === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setQueueFilter(id)}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-sm px-2.5 py-1 font-semibold transition-colors",
                          activeFilter
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span>{label}</span>
                        <span className="font-mono text-[10.5px] tabular-nums opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                Showing {filteredSubs.length} of {allSubmissions.length}
              </span>
            </div>

            {filteredSubs.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={QUEUE_SPRING}
                className="rounded-lg border border-dashed border-border bg-card/50 p-10 text-center text-[13px] text-muted-foreground"
              >
                No submissions match this filter.
              </motion.div>
            ) : (
              <div className="relative flex flex-col gap-3 overflow-x-clip">
                <AnimatePresence initial={false} mode="popLayout">
                  {filteredSubs.map((s) => {
                    const isHidden = s.publicVisibility === false;
                    const status = s.resolvedStatus ?? "open";
                    const noteVal = noteDrafts[s.id] ?? s.adminNote ?? "";
                    const busy = busyId === s.id;
                    const pendingKind = pendingActionById[s.id];
                    const settling = settlingActionById[s.id];
                    const exitKind: RowActionKind = lastActionByIdRef.current[s.id] ?? "delete";
                    const isPendingSlide = pendingKind === "delete";
                    const settleX = settling ? (EXIT_SLIDE_X[settling.kind] > 0 ? 18 : -18) : 0;

                    return (
                      <motion.article
                        key={s.id}
                        layout="position"
                        initial={{ opacity: 0, y: 8, scale: 0.99 }}
                        animate={{
                          opacity: isPendingSlide ? 0.3 : settling ? 0.35 : 1,
                          x: isPendingSlide ? -32 : settleX,
                          scale: isPendingSlide ? 0.98 : settling ? 0.992 : 1,
                          y: 0,
                        }}
                        exit={{
                          opacity: 0,
                          x: EXIT_SLIDE_X[exitKind],
                          scale: 0.97,
                          transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] },
                        }}
                        transition={QUEUE_SPRING}
                        className={cn(
                          "rounded-lg border bg-card p-4 transition-colors will-change-transform",
                          isHidden || pendingKind === "hide" || settling?.kind === "hide"
                            ? "border-destructive/45 bg-destructive/[0.03]"
                            : status === "resolved_verified" || pendingKind === "resolve" || settling?.kind === "resolve"
                              ? "border-verified/40 bg-verified/[0.03]"
                              : "border-border",
                          pendingKind === "delete" && "border-destructive/55 bg-destructive/[0.06]",
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                              <Badge variant={isHidden ? "destructive" : "verified"}>
                                {isHidden ? "Hidden Spam" : "Public"}
                              </Badge>
                              <span className="uppercase tracking-wider text-muted-foreground">
                                {status.replace(/_/g, " ")}
                              </span>
                              {s.ocrMismatch && <Badge variant="pending">OCR ≠</Badge>}
                            </div>
                            <h3 className="mt-1.5 text-[14.5px] font-bold text-foreground">{s.puName}</h3>
                            <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                              {s.puId} · {s.stateName} · {s.citizenTag} · {fmtTime(s.createdAt)} · Valid {fmt(s.valid)} / Accred {fmt(s.accredited)}
                            </p>
                            {s.photoHash && (
                              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                                SHA-256: {s.photoHash.slice(0, 28)}…
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={!canModerate || busy}
                              onClick={() =>
                                void runModeration(
                                  s,
                                  { publicVisibility: isHidden, resolvedStatus: isHidden ? "open" : "dismissed_spam" },
                                  isHidden ? `Restored ${s.id} to public view.` : `Hidden ${s.id} from public dashboards.`,
                                  isHidden ? "restore" : "hide",
                                )
                              }
                            >
                              {isHidden ? <Eye className="h-3.5 w-3.5 text-verified" /> : <EyeOff className="h-3.5 w-3.5 text-warning" />}
                              {isHidden ? "Restore" : "Hide Spam"}
                            </Button>

                            <Button
                              variant="outline"
                              size="xs"
                              disabled={!canModerate || busy}
                              onClick={() =>
                                void runModeration(
                                  s,
                                  { resolvedStatus: status === "resolved_verified" ? "open" : "resolved_verified", publicVisibility: true },
                                  status === "resolved_verified" ? `Reopened ${s.id}.` : `Marked ${s.id} resolved & verified.`,
                                  status === "resolved_verified" ? "reopen" : "resolve",
                                )
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-verified" />
                              {status === "resolved_verified" ? "Reopen" : "Resolve"}
                            </Button>

                            <Button
                              variant="destructive"
                              size="xs"
                              disabled={!canModerate || busy}
                              onClick={() => setDeleteTarget(s)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Input
                            value={noteVal}
                            onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            placeholder="Optional moderator note (max 280 chars)..."
                            maxLength={280}
                            disabled={!canModerate}
                            className="h-8 min-w-[220px] flex-1 text-[12px]"
                          />
                          <Button
                            variant="secondary"
                            size="xs"
                            disabled={!canModerate || busy}
                            onClick={() => void runModeration(s, { adminNote: noteVal.trim() || null }, `Saved moderator note on ${s.id}.`)}
                          >
                            Save Note
                          </Button>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Accessible shadcn/ui destructive confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete submission permanently?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `This will remove report ${deleteTarget.id} for ${deleteTarget.puName} (${deleteTarget.puId})${demoMode ? " from your local Demo sandbox." : " permanently from Firestore."}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={!deleteTarget || busyId === deleteTarget.id}
              onClick={() => deleteTarget && void runDelete(deleteTarget.id)}
            >
              Confirm Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    </MotionConfig>
  );
}
