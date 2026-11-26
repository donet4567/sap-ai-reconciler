import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAP AI Reconciler — IS-Retail & MM Discrepancy Copilot",
  description:
    "Deterministic SAP MM/IS-Retail variance engine paired with hybrid pgvector RAG, Gemini structured triage, citation guardrails, and GLPI ticket drafting.",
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
