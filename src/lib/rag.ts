import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import rawRunbooks from "@/data/sap_runbooks.json";
import { DeterministicDiscrepancy, RetrievedRunbook, RootCauseCategory } from "./schemas";

interface RunbookRecord {
  id: string;
  title: string;
  category: RootCauseCategory;
  tcodes: string[];
  movementTypes: string[];
  content: string;
}

const RUNBOOKS = rawRunbooks as RunbookRecord[];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t.length >= 2);
}

function buildQueryText(d: DeterministicDiscrepancy): string {
  return [
    `Movement type ${d.row.movementType}`,
    `POS IDoc status ${d.row.posIdocStatus}`,
    d.row.poOrDeliveryRef,
    d.row.articleDescription,
    d.row.notes,
    d.deterministicSignals.join(" "),
  ]
    .filter(Boolean)
    .join(" | ");
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Deterministic Hybrid BM25 + SAP Domain Signal Scorer (zero external latency/keys).
 * Uses IDF-weighted lexical overlap boosted by exact SAP T-code, movement type, and IDoc matches.
 */
export function retrieveHybridBM25(
  discrepancy: DeterministicDiscrepancy,
  topK = 3
): RetrievedRunbook[] {
  const query = buildQueryText(discrepancy);
  const queryTokens = tokenize(query);
  const querySet = new Set(queryTokens);

  // Precompute document frequencies for IDF
  const docTokensList = RUNBOOKS.map((rb) =>
    tokenize(`${rb.title} ${rb.category} ${rb.tcodes.join(" ")} ${rb.movementTypes.join(" ")} ${rb.content}`)
  );
  const N = RUNBOOKS.length;
  const df = new Map<string, number>();
  for (const tokens of docTokensList) {
    for (const t of new Set(tokens)) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }
  const avgDl = docTokensList.reduce((acc, t) => acc + t.length, 0) / Math.max(N, 1);

  const k1 = 1.4;
  const b = 0.75;

  const scored = RUNBOOKS.map((rb, idx) => {
    const docTokens = docTokensList[idx];
    const tf = new Map<string, number>();
    for (const t of docTokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }

    let bm25 = 0;
    for (const qt of querySet) {
      const f = tf.get(qt) ?? 0;
      if (f === 0) continue;
      const docFreq = df.get(qt) ?? 1;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * docTokens.length) / avgDl)));
    }

    // Domain precision boosts (SAP movement types, IDoc status 51, exact UOM pack ratio, T-codes)
    let boost = 0;
    const lowerQuery = query.toLowerCase();

    if (discrepancy.row.posIdocStatus === "51" && rb.id === "SOP-001") boost += 14;
    if (discrepancy.isRatioMultiple && rb.id === "SOP-005") boost += 14;
    if (rb.movementTypes.includes(discrepancy.row.movementType)) boost += 3.5;

    for (const tcode of rb.tcodes) {
      if (lowerQuery.includes(tcode.toLowerCase())) boost += 4.0;
    }
    if (
      (lowerQuery.includes("duplicate") || lowerQuery.includes("identical") || lowerQuery.includes("102")) &&
      rb.id === "SOP-002"
    ) {
      boost += 10;
    }
    if ((lowerQuery.includes("in-transit") || lowerQuery.includes("transfer") || lowerQuery.includes("sto-")) && rb.id === "SOP-003") {
      boost += 10;
    }
    if ((lowerQuery.includes("spoilage") || lowerQuery.includes("scrap") || lowerQuery.includes("551") || lowerQuery.includes("perishable")) && rb.id === "SOP-006") {
      boost += 11;
    }
    if ((lowerQuery.includes("pgi") || lowerQuery.includes("credit") || lowerQuery.includes("dispatched") || lowerQuery.includes("va02")) && rb.id === "SOP-007") {
      boost += 11;
    }

    const rawScore = bm25 + boost;
    return { rb, rawScore };
  });

  scored.sort((a, b) => b.rawScore - a.rawScore);
  const maxScore = Math.max(scored[0]?.rawScore ?? 1, 1);

  return scored.slice(0, topK).map(({ rb, rawScore }) => ({
    ...rb,
    score: Math.round((Math.min(rawScore / (maxScore + 2), 0.99) * 0.95 + 0.04) * 100) / 100,
    retrievalMethod: "hybrid-bm25" as const,
  }));
}

