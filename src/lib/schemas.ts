import { z } from "zod";

export const RootCauseCategoryEnum = z.enum([
  "POS_IDOC_SYNC_FAILURE",
  "DUPLICATE_GOODS_RECEIPT",
  "STUCK_STOCK_TRANSFER",
  "PHYSICAL_INVENTORY_VARIANCE",
  "ARTICLE_MASTER_UOM_MISMATCH",
  "UNPOSTED_SPOILAGE_ISSUE",
  "DELIVERY_PGI_PENDING",
]);

export type RootCauseCategory = z.infer<typeof RootCauseCategoryEnum>;

export const SeverityEnum = z.enum(["P1_CRITICAL", "P2_HIGH", "P3_MEDIUM"]);
export type Severity = z.infer<typeof SeverityEnum>;

export interface SapExportRow {
  plantCode: string;
  articleNumber: string;
  articleDescription: string;
  materialDoc: string;
  movementType: string;
  sapBookQty: number;
  physicalCountQty: number;
  unitCostUsd: number;
  posIdocStatus: string;
  idocNumber: string;
  poOrDeliveryRef: string;
  notes: string;
}

export interface DeterministicDiscrepancy {
  id: string;
  row: SapExportRow;
  varianceQty: number; // physicalCountQty - sapBookQty
  absVarianceQty: number;
  financialImpactUsd: number; // absVarianceQty * unitCostUsd
  signedImpactUsd: number; // varianceQty * unitCostUsd
  isRatioMultiple: boolean;
  ratioFactor: number | null;
  deterministicSignals: string[];
  computedSeverity: Severity;
}

export interface RetrievedRunbook {
  id: string;
  title: string;
  category: RootCauseCategory;
  tcodes: string[];
  movementTypes: string[];
  content: string;
  score: number;
  retrievalMethod: "supabase-pgvector" | "gemini-embedding" | "hybrid-bm25";
}

export const GlpiTicketSchema = z.object({
  title: z.string().min(8),
  priority: z.enum(["Very High (P1)", "High (P2)", "Medium (P3)"]),
  assignmentGroup: z.string().min(3),
  impactSummary: z.string().min(10),
  diagnosticEvidence: z.string().min(10),
  requestedAction: z.string().min(10),
});

export const AiTriageOutputSchema = z.object({
  severity: SeverityEnum,
  rootCauseCategory: RootCauseCategoryEnum,
  confidence: z.number().min(0).max(1),
  likelyRootCause: z.string().min(20),
  recommendedTcodes: z.array(z.string().min(2)).min(2).max(8),
  citedRunbooks: z.array(z.string().regex(/^SOP-\d{3}$/)).min(1),
  stepByStepResolution: z.array(z.string().min(10)).min(3).max(6),
  glpiTicketDraft: GlpiTicketSchema,
});

export type AiTriageOutput = z.infer<typeof AiTriageOutputSchema>;

export interface TriagedDiscrepancy {
  discrepancy: DeterministicDiscrepancy;
  retrievedRunbooks: RetrievedRunbook[];
  triage: AiTriageOutput;
  triageMode: "live-gemini" | "demo-grounded";
  citationGuardrail: {
    passed: boolean;
    hallucinatedCitationsRemoved: string[];
  };
}

export interface ReconciliationReport {
  generatedAt: string;
  triageMode: "live-gemini" | "demo-grounded";
  ragEngine: "supabase-pgvector" | "gemini-embedding" | "hybrid-bm25";
  summary: {
    totalArticlesAudited: number;
    discrepanciesFlagged: number;
    cleanArticles: number;
    totalFinancialExposureUsd: number;
    p1CriticalCount: number;
    p2HighCount: number;
    p3MediumCount: number;
  };
  items: TriagedDiscrepancy[];
}
