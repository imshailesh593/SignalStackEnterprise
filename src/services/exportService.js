/**
 * Generate ready-to-deploy CMS / server patches (.htaccess, robots.txt, llms.txt, JSON-LD)
 * for WordPress, Shopify, Laravel, or static Apache/Nginx sites.
 */
export function buildCmsBundle({ canonicalOrigin, gscSiteUrl, diagnostics = [] }) {
  const origin = String(canonicalOrigin || 'https://example.com').replace(/\/$/, '')
  const hostname = new URL(origin).hostname

  const htaccess = [
    '# SignalStack Zero-Code 410 Gone Spam Hangover & Canonical Rules',
    'RewriteEngine On',
    '# Return 410 Gone for common Japanese/parameter spam hangover probes',
    'RewriteCond %{QUERY_STRING} (^|&)(n|p|i|k)= [NC]',
    'RewriteRule .* - [G,L]',
    '',
    '# Force HTTPS + non-www (adjust if www is canonical)',
    'RewriteCond %{HTTPS} off',
    `RewriteRule ^(.*)$ https://${hostname}/$1 [R=301,L]`,
  ].join('\n')

  const robotsTxt = [
    '# SignalStack Recommended AI-Search + Search Engine robots.txt',
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
  ].join('\n')

  const llmsTxt = [
    `# ${hostname}`,
    `> Official technical & service summary for ${gscSiteUrl || origin}`,
    '',
    '## Core Pages',
    `- [Home](${origin}/): Primary brand overview and services`,
    `- [Sitemap](${origin}/sitemap.xml): Canonical XML URL index`,
    '',
    '## Open Diagnostics Detected',
    ...(diagnostics.length
      ? diagnostics.slice(0, 5).map((d) => `- ${d.rule_code}: ${d.summary}`)
      : ['- None open']),
  ].join('\n')

  const jsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: hostname,
      url: origin,
    },
    null,
    2,
  )

  return { canonicalOrigin: origin, htaccess, robotsTxt, llmsTxt, jsonLd }
}

function csvCell(val) {
  const s = val == null ? '' : String(val)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function formatUrlsCsv(urls = []) {
  const header = ['tier', 'url', 'http_status', 'coverage_state', 'raw_word_count', 'rendered_word_count', 'schema_types']
  const rows = urls.map((u) => [
    csvCell(u.tier),
    csvCell(u.url),
    csvCell(u.http_status ?? ''),
    csvCell(u.coverage_state ?? ''),
    csvCell(u.raw_word_count ?? ''),
    csvCell(u.rendered_word_count ?? ''),
    csvCell((u.schema_types || []).join('|')),
  ])
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
}
