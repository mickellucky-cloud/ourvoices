import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isTier, type TierId } from "@/lib/data";
import { SITE_URL, getSnapshot, isScope } from "@/lib/snapshot";
import { ShareActions } from "@/components/ShareButtons";
import { Emblem } from "@/components/ui";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { params: Promise<{ scope: string; id: string }>; searchParams: Promise<{ tier?: string }> };

async function load({ params, searchParams }: P) {
  const { scope, id } = await params;
  const { tier: t } = await searchParams;
  const tier: TierId = isTier(t) ? t : "presidential";
  if (!isScope(scope)) return null;
  return getSnapshot(scope, decodeURIComponent(id), tier);
}

export async function generateMetadata(p: P): Promise<Metadata> {
  const s = await load(p);
  if (!s) return { title: "weRev proof not found" };
  const title = "weRev · " + s.title + " · " + s.statusLabel;
  const description = s.subtitle + " — " + s.witnesses + " citizen witness" + (s.witnesses === 1 ? "" : "es") + ". " + (s.totalValid ? s.totalValid.toLocaleString("en-US") + " valid votes reported." : "0 reports — awaiting Election Day.") + " SHA-256 " + s.fingerprint.slice(0, 16) + "…";
  const image = { url: SITE_URL + s.cardPath, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical: SITE_URL + s.proofPath },
    openGraph: { title, description, url: SITE_URL + s.proofPath, siteName: "weRev — OurVoice", type: "article", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function SharePage(p: P) {
  const s = await load(p);
  if (!s) notFound();
  const portal = s.scope === "national" ? "/" : "/";
  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 pb-16 pt-5">
      <header className="flex items-center justify-between rounded-full glass-strong py-2 pl-2.5 pr-2">
        <Link href="/" className="flex items-center gap-2.5"><Emblem size={32} /><span className="display text-[16px] text-white">weRev</span></Link>
        <Link href={s.scope === "pu" ? "/miniapp?pu=" + encodeURIComponent(s.id) : "/miniapp"} className="cta press rounded-full px-4 py-2 text-[12.5px] font-semibold">Report from your polling unit</Link>
      </header>
      <main className="mt-5 space-y-4">
        <div className="px-1">
          <p className="label-caps">Tamper-evident citizen proof · {s.tierLabel}</p>
          <h1 className="display mt-1 text-[26px] leading-tight text-white">{s.title}</h1>
          <p className="mt-1 text-[13.5px] text-slate-400">{s.subtitle}</p>
        </div>
        <div className="overflow-hidden rounded-[24px] glass p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.cardPath} alt={"weRev share card for " + s.title} width={1200} height={630} className="block h-auto w-full rounded-[18px]" />
        </div>
        <section className="rounded-[22px] glass p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Status", s.statusLabel], ["Witnesses", s.witnesses.toLocaleString("en-US")], [s.scope === "pu" ? "Valid votes" : "PUs reported", s.scope === "pu" ? s.totalValid.toLocaleString("en-US") : s.reported.toLocaleString("en-US") + " / " + s.puTotal.toLocaleString("en-US")], ["Snapshot", s.timestampWAT]].map(([k, v]) => (
              <div key={k} className="card-inset px-3 py-2.5"><p className="label-caps">{k}</p><p className="mt-1 text-[13.5px] font-semibold tabular-nums text-white">{v}</p></div>
            ))}
          </div>
          <p className="label-caps mt-4">SHA-256 snapshot fingerprint</p>
          <p className="mt-1 break-all font-mono text-[12px] text-emerald-300">{s.fingerprint}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-slate-500">The fingerprint hashes this scope&apos;s status, witness count and party tallies. Re-open this link any time: if the citizen record changes, the fingerprint changes — so screenshots can be checked against the live record. Unofficial citizen-monitored results, not official INEC results.</p>
          <div className="mt-4"><ShareActions scope={s.scope} id={s.shareId} tier={s.tier} title={s.title} /></div>
        </section>
        <div className="flex justify-center gap-2">
          <Link href={portal} className="glide press rounded-full bg-white/[0.08] px-4 py-2 text-[12.5px] font-medium text-white hairline">Open live results portal</Link>
          <Link href={s.scope === "pu" ? "/miniapp?pu=" + encodeURIComponent(s.id) : "/miniapp"} className="glide press rounded-full bg-white/[0.08] px-4 py-2 text-[12.5px] font-medium text-white hairline">{s.scope === "pu" ? "Corroborate this PU" : "Open web reporter"}</Link>
        </div>
      </main>
    </div>
  );
}
