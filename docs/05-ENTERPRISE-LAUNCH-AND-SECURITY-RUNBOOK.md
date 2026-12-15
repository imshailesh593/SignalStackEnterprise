# SignalStack — Enterprise Launch, Security & Operations Runbook

## 1. Enterprise Security & Compliance Controls
- **Encryption:**
  - In transit: TLS 1.3 enforced across API Gateway, workers, and webhooks.
  - At rest: PostgreSQL/R2 encryption + application-layer **AES-256-GCM** encryption for all OAuth refresh tokens (`oauth_connections`), keyed via KMS/HSM.
- **Identity & Access:**
  - Google Workspace & Microsoft Entra ID SSO (OIDC/SAML) on Enterprise plans.
  - Strict RBAC (`Owner`, `Admin`, `Analyst`, `Viewer`) + scoped, revocable API keys.
  - Immutable `audit_logs` for every OAuth connect, rule change, PR generation, and user role update.
- **Crawler Sandboxing:**
  - Playwright Chromium workers run in isolated, ephemeral containers with `--no-sandbox`, blocked private IP ranges (SSRF protection against `127.0.0.1`, `169.254.169.254`, `10.0.0.0/8`), per-page 15s timeouts, and memory caps.
- **Webhook Security:**
  - All outbound webhooks (Slack, CI/CD, LocalApex bridge) signed with `X-SignalStack-Signature` (HMAC-SHA256 + timestamp replay window).

---

## 2. SLAs, Rate Limits & Cost Guardrails
- **GSC Quota Guard:** Never exceed 80% of Google's 2,000/day/property URL Inspection limit on automated runs, reserving 20% for on-demand user inspections and post-deploy verification.
- **Playwright Budget Guard:** Stage B headless rendering is restricted by plan (e.g., max 250 URLs/crawl on Pro, 1,500 on Agency, custom on Enterprise) so variable COGS stays within ₹55–₹125/site/month (SMB) and ₹250–₹500/site/month (50K+ URLs).
- **Alert Latency SLA:** Critical deploy regressions (`robots.txt` 4xx/5xx, `noindex` on homepage/money pages) alert within **5 minutes** of webhook/CI trigger.

---

## 3. 12-Week Enterprise Launch Roadmap

### Phase 1: Internal MVP (Weeks 1–3)
- Stand up PostgreSQL + Redis/BullMQ + Node/FastAPI control plane.
- Implement Google OAuth, GSC Search Analytics/URL Inspection/Sitemaps sync, Stage A HTTP crawler, Stage B Playwright diff worker, and GA4 Data API join.
- Battle-test on `mavericinfotech.in` + 5–10 Maveric client sites.

### Phase 2: Diagnostic Engine & Alerts (Weeks 4–6)
- Implement all 6 deterministic root-cause classifiers (`SPAM_HANGOVER`, `JS_RENDER_GAP`, `THIN_CONTENT`, `STRIKING_DISTANCE`, `INTERNAL_LINK_LEAK`, `SUBDOMAIN_DRAG`).
- Add Slack/Email anomaly alerts, IndexNow auto-ping, and AI crawler (`OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`) + `llms.txt` checks.

### Phase 3: Enterprise & Commercial Launch (Weeks 7–12)
- Multi-tenant RBAC, audit logs, Razorpay/Stripe billing, and white-label PDF reporting.
- Ship GitHub App (`/v1/ci/verify` PR gate) and **LocalApex REST/Webhook API bridge**.
- Launch Beta with 10 agency/SaaS design partners, refine margins, and open Enterprise GA (`₹2,499` / `₹8,499` / `₹34,999+`).
