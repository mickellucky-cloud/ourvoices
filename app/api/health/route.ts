import { NextResponse } from "next/server";
import { storageStatus } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const s = await storageStatus();
  return NextResponse.json({ ok: true, service: "werev", ...s, time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
