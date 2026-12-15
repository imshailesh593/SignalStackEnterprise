import { requireAuth, requireRole } from '../utils/auth.js'
import { requirePool, listPropertiesByTenant, getPropertyById, logAudit } from '../db/repositories.js'
import { enqueueJob } from '../queue/jobQueue.js'

export async function propertyRoutes(app) {
  app.get('/v1/properties', { preHandler: [requireAuth] }, async (req) => {
    const properties = await listPropertiesByTenant(req.user.tenantId)
    return { properties }
  })

  app.post('/v1/properties', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const pool = requirePool()
    const { gscSiteUrl, canonicalOrigin, ga4PropertyId = null } = req.body || {}
    if (!gscSiteUrl || !canonicalOrigin) {
      return reply.code(400).send({ error: 'gscSiteUrl and canonicalOrigin are required' })
    }
    const res = await pool.query(
      'INSERT INTO properties (tenant_id, gsc_site_url, canonical_origin, ga4_property_id) VALUES ($1,$2,$3,$4) RETURNING *',
      [req.user.tenantId, gscSiteUrl, canonicalOrigin, ga4PropertyId],
    )
    await logAudit({
      tenantId: req.user.tenantId,
      actorId: req.user.sub,
      action: 'property.created',
      targetType: 'property',
      targetId: res.rows[0].id,
    })
    return reply.code(201).send(res.rows[0])
  })

  app.post('/v1/properties/:id/sync', { preHandler: [requireAuth, requireRole(['owner', 'admin', 'analyst'])] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const job = await enqueueJob('property.sync', {
      property,
      withPlaywright: Boolean(req.body?.withPlaywright),
    })
    return reply.code(202).send(job)
  })

  app.get('/v1/properties/:id/health', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = requirePool()
    const [urlCounts, diagCounts] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total FROM urls WHERE property_id = $1', [property.id]),
      pool.query(
        "SELECT severity, COUNT(*)::int AS cnt FROM diagnostics WHERE property_id = $1 AND status = 'open' GROUP BY severity",
        [property.id],
      ),
    ])
    const openBySeverity = Object.fromEntries(diagCounts.rows.map((r) => [r.severity, r.cnt]))
    const penalty = (openBySeverity.critical || 0) * 20 + (openBySeverity.high || 0) * 10 + (openBySeverity.medium || 0) * 5
    return {
      propertyId: property.id,
      gscSiteUrl: property.gsc_site_url,
      healthScore: Math.max(0, 100 - penalty),
      trackedUrls: urlCounts.rows[0].total,
      openDiagnosticsBySeverity: openBySeverity,
    }
  })

  app.get('/v1/properties/:id/urls', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = requirePool()
    const res = await pool.query(
      `SELECT u.*, s.http_status, s.coverage_state, s.raw_word_count, s.rendered_word_count, s.schema_types, s.captured_at
       FROM urls u
       LEFT JOIN LATERAL (
         SELECT * FROM url_snapshots WHERE url_id = u.id ORDER BY captured_at DESC LIMIT 1
       ) s ON true
       WHERE u.property_id = $1
       ORDER BY u.tier ASC, u.url ASC
       LIMIT 200`,
      [property.id],
    )
    return { urls: res.rows }
  })

  app.get('/v1/properties/:id/diagnostics', { preHandler: [requireAuth] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = requirePool()
    const res = await pool.query('SELECT * FROM diagnostics WHERE property_id = $1 ORDER BY detected_at DESC', [property.id])
    return { diagnostics: res.rows }
  })

  app.post('/v1/properties/:id/remediations/:diagId/pr', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const property = await getPropertyById(req.params.id, req.user.tenantId)
    if (!property) return reply.code(404).send({ error: 'Property not found' })
    const pool = requirePool()
    const res = await pool.query('SELECT * FROM diagnostics WHERE id = $1 AND property_id = $2', [req.params.diagId, property.id])
    if (!res.rows[0]) return reply.code(404).send({ error: 'Diagnostic not found' })
    return {
      diagnosticId: res.rows[0].id,
      ruleCode: res.rows[0].rule_code,
      patch: res.rows[0].remediation_patch,
      status: 'patch_ready',
    }
  })
}
