import type { Metadata } from "next";
import Script from "next/script";
import MiniApp from "@/components/MiniApp";

export const metadata: Metadata = {
  title: "OurVoice Reporter — Telegram Mini App",
};

export default function MiniAppPage() {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <MiniApp />
    </>
  );
}
