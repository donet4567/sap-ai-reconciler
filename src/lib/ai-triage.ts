import { GoogleGenAI } from "@google/genai";
import {
  AiTriageOutput,
  AiTriageOutputSchema,
  DeterministicDiscrepancy,
  RetrievedRunbook,
  TriagedDiscrepancy,
} from "./schemas";

/**
 * Anti-hallucination guardrail: ensures every cited SOP-XXX ID actually exists
 * inside the RAG chunks passed to the model.
 */
export function enforceCitationGuardrail(
  triage: AiTriageOutput,
  retrievedRunbooks: RetrievedRunbook[]
): {
  sanitized: AiTriageOutput;
  passed: boolean;
  hallucinatedCitationsRemoved: string[];
} {
  const validIds = new Set(retrievedRunbooks.map((r) => r.id));
  const kept: string[] = [];
  const removed: string[] = [];

  for (const id of triage.citedRunbooks) {
    if (validIds.has(id)) {
      if (!kept.includes(id)) kept.push(id);
    } else {
      removed.push(id);
    }
  }

  if (kept.length === 0 && retrievedRunbooks[0]) {
    kept.push(retrievedRunbooks[0].id);
  }

  return {
    sanitized: { ...triage, citedRunbooks: kept },
    passed: removed.length === 0,
    hallucinatedCitationsRemoved: removed,
  };
}

/**
 * Deterministic grounded triage generator (used in Zero-Key Demo Mode or when API is offline).
 * Produces strictly schema-validated triage strictly grounded in the top retrieved SOP runbook
 * and exact deterministic SAP metrics.
 */
