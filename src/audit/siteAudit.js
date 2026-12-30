// Whole-site SEO audit: every page in the sitemap, plus robots.txt, AI crawler access and links.
// analyzeSite() is pure so it can be tested without a network; auditSite() does the fetching.
import { assertSafePublicUrl } from '../crawler/httpScanner.js'
import { parseSitemapXml } from '../services/sitemapParser.js'

export const AI_BOTS = ['OAI-SearchBot', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']
const PROBED_BOTS = ['OAI-SearchBot', 'GPTBot', 'ClaudeBot', 'PerplexityBot'] // Google-Extended is a robots.txt token only
const BROWSER_UA = 'Mozilla/5.0 (compatible; SignalStackBot/1.0; +https://mavericinfotech.in)'

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')

function attrs(tag) {
  const out = {}
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3])
  return out
}

export function parsePage(html) {
  const head = html.split(/<\/head>/i)[0]
  const meta = {}
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0])
    const key = (a.name || a.property || '').toLowerCase()
    if (key) meta[key] = a.content || ''
  }
  const canonicals = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0])).filter((a) => a.rel === 'canonical').map((a) => a.href || '')
  let schemaBlocks = 0
  let schemaErrors = 0
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    schemaBlocks += 1
    try { JSON.parse(m[1]) } catch { schemaErrors += 1 }
  }
  const visible = html.replace(/<!--[\s\S]*?-->/g, ' ')
  const body = visible.replace(/<(head|script|style|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
  const main = body.replace(/<(header|footer|nav|form|dialog)\b[\s\S]*?<\/\1>/gi, ' ')
  return {
    title: decode((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim()),
    description: (meta.description || '').trim(),
    robots: meta.robots || '',
    canonicals,
    h1Count: (body.match(/<h1[\s>]/gi) || []).length,
    missingOg: ['og:title', 'og:description', 'og:image'].filter((k) => !meta[k]),
    schemaBlocks,
    schemaErrors,
    imagesWithoutAlt: [...body.matchAll(/<img\b[^>]*>/gi)].filter((m) => !/\salt(\s*=|\s|\/?>)/i.test(m[0])).length,
    words: main.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
    links: [...visible.matchAll(/<(?:a|img|script|link)\b[^>]*?\s(?:href|src)\s*=\s*["']([^"']+)["']/gi)].map((m) => decode(m[1])),
  }
}

/** Returns, for each bot, whether robots.txt disallows the whole site and whether its groups disagree. */
export function parseRobots(text, bots = AI_BOTS) {
  const groups = []
  let current = null
  let collectingAgents = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase()
    const value = m[2].trim()
    if (key === 'user-agent') {
      if (!collectingAgents) { current = { agents: [], allow: false, disallow: false }; groups.push(current) }
      current.agents.push(value.toLowerCase())
      collectingAgents = true
      continue
    }
    if (key !== 'allow' && key !== 'disallow') continue
    collectingAgents = false
    if (current && value === '/') current[key] = true
  }
  return Object.fromEntries(bots.map((bot) => {
    const named = groups.filter((g) => g.agents.includes(bot.toLowerCase()))
    const applies = named.length ? named : groups.filter((g) => g.agents.includes('*'))
    const allow = applies.some((g) => g.allow)
    const disallow = applies.some((g) => g.disallow)
    // At equal specificity, Allow wins (RFC 9309), but not every crawler follows that.
    return [bot, { blocked: disallow && !allow, conflicting: disallow && allow }]
  }))
}

const RULES = {
  SITE_BROKEN_PAGE: ['critical', 'sitemap pages do not return 200 at their own address'],
  SITE_NOINDEX: ['critical', 'sitemap pages are marked noindex'],
  SITE_NO_SITEMAP: ['critical', 'No readable sitemap.xml'],
  SITE_BROKEN_LINK: ['high', 'broken internal links or files'],
  SITE_AI_BOT_REFUSED: ['high', 'AI crawlers are refused by the server or firewall'],
  SITE_HTTP_NOT_REDIRECTED: ['high', 'http:// does not redirect to https://'],
  SITE_TITLE_MISSING: ['high', 'pages have no title'],
  SITE_H1: ['medium', 'pages do not have exactly one main heading'],
  SITE_CANONICAL: ['medium', 'pages have a missing or wrong canonical address'],
  SITE_DUPLICATE_TITLE: ['medium', 'titles are used on more than one page'],
  SITE_DUPLICATE_DESCRIPTION: ['medium', 'descriptions are used on more than one page'],
  SITE_DESCRIPTION: ['medium', 'pages have a missing, very short or very long description'],
  SITE_SCHEMA_INVALID: ['medium', 'pages have business markup (JSON-LD) that cannot be read'],
  SITE_ROBOTS: ['medium', 'robots.txt is missing or does not name the sitemap'],
  SITE_AI_BOT_ROBOTS: ['medium', 'AI crawlers are disallowed or get mixed rules in robots.txt'],
  SITE_TITLE_LENGTH: ['low', 'titles are shorter than 25 or longer than 62 characters'],
  SITE_SOCIAL_PREVIEW: ['low', 'pages lack social preview tags'],
  SITE_NO_SCHEMA: ['low', 'pages have no business markup (JSON-LD)'],
  SITE_IMAGE_ALT: ['low', 'pages have images without alt text'],
  SITE_THIN: ['low', 'pages have under 150 words of their own'],
  SITE_NO_LLMS: ['low', 'No llms.txt'],
}
const ORDER = { critical: 0, high: 1, medium: 2, low: 3 }

export function analyzeSite({ origin, pages, robots, llmsStatus, botStatus = {}, brokenLinks = [], httpRedirects = true }) {
  const hits = {}
  const add = (code, item) => (hits[code] ||= []).push(item)
  const titles = new Map()
  const descriptions = new Map()
  if (!pages.length) add('SITE_NO_SITEMAP', `${origin}/sitemap.xml`)

  for (const p of pages) {
    if (p.status !== 200) { add('SITE_BROKEN_PAGE', `${p.url} (${p.status})`); continue }
    if (/noindex/i.test(`${p.robots} ${p.xRobots || ''}`)) add('SITE_NOINDEX', p.url)
    if (!p.title) add('SITE_TITLE_MISSING', p.url)
    else {
      titles.set(p.title, [...(titles.get(p.title) || []), p.url])
      if (p.title.length < 25 || p.title.length > 62) add('SITE_TITLE_LENGTH', `${p.url} (${p.title.length})`)
    }
    if (p.description) descriptions.set(p.description, [...(descriptions.get(p.description) || []), p.url])
    if (p.description.length < 70 || p.description.length > 165) add('SITE_DESCRIPTION', `${p.url} (${p.description.length})`)
    if (p.canonicals.length !== 1 || new URL(p.canonicals[0] || 'about:blank', p.url).href !== p.url) add('SITE_CANONICAL', p.url)
    if (p.h1Count !== 1) add('SITE_H1', `${p.url} (${p.h1Count})`)
    if (p.missingOg.length) add('SITE_SOCIAL_PREVIEW', p.url)
    if (p.schemaErrors) add('SITE_SCHEMA_INVALID', p.url)
    if (!p.schemaBlocks) add('SITE_NO_SCHEMA', p.url)
    if (p.imagesWithoutAlt) add('SITE_IMAGE_ALT', `${p.url} (${p.imagesWithoutAlt})`)
    if (p.words < 150) add('SITE_THIN', `${p.url} (${p.words})`)
  }
  for (const [t, urls] of titles) if (urls.length > 1) add('SITE_DUPLICATE_TITLE', `${t}: ${urls.join(', ')}`)
  for (const [, urls] of descriptions) if (urls.length > 1) add('SITE_DUPLICATE_DESCRIPTION', urls.join(', '))
  for (const link of brokenLinks) add('SITE_BROKEN_LINK', `${link.url} (${link.status})`)

  if (robots.status !== 200 || !/^sitemap:/im.test(robots.text)) add('SITE_ROBOTS', `${origin}/robots.txt (${robots.status})`)
  if (robots.status === 200) {
    for (const [bot, r] of Object.entries(parseRobots(robots.text))) {
      if (r.blocked) add('SITE_AI_BOT_ROBOTS', `${bot}: disallowed`)
      if (r.conflicting) add('SITE_AI_BOT_ROBOTS', `${bot}: both allowed and disallowed`)
    }
  }
  for (const [bot, status] of Object.entries(botStatus)) {
    if ([401, 403, 429, 503].includes(status)) add('SITE_AI_BOT_REFUSED', `${bot} (${status})`)
  }
  if (llmsStatus !== 200) add('SITE_NO_LLMS', `${origin}/llms.txt (${llmsStatus})`)
  if (!httpRedirects) add('SITE_HTTP_NOT_REDIRECTED', origin)

  const issues = Object.entries(hits).map(([ruleCode, items]) => ({
    ruleCode,
    severity: RULES[ruleCode][0],
    affectedCount: items.length,
    summary: /^(No|http)/.test(RULES[ruleCode][1]) ? RULES[ruleCode][1] : `${items.length} ${RULES[ruleCode][1]}`,
    details: items.slice(0, 100),
  })).sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
  const cost = { critical: 25, high: 10, medium: 4, low: 1 }
  return { score: Math.max(0, 100 - issues.reduce((n, i) => n + cost[i.severity], 0)), pagesChecked: pages.length, issues }
}

async function request(url, { userAgent = BROWSER_UA, method = 'GET' } = {}) {
  try {
    const res = await fetch(url, { method, redirect: 'manual', headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(15000) })
    return { status: res.status, headers: res.headers, text: method === 'GET' && res.status === 200 ? await res.text() : '' }
  } catch {
    return { status: 0, headers: new Headers(), text: '' }
  }
}

async function pool(items, size, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]) }
  }))
  return out
}

