"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion, type PanInfo } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Crosshair,
  ScanLine,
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
  onSignIn: () => Promise<boolean>;
  liveCount: number;
  totalPollingUnits: number;
  userEmail?: string | null;
}

const SLIDE_COUNT = 4;
const SPRING = { type: "spring" as const, damping: 28, stiffness: 310, mass: 0.9 };

export function MiniAppOnboarding({
  onComplete,
  onSignIn,
  liveCount,
  totalPollingUnits,
  userEmail,
}: MiniAppOnboardingProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [signingIn, setSigningIn] = useState(false);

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

  const handleSignInClick = useCallback(async () => {
    setSigningIn(true);
    try {
      const ok = await onSignIn();
      if (ok) onComplete();
    } finally {
      setSigningIn(false);
    }
  }, [onSignIn, onComplete]);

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
      x: dir > 0 ? "22%" : "-22%",
      opacity: 0,
      scale: 0.985,
    }),
    center: {
      x: "0%",
      opacity: 1,
      scale: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? "-18%" : "18%",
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
        {/* Ambient emerald glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,232,122,0.16),transparent_52%),radial-gradient(ellipse_at_bottom_left,rgba(16,185,129,0.08),transparent_45%)]"
        />

        {/* Top bar: Skip */}
        <div className="relative z-20 mx-auto flex w-full max-w-[520px] shrink-0 items-center justify-between px-5 pb-1.5 pt-[max(14px,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            {index > 0 && (
              <motion.div
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-2"
              >
                <Emblem size={24} />
                <span className="text-[13px] font-semibold tracking-tight text-white/90">weRev Reporter</span>
              </motion.div>
            )}
          </div>
          <button
            type="button"
            onClick={onComplete}
            className="cursor-pointer rounded-full px-3 py-1.5 text-[13.5px] font-medium text-[#2ee88d] transition-colors hover:bg-white/5 hover:text-white active:scale-95"
          >
            Skip
          </button>
        </div>

        {/* Slide viewport (1:1 horizontal swipe gesture with popLayout continuous deck) */}
        <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col overflow-hidden px-5 pb-[max(16px,env(safe-area-inset-bottom))]">
          <motion.div
            className="flex min-h-0 flex-1 flex-col justify-between"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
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
                  {index === 0 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
                      <div className="flex shrink-0 flex-col items-center pt-0.5 text-center">
                        <Emblem size={42} />
                        <p className="mt-2 text-[20px] font-bold tracking-tight text-white">weRev Reporter</p>
                        <p className="text-[12px] font-medium text-emerald-200/75">Nigeria Election Intelligence</p>

                        <h1 className="mt-4 text-[32px] font-bold leading-[1.06] tracking-[-0.025em] text-white sm:text-[36px]">
                          Your Voice.
                          <br />
                          <span className="text-[#10e87a]">Our Democracy.</span>
                        </h1>
                        <p className="mt-2.5 max-w-[330px] text-[13.5px] leading-snug text-slate-300/90">
                          Submit verified polling-unit results, track live tallies, and follow Election-Day pulse across Nigeria.
                        </p>
                      </div>

                      <div className="relative mx-auto my-1 min-h-[160px] max-h-[340px] w-full max-w-[380px] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#05120c]">
                        <Image
                          src={onboardDemocracyImg}
                          alt="Nigerian citizens raising hands with the Nigerian flag"
                          fill
                          priority
                          quality={95}
                          placeholder="blur"
                          referrerPolicy="no-referrer"
                          sizes="(max-width: 640px) 92vw, 380px"
                          className="object-cover object-center"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030a07] via-transparent to-[#030a07]/60"
                        />
                      </div>
                    </div>
                  )}

                  {index === 1 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
                      <div className="relative mx-auto flex min-h-0 w-full max-w-[310px] flex-1 items-center justify-center">
                        <div className="relative w-full rotate-[-2deg] rounded-[30px] border border-[#10e87a]/35 bg-[#07140e]/95 p-4 shadow-[0_24px_70px_-20px_rgba(16,232,122,0.28)] backdrop-blur-xl">
                          <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2">
                              <Emblem size={24} />
                              <div>
                                <p className="text-[12.5px] font-bold leading-none text-white">weRev</p>
                                <p className="mt-0.5 text-[10px] text-emerald-300/75">Live Portal</p>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#10e87a]/40 bg-[#10e87a]/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#2ee88d]">
                              <TrendingUp className="h-3 w-3" />
                              Live Results
                            </span>
                          </div>

                          <div className="mt-3 rounded-xl border border-white/10 bg-black/35 p-3">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] font-medium text-slate-300">INEC Units Monitored</p>
                              <span className="font-mono text-[10.5px] font-semibold text-[#2ee88d]">36 + FCT</span>
                            </div>
                            <p className="mt-1 font-mono text-[26px] font-bold leading-none tabular-nums text-white">
                              {formattedTotalPUs}
                            </p>
                            <div className="mt-2.5 flex h-10 items-end gap-1.5">
                              {[24, 38, 31, 48, 44, 62, 58, 76, 84, 96].map((h, i) => (
                                <motion.span
                                  key={i}
                                  initial={{ scaleY: 0.15, opacity: 0.4 }}
                                  animate={{ scaleY: 1, opacity: 1 }}
                                  transition={{ delay: 0.06 + i * 0.025, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                                  className="flex-1 rounded-t-sm bg-gradient-to-t from-[#10e87a]/20 to-[#10e87a]"
                                />
                              ))}
                            </div>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <div className="rounded-xl border border-white/10 bg-black/35 p-2.5">
                              <p className="text-[10px] text-slate-400">Live Reports</p>
                              <p className="mt-1 font-mono text-[18px] font-bold tabular-nums text-white">
                                {liveCount.toLocaleString("en-NG")}
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#10e87a]/25 bg-[#10e87a]/[0.08] p-2.5">
                              <p className="text-[10px] text-emerald-200/80">Verification</p>
                              <p className="mt-1 flex items-center gap-1 text-[13px] font-bold text-[#2ee88d]">
                                <BarChart3 className="h-3.5 w-3.5" />
                                EC8A + GPS
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pb-1 pt-2 text-center">
                        <h1 className="text-[31px] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-[35px]">
                          Real-Time
                          <br />
                          <span className="text-[#10e87a]">Election Intelligence</span>
                        </h1>
                        <p className="mx-auto mt-2.5 max-w-[330px] text-[13.5px] leading-snug text-slate-300/90">
                          See verified polling-unit tallies, state coverage, and Form EC8A consensus as results come in.
                        </p>
                      </div>
                    </div>
                  )}

                  {index === 2 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
                      <div className="relative mx-auto my-1 min-h-[150px] max-h-[340px] w-full max-w-[360px] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#05120c]">
                        <Image
                          src={onboardVerifyImg}
                          alt="Verification shield with GPS beacon and tally sheet"
                          fill
                          priority
                          quality={95}
                          placeholder="blur"
                          referrerPolicy="no-referrer"
                          sizes="(max-width: 640px) 92vw, 360px"
                          className="object-cover object-center"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030a07] via-transparent to-[#030a07]/45"
                        />
                      </div>

                      <div className="shrink-0 pb-1 text-center">
                        <h1 className="text-[31px] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-[35px]">
                          Verify &amp; Report
                          <br />
                          <span className="text-[#10e87a]">with Confidence</span>
                        </h1>
                        <p className="mx-auto mt-2 max-w-[340px] text-[13.5px] leading-snug text-slate-300/90">
                          Every report is backed by Form EC8A photo or video evidence, AI arithmetic checks, and GPS proximity.
                        </p>

                        <div className="mt-4 grid grid-cols-3 gap-2">
                          {(
                            [
                              { Icon: Crosshair, label: "GPS Check" },
                              { Icon: ScanLine, label: "EC8A AI Scan" },
                              { Icon: ShieldCheck, label: "Open Consensus" },
                            ] as const
                          ).map(({ Icon, label }, idx) => (
                            <motion.div
                              key={label}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.08 + idx * 0.06, duration: 0.28 }}
                              className="flex flex-col items-center gap-1.5"
                            >
                              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#10e87a]/45 bg-[#10e87a]/12 text-[#10e87a] shadow-[0_0_24px_-6px_rgba(16,232,122,0.5)]">
                                <Icon className="h-5 w-5" />
                              </span>
                              <span className="text-[11.5px] font-semibold leading-tight text-slate-200">{label}</span>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {index === 3 && (
                    <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
                      <div className="relative min-h-[190px] max-h-[380px] w-full flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#05120c]">
                        <Image
                          src={onboardMovementImg}
                          alt="Young Nigerian citizens standing before the National Assembly"
                          fill
                          priority
                          quality={95}
                          placeholder="blur"
                          referrerPolicy="no-referrer"
                          sizes="(max-width: 640px) 92vw, 480px"
                          className="object-cover object-top"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030a07] via-[#030a07]/15 to-[#030a07]/30"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#030a07]/75 px-3 py-1 backdrop-blur-md">
                            <Emblem size={18} />
                            <span className="text-[13px] font-bold tracking-tight text-white">weRev</span>
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 pb-1 pt-1 text-center">
                        <h1 className="text-[29px] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-[33px]">
                          Join the Movement
                          <br />
                          for a <span className="text-[#10e87a]">Better Nigeria</span>
                        </h1>
                        <p className="mx-auto mt-2 max-w-[330px] text-[13.5px] leading-snug text-slate-300/90">
                          Be part of a transparent, accountable, and citizen-powered election monitoring network.
                        </p>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls: Pagination Dots + Primary CTA */}
            <div className="shrink-0 pt-3">
              <div className="mb-3 flex items-center justify-center gap-2">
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
                        active ? "w-6 bg-[#10e87a] shadow-[0_0_12px_rgba(16,232,122,0.65)]" : "w-2 bg-white/25 hover:bg-white/45",
                      )}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0fd876] via-[#10e87a] to-[#08cb6c] px-6 text-[15px] font-bold text-[#031a0f] shadow-[0_10px_30px_-8px_rgba(16,232,122,0.55)] transition-transform hover:brightness-105 active:scale-[0.98]"
              >
                <span>
                  {index === 0 ? "Get Started" : index === 3 ? "Start Reporting" : "Next"}
                </span>
                <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </button>

              {index === 0 && !userEmail && (
                <p className="mt-2.5 text-center text-[13px] text-slate-300/85">
                  Already have an account?{" "}
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void handleSignInClick()}
                    className="cursor-pointer font-semibold text-[#10e87a] hover:underline disabled:opacity-60"
                  >
                    {signingIn ? "Signing in..." : "Sign In"}
                  </button>
                </p>
              )}

              {index === 3 && (
                <>
                  {!userEmail && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void handleSignInClick()}
                      className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/[0.03] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-white/[0.08] active:scale-[0.98] disabled:opacity-60"
                    >
                      {signingIn ? "Opening Google..." : "Sign In with Google"}
                    </button>
                  )}
                  <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-slate-400">
                    <span>POWERED BY</span>
                    <span className="font-bold tracking-tight text-white">weRev</span>
                    <Emblem size={14} />
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
