import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { getPUDetail, getTree } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json(getTree(), { headers: { "Cache-Control": "no-store" } });
  const tierParam = url.searchParams.get("tier") ?? "presidential";
  const tier = isTier(tierParam) ? tierParam : "presidential";
  const detail = getPUDetail(id, tier);
  if (!detail) return NextResponse.json({ error: "Polling unit not found" }, { status: 404 });
  return NextResponse.json(detail, { headers: { "Cache-Control": "no-store" } });
}
