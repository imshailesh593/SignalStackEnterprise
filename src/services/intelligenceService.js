import { runQuickPublicCheck } from '../crawler/httpScanner.js'
import { getPool } from '../db.js'

/**
 * Pure helper to compute AI-readiness Share-of-Voice from a quick audit result.
 */
export function computeAiReadinessShare(audit) {
  const statuses = Object.values(audit.aiBots || {})
  const blockedBots = statuses.filter((status) => status === 403 || status === 429).length
  const totalBots = statuses.length || 1
  const botOpenness = ((totalBots - blockedBots) / totalBots) * 40
  const llmsScore = audit.llmsTxt?.status === 200 ? 25 : 0
  const schemaCount = audit.http?.schemaTypes?.length || 0
  const schemaScore = Math.min(35, schemaCount * 12)
  return Number((botOpenness + llmsScore + schemaScore).toFixed(2))
}

export async function scanCompetitorDomain(property, competitorDomain) {
  const cleanDomain = String(competitorDomain || '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim()
  if (!cleanDomain) throw new Error('competitorDomain is required')

  const audit = await runQuickPublicCheck(`https://${cleanDomain}/`)
  const aiCitationShare = computeAiReadinessShare(audit)
  const schemaTypes = audit.http?.schemaTypes || []

  const pool = getPool()
  if (pool && property?.id) {
    await pool.query(
      `INSERT INTO competitor_snapshots (property_id, competitor_domain, ai_citation_share, schema_types)
       VALUES ($1, $2, $3, $4)`,
      [property.id, cleanDomain, aiCitationShare, schemaTypes],
    )
  }

  return {
    competitorDomain: cleanDomain,
    aiCitationShare,
    schemaTypes,
    llmsTxtPresent: audit.llmsTxt?.status === 200,
    robotsBlockedBots: Object.entries(audit.aiBots || {}).filter(([, status]) => status === 403 || status === 429).map(([bot]) => bot),
    publicScore: audit.score,
    capturedAt: new Date().toISOString(),
  }
}

export async function listCompetitorSnapshots(propertyId) {
  const pool = getPool()
  if (!pool) return []
  const res = await pool.query(
    `SELECT competitor_domain, ai_citation_share, schema_types, captured_at
     FROM competitor_snapshots
     WHERE property_id = $1
     ORDER BY captured_at DESC
     LIMIT 25`,
    [propertyId],
  )
  return res.rows
}

/**
 * Pure helper to flag URLs losing >= 20% organic clicks over 30d vs prior 30d.
 */
export function detectContentDecay(metricRows = []) {
  return metricRows
    .map((row) => {
      const prior = Number(row.prior_clicks || 0)
      const recent = Number(row.recent_clicks || 0)
      if (prior < 10) return null
      const dropPct = Math.round(((prior - recent) / prior) * 100)
      if (dropPct < 20) return null
      return {
        url: row.url,
        priorClicks: prior,
        recentClicks: recent,
        dropPct,
        severity: dropPct >= 50 ? 'critical' : 'high',
        recommendedAction:
          'Refresh H1/title for current-year intent, add FAQPage JSON-LD, and add 2-3 internal links from top-performing pages.',
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.dropPct - a.dropPct)
}

export async function getPropertyContentDecay(propertyId) {
  const pool = getPool()
  if (!pool) return []
  const res = await pool.query(
    `SELECT u.url,
            COALESCE(SUM(CASE WHEN m.metric_date >= CURRENT_DATE - INTERVAL '30 days' THEN m.clicks ELSE 0 END), 0)::int AS recent_clicks,
            COALESCE(SUM(CASE WHEN m.metric_date < CURRENT_DATE - INTERVAL '30 days' AND m.metric_date >= CURRENT_DATE - INTERVAL '60 days' THEN m.clicks ELSE 0 END), 0)::int AS prior_clicks
     FROM urls u
     JOIN page_metrics_daily m ON m.url_id = u.id
     WHERE u.property_id = $1
     GROUP BY u.url`,
    [propertyId],
  )
  return detectContentDecay(res.rows)
}

export function buildWeeklyRoiDigest({ gscSiteUrl, openIssues = 0, newlyIndexed = 0, organicLeads = 0, decayingCount = 0 }) {
  return {
    subject: `SignalStack Monday ROI Digest — ${gscSiteUrl}`,
    summaryLine: `Issues open: ${openIssues} · Newly indexed (7d): +${newlyIndexed} · Organic leads in GA4: ${organicLeads}`,
    metrics: { openIssues, newlyIndexed, organicLeads, decayingCount },
    nextBestAction:
      openIssues > 0
        ? 'Resolve critical diagnostics first, then submit updated URLs via IndexNow.'
        : decayingCount > 0
          ? `Refresh ${decayingCount} decaying page(s) with updated FAQs and internal links.`
          : 'Healthy baseline — expand competitor AI Share-of-Voice tracking.',
    generatedAt: new Date().toISOString(),
  }
}
