"use client";

import { PARTY_BY_ID, titleCase, type TierId } from "@/lib/data";
import type { InecCandidate } from "@/lib/candidates";
import type { ResultsPayload, Tally } from "@/lib/store";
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
  align,
}: {
  c: InecCandidate;
  votes: number;
  totalValid: number;
  spreadUnits: number | null;
  spreadThreshold: number | null;
  spreadUnitWord: string;
  align: "left" | "right";
}) {
  const p = PARTY_BY_ID[c.party];
  const color = p?.color ?? "#38bdf8";
  const display = c.name ? titleCase(c.name) : "Court-order slot";
  const shortName = c.name ? titleCase(c.name.split(" ").slice(0, 2).join(" ")) : "Court-order slot";
  const share = totalValid ? ((votes / totalValid) * 100).toFixed(1) + "%" : "0.0%";
  const deg = align === "left" ? "135deg" : "225deg";

  return (
    <div
      className="relative overflow-hidden rounded-[20px] border p-3.5 sm:p-5"
      style={{
        borderColor: color + "44",
        background: "linear-gradient(" + deg + ", " + color + "28 0%, rgba(14,19,30,0.92) 68%)",
      }}
    >
      <div className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: color }} />

      <div className={"flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4 " + (align === "right" ? "sm:flex-row-reverse sm:text-right" : "")}>
        <div className="relative shrink-0">
          {c.portrait?.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={c.portrait.src}
              alt={display}
              className="h-14 w-14 rounded-[14px] object-cover object-top shadow-lg ring-2 sm:h-[88px] sm:w-[88px] sm:rounded-[18px]"
              style={{ ["--tw-ring-color" as string]: color + "88" }}
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-[14px] text-base font-bold text-white shadow-lg ring-2 sm:h-[88px] sm:w-[88px] sm:rounded-[18px] sm:text-xl"
              style={{ backgroundColor: color + "33", ["--tw-ring-color" as string]: color + "88" }}
            >
              {c.name ? c.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("") : "—"}
            </div>
          )}
          {p && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.logo}
              alt={p.acronym}
              className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-white object-contain p-0.5 shadow-md ring-2 ring-[#0c111b] sm:h-7 sm:w-7"
            />
          )}
        </div>

        <div className="min-w-0 w-full flex-1">
          <div className={"flex items-center gap-1.5 " + (align === "right" ? "sm:justify-end" : "")}>
            <span
              className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-bold tracking-wide text-white"
              style={{ backgroundColor: color }}
            >
              {c.party}
            </span>
            <span className="hidden truncate text-[11px] text-slate-400 md:inline">{p?.name}</span>
          </div>
          <h3 className="mt-1 truncate text-[13.5px] font-bold tracking-tight text-white sm:text-[18px]">
            <span className="sm:hidden">{shortName}</span>
            <span className="hidden sm:inline">{display}</span>
          </h3>
          {c.runningMate && (
            <p className="hidden truncate text-[11.5px] text-slate-400 sm:block">
              Running mate: {titleCase(c.runningMate)}
            </p>
          )}
          <div className={"mt-1.5 flex items-baseline gap-1.5 sm:mt-2 sm:gap-2 " + (align === "right" ? "sm:justify-end" : "")}>
            <span className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums text-white sm:text-[42px]">
              {fmt(votes)}
            </span>
            <span className="text-[11.5px] font-semibold tabular-nums text-slate-400 sm:text-[14px]">{share}</span>
          </div>
          {spreadUnits !== null && spreadThreshold !== null && (
            <p className="mt-1 text-[10.5px] font-medium tabular-nums text-slate-300 sm:text-[11.5px]">
              <span style={{ color }}>{spreadUnits}</span> / {spreadThreshold} {spreadUnitWord} ≥25%
            </p>
          )}
        </div>
      </div>
    </div>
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
  const safeTotal = Math.max(1, total);
  const leftPct = Math.min(100, (leftCount / safeTotal) * 100);
  const rightPct = Math.min(100 - leftPct, (rightCount / safeTotal) * 100);
  const tickPct = threshold ? (threshold / safeTotal) * 100 : null;

  return (
    <div className="mt-4">
      {tickPct !== null && (
        <div className="relative mb-1.5 h-5">
          <div
            className="absolute -translate-x-1/2 whitespace-nowrap text-center"
            style={{ left: Math.min(88, Math.max(12, tickPct)) + "%" }}
          >
            <span className="text-[12px] font-bold tabular-nums text-white">{threshold}</span>
            {thresholdLabel && (
              <span className="ml-1 hidden text-[11px] text-slate-400 sm:inline">{thresholdLabel}</span>
            )}
          </div>
        </div>
      )}

      <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#1e2636] ring-1 ring-white/[0.08]">
        {leftPct > 0 && (
          <div
            className="absolute inset-y-0 left-0 transition-all duration-500"
            style={{ width: leftPct + "%", backgroundColor: leftColor }}
          />
        )}
        {rightPct > 0 && (
          <div
            className="absolute inset-y-0 right-0 transition-all duration-500"
            style={{ width: rightPct + "%", backgroundColor: rightColor }}
          />
        )}
        {tickPct !== null && (
          <div
            className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
            style={{ left: tickPct + "%" }}
          />
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] sm:text-[12px]">
        <span className="font-medium text-slate-300 tabular-nums">{leftLabel}</span>
        <span className="text-center text-[11px] text-slate-400 sm:text-[11.5px]">{centerCaption}</span>
        <span className="font-medium text-slate-300 tabular-nums">{rightLabel}</span>
      </div>
    </div>
  );
}

