# SignalStack — Product Outline & Enterprise PRD

**Product Name:** SignalStack  
**Category:** Enterprise Technical SEO, Search Console Intelligence & AI-Search Visibility Platform  
**Ecosystem Relationship:** Standalone SaaS product by Maveric InfoTech, connected lightly via REST/Webhook API to **LocalApex** (Local SEO / GBP / Reviews).

---

## 1. Executive Summary & Core Thesis
Traditional SEO suites (Semrush, Ahrefs, Screaming Frog) crawl *their own* view of a website—not **Google's actual index, JavaScript rendering queue, crawl-budget allocation, or spam-hangover state**.

**SignalStack** fuses five ground-truth signal layers—**Google Search Console APIs**, a **Dual-Pass (HTTP + Headless Chromium) Crawler**, **Core Web Vitals (CrUX/PSI)**, **Cross-Engine & AI Crawler Telemetry (Bing/IndexNow/`llms.txt`)**, and **GA4 Conversion Attribution**—into one deterministic diagnostic and auto-remediation platform.

Instead of handing teams a 500-row CSV of "warnings," SignalStack identifies **what is actually happening** and outputs **ready-to-deploy fixes** (`.htaccess`/Cloudflare `410 Gone` rules, `FAQPage` JSON-LD, `llms.txt`, and GitHub PRs).

---

## 2. Target Customer Profiles (ICPs)

| Segment | Pain Point | Why SignalStack Wins |
|---|---|---|
| **SEO & Digital Agencies** (20–500 client sites) | Silent client deploys break `robots.txt` or inject `noindex`; manual GSC checks across 50+ accounts don't scale. | Multi-tenant portfolio view, instant Slack/WhatsApp/Email anomaly alerts, white-label PDFs. |
| **SaaS & Engineering Teams** (React, Next.js, Vite, Vue) | Pages stuck in `Discovered - currently not indexed` because Googlebot sees empty `<div id="root"></div>` shells. | Dual-pass Raw HTTP vs. Rendered DOM diff + CI/CD PR checks before bad code ships. |
| **Post-Hack & Large E-Commerce Sites** (10K–1M+ URLs) | Legacy spam query params (`?n=`, `?p=`, `?i=`, `?k=`) or faceted URLs burn 90%+ of crawl budget on `Refresh` crawls. | Automated parameter-trap detection + `410 Gone` rule generator + GSC quota-aware sampling. |

---

## 3. Core Feature Modules (14 Capabilities)

1. **GSC Index & Coverage Tracker:** Daily URL Inspection tracking with historical per-URL state diffs.
2. **Quota-Aware Priority Scheduler:** Allocates GSC's 2,000 inspections/day/property cap across Tier 1 (money pages daily), Tier 2 (blog weekly), and Tier 3 (statistical sampling).
3. **Striking-Distance & CTR Optimizer:** Surfaces positions 4–15 with high impressions/low CTR and keyword cannibalization.
4. **Dual-Pass Crawler (Raw HTTP vs. Rendered DOM):** Diffs word count, `<h1>`, `<title>`, canonicals, `noindex`, and JSON-LD between raw HTML and Playwright Chromium.
5. **Spam-Hangover & Parameter Trap Detector:** Flags `301` redirect chains, soft 404s, and query-param traps draining crawl budget.
6. **Schema & Rich Results Validator:** Validates `Organization`, `LocalBusiness`, `Service`, `Product`, `Article`, `FAQPage`, `BreadcrumbList`, and `AggregateRating` against visible content.
7. **Internal Link Graph & Authority Flow:** Maps orphan pages, click depth, and blog-to-money-page internal linking gaps.
8. **Core Web Vitals Monitor:** Joins real-user CrUX field metrics (LCP, INP, CLS) with Lighthouse lab diagnostics.
9. **AI Crawler & `llms.txt` Auditor:** Tests `OAI-SearchBot`, `ClaudeBot`, and `PerplexityBot` access, checks WAF/Cloudflare blocks, and validates `/llms.txt` parity against `sitemap.xml`.
10. **Bing Webmaster + IndexNow Auto-Ping:** Monitors Bing indexation and pushes instant URL updates on every deploy.
11. **DNS & Subdomain Health Scanner:** Detects retired/broken subdomains (`NXDOMAIN`, `403`, missing `robots.txt`) hurting `sc-domain:` properties.
12. **GA4 Lead & Revenue Join:** Joins GSC organic clicks/impressions with GA4 Key Events (`generate_lead`, `contact_click`, `purchase`) per landing page.
13. **CI/CD & Deploy Anomaly Alerts:** Real-time alerts when staging/production deploys introduce SEO regressions.
14. **Auto-Remediation Generator:** Outputs `.htaccess`/Cloudflare rules, JSON-LD patches, and automated GitHub PRs.

