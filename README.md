# SignalStack Phase 1 MVP

Standalone Enterprise Technical SEO, Search Console Intelligence & AI-Search Visibility engine.

## Quick Start

```bash
cd signalstack
npm install
npx playwright install chromium   # only needed for --render / Stage B dual-pass diffs
npm run dev
```

## CLI Quick Audit (No DB Required)
```bash
node src/cli.js https://mavericinfotech.in/
node src/cli.js https://mavericinfotech.in/services/web-development --render
```

## API Endpoints
- `GET /health`
- `POST /v1/public/check` (`{ "url": "https://mavericinfotech.in/" }`)
- `POST /v1/audit/dual-pass` (`{ "url": "https://mavericinfotech.in/" }`)
- `POST /v1/properties` (requires `DATABASE_URL` + `sql/001_init.sql`)
- `GET /v1/integrations/localapex/health`
