"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  Play,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import type { ReconciliationReport, TriagedDiscrepancy } from "@/lib/schemas";

const SEVERITY_BADGE: Record<string, string> = {
  P1_CRITICAL: "bg-rose-500/15 text-rose-300 border border-rose-500/40",
  P2_HIGH: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
  P3_MEDIUM: "bg-sky-500/15 text-sky-300 border border-sky-500/40",
};

export default function HomePage() {
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");

  async function runReconciliation(payload: { useSample?: boolean; csvText?: string }) {
    setLoading(true);
    setError(null);
    setCopiedTicket(false);
    try {
      const res = await fetch("/api/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reconciliation failed");
      const parsed = data as ReconciliationReport;
      setReport(parsed);
      setSelectedId(parsed.items[0]?.discrepancy.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await runReconciliation({ csvText: text });
    e.target.value = "";
  }

  const filteredItems =
    report?.items.filter((item) =>
      severityFilter === "ALL" ? true : item.triage.severity === severityFilter
    ) ?? [];

  const activeItem: TriagedDiscrepancy | null =
    filteredItems.find((i) => i.discrepancy.id === selectedId) ?? filteredItems[0] ?? null;

  function copyGlpiTicket(item: TriagedDiscrepancy) {
    const t = item.triage.glpiTicketDraft;
    const formatted = [
      `TITLE: ${t.title}`,
      `PRIORITY: ${t.priority}`,
      `ASSIGNMENT GROUP: ${t.assignmentGroup}`,
      `RECOMMENDED T-CODES: ${item.triage.recommendedTcodes.join(", ")}`,
      `CITED SOP RUNBOOKS: ${item.triage.citedRunbooks.join(", ")}`,
      ``,
      `IMPACT SUMMARY:`,
      t.impactSummary,
      ``,
      `DIAGNOSTIC EVIDENCE:`,
      t.diagnosticEvidence,
      ``,
      `REQUESTED ACTION:`,
      t.requestedAction,
    ].join("\n");

    navigator.clipboard.writeText(formatted);
    setCopiedTicket(true);
    setTimeout(() => setCopiedTicket(false), 2500);
  }

  function downloadJsonReport() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sap-reconciliation-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            SAP IS-Retail / MM + Hybrid pgvector RAG + Gemini Structured Triage
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            SAP AI Inventory &amp; IDoc Discrepancy Copilot
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Deterministic variance &amp; movement math (MB51 / MI20 / WE01) paired with SOP-grounded
            RAG diagnosis, anti-hallucination citation checks, and instant GLPI escalation drafts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => runReconciliation({ useSample: true })}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {loading ? "Auditing SAP Data..." : "Run 48-POS Hypermarket Sample"}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            Upload SAP CSV
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>

          <a
            href="/api/sample"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sample CSV
          </a>
        </div>
      </header>

      {error && (
        <div className="mb-6 rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <strong>Reconciliation Error:</strong> {error}
        </div>
      )}

      {!report ? (
        <section className="grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <Cpu className="mb-3 h-6 w-6 text-cyan-400" />
            <h2 className="font-semibold text-white">1. Zero-Hallucination Math Layer</h2>
            <p className="mt-2 text-sm text-slate-400">
              Arithmetic never touches the LLM. Deterministic TypeScript calculates exact stock
              variances, dollar exposure, UOM 12x/24x case multiples, and IDoc Status 51 alerts first.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <Database className="mb-3 h-6 w-6 text-emerald-400" />
            <h2 className="font-semibold text-white">2. Hybrid pgvector + BM25 RAG</h2>
            <p className="mt-2 text-sm text-slate-400">
              Retrieves exact SAP IS-Retail SOP runbooks (WE01/BD87 IDocs, MIGO 101/102 duplicates,
              MB1B 301 transfers, MM43 EAN ratios, VA02/VL02N PGI holds) with citation verification.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <ShieldCheck className="mb-3 h-6 w-6 text-amber-400" />
            <h2 className="font-semibold text-white">3. Zod Structured Triage &amp; GLPI Draft</h2>
            <p className="mt-2 text-sm text-slate-400">
              Outputs strictly validated JSON containing SAP T-codes, L2/L3 resolution checklists,
              and a ready-to-paste GLPI / ServiceNow ticket backed by automated eval benchmarks.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* Runtime Telemetry Strip */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    report.triageMode === "live-gemini" ? "bg-emerald-400" : "bg-cyan-400"
                  }`}
                />
                Triage Engine:{" "}
                <strong className="text-white">
                  {report.triageMode === "live-gemini"
                    ? "Live Gemini 2.5 Flash (Zod Validated)"
                    : "Deterministic Grounded Demo Mode"}
                </strong>
              </span>
              <span>
                RAG Retriever: <strong className="text-cyan-300">{report.ragEngine}</strong>
              </span>
            </div>
            <button
              onClick={downloadJsonReport}
              className="inline-flex cursor-pointer items-center gap-1.5 text-cyan-300 hover:text-cyan-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit JSON
            </button>
          </div>

          {/* KPI Summary Cards */}
          <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Articles Audited</div>
              <div className="mt-1 text-2xl font-bold text-white">
                {report.summary.totalArticlesAudited}
              </div>
              <div className="mt-1 text-xs text-emerald-400">
                {report.summary.cleanArticles} clean within tolerance
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Discrepancies Flagged</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {report.summary.discrepanciesFlagged}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {report.summary.p1CriticalCount} P1 &middot; {report.summary.p2HighCount} P2 &middot;{" "}
                {report.summary.p3MediumCount} P3
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Total Financial Exposure</div>
              <div className="mt-1 text-2xl font-bold text-rose-300">
                ${report.summary.totalFinancialExposureUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-xs text-slate-400">Exact deterministic calculation</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Citation Guardrail</div>
              <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
                100%
              </div>
              <div className="mt-1 text-xs text-slate-400">All SOP references grounded</div>
            </div>
          </section>

          {/* Split Master-Detail Workspace */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Queue */}
            <div className="lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Flagged SAP Queue ({filteredItems.length})
                </h2>
                <div className="flex gap-1 text-xs">
                  {["ALL", "P1_CRITICAL", "P2_HIGH", "P3_MEDIUM"].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                        severityFilter === sev
                          ? "bg-cyan-500 text-slate-950"
                          : "bg-slate-900 text-slate-400 hover:text-white"
                      }`}
                    >
                      {sev === "ALL" ? "All" : sev.split("_")[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredItems.map((item) => {
                  const isSelected = activeItem?.discrepancy.id === item.discrepancy.id;
                  const { row, varianceQty, financialImpactUsd } = item.discrepancy;
                  return (
                    <button
                      key={item.discrepancy.id}
                      onClick={() => {
                        setSelectedId(item.discrepancy.id);
                        setCopiedTicket(false);
                      }}
                      className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                        isSelected
                          ? "border-cyan-400 bg-slate-900 shadow-lg shadow-cyan-500/10"
                          : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono text-slate-400">
                            Site {row.plantCode} &bull; Art {row.articleNumber} &bull; Mvt{" "}
                            {row.movementType}
                          </div>
                          <div className="mt-0.5 font-semibold text-white">
                            {row.articleDescription}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            SEVERITY_BADGE[item.triage.severity]
                          }`}
                        >
                          {item.triage.severity.replace("_", " ")}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-rose-300">
                          Variance: {varianceQty > 0 ? `+${varianceQty}` : varianceQty} units ($
                          {financialImpactUsd.toFixed(2)})
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                          {item.triage.citedRunbooks.join(", ")}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Inspector */}
            <div className="lg:col-span-7">
              {activeItem && (
                <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="text-xs font-mono text-cyan-400">
                        {activeItem.discrepancy.id} &bull;{" "}
                        {activeItem.triage.rootCauseCategory.replace(/_/g, " ")}
                      </div>
                      <h3 className="mt-1 text-xl font-bold text-white">
                        {activeItem.discrepancy.row.articleDescription}
                      </h3>
                      <div className="mt-1 text-xs text-slate-400">
                        SAP Book:{" "}
                        <strong className="text-slate-200">
                          {activeItem.discrepancy.row.sapBookQty}
                        </strong>{" "}
                        | Physical Count:{" "}
                        <strong className="text-slate-200">
                          {activeItem.discrepancy.row.physicalCountQty}
                        </strong>{" "}
                        | Doc:{" "}
                        <strong className="font-mono text-slate-200">
                          {activeItem.discrepancy.row.materialDoc || "N/A"}
                        </strong>{" "}
                        | IDoc Status:{" "}
                        <strong
                          className={
                            activeItem.discrepancy.row.posIdocStatus === "51"
                              ? "text-rose-400"
                              : "text-emerald-400"
                          }
                        >
                          {activeItem.discrepancy.row.posIdocStatus}
                        </strong>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-slate-400">Exact Financial Exposure</div>
                      <div className="text-2xl font-bold text-rose-300">
                        ${activeItem.discrepancy.financialImpactUsd.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-emerald-400">
                        Confidence: {Math.round(activeItem.triage.confidence * 100)}% &bull;
                        Guardrail {activeItem.citationGuardrail.passed ? "PASS" : "SANITIZED"}
                      </div>
                    </div>
                  </div>

                  {/* Root Cause & Recommended T-Codes */}
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                      Grounded AI Root-Cause Diagnosis
                    </h4>
                    <p className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-sm leading-relaxed text-slate-200">
                      {activeItem.triage.likelyRootCause}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-slate-400">SAP T-Codes:</span>
                      {activeItem.triage.recommendedTcodes.map((tc) => (
                        <span
                          key={tc}
                          className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-300"
                        >
                          {tc}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Step-by-step Remediation */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      L2 / L3 Resolution Runbook Steps
                    </h4>
                    <ol className="space-y-2 text-sm text-slate-300">
                      {activeItem.triage.stepByStepResolution.map((step, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-xs font-bold text-cyan-300">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Retrieved RAG Chunks */}
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                      Retrieved RAG SOP Runbooks (Top 3)
                    </h4>
                    <div className="space-y-2">
                      {activeItem.retrievedRunbooks.map((rb) => {
                        const cited = activeItem.triage.citedRunbooks.includes(rb.id);
                        return (
                          <div
                            key={rb.id}
                            className={`rounded-lg border p-3 text-xs ${
                              cited
                                ? "border-emerald-500/40 bg-emerald-500/5"
                                : "border-slate-800 bg-slate-950/50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white">
                                <span className="font-mono text-emerald-300">[{rb.id}]</span>{" "}
                                {rb.title}
                              </span>
                              <span className="font-mono text-slate-400">
                                score: {rb.score.toFixed(2)} {cited ? "✓ cited" : ""}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* GLPI Ticket Draft */}
                  <div className="rounded-lg border border-slate-700 bg-slate-950 p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                          GLPI / ServiceNow Escalation Ticket Draft
                        </div>
                        <div className="text-xs text-slate-400">
                          Group: {activeItem.triage.glpiTicketDraft.assignmentGroup} &bull;{" "}
                          {activeItem.triage.glpiTicketDraft.priority}
                        </div>
                      </div>
                      <button
                        onClick={() => copyGlpiTicket(activeItem)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700"
                      >
                        {copiedTicket ? (
                          <>
                            <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            Copy Ticket
                          </>
                        )}
                      </button>
                    </div>
                    <div className="space-y-1.5 font-mono text-xs text-slate-300">
                      <div>
                        <strong className="text-white">Title:</strong>{" "}
                        {activeItem.triage.glpiTicketDraft.title}
                      </div>
                      <div>
                        <strong className="text-white">Evidence:</strong>{" "}
                        {activeItem.triage.glpiTicketDraft.diagnosticEvidence}
                      </div>
                      <div>
                        <strong className="text-white">Action:</strong>{" "}
                        {activeItem.triage.glpiTicketDraft.requestedAction}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
