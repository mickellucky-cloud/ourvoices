import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// MOCKED — @vercel/blob replaced with in-memory Map stub for AI Studio runtime.
const blobStore = new Map<string, { contentType: string; size: number }>();
void blobStore;

export async function GET() {
  return NextResponse.json({ blob: "inline" });
}

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      storage: "inline",
      error: "Vercel Blob is not configured; evidence is kept as hashed thumbnails.",
    },
    { status: 503 }
  );
}
