"use client";

import Link from "next/link";
import { useState } from "react";
import type { TierId } from "@/lib/data";
import EvidenceFeed from "@/components/EvidenceFeed";
import PUDrawer from "@/components/PUDrawer";
import { Emblem } from "@/components/ui";

const BOT_URL = "https://t.me/Ourvotesmustcount_bot";

export default function EvidencePage() {
  const [inspect, setInspect] = useState<{ puCode: string; tier: TierId } | null>(null);

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070a10]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <Emblem size={30} />
              <span className="text-[16px] font-bold tracking-tight text-white">weRev</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white live-dot" />
              Live
            </span>
            <Link href="/" className="hidden text-[12.5px] font-medium text-slate-400 hover:text-white sm:inline">
              ← Back to results
            </Link>
          </div>
          <div className="flex items-center gap-2.5">
            <Link href="/" className="text-[12px] font-semibold text-slate-300 hover:text-white sm:hidden">
              Results
            </Link>
            <a
              href={BOT_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-[12px] font-semibold text-[#05140c] transition hover:bg-emerald-400"
            >
              Report from your PU
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8">
        <EvidenceFeed
          fullPage
          onInspectPU={(puCode, tier) => setInspect({ puCode, tier })}
        />
      </main>

      {inspect && (
        <PUDrawer
          puId={inspect.puCode}
          tier={inspect.tier}
          onClose={() => setInspect(null)}
          refreshKey={0}
        />
      )}
    </div>
  );
}
