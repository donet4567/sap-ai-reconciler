import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { detectDiscrepancies, parseCsvText } from "../src/lib/reconciler";
import { retrieveHybridBM25 } from "../src/lib/rag";
import { buildDeterministicGroundedTriage, enforceCitationGuardrail } from "../src/lib/ai-triage";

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
