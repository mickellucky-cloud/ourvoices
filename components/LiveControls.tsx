"use client";

import Link from "next/link";
import { AlertTriangle, Bell, BellOff, CloudOff, FileText, FlaskConical, Globe, LogIn, LogOut, Radio, RefreshCw, ShieldAlert, ShieldCheck, WifiLow, X } from "lucide-react";
import { LANGUAGES, t, type LangCode } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useLiveData } from "./LiveDataProvider";
import { PWAInstallButton } from "./PWAInstall";

export function LiveStatusPill() {
  const { demoMode, liveStatus, liveCount, lang } = useLiveData();
  const labels = t(lang);

  if (demoMode) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-info/30 bg-info/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-200">
        <FlaskConical className="h-3 w-3" />
        {labels.demo}
      </span>
    );
  }
  if (liveStatus === "error") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-200">
        <CloudOff className="h-3 w-3" />
        Offline
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
      <span className="h-1.5 w-1.5 rounded-full bg-verified live-dot" />
      {liveStatus === "live" ? labels.live : "Syncing"}
      {liveStatus === "live" && liveCount > 0 ? <span className="font-mono text-[10px] text-muted-foreground">({liveCount})</span> : null}
    </span>
  );
}

export function ModeToggle() {
  const { demoMode, setDemoMode, lang } = useLiveData();
  const labels = t(lang);
  return (
    <div
      role="group"
      aria-label="Data mode"
      className="inline-flex shrink-0 rounded-md border border-border bg-muted p-0.5 text-[11px] font-medium"
    >
      <button
        type="button"
        onClick={() => setDemoMode(false)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm px-2.5 py-1 transition-colors",
          !demoMode ? "bg-verified/20 text-emerald-200" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Radio className="h-3 w-3" />
        {labels.live}
      </button>
      <button
        type="button"
        onClick={() => setDemoMode(true)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm px-2.5 py-1 transition-colors",
          demoMode ? "bg-info/20 text-sky-200" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <FlaskConical className="h-3 w-3" />
        {labels.demo}
      </button>
    </div>
  );
}

export function LanguageSwitcher() {
  const { lang, setLang } = useLiveData();
  return (
    <label className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-[11px] font-medium text-foreground">
      <Globe className="h-3 w-3 text-muted-foreground" />
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as LangCode)}
        aria-label="Select language"
        className="bg-transparent text-[11px] font-medium text-foreground outline-none"
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code} className="bg-popover text-foreground">
            {item.native}
          </option>
        ))}
      </select>
    </label>
  );
}

export function LiteModeToggle() {
  const { liteMode, setLiteMode, lang } = useLiveData();
  const labels = t(lang);
  return (
    <button
      type="button"
      onClick={() => setLiteMode(!liteMode)}
      aria-pressed={liteMode}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
        liteMode
          ? "border-info/40 bg-info/15 text-sky-200"
          : "border-border bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      <WifiLow className="h-3 w-3" />
      <span>{labels.liteMode}</span>
    </button>
  );
}

export function DisputeAlertToggle() {
  const { notificationsEnabled, toggleNotifications, lang } = useLiveData();
  const labels = t(lang);
  return (
    <button
      type="button"
      onClick={() => void toggleNotifications()}
      aria-pressed={notificationsEnabled}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
        notificationsEnabled
          ? "border-destructive/40 bg-destructive/15 text-rose-200"
          : "border-border bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      {notificationsEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
      <span className="hidden sm:inline">{notificationsEnabled ? labels.alertsOn : labels.alertsOff}</span>
    </button>
  );
}

export function OfflineQueueButton() {
  const { offlineQueue, isOnline, syncingQueue, user, signIn, flushOfflineQueue } = useLiveData();
  if (offlineQueue.length === 0 && isOnline) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        if (!user) await signIn();
        await flushOfflineQueue();
      }}
      disabled={syncingQueue || !isOnline}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
        !isOnline
          ? "border-warning/35 bg-warning/10 text-amber-200"
          : "border-info/35 bg-info/10 text-sky-200 hover:bg-info/20",
      )}
    >
      {syncingQueue ? <RefreshCw className="h-3 w-3 animate-spin" /> : !isOnline ? <CloudOff className="h-3 w-3" /> : <RefreshCw className="h-3 w-3" />}
      {!isOnline ? (offlineQueue.length > 0 ? `Offline · ${offlineQueue.length}` : "Offline") : `Sync ${offlineQueue.length}`}
    </button>
  );
}

