# SignalStack — Enterprise System Design & Architecture

## 1. Architectural Principles
1. **Quota-Respectful by Design:** Google Search Console URL Inspection is hard-capped at **2,000 requests/day per property**. Every crawl and inspection job is scheduled through a tiered priority queue.
2. **Cost-Controlled Dual-Pass Rendering:** Headless Chromium (Playwright) consumes ~10x the RAM/CPU of raw HTTP. Stage A always runs lightweight HTTP (`undici`); Stage B runs Playwright **only** on distinct templates, top revenue URLs, and sampled `Discovered - not indexed` pages.
3. **Time-Series Ground Truth:** Every inspection and crawl writes immutable daily/event snapshots so teams can prove exact cause-and-effect after any deployment.
4. **Tenant Isolation & Security:** Encrypted OAuth2 tokens (AES-256-GCM), strict tenant-scoped queries, RBAC, and isolated worker sandboxes for untrusted target HTML.

---

## 2. Core System Components

### A. Control Plane & API Gateway
- **Runtime:** Node.js (TypeScript / Fastify) or Python (FastAPI) behind Nginx/Cloudflare.
- **Responsibilities:**
  - Multi-tenant auth (JWT + Google/Microsoft Enterprise SSO/SAML).
  - RBAC (`Owner`, `Admin`, `Analyst`, `Viewer`, `Agency Client`).
  - OAuth2 token vault (GSC, GA4, Bing Webmaster, Cloudflare, GitHub App) with automatic refresh-token rotation.
  - Public & partner REST API (`/v1/*`) with scoped API keys and rate limiting.

### B. Quota-Aware Job Scheduler & Worker Tier
- **Queue Engine:** Redis + BullMQ (or Temporal for long-running enterprise workflows).
- **Worker Pools (Horizontally Scalable):**
  1. **API Ingestion Workers:** Sync GSC Search Analytics, Sitemaps, URL Inspection (priority-queued), GA4 Data API, CrUX/PSI, and Bing Webmaster API.
  2. **HTTP Crawl Workers:** High-concurrency async HTTP client (`undici`) checking status codes, redirect chains, `robots.txt`, canonicals, headers, and raw HTML size.
  3. **Playwright Render Workers:** Isolated, resource-capped Chromium containers (`--no-sandbox`, memory-limited per tab, blocked media/ads) computing rendered DOM text, `<h1>`, `<title>`, and runtime JSON-LD.
  4. **DNS & Edge Workers:** Check subdomain `A`/`CNAME`/SSL records and simulate AI search bots (`OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`).

### C. Storage Layer
- **PostgreSQL 16 (Partitioned / TimescaleDB):**
  - Relational metadata (`tenants`, `properties`, `oauth_connections`, `urls`).
  - Time-series hypertables/partitions (`url_inspections`, `search_analytics_daily`, `crawl_snapshots`) partitioned by `month` + `property_id`.
- **Object Storage (S3 / Cloudflare R2):** Stores compressed raw/rendered HTML diffs, Lighthouse JSON payloads, and generated white-label PDF reports.

### D. Root-Cause Diagnostic & Remediation Engine
A deterministic rule pipeline evaluated after each sync:
- **Rule 1 — Spam Hangover:** `Refresh % > 80%` OR (`Not Indexed >> Sitemap URLs` AND query-param variants detected) → Generate `.htaccess` / Nginx / Cloudflare `410 Gone` rules + GSC removal prefix list.
- **Rule 2 — JS-Render Starvation:** `Discovered - not indexed` AND `rawTextLen < 0.2 * renderedTextLen` → Flag CSR shell, recommend SSR/prerender routes.
- **Rule 3 — Scaled/Thin Content:** High publish cadence + avg `< 500` words + section-wide unindexed status → Recommend draft pause + pillar consolidation.
- **Rule 4 — Striking-Distance Win:** `Indexed` + `position BETWEEN 4 AND 15` + high impressions + low CTR → Generate `<title>`/`<meta>` + `FAQPage` JSON-LD patch.
- **Rule 5 — Internal Authority Leak:** Commercial `/services/*` or `/products/*` URLs with `< 3` internal links while blog posts lack contextual links → Generate exact anchor + target link map.
- **Rule 6 — Subdomain Crawl Drag:** `sc-domain:` property with `NXDOMAIN` or `403` subdomains missing `robots.txt` → Flag DNS cleanup.

### E. Notification, CI/CD & Edge Integration Layer
- **Alerting:** Slack, Microsoft Teams, WhatsApp (optional), and Resend email digests on critical regressions (`robots.txt` 4xx/5xx, accidental `noindex`, 5xx spike).
- **CI/CD Gate (GitHub App / Webhook):** Runs pre-merge crawl against staging/preview URLs and blocks PRs that break canonicals, `robots.txt`, or SSR `<h1>` tags.
- **LocalApex Bridge:** REST + signed HMAC webhook syncing `LocalBusiness` / `AggregateRating` gaps and returning SignalStack Technical Health Scores.
