import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Outfit } from "next/font/google";
import { LiveDataProvider } from "@/components/LiveDataProvider";
import { DisputeAlertToast } from "@/components/LiveControls";
import { ServiceWorkerRegister } from "@/components/PWAInstall";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const interLocal = localFont({
  src: [
    { path: "../assets/fonts/Inter-Regular.ttf", weight: "400", style: "normal" },
    { path: "../assets/fonts/Inter-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-public-sans",
  display: "swap",
});

const outfitDisplay = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://ourvoice-omega.vercel.app"),
  title: "weRev — OurVoice · Nigerian Citizen Election Monitor",
  description:
    "Unofficial citizen-monitored polling-unit results for Nigerian elections, verified by collective photo and video evidence.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "weRev",
  },
  openGraph: {
    title: "weRev — Nigerian Citizen Election Monitor",
    description: "Tamper-evident, evidence-weighted citizen polling-unit results.",
    images: [{ url: "/api/share-card?scope=national&id=NG&tier=presidential", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    images: [{ url: "/api/share-card?scope=national&id=NG&tier=presidential" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#030a07",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${interLocal.variable} ${outfitDisplay.variable}`} suppressHydrationWarning>
      <body className="newsroom-canvas relative min-h-screen bg-background font-sans text-foreground antialiased" suppressHydrationWarning>
        <div aria-hidden="true" className="miniapp-grid pointer-events-none fixed inset-0 z-0 opacity-75" />
        <div aria-hidden="true" className="miniapp-grain pointer-events-none fixed inset-0 z-0" />
        <div className="relative z-10">
          <LiveDataProvider>
            {children}
            <DisputeAlertToast />
            <Toaster />
            <ServiceWorkerRegister />
          </LiveDataProvider>
        </div>
      </body>
    </html>
  );
}
