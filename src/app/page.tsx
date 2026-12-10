"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  FileCheck2,
  FileInput,
  Scale,
} from "lucide-react";
import InventoryReconcilerTool from "@/components/InventoryReconcilerTool";
import InvoiceMatchingTool from "@/components/InvoiceMatchingTool";
import OrderAutomationTool from "@/components/OrderAutomationTool";
import QuoteComparisonTool from "@/components/QuoteComparisonTool";

type ToolId = "inventory" | "invoice" | "orders" | "quotes";

const TOOLS: Array<{
  id: ToolId;
  badge: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "inventory",
    badge: "01",
    label: "Inventory & IDoc",
    subtitle: "MB51 · MI20 · WE01",
    icon: Boxes,
  },
  {
    id: "invoice",
    badge: "02",
    label: "3-Way Invoice Match",
    subtitle: "PO · GRN · MIRO",
    icon: FileCheck2,
  },
  {
    id: "orders",
    badge: "03",
    label: "Order Automation",
    subtitle: "WhatsApp · Excel · PDF",
    icon: FileInput,
  },
  {
    id: "quotes",
    badge: "04",
    label: "Vendor Quote Compare",
    subtitle: "Multi-Currency · UOM",
    icon: Scale,
  },
];

export default function HomePage() {
  const [activeTool, setActiveTool] = useState<ToolId>("inventory");

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#171614]">
      {/* Subtle 4-color studio top bar matching portfolio & LinkedIn brand */}
      <div className="grid h-1 w-full grid-cols-4" aria-hidden="true">
        <div className="bg-[#C84B24]" />
        <div className="bg-[#1842B6]" />
        <div className="bg-[#154D3A]" />
        <div className="bg-[#C27D0E]" />
      </div>

      {/* Crisp White App Header */}
      <header className="border-b border-[#E6E2D8] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-[#171614] sm:text-2xl">
                SAP AI Reconciler<span className="text-[#C84B24]">.</span>
              </h1>
              <span className="rounded-md border border-[#D6E2FF] bg-[#EFF4FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1842B6]">
                4-Tool ERP Suite
              </span>
            </div>
            <p className="mt-1 text-sm text-[#57534E]">
              Practical SAP Retail &amp; MM support tools — click any sample button or upload your own file, no login required.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <a
              href="https://github.com/donetj/sap-ai-reconciler"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[#44403C] transition hover:border-[#171614]/30 hover:text-[#171614]"
            >
              GitHub
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a
              href="https://donet-portfolio.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2D8] bg-white px-3 py-1.5 font-medium text-[#171614] shadow-xs transition hover:border-[#1842B6] hover:text-[#1842B6]"
            >
              Built by Donet Joseph
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Clean 4-Tool Selector Tabs */}
        <nav
          aria-label="SAP AI Operations Tools"
          role="tablist"
          className="mb-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTool(tool.id)}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                  isActive
                    ? "border-[#1842B6] bg-white shadow-sm ring-1 ring-[#1842B6]/15"
                    : "border-[#E6E2D8] bg-white/80 hover:border-[#CBC4B6] hover:bg-white"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
                    isActive
                      ? "border-[#D6E2FF] bg-[#EFF4FF] text-[#1842B6]"
                      : "border-[#EAE6DD] bg-[#FAF9F6] text-[#57534E] group-hover:text-[#171614]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        isActive ? "text-[#1842B6]" : "text-[#78716C]"
                      }`}
                    >
                      {tool.badge}
                    </span>
                    <span className="truncate text-sm font-semibold text-[#171614]">
                      {tool.label}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-[#78716C]">
                    {tool.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* All 4 tool workspaces stay mounted so switching preserves data */}
        <section className={activeTool === "inventory" ? "block" : "hidden"}>
          <InventoryReconcilerTool />
        </section>
        <section className={activeTool === "invoice" ? "block" : "hidden"}>
          <InvoiceMatchingTool />
        </section>
        <section className={activeTool === "orders" ? "block" : "hidden"}>
          <OrderAutomationTool />
        </section>
        <section className={activeTool === "quotes" ? "block" : "hidden"}>
          <QuoteComparisonTool />
        </section>

        {/* Quiet Footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2D8] pt-5 text-xs text-[#78716C]">
          <span>
            Deterministic TypeScript math &bull; Zero arithmetic hallucinations &bull; Optional Gemini 2.5 Flash summaries
          </span>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/donetj/sap-ai-reconciler"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#171614]"
            >
              Open-Source Code
            </a>
            <a
              href="https://donet-portfolio.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#171614]"
            >
              donet-portfolio.vercel.app
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
