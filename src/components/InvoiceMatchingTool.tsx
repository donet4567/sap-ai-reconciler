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
    cls: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40",
  },
  BLOCKED_PRICE_VARIANCE: {
    label: "Price Block (PP)",
    cls: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
  },
  BLOCKED_QTY_VARIANCE: {
    label: "Qty Block (DQ)",
    cls: "bg-rose-500/15 text-rose-300 border border-rose-500/40",
  },
  BLOCKED_MISSING_GRN: {
    label: "Missing GRN",
    cls: "bg-rose-500/15 text-rose-300 border border-rose-500/40",
  },
  BLOCKED_DUPLICATE_INVOICE: {
    label: "Duplicate Inv",
    cls: "bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/40",
  },
  BLOCKED_BOTH_VARIANCE: {
    label: "PP + DQ Block",
    cls: "bg-rose-500/15 text-rose-300 border border-rose-500/40",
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
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            3-Way Invoice Matching (PO vs. GRN vs. Invoice)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Deterministically audit SAP ME23N Purchase Orders, MIGO Goods Receipts, and MIRO
            Supplier Invoices to catch price blocks (PP), over-billing (DQ), missing GRNs, and duplicates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => runMatch({ useSample: "exceptions" })}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {loading ? "Matching..." : "Run GCC Sample Batch"}
          </button>

          <button
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-cyan-500/60 hover:text-white"
          >
            <Plus className="h-4 w-4" />
            Test Custom Line
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500">
            <Upload className="h-4 w-4" />
            Upload CSV
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>

          <a
            href="/api/invoice-match"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sample CSV
          </a>
        </div>
      </div>

      {/* Tolerance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/90 bg-slate-900/40 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-400">MIRO Price Variance Tolerance:</span>
          {[1, 2, 5].map((pct) => (
            <button
              key={pct}
              onClick={() => handleToleranceChange(pct)}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                tolerancePct === pct
                  ? "bg-cyan-500 text-slate-950"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              ±{pct}%
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => runMatch({ useSample: "clean" })}
            className="cursor-pointer text-slate-400 underline decoration-slate-700 underline-offset-4 hover:text-emerald-300"
          >
            Try Clean Auto-Approve Batch
          </button>
          {report && (
            <button
              onClick={exportAuditCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-cyan-300 hover:text-cyan-200"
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
          className="rounded-xl border border-cyan-500/30 bg-slate-900/90 p-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Add Custom PO / GRN / Invoice Line for 3-Way Check
            </h3>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="cursor-pointer text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs text-slate-400">
              PO Number (ME23N)
              <input
                value={customRow.poNumber}
                onChange={(e) => setCustomRow({ ...customRow, poNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                required
              />
            </label>
            <label className="text-xs text-slate-400">
              GRN Number (MIGO — leave blank if missing)
              <input
                value={customRow.grnNumber}
                onChange={(e) => setCustomRow({ ...customRow, grnNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              Invoice Number (MIRO)
              <input
                value={customRow.invoiceNumber}
                onChange={(e) => setCustomRow({ ...customRow, invoiceNumber: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                required
              />
            </label>
            <label className="text-xs text-slate-400">
              Vendor Name
              <input
                value={customRow.vendorName}
                onChange={(e) => setCustomRow({ ...customRow, vendorName: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                required
              />
            </label>
            <label className="text-xs text-slate-400">
              Material / SKU
              <input
                value={customRow.materialCode}
                onChange={(e) => setCustomRow({ ...customRow, materialCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                required
              />
            </label>
            <label className="text-xs text-slate-400 lg:col-span-2">
              Item Description
              <input
                value={customRow.description}
                onChange={(e) => setCustomRow({ ...customRow, description: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                required
              />
            </label>
            <label className="text-xs text-slate-400">
              Currency
              <select
                value={customRow.currency}
                onChange={(e) => setCustomRow({ ...customRow, currency: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                {["AED", "QAR", "SAR", "USD", "EUR"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-400">
              PO Qty
              <input
                type="number"
                min={0}
                value={customRow.poQty}
                onChange={(e) => setCustomRow({ ...customRow, poQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              GRN Received Qty
              <input
                type="number"
                min={0}
                value={customRow.grnQty}
                onChange={(e) => setCustomRow({ ...customRow, grnQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-400">
              Invoiced Qty
              <input
                type="number"
                min={0}
                value={customRow.invQty}
                onChange={(e) => setCustomRow({ ...customRow, invQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-400">
                PO Price
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={customRow.poUnitPrice}
                  onChange={(e) =>
                    setCustomRow({ ...customRow, poUnitPrice: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                Inv Price
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={customRow.invUnitPrice}
                  onChange={(e) =>
                    setCustomRow({ ...customRow, invUnitPrice: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm text-white"
                />
              </label>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Run 3-Way Match on This Line
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <strong>Match Error:</strong> {error}
        </div>
      )}

      {!report ? (
        <section className="grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
            <ShieldAlert className="mb-3 h-6 w-6 text-amber-400" />
            <h3 className="font-semibold text-white">Price (PP) &amp; Quantity (DQ) Blocks</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Instantly flags unit price hikes above your tolerance (±1–5%) and quantities billed
              beyond confirmed MIGO Goods Receipts.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
            <AlertTriangle className="mb-3 h-6 w-6 text-rose-400" />
            <h3 className="font-semibold text-white">Missing GRN &amp; Duplicate Detection</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Stops invoices with zero posted GRNs and flags duplicate vendor invoice submissions
              before Accounts Payable posts a double payment.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
            <Mail className="mb-3 h-6 w-6 text-cyan-400" />
            <h3 className="font-semibold text-white">1-Click Vendor Hold &amp; MIRO Tickets</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Generates grounded vendor dispute emails and SAP MRBR / GLPI escalation notes with exact
              PO, GRN, and VAT figures.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* Executive Note */}
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-200">
            <span className="mr-2 rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
              {report.mode === "live-gemini" ? "GEMINI SUMMARY" : "AUDIT SUMMARY"}
            </span>
            {report.executiveNote}
          </div>

          {/* KPI Strip */}
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Invoice Lines Audited</div>
              <div className="mt-1 text-2xl font-bold text-white">{report.summary.totalLines}</div>
              <div className="mt-1 text-xs text-slate-400">
                PO Value: {report.currency}{" "}
                {report.summary.totalPoValue.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">MIRO Auto-Approve Ready</div>
              <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                {report.summary.approvedLines}
              </div>
              <div className="mt-1 text-xs text-slate-400">Within ±{report.priceTolerancePct}% tol.</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Blocked Exceptions</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {report.summary.blockedLines}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {report.summary.duplicateFlags} duplicate flag(s)
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-medium text-slate-400">Prevented Overbilling</div>
              <div className="mt-1 text-2xl font-bold text-rose-300">
                {report.currency}{" "}
                {report.summary.totalExposure.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-xs text-slate-400">Exact deterministic variance</div>
            </div>
          </section>

          {/* Master-Detail */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Invoice Queue ({filteredItems.length})
                </h3>
                <div className="flex gap-1 text-xs">
                  {(["ALL", "BLOCKED", "APPROVED"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition ${
                        filter === f
                          ? "bg-cyan-500 text-slate-950"
                          : "bg-slate-900 text-slate-400 hover:text-white"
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
                          ? "border-cyan-400 bg-slate-900 shadow-lg shadow-cyan-500/10"
                          : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-slate-400">
                            PO {item.row.poNumber} &bull; Inv {item.row.invoiceNumber}
                          </div>
                          <div className="mt-0.5 font-semibold text-white">
                            {item.row.vendorName}
                          </div>
                          <div className="text-xs text-slate-400">{item.row.description}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400">
                          PO {item.row.poQty} / GRN {item.row.grnQty} / Inv {item.row.invQty}
                        </span>
                        <span
                          className={
                            item.financialExposure > 0 ? "text-rose-300" : "text-emerald-400"
                          }
                        >
                          {item.financialExposure > 0
                            ? `Exposure: ${item.row.currency} ${item.financialExposure.toFixed(2)}`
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
                <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="font-mono text-xs text-cyan-400">
                        {activeItem.id} &bull; SAP Block: {activeItem.sapBlockCode} &bull; Mat{" "}
                        {activeItem.row.materialCode}
                      </div>
                      <h3 className="mt-1 text-xl font-bold text-white">
                        {activeItem.row.vendorName}
                      </h3>
                      <p className="text-sm text-slate-300">{activeItem.row.description}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-400">Discrepancy Exposure</div>
                      <div
                        className={`text-2xl font-bold ${
                          activeItem.financialExposure > 0 ? "text-rose-300" : "text-emerald-300"
                        }`}
                      >
                        {activeItem.row.currency} {activeItem.financialExposure.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Inv Total incl. {activeItem.row.taxRatePct}% VAT: {activeItem.row.currency}{" "}
                        {activeItem.invoiceTotalWithTax.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* 3-Way Comparison Visual Strip */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="font-mono text-[11px] text-cyan-400">1. PO (ME23N)</div>
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        #{activeItem.row.poNumber}
                      </div>
                      <div className="mt-2 text-lg font-bold text-white">
                        {activeItem.row.poQty} units
                      </div>
                      <div className="font-mono text-xs text-slate-300">
                        @ {activeItem.row.currency} {activeItem.row.poUnitPrice.toFixed(2)} ={" "}
                        {activeItem.poLineTotal.toFixed(2)}
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border p-3.5 ${
                        activeItem.row.grnQty < activeItem.row.invQty
                          ? "border-rose-500/40 bg-rose-500/5"
                          : "border-slate-800 bg-slate-950/70"
                      }`}
                    >
                      <div className="font-mono text-[11px] text-emerald-400">2. GRN (MIGO)</div>
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        {activeItem.row.grnNumber ? `#${activeItem.row.grnNumber}` : "NOT POSTED"}
                      </div>
                      <div className="mt-2 text-lg font-bold text-white">
                        {activeItem.row.grnQty} units
                      </div>
                      <div className="font-mono text-xs text-slate-300">
                        Receipt Val: {activeItem.row.currency} {activeItem.grnValue.toFixed(2)}
                      </div>
                    </div>

                    <div
                      className={`rounded-lg border p-3.5 ${
                        activeItem.financialExposure > 0
                          ? "border-amber-500/40 bg-amber-500/5"
                          : "border-emerald-500/30 bg-emerald-500/5"
                      }`}
                    >
                      <div className="font-mono text-[11px] text-amber-300">3. INVOICE (MIRO)</div>
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        #{activeItem.row.invoiceNumber}
                      </div>
                      <div className="mt-2 text-lg font-bold text-white">
                        {activeItem.row.invQty} units
                      </div>
                      <div className="font-mono text-xs text-slate-300">
                        @ {activeItem.row.currency} {activeItem.row.invUnitPrice.toFixed(2)} (
                        {activeItem.priceVariancePct > 0 ? "+" : ""}
                        {activeItem.priceVariancePct}%)
                      </div>
                    </div>
                  </div>

                  {/* Reason + T-Codes */}
                  <div>
                    <p className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-sm leading-relaxed text-slate-200">
                      {activeItem.reasonSummary}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs font-medium text-slate-400">SAP T-Codes:</span>
                      {activeItem.recommendedTcodes.map((tc) => (
                        <span
                          key={tc}
                          className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-300"
                        >
                          {tc}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Action Steps */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Recommended SAP MM / AP Resolution Steps
                    </h4>
                    <ol className="space-y-2 text-sm text-slate-300">
                      {activeItem.resolutionSteps.map((step, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-xs font-bold text-cyan-300">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Switchable Copyable Vendor Email / MIRO Ticket */}
                  <div className="rounded-lg border border-slate-700 bg-slate-950 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setDraftTab("email")}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                            draftTab === "email"
                              ? "bg-cyan-500 text-slate-950"
                              : "bg-slate-900 text-slate-400 hover:text-white"
                          }`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Vendor Dispute Email
                        </button>
                        <button
                          onClick={() => setDraftTab("ticket")}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                            draftTab === "ticket"
                              ? "bg-cyan-500 text-slate-950"
                              : "bg-slate-900 text-slate-400 hover:text-white"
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
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                      >
                        {copiedKey === draftTab ? (
                          <>
                            <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            Copy {draftTab === "email" ? "Email" : "Ticket"}
                          </>
                        )}
                      </button>
                    </div>

                    <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-300">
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