---

## 4. Payment Plans, Packaging & Unit Economics (End User & Enterprise)

### A. End-User Plans (Solo Founders, SaaS Teams & Direct Site Owners)

| Plan | Monthly (INR / USD) | Annual (2 Months Free) | Included Scope | Est. Variable COGS | Target Margin |
|---|---:|---:|---|---:|---:|
| **Free Audit (`/check`)** | **₹0** | ₹0 | 15-sec HTTP + `robots.txt` + `llms.txt` + AI-bot + Schema check (0–100 score) | ~₹0.50 / scan | Acquisition wedge |
| **Starter (End User)** | **₹999** / $15 | ₹9,990 / $150 | 1 site, 1 seat, 500 URL inspections/day, 2.5K HTTP crawl, 50 Playwright pages/mo, GA4 join, Monday ROI Digest | ₹45 – ₹90 | **~91% – 95%** |
| **Pro / Growth** | **₹2,499** / $29 | ₹24,990 / $290 | Up to 3 sites, 3 seats, 1.5K inspections/day/site, 15K HTTP crawl, 250 Playwright pages/wk, IndexNow, `410`/JSON-LD patches, Slack alerts, 3 AI competitors | ₹165 – ₹375 | **~85% – 93%** |

### B. Agency & Enterprise Plans (Multi-Client & High-Scale Organizations)

| Plan | Monthly (INR / USD) | Annual (2 Months Free) | Included Scope | Est. Variable COGS | Target Margin |
|---|---:|---:|---|---:|---:|
| **Agency (White-Label)** | **₹8,499** / $99 | ₹84,990 / $990 | Up to 25 sites, 10 team seats + unlimited client viewers, custom domain (`seo.agency.com`), scheduled PDFs, CI/CD GitHub PR gate, CMS plugins, LocalApex bridge, 20% rev-share | ₹1,375 – ₹3,125 | **~63% – 84%** |
| **Enterprise** | **₹34,999+** / $399+ | Custom annual contract | 100+ sites or 100K–1M+ URL sampling, dedicated Playwright pool, SSO (OIDC/SAML) + RBAC + audit logs, BI connectors (Looker/BigQuery), Cloudflare edge rules, 99.9% SLA | ₹5,500 – ₹10,500 | **~70% – 84%** |

### C. Metered Add-On Packs (One-Time Top-Ups)
- **Playwright Deep-Crawl Pack (+5,000 rendered pages):** ₹999
- **Migration / Post-Hack Inspection Boost (+25,000 queued inspections):** ₹1,499
- **AI Content & Schema Credits (100 briefs / JSON-LD patches):** ₹499
- **Additional Property Slot:** ₹499/mo (End User) or ₹299/mo (Agency)

### D. Unit Economics Breakdown (INR)

#### 1. External API Costs
- **GSC API (Analytics, URL Inspection, Sitemaps):** ₹0 (2,000 inspections/day/property free)
- **GA4 Data API, CrUX API, PageSpeed Insights API, Bing & IndexNow:** ₹0
- **Optional LLM API (Gemini Flash / GPT-4o-mini for AI briefs/FAQs):** ₹5 – ₹18 / site / month
- **Optional Backlink API (DataForSEO, monthly/on-demand):** ₹45 – ₹170 / site / month

#### 2. Fixed Base Infrastructure (~50–150 Active Sites)
| Component | Est. Monthly Spend (INR) |
|---|---:|
| API + Scheduler + Queue Server (4 vCPU / 8 GB RAM VPS) | ₹2,100 – ₹3,800 |
| PostgreSQL (Time-Series) + Redis + Automated Backups | ₹1,300 – ₹2,500 |
| Playwright / Chromium Worker Pool (burstable 2–4 vCPU) | ₹1,700 – ₹3,400 |
| Object Storage, Monitoring & Transactional Email | ₹850 – ₹1,300 |
| **Total Fixed Base Infrastructure** | **~₹6,000 – ₹11,000 / month** |

