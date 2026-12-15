-- SignalStack Enterprise PostgreSQL + pgvector Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'pro' CHECK (plan IN ('starter', 'pro', 'agency', 'enterprise')),
  max_properties INT NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'analyst', 'viewer')),
  sso_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS oauth_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'bing', 'cloudflare', 'github')),
  account_email TEXT,
  access_token_enc BYTEA NOT NULL,
  refresh_token_enc BYTEA,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  gsc_site_url TEXT NOT NULL,
  canonical_origin TEXT NOT NULL,
  ga4_property_id TEXT,
  bing_site_url TEXT,
  indexnow_key TEXT,
  daily_inspection_budget INT NOT NULL DEFAULT 1500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS urls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  tier INT NOT NULL DEFAULT 2 CHECK (tier IN (1, 2, 3)),
  in_sitemap BOOLEAN NOT NULL DEFAULT false,
  page_group TEXT,
  last_inspected_at TIMESTAMPTZ,
  UNIQUE (property_id, url)
);

CREATE TABLE IF NOT EXISTS url_snapshots (
  id BIGSERIAL,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url_id UUID NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  http_status INT,
  coverage_state TEXT,
  google_canonical TEXT,
  user_canonical TEXT,
  raw_word_count INT,
  rendered_word_count INT,
  raw_h1 TEXT,
  rendered_h1 TEXT,
  schema_types TEXT[],
  lcp_ms INT,
  inp_ms INT,
  cls NUMERIC(5,3),
  PRIMARY KEY (id, captured_at)
) PARTITION BY RANGE (captured_at);

CREATE TABLE IF NOT EXISTS url_snapshots_default PARTITION OF url_snapshots DEFAULT;

CREATE TABLE IF NOT EXISTS page_metrics_daily (
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url_id UUID NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  clicks INT NOT NULL DEFAULT 0,
  impressions INT NOT NULL DEFAULT 0,
  avg_position NUMERIC(6,2),
  ga4_sessions INT NOT NULL DEFAULT 0,
  ga4_key_events INT NOT NULL DEFAULT 0,
  PRIMARY KEY (property_id, url_id, metric_date)
);

CREATE TABLE IF NOT EXISTS diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  rule_code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'ignored')),
  affected_count INT NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  remediation_patch TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('razorpay', 'stripe')),
  external_sub_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  trial_ends_at TIMESTAMPTZ,
  custom_domain TEXT,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS addon_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  credit_type TEXT NOT NULL CHECK (credit_type IN ('playwright_crawl', 'url_inspection', 'ai_generation')),
  balance INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS partner_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_tenant_id UUID NOT NULL REFERENCES tenants(id),
  referred_tenant_id UUID NOT NULL REFERENCES tenants(id),
  rev_share_pct NUMERIC(4,2) NOT NULL DEFAULT 20.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,
  score INT NOT NULL,
  summary JSONB NOT NULL,
  converted_tenant_id UUID REFERENCES tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS competitor_snapshots (
  id BIGSERIAL PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  competitor_domain TEXT NOT NULL,
  ai_citation_share NUMERIC(5,2),
  schema_types TEXT[],
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hybrid RAG embeddings for grounded SEO Q&A and content/internal-link briefs
CREATE TABLE IF NOT EXISTS rag_chunks (
  id BIGSERIAL PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url_id UUID REFERENCES urls(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('page', 'diagnostic', 'metric')),
  content TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
