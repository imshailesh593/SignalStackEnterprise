# SignalStack — Enterprise Documentation Suite

**SignalStack** is Maveric InfoTech's standalone Enterprise Technical SEO, Search Console Intelligence & AI-Search Visibility platform, designed to operate independently from **LocalApex** while connecting via a lightweight REST/Webhook API.

## Document Index

1. [01-PRODUCT-OUTLINE-AND-PRD.md](01-PRODUCT-OUTLINE-AND-PRD.md) — Product vision, ICPs, 14 core feature modules, INR packaging (`₹2,499` / `₹8,499` / `₹34,999+`), unit economics, and LocalApex separation strategy.
2. [02-SYSTEM-DESIGN-AND-ARCHITECTURE.md](02-SYSTEM-DESIGN-AND-ARCHITECTURE.md) — Multi-tenant control plane, AES-256 token vault, quota-aware scheduler, two-stage HTTP + Playwright crawler, time-series warehouse, and 6-rule diagnostic engine.
3. [03-PROJECT-FLOWCHARTS.md](03-PROJECT-FLOWCHARTS.md) — Mermaid architecture, onboarding sequence, quota-aware crawl pipeline, CI/CD SEO gate, and SignalStack ↔ LocalApex API bridge diagrams.
4. [04-DATABASE-SCHEMA-AND-API-SPEC.md](04-DATABASE-SCHEMA-AND-API-SPEC.md) — Partitioned PostgreSQL DDL (`tenants`, `properties`, `urls`, `url_snapshots`, `page_metrics_daily`, `diagnostics`, `audit_logs`) and `/v1` REST API endpoints.
5. [05-ENTERPRISE-LAUNCH-AND-SECURITY-RUNBOOK.md](05-ENTERPRISE-LAUNCH-AND-SECURITY-RUNBOOK.md) — Enterprise security controls (SSO, RBAC, SSRF sandboxing), cost/quota guardrails, SLAs, and 12-week launch roadmap.
