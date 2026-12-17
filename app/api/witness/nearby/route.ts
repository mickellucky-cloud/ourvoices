import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { nearbyWitness } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/witness/nearby?lat=6.4549&lng=3.3947&radiusKm=2&tier=presidential
// Nearby INEC polling units that need a (second) witness: disputed -> pending_verification -> unreported, then by distance.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lng = Number(u.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 3 || lat > 15 || lng < 2 || lng > 15.5) {
    return NextResponse.json({ error: "Provide lat and lng inside Nigeria." }, { status: 400 });
  }
  const r = Number(u.searchParams.get("radiusKm") ?? 2);
  const radiusKm = Number.isFinite(r) ? Math.min(5, Math.max(0.2, r)) : 2;
  const t = u.searchParams.get("tier") ?? "presidential";
  const lim = Number(u.searchParams.get("limit") ?? 30);
  const data = await nearbyWitness(lat, lng, radiusKm, isTier(t) ? t : "presidential", Number.isFinite(lim) ? Math.min(100, Math.max(1, lim)) : 30);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
