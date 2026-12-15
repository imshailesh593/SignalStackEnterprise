import dns from 'dns/promises'
import net from 'net'

const PRIVATE_RANGES = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^::1$/,
  /^fc/i,
  /^fd/i,
]

export async function assertSafePublicUrl(rawUrl) {
  const parsed = new URL(rawUrl)
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https URLs are supported')
  }
  const host = parsed.hostname
  if (host === 'localhost' || host.endsWith('.local')) {
    throw new Error('Private/local hostnames are blocked')
  }
  if (net.isIP(host) && PRIVATE_RANGES.some((re) => re.test(host))) {
    throw new Error('Private IP addresses are blocked')
  }
  const addrs = await dns.lookup(host, { all: true }).catch(() => [])
  for (const a of addrs) {
    if (PRIVATE_RANGES.some((re) => re.test(a.address))) {
      throw new Error('Target resolves to a private IP address')
    }
  }
  return parsed
}

export function extractHtmlSignals(html) {
  const stripTags = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
  const robotsMatch = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i)

  const schemaTypes = []
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1])
      const list = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed]
      for (const item of list) {
        if (item?.['@type']) schemaTypes.push(String(item['@type']))
      }
    } catch { /* ignore invalid JSON-LD */ }
  }

  const text = stripTags(html)
  const wordCount = text ? text.split(/\s+/).length : 0

  return {
    title: titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '',
    h1: h1Match ? stripTags(h1Match[1]) : '',
    canonical: canonicalMatch ? canonicalMatch[1].trim() : '',
    metaRobots: robotsMatch ? robotsMatch[1].trim() : '',
    wordCount,
    schemaTypes: [...new Set(schemaTypes)],
  }
}

export async function scanHttp(url, { userAgent = 'SignalStackBot/1.0 (+https://mavericinfotech.in)' } = {}) {
  const start = Date.now()
  const res = await fetch(url, {
    redirect: 'manual',
    headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,text/plain' },
    signal: AbortSignal.timeout(12000),
  })
  const ttfbMs = Date.now() - start
  const body = res.status >= 200 && res.status < 400 ? await res.text() : ''
  const signals = body ? extractHtmlSignals(body) : { title: '', h1: '', canonical: '', metaRobots: '', wordCount: 0, schemaTypes: [] }

  return {
    url,
    status: res.status,
    location: res.headers.get('location') || '',
    ttfbMs,
    ...signals,
  }
}

export async function runQuickPublicCheck(targetUrl) {
  const parsed = await assertSafePublicUrl(targetUrl)
  const origin = parsed.origin

  const [page, robotsRes, llmsRes, spamProbe, oaiProbe, claudeProbe] = await Promise.all([
    scanHttp(parsed.href),
    fetch(`${origin}/robots.txt`, { signal: AbortSignal.timeout(6000) }).then(async (r) => ({ status: r.status, text: r.ok ? await r.text() : '' })).catch(() => ({ status: 0, text: '' })),
    fetch(`${origin}/llms.txt`, { signal: AbortSignal.timeout(6000) }).then((r) => ({ status: r.status })).catch(() => ({ status: 0 })),
    fetch(`${origin}/?n=99999999999`, { redirect: 'manual', signal: AbortSignal.timeout(6000) }).then((r) => ({ status: r.status })).catch(() => ({ status: 0 })),
    fetch(parsed.href, { headers: { 'User-Agent': 'OAI-SearchBot/1.0' }, signal: AbortSignal.timeout(6000) }).then((r) => ({ status: r.status })).catch(() => ({ status: 0 })),
    fetch(parsed.href, { headers: { 'User-Agent': 'ClaudeBot/1.0' }, signal: AbortSignal.timeout(6000) }).then((r) => ({ status: r.status })).catch(() => ({ status: 0 })),
  ])

  let score = 100
  const findings = []

  if (page.status !== 200) { score -= 25; findings.push({ code: 'NON_200_STATUS', severity: 'critical', detail: `Returned HTTP ${page.status}` }) }
  if (page.wordCount < 100) { score -= 25; findings.push({ code: 'LOW_RAW_HTML', severity: 'high', detail: `Raw HTML only has ${page.wordCount} words (possible CSR/empty shell)` }) }
  if (!page.h1) { score -= 10; findings.push({ code: 'MISSING_H1', severity: 'medium', detail: 'No <h1> found in raw HTML' }) }
  if (!page.canonical) { score -= 10; findings.push({ code: 'MISSING_CANONICAL', severity: 'medium', detail: 'No <link rel="canonical"> in raw HTML' }) }
  if (page.schemaTypes.length === 0) { score -= 10; findings.push({ code: 'NO_SCHEMA', severity: 'medium', detail: 'No JSON-LD structured data detected' }) }
  if (robotsRes.status !== 200) { score -= 10; findings.push({ code: 'MISSING_ROBOTS', severity: 'high', detail: `/robots.txt returned HTTP ${robotsRes.status}` }) }
  if (llmsRes.status !== 200) { score -= 5; findings.push({ code: 'NO_LLMS_TXT', severity: 'low', detail: '/llms.txt not found' }) }
  if (spamProbe.status === 200 || spamProbe.status === 301) {
    score -= 10
    findings.push({ code: 'PARAM_TRAP', severity: 'medium', detail: `Spam query param ?n=... returned HTTP ${spamProbe.status} instead of 404/410` })
  }
  if (oaiProbe.status === 403 || claudeProbe.status === 403) {
    score -= 10
    findings.push({ code: 'AI_BOT_BLOCKED', severity: 'high', detail: `AI crawlers blocked (OAI: ${oaiProbe.status}, Claude: ${claudeProbe.status})` })
  }

  return {
    url: parsed.href,
    score: Math.max(0, score),
    http: page,
    robotsTxt: { status: robotsRes.status, hasSitemap: /sitemap:/i.test(robotsRes.text) },
    llmsTxt: { status: llmsRes.status },
    spamParamProbe: spamProbe,
    aiBots: { OAI_SearchBot: oaiProbe.status, ClaudeBot: claudeProbe.status },
    findings,
  }
}
