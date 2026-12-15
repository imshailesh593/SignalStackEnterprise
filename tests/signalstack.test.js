import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { extractHtmlSignals } from '../src/crawler/httpScanner.js'
import { runDiagnostics } from '../src/rules/diagnosticEngine.js'
import { encryptToken, decryptToken, signWebhook, verifyWebhook } from '../src/utils/crypto.js'
import { hashPassword, verifyPassword, signJwt, verifyJwt } from '../src/utils/auth.js'
import { classifyUrl, parseSitemapXml } from '../src/services/sitemapParser.js'
import { selectUrlsForInspection } from '../src/services/syncService.js'

describe('extractHtmlSignals', () => {
  it('extracts title, h1, canonical, wordCount, and JSON-LD types', () => {
    const html = `<!doctype html><html><head>
      <title>Test Title</title>
      <link rel="canonical" href="https://example.com/" />
      <meta name="robots" content="index, follow" />
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Test"}</script>
    </head><body><h1>Main Heading</h1><p>Hello world from SignalStack.</p></body></html>`

    const res = extractHtmlSignals(html)
    assert.equal(res.title, 'Test Title')
    assert.equal(res.h1, 'Main Heading')
    assert.equal(res.canonical, 'https://example.com/')
    assert.equal(res.metaRobots, 'index, follow')
    assert.ok(res.wordCount >= 6)
    assert.deepEqual(res.schemaTypes, ['Organization'])
  })
})

describe('runDiagnostics', () => {
  it('flags JS_RENDER_GAP, SPAM_HANGOVER, and AI_BOT_BLOCKED', () => {
    const diags = runDiagnostics({
      quickCheck: {
        robotsTxt: { status: 200 },
        spamParamProbe: { status: 301 },
        aiBots: { OAI_SearchBot: 403, ClaudeBot: 200 },
        http: { schemaTypes: [] },
      },
      dualPass: {
        raw: { schemaTypes: [] },
        diff: { hasJsRenderGap: true, rawWordCount: 0, renderedWordCount: 600, rawToRenderedRatio: 0 },
      },
    })
    const codes = diags.map((d) => d.ruleCode)
    assert.ok(codes.includes('JS_RENDER_GAP'))
    assert.ok(codes.includes('SPAM_HANGOVER'))
    assert.ok(codes.includes('AI_BOT_BLOCKED'))
    assert.ok(codes.includes('MISSING_SCHEMA'))
  })
})

describe('crypto helpers', () => {
  const keyHex = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'

  it('encrypts and decrypts OAuth tokens via AES-256-GCM', () => {
    const secret = 'ya29.refresh-token-sample'
    const enc = encryptToken(secret, keyHex)
    assert.equal(decryptToken(enc, keyHex), secret)
  })

  it('signs and verifies HMAC webhooks and rejects tampered payloads', () => {
    const body = { event: 'gbp.updated', domain: 'mavericinfotech.in' }
    const { signature } = signWebhook(body, 'shared-secret')
    assert.equal(verifyWebhook(body, signature, 'shared-secret'), true)
    assert.equal(verifyWebhook({ ...body, event: 'tampered' }, signature, 'shared-secret'), false)
  })
})

describe('auth & JWT', () => {
  it('hashes/verifies passwords and signs/verifies JWT claims', () => {
    const hash = hashPassword('super-secret-pass')
    assert.equal(verifyPassword('super-secret-pass', hash), true)
    assert.equal(verifyPassword('wrong-pass', hash), false)

    const token = signJwt({ sub: 'u1', tenantId: 't1', role: 'owner' })
    const claims = verifyJwt(token)
    assert.equal(claims.sub, 'u1')
    assert.equal(claims.role, 'owner')
  })
})

describe('sitemapParser & quota scheduler', () => {
  it('classifies URLs into Tier 1/2/3 and parses sitemap XML', () => {
    assert.equal(classifyUrl('https://mavericinfotech.in/services/web-development').tier, 1)
    assert.equal(classifyUrl('https://mavericinfotech.in/blog/test-post').tier, 2)
    assert.equal(classifyUrl('https://mavericinfotech.in/privacy-policy').tier, 3)

    const parsed = parseSitemapXml('<urlset><url><loc>https://mavericinfotech.in/</loc></url></urlset>')
    assert.equal(parsed.isIndex, false)
    assert.deepEqual(parsed.locs, ['https://mavericinfotech.in/'])
  })

  it('caps daily inspections at 80% of budget prioritizing Tier 1 first', () => {
    const urls = [
      { url: 'https://a.com/other', tier: 3 },
      { url: 'https://a.com/services/web', tier: 1 },
      { url: 'https://a.com/blog/post', tier: 2 },
    ]
    const selected = selectUrlsForInspection(urls, 2) // 80% of 2 = 1
    assert.equal(selected.length, 1)
    assert.equal(selected[0].tier, 1)
  })
})
