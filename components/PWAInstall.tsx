"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useLiveData } from "./LiveDataProvider";
import { t } from "@/lib/i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const host = window.location.hostname;
    const isDevHost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("ais-dev-") ||
      process.env.NODE_ENV !== "production";

    if (isDevHost) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.filter((k) => k.startsWith("werev-")).map((k) => caches.delete(k))))
          .catch(() => {});
      }
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // ignore registration failure in unsupported embedded contexts
    });
  }, []);
  return null;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent;
    setIsIOS(/iPhone|iPad|iPod/i.test(ua) && !("MSStream" in window));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIOSGuide(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") setDeferredPrompt(null);
      return;
    }
    if (isIOS) setShowIOSGuide(true);
  }, [deferredPrompt, isIOS]);

  const canShowButton = !isInstalled && (Boolean(deferredPrompt) || isIOS);
  return { canShowButton, install, showIOSGuide, setShowIOSGuide, isIOS };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { lang } = useLiveData();
  const labels = t(lang);
  const { canShowButton, install, showIOSGuide, setShowIOSGuide } = usePWAInstall();

  if (!canShowButton) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-verified/35 bg-verified/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-verified/20"
        title="Install weRev for faster offline Election-Day access"
      >
        <Download className="h-3 w-3" />
        {compact ? labels.installApp : labels.installApp}
      </button>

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
            <ol className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-slate-300">
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-300">1</span>
                <span>Tap the <Share className="inline h-3.5 w-3.5 text-sky-300" /> <strong>Share</strong> button in Safari.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-300">2</span>
                <span>Scroll down and select <strong>Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-300">3</span>
                <span>Tap <strong>Add</strong> for full-screen offline shell caching on Election Day.</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
