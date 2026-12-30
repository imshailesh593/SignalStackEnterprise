import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import { runQuickPublicCheck } from './crawler/httpScanner.js'
import { runDualPassDiff } from './crawler/renderDiff.js'
import { runDiagnostics } from './rules/diagnosticEngine.js'
import { scanSubdomains } from './services/dnsScanner.js'
import { buildHealthSummary } from './services/localApexBridge.js'
import { syncPropertyPipeline } from './services/syncService.js'
import { initJobQueue } from './queue/jobQueue.js'
import { scheduleDaily } from './daily.js'
import { authRoutes } from './routes/auth.js'
import { propertyRoutes } from './routes/properties.js'
import { billingRoutes } from './routes/billing.js'
import { intelligenceRoutes } from './routes/intelligence.js'
import { partnerRoutes } from './routes/partners.js'
import { verifyWebhook } from './utils/crypto.js'

const app = Fastify({ logger: true })

initJobQueue({
  'property.sync': async ({ property, withPlaywright }) => syncPropertyPipeline(property, { withPlaywright }),
})

app.get('/health', async () => ({
  status: 'ok',
  service: 'signalstack',
  domain: process.env.APP_DOMAIN || 'signalstack.mavericinfotech.in',
  webBuilt: existsSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist', 'index.html')),
  dbConfigured: Boolean(process.env.DATABASE_URL),
  redisConfigured: Boolean(process.env.REDIS_URL),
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

await app.register(authRoutes)
await app.register(propertyRoutes)
await app.register(billingRoutes)
await app.register(intelligenceRoutes)
await app.register(partnerRoutes)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const webDistDir = path.resolve(__dirname, '..', 'web', 'dist')
const webIndexHtml = path.join(webDistDir, 'index.html')

if (existsSync(webIndexHtml)) {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json; charset=utf-8',
    '.ico': 'image/x-icon',
  }

  app.get('/assets/*', async (request, reply) => {
    const relPath = request.url.split('?')[0].replace(/^\/+/, '')
    const fullPath = path.resolve(webDistDir, relPath)
    if (!fullPath.startsWith(webDistDir) || !existsSync(fullPath) || !statSync(fullPath).isFile()) {
      return reply.code(404).send({ error: 'Asset not found' })
    }
    const ext = path.extname(fullPath)
    return reply
      .type(mimeTypes[ext] || 'application/octet-stream')
      .send(readFileSync(fullPath))
  })

  app.setNotFoundHandler(async (request, reply) => {
    if (request.method === 'GET' && !request.url.startsWith('/v1/') && !request.url.startsWith('/health')) {
      return reply.type('text/html; charset=utf-8').send(readFileSync(webIndexHtml))
    }
    return reply.code(404).send({ error: 'Not found' })
  })
}

const port = Number(process.env.PORT || 4040)
app.listen({ port, host: '0.0.0.0' }).then(() => {
  if (process.env.DATABASE_URL) scheduleDaily((m) => app.log.info(m))
}).catch((err) => {
  app.log.error(err)
  process.exit(1)
})
