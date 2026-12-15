import crypto from 'node:crypto'
import { getPool } from '../db.js'

export const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    inrMonthly: 2999,
    usdMonthly: 39,
    maxProperties: 1,
    dailyInspectionBudget: 1000,
    trialDays: 14,
    features: ['GSC + GA4 Unified Sync', 'Daily HTTP & Schema Audit', 'IndexNow Auto-Ping'],
  },
  {
    id: 'pro',
    name: 'Pro',
    inrMonthly: 7999,
    usdMonthly: 99,
    maxProperties: 5,
    dailyInspectionBudget: 2000,
    trialDays: 14,
    features: ['Playwright Dual-Pass Render Diff', 'Content Decay Alerts', 'RAG SEO Copilot', 'Monday ROI Digest'],
  },
  {
    id: 'agency',
    name: 'Agency',
    inrMonthly: 19999,
    usdMonthly: 249,
    maxProperties: 25,
    dailyInspectionBudget: 10000,
    trialDays: 14,
    features: ['White-Label Custom Domain', 'Competitor & AI SoV Tracking', '20% Partner Rev-Share', 'LocalApex Bridge'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    inrMonthly: 49999,
    usdMonthly: 599,
    maxProperties: 100,
    dailyInspectionBudget: 50000,
    trialDays: 14,
    features: ['Dedicated Worker Pool', 'BigQuery / Looker BI Export', 'SSO & Audit Logs', 'SLA & Custom Rules'],
  },
]

export const ADDON_PACKS = [
  {
    id: 'pack_playwright_500',
    creditType: 'playwright_crawl',
    label: 'Playwright Deep-Crawl Pack (500 renders)',
    units: 500,
    inrPrice: 999,
    usdPrice: 12,
  },
  {
    id: 'pack_inspection_5k',
    creditType: 'url_inspection',
    label: 'Extra URL Inspection Batch (5,000 URLs)',
    units: 5000,
    inrPrice: 499,
    usdPrice: 6,
  },
  {
    id: 'pack_ai_200',
    creditType: 'ai_generation',
    label: 'AI Schema & Brief Credits (200 generations)',
    units: 200,
    inrPrice: 1499,
    usdPrice: 18,
  },
]

export function getPlanById(planId) {
  return PLANS.find((p) => p.id === planId) || null
}

export function getAddonPackById(packId) {
  return ADDON_PACKS.find((p) => p.id === packId) || null
}

/**
 * Verify Razorpay webhook X-Razorpay-Signature header (HMAC-SHA256 hex).
 */
export function verifyRazorpaySignature(rawBody, signature, secret = process.env.RAZORPAY_WEBHOOK_SECRET || '') {
  if (!signature || !secret) return false
  const body = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody)
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex')
  const a = Buffer.from(signature, 'hex')
  const b = Buffer.from(expected, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function createCheckoutSession({ tenantId, planId, provider = 'razorpay', currency = 'INR', customDomain = null }) {
  const plan = getPlanById(planId)
  if (!plan) throw new Error(`Unknown plan: ${planId}`)
  const amount = currency === 'USD' ? plan.usdMonthly : plan.inrMonthly
  const trialEndsAt = new Date(Date.now() + plan.trialDays * 86400_000).toISOString()
  const sessionId = `${provider}_sub_${crypto.randomBytes(8).toString('hex')}`

  const pool = getPool()
  if (pool) {
    await pool.query(
      `INSERT INTO subscriptions (tenant_id, provider, external_sub_id, plan, trial_ends_at, custom_domain, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'trialing')`,
      [tenantId, provider, sessionId, plan.id, trialEndsAt, customDomain],
    )
    await pool.query(
      'UPDATE tenants SET plan = $1, max_properties = $2 WHERE id = $3',
      [plan.id, plan.maxProperties, tenantId],
    )
  }

  return {
    sessionId,
    provider,
    currency,
    amount,
    plan: plan.id,
    status: 'trialing',
    trialEndsAt,
    gstInvoiceReady: currency === 'INR',
    checkoutUrl: `https://checkout.${provider}.com/signalstack/${sessionId}`,
  }
}

export async function getTenantBillingSummary(tenantId) {
  const pool = getPool()
  if (!pool) {
    return {
      plan: 'pro',
      maxProperties: 5,
      subscription: null,
      credits: [],
    }
  }
  const [tenantRes, subRes, creditRes] = await Promise.all([
    pool.query('SELECT id, name, plan, max_properties FROM tenants WHERE id = $1', [tenantId]),
    pool.query('SELECT * FROM subscriptions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1', [tenantId]),
    pool.query('SELECT credit_type, balance, updated_at FROM addon_credits WHERE tenant_id = $1', [tenantId]),
  ])
  const tenant = tenantRes.rows[0]
  return {
    plan: tenant?.plan || 'pro',
    maxProperties: tenant?.max_properties || 3,
    subscription: subRes.rows[0] || null,
    credits: creditRes.rows,
  }
}

export async function topupAddonCredits({ tenantId, packId }) {
  const pack = getAddonPackById(packId)
  if (!pack) throw new Error(`Unknown addon pack: ${packId}`)
  const pool = getPool()
  if (!pool) {
    return { creditType: pack.creditType, added: pack.units, balance: pack.units, persisted: false }
  }
  const existing = await pool.query(
    'SELECT id, balance FROM addon_credits WHERE tenant_id = $1 AND credit_type = $2',
    [tenantId, pack.creditType],
  )
  let balance = pack.units
  if (existing.rows[0]) {
    const updated = await pool.query(
      'UPDATE addon_credits SET balance = balance + $1, updated_at = now() WHERE id = $2 RETURNING balance',
      [pack.units, existing.rows[0].id],
    )
    balance = updated.rows[0].balance
  } else {
    await pool.query(
      'INSERT INTO addon_credits (tenant_id, credit_type, balance) VALUES ($1, $2, $3)',
      [tenantId, pack.creditType, pack.units],
    )
  }
  return { creditType: pack.creditType, added: pack.units, balance, persisted: true }
}