#### 3. Variable COGS per Monitored Site / Month
- **Standard SMB Site:** **~₹55 – ₹125 / site / month** *(Compute ₹35–₹75, DB storage/bandwidth ₹12–₹25, Optional LLM ₹8–₹25)*
- **Large Enterprise Site (50K+ URLs):** **~₹250 – ₹500 / site / month**

#### 4. Billing Mechanics, Break-Even & Margin Guardrails
- **14-Day Reverse Trial:** New signups experience full Pro/Agency capabilities for 14 days (no card required), then convert or downgrade cleanly.
- **Dual Gateways:** **Razorpay Subscriptions** (UPI AutoPay, NetBanking, Cards, automated 18% GST invoicing in India) + **Stripe** (USD/EUR global billing).
- **Break-Even:** At ~₹8,500/month fixed infrastructure, **9 Starter customers (₹999)**, **4 Pro customers (₹2,499)**, or **2 Agency customers (₹8,499)** covers 100% of server costs.
- **Margin Guardrail:** Keep gross margins at **63%–95%** by running cheap **Raw HTTP (`undici`) across all URLs** and restricting **Playwright Chromium** to distinct templates, top money pages, and sampled unindexed URLs.

---

## 5. SignalStack ↔ LocalApex Separation & API Strategy
- **Separate UIs & Target Buyers:** LocalApex remains simple and SMB-focused (GBP, reviews, citations); SignalStack serves technical SEOs, agencies, and enterprises.
- **API Bridge:**
  - *SignalStack → LocalApex:* When SignalStack flags missing `LocalBusiness` / `AggregateRating` schema or local citation gaps, it offers a 1-click LocalApex sync/onboarding CTA.
  - *LocalApex → SignalStack:* LocalApex can display a read-only **"Website Technical Health Score"** badge via SignalStack's API for agency accounts.

---

## 6. SaaS Growth, Monetization & Ecosystem Modules

### A. Revenue Expanders (Increase ARPU)
- **Metered Add-On Packs:** On-demand Playwright deep-crawl packs, extra URL Inspection batches, and AI content/schema generation credits (`₹499 – ₹2,499` top-ups) for site migrations and post-hack cleanups.
- **White-Label Custom Domain Add-On:** Agencies pay `₹1,500 – ₹2,500/month` to host client portals on their own domain (`seo.agencyname.com`) with custom branding and scheduled client PDFs.

### B. Retention & Stickiness Features (Cut Churn)
- **Competitor & AI Share-of-Voice Tracking:** Track 3–5 competitors' schema changes, rankings, and citation frequency across ChatGPT, Perplexity, and Google AI Overviews.
- **Automated Content Decay Alerts:** Flag pages losing organic clicks over 30–60 days and auto-generate exact title, `FAQPage`, and internal-link refresh briefs.
- **BI Connectors (Looker Studio / Power BI / BigQuery):** Direct export feeds into executive BI dashboards to lock in enterprise workflows.
- **Monday Morning "ROI Digest" Email:** Automated 3-line weekly summary (*"Issues caught: 3 · Newly indexed: +14 · Organic leads in GA4: 22"*) proving ROI automatically.

### C. Self-Serve Acquisition Flywheel (Free Wedge)
- **Public Free Audit Tool (`/check`):** Any visitor enters a URL → SignalStack runs a 15-second HTTP + `robots.txt` + `llms.txt` + AI-bot + Schema check → displays a 0–100 score and gates the full JS-render diff + GSC ground-truth sync behind a 14-day free trial signup.

### D. Zero-Code CMS Plugins (1-Click Installs)
- **WordPress, Shopify & Laravel/Filament Packages:** Lightweight plugins/packages that sync `410 Gone` rules, `llms.txt`, `FAQPage` JSON-LD, and IndexNow pings directly from SignalStack's dashboard without manual `.htaccess` or `robots.txt` edits.

### E. SaaS Billing & Partner Engine
- **Razorpay + Stripe Dual Billing:** Native GST-compliant INR invoicing for Indian agencies/enterprises alongside USD/EUR global billing, paired with a **14-day reverse trial**.
- **Agency Partner Rev-Share:** **20% recurring commission** for agencies onboarding clients onto SignalStack (plus the light API bridge to **LocalApex** for local SMB clients).

