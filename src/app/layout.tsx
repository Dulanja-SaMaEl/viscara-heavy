import type { Metadata } from "next";
import { ToasterProvider } from "@/components/ToasterProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "VISCARA — Lubricant Shop POS & Reports",
  description:
    "Point of Sale, Inventory Pricing Matrix, Purchase GRN, Printable 80mm/A4 Invoices, and Business Reporting System for Viscara Lubricant Shop.",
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
        {children}
        <ToasterProvider />
      </body>
    </html>
  );
}
