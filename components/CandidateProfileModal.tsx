"use client";

import { useEffect, useState } from "react";
import { BookOpen, Building2, Calendar, CheckCircle2, ExternalLink, MapPin, ShieldCheck, Users, X } from "lucide-react";
import { PARTY_BY_ID, titleCase, type TierId } from "@/lib/data";
import { buildCandidateBio, type InecCandidate } from "@/lib/candidates";
import { cn } from "@/lib/utils";
import { CandidateAvatar } from "./CandidateAvatar";
import { PartyLogo, fmt } from "./ui";
import { Button } from "./ui/button";

export interface CandidateModalPayload {
  candidate: InecCandidate;
  tier: TierId;
  raceLabel: string;
  stateName?: string | null;
  votes?: number;
  totalValid?: number;
  spreadUnits?: number | null;
  spreadThreshold?: number | null;
  spreadUnitWord?: string;
}

type ModalTab = "overview" | "bio" | "ticket";

export default function CandidateProfileModal({
  item,
  onClose,
}: {
  item: CandidateModalPayload | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ModalTab>("overview");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!item) return null;

  const c = item.candidate;
  const party = PARTY_BY_ID[c.party];
  const color = party?.color ?? "#38bdf8";
  const display = c.isSlate
    ? `${party?.name ?? c.party} Assembly Slate`
    : c.name
      ? titleCase(c.name)
      : "Pending court order";
  const bio = buildCandidateBio(c, item.raceLabel);
  const votes = item.votes ?? 0;
  const totalValid = item.totalValid ?? 0;
  const share = totalValid > 0 ? ((votes / totalValid) * 100).toFixed(1) + "%" : "0.0%";
  const electionDate =
    item.tier === "presidential" || item.tier === "senate" || item.tier === "reps"
      ? "16 Jan 2027"
      : item.tier === "governorship" || item.tier === "assembly"
        ? "6 Feb 2027"
        : "SIEC Schedule";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3.5 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Candidate profile for ${display}`}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: color }} />

        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <CandidateAvatar
              src={c.portrait?.src}
              partyId={c.party}
              label={c.name ? display : ""}
              size={64}
              isSlate={c.isSlate}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-foreground">
                  <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: color }} />
                  {c.party}
                </span>
                {c.portrait?.src && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified portrait
                  </span>
                )}
              </div>
              <h2 className="mt-1 truncate text-[18px] font-bold tracking-tight text-foreground sm:text-[20px]">
                {display}
              </h2>
              <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{item.raceLabel}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {electionDate}
                </span>
                <span>·</span>
                <span>{c.bioSource ?? "INEC Register"}</span>
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close candidate profile"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="border-b border-border bg-muted/30 px-5 py-2.5">
          <div className="grid grid-cols-3 rounded-md border border-border bg-muted p-0.5">
            {(
              [
                ["overview", "Overview"],
                ["bio", "Biography & Bio"],
                ["ticket", "Party & Ticket"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "cursor-pointer rounded-sm py-1.5 text-[12px] font-semibold transition-colors",
                  tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 scroll-glass">
          {tab === "overview" && (
            <>
              <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-background/50">
                <div className="px-3 py-2.5">
                  <p className="label-caps">Citizen Votes</p>
                  <p className="mt-1 font-mono text-[18px] font-bold leading-none tabular-nums text-foreground">
                    {fmt(votes)}
                  </p>
                </div>
                <div className="px-3 py-2.5">
                  <p className="label-caps">Vote Share</p>
                  <p className="mt-1 font-mono text-[18px] font-bold leading-none tabular-nums text-foreground">
                    {share}
                  </p>
                </div>
                <div className="px-3 py-2.5">
                  <p className="label-caps">
                    {item.spreadThreshold != null
                      ? `${item.spreadUnitWord ?? "Units"} ≥25%`
                      : c.seatsCount
                        ? "Chamber Seats"
                        : "INEC Age"}
                  </p>
                  <p className="mt-1 font-mono text-[18px] font-bold leading-none tabular-nums text-foreground">
                    {item.spreadThreshold != null
                      ? `${item.spreadUnits ?? 0}/${item.spreadThreshold}`
                      : c.seatsCount
                        ? fmt(c.seatsCount)
                        : c.age || "—"}
                  </p>
                </div>
              </div>

              <div className="rounded-md border border-border bg-background/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="label-caps flex items-center gap-1.5 text-foreground/90">
                    <BookOpen className="h-3.5 w-3.5 text-info" />
                    Candidate Profile &amp; Mandate
                  </p>
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {c.bioSource ?? "INEC Register"}
                  </span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-foreground/90">{bio}</p>
              </div>

              {c.runningMate && (
                <div className="flex items-center gap-3 rounded-md border border-border bg-background/40 p-3.5">
                  <CandidateAvatar
                    src={c.runningMatePortrait?.src}
                    partyId={c.party}
                    label={titleCase(c.runningMate)}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="label-caps">
                      {item.tier === "presidential" ? "Vice Presidential Running Mate" : "Deputy Governorship Running Mate"}
                    </p>
                    <p className="mt-0.5 truncate text-[14px] font-bold text-foreground">
                      {titleCase(c.runningMate)}
                    </p>
                    {c.runningMateAge && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        INEC Age: {c.runningMateAge} {c.runningMateGender ? `· ${c.runningMateGender}` : ""}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "bio" && (
            <>
              <div className="rounded-md border border-border bg-background/40 p-4">
                <p className="label-caps text-info">Verified Biography</p>
                <p className="mt-2 text-[13.5px] leading-relaxed text-foreground">{bio}</p>
              </div>

              {c.runningMate && (
                <div className="rounded-md border border-border bg-background/40 p-4">
                  <div className="flex items-center gap-3">
                    <CandidateAvatar
                      src={c.runningMatePortrait?.src}
                      partyId={c.party}
                      label={titleCase(c.runningMate)}
                      size={44}
                    />
                    <div>
                      <p className="label-caps">Running Mate</p>
                      <p className="text-[14px] font-bold text-foreground">{titleCase(c.runningMate)}</p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    {c.runningMateBio ||
                      `${titleCase(c.runningMate)} serves as the ${c.party} running mate alongside ${display}.`}
                  </p>
                </div>
              )}

              <div className="divide-y divide-border rounded-md border border-border bg-background/40 text-[12.5px]">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">INEC Filing Remarks</span>
                  <span className="font-mono text-foreground">{c.remarks || "Cleared on final list"}</span>
                </div>
                {c.age && (
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-muted-foreground">Declared Age / Gender</span>
                    <span className="font-mono text-foreground">
                      {c.age} yrs {c.gender ? `· ${c.gender === "F" ? "Female" : "Male"}` : ""}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-muted-foreground">Portrait Source</span>
                  {c.portrait?.commonsPage ? (
                    <a
                      href={c.portrait.commonsPage}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-info hover:underline"
                    >
                      {c.portrait.license} · Wikimedia
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground">
                      {c.isSlate ? "Official INEC Party Seal" : "Monogram crest (awaiting CC photo)"}
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === "ticket" && (
            <div className="space-y-3">
              {party && (
                <div className="flex items-center gap-3.5 rounded-md border border-border bg-background/40 p-4">
                  <PartyLogo id={party.acronym} size={42} />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-foreground">{party.name}</p>
                    <p className="font-mono text-[11.5px] text-muted-foreground">INEC Acronym: {party.acronym}</p>
                  </div>
                </div>
              )}

              <div className="divide-y divide-border rounded-md border border-border bg-background/40 text-[12.5px]">
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                    <Users className="h-3.5 w-3.5" />
                    National Chairman
                  </span>
                  <span className="text-right font-medium text-foreground">
                    {party?.chairman ? titleCase(party.chairman) : "—"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    National Secretary
                  </span>
                  <span className="text-right font-medium text-foreground">
                    {party?.secretary ? titleCase(party.secretary) : "—"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5" />
                    Secretariat
                  </span>
                  <span className="text-right text-foreground/90">{party?.address || "Abuja, FCT"}</span>
                </div>
                {(c.constituencyLabel || item.stateName) && (
                  <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5" />
                      Jurisdiction
                    </span>
                    <span className="text-right font-medium text-foreground">
                      {c.constituencyLabel && item.stateName && !c.constituencyLabel.includes(item.stateName)
                        ? `${c.constituencyLabel} · ${item.stateName}`
                        : c.constituencyLabel || item.stateName}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3">
          <span className="text-[11px] text-muted-foreground">INEC 2027 Candidate &amp; Party Directory</span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
