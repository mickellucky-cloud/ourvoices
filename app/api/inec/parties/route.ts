import { NextResponse } from "next/server";
import { PARTIES, PARTIES_SOURCE } from "@/lib/data";

export const dynamic = "force-static";

export async function GET() {
  return NextResponse.json({ ...PARTIES_SOURCE, count: PARTIES.length, parties: PARTIES.map(({ color: _c, ...p }) => p) });
}
