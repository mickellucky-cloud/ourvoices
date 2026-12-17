"use client";

import { useEffect, useRef, useState } from "react";
import { PARTY_BY_ID, STATE_BY_CODE, ZONES, type Zone } from "@/lib/data";
import { MAP_HEIGHT, MAP_WIDTH, STATE_PATHS } from "@/lib/nigeriaPaths";
import type { StateResult } from "@/lib/store";
import { fmt, pct } from "./ui";

export const ZONE_COLORS: Record<Zone, string> = {
  "North Central": "#94a3b8",
  "North East": "#38bdf8",
  "North West": "#4ade80",
  "South East": "#fbbf24",
  "South South": "#f472b6",
  "South West": "#a78bfa",
};

export type MapMode = "leader" | "coverage";

export default function NigeriaMap({ states, selected, onSelect, mode, zone }: { states: StateResult[]; selected: string | null; onSelect: (code: string) => void; mode: MapMode; zone: Zone | null }) {
  const [hover, setHover] = useState<string | null>(null);
  const [centers, setCenters] = useState<Record<string, { x: number; y: number }>>({});
  const refs = useRef<Record<string, SVGPathElement | null>>({});
  const byCode = new Map(states.map((s) => [s.code, s]));

  useEffect(() => {
    const c: Record<string, { x: number; y: number }> = {};
    for (const sp of STATE_PATHS) {
      const el = refs.current[sp.code];
      if (!el) continue;
      const b = el.getBBox();
      c[sp.code] = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
    setCenters(c);
  }, []);

  const focus = hover ?? selected;
  const fs = focus ? byCode.get(focus) : undefined;
  const info = focus ? STATE_BY_CODE[focus] : undefined;

  return (
    <div className="relative">
      <svg viewBox={"-4 -4 " + (MAP_WIDTH + 8) + " " + (MAP_HEIGHT + 8)} className="h-auto w-full" role="img" aria-label="Geographic map of Nigeria's 36 states and the FCT">
        <defs>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(255,255,255,0.045)" strokeWidth="2" />
          </pattern>
        </defs>
        {STATE_PATHS.map((sp) => {
          const code = sp.code;
          const r = byCode.get(code);
          const st = STATE_BY_CODE[code];
          let fill = "#18212c";
          let op = 1;
          if (r && r.reported > 0) {
            if (mode === "leader" && r.leader && PARTY_BY_ID[r.leader]) {
              fill = PARTY_BY_ID[r.leader].color;
              op = 0.3 + Math.min(1, r.coverage * 6) * 0.6;
            } else {
              fill = "#22c55e";
              op = 0.15 + Math.min(1, r.coverage * 6) * 0.75;
            }
          }
          const dim = zone && st?.zone !== zone;
          const sel = selected === code;
          const hov = hover === code;
          return (
            <g key={code} className="tile" style={{ opacity: dim ? 0.18 : 1 }} onClick={() => onSelect(code)} onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover(null)} role="button" aria-label={sp.title}>
              <path ref={(el) => { refs.current[code] = el; }} d={sp.d} fill={fill} fillOpacity={op} stroke={zone && !dim ? ZONE_COLORS[st.zone] : "rgba(255,255,255,0.24)"} strokeWidth={0.8} strokeLinejoin="round" />
              {(!r || r.reported === 0) && <path d={sp.d} fill="url(#hatch)" pointerEvents="none" />}
              {(sel || hov) && <path d={sp.d} fill="none" stroke={sel ? "#22c55e" : "rgba(255,255,255,0.75)"} strokeWidth={sel ? 2.4 : 1.4} filter={sel ? "url(#glow)" : undefined} pointerEvents="none" />}
            </g>
          );
        })}
        {STATE_PATHS.map((sp) =>
          centers[sp.code] ? (
            <text key={"t" + sp.code} x={centers[sp.code].x} y={centers[sp.code].y + 3} textAnchor="middle" fontSize={9.5} fontWeight={600} letterSpacing="0.06em" fill={selected === sp.code ? "#bbf7d0" : "rgba(230,237,243,0.62)"} pointerEvents="none" className="select-none">
              {sp.code === "FC" ? "FCT" : sp.code}
            </text>
          ) : null,
        )}
      </svg>

      {info && (
        <div className="pointer-events-none absolute right-2 top-2 w-60 rounded-xl glass p-3 text-xs shadow-2xl rise">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">{info.name}</span>
            <span className="font-mono text-[10px] text-slate-500">NG-{info.code} · INEC {String(info.inecId).padStart(2, "0")}</span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[info.zone] }} />
            {info.zone} · capital {info.capital}
          </p>
          {fs && (
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 tabular-nums">
              <span className="text-slate-500">LGAs · Wards</span>
              <span className="text-right text-white">{fmt(fs.lgas)} · {fmt(fs.wards)}</span>
              <span className="text-slate-500">Polling units</span>
              <span className="text-right text-white">{fmt(fs.puTotal)}</span>
              <span className="text-slate-500">Citizen-reported</span>
              <span className="text-right text-white">{fmt(fs.reported)} <span className="text-slate-500">({pct(fs.reported, fs.puTotal)})</span></span>
              <span className="text-slate-500">Verified · Disputed</span>
              <span className="text-right"><span className="text-emerald-300">{fs.verified}</span> · <span className="text-rose-400">{fs.disputed}</span></span>
              <span className="text-slate-500">Leading</span>
              <span className="text-right text-white">{fs.leader ? fs.leader + " · " + (fs.leaderShare * 100).toFixed(1) + "%" : "Awaiting reports"}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ZoneFilter({ zone, onZone }: { zone: Zone | null; onZone: (z: Zone | null) => void }) {
  const base = "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition hairline ";
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
      <button onClick={() => onZone(null)} className={base + (zone === null ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-slate-200")}>All zones</button>
      {ZONES.map((z) => (
        <button key={z} onClick={() => onZone(zone === z ? null : z)} className={base + (zone === z ? "bg-white/[0.12] text-white" : "text-slate-400 hover:text-slate-200")}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[z] }} />
          {z}
        </button>
      ))}
    </div>
  );
}
