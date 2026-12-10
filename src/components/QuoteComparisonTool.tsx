"use client";

import React, { useState } from "react";
import {
  Award,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  Globe2,
  Play,
  Plus,
  Scale,
  Trash2,
  TrendingDown,
} from "lucide-react";
import {
  SAMPLE_QUOTE_SCENARIOS,
  SupportedCurrency,
  VendorQuoteInput,
} from "@/lib/quote-comparator";
import type { QuoteComparisonReport } from "@/lib/quote-comparator";

const CURRENCIES: SupportedCurrency[] = ["AED", "QAR", "SAR", "USD", "EUR", "INR"];

const DEFAULT_RAW_QUOTES = `Al Noor Gulf Beverages | AED 31.50 per carton (24 ea) x 200 | freight 150 | duty 0% | 2 days | Net 45
EuroSource Beverage Export | EUR 3.35 per case (12 ea) x 400 | freight 290 | duty 5% | 14 days | Net 30
Pacific Wholesale FTZ | USD 37.00 per pallet (120 ea) x 40 | freight 95 | duty 5% | 4 days | Net 60`;

export default function QuoteComparisonTool() {
  const [baseCurrency, setBaseCurrency] = useState<SupportedCurrency>("AED");
  const [inputMode, setInputMode] = useState<"structured" | "raw">("structured");
  const [quotes, setQuotes] = useState<VendorQuoteInput[]>(SAMPLE_QUOTE_SCENARIOS.beverages.quotes);
  const [rawQuotesText, setRawQuotesText] = useState<string>(DEFAULT_RAW_QUOTES);
  const [report, setReport] = useState<QuoteComparisonReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMemo, setCopiedMemo] = useState(false);

  async function runComparison(override?: {
    quotes?: VendorQuoteInput[];
    rawQuotesText?: string;
    baseCurrency?: SupportedCurrency;
    mode?: "structured" | "raw";
  }) {
    setLoading(true);
    setError(null);
    setCopiedMemo(false);
    try {
      const targetCurrency = override?.baseCurrency ?? baseCurrency;
      const activeMode = override?.mode ?? inputMode;
      const body =
        activeMode === "raw"
          ? {
              baseCurrency: targetCurrency,
              rawQuotesText: override?.rawQuotesText ?? rawQuotesText,
            }
          : {
              baseCurrency: targetCurrency,
              quotes: override?.quotes ?? quotes,
            };

      const res = await fetch("/api/quote-compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quote comparison failed");
      const parsed = data as QuoteComparisonReport;
      setReport(parsed);
      if (activeMode === "raw") {
        setQuotes(parsed.quotes.map((q) => q.input));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function loadScenario(key: "beverages" | "pos_hardware") {
    const scenario = SAMPLE_QUOTE_SCENARIOS[key];
    setBaseCurrency(scenario.baseCurrency);
    setQuotes(scenario.quotes);
    setInputMode("structured");
    await runComparison({
      quotes: scenario.quotes,
      baseCurrency: scenario.baseCurrency,
      mode: "structured",
    });
  }

  async function handleBaseCurrencyChange(nextCurr: SupportedCurrency) {
    setBaseCurrency(nextCurr);
    if (report) {
      await runComparison({ baseCurrency: nextCurr, quotes, mode: "structured" });
    }
  }

  function updateQuote(idx: number, patch: Partial<VendorQuoteInput>) {
    setQuotes((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function addVendorCard() {
    setQuotes((prev) => [
      ...prev,
      {
        id: `VQ-${String(prev.length + 1).padStart(2, "0")}`,
        vendorName: `Supplier ${prev.length + 1}`,
        originRegion: "GCC",
        itemDescription: prev[0]?.itemDescription || "Quoted Product",
        currency: baseCurrency,
        packLabel: "Box (12 EA)",
        unitsPerPack: 12,
        packsQuoted: 100,
        pricePerPack: 18,
        freightTotal: 0,
        dutyAndHandlingPct: 0,
        leadTimeDays: 5,
        paymentTerms: "Net 30",
        incoterm: "DDP",
      },
    ]);
  }

  function removeVendorCard(idx: number) {
    setQuotes((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  function copyMemo() {
    if (!report) return;
    navigator.clipboard.writeText(report.awardMemo);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2200);
  }

  function downloadComparisonCsv() {
    if (!report) return;
    const header =
      "Rank,Vendor,Origin,OriginalCurrency,Pack,UnitsPerPack,Packs,TotalBaseUnits,OriginalPricePerPack,FXToBase,MerchandiseBase,FreightBase,DutyBase,TotalLandedBase,LandedPerUnitBase,SavingsPct,LeadDays,PaymentTerms,Score";
    const rows = report.quotes.map((q) =>
      [
        q.rank,
        `"${q.input.vendorName}"`,
        `"${q.input.originRegion}"`,
        q.input.currency,
        `"${q.input.packLabel}"`,
        q.input.unitsPerPack,
        q.input.packsQuoted,
        q.totalBaseUnits,
        q.input.pricePerPack,
        q.fxRateToBase,
        q.merchandiseInBase,
        q.freightInBase,
        q.dutyInBase,
        q.totalLandedCostBase,
        q.landedCostPerUnitBase,
        q.savingsPctVsHighest,
        q.input.leadTimeDays,
        `"${q.input.paymentTerms}"`,
        q.weightedScore,
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendor-quote-comparison-${report.baseCurrency}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxUnitCost = report
    ? Math.max(...report.quotes.map((q) => q.landedCostPerUnitBase), 0.0001)
    : 1;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Vendor Quote Comparison (Multi-Currency &amp; Multi-UOM Normalizer)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Normalize supplier quotes across different currencies (AED, QAR, SAR, USD, EUR, INR),
            pack sizes (EA, Box, Case, Pallet), freight, and customs duties into exact landed cost per base unit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadScenario("beverages")}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            GCC Beverages (AED/EUR/USD)
          </button>
          <button
            onClick={() => loadScenario("pos_hardware")}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <Globe2 className="h-3.5 w-3.5 text-emerald-400" />
            POS Hardware (QAR/USD/SAR)
          </button>
        </div>
      </div>

      {/* Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-medium text-slate-400">Normalize All Quotes To:</span>
          <div className="flex gap-1">
            {CURRENCIES.map((curr) => (
              <button
                key={curr}
                onClick={() => handleBaseCurrencyChange(curr)}
                className={`cursor-pointer rounded px-2.5 py-1 font-mono font-semibold transition ${
                  baseCurrency === curr
                    ? "bg-cyan-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                }`}
              >
                {curr}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
          <button
            onClick={() => setInputMode("structured")}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition ${
              inputMode === "structured"
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Vendor Cards
          </button>
          <button
            onClick={() => setInputMode("raw")}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition ${
              inputMode === "raw"
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Paste Raw Quotes
          </button>
        </div>
      </div>

      {/* Editable Vendor Input Area */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        {inputMode === "structured" ? (
          <>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Supplier Quotes ({quotes.length})
              </span>
              <button
                type="button"
                onClick={addVendorCard}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-500/60"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Vendor
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {quotes.map((q, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={q.vendorName}
                      onChange={(e) => updateQuote(idx, { vendorName: e.target.value })}
                      className="w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-semibold text-white"
                    />
                    {quotes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeVendorCard(idx)}
                        aria-label="Remove vendor"
                        className="cursor-pointer rounded p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                    <label>
                      Currency
                      <select
                        value={q.currency}
                        onChange={(e) =>
                          updateQuote(idx, { currency: e.target.value as SupportedCurrency })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-cyan-300"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Price / Pack
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={q.pricePerPack}
                        onChange={(e) =>
                          updateQuote(idx, { pricePerPack: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Units / Pack (EA)
                      <input
                        type="number"
                        min={1}
                        value={q.unitsPerPack}
                        onChange={(e) =>
                          updateQuote(idx, { unitsPerPack: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Packs Quoted
                      <input
                        type="number"
                        min={1}
                        value={q.packsQuoted}
                        onChange={(e) => updateQuote(idx, { packsQuoted: Number(e.target.value) })}
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Freight ({q.currency})
                      <input
                        type="number"
                        min={0}
                        value={q.freightTotal}
                        onChange={(e) =>
                          updateQuote(idx, { freightTotal: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Duty / Handling %
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={q.dutyAndHandlingPct}
                        onChange={(e) =>
                          updateQuote(idx, { dutyAndHandlingPct: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Lead Time (Days)
                      <input
                        type="number"
                        min={1}
                        value={q.leadTimeDays}
                        onChange={(e) =>
                          updateQuote(idx, { leadTimeDays: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label>
                      Payment Terms
                      <input
                        value={q.paymentTerms}
                        onChange={(e) => updateQuote(idx, { paymentTerms: e.target.value })}
                        className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-white"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-400">
              Paste 1 vendor quote per line (any currency, pack size, freight, duty, lead time):
            </label>
            <textarea
              value={rawQuotesText}
              onChange={(e) => setRawQuotesText(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            onClick={() => runComparison()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Scale className="h-4 w-4" />
            {loading ? "Normalizing Quotes..." : `Normalize & Compare in ${baseCurrency}`}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <strong>Comparison Error:</strong> {error}
        </div>
      )}

      {report && (
        <>
          {/* Winner KPI Strip */}
          <section className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5 md:col-span-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Award className="h-4 w-4" />
                Recommended Award Winner (Score: {report.quotes[0].weightedScore}/100)
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">{report.winnerVendor}</div>
              <div className="mt-1 font-mono text-sm text-emerald-200">
                Landed Cost: {report.baseCurrency}{" "}
                {report.quotes[0].landedCostPerUnitBase.toFixed(2)} / EA &bull; Total:{" "}
                {report.baseCurrency}{" "}
                {report.quotes[0].totalLandedCostBase.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}{" "}
                &bull; {report.quotes[0].input.leadTimeDays} days &bull;{" "}
                {report.quotes[0].input.paymentTerms}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <TrendingDown className="h-4 w-4 text-cyan-400" />
                Max Landed Savings vs. Highest
              </div>
              <div className="mt-1.5 text-2xl font-bold text-cyan-300">
                {report.baseCurrency}{" "}
                {report.maxSavingsBase.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-xs text-emerald-400">
                {report.maxSavingsPct.toFixed(1)}% lower unit cost &bull; Fastest:{" "}
                {report.fastestDeliveryVendor}
              </div>
            </div>
          </section>

          {/* Normalized Side-by-Side Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Normalized Landed Cost Comparison ({report.baseCurrency})
                </h3>
                <p className="text-xs text-slate-400">
                  Weighted ranking: 65% Landed Cost / EA &bull; 20% Lead Time &bull; 15% Payment Terms
                </p>
              </div>
              <button
                onClick={downloadComparisonCsv}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Rank &amp; Vendor</th>
                  <th className="px-4 py-3">Original Quote</th>
                  <th className="px-4 py-3 text-right">Base Units</th>
                  <th className="px-4 py-3 text-right">Freight + Duty</th>
                  <th className="px-4 py-3 text-right">Landed / EA ({report.baseCurrency})</th>
                  <th className="px-4 py-3 text-right">Total Landed</th>
                  <th className="px-4 py-3">Lead / Terms</th>
                  <th className="px-4 py-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {report.quotes.map((q) => {
                  const barPct = Math.round((q.landedCostPerUnitBase / maxUnitCost) * 100);
                  return (
                    <tr key={q.id} className={q.rank === 1 ? "bg-emerald-500/5" : ""}>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                              q.rank === 1
                                ? "bg-emerald-500 text-slate-950"
                                : "bg-slate-800 text-slate-300"
                            }`}
                          >
                            #{q.rank}
                          </span>
                          <div>
                            <div className="font-semibold text-white">{q.input.vendorName}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {q.badges.map((b) => (
                                <span
                                  key={b}
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    b === "Recommended Award"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-slate-800 text-slate-300"
                                  }`}
                                >
                                  {b}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-300">
                        <div>
                          {q.input.currency} {q.input.pricePerPack.toFixed(2)} / {q.input.packLabel}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          FX 1 {q.input.currency} = {q.fxRateToBase} {report.baseCurrency}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-200">
                        {q.totalBaseUnits.toLocaleString()} EA
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-300">
                        {report.baseCurrency} {(q.freightInBase + q.dutyInBase).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="font-mono text-sm font-bold text-cyan-300">
                          {report.baseCurrency} {q.landedCostPerUnitBase.toFixed(2)}
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              q.rank === 1 ? "bg-emerald-400" : "bg-cyan-500/70"
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-white">
                        {report.baseCurrency}{" "}
                        {q.totalLandedCostBase.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                        {q.savingsPctVsHighest > 0 && (
                          <div className="text-[10px] font-normal text-emerald-400">
                            Save {q.savingsPctVsHighest.toFixed(1)}%
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <div>{q.input.leadTimeDays} days</div>
                        <div className="text-[11px] text-slate-400">{q.input.paymentTerms}</div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-bold text-white">
                        {q.weightedScore}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Award Justification Memo */}
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Management Award Justification Memo
                </div>
                <div className="text-xs text-slate-400">
                  Ready to paste into SAP PR/PO approval notes or management email
                </div>
              </div>
              <button
                onClick={copyMemo}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              >
                {copiedMemo ? (
                  <>
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Copied Memo!
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    Copy Memo
                  </>
                )}
              </button>
            </div>
            <p className="text-sm leading-relaxed text-slate-200">{report.awardMemo}</p>
          </div>
        </>
      )}
    </div>
  );
}
