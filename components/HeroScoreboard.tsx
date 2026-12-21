"use client";

import { motion } from "motion/react";
import { PARTY_BY_ID, titleCase, type TierId } from "@/lib/data";
import { ASSEMBLY, assemblyStateSlates, type InecCandidate } from "@/lib/candidates";
import type { ResultsPayload, Tally } from "@/lib/store";
import { AnimatedNumber } from "./AnimatedNumber";
import { CandidateAvatar } from "./CandidateAvatar";
import type { CandidateModalPayload } from "./CandidateProfileModal";
import ShareButton from "./ShareButtons";
import { PartyLogo, fmt, pct } from "./ui";

export function rankCandidates(cs: InecCandidate[], t: Tally) {
  const tier = (c: InecCandidate) => (c.portrait ? 0 : c.name ? 1 : 2);
  return [...cs].sort((a, b) => {
    const dv = (t.votes[b.party] ?? 0) - (t.votes[a.party] ?? 0);
    if (dv) return dv;
    return tier(a) - tier(b);
  });
}

function CandidatePortraitPanel({
  c,
  votes,
  totalValid,
  spreadUnits,
  spreadThreshold,
  spreadUnitWord,
  isLeading,
  onSelect,
}: {
  c: InecCandidate;
  votes: number;
  totalValid: number;
  spreadUnits: number | null;
  spreadThreshold: number | null;
  spreadUnitWord: string;
  align?: "left" | "right";
  isLeading?: boolean;
  onSelect?: () => void;
}) {
  const p = PARTY_BY_ID[c.party];
  const color = p?.color ?? "#38bdf8";
  const display = c.name ? titleCase(c.name) : "Pending court order";
  const shortName = c.name ? titleCase(c.name.split(" ").slice(0, 2).join(" ")) : "Court order";
  const shareNum = totalValid ? (votes / totalValid) * 100 : 0;
  const share = shareNum.toFixed(1) + "%";

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative min-w-0 w-full cursor-pointer overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-[#091c14]/95 via-[#05120c]/95 to-[#030b08]/98 p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_34px_-22px_rgba(0,0,0,0.95)] transition-all hover:border-white/25 hover:brightness-110 active:scale-[0.99] sm:p-5"
      style={{ borderTopColor: color + "aa" }}
    >
      {/* Ambient party-colored radial spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full blur-3xl transition-opacity duration-300 group-hover:opacity-100"
        style={{ backgroundColor: color, opacity: 0.16 }}
      />

      {/* Mobile: tight horizontal broadcast row; Desktop: spacious balanced editorial card */}
      <div className="relative flex items-center gap-3.5 sm:gap-4">
        <div className="shrink-0">
          <CandidateAvatar
            src={c.portrait?.src}
            partyId={c.party}
            label={c.name ? display : ""}
            size={64}
            isSlate={c.isSlate}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-bold uppercase tracking-wider text-white"
              style={{ borderColor: color + "55", backgroundColor: color + "1a" }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
              {c.party}
            </span>
            {isLeading && votes > 0 && (
              <span className="inline-flex items-center rounded-full border border-amber-300/35 bg-amber-400/12 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-200">
                Leading
              </span>
            )}
          </div>

          <h3 className="font-display mt-1.5 truncate text-[16px] font-bold leading-tight tracking-[-0.015em] text-white group-hover:text-[#6bf8ac] sm:text-[20px]">
            <span className="sm:hidden">{shortName}</span>
            <span className="hidden sm:inline">{display}</span>
          </h3>

          {c.runningMate && (
            <p className="mt-0.5 truncate text-[11px] text-slate-400 sm:text-[11.5px]">
              Mate: {titleCase(c.runningMate)}
            </p>
          )}

          {/* Mobile vote share bar */}
          <div className="mt-2 sm:hidden">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: Math.min(100, shareNum) + "%", backgroundColor: color }}
              />
            </div>
            {spreadUnits !== null && spreadThreshold !== null && (
              <p className="mt-1 font-mono text-[10.5px] tabular-nums text-slate-400">
                <span className="font-semibold text-slate-200">{spreadUnits}</span>/{spreadThreshold} {spreadUnitWord} ≥25%
              </p>
            )}
          </div>
        </div>

        {/* Mobile right-aligned numeric readout */}
        <div className="shrink-0 text-right sm:hidden">
          <p className="font-display text-[23px] font-extrabold leading-none tracking-tight tabular-nums text-white">
            <AnimatedNumber value={votes} />
          </p>
          <p className="mt-1 font-mono text-[12px] font-bold tabular-nums" style={{ color }}>
            <AnimatedNumber value={shareNum} decimals={1} suffix="%" />
          </p>
        </div>
      </div>

      {/* Desktop bottom vote readout + share progress bar */}
      <div className="relative mt-4 hidden border-t border-white/10 pt-3.5 sm:block">
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[36px] font-extrabold leading-none tracking-tight tabular-nums text-white">
              <AnimatedNumber value={votes} />
            </span>
            <span className="font-mono text-[15px] font-bold tabular-nums" style={{ color }}>
              <AnimatedNumber value={shareNum} decimals={1} suffix="%" />
            </span>
          </div>
          {spreadUnits !== null && spreadThreshold !== null && (
            <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] tabular-nums text-slate-300">
              <span className="font-bold text-white">{spreadUnits}</span> / {spreadThreshold} {spreadUnitWord} ≥25%
            </span>
          )}
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: Math.min(100, shareNum) + "%",
              background: `linear-gradient(90deg, ${color}cc, ${color})`,
              boxShadow: shareNum > 0 ? `0 0 12px ${color}66` : undefined,
            }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px]">
          <span className="truncate text-slate-400">{p?.name ?? ""}</span>
          <span className="shrink-0 font-semibold text-sky-300 group-hover:underline">Profile &amp; bio →</span>
        </div>
      </div>
    </button>
  );
}

