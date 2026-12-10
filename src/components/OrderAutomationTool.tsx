"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { SAMPLE_ORDERS } from "@/lib/order-automation";
import type { ErpDraftLine, ErpOrderDraft } from "@/lib/order-automation";

function recalcDraft(draft: ErpOrderDraft): ErpOrderDraft {
  const lines: ErpDraftLine[] = draft.lines.map((line, i) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
    const lineTotal = Math.round(quantity * unitPrice * 100) / 100;
    const warnings: string[] = [];
    if (!line.sku.trim() || line.sku.trim().toUpperCase() === "TBD-LOOKUP") {
      warnings.push("Missing SAP Article/SKU — look up in MM43");
    }
    if (unitPrice === 0) {
      warnings.push("Unit price missing (0.00) — verify in ME13/VK13");
    }
    return {
      ...line,
      lineNo: (i + 1) * 10,
      quantity,
      unitPrice,
      lineTotal,
      warnings,
    };
  });

  const validationAlerts: string[] = [];
  const missingSku = lines.filter((l) => !l.sku.trim() || l.sku === "TBD-LOOKUP").length;
  const missingPrice = lines.filter((l) => l.unitPrice === 0).length;
  if (missingSku > 0) {
    validationAlerts.push(`${missingSku} line item(s) missing SAP material code — review before posting.`);
  }
  if (missingPrice > 0) {
    validationAlerts.push(`${missingPrice} line item(s) missing unit price — confirm pricing condition.`);
  }

  return {
    ...draft,
    lines,
    totalLines: lines.length,
    totalUnits: Math.round(lines.reduce((s, l) => s + l.quantity, 0) * 100) / 100,
    grandTotal: Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100,
    validationAlerts,
    readinessStatus: validationAlerts.length === 0 && lines.length > 0 ? "READY_FOR_ERP" : "NEEDS_REVIEW",
  };
}

