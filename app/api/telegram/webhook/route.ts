import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface TgUpdate {
  message?: { chat: { id: number; type: string }; text?: string; from?: { first_name?: string } };
}

function baseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  return "https://" + host;
}

// Replies are returned directly in the webhook response body (Telegram "reply in webhook"
// feature), so the bot token never needs to live on the server for /start.
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let update: TgUpdate;
  try {
    update = (await req.json()) as TgUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }
  const msg = update.message;
  const text = msg?.text?.trim() ?? "";
  if (!msg || !/^\/(start|help|report|results)\b/.test(text)) return NextResponse.json({ ok: true });

  const base = baseUrl(req);
  const name = msg.from?.first_name ? " " + msg.from.first_name : "";
  const isPrivate = msg.chat.type === "private";
  const reply = {
    method: "sendMessage",
    chat_id: msg.chat.id,
    parse_mode: "HTML",
    text:
      "🇳🇬 <b>Welcome to OurVoice" + name + "!</b>\n\n" +
      "A citizen tool to monitor polling-unit results with collective photo/video evidence.\n\n" +
      "1️⃣ Locate your polling unit\n2️⃣ Enter the announced count\n3️⃣ Attach the 10-second announcement video + result sheet photo\n4️⃣ See the citizen consensus status\n\n" +
      "<i>Unofficial citizen-monitored reports — not official INEC results. Directory, parties and candidates from official INEC publications.</i>",
    reply_markup: {
      inline_keyboard: [
        [isPrivate ? { text: "🗳️ Open OurVoice Reporter", web_app: { url: base + "/miniapp" } } : { text: "🗳️ Open OurVoice Reporter", url: base + "/miniapp" }],
        [{ text: "🌍 Live Results Portal", url: base + "/" }],
      ],
    },
  };
  return NextResponse.json(reply);
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "ourvoice-telegram-webhook" });
}
