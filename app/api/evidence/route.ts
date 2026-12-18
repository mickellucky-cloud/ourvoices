import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { getEvidenceFeed, type EvidenceKind } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KINDS = new Set<EvidenceKind>(["all", "video", "photo", "disputed"]);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limitRaw = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(60, Math.floor(limitRaw)) : 24;
  const beforeRaw = url.searchParams.get("before");
  const before = beforeRaw && Number.isFinite(Number(beforeRaw)) ? Number(beforeRaw) : null;
  const state = url.searchParams.get("state")?.toUpperCase() || null;
  const lga = url.searchParams.get("lga") || null;
  const tierRaw = url.searchParams.get("tier");
  const tier = tierRaw && isTier(tierRaw) ? tierRaw : null;
  const kindRaw = (url.searchParams.get("kind") ?? "all") as EvidenceKind;
  const kind: EvidenceKind = KINDS.has(kindRaw) ? kindRaw : "all";

  const payload = await getEvidenceFeed({ limit, before, state, lga, tier, kind });
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
