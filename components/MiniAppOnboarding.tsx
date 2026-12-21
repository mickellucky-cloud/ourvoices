"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion, type PanInfo } from "motion/react";
import {
  ArrowRight,
  Lock,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import onboardDemocracyImg from "../public/images/miniapp/onboard-democracy.jpg";
import onboardVerifyImg from "../public/images/miniapp/onboard-verify.jpg";
import onboardMovementImg from "../public/images/miniapp/onboard-movement.jpg";
import { clampOnboardingIndex, resolveOnboardingSwipeDirection } from "@/lib/miniapp-flow";
import { cn } from "@/lib/utils";
import { Emblem } from "./ui";

export interface MiniAppOnboardingProps {
  onComplete: () => void;
  liveCount: number;
  totalPollingUnits: number;
}

const SLIDE_COUNT = 4;
const SPRING = { type: "spring" as const, damping: 28, stiffness: 300, mass: 0.9 };

export function MiniAppOnboarding({
  onComplete,
  liveCount,
  totalPollingUnits,
}: MiniAppOnboardingProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  const goTo = useCallback(
    (next: number) => {
      const clamped = clampOnboardingIndex(next, SLIDE_COUNT);
      if (clamped === index) return;
      setDirection(clamped > index ? 1 : -1);
      setIndex(clamped);
    },
    [index],
  );

  const handleNext = useCallback(() => {
    if (index < SLIDE_COUNT - 1) goTo(index + 1);
    else onComplete();
  }, [index, goTo, onComplete]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft" && index > 0) goTo(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleNext, goTo, index]);

  const onDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const step = resolveOnboardingSwipeDirection(info.offset.x, info.velocity.x, index, SLIDE_COUNT);
    if (step !== 0) goTo(index + step);
  };

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? "18%" : "-18%",
      opacity: 0,
      scale: 0.98,
    }),
    center: {
      x: "0%",
      opacity: 1,
      scale: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? "-14%" : "14%",
      opacity: 0,
      scale: 0.98,
    }),
  };

  const formattedTotalPUs = totalPollingUnits > 0 ? totalPollingUnits.toLocaleString("en-NG") : "177,299";

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 0.985 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        data-slide={index}
        className="web3-mesh-void fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden text-slate-50"
      >
        {/* Infinite edge-to-edge texture & grid (no rectangular seam on wide viewports) */}
        <div aria-hidden="true" className="miniapp-grid pointer-events-none fixed inset-0 opacity-65" />
        <div aria-hidden="true" className="miniapp-grain pointer-events-none fixed inset-0" />

        {/* Full-bleed viewport artwork layer with smooth radial scrims */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`bg-${index}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 overflow-hidden"
          >
            {index === 0 && (
              <>
                <div className="absolute inset-x-0 bottom-0 h-[58%] sm:mx-auto sm:max-w-[680px]">
                  <Image
                    src={onboardDemocracyImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="100vw"
                    className="object-cover object-bottom opacity-95"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#04070d] via-[#04070d]/35 to-[#04070d]/90" />
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_38%,#04070d_92%)]" />
                </div>
                <div className="absolute left-1/2 top-10 h-64 w-64 -translate-x-1/2 rounded-full bg-[#00ff88]/18 blur-[80px]" />
                <div className="absolute -right-20 top-1/3 h-64 w-64 rounded-full bg-[#00f0ff]/14 blur-[90px]" />
              </>
            )}

            {index === 1 && (
              <>
                <div className="absolute left-1/2 top-[22%] h-72 w-72 -translate-x-1/2 rounded-full bg-[#00f0ff]/16 blur-[100px]" />
                <div className="absolute left-[22%] top-[42%] h-56 w-56 rounded-full bg-[#00ff88]/18 blur-[90px]" />
                <div className="absolute bottom-[18%] right-[16%] h-52 w-52 rounded-full bg-[#8a2be2]/14 blur-[90px]" />
              </>
            )}

            {index === 2 && (
              <>
                <div className="absolute inset-x-0 top-0 h-[66%] sm:mx-auto sm:max-w-[640px]">
                  <Image
                    src={onboardVerifyImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="100vw"
                    className="object-cover object-top opacity-95"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#04070d]/50 via-transparent to-[#04070d]" />
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_40%,#04070d_95%)]" />
                </div>
                <div className="absolute left-1/2 top-[26%] h-56 w-56 -translate-x-1/2 rounded-full bg-[#00ff88]/18 blur-[90px]" />
              </>
            )}

            {index === 3 && (
              <>
                <div className="absolute inset-x-0 top-0 h-[68%] sm:mx-auto sm:max-w-[680px]">
                  <Image
                    src={onboardMovementImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="100vw"
                    className="object-cover object-top opacity-95"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#04070d]/40 via-[#04070d]/15 to-[#04070d]" />
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_42%,#04070d_96%)]" />
                </div>
                <div className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-[#04070d] via-[#04070d]/95 to-transparent" />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Top bar: Skip */}
        <div className="relative z-20 mx-auto flex w-full max-w-[520px] shrink-0 items-center justify-between px-5 pb-1 pt-[max(14px,env(safe-area-inset-top))]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-200/90 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00ff88] live-dot" />
            0{index + 1} / 0{SLIDE_COUNT}
          </span>
          <button
            type="button"
            onClick={onComplete}
            className="cursor-pointer rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-[12.5px] font-semibold text-emerald-200 backdrop-blur-md transition-colors hover:border-[#00ff88]/40 hover:text-white active:scale-95"
          >
            Skip
          </button>
        </div>

        {/* Slide viewport (1:1 horizontal swipe gesture) */}
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col px-6 pb-[max(20px,env(safe-area-inset-bottom))]">
          <motion.div
            className="flex min-h-0 flex-1 flex-col justify-between"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.16}
            onDragEnd={onDragEnd}
          >
            <div className="relative min-h-0 flex-1">
              <AnimatePresence mode="popLayout" custom={direction} initial={false}>
                <motion.div
                  key={index}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={SPRING}
                  className="flex h-full min-h-0 w-full flex-col"
                >
                  {/* SLIDE 1 — Holographic Crest + Your Voice. Our Democracy. */}
                  {index === 0 && (
                    <div className="flex min-h-0 flex-1 flex-col items-center pt-5 text-center sm:pt-8">
                      <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", damping: 24, stiffness: 300 }}
                        className="relative flex h-22 w-22 items-center justify-center rounded-3xl border border-white/15 bg-[#09121e]/70 shadow-[0_0_50px_-8px_rgba(0,255,136,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-[1px] rounded-3xl bg-gradient-to-br from-[#00ff88]/50 via-transparent to-[#00f0ff]/45 opacity-80"
                        />
                        <div className="relative flex h-[calc(100%-2px)] w-[calc(100%-2px)] items-center justify-center rounded-[22px] bg-[#060d14]/95">
                          <Emblem size={48} />
                        </div>
                      </motion.div>

                      <p className="font-display mt-3.5 text-[23px] font-bold tracking-[-0.02em] text-white">
                        weRev Reporter
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-cyan-200/75">
                        Nigeria Election Intelligence
                      </p>

                      <h1 className="font-display mt-7 text-[36px] font-extrabold leading-[1.03] tracking-[-0.03em] text-white sm:text-[42px]">
                        Your Voice.
                        <br />
                        <span className="bg-gradient-to-r from-[#00ff88] via-[#4dffb0] to-[#00f0ff] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(0,255,136,0.3)]">
                          Our Democracy.
                        </span>
                      </h1>

                      <p className="mt-3.5 max-w-[320px] rounded-2xl border border-white/[0.08] bg-[#04070d]/55 px-4 py-2.5 text-[13.5px] leading-relaxed text-slate-200/90 backdrop-blur-md">
                        Submit verified polling-unit results, track live tallies, and follow real-time citizen sentiment across Nigeria.
                      </p>
                    </div>
                  )}

                  {/* SLIDE 2 — Conic-Gradient Floating Glass Phone */}
                  {index === 1 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between pb-1">
                      <div className="relative mx-auto flex min-h-0 w-full max-w-[306px] flex-1 items-center justify-center py-2">
                        {/* Outer rotating conic-gradient glowing border */}
                        <motion.div
                          initial={{ rotate: -8, y: 12, opacity: 0 }}
                          animate={{ rotate: -3.5, y: 0, opacity: 1 }}
                          transition={{ type: "spring", damping: 24, stiffness: 220 }}
                          className="relative w-full overflow-hidden rounded-[34px] p-[1.5px] shadow-[0_30px_90px_-18px_rgba(0,240,255,0.32),0_18px_50px_-20px_rgba(0,255,136,0.36)]"
                        >
                          <div
                            aria-hidden="true"
                            className="web3-conic-spin pointer-events-none absolute -inset-[55%] bg-[conic-gradient(from_0deg,transparent_0deg,#00ff88_75deg,#00f0ff_140deg,transparent_220deg,rgba(138,43,226,0.6)_290deg,transparent_360deg)] opacity-90"
                          />

                          {/* Inner obsidian glass device screen */}
                          <div className="relative overflow-hidden rounded-[32.5px] bg-[#070d16]/95 p-3.5 backdrop-blur-2xl">
                            {/* Diagonal glass specular reflection */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -left-10 -top-10 h-44 w-64 rotate-[-22deg] bg-gradient-to-b from-white/[0.11] to-transparent"
                            />

                            {/* Dynamic island */}
                            <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/15" />

                            {/* Phone header */}
                            <div className="relative flex items-center justify-between px-0.5">
                              <div className="flex items-center gap-2">
                                <Emblem size={24} />
                                <div className="leading-none">
                                  <p className="font-display text-[12px] font-bold text-white">weRev</p>
                                  <p className="text-[9.5px] text-slate-400">Live Desk</p>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#00ff88]/35 bg-[#00ff88]/10 px-2.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#6bffbe]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#00ff88] live-dot" />
                                LIVE
                              </span>
                            </div>

                            {/* Sentiment card with monospace KPI & animated SVG sparkline */}
                            <div className="relative mt-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
                              <div className="flex items-start justify-between">
                                <div>
                                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                                    Public Sentiment
                                  </p>
                                  <p className="font-mono mt-1 text-[27px] font-extrabold leading-none tabular-nums text-white drop-shadow-[0_0_16px_rgba(0,255,136,0.28)]">
                                    78<span className="text-[16px] text-cyan-300">%</span>
                                  </p>
                                  <p className="mt-1 flex items-center gap-1 font-mono text-[10px] font-bold text-[#00ff88]">
                                    <TrendingUp className="h-3 w-3" />
                                    +12.4%
                                  </p>
                                </div>
                                <svg viewBox="0 0 110 44" className="mt-2 h-11 w-[108px] overflow-visible">
                                  <defs>
                                    <linearGradient id="web3SparkFill" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.4" />
                                      <stop offset="100%" stopColor="#00ff88" stopOpacity="0" />
                                    </linearGradient>
                                    <linearGradient id="web3SparkLine" x1="0" y1="0" x2="1" y2="0">
                                      <stop offset="0%" stopColor="#00ff88" />
                                      <stop offset="100%" stopColor="#00f0ff" />
                                    </linearGradient>
                                  </defs>
                                  <path
                                    d="M0 36 L18 30 L34 33 L52 22 L70 25 L88 12 L110 6 L110 44 L0 44 Z"
                                    fill="url(#web3SparkFill)"
                                  />
                                  <motion.path
                                    d="M0 36 L18 30 L34 33 L52 22 L70 25 L88 12 L110 6"
                                    fill="none"
                                    stroke="url(#web3SparkLine)"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    initial={{ pathLength: 0 }}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                                  />
                                  <circle cx="110" cy="6" r="3.5" fill="#00f0ff" />
                                </svg>
                              </div>
                            </div>

                            {/* Live telemetry row */}
                            <div className="relative mt-2.5 grid grid-cols-2 gap-2">
                              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                                <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                                  INEC Units
                                </p>
                                <p className="font-mono mt-0.5 text-[16px] font-bold tabular-nums text-white">
                                  {formattedTotalPUs}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#00f0ff]/25 bg-[#00f0ff]/[0.06] px-3 py-2.5">
                                <p className="font-mono text-[9px] uppercase tracking-wider text-cyan-200/80">
                                  Streamed
                                </p>
                                <p className="font-mono mt-0.5 text-[16px] font-bold tabular-nums text-[#00f0ff]">
                                  {liveCount.toLocaleString("en-NG")}
                                </p>
                              </div>
                            </div>

                            {/* Forecast dual gradient bars */}
                            <div className="relative mt-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
                              <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                                Verification Split
                              </p>
                              <div className="mt-2 grid grid-cols-2 gap-3">
                                <div>
                                  <div className="flex items-center justify-between text-[10px] font-bold">
                                    <span className="text-white">Verified</span>
                                    <span className="font-mono text-[#00ff88]">52.3%</span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                    <div className="h-full w-[52.3%] rounded-full bg-gradient-to-r from-[#00ff88] to-[#00f0ff] shadow-[0_0_10px_rgba(0,255,136,0.6)]" />
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center justify-between text-[10px] font-bold">
                                    <span className="text-white">Pending</span>
                                    <span className="font-mono text-amber-300">47.7%</span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                    <div className="h-full w-[47.7%] rounded-full bg-gradient-to-r from-amber-500 to-rose-400" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </div>

                      <div className="shrink-0 pb-1 text-center">
                        <h1 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-white sm:text-[36px]">
                          Real-Time
                          <br />
                          <span className="bg-gradient-to-r from-[#00ff88] to-[#00f0ff] bg-clip-text text-transparent">
                            Political Intelligence
                          </span>
                        </h1>
                        <p className="mx-auto mt-2 max-w-[320px] text-[13.5px] leading-snug text-slate-300/90">
                          See ratings, verified tallies and election forecasts as they happen.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* SLIDE 3 — Anchored Shield + Glowing Hairline Triad */}
                  {index === 2 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-end pb-2 text-center">
                      <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="radar-ring pointer-events-none absolute inset-0 rounded-full border border-[#00f0ff]/45"
                        />
                        <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00ff88]/50 bg-[#071520]/85 text-[#00ff88] shadow-[0_0_38px_-6px_rgba(0,255,136,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl">
                          <ShieldCheck className="h-7 w-7" />
                        </span>
                      </div>

                      <h1 className="font-display text-[33px] font-extrabold leading-[1.05] tracking-[-0.03em] text-white sm:text-[38px]">
                        Verify &amp; Report
                        <br />
                        <span className="bg-gradient-to-r from-[#00ff88] to-[#00f0ff] bg-clip-text text-transparent">
                          with Confidence
                        </span>
                      </h1>
                      <p className="mx-auto mt-2.5 max-w-[330px] text-[13.5px] leading-relaxed text-slate-200/90">
                        Use your verified Telegram ID and evidence uploads to securely contribute. One verified citizen = one report.
                      </p>

                      <div className="mt-5 grid grid-cols-3 gap-2.5">
                        {(
                          [
                            { Icon: ShieldCheck, label: "Secure Identity", accent: "text-[#00ff88] border-[#00ff88]/40 shadow-[0_0_22px_-6px_rgba(0,255,136,0.55)]" },
                            { Icon: Scale, label: "Trusted Data", accent: "text-[#00f0ff] border-[#00f0ff]/40 shadow-[0_0_22px_-6px_rgba(0,240,255,0.5)]" },
                            { Icon: Lock, label: "Transparent Process", accent: "text-amber-300 border-amber-300/40 shadow-[0_0_22px_-6px_rgba(245,158,11,0.45)]" },
                          ] as const
                        ).map(({ Icon, label, accent }, idx) => (
                          <motion.div
                            key={label}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.08 + idx * 0.06, duration: 0.3 }}
                            className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#070d16]/70 px-2 py-3 backdrop-blur-lg"
                          >
                            <span
                              className={cn(
                                "flex h-11 w-11 items-center justify-center rounded-full border bg-[#04070d]/80",
                                accent,
                              )}
                            >
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="text-[11px] font-semibold leading-tight text-slate-200">
                              {label}
                            </span>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SLIDE 4 — Join the Movement + Iridescent Crest */}
                  {index === 3 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-end pb-2 text-center">
                      <div className="mb-3.5 flex items-center justify-center">
                        <span className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[#060d18]/75 px-4 py-1.5 shadow-[0_0_32px_-8px_rgba(0,255,136,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-xl">
                          <Emblem size={22} />
                          <span className="font-display text-[15px] font-bold tracking-tight text-white">weRev</span>
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00f0ff] live-dot" />
                        </span>
                      </div>

                      <h1 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-white sm:text-[37px]">
                        Join the Movement
                        <br />
                        for a{" "}
                        <span className="bg-gradient-to-r from-[#00ff88] via-[#4dffb0] to-[#00f0ff] bg-clip-text text-transparent">
                          Better Nigeria
                        </span>
                      </h1>
                      <p className="mx-auto mt-2.5 max-w-[320px] text-[13.5px] leading-relaxed text-slate-200/90">
                        Be part of a transparent, accountable and responsive democracy.
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls: Pagination Dots + Glowing Primary CTA */}
            <div className="shrink-0 pt-4">
              <div className="mb-3.5 flex items-center justify-center gap-2">
                {Array.from({ length: SLIDE_COUNT }).map((_, i) => {
                  const active = i === index;
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Go to slide ${i + 1}`}
                      onClick={() => goTo(i)}
                      className={cn(
                        "h-2 cursor-pointer rounded-full transition-all duration-300",
                        active
                          ? "w-7 bg-gradient-to-r from-[#00ff88] to-[#00f0ff] shadow-[0_0_16px_rgba(0,255,136,0.75)]"
                          : "w-2 bg-white/20 hover:bg-white/40",
                      )}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="miniapp-cta-sheen flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00ff88] via-[#10e87a] to-[#00f0ff] px-6 text-[16px] font-extrabold text-[#031411] shadow-[0_14px_36px_-8px_rgba(0,255,136,0.55),0_0_24px_-6px_rgba(0,240,255,0.4)] transition-transform hover:brightness-105 active:scale-[0.98]"
              >
                <span>
                  {index === 0 ? "Get Started" : index === 3 ? "Start" : "Next"}
                </span>
                <ArrowRight className="h-4.5 w-4.5 stroke-[2.5]" />
              </button>

              {index === 3 && (
                <div className="mt-3 flex items-center justify-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  <span>Powered by</span>
                  <span className="font-display text-[12px] font-bold normal-case tracking-tight text-white">weRev</span>
                  <Emblem size={14} />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
