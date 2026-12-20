"use client";

import { AlertTriangle, CheckCircle2, Cpu, Loader2, ScanLine, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

export interface OcrScanState {
  engine: "gemini" | "tesseract";
  status: "running" | "done" | "error";
  progress: number;
  tallies: Record<string, number>;
  confidence: number;
  level: "high" | "medium" | "low";
  found: number;
  expected: number;
  sumMatchesValid: boolean | null;
  overvoting?: boolean;
  sheetCode?: string | null;
  tamperingSignals?: string[];
  notes?: string;
  message?: string;
  fallbackAvailable?: boolean;
}

export function Ec8aScannerCard({
  ocr,
  hasPhoto,
  onAiScan,
  onLocalOcr,
  onRetryLocalFromLastPhoto,
}: {
  ocr: OcrScanState | null;
  hasPhoto: boolean;
  onAiScan: (file: File | undefined) => void;
  onLocalOcr: (file: File | undefined) => void;
  onRetryLocalFromLastPhoto?: () => void;
}) {
  const isRunning = ocr?.status === "running";

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-info/30 bg-info/10 text-info">
            <ScanLine className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14.5px] font-bold tracking-tight text-foreground">
                Form EC8A Verification Scan
              </h2>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-info">
                AI Vision + Offline OCR
              </span>
            </div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
              Snap the posted INEC result sheet. Auto-fills party tallies, checks valid-vote arithmetic, flags tampering cues, and attaches your photo proof (+40 weight).
            </p>
          </div>
        </div>
      </div>

      {isRunning ? (
        <div className="mt-3.5 rounded-md border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-info" />
              {ocr.engine === "gemini" ? "Analyzing Form EC8A with Gemini AI…" : "Running on-device OCR…"}
            </span>
            <span className="font-mono text-[11.5px] tabular-nums text-muted-foreground">
              {Math.round(ocr.progress * 100)}%
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-sm bg-muted">
            <div
              className="h-full bg-info transition-all duration-300"
              style={{ width: `${Math.max(8, Math.round(ocr.progress * 100))}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3.5 grid gap-2 sm:grid-cols-[1fr_auto]">
          <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-verified px-3.5 text-[13px] font-semibold text-verified-foreground transition-colors hover:bg-verified/90">
            <Sparkles className="h-4 w-4" />
            <span>{ocr?.engine === "gemini" && ocr.status === "done" ? "Re-scan with AI" : "Scan EC8A with AI"}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                onAiScan(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>

          <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-background/60 px-3.5 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-muted">
            <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Offline OCR</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                onLocalOcr(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      )}

      {ocr?.status === "done" && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/50 px-3 py-2 text-[11.5px]">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  ocr.level === "high"
                    ? "text-verified"
                    : ocr.level === "medium"
                      ? "text-warning"
                      : "text-destructive",
                )}
              />
              <span className="font-semibold text-foreground">
                {ocr.engine === "gemini" ? "Gemini AI" : "On-device OCR"} ·{" "}
                <span className="font-mono tabular-nums">{ocr.confidence}%</span> confidence
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {ocr.found}/{ocr.expected} parties
              {ocr.sheetCode ? ` · PU ${ocr.sheetCode}` : ""}
            </span>
          </div>

          {ocr.notes && (
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">{ocr.notes}</p>
          )}

          {ocr.sumMatchesValid === false && (
            <div className="flex items-start gap-2 rounded-md border border-warning/35 bg-warning/[0.08] px-3 py-2 text-[12px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <span>
                Sheet arithmetic mismatch: party votes do not sum to the stated total valid votes. Verify every row against the posted EC8A photo.
              </span>
            </div>
          )}

          {ocr.overvoting && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/[0.09] px-3 py-2 text-[12px] text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
              <span>
                Over-voting alert: valid + rejected ballots exceed accredited voters on this sheet.
              </span>
            </div>
          )}

          {ocr.tamperingSignals && ocr.tamperingSignals.length > 0 && (
            <div className="rounded-md border border-warning/35 bg-warning/[0.08] px-3 py-2 text-[12px] text-amber-100">
              <p className="flex items-center gap-1.5 font-semibold text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
                Sheet anomalies / alteration cues detected
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] text-amber-100/90">
                {ocr.tamperingSignals.map((sig, idx) => (
                  <li key={idx}>{sig}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {ocr?.message && (
        <div
          className={cn(
            "mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-[12px]",
            ocr.status === "error"
              ? "border-warning/35 bg-warning/[0.08] text-amber-100"
              : "border-border bg-background/50 text-muted-foreground",
          )}
        >
          <span>{ocr.message}</span>
          {ocr.status === "error" && hasPhoto && ocr.fallbackAvailable && onRetryLocalFromLastPhoto && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onRetryLocalFromLastPhoto}
              className="shrink-0"
            >
              <Cpu className="h-3 w-3" />
              Run Offline OCR
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
