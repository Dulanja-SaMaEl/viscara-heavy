import type { Metadata, Viewport } from "next";
import { PwaInstallProvider } from "@/components/PwaInstallProvider";
import { ToasterProvider } from "@/components/ToasterProvider";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#141416",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Viscara Heavy — Lubricant Shop POS & Reports",
  description:
    "Point of Sale, Inventory Pricing Matrix, Purchase GRN, Printable 80mm/A4 Invoices, and Business Reporting System for Viscara Heavy.",
  applicationName: "Viscara Heavy POS",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Viscara POS",
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <PwaInstallProvider>
          {children}
          <ToasterProvider />
        </PwaInstallProvider>
      </body>
    </html>
  );
}
