import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "weRev — OurVoice · Nigerian Citizen Election Monitor",
  description:
    "Unofficial citizen-monitored polling-unit results for Nigerian elections, verified by collective photo and video evidence.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07090D",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="grid-canvas min-h-screen antialiased">{children}</body>
    </html>
  );
}
