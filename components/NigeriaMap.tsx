"use client";

import { useEffect, useRef, useState } from "react";
import { PARTIES, PARTY_BY_ID, STATE_BY_CODE, ZONES, type TierId, type Zone } from "@/lib/data";
import { MAP_HEIGHT, MAP_WIDTH, STATE_PATHS } from "@/lib/nigeriaPaths";
import type { StateResult } from "@/lib/store";
import type { PulseStateSummary } from "@/lib/pulse";
import ShareButton from "./ShareButtons";
import { PartyBadge, fmt, pct } from "./ui";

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
const BORDER = "rgba(52,211,153,0.28)";

export default function NigeriaMap({
  states,
  selected,
  onSelect,
  mode,
  zone,
  pulse,
  tier,
  hideLegend = false,
}: {
  states: StateResult[];
  selected: string | null;
  onSelect: (code: string) => void;
  mode: MapMode;
  zone: Zone | null;
  pulse?: Record<string, PulseStateSummary>;
  tier: TierId;
  hideLegend?: boolean;
}) {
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
    if (c.LA) c.LA = { x: c.LA.x + 4, y: c.LA.y - 2 };
    setCenters(c);
  }, []);

  const clampPan = (x: number, y: number, kk: number) => {
    const mx = (MAP_WIDTH * (kk - 1)) / 2;
    const my = (MAP_HEIGHT * (kk - 1)) / 2;
    return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  };
  const zoomTo = (kk: number) => {
    const nk = Math.max(1, Math.min(4, kk));
    setK(nk);
    setPan((p) => clampPan(p.x, p.y, nk));
  };
  const reset = () => {
    setK(1);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!selected || k === 1 || !centers[selected]) return;
    const c = centers[selected];
    setPan(clampPan((MAP_WIDTH / 2 - c.x) * k, (MAP_HEIGHT / 2 - c.y) * k, k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const toUnits = (dx: number) => {
    const w = svgRef.current?.clientWidth || MAP_WIDTH;
    return (dx * (MAP_WIDTH + 8)) / w;
  };

  const focus = hover ?? selected;
  const fs = focus ? byCode.get(focus) : undefined;
  const info = focus ? STATE_BY_CODE[focus] : undefined;
  const transform =
    "translate(" +
    pan.x +
    "px," +
    pan.y +
    "px) translate(" +
    MAP_WIDTH / 2 +
    "px," +
    MAP_HEIGHT / 2 +
    "px) scale(" +
    k +
    ") translate(" +
    -MAP_WIDTH / 2 +
    "px," +
    -MAP_HEIGHT / 2 +
    "px)";

  const btn =
    "glide press flex h-7 w-7 items-center justify-center rounded-full glass-strong text-[14px] font-medium text-slate-200 hover:text-white sm:h-8 sm:w-8 sm:text-[16px]";

  // Collect parties currently leading in pending states so we only render needed SVG patterns
  const leadingParties = Array.from(
    new Set(states.map((s) => s.pendingLeader).filter((p): p is string => !!p && !!PARTY_BY_ID[p])),
  );

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_40%,rgba(16,232,122,0.10),rgba(3,10,7,0.92)_76%)] pt-9 sm:pt-0">
        <svg
          ref={svgRef}
          viewBox={"-4 -4 " + (MAP_WIDTH + 8) + " " + (MAP_HEIGHT + 8)}
          className={"h-auto w-full touch-none select-none " + (k > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "")}
          role="img"
          aria-label="Geographic map of Nigeria's 36 states and the FCT"
          onPointerDown={(e) => {
            if (k === 1) return;
            drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (Math.abs(dx) + Math.abs(dy) > 4) {
              d.moved = true;
              setDragging(true);
            }
            if (d.moved) setPan(clampPan(d.px + toUnits(dx), d.py + toUnits(dy), k));
          }}
          onPointerUp={() => {
            setTimeout(() => {
              drag.current = null;
              setDragging(false);
            }, 0);
          }}
          onPointerLeave={() => {
            drag.current = null;
            setDragging(false);
          }}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) zoomTo(k * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
          }}
        >
          <defs>
            <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="stateFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0f281f" />
              <stop offset="1" stopColor="#091a14" />
            </linearGradient>
            <linearGradient id="stateHover" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#163b2d" />
              <stop offset="1" stopColor="#0e291f" />
            </linearGradient>
            <pattern id="disputedHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="#4c1d2c" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#f43f5e" strokeWidth="3" strokeOpacity="0.7" />
            </pattern>
            <pattern id="offCycleHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="8" height="8" fill="#121824" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#334155" strokeWidth="1.5" strokeOpacity="0.45" />
            </pattern>
            {leadingParties.map((pid) => {
              const col = PARTY_BY_ID[pid]?.color ?? "#38bdf8";
              return (
                <pattern key={pid} id={"lead-" + pid} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="8" height="8" fill={col} fillOpacity="0.32" />
                  <line x1="0" y1="0" x2="0" y2="8" stroke={col} strokeWidth="3" strokeOpacity="0.75" />
                </pattern>
              );
            })}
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
                  if (pz && pz.total > 0) {
                    fill = pz.incidents > 0 ? "#f43f5e" : pz.alerts > 0 ? "#f59e0b" : "#38bdf8";
                    op = 0.45 + Math.min(1, pz.total / 25) * 0.48;
                  }
                } else if ((tier === "governorship" || tier === "assembly") && r?.govOffCycle) {
                  fill = "url(#offCycleHatch)";
                  op = hov ? 0.95 : 0.78;
                } else if (r && r.verified > 0 && r.leader && PARTY_BY_ID[r.leader]) {
                  // Won (citizen-verified) — solid party color
                  fill = PARTY_BY_ID[r.leader].color;
                  op = hov ? 1 : 0.9;
                } else if (r && r.disputed > 0 && r.verified === 0) {
                  // Disputed
                  fill = "url(#disputedHatch)";
                  op = 0.95;
                } else if (r && r.pending > 0 && r.pendingLeader && PARTY_BY_ID[r.pendingLeader]) {
                  // Leads (pending verification) — hatched party color
                  fill = "url(#lead-" + r.pendingLeader + ")";
                  op = 0.95;
                } else if (sel) {
                  fill = "#153d2d";
                  op = 0.96;
                }
                const dim = zone && st?.zone !== zone;
                return (
                  <g
                    key={code}
                    className="tile"
                    style={{ opacity: dim ? 0.22 : 1 }}
                    onClick={() => {
                      if (!drag.current?.moved) onSelect(code);
                    }}
                    onMouseEnter={() => setHover(code)}
                    onMouseLeave={() => setHover(null)}
                    role="button"
                    aria-label={sp.title}
                  >
                    <path
                      ref={(el) => {
                        refs.current[code] = el;
                      }}
                      d={sp.d}
                      fill={fill}
                      fillOpacity={op}
                      stroke={zone && !dim ? ZONE_COLORS[st.zone] : BORDER}
                      strokeWidth={zone && !dim ? 1.3 : 0.9}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </g>
            {selected &&
              STATE_PATHS.filter((sp) => sp.code === selected).map((sp) => (
                <path
                  key="sel"
                  d={sp.d}
                  fill="none"
                  stroke="#10e87a"
                  strokeWidth={2.2}
                  vectorEffect="non-scaling-stroke"
                  filter="url(#glow)"
                  pointerEvents="none"
                />
              ))}
            {hover &&
              hover !== selected &&
              STATE_PATHS.filter((sp) => sp.code === hover).map((sp) => (
                <path
                  key="hov"
                  d={sp.d}
                  fill="none"
                  stroke="rgba(241,245,249,0.9)"
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              ))}
            {STATE_PATHS.map((sp) =>
              centers[sp.code] ? (
                <text
                  key={"t" + sp.code}
                  x={centers[sp.code].x}
                  y={centers[sp.code].y + 3.5 / k}
                  textAnchor="middle"
                  fontSize={10.5 / Math.sqrt(k)}
                  strokeWidth={2.6 / Math.sqrt(k)}
                  fontWeight={700}
                  letterSpacing="0.04em"
                  fill={selected === sp.code ? "#ffffff" : hover === sp.code ? "#ffffff" : "rgba(226,232,240,0.9)"}
                  pointerEvents="none"
                  className="map-label"
                >
                  {sp.code === "FC" ? "FCT" : sp.code}
                </text>
              ) : null,
            )}
          </g>
        </svg>

        {/* Zoom controls */}
        <div className="absolute right-2.5 top-2.5 flex flex-row items-center gap-1 sm:right-3 sm:top-3 sm:flex-col sm:gap-1.5">
          <button aria-label="Zoom in" onClick={() => zoomTo(k * 1.5)} className={btn}>
            +
          </button>
          <button aria-label="Zoom out" onClick={() => zoomTo(k / 1.5)} className={btn}>
            −
          </button>
          <button aria-label="Reset view" onClick={reset} className={btn + " text-[11px]"} title="Reset">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <span className="ml-0.5 text-center font-mono text-[10px] tabular-nums text-slate-400 sm:ml-0 sm:mt-0.5">{k.toFixed(1)}×</span>
        </div>

        {/* Floating State HUD */}
        <div className="pointer-events-none absolute bottom-3 right-3 hidden w-[224px] rounded-[16px] glass-strong p-3 text-xs sm:block">
          {info && fs ? (
            <div key={info.code} className="rise">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[14px] font-semibold tracking-tight text-white">{info.name}</span>
                <span className="shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-slate-300">NG-{info.code}</span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ZONE_COLORS[info.zone] }} />
                {info.zone} · {info.capital}
              </p>
              {fs.govOffCycle ? (
                <p className="mt-2 rounded-lg bg-white/[0.05] px-2 py-1 text-[10.5px] text-slate-400">
                  {info.code === "FC" ? "FCT has no governorship race" : "Off-cycle governorship state"}
                </p>
              ) : fs.leader ? (
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10.5px] text-emerald-300">Citizen-verified lead</span>
                  <PartyBadge id={fs.leader} small />
                </div>
              ) : fs.pendingLeader ? (
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10.5px] text-amber-300">Leading (unverified)</span>
                  <PartyBadge id={fs.pendingLeader} small />
                </div>
              ) : null}
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                {[
                  ["LGAs", fs.lgas],
                  ["Wards", fs.wards],
                  ["PUs", fs.puTotal],
                ].map(([kk, v]) => (
                  <div key={kk as string} className="rounded-[10px] bg-white/[0.05] py-1.5">
                    <p className="text-[12.5px] font-semibold tabular-nums text-white">{fmt(v as number)}</p>
                    <p className="text-[9px] uppercase tracking-wider text-slate-500">{kk}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[11px] tabular-nums">
                <span className="text-slate-500">Reported</span>
                <span className="text-slate-200">
                  {fmt(fs.reported)} <span className="text-slate-500">· {pct(fs.reported, fs.puTotal)}</span>
                </span>
              </div>
              {selected === info.code && (
                <div className="pointer-events-auto mt-2 flex justify-end">
                  <ShareButton scope="state" id={info.code} tier={tier} title={info.name + " · state snapshot"} up />
                </div>
              )}
            </div>
          ) : (
            <div>
              <p className="label-caps">State HUD</p>
              <p className="mt-1 text-[11.5px] leading-snug text-slate-400">Hover or tap any state to inspect its INEC LGAs, wards &amp; polling units.</p>
            </div>
          )}
        </div>
      </div>

      {/* Google/AP-style Map Legend */}
      {!hideLegend && (mode !== "pulse" ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-[11.5px] text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center gap-0.5">
                <span className="h-2.5 w-3.5 rounded-sm bg-[#0ea5e9]" />
                <span className="h-2.5 w-3.5 rounded-sm bg-[#10b981]" />
              </span>
              <span className="text-slate-200">Won (citizen-verified)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-4 rounded-sm border border-sky-400/60"
                style={{ backgroundImage: "repeating-linear-gradient(45deg, rgba(14,165,233,0.45) 0 3px, rgba(14,165,233,0.12) 3px 6px)" }}
              />
              <span>Leads</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-4 rounded-sm border border-rose-500/60"
                style={{ backgroundImage: "repeating-linear-gradient(45deg, rgba(244,63,94,0.6) 0 3px, rgba(76,29,44,0.7) 3px 6px)" }}
              />
              <span>Disputed</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-emerald-500/30 bg-[#0d241b]" />
              <span>No results yet</span>
            </span>
            {(tier === "governorship" || tier === "assembly") && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-4 rounded-sm border border-slate-700"
                  style={{ backgroundImage: "repeating-linear-gradient(-45deg, rgba(51,65,85,0.45) 0 2px, #121824 2px 5px)" }}
                />
                <span>{tier === "assembly" ? "No Assembly (FCT)" : "Off-cycle"}</span>
              </span>
            )}
          </div>
          <span className="font-mono text-[10.5px] text-slate-500">{PARTIES.length} INEC parties</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11.5px] text-slate-400">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm bg-sky-400" />Normal activity</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm bg-amber-400" />BVAS / Late materials alert</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm bg-rose-500" />Incident flagged</span>
        </div>
      ))}
    </div>
  );
}