function SplitThresholdBar({
  leftCount,
  leftColor,
  leftLabel,
  rightCount,
  rightColor,
  rightLabel,
  total,
  threshold,
  thresholdLabel,
  centerCaption,
}: {
  leftCount: number;
  leftColor: string;
  leftLabel: string;
  rightCount: number;
  rightColor: string;
  rightLabel: string;
  total: number;
  threshold: number | null;
  thresholdLabel?: string;
  centerCaption: string;
}) {
  const safeTotal = Math.max(1, total, threshold ?? 0);
  const leftPct = Math.min(100, (leftCount / safeTotal) * 100);
  const rightPct = Math.min(100 - leftPct, (rightCount / safeTotal) * 100);
  const tickPct = threshold ? Math.min(100, Math.max(0, (threshold / safeTotal) * 100)) : null;

  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-black/25 p-3.5 sm:p-4">
      {tickPct !== null && (
        <div className="relative mb-2 h-5">
          <div
            className="absolute -translate-x-1/2 whitespace-nowrap text-center font-mono text-[11px]"
            style={{ left: Math.min(86, Math.max(14, tickPct)) + "%" }}
          >
            <span className="rounded-full border border-white/20 bg-[#0b1f17] px-2 py-0.5 font-bold tabular-nums text-white shadow-sm">
              {threshold}
              {thresholdLabel && (
                <span className="ml-1.5 hidden font-sans font-medium text-slate-300 sm:inline">{thresholdLabel}</span>
              )}
            </span>
          </div>
        </div>
      )}

      <div className="relative h-3.5 w-full overflow-hidden rounded-full border border-white/10 bg-white/[0.06]">
        {leftPct > 0 && (
          <div
            className="absolute inset-y-0 left-0 rounded-l-full transition-all duration-500"
            style={{
              width: leftPct + "%",
              background: `linear-gradient(90deg, ${leftColor}aa, ${leftColor})`,
              boxShadow: `0 0 14px ${leftColor}55`,
            }}
          />
        )}
        {rightPct > 0 && (
          <div
            className="absolute inset-y-0 right-0 rounded-r-full transition-all duration-500"
            style={{
              width: rightPct + "%",
              background: `linear-gradient(270deg, ${rightColor}aa, ${rightColor})`,
              boxShadow: `0 0 14px ${rightColor}55`,
            }}
          />
        )}
        {tickPct !== null && (
          <div
            className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            style={{ left: tickPct + "%" }}
          />
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-white">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: leftColor }} />
          {leftLabel}
        </span>
        <span className="text-center text-slate-400">{centerCaption}</span>
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-white">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: rightColor }} />
          {rightLabel}
        </span>
      </div>
    </div>
  );
}

export default function HeroScoreboard({
  data,
  tier,
  onClearState,
  onSelectCandidate,
}: {
  data: ResultsPayload;
  tier: TierId;
  stateCode?: string | null;
  onClearState: () => void;
  onSelectCandidate?: (payload: CandidateModalPayload) => void;
}) {
  const scopeTally = data.selectedState ? data.selectedState.tally : data.national;
  const shareScope = data.selectedState ? "state" : "national";
  const shareId = data.selectedState ? data.selectedState.code : "NG";

  // 1. COUNCILLORSHIP
  if (tier === "councillorship") {
    return (
      <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="label-caps">Local Government · SIEC</p>
            <h1 className="mt-1 text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
              Councillorship results{data.selectedState ? " · " + data.selectedState.name : ""}
            </h1>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
              Run by State Independent Electoral Commissions (SIECs), not INEC — official candidate lists pending. Citizen polling-unit evidence and ward tallies appear here as elections are conducted.
            </p>
          </div>
          <div className="border-l border-border pl-4 text-right">
            <p className="label-caps">PUs reported</p>
            <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-foreground">
              {fmt(scopeTally.reported)}{" "}
              <span className="text-[13px] font-normal text-muted-foreground">/ {fmt(scopeTally.puTotal)}</span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 1b. STATE HOUSE OF ASSEMBLY (993 seats across 36 states; FCT has none)
  if (tier === "assembly") {
    const seats = data.seats;
    const isFct = data.selectedState?.code === "FC";
    const assemblyMeta = data.selectedState && !isFct ? ASSEMBLY.states[data.selectedState.code] : null;
    const slates = assemblyStateSlates(data.selectedState?.code, data.race.constituency);
    const totalSeats = assemblyMeta ? assemblyMeta.seats : (seats?.totalSeats ?? ASSEMBLY.totalSeats);
    const called = seats?.called ?? 0;
    const byParty = seats?.byParty ?? [];
    const partyRows =
      byParty.length > 0
        ? byParty.slice(0, 6)
        : [
            { party: "APC", won: 0, leading: 0 },
            { party: "PDP", won: 0, leading: 0 },
            { party: "NDC", won: 0, leading: 0 },
            { party: "ADC", won: 0, leading: 0 },
            { party: "LP", won: 0, leading: 0 },
            { party: "NNPP", won: 0, leading: 0 },
          ];

    return (
      <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
                {assemblyMeta ? assemblyMeta.chamber : "State House of Assembly" + (data.selectedState ? " · " + data.selectedState.name : "")}
              </h1>
              {data.selectedState && (
                <button
                  type="button"
                  onClick={onClearState}
                  className="cursor-pointer rounded-sm border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  All 36 states ×
                </button>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-[12.5px] text-muted-foreground">
              {isFct
                ? "The Federal Capital Territory (FCT Abuja) has no State House of Assembly."
                : assemblyMeta
                  ? `${assemblyMeta.seats} state assembly seats across ${assemblyMeta.lgas} LGAs in ${data.selectedState?.name} · election: 6 Feb 2027 (conducted by INEC) · All ${slates.length} party ballots loaded.`
                  : `993 state constituencies across 36 states · election: 6 Feb 2027 (conducted by INEC) · Click any party slate to inspect platform, leadership & constituency schedule.`}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {!isFct && (
              <div className="text-right">
                <span className="label-caps block">Seats called</span>
                <span className="font-mono text-[26px] font-bold leading-none tabular-nums text-foreground">
                  {called} <span className="text-[14px] font-normal text-muted-foreground">/ {totalSeats}</span>
                </span>
              </div>
            )}
            <ShareButton
              scope={shareScope}
              id={shareId}
              tier="assembly"
              title={(data.selectedState ? data.selectedState.name + " · " : "") + "State House of Assembly"}
            />
          </div>
        </div>

        {!isFct && (
          <>
            <div className="mt-5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-xs bg-muted">
                {byParty.map((row) =>
                  row.won > 0 ? (
                    <div
                      key={row.party}
                      style={{ width: (row.won / Math.max(1, totalSeats)) * 100 + "%", backgroundColor: PARTY_BY_ID[row.party]?.color ?? "#38bdf8" }}
                      title={row.party + ": " + row.won + " seats"}
                    />
                  ) : null,
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-[12px] text-muted-foreground">
                <span>{called > 0 ? called + " of " + totalSeats + " seats citizen-verified" : "Awaiting Election Day reports (6 Feb 2027)"}</span>
                <span className="font-mono tabular-nums">{fmt(scopeTally.reported)} / {fmt(scopeTally.puTotal)} PUs</span>
              </div>
            </div>

            <div className="mt-4 divide-y divide-border/80 rounded-md border border-border bg-background/40">
              {partyRows.map((row) => {
                const party = PARTY_BY_ID[row.party];
                const slate = slates.find((s) => s.party === row.party);
                return (
                  <button
                    key={row.party}
                    type="button"
                    onClick={() => {
                      if (!slate || !onSelectCandidate) return;
                      onSelectCandidate({
                        candidate: slate,
                        tier: "assembly",
                        raceLabel: data.race.label,
                        stateName: data.selectedState?.name ?? "36 States (993 Seats)",
                        votes: scopeTally.votes[row.party] ?? 0,
                        totalValid: scopeTally.totalValid,
                      });
                    }}
                    className="group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <PartyLogo id={row.party} size={24} />
                      <div className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-foreground group-hover:text-info">
                          {party?.name ?? row.party}
                        </span>
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {row.party} · {totalSeats} seats ballot
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <span className="text-[14px] font-bold text-foreground">{row.won}</span>
                      <span className="ml-1 font-sans text-[11.5px] text-muted-foreground">seats</span>
                      {row.leading > 0 && (
                        <span className="ml-2 text-[11px] text-muted-foreground">+{row.leading} leading</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    );
  }

  // 2. SENATE & HOUSE OF REPS
  if (tier === "senate" || tier === "reps") {
    const seats = data.seats;
    const totalSeats = seats?.totalSeats ?? (tier === "senate" ? 109 : 360);
    const threshold = seats?.threshold ?? (tier === "senate" ? 55 : 181);
    const called = seats?.called ?? 0;
    const byParty = seats?.byParty ?? [];

    const leftP = byParty[0]?.party ?? "APC";
    const rightP = byParty[1]?.party ?? (leftP === "PDP" ? "APC" : "PDP");
    const leftWon = byParty.find((x) => x.party === leftP)?.won ?? 0;
    const rightWon = byParty.find((x) => x.party === rightP)?.won ?? 0;
    const leftColor = PARTY_BY_ID[leftP]?.color ?? "#38bdf8";
    const rightColor = PARTY_BY_ID[rightP]?.color ?? "#ef4444";

    const partyRows =
      byParty.length > 0
        ? byParty.slice(0, 6)
        : [
            { party: "APC", won: 0, leading: 0 },
            { party: "PDP", won: 0, leading: 0 },
            { party: "NDC", won: 0, leading: 0 },
            { party: "ADC", won: 0, leading: 0 },
            { party: "LP", won: 0, leading: 0 },
            { party: "NNPP", won: 0, leading: 0 },
          ];

    return (
      <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
                {tier === "senate" ? "Nigerian Senate results" : "House of Representatives results"}
                {data.selectedState ? " · " + data.selectedState.name : ""}
              </h1>
              {data.selectedState && (
                <button
                  type="button"
                  onClick={onClearState}
                  className="cursor-pointer rounded-sm border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  All Nigeria ×
                </button>
              )}
            </div>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Unofficial citizen-monitored results · {totalSeats} seats total ·{" "}
              <span className="font-mono font-semibold text-foreground">{threshold}</span> needed for majority
              {tier === "reps" && (
                <>
                  {" · "}
                  <span className="text-amber-300/90">
                    {data.selectedState?.code === "NI"
                      ? "10 Niger State constituencies pending INEC list"
                      : "350/360 candidate lists loaded (Niger State pending)"}
                  </span>
                </>
              )}
            </p>
          </div>
          <ShareButton scope={shareScope} id={shareId} tier={tier} title={(tier === "senate" ? "Senate" : "House of Reps") + " results"} />
        </div>

        <div className="mt-5 flex items-end justify-between gap-4 border-t border-border pt-5">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-[42px] font-bold leading-none tabular-nums sm:text-[56px]" style={{ color: leftColor }}>
              {leftWon}
            </span>
            <div>
              <span className="block text-[16px] font-bold tracking-tight text-foreground sm:text-[20px]">{leftP}</span>
              <span className="hidden text-[11.5px] text-muted-foreground sm:block">{PARTY_BY_ID[leftP]?.name}</span>
            </div>
          </div>

          <div className="hidden text-center sm:block">
            <span className="label-caps block">Majority</span>
            <span className="font-mono text-[20px] font-bold tabular-nums text-foreground">{threshold}</span>
          </div>

          <div className="flex items-baseline gap-2.5 text-right">
            <div>
              <span className="block text-[16px] font-bold tracking-tight text-foreground sm:text-[20px]">{rightP}</span>
              <span className="hidden text-[11.5px] text-muted-foreground sm:block">{PARTY_BY_ID[rightP]?.name}</span>
            </div>
            <span className="font-mono text-[42px] font-bold leading-none tabular-nums sm:text-[56px]" style={{ color: rightColor }}>
              {rightWon}
            </span>
          </div>
        </div>

        <SplitThresholdBar
          leftCount={leftWon}
          leftColor={leftColor}
          leftLabel={leftP + " · " + leftWon + " won"}
          rightCount={rightWon}
          rightColor={rightColor}
          rightLabel={rightP + " · " + rightWon + " won"}
          total={totalSeats}
          threshold={threshold}
          thresholdLabel="needed for majority"
          centerCaption={
            called > 0
              ? called + " of " + totalSeats + " seats called · " + fmt(scopeTally.reported) + " PUs reported"
              : "0 of " + totalSeats + " seats called · Awaiting Election Day reports"
          }
        />

        <div className="mt-5 divide-y divide-border/80 rounded-md border border-border bg-background/40">
          {partyRows.map((row) => {
            const party = PARTY_BY_ID[row.party];
            return (
              <div key={row.party} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <PartyLogo id={row.party} size={24} />
                  <div className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-foreground">
                      {party?.name ?? row.party}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">{row.party}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono tabular-nums">
                  <span className="text-[14px] font-bold text-foreground">{row.won}</span>
                  <span className="ml-1 font-sans text-[11.5px] text-muted-foreground">seats</span>
                  {row.leading > 0 && (
                    <span className="ml-2 text-[11px] text-muted-foreground">+{row.leading} leading</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // 3. GOVERNORSHIP
  if (tier === "governorship") {
    const seats = data.seats;
    const totalGovStates = seats?.totalSeats ?? 28;
    const called = seats?.called ?? 0;

    if (data.selectedState && data.race.status === "none") {
      return (
        <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
                  Governorship · {data.selectedState.name}
                </h1>
                <button
                  type="button"
                  onClick={onClearState}
                  className="cursor-pointer rounded-sm border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  All 28 states ×
                </button>
              </div>
              <p className="mt-2 max-w-2xl text-[13px] text-muted-foreground">{data.race.note}</p>
            </div>
          </div>
        </section>
      );
    }

    if (data.selectedState && data.race.status === "published" && data.race.candidates.length >= 2) {
      const ranked = rankCandidates(data.race.candidates, scopeTally);
      const c1 = ranked[0];
      const c2 = ranked[1];
      const othersVotes = ranked.slice(2).reduce((n, c) => n + (scopeTally.votes[c.party] ?? 0), 0);
      const sp = data.spread;
      const u1 = sp?.candidates.find((x) => x.party === c1.party)?.units ?? 0;
      const u2 = sp?.candidates.find((x) => x.party === c2.party)?.units ?? 0;
      const th = sp?.threshold ?? null;
      const fallbackLgas = ASSEMBLY.states[data.selectedState.code]?.lgas ?? data.selectedState.lgas.length;
      const units = sp?.units && sp.units > 0 ? sp.units : fallbackLgas;

      return (
        <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[21px] font-bold tracking-tight text-foreground sm:text-[26px]">
                  {data.selectedState.name} Governorship results
                </h1>
                <button
                  type="button"
                  onClick={onClearState}
                  className="cursor-pointer rounded-sm border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  All 28 states ×
                </button>
              </div>
              <p className="mt-1 text-[12.5px] text-muted-foreground">
                To win: plurality + <span className="font-semibold text-foreground">≥25% in {th ?? "⅔"} of {units} LGAs</span>
              </p>
            </div>
            <ShareButton scope="state" id={data.selectedState.code} tier="governorship" title={data.selectedState.name + " Governorship"} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
            <CandidatePortraitPanel
              c={c1}
              votes={scopeTally.votes[c1.party] ?? 0}
              totalValid={scopeTally.totalValid}
              spreadUnits={u1}
              spreadThreshold={th}
              spreadUnitWord="LGAs"
              align="left"
              onSelect={() =>
                onSelectCandidate?.({
                  candidate: c1,
                  tier: "governorship",
                  raceLabel: data.race.label,
                  stateName: data.selectedState?.name ?? null,
                  votes: scopeTally.votes[c1.party] ?? 0,
                  totalValid: scopeTally.totalValid,
                  spreadUnits: u1,
                  spreadThreshold: th,
                  spreadUnitWord: "LGAs",
                })
              }
            />
            <CandidatePortraitPanel
              c={c2}
              votes={scopeTally.votes[c2.party] ?? 0}
              totalValid={scopeTally.totalValid}
              spreadUnits={u2}
              spreadThreshold={th}
              spreadUnitWord="LGAs"
              align="right"
              onSelect={() =>
                onSelectCandidate?.({
                  candidate: c2,
                  tier: "governorship",
                  raceLabel: data.race.label,
                  stateName: data.selectedState?.name ?? null,
                  votes: scopeTally.votes[c2.party] ?? 0,
                  totalValid: scopeTally.totalValid,
                  spreadUnits: u2,
                  spreadThreshold: th,
                  spreadUnitWord: "LGAs",
                })
              }
            />
          </div>

          <SplitThresholdBar
            leftCount={u1}
            leftColor={PARTY_BY_ID[c1.party]?.color ?? "#38bdf8"}
            leftLabel={c1.party + " · " + u1 + " LGAs ≥25%"}
            rightCount={u2}
            rightColor={PARTY_BY_ID[c2.party]?.color ?? "#10b981"}
            rightLabel={c2.party + " · " + u2 + " LGAs ≥25%"}
            total={units}
            threshold={th}
            thresholdLabel="LGAs needed (⅔)"
            centerCaption={
              scopeTally.reported > 0
                ? fmt(scopeTally.reported) + " / " + fmt(scopeTally.puTotal) + " PUs reported · Others (" + (ranked.length - 2) + "): " + fmt(othersVotes)
                : "Awaiting Election Day reports · " + fmt(scopeTally.puTotal) + " INEC polling units"
            }
          />
        </section>
      );
    }

    const byParty = seats?.byParty ?? [];
    const partyRows =
      byParty.length > 0
        ? byParty.slice(0, 6)
        : [
            { party: "APC", won: 0, leading: 0 },
            { party: "PDP", won: 0, leading: 0 },
            { party: "NDC", won: 0, leading: 0 },
            { party: "ADC", won: 0, leading: 0 },
          ];

    return (
      <section className="rounded-2xl border border-white/10 bg-[#07140e]/92 p-5 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
              Governorship results
            </h1>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              28 states on the 6 Feb 2027 ballot · 8 off-cycle states &amp; FCT marked on map
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="label-caps block">States called</span>
              <span className="font-mono text-[26px] font-bold leading-none tabular-nums text-foreground">
                {called} <span className="text-[14px] font-normal text-muted-foreground">/ {totalGovStates}</span>
              </span>
            </div>
            <ShareButton scope="national" id="NG" tier="governorship" title="2027 Governorship results" />
          </div>
        </div>

        <div className="mt-5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-xs bg-muted">
            {byParty.map((row) =>
              row.won > 0 ? (
                <div
                  key={row.party}
                  style={{ width: (row.won / totalGovStates) * 100 + "%", backgroundColor: PARTY_BY_ID[row.party]?.color ?? "#38bdf8" }}
                  title={row.party + ": " + row.won + " states"}
                />
              ) : null,
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-[12px] text-muted-foreground">
            <span>{called > 0 ? called + " of " + totalGovStates + " states citizen-verified" : "Awaiting Election Day reports (6 Feb 2027)"}</span>
            <span className="font-mono tabular-nums">{fmt(scopeTally.reported)} / {fmt(scopeTally.puTotal)} PUs</span>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {partyRows.map((row) => (
            <div key={row.party} className="flex items-center justify-between rounded-md border border-border bg-background/40 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <PartyLogo id={row.party} size={22} />
                <span className="text-[13px] font-bold text-foreground">{row.party}</span>
              </div>
              <span className="font-mono text-[13.5px] font-bold tabular-nums text-foreground">
                {row.won} <span className="font-sans text-[11px] font-normal text-muted-foreground">states</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 4. PRESIDENTIAL — Broadcast Scoreboard Desk
  const ranked = rankCandidates(data.race.candidates, scopeTally);
  const c1 = ranked[0];
  const c2 = ranked[1];
  const others = ranked.slice(2);
  const othersVotes = others.reduce((n, c) => n + (scopeTally.votes[c.party] ?? 0), 0);

  const spread = data.spread;
  const threshold = spread?.threshold ?? 24;
  const totalUnits = spread?.units ?? 37;
  const u1 = spread?.candidates.find((x) => x.party === c1?.party)?.units ?? 0;
  const u2 = spread?.candidates.find((x) => x.party === c2?.party)?.units ?? 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      className="broadcast-card relative overflow-hidden rounded-2xl p-4 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#10e87a]/16 blur-3xl"
      />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[23px] font-extrabold tracking-[-0.025em] text-white sm:text-[30px]">
              Presidential results{data.selectedState ? " · " + data.selectedState.name : ""}
            </h1>
            {data.selectedState && (
              <button
                type="button"
                onClick={onClearState}
                className="cursor-pointer rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-white/[0.12]"
              >
                All Nigeria ×
              </button>
            )}
          </div>
          <p className="mt-1 text-[12.5px] text-slate-300/90">
            To win: plurality + <span className="font-semibold text-white">≥25% in 24 of 37</span> (36 states + FCT)
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10e87a]/30 bg-[#10e87a]/10 px-2.5 py-0.5 text-[#6bf8ac]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10e87a]" />
              {fmt(scopeTally.verified)} verified
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/10 px-2.5 py-0.5 text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              {fmt(scopeTally.pending)} pending
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-0.5 text-rose-200">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              {fmt(scopeTally.disputed)} disputed
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-right">
            <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">Reporting</span>
            <span className="font-mono text-[15px] font-extrabold leading-tight tabular-nums text-white">
              {scopeTally.puTotal ? pct(scopeTally.reported, scopeTally.puTotal) : "0.0%"}
            </span>
          </div>
          <ShareButton
            scope={shareScope}
            id={shareId}
            tier="presidential"
            title={data.selectedState ? data.selectedState.name + " · Presidential" : "Nigeria Presidential results"}
          />
        </div>
      </div>

      {c1 && c2 && (
        <div className="relative mt-4 grid grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
          <CandidatePortraitPanel
            c={c1}
            votes={scopeTally.votes[c1.party] ?? 0}
            totalValid={scopeTally.totalValid}
            spreadUnits={u1}
            spreadThreshold={threshold}
            spreadUnitWord="states"
            isLeading={(scopeTally.votes[c1.party] ?? 0) >= (scopeTally.votes[c2.party] ?? 0)}
            onSelect={() =>
              onSelectCandidate?.({
                candidate: c1,
                tier: "presidential",
                raceLabel: data.race.label,
                stateName: data.selectedState?.name ?? "Nationwide",
                votes: scopeTally.votes[c1.party] ?? 0,
                totalValid: scopeTally.totalValid,
                spreadUnits: u1,
                spreadThreshold: threshold,
                spreadUnitWord: "states",
              })
            }
          />
          <CandidatePortraitPanel
            c={c2}
            votes={scopeTally.votes[c2.party] ?? 0}
            totalValid={scopeTally.totalValid}
            spreadUnits={u2}
            spreadThreshold={threshold}
            spreadUnitWord="states"
            isLeading={(scopeTally.votes[c2.party] ?? 0) > (scopeTally.votes[c1.party] ?? 0)}
            onSelect={() =>
              onSelectCandidate?.({
                candidate: c2,
                tier: "presidential",
                raceLabel: data.race.label,
                stateName: data.selectedState?.name ?? "Nationwide",
                votes: scopeTally.votes[c2.party] ?? 0,
                totalValid: scopeTally.totalValid,
                spreadUnits: u2,
                spreadThreshold: threshold,
                spreadUnitWord: "states",
              })
            }
          />
        </div>
      )}

      {c1 && c2 && (
        <SplitThresholdBar
          leftCount={u1}
          leftColor={PARTY_BY_ID[c1.party]?.color ?? "#38bdf8"}
          leftLabel={c1.party + " · " + u1 + " states ≥25%"}
          rightCount={u2}
          rightColor={PARTY_BY_ID[c2.party]?.color ?? "#f59e0b"}
          rightLabel={c2.party + " · " + u2 + " states ≥25%"}
          total={totalUnits}
          threshold={threshold}
          thresholdLabel="of 37 states (≥25%) needed"
          centerCaption={
            scopeTally.reported > 0
              ? fmt(scopeTally.reported) + " / " + fmt(scopeTally.puTotal) + " PUs reporting (" + pct(scopeTally.reported, scopeTally.puTotal) + ")"
              : "Awaiting Election Day reports · " + fmt(scopeTally.puTotal) + " INEC polling units"
          }
        />
      )}

      {/* Scannable pill strip for remaining candidates */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-2 text-slate-400">
          <span className="font-semibold text-white">Others ({others.length})</span>
          <span className="text-white/20">·</span>
          <span className="font-mono font-bold tabular-nums text-white">{fmt(othersVotes)} votes</span>
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-slate-300">
            {scopeTally.totalValid ? pct(othersVotes, scopeTally.totalValid) : "0.0%"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {others.slice(0, 5).map((c) => (
            <span
              key={c.party}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PARTY_BY_ID[c.party]?.color ?? "#94a3b8" }} />
              <span className="font-bold text-white">{c.party}</span>
              <span className="font-mono tabular-nums text-slate-300">{fmt(scopeTally.votes[c.party] ?? 0)}</span>
            </span>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
