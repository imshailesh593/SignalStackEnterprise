import { fetchSitemapEntries } from './sitemapParser.js'
import { runQuickPublicCheck, scanHttp } from '../crawler/httpScanner.js'
import { runDualPassDiff } from '../crawler/renderDiff.js'
import { runDiagnostics } from '../rules/diagnosticEngine.js'
import { upsertDiscoveredUrls, insertUrlSnapshot, saveDiagnostics, saveSiteScore, requirePool } from '../db/repositories.js'
import { auditSite } from '../audit/siteAudit.js'
import { syncSearchConsole, indexIssue } from './gscSync.js'

export function selectUrlsForInspection(urlRows, dailyBudget = 1500) {
  const cap = Math.floor(dailyBudget * 0.8) // Reserve 20% for on-demand user checks
  const sorted = [...urlRows].sort((a, b) => a.tier - b.tier)
  return sorted.slice(0, cap)
}

export async function syncPropertyPipeline(property, { withPlaywright = false } = {}) {
  const entries = await fetchSitemapEntries(property.canonical_origin, 500)
  const fallback = entries.length ? entries : [{ url: `${property.canonical_origin}/`, tier: 1, inSitemap: false, pageGroup: 'home' }]
  const savedUrls = await upsertDiscoveredUrls(property.id, fallback)

  const toInspect = selectUrlsForInspection(savedUrls, property.daily_inspection_budget || 1500)
  const quickCheck = await runQuickPublicCheck(property.canonical_origin)

  let dualPassSample = null
  if (withPlaywright) {
    dualPassSample = await runDualPassDiff(property.canonical_origin).catch(() => null)
  }

  // Stage A HTTP scan for Tier 1 + sample Tier 2 (capped at 25 in MVP sync)
  for (const row of toInspect.slice(0, 25)) {
    const httpRes = await scanHttp(row.url).catch(() => null)
    if (!httpRes) continue
    await insertUrlSnapshot({
      propertyId: property.id,
      urlId: row.id,
      httpStatus: httpRes.status,
      userCanonical: httpRes.canonical,
      rawWordCount: httpRes.wordCount,
      rawH1: httpRes.h1,
      schemaTypes: httpRes.schemaTypes,
      renderedWordCount: row.url === dualPassSample?.url ? dualPassSample.rendered.wordCount : null,
      renderedH1: row.url === dualPassSample?.url ? dualPassSample.rendered.h1 : null,
    })
  }

  const site = await auditSite(property.canonical_origin)
  await saveSiteScore(property.id, site)

  // Search Console needs a service account that has been added to the property. A failure here must not lose the audit.
  let searchConsole = 'not configured'
  const resolve = ['SITE_', 'AI_BOT_']
  // The site audit reports refused AI crawlers itself, with every bot named.
  const found = [...runDiagnostics({ quickCheck, dualPass: dualPassSample }).filter((d) => d.ruleCode !== 'AI_BOT_BLOCKED'), ...site.issues]
  if (process.env.GSC_SERVICE_ACCOUNT_PATH) {
    try {
      searchConsole = await syncSearchConsole(requirePool(), property, process.env.GSC_SERVICE_ACCOUNT_PATH)
      const notIndexed = await indexIssue(requirePool(), property.id)
      if (notIndexed) found.push(notIndexed)
      resolve.push('GSC_')
    } catch (err) {
      searchConsole = `failed: ${err.message}`
      found.push({ ruleCode: 'GSC_SYNC_FAILED', severity: 'medium', summary: `Search Console sync failed: ${err.message.slice(0, 200)}` })
    }
  }
  const savedDiags = await saveDiagnostics(property.id, found, { resolvePrefixes: resolve })

  return {
    propertyId: property.id,
    urlsDiscovered: savedUrls.length,
    urlsScanned: Math.min(toInspect.length, 25),
    score: site.score,
    searchConsole,
    diagnosticsCreated: savedDiags.length,
  }
}
