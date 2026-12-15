import { requireAuth, requireRole } from '../utils/auth.js'
import { verifyWebhook } from '../utils/crypto.js'
import {
  PLANS,
  ADDON_PACKS,
  createCheckoutSession,
  getTenantBillingSummary,
  topupAddonCredits,
  verifyRazorpaySignature,
} from '../services/billingService.js'
import { getPool } from '../db.js'

export async function billingRoutes(app) {
  app.get('/v1/billing/plans', async () => ({
    plans: PLANS,
    addonPacks: ADDON_PACKS,
    currencies: ['INR', 'USD'],
  }))

  app.get('/v1/billing/subscription', { preHandler: [requireAuth] }, async (req) => {
    return getTenantBillingSummary(req.user.tenantId)
  })

  app.post('/v1/billing/checkout', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const { planId, provider = 'razorpay', currency = 'INR', customDomain = null } = req.body || {}
    if (!planId) return reply.code(400).send({ error: 'planId is required' })
    try {
      const session = await createCheckoutSession({
        tenantId: req.user.tenantId,
        planId,
        provider,
        currency,
        customDomain,
      })
      return reply.code(201).send(session)
    } catch (err) {
      return reply.code(400).send({ error: err.message })
    }
  })

  app.post('/v1/billing/credits/topup', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const { packId } = req.body || {}
    if (!packId) return reply.code(400).send({ error: 'packId is required' })
    try {
      const result = await topupAddonCredits({ tenantId: req.user.tenantId, packId })
      return reply.code(201).send(result)
    } catch (err) {
      return reply.code(400).send({ error: err.message })
    }
  })

  app.post('/v1/billing/webhook/razorpay', async (req, reply) => {
    const sig = req.headers['x-razorpay-signature']
    if (!verifyRazorpaySignature(req.body, sig)) {
      return reply.code(401).send({ error: 'Invalid Razorpay signature' })
    }
    const event = req.body?.event || 'unknown'
    const subId = req.body?.payload?.subscription?.entity?.id
    const pool = getPool()
    if (pool && subId && event === 'subscription.activated') {
      await pool.query("UPDATE subscriptions SET status = 'active' WHERE external_sub_id = $1", [subId])
    }
    return { accepted: true, provider: 'razorpay', event }
  })

  app.post('/v1/billing/webhook/stripe', async (req, reply) => {
    const sig = req.headers['stripe-signature']
    const secret = process.env.STRIPE_WEBHOOK_SECRET || ''
    if (!verifyWebhook(req.body, sig, secret)) {
      return reply.code(401).send({ error: 'Invalid Stripe signature' })
    }
    return { accepted: true, provider: 'stripe', event: req.body?.type || 'unknown' }
  })
}
