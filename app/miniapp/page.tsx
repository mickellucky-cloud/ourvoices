import type { Metadata } from "next";
import Script from "next/script";
import { Outfit } from "next/font/google";
import MiniApp from "@/components/MiniApp";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "weRev — Citizen Election Reporter & Form EC8A Scanner",
  description:
    "Submit polling-unit Form EC8A tallies, AI scan verification, video proof, and Election-Day pulse reports.",
};

export default function MiniAppPage() {
  return (
    <div className={outfit.variable}>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <MiniApp />
    </div>
  );
}
