import { requireAuth, requireRole } from '../utils/auth.js'
import { getPropertyById } from '../db/repositories.js'
import { getPool } from '../db.js'
import {
  scanCompetitorDomain,
  listCompetitorSnapshots,
  getPropertyContentDecay,
  buildWeeklyRoiDigest,
} from '../services/intelligenceService.js'
import { indexPropertyKnowledge, askPropertyCopilot } from '../services/ragService.js'
import { buildCmsBundle, formatUrlsCsv } from '../services/exportService.js'

export async function intelligenceRoutes(app) {
  app.get('/v1/properties/:id/competitors', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const snapshots = await listCompetitorSnapshots(property.id)
    return { snapshots }
  })

  app.post('/v1/properties/:id/competitors/scan', { preHandler: [requireAuth, requireRole(['owner', 'admin', 'analyst'])] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const { competitorDomain } = req.body || {}
    if (!competitorDomain) return reply.code(400).send({ error: 'competitorDomain is required' })
    const snapshot = await scanCompetitorDomain(property, competitorDomain)
    return reply.code(201).send(snapshot)
  })

  app.get('/v1/properties/:id/decay', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const decayingPages = await getPropertyContentDecay(property.id)
    return { decayingPages }
  })

  app.get('/v1/properties/:id/digest', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = getPool()
    let openIssues = 0
    let newlyIndexed = 0
    let organicLeads = 0
    if (pool) {
      const [diagRes, idxRes, leadRes] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS cnt FROM diagnostics WHERE property_id = $1 AND status = 'open'", [property.id]),
        pool.query("SELECT COUNT(*)::int AS cnt FROM urls WHERE property_id = $1 AND last_inspected_at >= now() - INTERVAL '7 days'", [property.id]),
        pool.query("SELECT COALESCE(SUM(ga4_key_events), 0)::int AS cnt FROM page_metrics_daily WHERE property_id = $1 AND metric_date >= CURRENT_DATE - INTERVAL '7 days'", [property.id]),
      ])
      openIssues = diagRes.rows[0]?.cnt || 0
      newlyIndexed = idxRes.rows[0]?.cnt || 0
      organicLeads = leadRes.rows[0]?.cnt || 0
    }
    const decaying = await getPropertyContentDecay(property.id)
    return buildWeeklyRoiDigest({
      gscSiteUrl: property.gsc_site_url,
      openIssues,
      newlyIndexed,
      organicLeads,
      decayingCount: decaying.length,
    })
  })

  app.post('/v1/properties/:id/rag/index', { preHandler: [requireAuth, requireRole(['owner', 'admin', 'analyst'])] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    return indexPropertyKnowledge(property.id)
  })

  app.post('/v1/properties/:id/rag/ask', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const { question } = req.body || {}
    if (!question) return reply.code(400).send({ error: 'question is required' })
    return askPropertyCopilot(property.id, question)
  })

  app.get('/v1/properties/:id/cms-bundle', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = getPool()
    let diagnostics = []
    if (pool) {
      const diagRes = await pool.query(
        "SELECT rule_code, summary FROM diagnostics WHERE property_id = $1 AND status = 'open' LIMIT 20",
        [property.id],
      )
      diagnostics = diagRes.rows
    }
    return buildCmsBundle({
      canonicalOrigin: property.canonical_origin,
      gscSiteUrl: property.gsc_site_url,
      diagnostics,
    })
  })

  app.get('/v1/properties/:id/export', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = getPool()
    let urls = []
    if (pool) {
      const res = await pool.query(
        `SELECT u.tier, u.url, s.http_status, s.coverage_state, s.raw_word_count, s.rendered_word_count, s.schema_types
         FROM urls u
         LEFT JOIN LATERAL (SELECT * FROM url_snapshots WHERE url_id = u.id ORDER BY captured_at DESC LIMIT 1) s ON true
         WHERE u.property_id = $1
         ORDER BY u.tier ASC, u.url ASC
         LIMIT 500`,
        [property.id],
      )
      urls = res.rows
    }
    if (req.query?.format === 'csv') {
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="signalstack-${property.id}.csv"`)
        .send(formatUrlsCsv(urls))
    }
    return { propertyId: property.id, gscSiteUrl: property.gsc_site_url, urls }
  })
}
