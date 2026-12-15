import { fetchSitemapEntries } from './sitemapParser.js'
import { runQuickPublicCheck, scanHttp } from '../crawler/httpScanner.js'
import { runDualPassDiff } from '../crawler/renderDiff.js'
import { runDiagnostics } from '../rules/diagnosticEngine.js'
import { upsertDiscoveredUrls, insertUrlSnapshot, saveDiagnostics } from '../db/repositories.js'

export function selectUrlsForInspection(urlRows, dailyBudget = 1500) {
  const cap = Math.floor(dailyBudget * 0.8) // Reserve 20% for on-demand user checks
  const sorted = [...urlRows].sort((a, b) => a.tier - b.tier)
  return sorted.slice(0, cap)
}

export async function syncPropertyPipeline(property, { withPlaywright = false } = {}) {
  const entries = await fetchSitemapEntries(property.canonical_origin, 200)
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

  const diags = runDiagnostics({ quickCheck, dualPass: dualPassSample })
  const savedDiags = await saveDiagnostics(property.id, diags)

  return {
    propertyId: property.id,
    urlsDiscovered: savedUrls.length,
    urlsScanned: Math.min(toInspect.length, 25),
    score: quickCheck.score,
    diagnosticsCreated: savedDiags.length,
  }
}
