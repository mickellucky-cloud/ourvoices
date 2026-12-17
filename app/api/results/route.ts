import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { getResults, getSurveySummary } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const tierParam = url.searchParams.get("tier") ?? "presidential";
  const tier = isTier(tierParam) ? tierParam : "presidential";
  const state = url.searchParams.get("state");
  const data = getResults(tier, state ? state.toUpperCase() : null);
  return NextResponse.json(
    { ...data, survey: getSurveySummary(tier) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
