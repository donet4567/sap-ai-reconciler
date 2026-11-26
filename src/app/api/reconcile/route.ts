import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { detectDiscrepancies, parseCsvText } from "@/lib/reconciler";
import { retrieveRelevantRunbooks } from "@/lib/rag";
import { triageDiscrepancy } from "@/lib/ai-triage";
import { ReconciliationReport, TriagedDiscrepancy } from "@/lib/schemas";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { csvText?: string; useSample?: boolean };

    let csvText = body.csvText?.trim() ?? "";
    if (body.useSample || !csvText) {
      const samplePath = path.join(process.cwd(), "src", "data", "sample_hypermarket_export.csv");
      csvText = await fs.readFile(samplePath, "utf-8");
    }

    const rows = parseCsvText(csvText);
    const { discrepancies, cleanRows } = detectDiscrepancies(rows);

    const triagedItems: TriagedDiscrepancy[] = await Promise.all(
      discrepancies.map(async (disc) => {
        const retrievedRunbooks = await retrieveRelevantRunbooks(disc, 3);
        return triageDiscrepancy(disc, retrievedRunbooks);
      })
    );

    const totalFinancialExposureUsd =
      Math.round(
        triagedItems.reduce((sum, item) => sum + item.discrepancy.financialImpactUsd, 0) * 100
      ) / 100;

    const p1CriticalCount = triagedItems.filter((i) => i.triage.severity === "P1_CRITICAL").length;
    const p2HighCount = triagedItems.filter((i) => i.triage.severity === "P2_HIGH").length;
    const p3MediumCount = triagedItems.filter((i) => i.triage.severity === "P3_MEDIUM").length;

    const triageMode = triagedItems.some((i) => i.triageMode === "live-gemini")
      ? "live-gemini"
      : "demo-grounded";

    const ragEngine =
      triagedItems[0]?.retrievedRunbooks[0]?.retrievalMethod ?? "hybrid-bm25";

    // Optional: Persist audit trail to Supabase PostgreSQL when configured
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (supabaseUrl && supabaseKey && triagedItems.length > 0) {
      try {
        const supabase = createClient(supabaseUrl, supabaseKey);
        await supabase.from("reconciliation_audits").insert(
          triagedItems.map((item) => ({
            plant_code: item.discrepancy.row.plantCode,
            article_number: item.discrepancy.row.articleNumber,
            material_doc: item.discrepancy.row.materialDoc,
            variance_qty: item.discrepancy.varianceQty,
            financial_impact_usd: item.discrepancy.financialImpactUsd,
            severity: item.triage.severity,
            triage_mode: item.triageMode,
            triage_payload: item.triage,
            cited_runbooks: item.triage.citedRunbooks,
          }))
        );
      } catch {
        // Non-blocking audit persistence
      }
    }

    const report: ReconciliationReport = {
      generatedAt: new Date().toISOString(),
      triageMode,
      ragEngine,
      summary: {
        totalArticlesAudited: rows.length,
        discrepanciesFlagged: triagedItems.length,
        cleanArticles: cleanRows.length,
        totalFinancialExposureUsd,
        p1CriticalCount,
        p2HighCount,
        p3MediumCount,
      },
      items: triagedItems,
    };

    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reconcile SAP export.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
