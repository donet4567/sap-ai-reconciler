import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAP AI Reconciler — ERP Operations & Automation Toolkit",
  description:
    "Clean enterprise SAP Retail & MM operations toolkit: Inventory & POS IDoc Reconciliation, 3-Way Invoice Matching (PO/GRN/MIRO), WhatsApp/Excel/PDF Order Automation, and Multi-Currency Vendor Quote Comparison.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F6F3] text-[#171614] antialiased selection:bg-[#1842B6]/15 selection:text-[#1842B6]">
        {children}
      </body>
    </html>
  );
}
