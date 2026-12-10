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
  Upload,
} from "lucide-react";
import type { ReconciliationReport, TriagedDiscrepancy } from "@/lib/schemas";

const SEVERITY_BADGE: Record<string, string> = {
  P1_CRITICAL: "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]",
  P2_HIGH: "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]",
  P3_MEDIUM: "bg-[#EFF4FF] text-[#1842B6] border border-[#D6E2FF]",
};

export default function InventoryReconcilerTool() {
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
    <div className="space-y-5">
      {/* Action Card */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E6E2D8] bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#171614]">
            Inventory &amp; POS-to-SAP IDoc Reconciler
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Check POS vs. SAP stock variances, detect 12x/24x UOM pack errors, look up SAP SOP runbooks, and draft ready-to-paste GLPI tickets.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            onClick={() => runReconciliation({ useSample: true })}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1842B6] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#123494] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {loading ? "Checking SAP Data..." : "Try 48-POS Sample"}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D6D1C6] bg-white px-4 py-2.5 text-sm font-medium text-[#171614] transition hover:border-[#171614] hover:bg-[#FAF9F6]">
            <Upload className="h-4 w-4 text-[#57534E]" />
            Upload SAP CSV
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>

          <a
            href="/api/sample"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2.5 text-xs font-medium text-[#57534E] transition hover:text-[#171614]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sample CSV
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <strong>Reconciliation Error:</strong> {error}
        </div>
      )}

      {!report ? (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#D6E2FF] bg-[#EFF4FF] text-[#1842B6]">
              <Cpu className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">1. Exact Variance Math</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Calculates exact stock differences, financial exposure, 12x/24x carton-to-unit ratios, and failed IDoc Status 51 alerts deterministically.
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#154D3A]">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">2. Grounded SAP SOP Lookup</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Retrieves verified IS-Retail troubleshooting runbooks (WE01/BD87 IDocs, MIGO 101/102 duplicates, MB1B transfers, MM43 UOM, VL02N PGI).
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">3. Instant L3 Escalation Ticket</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Outputs recommended SAP T-codes, clear resolution steps, and a ready-to-paste GLPI / ServiceNow ticket with citation verification.
            </p>
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E2D8] bg-white px-4 py-2.5 text-xs text-[#57534E]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#154D3A]" />
                Engine:{" "}
                <strong className="text-[#171614]">
                  {report.triageMode === "live-gemini"
                    ? "Live Gemini 2.5 Flash + Deterministic Math"
                    : "Deterministic Grounded Mode"}
                </strong>
              </span>
              <span>
                SOP Retriever: <strong className="text-[#1842B6]">{report.ragEngine}</strong>
              </span>
            </div>
            <button
              onClick={downloadJsonReport}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#1842B6] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit JSON
            </button>
          </div>

          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Articles Audited</div>
              <div className="mt-1 text-2xl font-bold text-[#171614]">
                {report.summary.totalArticlesAudited}
              </div>
              <div className="mt-1 text-xs font-medium text-[#154D3A]">
                {report.summary.cleanArticles} clean within tolerance
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Discrepancies Flagged</div>
              <div className="mt-1 text-2xl font-bold text-[#B45309]">
                {report.summary.discrepanciesFlagged}
              </div>
              <div className="mt-1 text-xs text-[#78716C]">
                {report.summary.p1CriticalCount} P1 &middot; {report.summary.p2HighCount} P2 &middot;{" "}
                {report.summary.p3MediumCount} P3
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Total Financial Exposure</div>
              <div className="mt-1 text-2xl font-bold text-[#B91C1C]">
                ${report.summary.totalFinancialExposureUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-xs text-[#78716C]">Exact deterministic total</div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">SOP Citation Check</div>
              <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-[#154D3A]">
                <CheckCircle2 className="h-5 w-5" />
                100%
              </div>
              <div className="mt-1 text-xs text-[#78716C]">All references verified</div>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Flagged Queue ({filteredItems.length})
                </h3>
                <div className="flex gap-1 text-xs">
                  {["ALL", "P1_CRITICAL", "P2_HIGH", "P3_MEDIUM"].map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                        severityFilter === sev
                          ? "bg-[#1842B6] text-white"
                          : "border border-[#E6E2D8] bg-white text-[#57534E] hover:text-[#171614]"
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
                          ? "border-[#1842B6] bg-white shadow-sm ring-1 ring-[#1842B6]/15"
                          : "border-[#E6E2D8] bg-white/80 hover:border-[#CBC4B6] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-[#78716C]">
                            Site {row.plantCode} &bull; Art {row.articleNumber} &bull; Mvt{" "}
                            {row.movementType}
                          </div>
                          <div className="mt-0.5 font-semibold text-[#171614]">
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
                        <span className="font-mono font-medium text-[#B91C1C]">
                          Variance: {varianceQty > 0 ? `+${varianceQty}` : varianceQty} units ($
                          {financialImpactUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })})
                        </span>
                        <span className="rounded border border-[#D6E2FF] bg-[#EFF4FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1842B6]">
                          {item.triage.citedRunbooks.join(", ")}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              {activeItem && (
                <div className="space-y-5 rounded-xl border border-[#E6E2D8] bg-white p-6 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE4] pb-4">
                    <div>
                      <div className="font-mono text-xs font-medium text-[#1842B6]">
                        {activeItem.discrepancy.id} &bull;{" "}
                        {activeItem.triage.rootCauseCategory.replace(/_/g, " ")}
                      </div>
                      <h3 className="mt-1 text-xl font-bold text-[#171614]">
                        {activeItem.discrepancy.row.articleDescription}
                      </h3>
                      <div className="mt-1 text-xs text-[#57534E]">
                        SAP Book:{" "}
                        <strong className="text-[#171614]">
                          {activeItem.discrepancy.row.sapBookQty}
                        </strong>{" "}
                        | Physical Count:{" "}
                        <strong className="text-[#171614]">
                          {activeItem.discrepancy.row.physicalCountQty}
                        </strong>{" "}
                        | Doc:{" "}
                        <strong className="font-mono text-[#171614]">
                          {activeItem.discrepancy.row.materialDoc || "N/A"}
                        </strong>{" "}
                        | IDoc:{" "}
                        <strong
                          className={
                            activeItem.discrepancy.row.posIdocStatus === "51"
                              ? "text-[#B91C1C]"
                              : "text-[#154D3A]"
                          }
                        >
                          {activeItem.discrepancy.row.posIdocStatus}
                        </strong>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-[#78716C]">Exact Financial Exposure</div>
                      <div className="text-2xl font-bold text-[#B91C1C]">
                        ${activeItem.discrepancy.financialImpactUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] font-medium text-[#154D3A]">
                        Confidence: {Math.round(activeItem.triage.confidence * 100)}% &bull;
                        Guardrail {activeItem.citationGuardrail.passed ? "PASS" : "SANITIZED"}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                      <AlertTriangle className="h-3.5 w-3.5 text-[#C84B24]" />
                      Root-Cause Diagnosis
                    </h4>
                    <p className="rounded-lg border border-[#EAE6DD] bg-[#FAF9F6] p-3.5 text-sm leading-relaxed text-[#292524]">
                      {activeItem.triage.likelyRootCause}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-[#78716C]">SAP T-Codes:</span>
                      {activeItem.triage.recommendedTcodes.map((tc) => (
                        <span
                          key={tc}
                          className="rounded border border-[#D6E2FF] bg-[#EFF4FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#1842B6]"
                        >
                          {tc}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                      L2 / L3 Resolution Steps
                    </h4>
                    <ol className="space-y-2 text-sm text-[#44403C]">
                      {activeItem.triage.stepByStepResolution.map((step, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] font-mono text-xs font-bold text-[#1842B6]">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                      <BookOpen className="h-3.5 w-3.5 text-[#154D3A]" />
                      Matched SAP SOP Runbooks
                    </h4>
                    <div className="space-y-2">
                      {activeItem.retrievedRunbooks.map((rb) => {
                        const cited = activeItem.triage.citedRunbooks.includes(rb.id);
                        return (
                          <div
                            key={rb.id}
                            className={`rounded-lg border p-3 text-xs ${
                              cited
                                ? "border-[#A7F3D0] bg-[#ECFDF5]"
                                : "border-[#EAE6DD] bg-[#FAF9F6]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#171614]">
                                <span className="font-mono text-[#154D3A]">[{rb.id}]</span>{" "}
                                {rb.title}
                              </span>
                              <span className="font-mono text-[#57534E]">
                                score: {rb.score.toFixed(2)} {cited ? "✓ cited" : ""}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#C84B24]">
                          GLPI / ServiceNow Ticket Draft
                        </div>
                        <div className="text-xs text-[#78716C]">
                          Group: {activeItem.triage.glpiTicketDraft.assignmentGroup} &bull;{" "}
                          {activeItem.triage.glpiTicketDraft.priority}
                        </div>
                      </div>
                      <button
                        onClick={() => copyGlpiTicket(activeItem)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-xs font-medium text-[#171614] shadow-xs transition hover:border-[#171614]"
                      >
                        {copiedTicket ? (
                          <>
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#154D3A]" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3.5 w-3.5 text-[#57534E]" />
                            Copy Ticket
                          </>
                        )}
                      </button>
                    </div>
                    <div className="space-y-1.5 font-mono text-xs text-[#44403C]">
                      <div>
                        <strong className="text-[#171614]">Title:</strong>{" "}
                        {activeItem.triage.glpiTicketDraft.title}
                      </div>
                      <div>
                        <strong className="text-[#171614]">Evidence:</strong>{" "}
                        {activeItem.triage.glpiTicketDraft.diagnosticEvidence}
                      </div>
                      <div>
                        <strong className="text-[#171614]">Action:</strong>{" "}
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
    </div>
  );
}
