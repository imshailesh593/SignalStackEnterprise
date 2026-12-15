import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

import { PLANS, ADDON_PACKS, verifyRazorpaySignature } from '../src/services/billingService.js'
import { computeAiReadinessShare, detectContentDecay, buildWeeklyRoiDigest } from '../src/services/intelligenceService.js'
import { buildGroundedAnswer } from '../src/services/ragService.js'

test('billing catalog and Razorpay HMAC signature verification', () => {
  assert.equal(PLANS.length, 4)
  assert.equal(ADDON_PACKS.length, 3)

  const payload = JSON.stringify({ event: 'subscription.activated' })
  const secret = 'rzp_test_secret_123'
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex')

  assert.equal(verifyRazorpaySignature(payload, sig, secret), true)
  assert.equal(verifyRazorpaySignature('{"event":"tampered"}', sig, secret), false)
})

test('intelligenceService computes AI readiness, content decay, and ROI digest', () => {
  const aiShare = computeAiReadinessShare({
    aiBots: [{ bot: 'GPTBot', blocked: false }, { bot: 'ClaudeBot', blocked: false }],
    llmsTxt: { present: true },
    signals: { schemaTypes: ['Organization', 'Service', 'FAQPage'] },
  })
  assert.equal(aiShare, 100)

  const decay = detectContentDecay([
    { url: 'https://example.com/a', prior_clicks: 100, recent_clicks: 40 },
    { url: 'https://example.com/b', prior_clicks: 50, recent_clicks: 48 },
    { url: 'https://example.com/c', prior_clicks: 5, recent_clicks: 1 },
  ])
  assert.equal(decay.length, 1)
  assert.equal(decay[0].url, 'https://example.com/a')
  assert.equal(decay[0].dropPct, 60)
  assert.equal(decay[0].severity, 'critical')

  const digest = buildWeeklyRoiDigest({
    gscSiteUrl: 'sc-domain:mavericinfotech.in',
    openIssues: 2,
    newlyIndexed: 14,
    organicLeads: 22,
  })
  assert.match(digest.summaryLine, /Issues open: 2/)
  assert.match(digest.summaryLine, /\+14/)
  assert.match(digest.summaryLine, /22/)
})

test('ragService returns grounded citations and ungrounded fallback', () => {
  const chunks = [
    { source_type: 'diagnostic', content: 'Diagnostic JS_RENDER_GAP (critical): H1 missing in raw HTML on /services/web-development.' },
    { source_type: 'page', content: 'URL https://mavericinfotech.in/ (Tier 1) HTTP=200 schema=Organization' },
  ]
  const ans = buildGroundedAnswer('Which page has JS render gap?', chunks)
  assert.equal(ans.grounded, true)
  assert.equal(ans.citations[0].sourceType, 'diagnostic')
  assert.match(ans.answer, /JS_RENDER_GAP/)

  const empty = buildGroundedAnswer('unrelated query xyz123', chunks)
  assert.equal(empty.grounded, false)
  assert.equal(empty.citations.length, 0)
})
