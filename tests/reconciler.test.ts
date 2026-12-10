import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { detectDiscrepancies, parseCsvText } from "../src/lib/reconciler";
import { retrieveHybridBM25 } from "../src/lib/rag";
import { buildDeterministicGroundedTriage, enforceCitationGuardrail } from "../src/lib/ai-triage";
import {
  SAMPLE_INVOICE_EXCEPTIONS,
  evaluateThreeWayMatch,
  parseInvoiceMatchCsv,
} from "../src/lib/invoice-matcher";
import {
  SAMPLE_ORDERS,
  normalizeSapUom,
  parseOrderTextDeterministically,
} from "../src/lib/order-automation";
import {
  SAMPLE_QUOTE_SCENARIOS,
  compareVendorQuotesDeterministic,
  parseRawQuotesText,
} from "../src/lib/quote-comparator";

test("parseCsvText & detectDiscrepancies compute exact deterministic variances and filter clean rows", () => {
  const csvPath = path.join(process.cwd(), "src", "data", "sample_hypermarket_export.csv");
  const csv = fs.readFileSync(csvPath, "utf-8");
  const rows = parseCsvText(csv);
  assert.equal(rows.length, 8);

  const { discrepancies, cleanRows } = detectDiscrepancies(rows);
  assert.equal(discrepancies.length, 6);
  assert.equal(cleanRows.length, 2);

  // Check duplicate GR math: 100 - 148 = -48 * 18.50 = 888.00
  const rice = discrepancies.find((d) => d.row.articleNumber === "10045821");
  assert.ok(rice);
  assert.equal(rice.varianceQty, -48);
  assert.equal(rice.financialImpactUsd, 888);

  // Check exact 12x UOM ratio detection on Almond Milk (264 vs 22)
  const milk = discrepancies.find((d) => d.row.articleNumber === "20031590");
  assert.ok(milk);
  assert.equal(milk.isRatioMultiple, true);
  assert.equal(milk.ratioFactor, 12);
  assert.equal(milk.financialImpactUsd, 1089);
});

test("enforceCitationGuardrail strips hallucinated SOP IDs not present in retrieved RAG context", () => {
  const csvPath = path.join(process.cwd(), "src", "data", "sample_hypermarket_export.csv");
  const rows = parseCsvText(fs.readFileSync(csvPath, "utf-8"));
  const { discrepancies } = detectDiscrepancies(rows);
  const first = discrepancies[0];
  const retrieved = retrieveHybridBM25(first, 3);
  const triage = buildDeterministicGroundedTriage(first, retrieved);

  // Inject a hallucinated citation SOP-999
  const corrupted = {
    ...triage,
    citedRunbooks: [retrieved[0].id, "SOP-999"],
  };

  const result = enforceCitationGuardrail(corrupted, retrieved);
  assert.equal(result.passed, false);
  assert.deepEqual(result.hallucinatedCitationsRemoved, ["SOP-999"]);
  assert.deepEqual(result.sanitized.citedRunbooks, [retrieved[0].id]);
});

