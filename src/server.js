import Fastify from 'fastify'
import { runQuickPublicCheck } from './crawler/httpScanner.js'
import { runDualPassDiff } from './crawler/renderDiff.js'
import { runDiagnostics } from './rules/diagnosticEngine.js'
import { scanSubdomains } from './services/dnsScanner.js'
import { buildHealthSummary } from './services/localApexBridge.js'
import { verifyWebhook } from './utils/crypto.js'
import { getPool } from './db.js'

const app = Fastify({ logger: true })

app.get('/health', async () => ({
  status: 'ok',
  service: 'signalstack',
  dbConfigured: Boolean(process.env.DATABASE_URL),
}))

// Public 15-second free audit wedge (/v1/public/check)
app.post('/v1/public/check', async (req, reply) => {
  const { url } = req.body || {}
  if (!url) return reply.code(400).send({ error: 'url is required' })
  try {
    const result = await runQuickPublicCheck(url)
    const diagnostics = runDiagnostics({ quickCheck: result })
    return { ...result, diagnostics }
  } catch (err) {
    return reply.code(400).send({ error: err.message })
  }
})

// Stage A HTTP + Stage B Playwright Dual-Pass Render Diff + Diagnostics
app.post('/v1/audit/dual-pass', async (req, reply) => {
  const { url } = req.body || {}
  if (!url) return reply.code(400).send({ error: 'url is required' })
  try {
    const [quickCheck, dualPass] = await Promise.all([
      runQuickPublicCheck(url),
      runDualPassDiff(url),
    ])
    const diagnostics = runDiagnostics({ quickCheck, dualPass })
    return { url, score: quickCheck.score, quickCheck, dualPass, diagnostics }
  } catch (err) {
    return reply.code(400).send({ error: err.message })
  }
})

// CI/CD Pre-Deploy SEO Gate (/v1/ci/verify)
app.post('/v1/ci/verify', async (req, reply) => {
  const { urls = [] } = req.body || {}
  if (!Array.isArray(urls) || urls.length === 0) {
    return reply.code(400).send({ error: 'urls array is required' })
  }
  const results = []
  let failed = false
  for (const url of urls.slice(0, 10)) {
    const check = await runQuickPublicCheck(url)
    const diagnostics = runDiagnostics({ quickCheck: check })
    const hasCritical = diagnostics.some((d) => d.severity === 'critical')
    if (hasCritical) failed = true
    results.push({ url, score: check.score, diagnostics })
  }
  return reply.code(failed ? 422 : 200).send({ passed: !failed, results })
})

// Subdomain & DNS health scan
app.get('/v1/subdomains/scan', async (req, reply) => {
  const { domain } = req.query
  if (!domain) return reply.code(400).send({ error: 'domain query param is required' })
  const subdomains = await scanSubdomains(domain)
  return { domain, subdomains }
})

// CMS Plugin Sync endpoint (WordPress / Shopify / Laravel)
app.get('/v1/cms-plugin/sync', async (req) => ({
  domain: req.query.domain || null,
  rules: {
    goneParams: ['n', 'p', 'i', 'k'],
    indexNowEnabled: true,
    llmsTxtPath: '/llms.txt',
  },
}))

// Register a property (requires PostgreSQL DATABASE_URL)
app.post('/v1/properties', async (req, reply) => {
  const pool = getPool()
  if (!pool) return reply.code(503).send({ error: 'DATABASE_URL not configured' })
  const { tenantName = 'Default Tenant', gscSiteUrl, canonicalOrigin, ga4PropertyId = null } = req.body || {}
  if (!gscSiteUrl || !canonicalOrigin) return reply.code(400).send({ error: 'gscSiteUrl and canonicalOrigin are required' })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const t = await client.query('INSERT INTO tenants (name) VALUES ($1) RETURNING id', [tenantName])
    const p = await client.query(
      'INSERT INTO properties (tenant_id, gsc_site_url, canonical_origin, ga4_property_id) VALUES ($1,$2,$3,$4) RETURNING *',
      [t.rows[0].id, gscSiteUrl, canonicalOrigin, ga4PropertyId],
    )
    await client.query('COMMIT')
    return reply.code(201).send(p.rows[0])
  } catch (err) {
    await client.query('ROLLBACK')
    return reply.code(500).send({ error: err.message })
  } finally {
    client.release()
  }
})

// LocalApex API bridge health summary + signed webhook receiver
app.get('/v1/integrations/localapex/health', async (req) => {
  const domain = req.query.domain || 'example.com'
  return buildHealthSummary({ domain, score: 100, openDiagnostics: [] })
})

app.post('/v1/webhooks/localapex', async (req, reply) => {
  const secret = process.env.LOCALAPEX_HMAC_SECRET || ''
  const sig = req.headers['x-signalstack-signature']
  if (secret && !verifyWebhook(req.body || {}, sig, secret)) {
    return reply.code(401).send({ error: 'Invalid HMAC signature' })
  }
  return { received: true, event: req.body?.event || 'unknown' }
})

const port = Number(process.env.PORT || 4040)
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err)
  process.exit(1)
})
