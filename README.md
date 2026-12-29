<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/banner-night.svg">
  <img src=".github/banner-day.svg" width="100%" alt="SignalStack. Sees a page the way crawlers do.">
</picture>

# SignalStack

**A technical SEO auditor that sees a page the way search engines and AI crawlers do.** It fetches a page as raw HTML, renders it in a real browser, compares the two, and explains what is wrong.

> **Status:** early version (0.1.0), under active development.

## What it does

- **Quick check:** scores a page and tests its robots file, `llms.txt` and response to crawlers.
- **Raw vs rendered comparison:** finds content that only appears after JavaScript runs.
- **AI crawler access:** checks whether OpenAI's and Anthropic's bots are being blocked.
- **Search Console and GA4:** brings in search and landing-page data through Google sign-in.
- **Monitoring:** competitors, content decay, sitemaps, subdomains and digests.
- **Fixes:** diagnostics with suggested remediations, IndexNow and exports.
- **Accounts:** roles, plans, credits and partner referrals.

## Try it in a minute

You need Node.js 22 or newer. The command-line check needs no database.

```bash
git clone https://github.com/imshailesh593/SignalStackEnterprise.git
cd SignalStackEnterprise
npm install
npm run check -- https://example.com/
```

To include the browser comparison:

```bash
npx playwright install chromium
npm run check -- https://example.com/ --render
```

## Run the full app

The full app also needs PostgreSQL with pgvector, and Redis.

```bash
cp .env.example .env     # add database, Redis and Google details
npm run migrate
npm --prefix web install
npm run build:web
npm run dev
```

For a server, see [deploy/DEPLOYMENT.md](deploy/DEPLOYMENT.md).

> **Before deploying:** set your own `POSTGRES_PASSWORD`, `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY`. Do not rely on the defaults in the Compose file.

## API

| Request | What it does |
| :-- | :-- |
| `GET /health` | Service status |
| `POST /v1/public/check` | Quick check of one URL |
| `POST /v1/audit/dual-pass` | Raw vs rendered comparison |
| `GET /v1/subdomains/scan` | Subdomain scan |
| `POST /v1/auth/register`, `/v1/auth/login` | Accounts |
| `/v1/properties/...` | Sites, sync, health, diagnostics and exports (sign-in required) |

```bash
curl -X POST http://localhost:4040/v1/public/check \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/"}'
```

## Test

```bash
npm test
npm run lint
```

## Built with

Node.js, Fastify, PostgreSQL with pgvector, Redis, BullMQ, Playwright, React, Vite and Tailwind CSS.

---

Built by [Maveric InfoTech](https://mavericinfotech.in).
