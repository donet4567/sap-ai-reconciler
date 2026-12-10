"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  Mail,
  Play,
  Plus,
  ShieldAlert,
  Ticket,
  Upload,
} from "lucide-react";
import type {
  EvaluatedInvoiceLine,
  InvoiceMatchInputRow,
  InvoiceMatchReport,
} from "@/lib/invoice-matcher";

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  APPROVED_3WAY_MATCH: {
    label: "3-Way Match OK",
    cls: "bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]",
  },
  BLOCKED_PRICE_VARIANCE: {
    label: "Price Block (PP)",
    cls: "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]",
  },
  BLOCKED_QTY_VARIANCE: {
    label: "Qty Block (DQ)",
    cls: "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]",
  },
  BLOCKED_MISSING_GRN: {
    label: "Missing GRN",
    cls: "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]",
  },
  BLOCKED_DUPLICATE_INVOICE: {
    label: "Duplicate Inv",
    cls: "bg-[#FAF5FF] text-[#6B21A8] border border-[#E9D5FF]",
  },
  BLOCKED_BOTH_VARIANCE: {
    label: "PP + DQ Block",
    cls: "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]",
  },
};

const EMPTY_CUSTOM_ROW: InvoiceMatchInputRow = {
  poNumber: "4500192990",
  grnNumber: "5000841502",
  invoiceNumber: "SUP-2026-9910",
  vendorName: "Gulf Retail Trading LLC",
  materialCode: "10045890",
  description: "Organic Honey 500g Jar (Case 12)",
  currency: "AED",
  poQty: 100,
  grnQty: 90,
  invQty: 100,
  poUnitPrice: 120,
  invUnitPrice: 128,
  taxRatePct: 5,
};

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InvoiceMatchingTool() {
  const [report, setReport] = useState<InvoiceMatchReport | null>(null);
  const [sourceRows, setSourceRows] = useState<InvoiceMatchInputRow[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tolerancePct, setTolerancePct] = useState<number>(2);
  const [filter, setFilter] = useState<"ALL" | "BLOCKED" | "APPROVED">("ALL");
  const [draftTab, setDraftTab] = useState<"email" | "ticket">("email");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customRow, setCustomRow] = useState<InvoiceMatchInputRow>(EMPTY_CUSTOM_ROW);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runMatch(payload: {
    useSample?: "exceptions" | "clean";
    csvText?: string;
    rows?: InvoiceMatchInputRow[];
    priceTolerancePct?: number;
  }) {
    setLoading(true);
    setError(null);
    try {
      const tol = payload.priceTolerancePct ?? tolerancePct;
      const res = await fetch("/api/invoice-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, priceTolerancePct: tol }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "3-Way match failed");
      const parsed = data as InvoiceMatchReport;
      setReport(parsed);
      setSourceRows(parsed.items.map((i) => i.row));
      setSelectedId(parsed.items[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function handleToleranceChange(nextTol: number) {
    setTolerancePct(nextTol);
    if (sourceRows && sourceRows.length > 0) {
      await runMatch({ rows: sourceRows, priceTolerancePct: nextTol });
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const csvText = await file.text();
    await runMatch({ csvText });
    e.target.value = "";
  }

  async function handleTestCustomLine(e: React.FormEvent) {
    e.preventDefault();
    const nextRows = sourceRows ? [customRow, ...sourceRows] : [customRow];
    setShowCustomForm(false);
    await runMatch({ rows: nextRows });
  }

  const filteredItems =
    report?.items.filter((item) => {
      if (filter === "APPROVED") return item.status === "APPROVED_3WAY_MATCH";
      if (filter === "BLOCKED") return item.status !== "APPROVED_3WAY_MATCH";
      return true;
    }) ?? [];

  const activeItem: EvaluatedInvoiceLine | null =
    filteredItems.find((i) => i.id === selectedId) ?? filteredItems[0] ?? null;

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  }

  function exportAuditCsv() {
    if (!report) return;
    const header =
      "ID,Status,SAPBlock,PO,GRN,Invoice,Vendor,Material,POQty,GRNQty,InvQty,POPrice,InvPrice,PriceVarPct,Exposure,Currency";
    const lines = report.items.map((i) =>
      [
        i.id,
        i.status,
        i.sapBlockCode,
        i.row.poNumber,
        i.row.grnNumber || "MISSING",
        i.row.invoiceNumber,
        `"${i.row.vendorName}"`,
        i.row.materialCode,
        i.row.poQty,
        i.row.grnQty,
        i.row.invQty,
        i.row.poUnitPrice,
        i.row.invUnitPrice,
        i.priceVariancePct,
        i.financialExposure,
        i.row.currency,
      ].join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sap-3way-invoice-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E6E2D8] bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#171614]">
            3-Way Invoice Matching (PO vs. GRN vs. Invoice)
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Compare SAP Purchase Orders (ME23N), Goods Receipts (MIGO), and Supplier Invoices (MIRO) to catch price hikes, overbilling, missing GRNs, and duplicates.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            onClick={() => runMatch({ useSample: "exceptions" })}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1842B6] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#123494] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {loading ? "Matching..." : "Try GCC Sample Batch"}
          </button>

          <button
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D6D1C6] bg-white px-3.5 py-2.5 text-sm font-medium text-[#171614] transition hover:border-[#1842B6] hover:text-[#1842B6]"
          >
            <Plus className="h-4 w-4" />
            Test Custom Line
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D6D1C6] bg-white px-3.5 py-2.5 text-sm font-medium text-[#171614] transition hover:border-[#171614]">
            <Upload className="h-4 w-4 text-[#57534E]" />
            Upload CSV
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>

          <a
            href="/api/invoice-match"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2.5 text-xs font-medium text-[#57534E] transition hover:text-[#171614]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sample CSV
          </a>
        </div>
      </div>

      {/* Tolerance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E2D8] bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-medium text-[#57534E]">Price Tolerance (MIRO):</span>
          {[1, 2, 5].map((pct) => (
            <button
              key={pct}
              onClick={() => handleToleranceChange(pct)}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                tolerancePct === pct
                  ? "bg-[#1842B6] text-white"
                  : "border border-[#E6E2D8] bg-[#FAF9F6] text-[#57534E] hover:border-[#171614]/30 hover:text-[#171614]"
              }`}
            >
              ±{pct}%
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => runMatch({ useSample: "clean" })}
            className="cursor-pointer font-medium text-[#57534E] underline decoration-[#D6D1C6] underline-offset-4 hover:text-[#154D3A]"
          >
            Try Clean Auto-Approve Batch
          </button>
          {report && (
            <button
              onClick={exportAuditCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#1842B6] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audit CSV
            </button>
          )}
        </div>
      </div>

      {/* Custom Line Item Form */}
      {showCustomForm && (
        <form
          onSubmit={handleTestCustomLine}
          className="rounded-xl border border-[#B8CCF8] bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#171614]">
              Add Custom PO / GRN / Invoice Line
            </h3>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="cursor-pointer text-xs text-[#78716C] hover:text-[#171614]"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-[#57534E]">
              PO Number (ME23N)
              <input
                value={customRow.poNumber}
                onChange={(e) => setCustomRow({ ...customRow, poNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                required
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              GRN Number (blank if missing)
              <input
                value={customRow.grnNumber}
                onChange={(e) => setCustomRow({ ...customRow, grnNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              Invoice Number (MIRO)
              <input
                value={customRow.invoiceNumber}
                onChange={(e) => setCustomRow({ ...customRow, invoiceNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                required
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              Vendor Name
              <input
                value={customRow.vendorName}
                onChange={(e) => setCustomRow({ ...customRow, vendorName: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                required
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              Material / SKU
              <input
                value={customRow.materialCode}
                onChange={(e) => setCustomRow({ ...customRow, materialCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                required
              />
            </label>
            <label className="text-xs font-medium text-[#57534E] lg:col-span-2">
              Item Description
              <input
                value={customRow.description}
                onChange={(e) => setCustomRow({ ...customRow, description: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                required
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              Currency
              <select
                value={customRow.currency}
                onChange={(e) => setCustomRow({ ...customRow, currency: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
              >
                {["AED", "QAR", "SAR", "USD", "EUR"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              PO Qty
              <input
                type="number"
                min={0}
                value={customRow.poQty}
                onChange={(e) => setCustomRow({ ...customRow, poQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 font-mono text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              GRN Received Qty
              <input
                type="number"
                min={0}
                value={customRow.grnQty}
                onChange={(e) => setCustomRow({ ...customRow, grnQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 font-mono text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-[#57534E]">
              Invoiced Qty
              <input
                type="number"
                min={0}
                value={customRow.invQty}
                onChange={(e) => setCustomRow({ ...customRow, invQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 font-mono text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium text-[#57534E]">
                PO Price
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={customRow.poUnitPrice}
                  onChange={(e) =>
                    setCustomRow({ ...customRow, poUnitPrice: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-2.5 py-1.5 font-mono text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                />
              </label>
              <label className="text-xs font-medium text-[#57534E]">
                Inv Price
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={customRow.invUnitPrice}
                  onChange={(e) =>
                    setCustomRow({ ...customRow, invUnitPrice: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-[#D6D1C6] bg-white px-2.5 py-1.5 font-mono text-sm text-[#171614] focus:border-[#1842B6] focus:outline-none"
                />
              </label>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-[#1842B6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123494]"
            >
              Run 3-Way Match on This Line
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <strong>Match Error:</strong> {error}
        </div>
      )}

      {!report ? (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">Price (PP) &amp; Quantity (DQ) Checks</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Flags unit price increases above tolerance (±1–5%) and quantities billed beyond confirmed MIGO Goods Receipts.
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">Missing GRN &amp; Duplicate Catch</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Stops unreceived billings and catches duplicate supplier invoices before Accounts Payable releases a double payment.
            </p>
          </div>
          <div className="rounded-xl border border-[#E6E2D8] bg-white p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#D6E2FF] bg-[#EFF4FF] text-[#1842B6]">
              <Mail className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-[#171614]">1-Click Vendor Emails &amp; Tickets</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
              Generates ready-to-send supplier dispute emails and SAP MRBR / GLPI escalation tickets with verified PO, GRN, and VAT numbers.
            </p>
          </div>
        </section>
      ) : (
        <>
          <div className="rounded-lg border border-[#D6E2FF] bg-[#EFF4FF]/70 px-4 py-3 text-sm text-[#1E293B]">
            <span className="mr-2 rounded bg-[#1842B6] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
              {report.mode === "live-gemini" ? "AI AUDIT NOTE" : "AUDIT SUMMARY"}
            </span>
            {report.executiveNote}
          </div>

          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Invoice Lines Audited</div>
              <div className="mt-1 text-2xl font-bold text-[#171614]">{report.summary.totalLines}</div>
              <div className="mt-1 text-xs text-[#78716C]">
                PO Value: {report.currency} {fmt(report.summary.totalPoValue)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Auto-Approve Ready</div>
              <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-[#154D3A]">
                <CheckCircle2 className="h-5 w-5" />
                {report.summary.approvedLines}
              </div>
              <div className="mt-1 text-xs text-[#78716C]">Within ±{report.priceTolerancePct}% tol.</div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Blocked in MIRO</div>
              <div className="mt-1 text-2xl font-bold text-[#B45309]">
                {report.summary.blockedLines}
              </div>
              <div className="mt-1 text-xs text-[#78716C]">
                {report.summary.duplicateFlags} duplicate flag(s)
              </div>
            </div>
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-4">
              <div className="text-xs font-medium text-[#78716C]">Prevented Overbilling</div>
              <div className="mt-1 text-2xl font-bold text-[#B91C1C]">
                {report.currency} {fmt(report.summary.totalExposure)}
              </div>
              <div className="mt-1 text-xs text-[#78716C]">Exact deterministic variance</div>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Invoice Queue ({filteredItems.length})
                </h3>
                <div className="flex gap-1 text-xs">
                  {(["ALL", "BLOCKED", "APPROVED"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                        filter === f
                          ? "bg-[#1842B6] text-white"
                          : "border border-[#E6E2D8] bg-white text-[#57534E] hover:text-[#171614]"
                      }`}
                    >
                      {f === "ALL" ? "All" : f === "BLOCKED" ? "Blocked" : "Approved"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredItems.map((item) => {
                  const selected = activeItem?.id === item.id;
                  const badge = STATUS_STYLE[item.status] ?? STATUS_STYLE.BLOCKED_PRICE_VARIANCE;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSelectedId(item.id);
                        setCopiedKey(null);
                      }}
                      className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                        selected
                          ? "border-[#1842B6] bg-white shadow-sm ring-1 ring-[#1842B6]/15"
                          : "border-[#E6E2D8] bg-white/80 hover:border-[#CBC4B6] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-[#78716C]">
                            PO {item.row.poNumber} &bull; Inv {item.row.invoiceNumber}
                          </div>
                          <div className="mt-0.5 font-semibold text-[#171614]">
                            {item.row.vendorName}
                          </div>
                          <div className="text-xs text-[#57534E]">{item.row.description}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between font-mono text-xs">
                        <span className="text-[#78716C]">
                          PO {item.row.poQty} / GRN {item.row.grnQty} / Inv {item.row.invQty}
                        </span>
                        <span
                          className={
                            item.financialExposure > 0
                              ? "font-medium text-[#B91C1C]"
                              : "font-medium text-[#154D3A]"
                          }
                        >
                          {item.financialExposure > 0
                            ? `Exposure: ${item.row.currency} ${fmt(item.financialExposure)}`
                            : "Cleared"}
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
                        {activeItem.id} &bull; SAP Block: {activeItem.sapBlockCode} &bull; Mat{" "}
                        {activeItem.row.materialCode}
                      </div>
                      <h3 className="mt-1 text-xl font-bold text-[#171614]">
                        {activeItem.row.vendorName}
                      </h3>
                      <p className="text-sm text-[#57534E]">{activeItem.row.description}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#78716C]">Discrepancy Exposure</div>
                      <div
                        className={`text-2xl font-bold ${
                          activeItem.financialExposure > 0 ? "text-[#B91C1C]" : "text-[#154D3A]"
                        }`}
                      >
                        {activeItem.row.currency} {fmt(activeItem.financialExposure)}
                      </div>
                      <div className="text-[11px] text-[#78716C]">
                        Inv Total incl. {activeItem.row.taxRatePct}% VAT: {activeItem.row.currency}{" "}
                        {fmt(activeItem.invoiceTotalWithTax)}
                      </div>
                    </div>
                  </div>

                  {/* 3-Way Comparison Strip */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] p-3.5">
                      <div className="font-mono text-[11px] font-semibold text-[#1842B6]">1. PO (ME23N)</div>
                      <div className="mt-0.5 font-mono text-xs text-[#78716C]">
                        #{activeItem.row.poNumber}
                      </div>
                      <div className="mt-2 text-lg font-bold text-[#171614]">
                        {activeItem.row.poQty} units
                      </div>
                      <div className="font-mono text-xs text-[#57534E]">
                        @ {activeItem.row.currency} {fmt(activeItem.row.poUnitPrice)} ={" "}
                        {fmt(activeItem.poLineTotal)}
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border p-3.5 ${
                        activeItem.row.grnQty < activeItem.row.invQty
                          ? "border-[#FECACA] bg-[#FEF2F2]/70"
                          : "border-[#E6E2D8] bg-[#FAF9F6]"
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold text-[#154D3A]">2. GRN (MIGO)</div>
                      <div className="mt-0.5 font-mono text-xs text-[#78716C]">
                        {activeItem.row.grnNumber ? `#${activeItem.row.grnNumber}` : "NOT POSTED"}
                      </div>
                      <div className="mt-2 text-lg font-bold text-[#171614]">
                        {activeItem.row.grnQty} units
                      </div>
                      <div className="font-mono text-xs text-[#57534E]">
                        Receipt Val: {activeItem.row.currency} {fmt(activeItem.grnValue)}
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border p-3.5 ${
                        activeItem.financialExposure > 0
                          ? "border-[#FDE68A] bg-[#FFFBEB]/80"
                          : "border-[#A7F3D0] bg-[#ECFDF5]/70"
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold text-[#92400E]">3. INVOICE (MIRO)</div>
                      <div className="mt-0.5 font-mono text-xs text-[#78716C]">
                        #{activeItem.row.invoiceNumber}
                      </div>
                      <div className="mt-2 text-lg font-bold text-[#171614]">
                        {activeItem.row.invQty} units
                      </div>
                      <div className="font-mono text-xs text-[#57534E]">
                        @ {activeItem.row.currency} {fmt(activeItem.row.invUnitPrice)} (
                        {activeItem.priceVariancePct > 0 ? "+" : ""}
                        {activeItem.priceVariancePct}%)
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="rounded-lg border border-[#EAE6DD] bg-[#FAF9F6] p-3.5 text-sm leading-relaxed text-[#292524]">
                      {activeItem.reasonSummary}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-[#78716C]">SAP T-Codes:</span>
                      {activeItem.recommendedTcodes.map((tc) => (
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
                      Recommended Resolution Steps
                    </h4>
                    <ol className="space-y-2 text-sm text-[#44403C]">
                      {activeItem.resolutionSteps.map((step, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] font-mono text-xs font-bold text-[#1842B6]">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setDraftTab("email")}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                            draftTab === "email"
                              ? "bg-[#1842B6] text-white"
                              : "border border-[#E6E2D8] bg-white text-[#57534E] hover:text-[#171614]"
                          }`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Vendor Dispute Email
                        </button>
                        <button
                          onClick={() => setDraftTab("ticket")}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                            draftTab === "ticket"
                              ? "bg-[#1842B6] text-white"
                              : "border border-[#E6E2D8] bg-white text-[#57534E] hover:text-[#171614]"
                          }`}
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          MIRO / GLPI Ticket
                        </button>
                      </div>

                      <button
                        onClick={() =>
                          copyText(
                            draftTab,
                            draftTab === "email"
                              ? activeItem.vendorDisputeDraft
                              : activeItem.miroTicketDraft
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D6D1C6] bg-white px-3 py-1.5 text-xs font-medium text-[#171614] shadow-xs hover:border-[#171614]"
                      >
                        {copiedKey === draftTab ? (
                          <>
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#154D3A]" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3.5 w-3.5 text-[#57534E]" />
                            Copy {draftTab === "email" ? "Email" : "Ticket"}
                          </>
                        )}
                      </button>
                    </div>

                    <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#44403C]">
                      {draftTab === "email"
                        ? activeItem.vendorDisputeDraft
                        : activeItem.miroTicketDraft}
                    </pre>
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
