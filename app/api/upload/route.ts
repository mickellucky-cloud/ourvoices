import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { hasBlob } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Evidence media (10 s announcement video, Form EC8A photo) -> Vercel Blob.
// Files are content-addressed by their SHA-256 so the same proof always maps to the same URL.
const PATH_RE = /^evidence\/(video|photo)\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/;
const MAX = 60 * 1024 * 1024;

export async function GET() {
  return NextResponse.json({ blob: hasBlob() ? "vercel-blob" : "inline" });
}

export async function POST(req: Request) {
  if (!hasBlob()) return NextResponse.json({ ok: false, storage: "inline", error: "Vercel Blob is not configured; evidence is kept as hashed thumbnails." }, { status: 503 });
  const ct = req.headers.get("content-type") ?? "";
  // Small files: direct server-side put() via multipart/form-data (file, kind, sha256)
  if (ct.startsWith("multipart/form-data")) {
    const fd = await req.formData();
    const file = fd.get("file");
    const kind = fd.get("kind");
    const sha = fd.get("sha256");
    if (!(file instanceof File) || (kind !== "video" && kind !== "photo") || typeof sha !== "string" || !/^[a-f0-9]{64}$/.test(sha)) return NextResponse.json({ ok: false, error: "Expected file, kind (video|photo) and sha256." }, { status: 400 });
    if (!(kind === "video" ? file.type.startsWith("video/") : file.type.startsWith("image/"))) return NextResponse.json({ ok: false, error: "Unsupported media type." }, { status: 415 });
    const ext = (file.name.split(".").pop() ?? (kind === "video" ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
    const blob = await put("evidence/" + kind + "/" + sha + "." + ext, file, { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: file.type });
    return NextResponse.json({ ok: true, storage: "vercel-blob", url: blob.url, pathname: blob.pathname });
  }
  // Large files: client upload token exchange (@vercel/blob/client upload())
  try {
    const body = (await req.json()) as HandleUploadBody;
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!PATH_RE.test(pathname)) throw new Error("Invalid evidence path");
        const isVideo = pathname.startsWith("evidence/video/");
        return { allowedContentTypes: isVideo ? ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/x-matroska"] : ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"], maximumSizeInBytes: MAX, addRandomSuffix: false, allowOverwrite: true };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