export function buildDeterministicGroundedTriage(
  discrepancy: DeterministicDiscrepancy,
  retrievedRunbooks: RetrievedRunbook[]
): AiTriageOutput {
  const primary = retrievedRunbooks[0];
  const { row, varianceQty, financialImpactUsd, computedSeverity } = discrepancy;

  const priorityLabel =
    computedSeverity === "P1_CRITICAL"
      ? "Very High (P1)"
      : computedSeverity === "P2_HIGH"
      ? "High (P2)"
      : "Medium (P3)";

  const assignmentMap: Record<string, string> = {
    POS_IDOC_SYNC_FAILURE: "L3 SAP IS-Retail & POS Interface Team",
    DUPLICATE_GOODS_RECEIPT: "L2 SAP MM Procurement & Receiving Support",
    STUCK_STOCK_TRANSFER: "L2 SAP MM / Logistics DC Operations",
    PHYSICAL_INVENTORY_VARIANCE: "Store Inventory Control & Central SAP MM",
    ARTICLE_MASTER_UOM_MISMATCH: "SAP Master Data Governance (MDG) & Retail POS",
    UNPOSTED_SPOILAGE_ISSUE: "Store Fresh/Inventory Ops & SAP MM Support",
    DELIVERY_PGI_PENDING: "L2 SAP SD / Commercial Credit & Warehouse Dispatch",
  };

  const stepsByCategory: Record<string, string[]> = {
    POS_IDOC_SYNC_FAILURE: [
      `Inspect failed POS IDoc ${row.idocNumber || "(latest WPUUMS batch)"} in WE02/WE05 to confirm exact Status 51 error segment for Article ${row.articleNumber}.`,
      `Verify article listing, tax classification, and storage location mapping in MM43 for Site ${row.plantCode}.`,
      `Reprocess the corrected IDoc via BD87 and confirm Movement Type 251 deduction of ${Math.abs(varianceQty)} units in MB51.`,
      `Re-sync updated article data to POS lanes via WE01 if master data was modified, then close GLPI incident with audit screenshot.`,
    ],
    DUPLICATE_GOODS_RECEIPT: [
      `Open MB51 for Article ${row.articleNumber} (Plant ${row.plantCode}, Mvt 101) and inspect delivery note reference on ${row.poOrDeliveryRef || row.materialDoc}.`,
      `Confirm duplicate Goods Receipt quantity (${Math.abs(varianceQty)} units, $${financialImpactUsd.toFixed(2)} exposure) against PO history in ME23N before Finance posts MIRO.`,
      `Execute MIGO Goods Receipt Reversal (Movement Type 102) referencing the duplicate Material Document ${row.materialDoc}.`,
      `Verify updated unrestricted stock equals physical shelf count (${row.physicalCountQty} units) and notify receiving supervisor.`,
    ],
    STUCK_STOCK_TRANSFER: [
      `Check stock-in-transit balance via MB5T and movement ledger via MB51 for transfer reference ${row.poOrDeliveryRef || row.materialDoc}.`,
      `Verify physical pallet receipt at Site ${row.plantCode} receiving dock with warehouse supervisor.`,
      `Complete pending delivery confirmation in VL02N or two-step Goods Receipt (MIGO Movement Type 305/101) for ${Math.abs(varianceQty)} units.`,
      `Reconcile final plant stock against physical count (${row.physicalCountQty}) and attach MB51 confirmation to GLPI ticket.`,
    ],
    PHYSICAL_INVENTORY_VARIANCE: [
      `Freeze movements and trigger mandatory blind recount on Article ${row.articleNumber} across sales floor and backroom bins at Site ${row.plantCode}.`,
      `Audit last 14 days of MB51 material documents and open POS IDocs to rule out timing lag before posting MI07.`,
      `Prepare MI20 variance justification ($${financialImpactUsd.toFixed(2)} impact across ${Math.abs(varianceQty)} units) for Store Manager approval.`,
      `Post approved inventory adjustment (MI07 Mvt ${varianceQty < 0 ? "702" : "701"}) and escalate systemic loss pattern if recurring.`,
    ],
    ARTICLE_MASTER_UOM_MISMATCH: [
      `Display Article ${row.articleNumber} in MM43 (Additional Data → Units of Measure / EAN) and verify base UOM vs outer-case EAN conversion.`,
      `Escalate to SAP Master Data team to correct EAN-to-UOM ratio in MM42 and block erroneous HHT carton-as-unit postings.`,
      `Trigger outbound article master refresh to POS & HHT terminals via WE01 after MM42 update.`,
      `Correct inflated SAP book quantity (${row.sapBookQty} → ${row.physicalCountQty} units, $${financialImpactUsd.toFixed(2)} variance) via recount/MI20 workflow.`,
    ],
    UNPOSTED_SPOILAGE_ISSUE: [
      `Obtain signed perishable/damage disposal log from department supervisor for ${Math.abs(varianceQty)} units of ${row.articleDescription}.`,
      `Post Goods Issue for scrapping via MB1A / MIGO (Movement Type 551) with shrinkage reason code and department cost center.`,
      `Verify book stock updates from ${row.sapBookQty} to ${row.physicalCountQty} in MB51 so MI20 discrepancy clears cleanly.`,
      `Coach weekend shift leads on daily MB1A 551 cutoff prior to weekly physical inventory.`,
    ],
    DELIVERY_PGI_PENDING: [
      `Open Sales Order / Delivery reference ${row.poOrDeliveryRef || row.materialDoc} in VA02 and VL02N to inspect credit or delivery block status.`,
      `Coordinate with Commercial/Finance team to release credit hold once customer payment/approval is verified.`,
      `Execute Post Goods Issue (PGI — Movement Type 601) in VL02N for the ${Math.abs(varianceQty)} dispatched units ($${financialImpactUsd.toFixed(2)}).`,
      `Confirm Movement Type 601 deduction in MB51 matches warehouse gate-pass records.`,
    ],
  };

  const category = primary.category;
  const tcodes = primary.tcodes.slice(0, 6);
  const steps = stepsByCategory[category] ?? stepsByCategory.PHYSICAL_INVENTORY_VARIANCE;

  return AiTriageOutputSchema.parse({
    severity: computedSeverity,
    rootCauseCategory: category,
    confidence: Math.min(0.96, Math.max(0.72, Number((primary.score + 0.08).toFixed(2)))),
    likelyRootCause: `${primary.title} detected for Article ${row.articleNumber} (${row.articleDescription}) at Site ${row.plantCode}. Deterministic reconciliation calculated a variance of ${varianceQty} units ($${financialImpactUsd.toFixed(2)} exposure) on Doc ${row.materialDoc || "N/A"} (Mvt ${row.movementType}, IDoc Status ${row.posIdocStatus}). Evidence matches ${primary.id}: ${discrepancy.deterministicSignals.join("; ")}.`,
    recommendedTcodes: tcodes,
    citedRunbooks: [primary.id],
    stepByStepResolution: steps,
    glpiTicketDraft: {
      title: `[${computedSeverity}] SAP ${category.replace(/_/g, " ")} — Site ${row.plantCode} / Art ${row.articleNumber} ($${financialImpactUsd.toFixed(2)})`,
      priority: priorityLabel,
      assignmentGroup: assignmentMap[category] ?? "L2/L3 SAP Retail Support",
      impactSummary: `Inventory mismatch of ${varianceQty} units ($${financialImpactUsd.toFixed(2)} financial exposure) on ${row.articleDescription} (SAP Book: ${row.sapBookQty}, Physical: ${row.physicalCountQty}).`,
      diagnosticEvidence: `Plant: ${row.plantCode} | Article: ${row.articleNumber} | Material Doc: ${row.materialDoc || "N/A"} | Mvt: ${row.movementType} | Ref: ${row.poOrDeliveryRef || "N/A"} | IDoc: ${row.idocNumber || "N/A"} (Status ${row.posIdocStatus}) | SOP Match: ${primary.id}. Notes: ${row.notes}`,
      requestedAction: `Investigate using ${tcodes.join(", ")} per ${primary.id} and execute validated reconciliation adjustment under SLA.`,
    },
  });
}

