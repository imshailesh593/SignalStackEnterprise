import test from 'node:test'
import assert from 'node:assert/strict'

import { parsePage, parseRobots, analyzeSite } from '../src/audit/siteAudit.js'
import { fetchRows, toRecords } from '../src/services/gscSync.js'

const good = (url, extra = {}) => ({
  url,
  status: 200,
  ...parsePage(`<html><head><title>A title that is long enough for ${url.slice(-12)}</title>
    <meta name="description" content="${'A description of this page that is long enough to pass. '.repeat(2)}${url}">
    <link href="${url}" rel="canonical"><meta property="og:title" content="t"><meta property="og:description" content="d">
    <meta property="og:image" content="i"><script type="application/ld+json">{"@type":"Organization"}</script></head>
    <body><header><h1>Heading</h1></header><p>${'word '.repeat(200)}</p><img src="/a.png" alt=""></body></html>`),
  ...extra,
})
const base = { origin: 'https://example.com', robots: { status: 200, text: 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml' }, llmsStatus: 200 }

test('a healthy site has no issues', () => {
  const report = analyzeSite({ ...base, pages: [good('https://example.com/one'), good('https://example.com/two')] })
  assert.deepEqual(report.issues, [])
  assert.equal(report.score, 100)
})

test('page problems are reported once per rule with the affected pages', () => {
  const bad = good('https://example.com/bad', { title: '', h1Count: 2, canonicals: ['https://example.com/other'], robots: 'noindex' })
  const report = analyzeSite({
    ...base,
    pages: [bad, good('https://example.com/gone', { status: 404 })],
    botStatus: { GPTBot: 403, 'OAI-SearchBot': 200 },
    brokenLinks: [{ url: 'https://example.com/x.png', status: 404 }],
  })
  const codes = report.issues.map((i) => i.ruleCode)
  for (const code of ['SITE_NOINDEX', 'SITE_BROKEN_PAGE', 'SITE_TITLE_MISSING', 'SITE_H1', 'SITE_CANONICAL', 'SITE_AI_BOT_REFUSED', 'SITE_BROKEN_LINK']) {
    assert.ok(codes.includes(code), code)
  }
  assert.equal(report.issues[0].severity, 'critical')
  assert.deepEqual(report.issues.find((i) => i.ruleCode === 'SITE_AI_BOT_REFUSED').details, ['GPTBot (403)'])
})

test('robots.txt: a named group replaces *, and contradicting rules are flagged', () => {
  const r = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nAllow: /')
  assert.deepEqual(r.GPTBot, { blocked: false, conflicting: true })
  assert.deepEqual(r.ClaudeBot, { blocked: false, conflicting: false })
  assert.deepEqual(r['OAI-SearchBot'], { blocked: true, conflicting: false })
})

test('Search Console rows are paged and turned into records', async () => {
  const calls = []
  const rows = await fetchRows('token', 'sc-domain:example.com', ['date', 'query'], {}, async (_t, _s, q) => {
    calls.push(q.startRow)
    return { rows: q.startRow === 0 ? Array(25000).fill({ keys: ['2026-01-01', 'a'], clicks: 1, impressions: 2, position: 3.456 }) : [] }
  })
  assert.deepEqual(calls, [0, 25000])
  assert.deepEqual(toRecords(rows.slice(0, 1), 'query')[0], { metricDate: '2026-01-01', dimension: 'query', key: 'a', clicks: 1, impressions: 2, position: 3.46 })
})
