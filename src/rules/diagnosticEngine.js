/**
 * Deterministic 6-Rule Root-Cause Diagnostic Engine.
 * Evaluates signals from GSC, Stage A HTTP, Stage B Playwright, and DNS.
 */
export function runDiagnostics({ quickCheck, dualPass, gscSummary = null }) {
  const diagnostics = []

  // Rule 1: JS-Render Starvation
  if (dualPass?.diff?.hasJsRenderGap) {
    diagnostics.push({
      ruleCode: 'JS_RENDER_GAP',
      severity: 'critical',
      summary: `Raw HTML contains only ${dualPass.diff.rawWordCount} words vs ${dualPass.diff.renderedWordCount} rendered words (ratio ${dualPass.diff.rawToRenderedRatio}).`,
      remediationPatch: 'Enable SSR or static prerendering (renderToStaticMarkup / pre-render) for this route so Googlebot sees full HTML on first pass.',
    })
  }

  // Rule 2: Spam-Hangover / Parameter Trap
  if (quickCheck?.spamParamProbe?.status === 200 || quickCheck?.spamParamProbe?.status === 301) {
    diagnostics.push({
      ruleCode: 'SPAM_HANGOVER',
      severity: 'high',
      summary: `Spam query parameter (?n=...) returned HTTP ${quickCheck.spamParamProbe.status} instead of 404/410, risking crawl-budget waste.`,
      remediationPatch: 'RewriteCond %{QUERY_STRING} ^(n|p|i|k)=[0-9]+$\nRewriteRule ^$ - [G,L]',
    })
  }

  // Rule 3: Missing / Broken robots.txt or AI Bot Block
  if (quickCheck?.robotsTxt?.status !== 200) {
    diagnostics.push({
      ruleCode: 'ROBOTS_ERROR',
      severity: 'critical',
      summary: `/robots.txt returned HTTP ${quickCheck?.robotsTxt?.status || 0}.`,
      remediationPatch: 'User-agent: *\nAllow: /\nSitemap: https://yourdomain.com/sitemap.xml',
    })
  }
  if (quickCheck?.aiBots?.OAI_SearchBot === 403 || quickCheck?.aiBots?.ClaudeBot === 403) {
    diagnostics.push({
      ruleCode: 'AI_BOT_BLOCKED',
      severity: 'high',
      summary: `Verified AI search crawlers are receiving HTTP 403 (OAI-SearchBot: ${quickCheck.aiBots.OAI_SearchBot}, ClaudeBot: ${quickCheck.aiBots.ClaudeBot}).`,
      remediationPatch: 'In Cloudflare Security -> Bots, set AI Crawler Search Policy to "Allow (do not block)".',
    })
  }

  // Rule 4: Missing Structured Data / Schema
  const schemas = dualPass?.raw?.schemaTypes || quickCheck?.http?.schemaTypes || []
  if (schemas.length === 0) {
    diagnostics.push({
      ruleCode: 'MISSING_SCHEMA',
      severity: 'medium',
      summary: 'No JSON-LD structured data detected in raw HTML.',
      remediationPatch: '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Your Brand","url":"https://yourdomain.com"}</script>',
    })
  }

  // Rule 5: Striking-Distance Opportunity (when GSC data is supplied)
  if (gscSummary?.strikingDistancePages?.length) {
    diagnostics.push({
      ruleCode: 'STRIKING_DISTANCE',
      severity: 'medium',
      summary: `${gscSummary.strikingDistancePages.length} pages rank in positions 4–15 with high impressions and low CTR.`,
      remediationPatch: 'Update <title> with high-intent keywords and add 3 buyer-intent FAQs with FAQPage JSON-LD.',
    })
  }

  return diagnostics
}
