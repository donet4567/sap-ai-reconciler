"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  FileCheck2,
  FileInput,
  Scale,
  ShieldCheck,
  Sparkles,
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
    <div className="min-h-screen bg-[#070b14] text-slate-200">
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        {/* Top Suite Header */}
        <header className="mb-6 flex flex-col gap-4 border-b border-slate-800/90 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              SAP IS-Retail / MM Operations Suite &bull; Deterministic Math + Grounded AI
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              SAP AI Reconciler &amp; Operations Toolkit
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Four practical ERP support tools in one workspace — built from 6 years of GCC hypermarket
              SAP Retail operations. No login required; click any sample button or upload your own file.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-Hallucination Math
            </span>
            <a
              href="https://donet-portfolio.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              Built by Donet Joseph
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </header>

        {/* 4-Tool Primary Navigation Tabs */}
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
                    ? "border-cyan-400 bg-slate-900 shadow-lg shadow-cyan-500/10"
                    : "border-slate-800/90 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900/70"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
                    isActive
                      ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                      : "border-slate-800 bg-slate-950 text-slate-400 group-hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        isActive ? "text-cyan-400" : "text-slate-500"
                      }`}
                    >
                      {tool.badge}
                    </span>
                    <span
                      className={`truncate text-sm font-semibold ${
                        isActive ? "text-white" : "text-slate-200"
                      }`}
                    >
                      {tool.label}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                    {tool.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Keep all 4 tool workspaces mounted so switching tabs preserves state cleanly */}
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

        {/* Subtle Footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-5 text-xs text-slate-500">
          <span>
            SAP AI Reconciler Suite &bull; Deterministic TypeScript Math + Zod Validation + Optional Gemini 2.5 Flash
          </span>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/donetj/sap-ai-reconciler"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-300"
            >
              GitHub Source
            </a>
            <a
              href="https://donet-portfolio.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-300"
            >
              Portfolio
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
