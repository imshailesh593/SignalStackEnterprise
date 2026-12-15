import { signWebhook } from '../utils/crypto.js'

/**
 * Lightweight REST + HMAC bridge between SignalStack and LocalApex.
 */
export async function fetchLocalApexLocation(domain) {
  const base = process.env.LOCALAPEX_API_URL
  const secret = process.env.LOCALAPEX_HMAC_SECRET
  if (!base || !secret) {
    return { connected: false, reason: 'LOCALAPEX_API_URL or LOCALAPEX_HMAC_SECRET not configured' }
  }
  const body = JSON.stringify({ domain })
  const { signature } = signWebhook(body, secret)
  const res = await fetch(`${base.replace(/\/$/, '')}/api/v1/locations?domain=${encodeURIComponent(domain)}`, {
    headers: { 'X-SignalStack-Signature': signature },
    signal: AbortSignal.timeout(6000),
  })
  if (res.status === 404) return { connected: false }
  if (!res.ok) throw new Error(`LocalApex API ${res.status}`)
  return { connected: true, data: await res.json() }
}

export function buildHealthSummary({ domain, score, openDiagnostics = [] }) {
  const criticalCount = openDiagnostics.filter((d) => d.severity === 'critical').length
  return {
    domain,
    technicalHealthScore: score,
    criticalAlerts: criticalCount,
    openIssues: openDiagnostics.length,
    checkedAt: new Date().toISOString(),
  }
}
