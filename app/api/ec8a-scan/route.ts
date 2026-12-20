import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { normalizeAiEc8aResult } from "@/lib/ec8a-ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic"]);

const EC8A_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    tallies: {
      type: "array",
      description: "Vote counts per political party acronym exactly as listed on the INEC Form EC8A sheet.",
      items: {
        type: "object",
        properties: {
          party: { type: "string", description: "Upper-case INEC party acronym (e.g., APC, LP, PDP, NNPP)." },
          votes: { type: "integer", description: "Whole-number votes announced for this party." },
        },
        required: ["party", "votes"],
      },
    },
    accredited: {
      type: ["integer", "null"],
      description: "Total accredited voters recorded on Form EC8A, or null if illegible.",
    },
    valid: {
      type: ["integer", "null"],
      description: "Total valid votes recorded on Form EC8A, or null if illegible.",
    },
    rejected: {
      type: ["integer", "null"],
      description: "Total rejected ballots recorded on Form EC8A, or null if illegible.",
    },
    sheetCode: {
      type: ["string", "null"],
      description: "INEC Polling Unit code (e.g., 24/11/01/005) or EC8A serial if visible.",
    },
    confidence: {
      type: "integer",
      description: "Overall transcription confidence from 0 to 100 based on image sharpness and legibility.",
    },
    tamperingSignals: {
      type: "array",
      items: { type: "string" },
      description: "Visual alteration signs: crossed-out figures, correction fluid/Tipp-Ex, smeared ink, missing presiding officer stamp/signature, cropped totals, or handwritten overwrite.",
    },
    notes: {
      type: "string",
      description: "Concise 1-sentence observer verification summary.",
    },
  },
  required: ["tallies", "accredited", "valid", "rejected", "confidence", "tamperingSignals", "notes"],
};

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        code: "MISSING_API_KEY",
        error: "Gemini API key is not configured on this server. Use on-device OCR fallback instead.",
      },
      { status: 503 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON request body." }, { status: 400 });
  }

  const rawImage = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const parties = Array.isArray(body.parties)
    ? body.parties.filter((p): p is string => typeof p === "string" && /^[A-Z]{1,6}$/i.test(p.trim())).map((p) => p.trim().toUpperCase())
    : [];
  const raceLabel = typeof body.raceLabel === "string" ? body.raceLabel.slice(0, 120) : "INEC Election";

  if (!rawImage || parties.length === 0) {
    return NextResponse.json({ ok: false, error: "Image payload and party ballot list are required." }, { status: 400 });
  }

  let mimeType = typeof body.mimeType === "string" ? body.mimeType.toLowerCase() : "image/jpeg";
  let base64Data = rawImage;
  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(rawImage);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    base64Data = dataUrlMatch[2];
  }
  if (!ALLOWED_MIME.has(mimeType)) {
    mimeType = "image/jpeg";
  }

  if (base64Data.length > 6_000_000) {
    return NextResponse.json({ ok: false, error: "Form EC8A image is too large. Keep uploads under 4 MB." }, { status: 413 });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const prompt = [
    `Inspect this photo of Nigerian INEC Form EC8A for: ${raceLabel}.`,
    `Valid ballot party acronyms: ${parties.join(", ")}.`,
    "Read the exact party vote counts (numbers in figures/words), plus Accredited Voters, Total Valid Votes, and Rejected Ballots.",
    "Report any visible tampering or legibility issues (correction fluid, overwritten digits, obscured rows, missing stamp/signature, glare) in tamperingSignals.",
    "Never invent figures that are unreadable or absent from the photo.",
  ].join(" ");

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      store: false,
      system_instruction:
        "You are a forensic election-result transcription assistant auditing Nigerian INEC Form EC8A polling-unit result sheets. Return strictly accurate structured JSON matching the schema.",
      input: [
        {
          type: "image",
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: "text",
          text: prompt,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: EC8A_RESPONSE_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      return NextResponse.json(
        { ok: false, code: "EMPTY_MODEL_OUTPUT", error: "AI scanner did not return structured tallies. Try clearer framing or use Offline OCR." },
        { status: 502 },
      );
    }

    const parsed = JSON.parse(jsonText);
    const result = normalizeAiEc8aResult(parsed, parties);
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI scanner request failed.";
    const status = /RESOURCE_EXHAUSTED|429/i.test(msg)
      ? 429
      : /API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)
        ? 503
        : 502;
    return NextResponse.json(
      {
        ok: false,
        code: status === 429 ? "RATE_LIMITED" : "AI_SCAN_ERROR",
        error:
          status === 429
            ? "AI scanner quota reached. Use on-device Offline OCR or enter tallies manually."
            : "AI Form EC8A scan could not complete. You can run on-device Offline OCR instead.",
        detail: msg.slice(0, 160),
      },
      { status },
    );
  }
}
