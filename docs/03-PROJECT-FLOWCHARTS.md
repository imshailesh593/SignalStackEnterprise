# SignalStack — Project Flowcharts & Sequence Diagrams

## 1. End-to-End Platform Architecture

```mermaid
flowchart TD
    U[Enterprise / Agency User] --> GW[API Gateway & RBAC / SSO]
    GW --> DB[(PostgreSQL + TimescaleDB)]
    GW --> Q[Redis / BullMQ Priority Scheduler]

    Q --> W1[GSC & GA4 API Workers]
    Q --> W2[Stage A: Fast HTTP Crawler]
    Q --> W3[Stage B: Playwright Render Pool]
    Q --> W4[DNS, CrUX & AI Bot Workers]

    W1 --> EXT1[Google Search Console / GA4 / Bing]
    W2 --> TARGET[Target Website & Subdomains]
    W3 --> TARGET
    W4 --> TARGET

    W1 --> RE[Root-Cause Diagnostic Engine]
    W2 --> RE
    W3 --> RE
    W4 --> RE

    RE --> DB
    RE --> ALERTS[Slack / Teams / Email Anomaly Alerts]
    RE --> REM[Auto-Remediation: 410 Rules / JSON-LD / GitHub PR]
    RE <--> LA[LocalApex API Bridge]
```

---

## 2. User Onboarding & Baseline Sync

```mermaid
sequenceDiagram
    actor User
    participant App as SignalStack UI/API
    participant Vault as Token Vault (AES-256)
    participant Google as Google OAuth (GSC + GA4)
    participant Queue as Priority Scheduler

    User->>App: Sign up & Connect Google Account
    App->>Google: OAuth2 Consent (webmasters.readonly + analytics.readonly)
    Google-->>App: Access + Refresh Tokens
    App->>Vault: Encrypt & store Refresh Token
    App->>Google: List GSC Properties & GA4 Streams
    User->>App: Select property (e.g. sc-domain:example.com)
    App->>Queue: Enqueue Baseline Sync (Sitemap + DNS + Tier-1 Inspection + Stage A HTTP)
    Queue-->>User: Initial "What's Actually Happening" Health Report Ready
```

---

## 3. Quota-Aware Crawl & Dual-Pass Rendering Flow

```mermaid
flowchart LR
    SM[Parse Sitemap + Known URLs] --> TIER{Assign Priority Tier}
    TIER -->|Tier 1: Money Pages & New Deploys| DAILY[Daily GSC URL Inspection]
    TIER -->|Tier 2: Blog & Content| WEEKLY[Weekly Rotating Batch]
    TIER -->|Tier 3: 100K+ / Not Indexed| SAMPLE[Statistical Sampling]

    DAILY --> HTTP[Stage A: Raw HTTP Crawl]
    WEEKLY --> HTTP
    SAMPLE --> HTTP

    HTTP --> CHECK{Template / Money / Unindexed?}
    CHECK -->|Yes| PW[Stage B: Playwright Render Diff]
    CHECK -->|No| SAVE[Store Snapshot]
    PW --> DIFF[Compare Raw HTML vs Rendered DOM]
    DIFF --> SAVE
    SAVE --> RULES[Run 6 Root-Cause Classifiers]
```

---

## 4. CI/CD Pre-Deploy SEO Gate & Verification Loop

```mermaid
sequenceDiagram
    participant Dev as Developer / GitHub PR
    participant CI as SignalStack GitHub App
    participant Stage as Staging / Preview URL
    participant Prod as Production Site
    participant GSC as GSC Inspection + IndexNow

    Dev->>CI: Open Pull Request
    CI->>Stage: Crawl Changed Routes (HTTP + Playwright)
    alt Regression Detected (noindex, missing H1, broken robots.txt)
        CI-->>Dev: Fail Check + Post Exact Fix Diff
    else All SEO Checks Pass
        CI-->>Dev: Pass Check -> Merge & Deploy to Prod
        Prod->>GSC: Ping IndexNow + Enqueue Tier-1 Verification
        GSC-->>CI: Confirm 200 OK, Schema Valid & Indexing Lift (14-30d)
    end
```

---

## 5. SignalStack ↔ LocalApex API Bridge

```mermaid
sequenceDiagram
    participant SS as SignalStack Engine
    participant LA as LocalApex API
    participant Client as Agency / Client Dashboard

    SS->>SS: Detect Missing LocalBusiness Schema / Weak Citations
    SS->>LA: GET /api/v1/locations?domain=example.com (HMAC Auth)
    alt Connected in LocalApex
        LA-->>SS: Return GBP Rating, Review Count, CID & NAP
        SS-->>Client: Generate Verified AggregateRating JSON-LD Patch
    else Not Connected
        LA-->>SS: 404 Not Found
        SS-->>Client: Show "Connect LocalApex to Automate GBP & Reviews"
    end
    LA->>SS: GET /v1/properties/{id}/health-summary
    SS-->>LA: Return Technical Health Score (0-100) + Critical Alert Count
```
