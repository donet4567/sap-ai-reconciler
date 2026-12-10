import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAP AI Reconciler — ERP Operations & Automation Suite",
  description:
    "Deterministic SAP Retail & MM operations suite: Inventory & POS IDoc Reconciliation, 3-Way Invoice Matching (PO/GRN/MIRO), WhatsApp/Excel/PDF Order Automation, and Multi-Currency Vendor Quote Comparison.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
