"use client";

import { useEffect, useState } from "react";
import { STATE_BY_CODE, titleCase, type TierId } from "@/lib/data";
import { PULSE_BY_ID, PULSE_TAGS, type PulsePayload } from "@/lib/pulse";
import type { WitnessItem } from "@/lib/store";
import { fmt } from "./ui";

const BOT = "https://t.me/Ourvotesmustcount_bot";

function ago(ts: number) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return s + "s ago";
  const m = Math.round(s / 60);
  return m < 60 ? m + "m ago" : Math.round(m / 60) + "h ago";
}

export function PulseStrip({ pulse, stateCode, onMapPulse, mapPulse }: { pulse: PulsePayload | null; stateCode: string | null; onMapPulse: () => void; mapPulse: boolean }) {
  const counts = stateCode ? pulse?.byState[stateCode]?.counts : pulse?.national;
  const total = stateCode ? pulse?.byState[stateCode]?.total ?? 0 : pulse?.total ?? 0;
  const last = pulse?.recent[0];
  return (
    <section className="grid overflow-hidden rounded-[22px] glass lg:grid-cols-12">
      <div className="flex items-center justify-between gap-3 px-5 py-4 lg:col-span-3 lg:flex-col lg:items-start lg:justify-center lg:border-r lg:border-white/[0.07]">
        <div>
          <p className="label-caps flex items-center gap-1.5"><span className={"live-dot h-1.5 w-1.5 rounded-full " + (total ? "bg-sky-400" : "bg-slate-500")} />Election-Day Pulse</p>
          <p className="display mt-1 text-[15px] text-white">{stateCode ? STATE_BY_CODE[stateCode]?.name : "Nationwide"} · <span className="tabular-nums">{fmt(total)}</span> signals</p>
          <p className="mt-0.5 text-[11px] text-slate-500">8:00 AM – 2:30 PM WAT · before counting{pulse?.reportingPUs ? " · " + fmt(pulse.reportingPUs) + " PUs" : ""}</p>
        </div>
        <button onClick={onMapPulse} className={"glide press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold hairline " + (mapPulse ? "bg-sky-400/20 text-sky-200" : "bg-white/[0.07] text-slate-200 hover:bg-white/[0.12]")}>{mapPulse ? "Showing on map" : "Show on map"}</button>
      </div>
      <div className="grid grid-cols-3 lg:col-span-9 md:grid-cols-6">
        {PULSE_TAGS.map((t, i) => {
          const n = counts?.[t.id] ?? 0;
          return (
            <div key={t.id} className={"px-4 py-3.5 " + (i % 3 ? "border-l border-white/[0.07] " : "") + (i >= 3 ? "border-t border-white/[0.07] md:border-t-0 " : "") + (i === 3 ? "md:border-l " : "")}>
              <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-400"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: t.tone, boxShadow: n ? "0 0 8px " + t.tone : "none" }} />{t.label}</p>
              <p className="display mt-1 text-[22px] leading-none tabular-nums" style={{ color: n ? t.tone : "#f8fafc" }}>{fmt(n)}</p>
            </div>
          );
        })}
        {last && (
          <p className="col-span-3 truncate border-t border-white/[0.07] px-4 py-2 text-[11px] text-slate-500 md:col-span-6">
            Latest · <span style={{ color: PULSE_BY_ID[last.tag].tone }}>{PULSE_BY_ID[last.tag].label}</span> at {last.puName} · {titleCase(last.lga)}, {STATE_BY_CODE[last.stateCode]?.name} · {ago(last.createdAt)}{last.note ? " — “" + last.note + "”" : ""}
          </p>
        )}
      </div>
    </section>
  );
}