export function ZoneGrid({
  states,
  zone,
  onZone,
  stateZone,
}: {
  states: StateResult[];
  zone: Zone | null;
  onZone: (z: Zone | null) => void;
  stateZone: (code: string) => Zone | undefined;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {ZONES.map((z) => {
        const ss = states.filter((s) => stateZone(s.code) === z);
        const pu = ss.reduce((n, s) => n + s.puTotal, 0);
        const rep = ss.reduce((n, s) => n + s.reported, 0);
        const on = zone === z;
        return (
          <button
            key={z}
            onClick={() => onZone(on ? null : z)}
            className={"glide press rounded-[14px] p-3 text-left " + (on ? "bg-white/[0.09] ring-1 ring-inset" : "card-inset hover:bg-white/[0.06]")}
            style={on ? { boxShadow: "inset 0 0 0 1px " + ZONE_COLORS[z] + "99, 0 0 24px -8px " + ZONE_COLORS[z] } : undefined}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ZONE_COLORS[z], boxShadow: "0 0 8px " + ZONE_COLORS[z] }} />
                {z}
              </span>
              <span className="text-[10px] tabular-nums text-slate-500">{ss.length}</span>
            </div>
            <p className="mt-1.5 text-[16px] font-semibold leading-none tabular-nums text-white">
              {fmt(pu)} <span className="text-[10px] font-normal text-slate-500">PUs</span>
            </p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full glide" style={{ width: Math.max(rep ? 2 : 0, (rep / Math.max(1, pu)) * 100) + "%", backgroundColor: ZONE_COLORS[z] }} />
            </div>
            <p className="mt-1 text-[10px] tabular-nums text-slate-500">{pct(rep, pu)} reporting</p>
          </button>
        );
      })}
    </div>
  );
}
