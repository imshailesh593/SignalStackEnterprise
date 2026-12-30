// Pulls Search Console data for one property: daily totals, pages, search terms and index status.
import { getServiceAccountToken, inspectUrl, querySearchAnalytics } from './gscClient.js'

const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10)
const PAGE_SIZE = 25000

export async function fetchRows(token, siteUrl, dimensions, range, query = querySearchAnalytics) {
  const rows = []
  for (let startRow = 0; startRow < PAGE_SIZE * 4; startRow += PAGE_SIZE) {
    const res = await query(token, siteUrl, { ...range, dimensions, rowLimit: PAGE_SIZE, startRow })
    rows.push(...(res.rows || []))
    if ((res.rows || []).length < PAGE_SIZE) break
  }
  return rows
}

export function toRecords(rows, dimension) {
  return rows.map((r) => ({
    metricDate: r.keys[0],
    dimension,
    key: dimension === 'site' ? '' : r.keys[1],
    clicks: Math.round(r.clicks),
    impressions: Math.round(r.impressions),
    position: Number(r.position?.toFixed(2) ?? 0),
  }))
}

export async function saveSearchRecords(db, propertyId, records) {
  for (let i = 0; i < records.length; i += 1000) {
    const batch = records.slice(i, i + 1000)
    await db.query(
      `INSERT INTO search_daily (property_id, metric_date, dimension, key, clicks, impressions, position)
       SELECT $1, * FROM unnest($2::date[], $3::text[], $4::text[], $5::int[], $6::int[], $7::numeric[])
       ON CONFLICT (property_id, dimension, metric_date, key)
       DO UPDATE SET clicks = EXCLUDED.clicks, impressions = EXCLUDED.impressions, position = EXCLUDED.position`,
      [propertyId, ...['metricDate', 'dimension', 'key', 'clicks', 'impressions', 'position'].map((f) => batch.map((r) => r[f]))],
    )
  }
}

/** Search figures arrive two or three days late, so each run re-reads the last week. The first run reads 90 days. */
export async function syncSearchAnalytics(db, property, token) {
  const have = await db.query('SELECT 1 FROM search_daily WHERE property_id = $1 LIMIT 1', [property.id])
  const range = { startDate: day(have.rows.length ? 7 : 90), endDate: day(0) }
  let saved = 0
  for (const [dimension, dimensions] of [['site', ['date']], ['page', ['date', 'page']], ['query', ['date', 'query']]]) {
    const records = toRecords(await fetchRows(token, property.gsc_site_url, dimensions, range), dimension)
    await saveSearchRecords(db, property.id, records)
    saved += records.length
  }
  return saved
}

/** Inspects the pages checked longest ago, within the daily budget, and returns those Google has not indexed. */
export async function syncIndexStatus(db, property, token, { limit = 200, inspect = inspectUrl } = {}) {
  const due = await db.query(
    'SELECT id, url FROM urls WHERE property_id = $1 AND in_sitemap ORDER BY last_inspected_at ASC NULLS FIRST, tier LIMIT $2',
    [property.id, Math.min(limit, property.daily_inspection_budget || limit)],
  )
  for (const row of due.rows) {
    const res = await inspect(token, property.gsc_site_url, row.url)
    const s = res.inspectionResult?.indexStatusResult || {}
    await db.query(
      `INSERT INTO url_snapshots (property_id, url_id, coverage_state, google_canonical, user_canonical) VALUES ($1,$2,$3,$4,$5)`,
      [property.id, row.id, s.verdict === 'PASS' ? s.coverageState || 'Indexed' : s.coverageState || 'Unknown', s.googleCanonical || null, s.userCanonical || null],
    )
    await db.query('UPDATE urls SET last_inspected_at = now() WHERE id = $1', [row.id])
  }
  return due.rows.length
}

export async function indexIssue(db, propertyId) {
  const res = await db.query(
    `SELECT u.url, s.coverage_state FROM urls u
     JOIN LATERAL (SELECT coverage_state FROM url_snapshots WHERE url_id = u.id AND coverage_state IS NOT NULL ORDER BY captured_at DESC LIMIT 1) s ON true
     WHERE u.property_id = $1 AND u.in_sitemap AND s.coverage_state !~* '^(submitted and indexed|indexed)' ORDER BY u.url`,
    [propertyId],
  )
  if (!res.rows.length) return null
  return {
    ruleCode: 'GSC_NOT_INDEXED',
    severity: 'high',
    affectedCount: res.rows.length,
    summary: `${res.rows.length} sitemap pages are not indexed by Google`,
    details: res.rows.slice(0, 100).map((r) => `${r.url} (${r.coverage_state})`),
  }
}

export async function syncSearchConsole(db, property, saPath) {
  const token = await getServiceAccountToken(saPath)
  const rows = await syncSearchAnalytics(db, property, token)
  const inspected = await syncIndexStatus(db, property, token)
  return { rows, inspected }
}
