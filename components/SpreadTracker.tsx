"use client";

import { useMemo, useState } from "react";
import { PARTY_BY_ID, STATES, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import type { Spread } from "@/lib/spread";
import { CandidateAvatar, PartyLogo, fmt } from "./ui";

const pc = (x: number) => (x * 100).toFixed(1) + "%";

export default function SpreadTracker({ spread, tier, race, stateCode, onPickState, onTier }: { spread: Spread | null; tier: TierId; race: Race; stateCode: string | null; onPickState: (c: string) => void; onTier: (t: TierId) => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const rows = useMemo(() => {
    if (!spread) return [];
    const cand = new Map(race.candidates.map((c) => [c.party, c]));
    const rank = (p: string) => { const c = cand.get(p); return c?.portrait ? 0 : c?.name ? 1 : 2; };
    return [...spread.candidates]
      .filter((c) => race.parties.length === 0 || race.parties.includes(c.party) || c.votes > 0)
      .sort((a, b) => b.units - a.units || b.votes - a.votes || rank(a.party) - rank(b.party))
      .map((c) => ({ ...c, cand: cand.get(c.party) }));
  }, [spread, race]);

  if (tier !== "presidential" && tier !== "governorship") {
    return (
      <div className="flex h-full flex-col justify-center gap-3 rounded-[16px] card-inset p-5">
        <p className="text-[14px] font-semibold text-white">Spread rule applies to executive races</p>
        <p className="text-[12.5px] leading-relaxed text-slate-400">The Constitution adds a 25% geographic spread test only for the Presidential (s.134) and Governorship (s.179) elections. Senate, House of Reps and councillorship are decided by simple plurality.</p>
        <div className="flex gap-2">
          <button onClick={() => onTier("presidential")} className="glide press rounded-full bg-white/[0.08] px-3.5 py-2 text-[12px] font-medium text-white hairline">Presidential spread</button>
          <button onClick={() => onTier("governorship")} className="glide press rounded-full bg-white/[0.08] px-3.5 py-2 text-[12px] font-medium text-white hairline">Governorship spread</button>
        </div>
      </div>
    );
  }

  if (!spread) {
    return (
      <div className="flex h-full flex-col justify-center gap-3 rounded-[16px] card-inset p-5">
        <p className="text-[14px] font-semibold text-white">Select a state to track the governorship spread</p>
        <p className="text-[12.5px] leading-relaxed text-slate-400">A governor needs the most votes <span className="text-white">and</span> at least 25% of votes in two-thirds of the state&apos;s LGAs — the threshold is computed from the official INEC LGA count.</p>
        <select value={stateCode ?? ""} onChange={(e) => e.target.value && onPickState(e.target.value)} className="glide w-full appearance-none rounded-full bg-white/[0.06] px-4 py-2.5 text-[13px] text-white outline-none hairline">
          <option value="">Choose a state…</option>
          {[...STATES].sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
      </div>
    );
  }

  const leader = rows[0];
  const sel = rows.find((r) => r.party === focus) ?? leader;
  const awaiting = spread.totalValid === 0;
  const shown = all ? rows : rows.slice(0, 5);
  const markPct = (spread.threshold / Math.max(1, spread.units)) * 100;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Threshold", spread.threshold + " / " + spread.units, spread.unitLabel + " at ≥ 25%"],
          ["Reporting", spread.reportingUnits + " / " + spread.units, spread.unitLabel + " with verified PUs"],
          ["Projected", spread.projectedWinner ?? "—", spread.projectedWinner ? "plurality + spread met" : awaiting ? "awaiting reports" : "no one meets both tests"],
        ].map(([k, v, s]) => (
          <div key={k} className="card-inset px-3 py-2.5">
            <p className="label-caps">{k}</p>
            <p className="display mt-1 text-[20px] leading-none tabular-nums text-white">{v}</p>
            <p className="mt-1 truncate text-[10.5px] text-slate-500">{s}</p>
          </div>
        ))}
      </div>

      {awaiting && (
        <div className="flex items-center gap-2.5 rounded-[14px] bg-amber-400/[0.07] px-3.5 py-2.5 text-[12px] text-amber-200 ring-1 ring-amber-400/20">
          <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
          Awaiting Election Day Reports — every candidate starts at 0 of {spread.threshold} {spread.unitLabel}.
        </div>
      )}

      <div className="space-y-1">
        {shown.map((r) => {
          const p = PARTY_BY_ID[r.party];
          const on = sel?.party === r.party;
          const name = r.cand?.name ? titleCase(r.cand.name) : p?.name ?? r.party;
          return (
            <button key={r.party} onClick={() => setFocus(r.party)} className={"glide flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left " + (on ? "bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "hover:bg-white/[0.04]")}>
              {r.cand ? <CandidateAvatar src={r.cand.portrait?.src} partyId={r.party} label={r.cand.name ? name : ""} size={34} /> : <PartyLogo id={r.party} size={34} />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-white">{name} <span className="font-normal text-slate-500">· {r.party}</span></span>
                  <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-white">{r.units}<span className="text-slate-500"> / {spread.threshold}</span></span>
                </div>
                <div className="relative mt-1.5 h-[6px] rounded-full bg-white/[0.06]">
                  <div className="glide absolute inset-y-0 left-0 rounded-full" style={{ width: (r.units / Math.max(1, spread.units)) * 100 + "%", backgroundColor: p?.color ?? "#64748b" }} />
                  <span className="absolute -top-[3px] h-[12px] w-[2px] rounded bg-white/70" style={{ left: "calc(" + markPct + "% - 1px)" }} title={"Threshold: " + spread.threshold} />
                </div>
                <div className="mt-1 flex justify-between text-[10.5px] tabular-nums text-slate-500">
                  <span>{fmt(r.votes)} votes · {pc(r.share)}</span>
                  <span className={r.meetsSpread ? "text-emerald-300" : ""}>{r.meetsSpread ? "✓ spread met" : Math.max(0, spread.threshold - r.units) + " more needed"}{r.plurality ? " · plurality" : ""}</span>
                </div>
              </div>
            </button>
          );
        })}
        {rows.length > 5 && <button onClick={() => setAll(!all)} className="w-full py-1 text-center text-[11.5px] text-slate-400 hover:text-white">{all ? "Show top 5" : "Show all " + rows.length + " candidates"}</button>}
      </div>

      {sel && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label-caps">{sel.party} · ≥ 25% by {spread.kind === "presidential" ? "state" : "LGA"}</p>
            <span className="flex items-center gap-3 text-[10.5px] text-slate-500">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-[3px] bg-emerald-400" />≥ 25%</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-[3px] bg-slate-500/60" />&lt; 25%</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-[3px] ring-1 ring-white/15" />no reports</span>
            </span>
          </div>
          <div className={"grid gap-1 " + (spread.kind === "presidential" ? "grid-cols-[repeat(auto-fill,minmax(44px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(52px,1fr))]")}>
            {spread.perUnit.map((u) => {
              const share = u.shares[sel.party] ?? 0;
              const ok = u.totalValid > 0 && share >= 0.25;
              const label = spread.kind === "presidential" ? (u.code === "FC" ? "FCT" : u.code) : titleCase(u.name).slice(0, 7);
              return (
                <button key={u.code} onClick={() => spread.kind === "presidential" && onPickState(u.code)} title={titleCase(u.name) + (u.totalValid ? " · " + sel.party + " " + pc(share) : " · no verified reports")}
                  className={"glide rounded-[8px] px-1 py-1.5 text-center font-mono text-[10px] font-semibold " + (ok ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40" : u.totalValid ? "bg-slate-500/20 text-slate-300" : "text-slate-500 ring-1 ring-white/[0.08] hover:text-slate-300")}>
                  <span className="block truncate">{label}</span>
                  <span className="block text-[9px] font-normal tabular-nums opacity-80">{u.totalValid ? Math.round(share * 100) + "%" : "—"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="text-[10.5px] leading-relaxed text-slate-500">
        {spread.kind === "presidential" ? "1999 Constitution s.134: most votes and ≥ 25% in at least two-thirds of the 36 states + FCT (24 of 37)." : "1999 Constitution s.179: most votes and ≥ 25% in at least two-thirds of " + spread.scopeName + "'s " + spread.units + " LGAs (⌈⅔ × " + spread.units + "⌉ = " + spread.threshold + ")."} Counts Citizen-Verified PUs only.
      </p>
    </div>
  );
}