const W_META = {
  disputed: { label: "Disputed", cls: "bg-rose-500/12 text-rose-300 ring-rose-400/30" },
  pending_verification: { label: "Needs 2nd witness", cls: "bg-amber-500/12 text-amber-300 ring-amber-400/30" },
  unreported: { label: "Unreported", cls: "bg-white/[0.05] text-slate-400 ring-white/10" },
  verified: { label: "Verified", cls: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/30" },
} as const;

export function WitnessBadge({ status }: { status: WitnessItem["status"] }) {
  const m = W_META[status];
  return <span className={"inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 " + m.cls}>{m.label}</span>;
}

interface QueueResp { counts: { disputed: number; pending_verification: number }; total: number; results: WitnessItem[]; updatedAt: number }

export function WitnessQueue({ tier, stateCode, onOpenPU }: { tier: TierId; stateCode: string | null; onOpenPU: (code: string) => void }) {
  const [q, setQ] = useState<QueueResp | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/witness/queue?tier=" + tier + (stateCode ? "&state=" + stateCode : ""), { cache: "no-store" }).then((r) => r.json()).then((j: QueueResp) => alive && setQ(j)).catch(() => {});
    load();
    const id = setInterval(load, 10000);
    return () => { alive = false; clearInterval(id); };
  }, [tier, stateCode]);
  const scope = stateCode ? STATE_BY_CODE[stateCode]?.name : "Nationwide";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid grid-cols-2 gap-2 px-5 pb-3">
        <div className="rounded-[14px] bg-rose-500/[0.07] px-3 py-2.5 ring-1 ring-rose-400/15"><p className="label-caps !text-rose-300/80">Disputed</p><p className="display mt-1 text-[22px] leading-none tabular-nums text-white">{fmt(q?.counts.disputed ?? 0)}</p></div>
        <div className="rounded-[14px] bg-amber-500/[0.07] px-3 py-2.5 ring-1 ring-amber-400/15"><p className="label-caps !text-amber-300/80">Single witness</p><p className="display mt-1 text-[22px] leading-none tabular-nums text-white">{fmt(q?.counts.pending_verification ?? 0)}</p></div>
      </div>
      <div className="scroll-glass min-h-0 flex-1 overflow-y-auto px-2 pb-2 hairline-t">
        {!q && <div className="m-3 h-24 animate-pulse rounded-[14px] bg-white/[0.03]" />}
        {q && q.results.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center px-5 py-8 text-center">
            <div className="relative mb-4 flex h-16 w-16 items-center justify-center">
              <span className="radar-ring absolute inset-0 rounded-full border border-amber-300/50" />
              <span className="radar-ring d2 absolute inset-0 rounded-full border border-amber-300/50" />
              <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-amber-400/15 text-[16px] text-amber-200 ring-1 ring-amber-300/40">2×</span>
            </div>
            <p className="text-[14px] font-semibold text-white">0 polling units waiting · {scope}</p>
            <p className="mt-1 max-w-[290px] text-[12px] leading-relaxed text-slate-400">When a PU has only one evidence-backed report, or conflicting proof, it appears here so a neighbouring citizen can corroborate it.</p>
            <a href={BOT} target="_blank" rel="noreferrer" className="glide press mt-4 rounded-full bg-white/[0.08] px-4 py-2 text-[12px] font-medium text-white hairline hover:bg-white/[0.12]">Open the GPS witness radar</a>
            <div className="mt-6 w-full max-w-[340px] space-y-1.5 text-left">
              {[
                ["1", "bg-amber-400/15 text-amber-200", "Single witness", "One proof-backed report — needs independent corroboration."],
                ["2", "bg-emerald-400/15 text-emerald-200", "Citizen-Verified", "3 matching proofs (weight ≥ 200) lock the PU into tallies."],
                ["!", "bg-rose-400/15 text-rose-200", "Disputed · urgent", "Conflicting proof — a neutral nearby witness breaks the tie."],
              ].map(([k, cls, t, d]) => (
                <div key={t} className="flex items-start gap-2.5 rounded-[12px] card-inset px-3 py-2">
                  <span className={"mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold " + cls}>{k}</span>
                  <span className="min-w-0"><span className="block text-[12px] font-semibold text-white">{t}</span><span className="block text-[11px] leading-snug text-slate-500">{d}</span></span>
                </div>
              ))}
            </div>
          </div>
        )}
        {q && q.results.length > 0 && (
          <div className="space-y-0.5 pt-2">
            {q.results.map((it) => (
              <div key={it.code} className="glide flex items-center gap-3 rounded-[14px] px-3 py-2.5 hover:bg-white/[0.04]">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><WitnessBadge status={it.status} /><span className="truncate text-[13px] font-semibold text-white">{it.name}</span></div>
                  <p className="mt-0.5 truncate font-mono text-[10.5px] text-slate-500">{it.code} · {titleCase(it.lga)}, {it.stateName} · {it.reports} report{it.reports === 1 ? "" : "s"}</p>
                </div>
                <button onClick={() => onOpenPU(it.code)} className="glide press shrink-0 rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hairline hover:bg-white/[0.12]">Inspect</button>
                <a href={"/miniapp?pu=" + encodeURIComponent(it.code)} className="cta press shrink-0 rounded-full px-2.5 py-1.5 text-[11px] font-semibold">Witness</a>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="px-5 py-3 text-[11px] leading-relaxed text-slate-500 hairline-t">Priority: Disputed → single witness. Nearby radar (≤ 2–5 km of {fmt(163168)} geolocated INEC PUs) opens in <a href={BOT} target="_blank" rel="noreferrer" className="text-emerald-300 hover:text-emerald-200">@Ourvotesmustcount_bot</a>.</p>
    </div>
  );
}
