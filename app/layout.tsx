import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://ourvoice-omega.vercel.app"),
  title: "weRev — OurVoice · Nigerian Citizen Election Monitor",
  description:
    "Unofficial citizen-monitored polling-unit results for Nigerian elections, verified by collective photo and video evidence.",
  icons: { icon: "/icon.svg" },
  openGraph: { title: "weRev — Nigerian Citizen Election Monitor", description: "Tamper-evident, evidence-weighted citizen polling-unit results.", images: [{ url: "/api/share-card?scope=national&id=NG&tier=presidential", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/api/share-card?scope=national&id=NG&tier=presidential"] },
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
