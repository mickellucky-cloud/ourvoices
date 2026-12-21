"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  Bell,
  BellOff,
  Building2,
  Check,
  CloudOff,
  Download,
  FlaskConical,
  Globe,
  Landmark,
  LogIn,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  Search,
  Users,
  Vote,
  WifiLow,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { TierId } from "@/lib/data";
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

const HEADER_TIERS: { id: TierId; label: string; Icon: typeof Landmark }[] = [
  { id: "presidential", label: "Presidential", Icon: Landmark },
  { id: "governorship", label: "Governorship", Icon: Building2 },
  { id: "senate", label: "Senate", Icon: Users },
  { id: "reps", label: "House of Reps", Icon: Vote },
  { id: "assembly", label: "State Assembly", Icon: Building2 },
  { id: "councillorship", label: "Councillorship", Icon: Vote },
];

export function NewsroomHeader({
  active = "home",
  onInspectPU,
  showSearch = true,
  hideOnPrint = false,
  activeTier,
  onSelectTier,
}: {
  active?: NavActive;
  onInspectPU?: (puCode: string) => void;
  showSearch?: boolean;
  hideOnPrint?: boolean;
  activeTier?: TierId;
  onSelectTier?: (tier: TierId) => void;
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

  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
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
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#030a07]/88 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3.5 sm:h-16 sm:px-6">
          {/* Zone 1: Brand Lockup */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <Emblem size={30} />
            <span className="flex flex-col leading-tight">
              <span className="font-display text-[17px] font-extrabold tracking-[-0.02em] text-white">weRev</span>
              <span className="text-[9.5px] font-medium text-emerald-100/70 sm:text-[10.5px]">
                Nigeria Election Intelligence
              </span>
            </span>
          </Link>

          {/* Zone 2: Center Frosted Tier Capsule on Home Desktop, or Page Nav on subpages */}
          {onSelectTier ? (
            <div className="hidden min-w-0 items-center gap-1 rounded-full border border-white/12 bg-[#07140e]/90 p-1 shadow-[0_8px_32px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md lg:flex">
              <nav aria-label="Election tiers" className="flex items-center gap-0.5">
                {HEADER_TIERS.map(({ id, label, Icon }) => {
                  const isActive = activeTier === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTier(id)}
                      className={cn(
                        "relative flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium transition-colors",
                        isActive ? "text-white font-semibold" : "text-slate-300/80 hover:text-white",
                      )}
                    >
                      <Icon className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-[#10e87a]" : "text-slate-400")} />
                      <span>{label}</span>
                      {isActive && (
                        <motion.span
                          layoutId="portal-tier-underline"
                          transition={{ type: "spring", damping: 30, stiffness: 360 }}
                          className="absolute inset-x-3 -bottom-1 h-[2px] rounded-full bg-[#10e87a] shadow-[0_0_10px_rgba(16,232,122,0.85)]"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <span className="mx-1 h-4 w-px bg-white/12" aria-hidden="true" />

              <button
                type="button"
                onClick={() => handleMode(!demoMode)}
                title={demoMode ? "Click to return to Live Firestore" : `Streaming Live Firestore (${liveCount} submissions). Click to preview Demo.`}
                className={cn(
                  "flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-colors",
                  demoMode
                    ? "border-sky-400/45 bg-sky-400/15 text-sky-200 hover:bg-sky-400/20"
                    : liveStatus === "error"
                      ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
                      : "border-[#10e87a]/45 bg-[#10e87a]/15 text-[#2ee88d] hover:bg-[#10e87a]/20",
                )}
              >
                <Activity className="h-3.5 w-3.5 shrink-0" />
                <span>{demoMode ? "Demo" : liveStatus === "error" ? "Offline" : labels.live}</span>
              </button>
            </div>
          ) : (
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const isActive = active === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={cn(
                      "relative inline-flex h-16 shrink-0 items-center whitespace-nowrap px-3 text-[13px] font-medium transition-colors",
                      isActive ? "text-white font-semibold" : "text-slate-400 hover:text-white",
                    )}
                  >
                    {item.label}
                    {isActive && <span className="absolute inset-x-3 bottom-0 h-[2px] bg-[#10e87a]" />}
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Search Toggle + Primary Emerald CTA + Menu */}
          <div className="flex shrink-0 items-center gap-2">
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

            {showSearch && (
              <>
                <button
                  type="button"
                  onClick={() => setDesktopSearchOpen((v) => !v)}
                  className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-slate-300 transition-colors hover:border-[#10e87a]/45 hover:text-white md:inline-flex"
                  aria-label="Search polling unit code or LGA"
                  aria-expanded={desktopSearchOpen}
                >
                  {desktopSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-slate-300 transition-colors hover:text-white md:hidden"
                  aria-label="Toggle polling unit search"
                  aria-expanded={mobileSearchOpen}
                >
                  {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                </button>
              </>
            )}

            <Link
              href="/miniapp"
              className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#09cb6c] px-4 text-[12.5px] font-bold text-[#031a0f] shadow-[0_6px_24px_-6px_rgba(16,232,122,0.65)] transition-all hover:brightness-105 active:scale-[0.98] sm:inline-flex"
            >
              <span>Report Polling-Unit Results</span>
              <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-[#0b1d15] text-slate-200 transition-colors hover:border-[#10e87a]/45 hover:text-white"
                  aria-label="Open utilities and navigation menu"
                >
                  <Menu className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[265px] border-white/12 bg-[#07140e] text-slate-100">
                <DropdownMenuLabel>Navigate Portal</DropdownMenuLabel>
                {navItems.map((item) => (
                  <DropdownMenuItem key={item.id} asChild>
                    <Link href={item.href} className="flex w-full items-center justify-between">
                      <span className={cn(active === item.id && "font-semibold text-[#10e87a]")}>{item.label}</span>
                      {active === item.id && <Check className="h-3.5 w-3.5 text-[#10e87a]" />}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem asChild>
                  <Link href="/miniapp" className="flex w-full items-center justify-between text-[#2ee88d]">
                    <span>Citizen MiniApp Reporter</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="bg-white/10" />
                <DropdownMenuLabel>Data Source</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleMode(false)}>
                  <Radio className={cn("h-3.5 w-3.5", !demoMode ? "text-[#10e87a]" : "text-slate-400")} />
                  <span className="flex-1">Live Firestore</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">{liveCount}</span>
                  {!demoMode && <Check className="h-3.5 w-3.5 text-[#10e87a]" />}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleMode(true)}>
                  <FlaskConical className={cn("h-3.5 w-3.5", demoMode ? "text-sky-400" : "text-slate-400")} />
                  <span className="flex-1">Demo Preview</span>
                  {demoMode && <Check className="h-3.5 w-3.5 text-sky-400" />}
                </DropdownMenuItem>

                <DropdownMenuSeparator className="bg-white/10" />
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
                  <WifiLow className={cn("h-3.5 w-3.5", liteMode ? "text-sky-400" : "text-slate-400")} />
                  <span className="flex-1">{labels.liteMode}</span>
                  <span className="text-[11px] text-slate-400">{liteMode ? "On" : "Off"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void toggleNotifications()}>
                  {notificationsEnabled ? (
                    <Bell className="h-3.5 w-3.5 text-rose-400" />
                  ) : (
                    <BellOff className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span className="flex-1">Dispute Alerts</span>
                  <span className="text-[11px] text-slate-400">{notificationsEnabled ? "On" : "Off"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/#directory" className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Candidate Directory</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/audit" className="flex items-center gap-2">
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Export Audit PDF / CSV</span>
                  </Link>
                </DropdownMenuItem>
                {canInstallPWA && (
                  <DropdownMenuItem onClick={() => void installPWA()}>
                    <Download className="h-3.5 w-3.5 text-[#10e87a]" />
                    <span className="flex-1">{labels.installApp}</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator className="bg-white/10" />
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
                          ? "border-[#10e87a]/45 bg-[#10e87a]/15 text-white"
                          : "border-transparent text-slate-400 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      {item.native}
                    </button>
                  ))}
                </div>

                {authReady && (
                  <>
                    <DropdownMenuSeparator className="bg-white/10" />
                    {user ? (
                      <>
                        <DropdownMenuLabel className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] font-normal text-slate-400">{user.email}</span>
                        </DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                          <Link href="/admin/login">
                            <LogIn className="h-3.5 w-3.5 text-slate-400" />
                            <span className="flex-1">Switch Google account</span>
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void signOut()}>
                          <LogOut className="h-3.5 w-3.5 text-slate-400" />
                          <span className="min-w-0 flex-1 truncate">
                            Sign out ({user.displayName?.split(" ")[0] || user.email || "Account"})
                          </span>
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        <DropdownMenuItem onClick={() => void signIn()}>
                          <LogIn className="h-3.5 w-3.5 text-slate-400" />
                          <span className="flex-1">Sign in with Google</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href="/admin/login">
                            <LogIn className="h-3.5 w-3.5 text-[#10e87a]" />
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

        {/* Expandable Desktop Search Bar */}
        {showSearch && desktopSearchOpen && (
          <div className="hidden border-t border-white/10 bg-[#07140e]/95 px-6 py-2.5 md:block">
            <div className="mx-auto flex max-w-[640px] items-center gap-2">
              <PUSearchBar
                onInspectPU={(code) => {
                  setDesktopSearchOpen(false);
                  onInspectPU?.(code);
                }}
                placeholder="Search INEC polling unit code, name, or LGA (e.g. 24/08/01/001)..."
              />
            </div>
          </div>
        )}

        {/* Expandable Mobile Search Bar */}
        {showSearch && mobileSearchOpen && (
          <div className="border-t border-white/10 bg-[#07140e] px-3.5 py-2.5 md:hidden">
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

      {/* Conditional Demo Mode Banner */}
      {demoMode && (
        <div className="border-b border-sky-400/25 bg-sky-400/[0.08] px-3.5 py-1.5 text-[11.5px] text-sky-100 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span>
                <strong className="font-semibold text-sky-200">Demo preview</strong> · Synthetic sample reports across real INEC polling units · Live DB has{" "}
                <span className="font-mono font-semibold tabular-nums text-white">{liveCount}</span> submission{liveCount === 1 ? "" : "s"}.
              </span>
            </span>
            <button
              type="button"
              onClick={() => handleMode(false)}
              className="cursor-pointer whitespace-nowrap font-semibold text-sky-300 underline-offset-4 hover:underline"
            >
              Switch to Live
            </button>
          </div>
        </div>
      )}

      {/* Slim Firestore error ribbon */}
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

      {active === "home" && (
        <div className="broadcast-ticker relative overflow-hidden border-b border-white/[0.07] bg-[#040e0a]/90 backdrop-blur-md">
          <div className="broadcast-ticker-track items-center gap-8 py-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-300/90">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={dup === 1}>
                <span className="inline-flex items-center gap-2 text-[#6bf8ac]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10e87a] live-dot" />
                  <span>{demoMode ? "Demo Simulation Active" : "Citizen Verification Network Live"}</span>
                </span>
                <span className="text-white/20">•</span>
                <span>
                  <strong className="text-white">{liveCount.toLocaleString("en-NG")}</strong> submissions streamed
                </span>
                <span className="text-white/20">•</span>
                <span>
                  <strong className="text-amber-300">177,299</strong> INEC polling units indexed
                </span>
                <span className="text-white/20">•</span>
                <span>
                  Presidential &amp; NASS: <strong className="text-white">16 Jan 2027</strong>
                </span>
                <span className="text-white/20">•</span>
                <span>
                  Governorship: <strong className="text-white">6 Feb 2027</strong>
                </span>
                <span className="text-white/20">•</span>
                <span className="text-sky-300">Evidence-weighted consensus · SHA-256 verified</span>
                <span className="text-white/20">•</span>
              </div>
            ))}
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
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#07140e] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[15px] font-bold text-white">Install weRev on iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-slate-300">
              In Safari, tap <strong className="text-white">Share</strong>, select{" "}
              <strong className="text-white">Add to Home Screen</strong>, then confirm{" "}
              <strong className="text-white">Add</strong> for offline Election-Day access.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
