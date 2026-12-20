"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  CloudOff,
  Download,
  FilePlus2,
  FlaskConical,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Users,
  WifiLow,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { LANGUAGES, t, type LangCode } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useLiveData } from "./LiveDataProvider";
import { usePWAInstall } from "./PWAInstall";
import PUSearchBar from "./PUSearchBar";
import { Emblem } from "./ui";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type NavActive = "home" | "evidence" | "review" | "audit" | "admin";

export function NewsroomHeader({
  active = "home",
  onInspectPU,
  showSearch = true,
  hideOnPrint = false,
}: {
  active?: NavActive;
  onInspectPU?: (puCode: string) => void;
  showSearch?: boolean;
  hideOnPrint?: boolean;
}) {
  const {
    demoMode,
    setDemoMode,
    liveStatus,
    liveCount,
    liveError,
    lang,
    setLang,
    liteMode,
    setLiteMode,
    notificationsEnabled,
    toggleNotifications,
    offlineQueue,
    isOnline,
    syncingQueue,
    flushOfflineQueue,
    user,
    authReady,
    signIn,
    signOut,
  } = useLiveData();

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const { canShowButton: canInstallPWA, install: installPWA, showIOSGuide, setShowIOSGuide } = usePWAInstall();
  const labels = t(lang);

  const navItems: { id: NavActive; href: string; label: string }[] = [
    { id: "home", href: "/", label: "Results" },
    { id: "evidence", href: "/evidence", label: labels.evidence },
    { id: "review", href: "/review", label: labels.review },
    { id: "audit", href: "/audit", label: "Audit" },
    { id: "admin", href: "/admin", label: labels.admin },
  ];

  const handleMode = (demo: boolean) => {
    setDemoMode(demo);
    toast(demo ? "Switched to Demo preview" : "Switched to Live Firestore", {
      description: demo
        ? "Showing synthetic sample data locally (never written to Firestore)."
        : `Streaming real database (${liveCount} submission${liveCount === 1 ? "" : "s"}).`,
    });
  };

  return (
    <div className={cn(hideOnPrint && "print:hidden")}>
      <header className="sticky top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3.5 sm:px-6">
          {/* Left: Brand + quiet semantic live/demo indicator + nav */}
          <div className="flex min-w-0 items-center gap-4 lg:gap-6">
            <div className="flex shrink-0 items-center gap-2.5">
              <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                <Emblem size={26} />
                <span className="text-[15.5px] font-bold tracking-tight text-foreground">weRev</span>
              </Link>

              {/* Semantic status cue: Emerald = Live (NOT Rose!), Slate-Blue = Demo, Rose = Offline Error */}
              {demoMode ? (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-info/30 bg-info/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-200">
                  Demo
                </span>
              ) : liveStatus === "error" ? (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-200">
                  Offline
                </span>
              ) : (
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-emerald-300"
                  title={liveStatus === "live" ? `Live Firestore stream (${liveCount} submissions)` : "Syncing with Firestore"}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-verified live-dot" />
                  <span className="hidden sm:inline">{liveStatus === "live" ? labels.live : "Sync"}</span>
                </span>
              )}
            </div>

            {/* Single-line primary navigation */}
            <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 lg:flex">
              {navItems.map((item) => {
                const isActive = active === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={cn(
                      "relative inline-flex h-14 shrink-0 items-center whitespace-nowrap px-2.5 text-[13px] font-medium transition-colors",
                      isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                    {isActive && (
                      <span className="absolute inset-x-2.5 bottom-0 h-[2px] bg-info" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Compact PU Search + Offline badge (only when relevant) + Subtle Report link + Utilities menu */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {showSearch && (
              <>
                <div className="hidden w-[220px] md:block xl:w-[270px]">
                  <PUSearchBar onInspectPU={onInspectPU} placeholder="Search PU, code, LGA..." />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  aria-label="Toggle polling unit search"
                >
                  {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                </Button>
              </>
            )}

            {/* Offline queue pill shows only when offline or items are queued */}
            {(offlineQueue.length > 0 || !isOnline) && (
              <Button
                variant="outline"
                size="xs"
                disabled={syncingQueue || !isOnline}
                onClick={async () => {
                  if (!user) await signIn();
                  await flushOfflineQueue();
                  toast("Offline queue sync requested");
                }}
                className={cn(
                  "gap-1.5 border",
                  !isOnline
                    ? "border-warning/35 bg-warning/10 text-amber-200"
                    : "border-info/35 bg-info/10 text-sky-200",
                )}
              >
                {syncingQueue ? (
                  <RefreshCw className="h-3 w-3 animate-spin" />
                ) : !isOnline ? (
                  <CloudOff className="h-3 w-3" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                <span className="font-mono text-[11px] tabular-nums">
                  {!isOnline ? (offlineQueue.length ? `Offline · ${offlineQueue.length}` : "Offline") : `Sync ${offlineQueue.length}`}
                </span>
              </Button>
            )}

            {/* Subtle Report link — calm outline, results-first hierarchy */}
            <Button variant="outline" size="sm" asChild className="h-8 gap-1.5 px-2.5 text-[12px] text-foreground hover:border-foreground/30">
              <Link href="/miniapp">
                <FilePlus2 className="h-3.5 w-3.5 text-verified" />
                <span>Report</span>
              </Link>
            </Button>

            {/* Consolidated Utilities & Account Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 px-2 text-[12px] text-muted-foreground hover:text-foreground"
                  aria-label="Open utilities and navigation menu"
                >
                  <SlidersHorizontal className="hidden h-3.5 w-3.5 sm:block" />
                  <Menu className="h-4 w-4 sm:hidden" />
                  <span className="hidden sm:inline">Utilities</span>
                  <ChevronDown className="hidden h-3 w-3 opacity-70 sm:inline" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[260px]">
                {/* Mobile nav links consolidated cleanly here */}
                <div className="lg:hidden">
                  <DropdownMenuLabel>Navigate</DropdownMenuLabel>
                  {navItems.map((item) => (
                    <DropdownMenuItem key={item.id} asChild>
                      <Link href={item.href} className="flex w-full items-center justify-between">
                        <span className={cn(active === item.id && "font-semibold text-foreground")}>{item.label}</span>
                        {active === item.id && <Check className="h-3.5 w-3.5 text-info" />}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                </div>

                <DropdownMenuLabel>Data Source</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleMode(false)}>
                  <Radio className={cn("h-3.5 w-3.5", !demoMode ? "text-verified" : "text-muted-foreground")} />
                  <span className="flex-1">Live Firestore</span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{liveCount}</span>
                  {!demoMode && <Check className="h-3.5 w-3.5 text-verified" />}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleMode(true)}>
                  <FlaskConical className={cn("h-3.5 w-3.5", demoMode ? "text-info" : "text-muted-foreground")} />
                  <span className="flex-1">Demo Preview</span>
                  {demoMode && <Check className="h-3.5 w-3.5 text-info" />}
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <DropdownMenuLabel>Election-Day Controls</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => {
                    const next = !liteMode;
                    setLiteMode(next);
                    toast(next ? "Lite Mode enabled" : "Lite Mode disabled", {
                      description: next ? "Images and videos load only when tapped." : "Media previews load automatically.",
                    });
                  }}
                >
                  <WifiLow className={cn("h-3.5 w-3.5", liteMode ? "text-info" : "text-muted-foreground")} />
                  <span className="flex-1">{labels.liteMode}</span>
                  <span className="text-[11px] text-muted-foreground">{liteMode ? "On" : "Off"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void toggleNotifications()}>
                  {notificationsEnabled ? (
                    <Bell className="h-3.5 w-3.5 text-destructive" />
                  ) : (
                    <BellOff className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <span className="flex-1">Dispute Alerts</span>
                  <span className="text-[11px] text-muted-foreground">{notificationsEnabled ? "On" : "Off"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/#directory" className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="flex-1">Candidate Directory</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/audit" className="flex items-center gap-2">
                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="flex-1">Export Audit PDF / CSV</span>
                  </Link>
                </DropdownMenuItem>
                {canInstallPWA && (
                  <DropdownMenuItem onClick={() => void installPWA()}>
                    <Download className="h-3.5 w-3.5 text-verified" />
                    <span className="flex-1">{labels.installApp}</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuLabel className="flex items-center gap-1.5">
                  <Globe className="h-3 w-3" />
                  Language
                </DropdownMenuLabel>
                <div className="grid grid-cols-2 gap-1 px-1.5 pb-1.5">
                  {LANGUAGES.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setLang(item.code as LangCode);
                        toast(`Language: ${item.native}`);
                      }}
                      className={cn(
                        "cursor-pointer rounded-sm border px-2 py-1 text-left text-[11.5px] font-medium transition-colors",
                        lang === item.code
                          ? "border-info/45 bg-info/15 text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {item.native}
                    </button>
                  ))}
                </div>

                {authReady && (
                  <>
                    <DropdownMenuSeparator />
                    {user ? (
                      <>
                        <DropdownMenuLabel className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] font-normal text-muted-foreground">{user.email}</span>
                        </DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                          <Link href="/admin/login">
                            <LogIn className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="flex-1">Switch Google account</span>
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void signOut()}>
                          <LogOut className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="min-w-0 flex-1 truncate">
                            Sign out ({user.displayName?.split(" ")[0] || user.email || "Account"})
                          </span>
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        <DropdownMenuItem onClick={() => void signIn()}>
                          <LogIn className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="flex-1">Sign in with Google</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href="/admin/login">
                            <LogIn className="h-3.5 w-3.5 text-info" />
                            <span className="flex-1">Admin Login</span>
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Expandable mobile search bar (stays collapsed until tapped to keep header ≤15% height) */}
        {showSearch && mobileSearchOpen && (
          <div className="border-b border-border bg-card px-3.5 py-2.5 md:hidden">
            <PUSearchBar
              onInspectPU={(code) => {
                setMobileSearchOpen(false);
                onInspectPU?.(code);
              }}
              placeholder="Search PU code, name, LGA..."
            />
          </div>
        )}
      </header>

      {/* Slim conditional Demo Mode ribbon — Slate-Blue (Info), NEVER amber warning or rose error */}
      {demoMode && (
        <div className="border-b border-info/25 bg-info/[0.08] px-3.5 py-1.5 text-[11.5px] text-sky-100 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 shrink-0 text-info" />
              <span>
                <strong className="font-semibold text-sky-200">Demo preview</strong> · Synthetic sample reports across real INEC polling units · Live DB has{" "}
                <span className="font-mono font-semibold tabular-nums text-foreground">{liveCount}</span> submission{liveCount === 1 ? "" : "s"}.
              </span>
            </span>
            <button
              type="button"
              onClick={() => handleMode(false)}
              className="cursor-pointer whitespace-nowrap font-semibold text-info underline-offset-4 hover:underline"
            >
              Switch to Live
            </button>
          </div>
        </div>
      )}

      {/* Slim Firestore error ribbon (renders only on actual stream failure) */}
      {!demoMode && liveStatus === "error" && (
        <div className="border-b border-destructive/30 bg-destructive/10 px-3.5 py-1.5 text-[11.5px] text-rose-100 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Live stream interrupted</strong>
              {liveError ? ` · ${liveError}` : ""} — check connectivity or preview Demo data.
            </span>
            <button
              type="button"
              onClick={() => handleMode(true)}
              className="cursor-pointer whitespace-nowrap font-semibold text-sky-200 underline-offset-4 hover:underline"
            >
              Preview Demo
            </button>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install weRev on iOS"
        >
          <div
            className="w-full max-w-sm rounded-lg border border-border bg-card p-5 text-card-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[15px] font-bold text-foreground">Install weRev on iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
              In Safari, tap <strong className="text-foreground">Share</strong>, select{" "}
              <strong className="text-foreground">Add to Home Screen</strong>, then confirm{" "}
              <strong className="text-foreground">Add</strong> for offline Election-Day access.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
