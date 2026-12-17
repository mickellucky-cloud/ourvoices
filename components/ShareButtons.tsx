"use client";

import { useEffect, useRef, useState } from "react";
import type { TierId } from "@/lib/data";

export type ShareScopeC = "pu" | "state" | "national";

function urls(scope: ShareScopeC, id: string, tier: TierId, fixed?: boolean) {
  const origin = !fixed && typeof window !== "undefined" ? window.location.origin : "https://ourvoice-omega.vercel.app";
  const sid = id.replace(/\//g, "-");
  return {
    proof: origin + "/share/" + scope + "/" + encodeURIComponent(sid) + "?tier=" + tier,
    card: origin + "/api/share-card?scope=" + scope + "&id=" + encodeURIComponent(sid) + "&tier=" + tier,
    file: "werev-" + scope + "-" + sid + "-" + tier + ".png",
  };
}

const ICON = {
  wa: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.6 2.1 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" /></svg>,
  x: <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.9 2.3h7l4.8 6.4 5.5-6.4zm-1.2 17.9h1.9L7.1 4.2h-2l11.9 16z" /></svg>,
  link: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg>,
  dl: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>,
  share: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v13M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>,
};

/** Inline row of WhatsApp / X / Copy proof link / Download PNG actions. */
export function ShareActions({ scope, id, tier, title, dense }: { scope: ShareScopeC; id: string; tier: TierId; title: string; dense?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [u, setU] = useState(() => urls(scope, id, tier, true));
  useEffect(() => setU(urls(scope, id, tier)), [scope, id, tier]);
  const text = "weRev citizen proof — " + title + ". Tamper-evident snapshot with SHA-256 fingerprint:";
  const btn = "glide press flex items-center justify-center gap-1.5 rounded-full font-medium hairline " + (dense ? "px-2.5 py-1.5 text-[11.5px]" : "px-3 py-2 text-[12.5px]");
  return (
    <div className={"grid grid-cols-4 " + (dense ? "gap-1.5" : "gap-2")}>
      <a className={btn + " bg-[#25D366]/15 text-[#7ef0a8] hover:bg-[#25D366]/25"} href={"https://wa.me/?text=" + encodeURIComponent(text + " " + u.proof)} target="_blank" rel="noreferrer">{ICON.wa}WhatsApp</a>
      <a className={btn + " bg-white/[0.07] text-white hover:bg-white/[0.12]"} href={"https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(u.proof)} target="_blank" rel="noreferrer">{ICON.x}Post</a>
      <button className={btn + " bg-white/[0.07] text-white hover:bg-white/[0.12]"} onClick={async () => { try { await navigator.clipboard.writeText(u.proof); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { window.prompt("Copy proof link", u.proof); } }}>{ICON.link}{copied ? "Copied" : "Copy"}</button>
      <a className={btn + " bg-white/[0.07] text-white hover:bg-white/[0.12]"} href={u.card} download={u.file} target="_blank" rel="noreferrer">{ICON.dl}PNG</a>
    </div>
  );
}

/** Compact "Share Card" pill with a Liquid Glass popover. */
export default function ShareButton({ scope, id, tier, title, label = "Share Card", align = "right", up, className }: { scope: ShareScopeC; id: string; tier: TierId; title: string; label?: string; align?: "left" | "right"; up?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [open]);
  const u = urls(scope, id, tier);
  return (
    <div ref={ref} className={"pointer-events-auto relative " + (className ?? "")}>
      <button onClick={() => setOpen(!open)} className={"glide press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold hairline " + (open ? "bg-white/[0.16] text-white" : "bg-white/[0.08] text-slate-100 hover:bg-white/[0.13]")} aria-expanded={open}>
        {ICON.share}{label}
      </button>
      {open && (
        <div className={"rise absolute z-40 w-[340px] max-w-[calc(100vw-32px)] rounded-[18px] glass-strong p-3 " + (up ? "bottom-full mb-2 " : "mt-2 ") + (align === "right" ? "right-0" : "left-0")}>
          <div className="mb-2.5 overflow-hidden rounded-[12px] hairline">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u.card} alt={"Share card · " + title} className="block aspect-[1200/630] w-full bg-white/[0.03] object-cover" />
          </div>
          <p className="mb-2 truncate text-[11px] text-slate-400">{title} · tamper-evident SHA-256 snapshot</p>
          <ShareActions scope={scope} id={id} tier={tier} title={title} dense />
        </div>
      )}
    </div>
  );
}
