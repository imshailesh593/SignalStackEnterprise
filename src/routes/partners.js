import { requireAuth, requireRole } from '../utils/auth.js'
import { getPool } from '../db.js'

export async function partnerRoutes(app) {
  app.get('/v1/partners/referrals', { preHandler: [requireAuth] }, async (req) => {
    const pool = getPool()
    if (!pool) return { referrals: [], revSharePct: 20 }
    const res = await pool.query(
      `SELECT pr.id, pr.rev_share_pct, pr.created_at, t.name AS referred_tenant_name, t.plan
       FROM partner_referrals pr
       JOIN tenants t ON t.id = pr.referred_tenant_id
       WHERE pr.partner_tenant_id = $1
       ORDER BY pr.created_at DESC`,
      [req.user.tenantId],
    )
    return { referrals: res.rows, revSharePct: 20 }
  })

  app.post('/v1/partners/referrals', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const pool = getPool()
    if (!pool) return reply.code(503).send({ error: 'Database not configured' })
    const { referredTenantId } = req.body || {}
    if (!referredTenantId) return reply.code(400).send({ error: 'referredTenantId is required' })
    const res = await pool.query(
      'INSERT INTO partner_referrals (partner_tenant_id, referred_tenant_id, rev_share_pct) VALUES ($1, $2, 20.00) RETURNING *',
      [req.user.tenantId, referredTenantId],
    )
    return reply.code(201).send(res.rows[0])
  })
}
