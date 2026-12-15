# SignalStack — Database Schema & REST API Specification

## 1. Core PostgreSQL Schema (Multi-Tenant + Time-Series)

```sql
-- Tenants & Users
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('pro', 'agency', 'enterprise')),
  max_properties INT NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'analyst', 'viewer')),
  sso_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Encrypted OAuth Vault (GSC, GA4, Bing, Cloudflare, GitHub)
CREATE TABLE oauth_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'bing', 'cloudflare', 'github')),
  account_email TEXT,
  access_token_enc BYTEA NOT NULL,
  refresh_token_enc BYTEA,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Monitored Properties
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  gsc_site_url TEXT NOT NULL,           -- e.g. 'sc-domain:mavericinfotech.in'
  canonical_origin TEXT NOT NULL,       -- e.g. 'https://mavericinfotech.in'
  ga4_property_id TEXT,
  bing_site_url TEXT,
  indexnow_key TEXT,
  daily_inspection_budget INT NOT NULL DEFAULT 1500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tracked URLs per Property
CREATE TABLE urls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  tier INT NOT NULL DEFAULT 2 CHECK (tier IN (1, 2, 3)), -- 1=daily, 2=weekly, 3=sample
  in_sitemap BOOLEAN NOT NULL DEFAULT false,
  page_group TEXT,                      -- 'service', 'blog', 'portfolio', 'home', 'other'
  last_inspected_at TIMESTAMPTZ,
  UNIQUE (property_id, url)
);

-- Time-Series GSC Inspections & Dual-Pass Crawl Diffs (Partitioned by month)
CREATE TABLE url_snapshots (
  id BIGSERIAL,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url_id UUID NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  http_status INT,
  coverage_state TEXT,                  -- 'Submitted and indexed', 'Discovered - currently not indexed', etc.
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

-- Daily GSC Search Analytics + GA4 Revenue Join
CREATE TABLE page_metrics_daily (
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

-- Root-Cause Diagnostics & Auto-Remediation Artifacts
CREATE TABLE diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  rule_code TEXT NOT NULL,              -- 'SPAM_HANGOVER', 'JS_RENDER_GAP', 'THIN_CONTENT', etc.
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'ignored')),
  affected_count INT NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  remediation_patch TEXT,               -- .htaccess / JSON-LD / PR diff
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

-- Enterprise Audit Log
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SaaS Billing, Metered Add-Ons, White-Label Domains & Partner Rev-Share
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('razorpay', 'stripe')),
  external_sub_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  trial_ends_at TIMESTAMPTZ,
  custom_domain TEXT,                   -- e.g. 'seo.agencyname.com'
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE addon_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  credit_type TEXT NOT NULL CHECK (credit_type IN ('playwright_crawl', 'url_inspection', 'ai_generation')),
  balance INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE partner_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_tenant_id UUID NOT NULL REFERENCES tenants(id),
  referred_tenant_id UUID NOT NULL REFERENCES tenants(id),
  rev_share_pct NUMERIC(4,2) NOT NULL DEFAULT 20.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Public Free Audit Wedge (/check) & Competitor AI Share-of-Voice
CREATE TABLE public_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,
  score INT NOT NULL,
  summary JSONB NOT NULL,
  converted_tenant_id UUID REFERENCES tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE competitor_snapshots (
  id BIGSERIAL PRIMARY KEY,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  competitor_domain TEXT NOT NULL,
  ai_citation_share NUMERIC(5,2),
  schema_types TEXT[],
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 2. REST API Endpoints (`/v1`)

All endpoints require `Authorization: Bearer <jwt_or_api_key>` and enforce tenant isolation.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/v1/properties` | Register a GSC property + GA4 stream + sitemap |
| `POST` | `/v1/properties/{id}/sync` | Trigger priority baseline or on-demand crawl/inspection |
| `GET` | `/v1/properties/{id}/health` | Overall health score (`0–100`), index ratio, CWV & AI-bot summary |
| `GET` | `/v1/properties/{id}/urls` | Filterable URL table (`coverage_state`, `tier`, `render_gap`, `clicks`, `ga4_key_events`) |
| `GET` | `/v1/properties/{id}/diagnostics` | Active root-cause verdicts + remediation patches |
| `POST` | `/v1/properties/{id}/remediations/{diagId}/pr` | Open automated GitHub PR or export Cloudflare/`410` rule |
| `POST` | `/v1/ci/verify` | Staging/PR SEO regression gate (called by GitHub Actions) |
| `POST` | `/v1/public/check` | Public 15-second free audit wedge (`robots.txt`, `llms.txt`, AI bots, Schema) |
| `GET` | `/v1/cms-plugin/sync` | Pull `410` rules, `llms.txt`, and `FAQPage` JSON-LD into WordPress/Shopify/Laravel |
| `GET` | `/v1/bi/export` | Looker Studio / Power BI / BigQuery metrics & revenue join feed |
| `GET` | `/v1/integrations/localapex/health` | Lightweight health summary consumed by LocalApex API |
| `POST` | `/v1/webhooks/localapex` | Signed HMAC webhook receiving GBP/review updates from LocalApex |
