import type { Metadata, Viewport } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SetupNotice from "@/components/SetupNotice";
import MascotChat from "@/components/MascotChat";
import MascotIntro from "@/components/MascotIntro";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { DeliveryCartProvider } from "@/components/DeliveryCartProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ONIT Market | More Ways to Make a Deal",
  description:
    "ONIT Market — buy, sell, barter, trade items, exchange work, and bid in auctions.",
  manifest: "/manifest.webmanifest",
  applicationName: "ONIT Market",
  appleWebApp: {
    capable: true,
    title: "OnIt",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#111827",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <DeliveryCartProvider>
          <div className="topbar">
            <strong>ONIT MARKET</strong> — Buy it. Sell it. Trade it. Get ONit.
          </div>
          <SetupNotice />
          <Header />
          <main>{children}</main>
          <Footer />
          <MascotChat />
          <MascotIntro />
          <ServiceWorkerRegister />
        </DeliveryCartProvider>
      </body>
    </html>
  );
}
