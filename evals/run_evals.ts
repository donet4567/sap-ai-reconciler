import fs from "node:fs";
import path from "node:path";
import { detectDiscrepancies } from "../src/lib/reconciler";
import { retrieveRelevantRunbooks } from "../src/lib/rag";
import { triageDiscrepancy } from "../src/lib/ai-triage";
import { AiTriageOutputSchema, SapExportRow } from "../src/lib/schemas";

interface GoldenCase {
  caseId: string;
  description: string;
  row: SapExportRow;
  expectedVarianceQty: number;
  expectedFinancialUsd: number;
  expectedSop: string;
  expectedCategory: string;
  requiredTcodes: string[];
}

async function main() {
  const datasetPath = path.join(process.cwd(), "evals", "golden_dataset.json");
  const cases = JSON.parse(fs.readFileSync(datasetPath, "utf-8")) as GoldenCase[];

  let mathPass = 0;
  let ragRecall1 = 0;
  let ragRecall3 = 0;
  let schemaPass = 0;
  let citationFaithful = 0;
  let categoryPass = 0;
  let tcodePass = 0;

  console.log("\n=== SAP AI RECONCILER — AUTOMATED EVALUATION SUITE ===");
  console.log(`Mode: ${process.env.GEMINI_API_KEY ? "LIVE GEMINI 2.5 FLASH" : "DEMO GROUNDED ENGINE"}`);
  console.log(`Golden Cases: ${cases.length}\n`);

  for (const c of cases) {
    const { discrepancies } = detectDiscrepancies([c.row]);
    const disc = discrepancies[0];

    const isMathOk =
      Boolean(disc) &&
      disc.varianceQty === c.expectedVarianceQty &&
      disc.financialImpactUsd === c.expectedFinancialUsd;
    if (isMathOk) mathPass++;

    const retrieved = await retrieveRelevantRunbooks(disc, 3);
    const top1Hit = retrieved[0]?.id === c.expectedSop;
    const top3Hit = retrieved.some((r) => r.id === c.expectedSop);
    if (top1Hit) ragRecall1++;
    if (top3Hit) ragRecall3++;

    const triaged = await triageDiscrepancy(disc, retrieved);
    const zodCheck = AiTriageOutputSchema.safeParse(triaged.triage);
    if (zodCheck.success) schemaPass++;

    if (triaged.citationGuardrail.passed) citationFaithful++;

    const isCategoryOk = triaged.triage.rootCauseCategory === c.expectedCategory;
    if (isCategoryOk) categoryPass++;

    const tcodeSet = new Set(triaged.triage.recommendedTcodes.map((t) => t.toUpperCase()));
    const isTcodeOk = c.requiredTcodes.every((req) => tcodeSet.has(req.toUpperCase()));
    if (isTcodeOk) tcodePass++;

    const status =
      isMathOk && top1Hit && zodCheck.success && triaged.citationGuardrail.passed && isCategoryOk && isTcodeOk
        ? "PASS"
        : "WARN";

    console.log(
      `[${status}] ${c.caseId} | Math:${isMathOk ? "OK" : "FAIL"} | RAG@1:${retrieved[0]?.id} (exp ${c.expectedSop}) | Cat:${triaged.triage.rootCauseCategory} | Guardrail:${triaged.citationGuardrail.passed ? "OK" : "TRIM"}`
    );
  }

  const pct = (n: number) => `${n}/${cases.length} (${Math.round((n / cases.length) * 100)}%)`;

  console.log("\n--- AGGREGATE BENCHMARK METRICS ---");
  console.log(`Deterministic Math Accuracy : ${pct(mathPass)}`);
  console.log(`RAG Precision@1             : ${pct(ragRecall1)}`);
  console.log(`RAG Recall@3                : ${pct(ragRecall3)}`);
  console.log(`Zod JSON Schema Compliance  : ${pct(schemaPass)}`);
  console.log(`Citation Faithfulness       : ${pct(citationFaithful)}`);
  console.log(`Root-Cause Category Match   : ${pct(categoryPass)}`);
  console.log(`Required SAP T-Code Recall  : ${pct(tcodePass)}\n`);

  if (mathPass < cases.length || ragRecall3 < cases.length || schemaPass < cases.length) {
    process.exitCode = 1;
  }
}

main();
