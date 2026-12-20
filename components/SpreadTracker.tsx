"use client";

import { useMemo, useState } from "react";
import { PARTY_BY_ID, STATES, titleCase, type TierId } from "@/lib/data";
import type { Race } from "@/lib/candidates";
import type { Spread } from "@/lib/spread";
import { CandidateAvatar } from "./CandidateAvatar";
import { PartyLogo, fmt } from "./ui";
import { Button } from "./ui/button";

const pc = (x: number) => (x * 100).toFixed(1) + "%";

export default function SpreadTracker({
  spread,
  tier,
  race,
  stateCode,
  onPickState,
  onTier,
}: {
  spread: Spread | null;
  tier: TierId;
  race: Race;
  stateCode: string | null;
  onPickState: (c: string) => void;
  onTier: (t: TierId) => void;
}) {
  const [focus, setFocus] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const rows = useMemo(() => {
    if (!spread) return [];
    const cand = new Map(race.candidates.map((c) => [c.party, c]));
    const rank = (p: string) => {
      const c = cand.get(p);
      return c?.portrait ? 0 : c?.name ? 1 : 2;
    };
    return [...spread.candidates]
      .filter((c) => race.parties.length === 0 || race.parties.includes(c.party) || c.votes > 0)
      .sort((a, b) => b.units - a.units || b.votes - a.votes || rank(a.party) - rank(b.party))
      .map((c) => ({ ...c, cand: cand.get(c.party) }));
  }, [spread, race]);

  if (tier !== "presidential" && tier !== "governorship") {
    return (
      <div className="flex flex-col gap-3 rounded-md border border-border bg-background/40 p-5">
        <p className="text-[13.5px] font-semibold text-foreground">Spread rule applies to executive races</p>
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          The Constitution adds a 25% geographic spread test only for Presidential (s.134) and Governorship (s.179) elections.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onTier("presidential")}>
            Presidential spread
          </Button>
          <Button variant="outline" size="sm" onClick={() => onTier("governorship")}>
            Governorship spread
          </Button>
        </div>
      </div>
    );
  }

  if (!spread) {
    return (
      <div className="flex flex-col gap-3 rounded-md border border-border bg-background/40 p-5">
        <p className="text-[13.5px] font-semibold text-foreground">Select a state to track the governorship spread</p>
        <select
          value={stateCode ?? ""}
          onChange={(e) => e.target.value && onPickState(e.target.value)}
          className="h-9 max-w-xs rounded-md border border-input bg-card px-3 text-[12.5px] text-foreground outline-none focus:border-info"
        >
          <option value="">Choose a state…</option>
          {[...STATES].sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const leader = rows[0];
  const sel = rows.find((r) => r.party === focus) ?? leader;
  const awaiting = spread.totalValid === 0;
  const shown = all ? rows : rows.slice(0, 5);
  const markPct = Math.min(100, Math.max(0, (spread.threshold / Math.max(1, spread.units, spread.threshold)) * 100));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-background/40">
        {[
          ["Threshold", spread.threshold + " / " + spread.units, spread.unitLabel + " ≥25%"],
          ["Reporting", spread.reportingUnits + " / " + spread.units, spread.unitLabel + " verified"],
          ["Projected", spread.projectedWinner ?? "—", spread.projectedWinner ? "both tests met" : awaiting ? "awaiting reports" : "pending spread"],
        ].map(([k, v, s]) => (
          <div key={k} className="px-3.5 py-2.5">
            <p className="label-caps">{k}</p>
            <p className="mt-1 font-mono text-[18px] font-bold leading-none tabular-nums text-foreground">{v}</p>
            <p className="mt-1 truncate text-[10.5px] text-muted-foreground">{s}</p>
          </div>
        ))}
      </div>

      {awaiting && (
        <p className="text-[12px] text-amber-300">
          Awaiting Election Day Reports — every candidate starts at 0 of {spread.threshold} {spread.unitLabel}.
        </p>
      )}

      <div className="divide-y divide-border/70">
        {shown.map((r) => {
          const p = PARTY_BY_ID[r.party];
          const on = sel?.party === r.party;
          const name = r.cand?.name ? titleCase(r.cand.name) : p?.name ?? r.party;
          return (
            <button
              key={r.party}
              type="button"
              onClick={() => setFocus(r.party)}
              className={
                "flex w-full cursor-pointer items-center gap-3 px-2 py-2.5 text-left transition-colors " +
                (on ? "bg-accent/60" : "hover:bg-muted/40")
              }
            >
              {r.cand ? <CandidateAvatar src={r.cand.portrait?.src} partyId={r.party} label={r.cand.name ? name : ""} size={32} /> : <PartyLogo id={r.party} size={32} />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-foreground">
                    {name} <span className="font-normal text-muted-foreground">· {r.party}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[12.5px] font-semibold tabular-nums text-foreground">
                    {r.units}
                    <span className="text-muted-foreground"> / {spread.threshold}</span>
                  </span>
                </div>
                <div className="relative mt-1.5 h-1.5 rounded-xs bg-muted">
                  <div className="absolute inset-y-0 left-0" style={{ width: (r.units / Math.max(1, spread.units)) * 100 + "%", backgroundColor: p?.color ?? "#64748b" }} />
                  <span className="absolute -top-[3px] h-[12px] w-[2px] bg-foreground" style={{ left: "calc(" + markPct + "% - 1px)" }} />
                </div>
                <div className="mt-1 flex justify-between font-mono text-[10.5px] tabular-nums text-muted-foreground">
                  <span>{fmt(r.votes)} votes · {pc(r.share)}</span>
                  <span className={r.meetsSpread ? "text-emerald-300" : ""}>
                    {r.meetsSpread ? "spread met" : Math.max(0, spread.threshold - r.units) + " more"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
        {rows.length > 5 && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="w-full cursor-pointer py-2 text-center text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
          >
            {all ? "Show top 5" : "Show all " + rows.length + " candidates"}
          </button>
        )}
      </div>

      {sel && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label-caps">{sel.party} · ≥25% by {spread.kind === "presidential" ? "state" : "LGA"}</p>
            <span className="flex items-center gap-3 text-[10.5px] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-verified" />≥25%</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-slate-500/70" />&lt;25%</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-border" />none</span>
            </span>
          </div>
          <div className={"grid gap-1 " + (spread.kind === "presidential" ? "grid-cols-[repeat(auto-fill,minmax(44px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(52px,1fr))]")}>
            {spread.perUnit.map((u) => {
              const share = u.shares[sel.party] ?? 0;
              const ok = u.totalValid > 0 && share >= 0.25;
              const label = spread.kind === "presidential" ? (u.code === "FC" ? "FCT" : u.code) : titleCase(u.name).slice(0, 7);
              return (
                <button
                  key={u.code}
                  type="button"
                  onClick={() => spread.kind === "presidential" && onPickState(u.code)}
                  title={titleCase(u.name) + (u.totalValid ? " · " + sel.party + " " + pc(share) : " · no verified reports")}
                  className={
                    "cursor-pointer rounded-sm border px-1 py-1.5 text-center font-mono text-[10px] font-semibold transition-colors " +
                    (ok
                      ? "border-verified/40 bg-verified/20 text-emerald-200"
                      : u.totalValid
                        ? "border-border bg-muted text-foreground/80"
                        : "border-border/70 text-muted-foreground hover:text-foreground")
                  }
                >
                  <span className="block truncate">{label}</span>
                  <span className="block text-[9px] font-normal tabular-nums opacity-80">{u.totalValid ? Math.round(share * 100) + "%" : "—"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