test("evaluateThreeWayMatch detects PP, DQ, Missing GRN, Duplicate, PP+DQ, and Clean approvals accurately", () => {
  const report = evaluateThreeWayMatch(SAMPLE_INVOICE_EXCEPTIONS, 2);
  assert.equal(report.summary.totalLines, 6);
  assert.equal(report.summary.approvedLines, 1);
  assert.equal(report.summary.blockedLines, 5);
  assert.equal(report.summary.duplicateFlags, 1);

  const byId = new Map(report.items.map((i) => [i.id, i]));
  // INV-01: price 46.5 vs 42 (+10.71%) -> PP block, 120 * 4.50 = 540
  assert.equal(byId.get("INV-01")?.status, "BLOCKED_PRICE_VARIANCE");
  assert.equal(byId.get("INV-01")?.financialExposure, 540);

  // INV-02: qty 200 vs GRN 165 -> DQ block, 35 * 54 = 1890
  assert.equal(byId.get("INV-02")?.status, "BLOCKED_QTY_VARIANCE");
  assert.equal(byId.get("INV-02")?.financialExposure, 1890);

  // INV-03: missing GRN -> GRN_MISSING, 50 * 288 = 14400
  assert.equal(byId.get("INV-03")?.status, "BLOCKED_MISSING_GRN");
  assert.equal(byId.get("INV-03")?.financialExposure, 14400);

  // INV-04: price +0.84% within ±2% tolerance -> APPROVED
  assert.equal(byId.get("INV-04")?.status, "APPROVED_3WAY_MATCH");
  assert.equal(byId.get("INV-04")?.financialExposure, 0);

  // INV-05: duplicate GFD-90214 from Gulf Foods -> DUP
  assert.equal(byId.get("INV-05")?.status, "BLOCKED_DUPLICATE_INVOICE");

  // INV-06: both qty (150 vs 130) & price (28.5 vs 26) -> PP+DQ
  assert.equal(byId.get("INV-06")?.status, "BLOCKED_BOTH_VARIANCE");

  // CSV parser round-trip
  const csv = [
    "poNumber,grnNumber,invoiceNumber,vendorName,materialCode,description,currency,poQty,grnQty,invQty,poUnitPrice,invUnitPrice,taxRatePct",
    "45001,50001,INV-9,Test Vendor,1001,Test Item,AED,10,10,10,50,50,5",
  ].join("\n");
  const parsed = parseInvoiceMatchCsv(csv);
  assert.equal(parsed.length, 1);
  assert.equal(evaluateThreeWayMatch(parsed, 2).summary.approvedLines, 1);
});

test("parseOrderTextDeterministically converts WhatsApp, CSV, and Email orders with UOM normalization & checks", () => {
  assert.equal(normalizeSapUom("ctns"), "CS");
  assert.equal(normalizeSapUom("boxes"), "BOX");
  assert.equal(normalizeSapUom("pcs"), "EA");

  const wa = parseOrderTextDeterministically(
    SAMPLE_ORDERS.whatsapp.rawText,
    "WhatsApp",
    "ME21N_PO"
  );
  assert.equal(wa.sapTcode, "ME21N");
  assert.equal(wa.lines.length, 4);
  assert.equal(wa.currency, "AED");
  assert.equal(wa.lines[0].uom, "CS");
  assert.equal(wa.lines[0].lineTotal, 1890); // 45 * 42
  assert.equal(wa.readinessStatus, "NEEDS_REVIEW"); // line 4 missing SKU

  const csvDraft = parseOrderTextDeterministically(
    SAMPLE_ORDERS.csv.rawText,
    "Excel / CSV",
    "ME21N_PO"
  );
  assert.equal(csvDraft.lines.length, 4);
  assert.equal(csvDraft.readinessStatus, "READY_FOR_ERP");
  assert.equal(csvDraft.currency, "QAR");

  const emailDraft = parseOrderTextDeterministically(
    SAMPLE_ORDERS.email.rawText,
    "PDF / Email",
    "VA01_SO"
  );
  assert.equal(emailDraft.sapTcode, "VA01");
  assert.equal(emailDraft.lines.length, 4);
  assert.equal(emailDraft.lines[3].unitPrice, 0); // price TBC flagged
  assert.equal(emailDraft.readinessStatus, "NEEDS_REVIEW");
});

test("compareVendorQuotesDeterministic normalizes multi-currency & multi-UOM landed costs accurately", () => {
  const scenario = SAMPLE_QUOTE_SCENARIOS.beverages;
  const result = compareVendorQuotesDeterministic(scenario.quotes, "AED");

  assert.equal(result.quotes.length, 3);
  assert.equal(result.baseCurrency, "AED");
  // All 3 vendors quote 4,800 base EA (200x24, 400x12, 40x120)
  for (const q of result.quotes) {
    assert.equal(q.totalBaseUnits, 4800);
    assert.ok(q.landedCostPerUnitBase > 0);
  }
  assert.equal(result.quotes[0].rank, 1);
  assert.ok(result.maxSavingsBase > 0);

  // Raw multi-currency text parser
  const raw = parseRawQuotesText(
    "Vendor X | USD 10.00 per box (10 ea) x 50 | freight 40 | duty 5% | 3 days | Net 30\nVendor Y | AED 42.00 per box (10 ea) x 50 | freight 0 | duty 0% | 2 days | Net 45"
  );
  assert.equal(raw.length, 2);
  const rawCompare = compareVendorQuotesDeterministic(raw, "AED");
  assert.equal(rawCompare.quotes[0].totalBaseUnits, 500);
});
