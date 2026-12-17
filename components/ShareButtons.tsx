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
  wa: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="shrink-0" aria-hidden><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" /></svg>,
  x: <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.9 2.3h7l4.8 6.4 5.5-6.4zm-1.2 17.9h1.9L7.1 4.2h-2l11.9 16z" /></svg>,
  link: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg>,
  dl: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>,
  share: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v13M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>,
};

/** Inline row of WhatsApp / X / Copy proof link / Download PNG actions. */
export function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="shrink-0" aria-hidden><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" /></svg>;
}

export function ShareActions({ scope, id, tier, title, dense, variant = "row" }: { scope: ShareScopeC; id: string; tier: TierId; title: string; dense?: boolean; variant?: "row" | "tiles" }) {
  const [copied, setCopied] = useState(false);
  const [u, setU] = useState(() => urls(scope, id, tier, true));
  useEffect(() => setU(urls(scope, id, tier)), [scope, id, tier]);
  const text = "weRev citizen proof — " + title + ". Tamper-evident snapshot with SHA-256 fingerprint:";
  const copy = async () => { try { await navigator.clipboard.writeText(u.proof); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { window.prompt("Copy proof link", u.proof); } };
  if (variant === "tiles") {
    const tile = "flex h-[74px] flex-col items-center justify-center gap-1.5 rounded-[18px] text-[11.5px] font-semibold text-white transition-transform duration-200 active:scale-[0.96]";
    const glass = { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12)" };
    const disc = "flex h-9 w-9 items-center justify-center rounded-full";
    return (
      <div className="grid grid-cols-4 gap-2">
        <a className={tile} style={glass} href={"https://wa.me/?text=" + encodeURIComponent(text + " " + u.proof)} target="_blank" rel="noreferrer"><span className={disc} style={{ background: "#25D366", color: "#fff", boxShadow: "0 6px 16px -6px rgba(37,211,102,0.8), inset 0 1px 0 rgba(255,255,255,0.35)" }}><WhatsAppIcon size={20} /></span>WhatsApp</a>
        <a className={tile} style={glass} href={"https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(u.proof)} target="_blank" rel="noreferrer"><span className={disc} style={{ background: "#000", color: "#fff", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.2)" }}>{ICON.x}</span>Post on X</a>
        <button className={tile} style={glass} onClick={copy}><span className={disc} style={{ background: "rgba(255,255,255,0.12)" }}>{ICON.link}</span>{copied ? "Copied ✓" : "Copy link"}</button>
        <a className={tile} style={glass} href={u.card} download={u.file} target="_blank" rel="noreferrer"><span className={disc} style={{ background: "rgba(255,255,255,0.12)" }}>{ICON.dl}</span>Save image</a>
      </div>
    );
  }
  const btn = "glide press flex items-center justify-center gap-1.5 rounded-full font-medium hairline " + (dense ? "px-2.5 py-1.5 text-[11.5px]" : "px-3 py-2 text-[12.5px]");
  return (
    <div className={"grid grid-cols-4 " + (dense ? "gap-1.5" : "gap-2")}>
      <a className={btn + " bg-[#25D366]/15 text-[#5ef59a] hover:bg-[#25D366]/25"} href={"https://wa.me/?text=" + encodeURIComponent(text + " " + u.proof)} target="_blank" rel="noreferrer">{ICON.wa}WhatsApp</a>
      <a className={btn + " bg-white/[0.07] text-white hover:bg-white/[0.12]"} href={"https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(u.proof)} target="_blank" rel="noreferrer">{ICON.x}Post</a>
      <button className={btn + " bg-white/[0.07] text-white hover:bg-white/[0.12]"} onClick={copy}>{ICON.link}{copied ? "Copied" : "Copy"}</button>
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
