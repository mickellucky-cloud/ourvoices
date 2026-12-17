import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { getPUDetail, lgaWards, wardPUs } from "@/lib/store";
import { getIndex } from "@/lib/inec";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/polling-units                         -> INEC directory totals per state
// GET /api/polling-units?state=LA&lga=01&tier=   -> wards of an LGA with citizen-report status
// GET /api/polling-units?state=LA&lga=01&ward=01 -> polling units of a ward with consensus status
// GET /api/polling-units?id=25/01/01/001&tier=   -> polling unit evidence drawer
export async function GET(req: Request) {
  const u = new URL(req.url);
  const t = u.searchParams.get("tier") ?? "presidential";
  const tier = isTier(t) ? t : "presidential";
  const id = u.searchParams.get("id");
  const no = { headers: { "Cache-Control": "no-store" } };
  if (id) {
    const d = await getPUDetail(id, tier);
    return d ? NextResponse.json(d, no) : NextResponse.json({ error: "Polling unit not found in INEC directory" }, { status: 404 });
  }
  const state = u.searchParams.get("state")?.toUpperCase();
  const lga = u.searchParams.get("lga");
  const ward = u.searchParams.get("ward");
  if (state && lga && ward) {
    const d = await wardPUs(state, lga, ward, tier);
    return d ? NextResponse.json(d, no) : NextResponse.json({ error: "Ward not found" }, { status: 404 });
  }
  if (state && lga) {
    const d = await lgaWards(state, lga, tier);
    return d ? NextResponse.json(d, no) : NextResponse.json({ error: "LGA not found" }, { status: 404 });
  }
  const idx = await getIndex();
  return NextResponse.json({ source: idx.source, retrievedAt: idx.retrievedAt, totals: idx.totals, states: idx.states.map(({ bbox: _b, ...s }) => s) }, no);
}