let cachedRunbookEmbeddings: Map<string, number[]> | null = null;

/**
 * Production Hybrid RAG:
 * 1. If SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY + GEMINI_API_KEY are configured -> queries Supabase pgvector RPC.
 * 2. If GEMINI_API_KEY is configured -> computes Gemini dense embeddings + fuses with BM25 domain score.
 * 3. Otherwise -> runs deterministic Hybrid BM25 + SAP domain retrieval (zero-key demo mode).
 */
export async function retrieveRelevantRunbooks(
  discrepancy: DeterministicDiscrepancy,
  topK = 3
): Promise<RetrievedRunbook[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const queryText = buildQueryText(discrepancy);
      const qEmbRes = await ai.models.embedContent({
        model: "text-embedding-004",
        contents: queryText,
      });
      const queryVec = qEmbRes.embeddings?.[0]?.values;

      if (queryVec && queryVec.length > 0) {
        // Path 1: Supabase pgvector RPC
        if (supabaseUrl && supabaseKey) {
          const supabase = createClient(supabaseUrl, supabaseKey);
          const { data, error } = await supabase.rpc("match_sap_runbooks", {
            query_embedding: queryVec,
            match_threshold: 0.3,
            match_count: topK,
          });
          if (!error && Array.isArray(data) && data.length > 0) {
            return data.map((row: Record<string, unknown>) => ({
              id: String(row.id),
              title: String(row.title),
              category: row.category as RootCauseCategory,
              tcodes: (row.tcodes as string[]) ?? [],
              movementTypes: (row.movement_types as string[]) ?? [],
              content: String(row.content),
              score: Math.round(Number(row.similarity ?? 0.5) * 100) / 100,
              retrievalMethod: "supabase-pgvector" as const,
            }));
          }
        }

        // Path 2: In-memory Gemini Dense Embedding + BM25 Hybrid Fusion
        if (!cachedRunbookEmbeddings) {
          cachedRunbookEmbeddings = new Map();
          for (const rb of RUNBOOKS) {
            const emb = await ai.models.embedContent({
              model: "text-embedding-004",
              contents: `${rb.title} (${rb.tcodes.join(", ")}): ${rb.content}`,
            });
            const vec = emb.embeddings?.[0]?.values;
            if (vec) cachedRunbookEmbeddings.set(rb.id, vec);
          }
        }

        const bm25Results = retrieveHybridBM25(discrepancy, RUNBOOKS.length);
        const bm25Map = new Map(bm25Results.map((r) => [r.id, r.score]));

        const fused = RUNBOOKS.map((rb) => {
          const vec = cachedRunbookEmbeddings?.get(rb.id);
          const denseScore = vec ? Math.max(0, cosineSimilarity(queryVec, vec)) : 0;
          const lexicalScore = bm25Map.get(rb.id) ?? 0;
          const hybridScore = Math.round((0.55 * denseScore + 0.45 * lexicalScore) * 100) / 100;
          return {
            ...rb,
            score: Math.min(hybridScore, 0.99),
            retrievalMethod: "gemini-embedding" as const,
          };
        });

        fused.sort((a, b) => b.score - a.score);
        return fused.slice(0, topK);
      }
    } catch {
      // Gracefully fall back to deterministic hybrid BM25 if embedding API or network fails
    }
  }

  return retrieveHybridBM25(discrepancy, topK);
}

export function getAllRunbooks(): RunbookRecord[] {
  return RUNBOOKS;
}
