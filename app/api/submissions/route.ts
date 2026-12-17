import { NextResponse } from "next/server";
import { isTier, PARTY_IDS } from "@/lib/data";
import { addSubmission } from "@/lib/store";
import { validateInitData } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_THUMB = 150_000;

function num(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

function thumb(v: unknown): string | null {
  return typeof v === "string" && v.startsWith("data:image/") && v.length <= MAX_THUMB ? v : null;
}

function hash(v: unknown): string | null {
  return typeof v === "string" && /^[a-f0-9]{64}$/.test(v) ? v : null;
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const tier = body.tier;
  if (!isTier(tier)) return NextResponse.json({ ok: false, error: "Unknown election tier." }, { status: 400 });
  const puId = typeof body.puId === "string" ? body.puId : "";

  // Identity: verified Telegram user (HMAC) > unverified Telegram user > anonymous device id
  let userId = "";
  let telegramVerified = false;
  const initData = typeof body.initData === "string" ? body.initData : "";
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (initData && token) {
    const u = validateInitData(initData, token);
    if (u) {
      userId = "tg:" + u.id;
      telegramVerified = true;
    }
  }
  if (!userId && typeof body.telegramUserId === "number") userId = "tg-unverified:" + body.telegramUserId;
  if (!userId && typeof body.deviceId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.deviceId)) userId = "device:" + body.deviceId;
  if (!userId) return NextResponse.json({ ok: false, error: "Missing reporter identity." }, { status: 400 });

  const rawVotes = (body.votes ?? {}) as Record<string, unknown>;
  const votes: Record<string, number> = {};
  for (const p of PARTY_IDS) votes[p] = num(rawVotes[p] ?? 0);
  const accredited = num(body.accredited);
  const valid = num(body.valid);
  const rejected = num(body.rejected);
  if ([accredited, valid, rejected, ...Object.values(votes)].some((n) => Number.isNaN(n))) {
    return NextResponse.json({ ok: false, error: "All counts must be whole numbers." }, { status: 400 });
  }

  const gpsRaw = body.gps as { lat?: unknown; lng?: unknown; accuracy?: unknown } | null | undefined;
  const gps =
    gpsRaw && typeof gpsRaw.lat === "number" && typeof gpsRaw.lng === "number"
      ? { lat: gpsRaw.lat, lng: gpsRaw.lng, accuracy: typeof gpsRaw.accuracy === "number" ? gpsRaw.accuracy : undefined }
      : null;

  const surveyRaw = body.survey as { votedFor?: unknown; experience?: unknown; issues?: unknown } | null | undefined;
  const survey = surveyRaw
    ? {
        votedFor: typeof surveyRaw.votedFor === "string" ? surveyRaw.votedFor.slice(0, 40) : null,
        experience: typeof surveyRaw.experience === "string" ? surveyRaw.experience.slice(0, 40) : null,
        issues: Array.isArray(surveyRaw.issues) ? surveyRaw.issues.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 60)) : [],
      }
    : null;

  const videoSeconds = typeof body.videoSeconds === "number" && Number.isFinite(body.videoSeconds) ? body.videoSeconds : null;

  const result = addSubmission({
    puId,
    tier,
    userId,
    telegramVerified,
    votes,
    accredited,
    valid,
    rejected,
    hasVideo: body.hasVideo === true,
    hasPhoto: body.hasPhoto === true,
    videoSeconds,
    videoHash: hash(body.videoHash),
    photoHash: hash(body.photoHash),
    photoThumb: thumb(body.photoThumb),
    videoThumb: thumb(body.videoThumb),
    gps,
    survey,
  });

  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  return NextResponse.json({ ...result, telegramVerified }, { status: 201 });
}
