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
      scale: 0.985,
    }),
    center: {
      x: "0%",
      opacity: 1,
      scale: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? "-14%" : "14%",
      opacity: 0,
      scale: 0.985,
    }),
  };

  const formattedTotalPUs = totalPollingUnits > 0 ? totalPollingUnits.toLocaleString("en-NG") : "177,299";

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        data-slide={index}
        className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#030a07] text-slate-50"
      >
        {/* Full-bleed edge-to-edge background layer per slide */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`bg-${index}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 mx-auto max-w-[520px] overflow-hidden"
          >
            {index === 0 && (
              <>
                <div className="absolute inset-x-0 bottom-0 h-[56%]">
                  <Image
                    src={onboardDemocracyImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="(max-width: 520px) 100vw, 520px"
                    className="object-cover object-bottom"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#030a07] via-[#030a07]/35 to-[#030a07]/85" />
                </div>
                <div className="absolute -right-12 top-16 h-64 w-64 rounded-full bg-[#10e87a]/22 blur-3xl" />
                <div className="absolute -left-16 bottom-24 h-56 w-56 rounded-full bg-[#08cb6c]/16 blur-3xl" />
              </>
            )}

            {index === 1 && (
              <>
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_55%_28%,rgba(16,232,122,0.18),transparent_65%),radial-gradient(ellipse_60%_45%_at_20%_80%,rgba(45,212,191,0.1),transparent_60%)]" />
                <div className="miniapp-grid absolute inset-0 opacity-60" />
              </>
            )}

            {index === 2 && (
              <>
                <div className="absolute inset-x-0 top-0 h-[62%]">
                  <Image
                    src={onboardVerifyImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="(max-width: 520px) 100vw, 520px"
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#030a07]/55 via-transparent to-[#030a07]" />
                </div>
                <div className="absolute left-1/2 top-10 h-44 w-44 -translate-x-1/2 rounded-full bg-[#10e87a]/22 blur-3xl" />
              </>
            )}

            {index === 3 && (
              <>
                <div className="absolute inset-x-0 top-0 h-[66%]">
                  <Image
                    src={onboardMovementImg}
                    alt=""
                    fill
                    priority
                    quality={95}
                    placeholder="blur"
                    sizes="(max-width: 520px) 100vw, 520px"
                    className="object-cover object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-[#030a07]/40 via-transparent to-[#030a07]" />
                </div>
                <div className="absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-[#030a07] via-[#030a07]/95 to-transparent" />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Top bar: Skip */}
        <div className="relative z-20 mx-auto flex w-full max-w-[520px] shrink-0 items-center justify-end px-5 pb-1 pt-[max(14px,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onComplete}
            className="cursor-pointer rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold text-[#6bf8ac] transition-colors hover:bg-white/5 hover:text-white active:scale-95"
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
                  {/* SLIDE 1 — Your Voice. Our Democracy. */}
                  {index === 0 && (
                    <div className="flex min-h-0 flex-1 flex-col items-center pt-5 text-center sm:pt-8">
                      <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", damping: 24, stiffness: 300 }}
                        className="relative"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 scale-150 rounded-full bg-[#10e87a]/30 blur-2xl"
                        />
                        <Emblem size={62} />
                      </motion.div>

                      <p className="font-display mt-3 text-[24px] font-bold tracking-[-0.02em] text-white">
                        weRev Reporter
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-medium text-emerald-100/80">
                        Nigeria Election Intelligence
                      </p>

                      <h1 className="font-display mt-7 text-[36px] font-extrabold leading-[1.04] tracking-[-0.03em] text-white sm:text-[42px]">
                        Your Voice.
                        <br />
                        <span className="text-[#10e87a] drop-shadow-[0_0_24px_rgba(16,232,122,0.35)]">
                          Our Democracy.
                        </span>
                      </h1>

                      <p className="mt-3.5 max-w-[320px] text-[14px] leading-relaxed text-slate-200/90">
                        Rate politicians, track performance and follow real-time citizen sentiment across Nigeria.
                      </p>
                    </div>
                  )}

                  {/* SLIDE 2 — Real-Time Political Intelligence (3D tilted phone) */}
                  {index === 1 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between pb-1">
                      <div className="relative mx-auto flex min-h-0 w-full max-w-[300px] flex-1 items-center justify-center py-2">
                        <motion.div
                          initial={{ rotate: -8, y: 12, opacity: 0 }}
                          animate={{ rotate: -4, y: 0, opacity: 1 }}
                          transition={{ type: "spring", damping: 24, stiffness: 220 }}
                          className="w-full rounded-[34px] border-[2px] border-white/20 bg-gradient-to-b from-[#0b1f17] via-[#06130e] to-[#030a07] p-3.5 shadow-[0_28px_80px_-20px_rgba(16,232,122,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]"
                        >
                          {/* Subtle notch */}
                          <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/15" />

                          {/* Phone app header */}
                          <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                              <Emblem size={24} />
                              <div className="leading-none">
                                <p className="font-display text-[12px] font-bold text-white">weRev</p>
                                <p className="text-[9.5px] text-slate-400">Reporter</p>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#10e87a]/45 bg-[#10e87a]/15 px-2.5 py-0.5 text-[9.5px] font-semibold text-[#6bf8ac]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#10e87a] live-dot" />
                              Live Results
                            </span>
                          </div>

                          {/* Public Sentiment glowing area card */}
                          <div className="mt-3 rounded-2xl border border-white/10 bg-black/40 p-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="text-[10px] font-medium text-slate-300">Public Sentiment</p>
                                <p className="font-display mt-0.5 text-[28px] font-extrabold leading-none tabular-nums text-white">
                                  78<span className="text-[18px] text-slate-300">%</span>
                                </p>
                                <p className="mt-1 flex items-center gap-1 font-mono text-[10px] font-bold text-[#10e87a]">
                                  <TrendingUp className="h-3 w-3" />
                                  +12%
                                </p>
                              </div>
                              <svg viewBox="0 0 110 44" className="mt-2 h-11 w-[108px] overflow-visible">
                                <defs>
                                  <linearGradient id="onboardSparkFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10e87a" stopOpacity="0.45" />
                                    <stop offset="100%" stopColor="#10e87a" stopOpacity="0" />
                                  </linearGradient>
                                </defs>
                                <path
                                  d="M0 36 L18 30 L34 33 L52 22 L70 25 L88 12 L110 6 L110 44 L0 44 Z"
                                  fill="url(#onboardSparkFill)"
                                />
                                <motion.path
                                  d="M0 36 L18 30 L34 33 L52 22 L70 25 L88 12 L110 6"
                                  fill="none"
                                  stroke="#10e87a"
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  initial={{ pathLength: 0 }}
                                  animate={{ pathLength: 1 }}
                                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                                />
                                <circle cx="110" cy="6" r="3.5" fill="#6bf8ac" />
                              </svg>
                            </div>
                          </div>

                          {/* Live Units Monitored */}
                          <div className="mt-2.5 flex items-center justify-between rounded-2xl border border-white/10 bg-black/40 px-3 py-2.5">
                            <div>
                              <p className="text-[9.5px] font-medium text-slate-400">INEC Units Monitored</p>
                              <p className="font-display text-[19px] font-extrabold leading-tight tabular-nums text-white">
                                {formattedTotalPUs}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[9.5px] text-slate-400">Live Reports</p>
                              <p className="font-mono text-[14px] font-bold tabular-nums text-[#6bf8ac]">
                                {liveCount.toLocaleString("en-NG")}
                              </p>
                            </div>
                          </div>

                          {/* Election Forecast Bars */}
                          <div className="mt-2.5 rounded-2xl border border-white/10 bg-black/40 p-3">
                            <p className="text-[10px] font-medium text-slate-300">Election Forecast</p>
                            <div className="mt-2 grid grid-cols-2 gap-3">
                              <div>
                                <div className="flex items-center justify-between text-[10px] font-bold">
                                  <span className="text-white">Verified</span>
                                  <span className="font-mono text-sky-300">52.3%</span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                  <div className="h-full w-[52.3%] rounded-full bg-gradient-to-r from-sky-500 to-cyan-300" />
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center justify-between text-[10px] font-bold">
                                  <span className="text-white">Pending</span>
                                  <span className="font-mono text-rose-300">47.7%</span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                  <div className="h-full w-[47.7%] rounded-full bg-gradient-to-r from-rose-500 to-amber-400" />
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </div>

                      <div className="shrink-0 pb-1 text-center">
                        <h1 className="font-display text-[32px] font-extrabold leading-[1.06] tracking-[-0.03em] text-white sm:text-[36px]">
                          Real-Time
                          <br />
                          <span className="text-[#10e87a]">Political Intelligence</span>
                        </h1>
                        <p className="mx-auto mt-2.5 max-w-[320px] text-[13.5px] leading-snug text-slate-300/90">
                          See ratings, verified tallies and election forecasts as they happen.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* SLIDE 3 — Verify & Report with Confidence */}
                  {index === 2 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-end pb-2 text-center">
                      <div className="mx-auto mb-auto mt-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#10e87a]/55 bg-[#10e87a]/15 text-[#6bf8ac] shadow-[0_0_36px_rgba(16,232,122,0.45)] backdrop-blur-md">
                        <ShieldCheck className="h-8 w-8" />
                      </div>

                      <h1 className="font-display text-[33px] font-extrabold leading-[1.06] tracking-[-0.03em] text-white sm:text-[38px]">
                        Verify &amp; Report
                        <br />
                        <span className="text-[#10e87a]">with Confidence</span>
                      </h1>
                      <p className="mx-auto mt-2.5 max-w-[330px] text-[13.5px] leading-relaxed text-slate-200/90">
                        Use your verified Telegram ID and evidence uploads to securely contribute. One verified citizen = one report.
                      </p>

                      <div className="mt-5 grid grid-cols-3 gap-2.5">
                        {(
                          [
                            { Icon: ShieldCheck, label: "Secure Identity" },
                            { Icon: Scale, label: "Trusted Data" },
                            { Icon: Lock, label: "Transparent Process" },
                          ] as const
                        ).map(({ Icon, label }, idx) => (
                          <motion.div
                            key={label}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.08 + idx * 0.06, duration: 0.28 }}
                            className="flex flex-col items-center gap-2"
                          >
                            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#10e87a]/50 bg-[#071f14]/85 text-[#10e87a] shadow-[0_0_24px_-4px_rgba(16,232,122,0.55),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-md">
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

                  {/* SLIDE 4 — Join the Movement for a Better Nigeria */}
                  {index === 3 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-end pb-2 text-center">
                      <div className="mb-3 flex items-center justify-center">
                        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#030a07]/70 px-3.5 py-1.5 backdrop-blur-md">
                          <Emblem size={22} />
                          <span className="font-display text-[15px] font-bold tracking-tight text-white">weRev</span>
                        </span>
                      </div>

                      <h1 className="font-display text-[32px] font-extrabold leading-[1.06] tracking-[-0.03em] text-white sm:text-[37px]">
                        Join the Movement
                        <br />
                        for a <span className="text-[#10e87a]">Better Nigeria</span>
                      </h1>
                      <p className="mx-auto mt-2.5 max-w-[320px] text-[13.5px] leading-relaxed text-slate-200/90">
                        Be part of a transparent, accountable and responsive democracy.
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls: Pagination Dots + Primary CTA */}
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
                          ? "w-6 bg-[#10e87a] shadow-[0_0_14px_rgba(16,232,122,0.8)]"
                          : "w-2 bg-white/25 hover:bg-white/45",
                      )}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="miniapp-cta-sheen flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#08cb6c] px-6 text-[16px] font-bold text-[#031a0f] shadow-[0_12px_32px_-8px_rgba(16,232,122,0.62)] transition-transform hover:brightness-105 active:scale-[0.98]"
              >
                <span>
                  {index === 0 ? "Get Started" : index === 3 ? "Start" : "Next"}
                </span>
                <ArrowRight className="h-4.5 w-4.5 stroke-[2.5]" />
              </button>

              {index === 3 && (
                <div className="mt-3 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-slate-400">
                  <span>POWERED BY</span>
                  <span className="font-display font-bold tracking-tight text-white">weRev</span>
                  <Emblem size={15} />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
