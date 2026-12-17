import { NextResponse } from "next/server";
import { isTier } from "@/lib/data";
import { addSubmission } from "@/lib/store";
import { validateInitData } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_THUMB = 150_000;
const num = (v: unknown) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const thumb = (v: unknown) => (typeof v === "string" && v.startsWith("data:image/") && v.length <= MAX_THUMB ? v : null);
const blobUrl = (v: unknown) => (typeof v === "string" && v.length < 400 && /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/evidence\/(video|photo)\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/.test(v) ? v : null);
const hash = (v: unknown) => (typeof v === "string" && /^[a-f0-9]{64}$/.test(v) ? v : null);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }
  const tier = body.tier;
  if (!isTier(tier)) return NextResponse.json({ ok: false, error: "Unknown election tier." }, { status: 400 });
  const puCode = typeof body.puCode === "string" ? body.puCode : "";

  let userId = "";
  let telegramVerified = false;
  const initData = typeof body.initData === "string" ? body.initData : "";
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (initData && token) {
    const u = validateInitData(initData, token);
    if (u) { userId = "tg:" + u.id; telegramVerified = true; }
  }
  if (!userId && typeof body.telegramUserId === "number") userId = "tg-unverified:" + body.telegramUserId;
  if (!userId && typeof body.deviceId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.deviceId)) userId = "device:" + body.deviceId;
  if (!userId) return NextResponse.json({ ok: false, error: "Missing reporter identity." }, { status: 400 });

  const rawVotes = (body.votes ?? {}) as Record<string, unknown>;
  const votes: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawVotes)) if (/^[A-Z]{1,5}$/.test(k)) votes[k] = num(v);
  const accredited = num(body.accredited), valid = num(body.valid), rejected = num(body.rejected);
  if ([accredited, valid, rejected, ...Object.values(votes)].some((n) => Number.isNaN(n))) {
    return NextResponse.json({ ok: false, error: "All counts must be whole numbers." }, { status: 400 });
  }
  const g = body.gps as { lat?: unknown; lng?: unknown; accuracy?: unknown } | null | undefined;
  const gps = g && typeof g.lat === "number" && typeof g.lng === "number" ? { lat: g.lat, lng: g.lng, accuracy: typeof g.accuracy === "number" ? g.accuracy : undefined } : null;
  const sv = body.survey as { votedFor?: unknown; experience?: unknown; issues?: unknown } | null | undefined;
  const survey = sv
    ? { votedFor: typeof sv.votedFor === "string" ? sv.votedFor.slice(0, 20) : null, experience: typeof sv.experience === "string" ? sv.experience.slice(0, 40) : null, issues: Array.isArray(sv.issues) ? sv.issues.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 60)) : [] }
    : null;

  let ocrTallies: Record<string, number> | null = null;
  if (body.ocrTallies && typeof body.ocrTallies === "object") {
    ocrTallies = {};
    for (const [k, v] of Object.entries(body.ocrTallies as Record<string, unknown>)) if (/^[A-Z]{1,5}$/.test(k) && Number.isFinite(num(v))) ocrTallies[k] = num(v);
  }
  const ocrConfidence = typeof body.ocrConfidence === "number" && Number.isFinite(body.ocrConfidence) ? Math.max(0, Math.min(100, Math.round(body.ocrConfidence))) : null;

  const result = await addSubmission({
    puCode,
    tier,
    constituency: typeof body.constituency === "string" ? body.constituency : null,
    userId,
    telegramVerified,
    votes,
    accredited,
    valid,
    rejected,
    hasVideo: body.hasVideo === true,
    hasPhoto: body.hasPhoto === true,
    videoSeconds: typeof body.videoSeconds === "number" && Number.isFinite(body.videoSeconds) ? body.videoSeconds : null,
    videoHash: hash(body.videoHash),
    photoHash: hash(body.photoHash),
    photoThumb: thumb(body.photoThumb),
    videoThumb: thumb(body.videoThumb),
    gps,
    survey,
    ocrTallies,
    ocrConfidence,
    photoUrl: blobUrl(body.photoUrl),
    videoUrl: blobUrl(body.videoUrl),
  });
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  return NextResponse.json({ ...result, telegramVerified }, { status: 201 });
}