/** Only addresses on the audited site are fetched, whatever the sitemap or pages point at. */
export async function auditSite(rawOrigin, { maxPages = 500, maxLinks = 500 } = {}) {
  const origin = (await assertSafePublicUrl(rawOrigin)).origin
  const host = new URL(origin).host
  const ours = (u) => new URL(u).host === host

  const [robots, sitemap, llms] = await Promise.all([request(`${origin}/robots.txt`), request(`${origin}/sitemap.xml`), request(`${origin}/llms.txt`)])
  let { isIndex, locs } = parseSitemapXml(sitemap.text)
  if (isIndex) {
    const children = await pool(locs.filter(ours).slice(0, 10), 3, (u) => request(u))
    locs = children.flatMap((c) => parseSitemapXml(c.text).locs)
  }
  const urls = [...new Set(locs.filter(ours))].filter((u) => !/\.(pdf|jpe?g|png|webp|xml)$/i.test(u)).slice(0, maxPages)

  const pages = await pool(urls, 5, async (url) => {
    const res = await request(url)
    return { url, status: res.status, xRobots: res.headers.get('x-robots-tag') || '', ...parsePage(res.text) }
  })

  const seen = new Set(urls)
  const links = new Set()
  for (const p of pages) {
    for (const href of p.links) {
      if (/^(#|mailto:|tel:|data:|javascript:)/i.test(href)) continue
      let u
      try { u = new URL(href, p.url) } catch { continue }
      u.hash = ''
      // /cdn-cgi/ addresses are Cloudflare's own (email hiding, etc.) and are not real pages.
      if (u.host === host && !u.pathname.startsWith('/cdn-cgi/') && !seen.has(u.href)) links.add(u.href)
    }
  }
  const checked = await pool([...links].slice(0, maxLinks), 5, async (url) => {
    let { status } = await request(url, { method: 'HEAD' })
    if (status === 405) status = (await request(url)).status
    return { url, status }
  })

  const statuses = await pool(PROBED_BOTS, 2, async (bot) => [bot, (await request(`${origin}/`, { userAgent: `Mozilla/5.0 (compatible; ${bot}/1.0)` })).status])
  const plain = await request(`http://${host}/`)

  return analyzeSite({
    origin,
    pages,
    robots: { status: robots.status, text: robots.text },
    llmsStatus: llms.status,
    botStatus: Object.fromEntries(statuses),
    brokenLinks: checked.filter((l) => l.status >= 400 || l.status === 0),
    httpRedirects: origin.startsWith('https:') ? plain.status >= 300 && plain.status < 400 || plain.status === 0 : false,
  })
}
