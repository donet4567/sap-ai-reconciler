-- SAP AI Reconciler — Supabase PostgreSQL + pgvector Production Schema
-- Run this in your Supabase SQL Editor to enable vector RAG & audit history.

create extension if not exists vector;

-- 1. SAP IS-Retail / MM / POS SOP Runbook Knowledge Base
create table if not exists public.sap_runbooks (
  id text primary key,
  title text not null,
  category text not null,
  tcodes text[] not null default '{}',
  movement_types text[] not null default '{}',
  content text not null,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create index if not exists sap_runbooks_embedding_idx
  on public.sap_runbooks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 10);

-- 2. Discrepancy Audit Trail (Stores deterministic math + LLM triage JSON)
create table if not exists public.reconciliation_audits (
  id uuid primary key default gen_random_uuid(),
  plant_code text not null,
  article_number text not null,
  material_doc text,
  variance_qty numeric not null,
  financial_impact_usd numeric not null,
  severity text not null check (severity in ('P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM')),
  triage_mode text not null,
  triage_payload jsonb not null,
  cited_runbooks text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.sap_runbooks enable row level security;
alter table public.reconciliation_audits enable row level security;

create policy "Allow public read of SAP runbooks"
  on public.sap_runbooks for select
  using (true);

create policy "Service role full access to audits"
  on public.reconciliation_audits for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- 3. Cosine Similarity Vector Search RPC (pgvector)
create or replace function public.match_sap_runbooks (
  query_embedding vector(768),
  match_threshold float default 0.35,
  match_count int default 3
)
returns table (
  id text,
  title text,
  category text,
  tcodes text[],
  movement_types text[],
  content text,
  similarity float
)
language sql stable
as $$
  select
    r.id,
    r.title,
    r.category,
    r.tcodes,
    r.movement_types,
    r.content,
    1 - (r.embedding <=> query_embedding) as similarity
  from public.sap_runbooks r
  where r.embedding is not null
    and 1 - (r.embedding <=> query_embedding) > match_threshold
  order by r.embedding <=> query_embedding
  limit match_count;
$$;
