# SAP AI Reconciler — IS-Retail & MM Inventory / IDoc Discrepancy Copilot

[![CI — Tests, AI Evals & Build](https://github.com/donetj/sap-ai-reconciler/actions/workflows/ci.yml/badge.svg)](https://github.com/donetj/sap-ai-reconciler/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel&logoColor=white)](https://sap-ai-reconciler.vercel.app/)

**Live Production App:** [https://sap-ai-reconciler.vercel.app](https://sap-ai-reconciler.vercel.app/)

An enterprise **Applied AI + SAP ERP** application built from **6 years of real-world SAP IS-Retail & hypermarket IT operations** (supporting 1,000+ users and 48 high-volume POS lanes).

Instead of asking an LLM to guess numbers from raw spreadsheets, **SAP AI Reconciler** pairs a **100% deterministic TypeScript financial/variance engine** with **Hybrid RAG (`Supabase pgvector` + BM25)**, **Google Gemini 2.5 Flash structured JSON triage (`Zod`)**, an **anti-hallucination citation guardrail**, and **one-click GLPI / ServiceNow L3 ticket generation**—backed by an automated golden-dataset evaluation suite.

---

## Architecture

```mermaid
flowchart LR
    A["SAP CSV Export (MB51 / MI20 / POS IDoc)"] --> B["Deterministic Math Engine (Zero LLM Arithmetic)"]
    B --> C["Hybrid RAG Retriever (Supabase pgvector + Gemini Embeddings / BM25)"]
    C --> D["Gemini 2.5 Flash Structured Triage (Zod Schema)"]
    D --> E["Citation Faithfulness Guardrail (Prunes Uncited SOPs)"]
    E --> F["Interactive Copilot UI + GLPI Escalation Ticket + Supabase Audit Log"]
```

### Why This Engineering Pattern Matters
1. **Deterministic Math Before AI:** Variance quantities, exact financial exposure (`abs(physical - book) * unit_cost`), and pack-size UOM multiples (`12x`, `24x`) are computed strictly in TypeScript (`src/lib/reconciler.ts`) before any LLM call—making arithmetic hallucinations impossible.
2. **Grounded Hybrid RAG (`Supabase pgvector` + BM25):** Queries a curated knowledge base of 7 SAP IS-Retail / MM / SD SOP runbooks (`WE01/WE02/BD87` IDoc Status 51 failures, `MIGO 101/102` duplicate GRs, `MB1B 301/VL02N` stuck stock transfers, `MM43` EAN/UOM mismatches, `MB1A 551` unposted spoilage, `VA02/VL02N` PGI credit holds, and `MI01/MI20/MI07` cycle counts).
3. **Strict Zod Schemas + Citation Guardrail:** Every LLM output is validated against `AiTriageOutputSchema` and verified by `enforceCitationGuardrail()` so every cited `SOP-XXX` ID is guaranteed to exist in the retrieved context.
4. **Zero-Key Demo Mode + Live Production Mode:** Works out of the box with zero API keys for instant reviewer testing; plug in `GEMINI_API_KEY` and `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` to activate live Gemini 2.5 Flash inference and persistent Supabase `pgvector` RAG & audit logging.

---

## Automated AI Evaluation Benchmarks (`npm run eval`)

Evaluated against 8 golden SAP MM / IS-Retail / SD / POS operational failure scenarios (`evals/golden_dataset.json`):

| Evaluation Metric | Score |
|---|---|
| Deterministic Math Accuracy | **8/8 (100%)** |
| RAG Precision@1 | **8/8 (100%)** |
| RAG Recall@3 | **8/8 (100%)** |
| Zod JSON Schema Compliance | **8/8 (100%)** |
| Citation Faithfulness (Zero Hallucinated SOPs) | **8/8 (100%)** |
| Root-Cause Category Accuracy | **8/8 (100%)** |
| Required SAP T-Code Recall | **8/8 (100%)** |

---

## Quick Start (Local Development)

```bash
git clone https://github.com/donetj/sap-ai-reconciler.git
cd sap-ai-reconciler
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Run 48-POS Hypermarket Sample** (or upload your own CSV export).

### Run Automated Tests & AI Evals
```bash
npm test         # Unit tests (CSV parsing, deterministic math, citation anti-hallucination guardrail)
npm run eval     # Golden-dataset RAG + Triage evaluation benchmark
npm run build    # Production Next.js TypeScript verification
```

### Enable Live Gemini + Supabase `pgvector` (Optional)
1. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`.
2. In your Supabase project's SQL Editor, execute `supabase/schema.sql` to create `pgvector` tables, RLS policies, and the `match_sap_runbooks` cosine-similarity RPC function.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (or Vercel Environment Variables).

---

## Author
Built by **Donet Joseph** — SAP MM / IS-Retail & Enterprise Systems Specialist | AI Automation Builder  
LinkedIn: https://linkedin.com/in/donetj | Portfolio: https://donet-portfolio.vercel.app