export function AuthButton() {
  const { user, authReady, signIn, signOut } = useLiveData();
  if (!authReady) return null;
  if (user) {
    return (
      <button
        type="button"
        onClick={() => void signOut()}
        className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1.5 text-[11.5px] font-medium text-foreground hover:bg-accent xl:inline-flex"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-verified" />
        <span className="max-w-[92px] truncate">{user.displayName?.split(" ")[0] || "Account"}</span>
        <LogOut className="h-3 w-3 text-muted-foreground" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void signIn()}
      className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1.5 text-[11.5px] font-medium text-foreground hover:bg-accent xl:inline-flex"
    >
      <LogIn className="h-3 w-3" />
      Sign in
    </button>
  );
}

export function SecondaryNavLinks({ active }: { active?: "home" | "evidence" | "review" | "audit" | "admin" }) {
  const { lang } = useLiveData();
  const labels = t(lang);
  const cls = (id: string) =>
    cn(
      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors",
      active === id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
    );

  return (
    <div className="hidden items-center gap-1 lg:flex">
      <Link href="/evidence" className={cls("evidence")}>{labels.evidence}</Link>
      <Link href="/review" className={cls("review")}><ShieldAlert className="h-3.5 w-3.5" />{labels.review}</Link>
      <Link href="/audit" className={cls("audit")}><FileText className="h-3.5 w-3.5" />{labels.auditPdf}</Link>
      <Link href="/admin" className={cls("admin")}><ShieldCheck className="h-3.5 w-3.5" />{labels.admin}</Link>
    </div>
  );
}

export function UtilityBar() {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <LanguageSwitcher />
      <LiteModeToggle />
      <DisputeAlertToggle />
      <PWAInstallButton compact />
    </div>
  );
}

export function DisputeAlertToast() {
  const { disputeAlert, dismissDisputeAlert, lang } = useLiveData();
  const labels = t(lang);
  if (!disputeAlert) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 w-[min(92vw,372px)] rounded-lg border border-destructive/45 bg-card p-4 text-card-foreground shadow-2xl print:hidden"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-destructive/15 text-rose-300">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-rose-300">{labels.disputeAlertPrefix}</p>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-foreground">{disputeAlert.puName}</p>
          <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
            PU {disputeAlert.puCode} · {disputeAlert.stateName}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Link
              href="/review"
              onClick={dismissDisputeAlert}
              className="rounded-md bg-destructive px-3 py-1 text-[11.5px] font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90"
            >
              {labels.inspectPu}
            </Link>
            <button
              type="button"
              onClick={dismissDisputeAlert}
              className="cursor-pointer rounded-md border border-border bg-secondary px-3 py-1 text-[11.5px] font-medium text-secondary-foreground hover:bg-accent"
            >
              {labels.dismiss}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissDisputeAlert}
          aria-label="Close alert"
          className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function DemoModeBanner() {
  const { demoMode, setDemoMode, liveCount, liveStatus, liveError } = useLiveData();

  if (liveStatus === "error" && !demoMode) {
    return (
      <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-[11.5px] text-rose-100 print:hidden">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Live stream interrupted</strong>
            {liveError ? ` · ${liveError}` : ""}.
          </span>
          <button
            type="button"
            onClick={() => setDemoMode(true)}
            className="cursor-pointer font-semibold text-sky-200 underline-offset-4 hover:underline"
          >
            Preview Demo Data
          </button>
        </div>
      </div>
    );
  }

  if (!demoMode) return null;
  return (
    <div className="border-b border-info/25 bg-info/[0.08] px-4 py-1.5 text-[11.5px] text-sky-100 print:hidden">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <FlaskConical className="h-3.5 w-3.5 shrink-0 text-info" />
          <span>
            <strong className="text-sky-200">Demo preview</strong> · Synthetic data only · Live DB has{" "}
            <strong className="font-mono tabular-nums">{liveCount}</strong> submission{liveCount === 1 ? "" : "s"}.
          </span>
        </span>
        <button
          type="button"
          onClick={() => setDemoMode(false)}
          className="cursor-pointer font-semibold text-info underline-offset-4 hover:underline"
        >
          Switch to Live
        </button>
      </div>
    </div>
  );
}