/**
 * Runs Live Gemini 2.5 Flash Structured Triage (Zod-validated + Citation Guardrail)
 * when GEMINI_API_KEY is present, otherwise uses deterministic grounded fallback.
 */
export async function triageDiscrepancy(
  discrepancy: DeterministicDiscrepancy,
  retrievedRunbooks: RetrievedRunbook[]
): Promise<TriagedDiscrepancy> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const ragContext = retrievedRunbooks
        .map(
          (rb) =>
            `[${rb.id}] ${rb.title} | Category: ${rb.category} | T-Codes: ${rb.tcodes.join(", ")}\n${rb.content}`
        )
        .join("\n\n");

      const prompt = `You are a Senior L3 SAP MM / IS-Retail Application Support Specialist.
Analyze the deterministic SAP inventory discrepancy below using ONLY the retrieved SOP runbooks.
CRITICAL RULES:
- Do NOT recalculate or alter the exact deterministic numbers provided below.
- ONLY cite SOP IDs present in the Retrieved SOP Runbooks section (e.g., ${retrievedRunbooks.map((r) => r.id).join(", ")}).
- Return strictly valid JSON matching this exact structure (no markdown fences):
{
  "severity": "P1_CRITICAL" | "P2_HIGH" | "P3_MEDIUM",
  "rootCauseCategory": "POS_IDOC_SYNC_FAILURE" | "DUPLICATE_GOODS_RECEIPT" | "STUCK_STOCK_TRANSFER" | "PHYSICAL_INVENTORY_VARIANCE" | "ARTICLE_MASTER_UOM_MISMATCH" | "UNPOSTED_SPOILAGE_ISSUE" | "DELIVERY_PGI_PENDING",
  "confidence": 0.0 to 1.0,
  "likelyRootCause": "concise grounded explanation citing doc numbers and SOP ID",
  "recommendedTcodes": ["MB51", "..."],
  "citedRunbooks": ["SOP-001"],
  "stepByStepResolution": ["Step 1...", "Step 2...", "Step 3..."],
  "glpiTicketDraft": {
    "title": "...",
    "priority": "Very High (P1)" | "High (P2)" | "Medium (P3)",
    "assignmentGroup": "...",
    "impactSummary": "...",
    "diagnosticEvidence": "...",
    "requestedAction": "..."
  }
}

=== DETERMINISTIC RECONCILIATION FACTS ===
Plant: ${discrepancy.row.plantCode}
Article: ${discrepancy.row.articleNumber} — ${discrepancy.row.articleDescription}
Material Doc: ${discrepancy.row.materialDoc} | Movement Type: ${discrepancy.row.movementType}
SAP Book Qty: ${discrepancy.row.sapBookQty} | Physical Count Qty: ${discrepancy.row.physicalCountQty}
Exact Variance Qty: ${discrepancy.varianceQty} | Exact Financial Exposure: $${discrepancy.financialImpactUsd.toFixed(2)}
POS IDoc Status: ${discrepancy.row.posIdocStatus} | IDoc #: ${discrepancy.row.idocNumber || "None"}
Reference: ${discrepancy.row.poOrDeliveryRef}
Computed Severity: ${discrepancy.computedSeverity}
Rule Signals: ${discrepancy.deterministicSignals.join("; ")}
Operational Notes: ${discrepancy.row.notes}

=== RETRIEVED SOP RUNBOOKS ===
${ragContext}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      });

      const rawText = response.text?.trim() ?? "";
      const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = AiTriageOutputSchema.parse(JSON.parse(cleaned));
      const guardrail = enforceCitationGuardrail(parsed, retrievedRunbooks);

      return {
        discrepancy,
        retrievedRunbooks,
        triage: guardrail.sanitized,
        triageMode: "live-gemini",
        citationGuardrail: {
          passed: guardrail.passed,
          hallucinatedCitationsRemoved: guardrail.hallucinatedCitationsRemoved,
        },
      };
    } catch {
      // Safe fallback to deterministic grounded mode if API quota/network fails
    }
  }

  const fallbackTriage = buildDeterministicGroundedTriage(discrepancy, retrievedRunbooks);
  const guardrail = enforceCitationGuardrail(fallbackTriage, retrievedRunbooks);

  return {
    discrepancy,
    retrievedRunbooks,
    triage: guardrail.sanitized,
    triageMode: "demo-grounded",
    citationGuardrail: {
      passed: guardrail.passed,
      hallucinatedCitationsRemoved: guardrail.hallucinatedCitationsRemoved,
    },
  };
}
