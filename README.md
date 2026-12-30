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

## Site audit and Search Console

Full report for any website, no database or login needed:

```bash
node src/cli.js https://example.com/ --site        # add --all to list every affected page
```

With the database set up, **Run Sync** on a property audits the whole sitemap and saves the score and issues.
Every property is also synced once a day by the running server (`SYNC_HOUR_UTC`, default 1), or with `npm run daily`.

For clicks, search terms and index status:

1. In Google Cloud, create a service account, enable the Search Console API and download its JSON key.
2. In Search Console, add the service account's email address as a user of each property.
3. Set `GSC_SERVICE_ACCOUNT_PATH` in `.env` to the key file. Never commit the key.

Run `npm run migrate` after pulling: it adds the new tables.
