import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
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
  themeColor: "#090d14",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${interLocal.variable}`} suppressHydrationWarning>
      <body className="newsroom-canvas min-h-screen bg-background font-sans text-foreground antialiased" suppressHydrationWarning>
        <LiveDataProvider>
          {children}
          <DisputeAlertToast />
          <Toaster />
          <ServiceWorkerRegister />
        </LiveDataProvider>
      </body>
    </html>
  );
}
