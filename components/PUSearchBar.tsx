"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { titleCase } from "@/lib/data";
import { cn } from "@/lib/utils";

interface SearchHit {
  code: string;
  name: string;
  ward: string;
  lga: string;
  stateCode: string;
  stateName: string;
  hasGps: boolean;
}

export default function PUSearchBar({
  onInspectPU,
  placeholder = "Search PU code, name, LGA...",
  className = "",
}: {
  onInspectPU?: (puCode: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/inec/search?limit=10&q=" + encodeURIComponent(trimmed), {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { results?: SearchHit[] };
        setHits(data.results ?? []);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setHits([]);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const showDropdown = open && query.trim().length >= 2;

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <div className="flex h-8 items-center gap-2 rounded-md border border-input bg-card px-2.5 text-[12.5px] transition-colors focus-within:border-info/60 focus-within:bg-popover">
        <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          aria-label="Search polling units"
          className="w-full min-w-0 bg-transparent text-[12.5px] text-foreground placeholder:text-muted-foreground outline-none"
        />
        {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-info" />}
        {!loading && query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setHits([]);
            }}
            aria-label="Clear polling unit search"
            className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(92vw,420px)] overflow-hidden rounded-lg border border-border bg-popover shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[11px] text-muted-foreground">
            <span>{loading ? "Searching 177,299 INEC polling units..." : `${hits.length} match${hits.length === 1 ? "" : "es"}`}</span>
            <span className="font-mono text-[10px]">ESC</span>
          </div>

          <div className="max-h-[340px] divide-y divide-border/70 overflow-y-auto">
            {!loading && hits.length === 0 && (
              <p className="px-4 py-6 text-center text-[12.5px] text-muted-foreground">
                No polling units found for &ldquo;{query.trim()}&rdquo;. Try{" "}
                <button
                  type="button"
                  onClick={() => setQuery("25/01/01/001")}
                  className="cursor-pointer font-mono text-info underline decoration-dotted hover:text-sky-200"
                >
                  25/01/01/001
                </button>
                .
              </p>
            )}

            {hits.map((h) => (
              <div
                key={h.code}
                className="flex items-center justify-between gap-2 px-3 py-2.5 transition-colors hover:bg-accent/60"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (onInspectPU) {
                      onInspectPU(h.code);
                    } else {
                      router.push("/miniapp?pu=" + encodeURIComponent(h.code));
                    }
                  }}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p className="truncate text-[12.5px] font-semibold text-foreground">{h.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="font-mono text-emerald-300">{h.code}</span>
                    <span>·</span>
                    <span className="truncate">
                      {titleCase(h.ward)}, {titleCase(h.lga)}, {h.stateName}
                    </span>
                    {h.hasGps && (
                      <span className="inline-flex items-center gap-0.5 text-info">
                        <MapPin className="h-2.5 w-2.5" />
                        GPS
                      </span>
                    )}
                  </p>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onInspectPU && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onInspectPU(h.code);
                      }}
                      className="cursor-pointer rounded-sm border border-border bg-secondary px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      Inspect
                    </button>
                  )}
                  <Link
                    href={"/miniapp?pu=" + encodeURIComponent(h.code)}
                    onClick={() => setOpen(false)}
                    className="rounded-sm border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                  >
                    Report
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
