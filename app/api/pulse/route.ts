import { NextResponse } from "next/server";
import { STATE_BY_CODE } from "@/lib/data";
import { isPulseTag } from "@/lib/pulse";
import { addPulse, getPulse } from "@/lib/store";
import { validateInitData } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/pulse?state=LA&pu=25/01/01/001 -> nationwide + per-state tag counts and the recent pulse log
export async function GET(req: Request) {
  const u = new URL(req.url);
  const st = u.searchParams.get("state")?.toUpperCase() ?? null;
  const pu = u.searchParams.get("pu");
  const data = await getPulse(st && STATE_BY_CODE[st] ? st : null, pu && /^\d{2}\/\d{2}\/\d{2}\/\d{3}$/.test(pu) ? pu : null);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

// POST { puCode, tag, note?, gps?, initData? | telegramUserId? | deviceId }
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 }); }
  if (!isPulseTag(body.tag)) return NextResponse.json({ ok: false, error: "Unknown pulse tag." }, { status: 400 });
  const puCode = typeof body.puCode === "string" ? body.puCode : "";
  let userId = "";
  let telegramVerified = false;
  const initData = typeof body.initData === "string" ? body.initData : "";
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (initData && token) { const tu = validateInitData(initData, token); if (tu) { userId = "tg:" + tu.id; telegramVerified = true; } }
  if (!userId && typeof body.telegramUserId === "number") userId = "tg-unverified:" + body.telegramUserId;
  if (!userId && typeof body.deviceId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.deviceId)) userId = "device:" + body.deviceId;
  if (!userId) return NextResponse.json({ ok: false, error: "Missing reporter identity." }, { status: 400 });
  const g = body.gps as { lat?: unknown; lng?: unknown } | null | undefined;
  const gps = g && typeof g.lat === "number" && typeof g.lng === "number" ? { lat: g.lat, lng: g.lng } : null;
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().replace(/\s+/g, " ").slice(0, 140) : null;
  const r = await addPulse({ puCode, tag: body.tag, userId, telegramVerified, note, gps });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: r.status });
  return NextResponse.json({ ...r, telegramVerified }, { status: 201 });
}
