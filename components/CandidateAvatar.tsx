"use client";

import { useState } from "react";
import { PARTY_BY_ID } from "@/lib/data";

export function CandidateAvatar({
  src,
  partyId,
  label,
  size = 40,
  isSlate = false,
}: {
  src?: string | null;
  partyId: string;
  label: string;
  size?: number;
  isSlate?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const p = PARTY_BY_ID[partyId];
  const color = p?.color ?? "#64748b";
  const badge = Math.max(14, Math.round(size * 0.42));
  const showPhoto = Boolean(src && !imgError && !isSlate);

  const initials = label
    ? label
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("")
    : "CO";

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt={"Portrait of " + (label || partyId)}
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full rounded-md object-cover object-top ring-1 ring-border"
        />
      ) : isSlate && p ? (
        <div
          className="flex h-full w-full items-center justify-center rounded-md bg-white p-1.5 ring-1 ring-border"
          title={`${p.name} (${p.acronym}) Assembly Slate`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.logo}
            alt={p.acronym + " party logo"}
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </div>
      ) : (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-md ring-1 ring-border/80"
          style={{
            boxShadow: `inset 0 2px 0 ${color}`,
            background: `linear-gradient(180deg, ${color}24 0%, #0f172a 100%)`,
          }}
          title={label ? `${label} (${partyId}) — INEC party-crested profile` : "Candidate pending court order"}
        >
          <svg
            viewBox="0 0 40 40"
            className="absolute inset-0 h-full w-full opacity-20"
            aria-hidden="true"
          >
            <circle cx="20" cy="14" r="6.5" fill={color} />
            <path d="M8 38c0-7 5.4-11 12-11s12 4 12 11H8z" fill={color} />
          </svg>
          <span className="relative font-mono font-bold tracking-tight text-foreground" style={{ fontSize: Math.max(10, Math.round(size * 0.3)) }}>
            {initials}
          </span>
        </div>
      )}

      {p && !isSlate && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={p.logo}
          alt={p.acronym + " logo"}
          referrerPolicy="no-referrer"
          className="absolute -bottom-1 -right-1 rounded-sm bg-white object-contain p-[1px] ring-2 ring-card"
          style={{ width: badge, height: badge }}
        />
      )}
    </div>
  );
}