export default function OrderAutomationTool() {
  const [sourceChannel, setSourceChannel] = useState<"WhatsApp" | "Excel / CSV" | "PDF / Email">("WhatsApp");
  const [targetDocType, setTargetDocType] = useState<"ME21N_PO" | "VA01_SO">("ME21N_PO");
  const [rawText, setRawText] = useState<string>(SAMPLE_ORDERS.whatsapp.rawText);
  const [draft, setDraft] = useState<ErpOrderDraft | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"json" | "sheet" | null>(null);

  async function runExtraction(override?: {
    rawText?: string;
    sourceChannel?: "WhatsApp" | "Excel / CSV" | "PDF / Email";
    targetDocType?: "ME21N_PO" | "VA01_SO";
  }) {
    setLoading(true);
    setError(null);
    setUploadedFileName(null);
    try {
      const res = await fetch("/api/order-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: override?.rawText ?? rawText,
          sourceChannel: override?.sourceChannel ?? sourceChannel,
          targetDocType: override?.targetDocType ?? targetDocType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order extraction failed");
      setDraft(data as ErpOrderDraft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function loadSample(key: "whatsapp" | "csv" | "email") {
    const sample = SAMPLE_ORDERS[key];
    setSourceChannel(sample.sourceChannel);
    setTargetDocType(sample.targetDocType);
    setRawText(sample.rawText);
    await runExtraction({
      rawText: sample.rawText,
      sourceChannel: sample.sourceChannel,
      targetDocType: sample.targetDocType,
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setUploadedFileName(file.name);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("targetDocType", targetDocType);

      const res = await fetch("/api/order-draft", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "File extraction failed");
      const parsed = data as ErpOrderDraft;
      setSourceChannel(parsed.sourceChannel);
      setDraft(parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected upload error");
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  function updateLine(index: number, patch: Partial<ErpDraftLine>) {
    if (!draft) return;
    const nextLines = draft.lines.map((l, idx) => (idx === index ? { ...l, ...patch } : l));
    setDraft(recalcDraft({ ...draft, lines: nextLines }));
  }

  function addBlankLine() {
    if (!draft) return;
    const nextLine: ErpDraftLine = {
      lineNo: (draft.lines.length + 1) * 10,
      sku: "",
      description: "New Material Item",
      quantity: 10,
      uom: "CS",
      unitPrice: 0,
      lineTotal: 0,
      confidence: 1,
      warnings: [],
    };
    setDraft(recalcDraft({ ...draft, lines: [...draft.lines, nextLine] }));
  }

  function removeLine(index: number) {
    if (!draft) return;
    setDraft(recalcDraft({ ...draft, lines: draft.lines.filter((_, i) => i !== index) }));
  }

  function downloadSapCsv() {
    if (!draft) return;
    const header = "SAP_TCODE,Partner,Plant,DeliveryDate,Currency,PaymentTerms,LineNo,SKU,Description,Quantity,UOM,UnitPrice,LineTotal";
    const rows = draft.lines.map((l) =>
      [
        draft.sapTcode,
        `"${draft.partnerName}"`,
        draft.plantCode,
        draft.requestedDeliveryDate,
        draft.currency,
        `"${draft.paymentTerms}"`,
        l.lineNo,
        l.sku,
        `"${l.description}"`,
        l.quantity,
        l.uom,
        l.unitPrice.toFixed(2),
        l.lineTotal.toFixed(2),
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sap-${draft.sapTcode.toLowerCase()}-draft-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyErpJson() {
    if (!draft) return;
    navigator.clipboard.writeText(JSON.stringify(draft, null, 2));
    setCopiedType("json");
    setTimeout(() => setCopiedType(null), 2200);
  }

  function copySapSheet() {
    if (!draft) return;
    const sheet = [
      `SAP DRAFT ENTRY SHEET (${draft.sapTcode} — ${draft.documentType === "VA01_SO" ? "Sales Order" : "Purchase Order"})`,
      `Partner: ${draft.partnerName} | Plant: ${draft.plantCode} | Delivery: ${draft.requestedDeliveryDate}`,
      `Currency: ${draft.currency} | Payment Terms: ${draft.paymentTerms} | Ref: ${draft.referenceNote}`,
      `Readiness: ${draft.readinessStatus}`,
      ``,
      `LINE | SKU | DESCRIPTION | QTY | UOM | UNIT PRICE | LINE TOTAL`,
      ...draft.lines.map(
        (l) =>
          `${l.lineNo} | ${l.sku} | ${l.description} | ${l.quantity} | ${l.uom} | ${draft.currency} ${l.unitPrice.toFixed(2)} | ${draft.currency} ${l.lineTotal.toFixed(2)}`
      ),
      ``,
      `GRAND TOTAL: ${draft.currency} ${draft.grandTotal.toFixed(2)} (${draft.totalUnits} total units across ${draft.totalLines} lines)`,
    ].join("\n");
    navigator.clipboard.writeText(sheet);
    setCopiedType("sheet");
    setTimeout(() => setCopiedType(null), 2200);
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Order Automation (WhatsApp, Excel / CSV &amp; PDF &rarr; SAP ERP Drafts)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Convert messy store WhatsApp orders, supplier spreadsheets (.xlsx/.csv), or PDF/email
            requests into validated, editable SAP ME21N / VA01 drafts with UOM normalization.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            onClick={() => loadSample("whatsapp")}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            WhatsApp Sample
          </button>
          <button
            onClick={() => loadSample("csv")}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Excel/CSV Sample
          </button>
          <button
            onClick={() => loadSample("email")}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            Email/PDF Sample
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <strong>Extraction Error:</strong> {error}
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input & File Upload */}
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              1. Order Source Input
            </span>
            <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTargetDocType("ME21N_PO")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                  targetDocType === "ME21N_PO"
                    ? "bg-cyan-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                ME21N PO
              </button>
              <button
                type="button"
                onClick={() => setTargetDocType("VA01_SO")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                  targetDocType === "VA01_SO"
                    ? "bg-cyan-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                VA01 Sales
              </button>
            </div>
          </div>

          {/* File Upload Zone */}
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-4 text-center transition hover:border-cyan-500/60 hover:bg-slate-950">
            <Upload className="h-5 w-5 text-cyan-400" />
            <span className="mt-1.5 text-xs font-medium text-slate-200">
              {uploadedFileName
                ? `Uploaded: ${uploadedFileName}`
                : "Upload Real Excel (.xlsx), CSV (.csv), PDF (.pdf), or TXT"}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500">
              Or paste a WhatsApp / email message below
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.pdf,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {/* Channel Selector */}
          <div className="flex gap-1.5 text-xs">
            {(["WhatsApp", "Excel / CSV", "PDF / Email"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setSourceChannel(ch)}
                className={`flex-1 cursor-pointer rounded-md border py-1.5 font-medium transition ${
                  sourceChannel === ch
                    ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={11}
            placeholder="Paste WhatsApp order text, email PO request, or CSV lines..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 focus:border-cyan-400 focus:outline-none"
          />

          <button
            onClick={() => runExtraction()}
            disabled={loading}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Extracting Structured SAP Draft..." : `Generate ${targetDocType === "VA01_SO" ? "VA01 Sales Order" : "ME21N Purchase Order"} Draft`}
          </button>
        </div>

        {/* Right: Editable SAP ERP Draft */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-7">
          {!draft ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-8 text-center">
              <FileText className="h-10 w-10 text-slate-600" />
              <h3 className="mt-3 text-base font-semibold text-white">
                Ready to generate your SAP ERP draft
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-slate-400">
                Click <strong>WhatsApp Sample</strong>, <strong>Excel/CSV Sample</strong>, or{" "}
                <strong>Generate Draft</strong> on the left to extract normalized SKUs, SAP UOMs,
                and editable line items — ready to export as SAP CSV or JSON.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Draft Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300 border border-cyan-500/30">
                      SAP {draft.sapTcode}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ${
                        draft.readinessStatus === "READY_FOR_ERP"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                          : "bg-amber-500/15 text-amber-300 border border-amber-500/40"
                      }`}
                    >
                      {draft.readinessStatus === "READY_FOR_ERP" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {draft.readinessStatus === "READY_FOR_ERP" ? "Ready for ERP" : "Needs Review"}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      via {draft.extractionMode === "live-gemini" ? "Gemini 2.5 Flash" : "Deterministic Parser"}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-white">{draft.partnerName}</h3>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">Draft Grand Total</div>
                  <div className="font-mono text-2xl font-bold text-emerald-300">
                    {draft.currency}{" "}
                    {draft.grandTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {draft.totalLines} lines &bull; {draft.totalUnits} total units
                  </div>
                </div>
              </div>

              {/* Editable Header Metadata */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <label className="text-[11px] text-slate-400">
                  Partner
                  <input
                    value={draft.partnerName}
                    onChange={(e) => setDraft({ ...draft, partnerName: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Plant / Site
                  <input
                    value={draft.plantCode}
                    onChange={(e) => setDraft({ ...draft, plantCode: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Delivery Date
                  <input
                    type="date"
                    value={draft.requestedDeliveryDate}
                    onChange={(e) => setDraft({ ...draft, requestedDeliveryDate: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Currency / Terms
                  <div className="mt-1 flex gap-1">
                    <input
                      value={draft.currency}
                      onChange={(e) =>
                        setDraft({ ...draft, currency: e.target.value.toUpperCase() })
                      }
                      className="w-16 rounded border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-xs text-white"
                    />
                    <input
                      value={draft.paymentTerms}
                      onChange={(e) => setDraft({ ...draft, paymentTerms: e.target.value })}
                      className="w-full rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-white"
                    />
                  </div>
                </label>
              </div>

              {/* Validation Warnings */}
              {draft.validationAlerts.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <div className="font-semibold">Pre-Posting SAP Checks (edit directly below to clear):</div>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {draft.validationAlerts.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Editable Line Items Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-2 py-2">Ln</th>
                      <th className="px-2 py-2">SAP SKU</th>
                      <th className="px-2 py-2">Description</th>
                      <th className="px-1.5 py-2 text-right">Qty</th>
                      <th className="px-1.5 py-2">UOM</th>
                      <th className="px-1.5 py-2 text-right">Price</th>
                      <th className="px-2 py-2 text-right">Total</th>
                      <th className="px-1.5 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
                    {draft.lines.map((line, idx) => {
                      const hasWarn = line.warnings.length > 0;
                      return (
                        <tr key={idx} className={hasWarn ? "bg-amber-500/5" : ""}>
                          <td className="px-2 py-2 font-mono text-slate-400">{line.lineNo}</td>
                          <td className="px-1.5 py-1.5">
                            <input
                              value={line.sku}
                              onChange={(e) => updateLine(idx, { sku: e.target.value })}
                              className={`w-[86px] rounded border bg-slate-900 px-1.5 py-1 font-mono text-xs ${
                                !line.sku || line.sku === "TBD-LOOKUP"
                                  ? "border-amber-500/60 text-amber-200"
                                  : "border-slate-800 text-cyan-300"
                              }`}
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              value={line.description}
                              onChange={(e) => updateLine(idx, { description: e.target.value })}
                              className="w-full min-w-[140px] rounded border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                            {hasWarn && (
                              <div className="mt-0.5 text-[10px] text-amber-300">
                                {line.warnings.join(" · ")}
                              </div>
                            )}
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <input
                              type="number"
                              min={0}
                              value={line.quantity}
                              onChange={(e) =>
                                updateLine(idx, { quantity: Number(e.target.value) })
                              }
                              className="w-14 rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-right font-mono text-xs text-white"
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              value={line.uom}
                              onChange={(e) =>
                                updateLine(idx, { uom: e.target.value.toUpperCase() })
                              }
                              className="w-12 rounded border border-slate-800 bg-slate-900 px-1.5 py-1 font-mono text-xs text-slate-200"
                            />
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.unitPrice}
                              onChange={(e) =>
                                updateLine(idx, { unitPrice: Number(e.target.value) })
                              }
                              className={`w-[68px] rounded border bg-slate-900 px-1.5 py-1 text-right font-mono text-xs ${
                                line.unitPrice === 0
                                  ? "border-amber-500/60 text-amber-200"
                                  : "border-slate-800 text-white"
                              }`}
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-semibold text-emerald-300">
                            {line.lineTotal.toFixed(2)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              aria-label="Remove line"
                              className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={addBlankLine}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line Item
                </button>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copySapSheet}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    {copiedType === "sheet" ? (
                      <>
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                        Copied Sheet!
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        Copy {draft.sapTcode} Sheet
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={copyErpJson}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    {copiedType === "json" ? "Copied JSON!" : "Copy JSON"}
                  </button>
                  <button
                    type="button"
                    onClick={downloadSapCsv}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export SAP CSV
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
