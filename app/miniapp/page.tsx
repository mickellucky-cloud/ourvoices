import type { Metadata } from "next";
import Script from "next/script";
import MiniApp from "@/components/MiniApp";

export const metadata: Metadata = {
  title: "weRev — Citizen Election Reporter & Form EC8A Scanner",
  description:
    "Submit polling-unit Form EC8A tallies, AI scan verification, video proof, and Election-Day pulse reports.",
};

export default function MiniAppPage() {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <MiniApp />
    </>
  );
}
