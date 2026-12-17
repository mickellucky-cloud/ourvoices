"use client";

import { useState } from "react";
import { PARTY_BY_ID, STATES, ZONES, type Zone } from "@/lib/data";
import type { StateResult } from "@/lib/store";
import { pct } from "./ui";

const TILE = 60;
const GAP = 6;
export const ZONE_COLORS: Record<Zone, string> = {
  "North Central": "#94a3b8",
  "North East": "#38bdf8",
  "North West": "#4ade80",
  "South East": "#fbbf24",
  "South South": "#f472b6",
  "South West": "#a78bfa",
};

export type MapMode = "leader" | "coverage";

export default function NigeriaMap({
  states,
  selected,
  onSelect,
  mode,
  zone,
}: {
  states: StateResult[];
  selected: string | null;
  onSelect: (code: string) => void;
  mode: MapMode;
  zone: Zone | null;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const byCode = new Map(states.map((s) => [s.code, s]));
  const cols = 8;
  const rows = 7;
  const w = cols * (TILE + GAP);
  const h = rows * (TILE + GAP);
  const focus = hover ?? selected;
  const fs = focus ? byCode.get(focus) : undefined;
  const fsInfo = focus ? STATES.find((s) => s.code === focus) : undefined;

  return (
    <div className="relative">
      <svg viewBox={"-6 -6 " + (w + 12) + " " + (h + 12)} className="h-auto w-full" role="img" aria-label="Choropleth tile grid of Nigeria's 36 states and FCT">
        <defs>
          <pattern id="scan" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 6L6 0" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          </pattern>
        </defs>
        {STATES.map((st) => {
          const r = byCode.get(st.code);
          const x = st.col * (TILE + GAP);
          const y = st.row * (TILE + GAP);
          let fill = "#1f2630";
          let opacity = 1;
          if (r) {
            if (mode === "leader" && r.leader) {
              fill = PARTY_BY_ID[r.leader].color;
              opacity = 0.18 + r.coverage * 0.62;
            } else if (mode === "coverage") {
              fill = "#22c55e";
              opacity = 0.06 + r.coverage * 0.74;
            }
          }
          const dimmed = zone && st.zone !== zone;
          const isSel = selected === st.code;
          const isHover = hover === st.code;
          return (
            <g
              key={st.code}
              className="tile"
              onClick={() => onSelect(st.code)}
              onMouseEnter={() => setHover(st.code)}
              onMouseLeave={() => setHover(null)}
              style={{ opacity: dimmed ? 0.14 : 1 }}
              role="button"
              aria-label={st.name}
            >
              <rect x={x} y={y} width={TILE} height={TILE} rx={10} fill="#0d1117" stroke="rgba(255,255,255,0.08)" />
              <rect x={x} y={y} width={TILE} height={TILE} rx={10} fill={fill} fillOpacity={opacity} />
              {r && r.reported === 0 && <rect x={x} y={y} width={TILE} height={TILE} rx={10} fill="url(#scan)" />}
              <rect x={x + 8} y={y + TILE - 6} width={TILE - 16} height={2} rx={1} fill={ZONE_COLORS[st.zone]} opacity={0.85} />
              {(isSel || isHover) && (
                <rect x={x - 3} y={y - 3} width={TILE + 6} height={TILE + 6} rx={13} fill="none" stroke={isSel ? "#22c55e" : "rgba(255,255,255,0.5)"} strokeWidth={isSel ? 2.5 : 1.5} />
              )}
              <text x={x + 9} y={y + 19} fontSize={13} fontWeight={600} fill="#f0f6fc" letterSpacing="0.04em" className="select-none">
                {st.code}
              </text>
              <text x={x + 9} y={y + 38} fontSize={10} fontWeight={500} fill="rgba(240,246,252,0.7)" className="select-none" style={{ fontVariantNumeric: "tabular-nums" }}>
                {r ? (mode === "leader" ? (r.leader ? PARTY_BY_ID[r.leader].short + " " + Math.round(r.leaderShare * 100) + "%" : "—") : Math.round(r.coverage * 100) + "%") : ""}
              </text>
            </g>
          );
        })}
      </svg>

      {fs && fsInfo && (
        <div className="pointer-events-none absolute right-2 top-2 w-56 rounded-xl glass p-3 text-xs shadow-2xl rise">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">{fsInfo.name}</span>
            <span className="font-mono text-[10px] text-slate-500">{fsInfo.code}</span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[fsInfo.zone] }} />
            {fsInfo.zone} · {fsInfo.lat.toFixed(2)}°N {fsInfo.lng.toFixed(2)}°E
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 tabular-nums">
            <span className="text-slate-500">Reporting</span>
            <span className="text-right text-white">{pct(fs.reported, fs.puTotal)}</span>
            <span className="text-slate-500">Verified PUs</span>
            <span className="text-right text-emerald-300">{fs.verified}/{fs.puTotal}</span>
            <span className="text-slate-500">Pending · Disputed</span>
            <span className="text-right"><span className="text-amber-300">{fs.pending}</span> · <span className="text-rose-400">{fs.disputed}</span></span>
            <span className="text-slate-500">Confidence</span>
            <span className="text-right text-white">{fs.confidence}</span>
            <span className="text-slate-500">Leading</span>
            <span className="text-right" style={{ color: fs.leader ? PARTY_BY_ID[fs.leader].color : undefined }}>
              {fs.leader ? PARTY_BY_ID[fs.leader].short + " · " + (fs.leaderShare * 100).toFixed(1) + "%" : "—"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function ZoneFilter({ zone, onZone }: { zone: Zone | null; onZone: (z: Zone | null) => void }) {
  const base = "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition hairline ";
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
      <button onClick={() => onZone(null)} className={base + (zone === null ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-slate-200")}>
        All zones
      </button>
      {ZONES.map((z) => (
        <button key={z} onClick={() => onZone(zone === z ? null : z)} className={base + (zone === z ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-slate-200")}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[z] }} />
          {z}
        </button>
      ))}
    </div>
  );
}
