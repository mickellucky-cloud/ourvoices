"use client";

import { PARTY_BY_ID, STATES, ZONES, type Zone } from "@/lib/data";
import type { StateResult } from "@/lib/store";

const TILE = 60;
const GAP = 6;
const ZONE_COLORS: Record<Zone, string> = {
  "North Central": "#64748b",
  "North East": "#0ea5e9",
  "North West": "#22c55e",
  "South East": "#f59e0b",
  "South South": "#ec4899",
  "South West": "#8b5cf6",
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
  const byCode = new Map(states.map((s) => [s.code, s]));
  const cols = 8;
  const rows = 7;
  const w = cols * (TILE + GAP);
  const h = rows * (TILE + GAP);

  return (
    <svg viewBox={"-4 -4 " + (w + 8) + " " + (h + 8)} className="h-auto w-full" role="img" aria-label="Tile map of Nigeria's 36 states and FCT">
      {STATES.map((st) => {
        const r = byCode.get(st.code);
        const x = st.col * (TILE + GAP) + (st.row % 2 ? (TILE + GAP) / 2 : 0) * 0;
        const y = st.row * (TILE + GAP);
        let fill = "#e2e8f0";
        let opacity = 1;
        if (r) {
          if (mode === "leader") {
            if (r.leader) {
              fill = PARTY_BY_ID[r.leader].color;
              opacity = 0.35 + Math.min(1, r.leaderShare * 1.4) * 0.65;
            }
          } else {
            fill = "#008751";
            opacity = 0.12 + r.coverage * 0.88;
          }
        }
        const dimmed = zone && st.zone !== zone;
        const isSel = selected === st.code;
        return (
          <g
            key={st.code}
            className="tile"
            onClick={() => onSelect(st.code)}
            style={{ opacity: dimmed ? 0.18 : 1 }}
            role="button"
            aria-label={st.name}
          >
            <title>
              {st.name + " (" + st.zone + ")" + (r ? " — " + Math.round(r.coverage * 100) + "% PUs reporting" + (r.leader ? ", leading: " + PARTY_BY_ID[r.leader].short : "") : "")}
            </title>
            <rect x={x} y={y} width={TILE} height={TILE} rx={12} fill="#ffffff" />
            <rect x={x} y={y} width={TILE} height={TILE} rx={12} fill={fill} fillOpacity={opacity} />
            <rect x={x + 6} y={y + TILE - 7} width={TILE - 12} height={3} rx={1.5} fill={ZONE_COLORS[st.zone]} opacity={0.9} />
            {isSel && <rect x={x - 3} y={y - 3} width={TILE + 6} height={TILE + 6} rx={14} fill="none" stroke="#0b1220" strokeWidth={3} />}
            <text x={x + TILE / 2} y={y + 25} textAnchor="middle" className="select-none" fontSize={16} fontWeight={800} fill={opacity > 0.55 && mode === "leader" && r?.leader ? "#fff" : "#0b1220"}>
              {st.code}
            </text>
            <text x={x + TILE / 2} y={y + 42} textAnchor="middle" className="select-none" fontSize={10} fontWeight={600} fill={opacity > 0.55 && mode === "leader" && r?.leader ? "#ffffffcc" : "#334155"}>
              {r ? (mode === "leader" ? (r.leader ? PARTY_BY_ID[r.leader].short + " " + Math.round(r.leaderShare * 100) + "%" : "—") : Math.round(r.coverage * 100) + "%") : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ZoneLegend({ zone, onZone }: { zone: Zone | null; onZone: (z: Zone | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button onClick={() => onZone(null)} className={"rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 " + (zone === null ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200")}>
        All zones
      </button>
      {ZONES.map((z) => (
        <button
          key={z}
          onClick={() => onZone(zone === z ? null : z)}
          className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 " + (zone === z ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200")}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ZONE_COLORS[z] }} />
          {z}
        </button>
      ))}
    </div>
  );
}
