import test from 'node:test'
import assert from 'node:assert/strict'

import { buildCmsBundle, formatUrlsCsv } from '../src/services/exportService.js'

test('exportService generates CMS bundle (.htaccess, robots.txt, llms.txt, JSON-LD)', () => {
  const bundle = buildCmsBundle({
    canonicalOrigin: 'https://mavericinfotech.in',
    gscSiteUrl: 'sc-domain:mavericinfotech.in',
    diagnostics: [{ rule_code: 'SPAM_HANGOVER', summary: 'Return 410 Gone for query spam' }],
  })

  assert.match(bundle.htaccess, /\[G,L\]/)
  assert.match(bundle.robotsTxt, /User-agent: GPTBot/)
  assert.match(bundle.llmsTxt, /SPAM_HANGOVER/)
  const parsed = JSON.parse(bundle.jsonLd)
  assert.equal(parsed['@type'], 'Organization')
  assert.equal(parsed.url, 'https://mavericinfotech.in')
})

test('exportService formats RFC-4180 CSV with proper escaping', () => {
  const csv = formatUrlsCsv([
    {
      tier: 1,
      url: 'https://mavericinfotech.in/services,web',
      http_status: 200,
      coverage_state: 'Submitted and indexed',
      raw_word_count: 850,
      rendered_word_count: 850,
      schema_types: ['Organization', 'Service'],
    },
  ])
  const lines = csv.split('\n')
  assert.equal(lines.length, 2)
  assert.match(lines[0], /^tier,url,http_status/)
  assert.match(lines[1], /"https:\/\/mavericinfotech\.in\/services,web"/)
  assert.match(lines[1], /Organization\|Service/)
})
