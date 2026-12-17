"use client";

import { useEffect, useRef, useState } from "react";
import { PARTY_BY_ID, STATE_BY_CODE, ZONES, type Zone } from "@/lib/data";
import { MAP_HEIGHT, MAP_WIDTH, STATE_PATHS } from "@/lib/nigeriaPaths";
import type { StateResult } from "@/lib/store";
import type { TierId } from "@/lib/data";
import type { PulseStateSummary } from "@/lib/pulse";
import ShareButton from "./ShareButtons";
import { fmt, pct } from "./ui";

export const ZONE_COLORS: Record<Zone, string> = {
  "North Central": "#94a3b8",
  "North East": "#38bdf8",
  "North West": "#4ade80",
  "South East": "#fbbf24",
  "South South": "#f472b6",
  "South West": "#a78bfa",
};

export type MapMode = "leader" | "coverage" | "pulse";

const BASE = "url(#stateFill)";
const HOVER = "url(#stateHover)";
const ACTIVE = "#10b981";
const BORDER = "rgba(148,163,184,0.5)";

export default function NigeriaMap({ states, selected, onSelect, mode, zone, pulse, tier }: { states: StateResult[]; selected: string | null; onSelect: (code: string) => void; mode: MapMode; zone: Zone | null; pulse?: Record<string, PulseStateSummary>; tier: TierId }) {
  const [hover, setHover] = useState<string | null>(null);
  const [centers, setCenters] = useState<Record<string, { x: number; y: number }>>({});
  const [k, setK] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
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
    // small manual nudges for legibility in tightly packed southern states
    if (c.LA) c.LA = { x: c.LA.x + 4, y: c.LA.y - 2 };
    setCenters(c);
  }, []);

  const clampPan = (x: number, y: number, kk: number) => {
    const mx = (MAP_WIDTH * (kk - 1)) / 2, my = (MAP_HEIGHT * (kk - 1)) / 2;
    return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  };
  const zoomTo = (kk: number) => { const nk = Math.max(1, Math.min(4, kk)); setK(nk); setPan((p) => clampPan(p.x, p.y, nk)); };
  const reset = () => { setK(1); setPan({ x: 0, y: 0 }); };

  // Glide-focus the selected state when zoomed in
  useEffect(() => {
    if (!selected || k === 1 || !centers[selected]) return;
    const c = centers[selected];
    setPan(clampPan((MAP_WIDTH / 2 - c.x) * k, (MAP_HEIGHT / 2 - c.y) * k, k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const toUnits = (dx: number) => { const w = svgRef.current?.clientWidth || MAP_WIDTH; return (dx * (MAP_WIDTH + 8)) / w; };

  const focus = hover ?? selected;
  const fs = focus ? byCode.get(focus) : undefined;
  const info = focus ? STATE_BY_CODE[focus] : undefined;
  const transform = "translate(" + pan.x + "px," + pan.y + "px) translate(" + MAP_WIDTH / 2 + "px," + MAP_HEIGHT / 2 + "px) scale(" + k + ") translate(" + -MAP_WIDTH / 2 + "px," + -MAP_HEIGHT / 2 + "px)";

  const btn = "glide press flex h-9 w-9 items-center justify-center rounded-full glass-strong text-[17px] font-medium text-slate-100 hover:text-white";

  return (
    <div className="relative overflow-hidden rounded-[18px] bg-[radial-gradient(ellipse_at_50%_40%,rgba(30,52,75,0.35),transparent_70%)]">
      <svg
        ref={svgRef}
        viewBox={"-4 -4 " + (MAP_WIDTH + 8) + " " + (MAP_HEIGHT + 8)}
        className={"h-auto w-full touch-none select-none " + (k > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "")}
        role="img"
        aria-label="Geographic map of Nigeria's 36 states and the FCT"
        onPointerDown={(e) => { if (k === 1) return; drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) { d.moved = true; setDragging(true); }
          if (d.moved) setPan(clampPan(d.px + toUnits(dx), d.py + toUnits(dy), k));
        }}
        onPointerUp={() => { setTimeout(() => { drag.current = null; setDragging(false); }, 0); }}
        onPointerLeave={() => { drag.current = null; setDragging(false); }}
        onWheel={(e) => { if (e.ctrlKey || e.metaKey) zoomTo(k * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }}
      >
        <defs>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="stateFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#21324a" /><stop offset="1" stopColor="#172233" /></linearGradient>
          <linearGradient id="stateHover" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a4766" /><stop offset="1" stopColor="#1e344b" /></linearGradient>
          <filter id="lift" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000" floodOpacity="0.55" />
          </filter>
        </defs>
        <g style={{ transform, transformOrigin: "0 0", transition: dragging ? "none" : "transform 320ms cubic-bezier(0.22,1,0.36,1)" }}>
          <g filter="url(#lift)">
            {STATE_PATHS.map((sp) => {
              const code = sp.code;
              const r = byCode.get(code);
              const st = STATE_BY_CODE[code];
              const sel = selected === code;
              const hov = hover === code;
              let fill = hov ? HOVER : BASE;
              let op = 1;
              const pz = pulse?.[code];
              if (mode === "pulse") {
                if (pz && pz.total > 0 && !sel) {
                  fill = pz.incidents > 0 ? "#f43f5e" : pz.alerts > 0 ? "#f59e0b" : "#38bdf8";
                  op = 0.4 + Math.min(1, pz.total / 25) * 0.5;
                }
              } else if (r && r.reported > 0 && !sel) {
                if (mode === "leader" && r.leader && PARTY_BY_ID[r.leader]) fill = PARTY_BY_ID[r.leader].color;
                else fill = "#22c55e";
                op = 0.35 + Math.min(1, r.coverage * 6) * 0.55;
              }
              if (sel) fill = ACTIVE;
              const dim = zone && st?.zone !== zone;
              return (
                <g key={code} className="tile" style={{ opacity: dim ? 0.22 : 1 }}
                  onClick={() => { if (!drag.current?.moved) onSelect(code); }}
                  onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover(null)} role="button" aria-label={sp.title}>
                  <path ref={(el) => { refs.current[code] = el; }} d={sp.d} fill={fill} fillOpacity={sel ? 0.92 : op}
                    stroke={zone && !dim ? ZONE_COLORS[st.zone] : BORDER} strokeWidth={zone && !dim ? 1.3 : 0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </g>
          {selected && STATE_PATHS.filter((sp) => sp.code === selected).map((sp) => (
            <path key="sel" d={sp.d} fill="none" stroke="#6ee7b7" strokeWidth={2} vectorEffect="non-scaling-stroke" filter="url(#glow)" pointerEvents="none" />
          ))}
          {hover && hover !== selected && STATE_PATHS.filter((sp) => sp.code === hover).map((sp) => (
            <path key="hov" d={sp.d} fill="none" stroke="rgba(226,232,240,0.85)" strokeWidth={1.4} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
          {STATE_PATHS.map((sp) =>
            centers[sp.code] ? (
              <text key={"t" + sp.code} x={centers[sp.code].x} y={centers[sp.code].y + 3.5 / k} textAnchor="middle" fontSize={10.5 / Math.sqrt(k)} strokeWidth={2.6 / Math.sqrt(k)} fontWeight={700} letterSpacing="0.04em"
                fill={selected === sp.code ? "#ecfdf5" : hover === sp.code ? "#ffffff" : "rgba(226,232,240,0.88)"} pointerEvents="none" className="map-label">
                {sp.code === "FC" ? "FCT" : sp.code}
              </text>
            ) : null,
          )}
        </g>
      </svg>

      {/* Zoom controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        <button aria-label="Zoom in" onClick={() => zoomTo(k * 1.5)} className={btn}>+</button>
        <button aria-label="Zoom out" onClick={() => zoomTo(k / 1.5)} className={btn}>−</button>
        <button aria-label="Reset view" onClick={reset} className={btn + " text-[11px]"} title="Reset">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
        </button>
        <span className="mt-0.5 text-center font-mono text-[10px] tabular-nums text-slate-400">{k.toFixed(1)}×</span>
      </div>

      {/* Liquid Glass state HUD */}
      <div className="pointer-events-none absolute bottom-3 right-3 w-[224px] rounded-[16px] glass-strong p-3 text-xs">
        {info && fs ? (
          <div key={info.code} className="rise">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold tracking-tight text-white">{info.name}</span>
              <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-slate-300">NG-{info.code}</span>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[info.zone] }} />
              {info.zone} · {info.capital}
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
              {[["LGAs", fs.lgas], ["Wards", fs.wards], ["PUs", fs.puTotal]].map(([kk, v]) => (
                <div key={kk as string} className="rounded-[10px] bg-white/[0.05] py-1.5">
                  <p className="text-[13px] font-semibold tabular-nums text-white">{fmt(v as number)}</p>
                  <p className="text-[9.5px] uppercase tracking-wider text-slate-500">{kk}</p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[11px] tabular-nums">
              <span className="text-slate-500">Reported</span>
              <span className="text-slate-200">{fmt(fs.reported)} <span className="text-slate-500">· {pct(fs.reported, fs.puTotal)}</span></span>
            </div>
            {mode === "pulse" && (
              <div className="mt-1 flex justify-between text-[11px] tabular-nums">
                <span className="text-slate-500">Pulse signals</span>
                <span className="text-slate-200">{fmt(pulse?.[info.code]?.total ?? 0)} <span className={(pulse?.[info.code]?.incidents ?? 0) > 0 ? "text-rose-300" : "text-slate-500"}>· {fmt(pulse?.[info.code]?.incidents ?? 0)} incidents</span></span>
              </div>
            )}
            {selected === info.code && (
              <div className="mt-2.5 flex justify-end">
                <ShareButton scope="state" id={info.code} tier={tier} title={info.name + " · state snapshot"} up />
              </div>
            )}
            <div className="mt-1 flex justify-between font-mono text-[10.5px] tabular-nums text-slate-500">
              <span>INEC #{String(info.inecId).padStart(2, "0")}</span>
              <span>{info.lat.toFixed(3)}°N {info.lng.toFixed(3)}°E</span>
            </div>
          </div>
        ) : (
          <div>
            <p className="label-caps">State HUD</p>
            <p className="mt-1 text-[12px] leading-snug text-slate-300">Hover or tap a state for its official INEC LGAs, wards &amp; polling units.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function ZoneGrid({ states, zone, onZone, stateZone }: { states: StateResult[]; zone: Zone | null; onZone: (z: Zone | null) => void; stateZone: (code: string) => Zone | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {ZONES.map((z) => {
        const ss = states.filter((s) => stateZone(s.code) === z);
        const pu = ss.reduce((n, s) => n + s.puTotal, 0);
        const rep = ss.reduce((n, s) => n + s.reported, 0);
        const on = zone === z;
        return (
          <button key={z} onClick={() => onZone(on ? null : z)}
            className={"glide press rounded-[14px] p-3 text-left " + (on ? "bg-white/[0.09] ring-1 ring-inset" : "card-inset hover:bg-white/[0.06]")}
            style={on ? { boxShadow: "inset 0 0 0 1px " + ZONE_COLORS[z] + "99, 0 0 24px -8px " + ZONE_COLORS[z] } : undefined}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ZONE_COLORS[z], boxShadow: "0 0 8px " + ZONE_COLORS[z] }} />
                {z}
              </span>
              <span className="text-[10.5px] tabular-nums text-slate-500">{ss.length} st.</span>
            </div>
            <p className="mt-1.5 text-[17px] font-semibold leading-none tabular-nums text-white">{fmt(pu)} <span className="text-[10.5px] font-normal text-slate-500">PUs</span></p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full glide" style={{ width: Math.max(rep ? 2 : 0, (rep / Math.max(1, pu)) * 100) + "%", backgroundColor: ZONE_COLORS[z] }} />
            </div>
            <p className="mt-1 text-[10.5px] tabular-nums text-slate-500">{pct(rep, pu)} reporting</p>
          </button>
        );
      })}
    </div>
  );
}
