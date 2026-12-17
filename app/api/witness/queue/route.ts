import { NextResponse } from "next/server";
import { STATE_BY_CODE, isTier } from "@/lib/data";
import { witnessQueue } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/witness/queue?tier=presidential&state=LA -> disputed + single-witness polling units (nationwide or one state)
export async function GET(req: Request) {
  const u = new URL(req.url);
  const t = u.searchParams.get("tier") ?? "presidential";
  const st = u.searchParams.get("state")?.toUpperCase() ?? null;
  const data = await witnessQueue(isTier(t) ? t : "presidential", st && STATE_BY_CODE[st] ? st : null);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
