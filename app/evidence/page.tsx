"use client";

import { useState } from "react";
import type { TierId } from "@/lib/data";
import { NewsroomHeader } from "@/components/NewsroomHeader";
import EvidenceFeed from "@/components/EvidenceFeed";
import PUDrawer from "@/components/PUDrawer";

export default function EvidencePage() {
  const [inspect, setInspect] = useState<{ puCode: string; tier: TierId } | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NewsroomHeader
        active="evidence"
        onInspectPU={(puCode) => setInspect({ puCode, tier: "presidential" })}
      />

      <main className="mx-auto max-w-[1440px] px-3.5 py-5 sm:px-6 sm:py-7">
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
