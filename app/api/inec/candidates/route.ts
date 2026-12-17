import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { candidateSummary, raceFor } from "@/lib/candidates";

export const runtime = "nodejs";

// GET /api/inec/candidates                              -> publication summary
// GET /api/inec/candidates?tier=senate&state=LA[&constituency=LAGOS CENTRAL]
export async function GET(req: Request) {
  const u = new URL(req.url);
  const t = u.searchParams.get("tier");
  if (!t) return NextResponse.json(candidateSummary());
  if (!isTier(t)) return NextResponse.json({ error: "Unknown tier" }, { status: 400 });
  return NextResponse.json(raceFor(t, u.searchParams.get("state")?.toUpperCase(), u.searchParams.get("constituency")));
}
