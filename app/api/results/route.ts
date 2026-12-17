import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { getResults } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const t = url.searchParams.get("tier") ?? "presidential";
  const tier = isTier(t) ? t : "presidential";
  const state = url.searchParams.get("state")?.toUpperCase() ?? null;
  const constituency = url.searchParams.get("constituency");
  const data = await getResults(tier, state, constituency);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