export default function HeroScoreboard({
  data,
  tier,
  onClearState,
}: {
  data: ResultsPayload;
  tier: TierId;
  stateCode?: string | null;
  onClearState: () => void;
}) {
  const scopeTally = data.selectedState ? data.selectedState.tally : data.national;
  const shareScope = data.selectedState ? "state" : "national";
  const shareId = data.selectedState ? data.selectedState.code : "NG";

  // 1. COUNCILLORSHIP — Honest SIEC notice
  if (tier === "councillorship") {
    return (
      <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Local Government · SIEC</p>
            <h1 className="mt-1 text-[24px] font-bold tracking-tight text-white sm:text-[28px]">
              Councillorship results{data.selectedState ? " · " + data.selectedState.name : ""}
            </h1>
            <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-slate-300">
              Run by State Independent Electoral Commissions (SIECs), not INEC — official candidate lists pending. Citizen polling-unit evidence and ward tallies will appear here as elections are conducted.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-right">
            <p className="text-[10.5px] uppercase tracking-wider text-slate-500">Polling units reported</p>
            <p className="mt-0.5 text-[22px] font-bold tabular-nums text-white">
              {fmt(scopeTally.reported)} <span className="text-[13px] font-normal text-slate-500">/ {fmt(scopeTally.puTotal)}</span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 2. SENATE (109 seats, 55 majority) & HOUSE OF REPS (360 seats, 181 majority) — Google/AP broadcast style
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
    const leftColor = PARTY_BY_ID[leftP]?.color ?? "#0ea5e9";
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
      <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-bold tracking-tight text-white sm:text-[30px]">
                {tier === "senate" ? "Nigerian Senate results" : "House of Representatives results"}
                {data.selectedState ? " · " + data.selectedState.name : ""}
              </h1>
              {data.selectedState && (
                <button
                  onClick={onClearState}
                  className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.14] hover:text-white"
                >
                  All Nigeria ×
                </button>
              )}
            </div>
            <p className="mt-1 text-[13px] text-slate-400">
              Unofficial citizen-monitored results · {totalSeats} seats total · <span className="font-semibold text-white">{threshold}</span> needed for majority
            </p>
          </div>
          <ShareButton scope={shareScope} id={shareId} tier={tier} title={(tier === "senate" ? "Senate" : "House of Reps") + " results"} />
        </div>

        <div className="mt-6 flex items-end justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[48px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[64px]" style={{ color: leftColor }}>
              {leftWon}
            </span>
            <div>
              <span className="block text-[18px] font-bold tracking-tight text-white sm:text-[22px]">{leftP}</span>
              <span className="hidden text-[11.5px] text-slate-400 sm:block">{PARTY_BY_ID[leftP]?.name}</span>
            </div>
          </div>

          <div className="hidden text-center sm:block">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Majority</span>
            <span className="text-[22px] font-bold tabular-nums text-white">{threshold}</span>
          </div>

          <div className="flex items-baseline gap-2.5 text-right">
            <div>
              <span className="block text-[18px] font-bold tracking-tight text-white sm:text-[22px]">{rightP}</span>
              <span className="hidden text-[11.5px] text-slate-400 sm:block">{PARTY_BY_ID[rightP]?.name}</span>
            </div>
            <span className="text-[48px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[64px]" style={{ color: rightColor }}>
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

        <div className="mt-5 divide-y divide-white/[0.06] rounded-[16px] border border-white/[0.07] bg-white/[0.02]">
          {partyRows.map((row) => {
            const party = PARTY_BY_ID[row.party];
            return (
              <div key={row.party} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <PartyLogo id={row.party} size={28} />
                  <div className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold text-white">
                      {party?.name ?? row.party}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">{row.party}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <span className="text-[15px] font-bold text-white">{row.won}</span>
                  <span className="ml-1 text-[12px] text-slate-400">seats</span>
                  {row.leading > 0 && (
                    <span className="ml-2 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-slate-300">
                      +{row.leading} leading
                    </span>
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
        <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[24px] font-bold tracking-tight text-white sm:text-[28px]">
                  Governorship · {data.selectedState.name}
                </h1>
                <button
                  onClick={onClearState}
                  className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.14] hover:text-white"
                >
                  All 28 states ×
                </button>
              </div>
              <p className="mt-2 max-w-2xl text-[13.5px] text-slate-300">{data.race.note}</p>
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
      const units = sp?.units ?? data.selectedState.lgas.length;

      return (
        <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[22px] font-bold tracking-tight text-white sm:text-[28px]">
                  {data.selectedState.name} Governorship results
                </h1>
                <button
                  onClick={onClearState}
                  className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.14] hover:text-white"
                >
                  All 28 states ×
                </button>
              </div>
              <p className="mt-1 text-[12.5px] text-slate-400">
                To win: plurality + <span className="font-semibold text-white">≥25% in {th ?? "⅔"} of {units} LGAs</span>
              </p>
            </div>
            <ShareButton scope="state" id={data.selectedState.code} tier="governorship" title={data.selectedState.name + " Governorship"} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-4">
            <CandidatePortraitPanel
              c={c1}
              votes={scopeTally.votes[c1.party] ?? 0}
              totalValid={scopeTally.totalValid}
              spreadUnits={u1}
              spreadThreshold={th}
              spreadUnitWord="LGAs"
              align="left"
            />
            <CandidatePortraitPanel
              c={c2}
              votes={scopeTally.votes[c2.party] ?? 0}
              totalValid={scopeTally.totalValid}
              spreadUnits={u2}
              spreadThreshold={th}
              spreadUnitWord="LGAs"
              align="right"
            />
          </div>

          <SplitThresholdBar
            leftCount={u1}
            leftColor={PARTY_BY_ID[c1.party]?.color ?? "#0ea5e9"}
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
      <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-bold tracking-tight text-white sm:text-[30px]">
              Governorship results
            </h1>
            <p className="mt-1 text-[13px] text-slate-400">
              28 states on the 6 Feb 2027 ballot · 8 off-cycle states &amp; FCT marked on map · Select any state for candidate tallies
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">States called</span>
              <span className="text-[30px] font-extrabold leading-none tabular-nums text-white">
                {called} <span className="text-[16px] font-semibold text-slate-500">/ {totalGovStates}</span>
              </span>
            </div>
            <ShareButton scope="national" id="NG" tier="governorship" title="2027 Governorship results" />
          </div>
        </div>

        <div className="mt-5">
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#1e2636] ring-1 ring-white/[0.08]">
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
          <div className="mt-2 flex items-center justify-between text-[12px] text-slate-400">
            <span>{called > 0 ? called + " of " + totalGovStates + " states citizen-verified" : "Awaiting Election Day reports (6 Feb 2027)"}</span>
            <span className="tabular-nums">{fmt(scopeTally.reported)} / {fmt(scopeTally.puTotal)} PUs reported</span>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {partyRows.map((row) => (
            <div key={row.party} className="flex items-center justify-between rounded-[14px] border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <PartyLogo id={row.party} size={24} />
                <span className="text-[13px] font-bold text-white">{row.party}</span>
              </div>
              <span className="text-[14px] font-bold tabular-nums text-white">
                {row.won} <span className="text-[11px] font-normal text-slate-400">states</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 4. PRESIDENTIAL — Hero Broadcast Scoreboard (ABC News + Google/AP fusion)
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
    <section className="rounded-[22px] border border-white/[0.08] bg-[#0e1420] p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-white sm:text-[30px]">
              Presidential results{data.selectedState ? " · " + data.selectedState.name : ""}
            </h1>
            {data.selectedState && (
              <button
                onClick={onClearState}
                className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.14] hover:text-white"
              >
                All Nigeria ×
              </button>
            )}
          </div>
          <p className="mt-1 text-[12.5px] text-slate-400">
            To win: <span className="font-semibold text-white">plurality + 25% in 24 of 37</span> (36 states + FCT)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden rounded-[12px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-right sm:block">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Needed to win</span>
            <span className="text-[18px] font-extrabold leading-tight tabular-nums text-white">
              24 <span className="text-[11.5px] font-medium text-slate-400">of 37 states ≥25%</span>
            </span>
          </div>
          <ShareButton scope={shareScope} id={shareId} tier="presidential" title={data.selectedState ? data.selectedState.name + " · Presidential" : "Nigeria Presidential results"} />
        </div>
      </div>

      {c1 && c2 && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:gap-4">
          <CandidatePortraitPanel
            c={c1}
            votes={scopeTally.votes[c1.party] ?? 0}
            totalValid={scopeTally.totalValid}
            spreadUnits={u1}
            spreadThreshold={threshold}
            spreadUnitWord="states"
            align="left"
          />
          <CandidatePortraitPanel
            c={c2}
            votes={scopeTally.votes[c2.party] ?? 0}
            totalValid={scopeTally.totalValid}
            spreadUnits={u2}
            spreadThreshold={threshold}
            spreadUnitWord="states"
            align="right"
          />
        </div>
      )}

      {c1 && c2 && (
        <SplitThresholdBar
          leftCount={u1}
          leftColor={PARTY_BY_ID[c1.party]?.color ?? "#0ea5e9"}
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

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-2 text-slate-400">
          <span className="font-semibold text-slate-200">Others ({others.length} candidates):</span>
          <span className="font-bold tabular-nums text-white">{fmt(othersVotes)} votes</span>
          <span className="hidden text-slate-500 sm:inline">
            ({scopeTally.totalValid ? pct(othersVotes, scopeTally.totalValid) : "0.0%"})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {others.slice(0, 4).map((c) => (
            <span
              key={c.party}
              className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300"
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PARTY_BY_ID[c.party]?.color ?? "#94a3b8" }} />
              <span className="font-semibold">{c.party}</span>
              <span className="tabular-nums text-slate-400">{fmt(scopeTally.votes[c.party] ?? 0)}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
