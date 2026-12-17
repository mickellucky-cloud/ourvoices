import { NextResponse } from "next/server";
import { nearestPUs } from "@/lib/inec";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lng = Number(u.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 3 || lat > 15 || lng < 2 || lng > 16) {
    return NextResponse.json({ error: "Coordinates outside Nigeria" }, { status: 400 });
  }
  return NextResponse.json({ results: await nearestPUs(lat, lng, 5) }, { headers: { "Cache-Control": "no-store" } });
}
