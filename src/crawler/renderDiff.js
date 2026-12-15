/* global document */
import { chromium } from 'playwright'
import { assertSafePublicUrl, scanHttp } from './httpScanner.js'

export async function runDualPassDiff(targetUrl) {
  const parsed = await assertSafePublicUrl(targetUrl)
  const raw = await scanHttp(parsed.href)

  let browser
  try {
    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    })
    const page = await context.newPage()
    // Block heavy media/fonts to keep Playwright worker memory/CPU minimal.
    await page.route('**/*.{png,jpg,jpeg,webp,gif,woff,woff2,mp4}', (route) => route.abort())
    await page.goto(parsed.href, { waitUntil: 'networkidle', timeout: 20000 })

    const rendered = await page.evaluate(() => {
      const text = (document.body?.innerText || '').replace(/\s+/g, ' ').trim()
      const h1 = document.querySelector('h1')?.innerText?.trim() || ''
      const title = document.title || ''
      const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || ''
      const schemaTypes = []
      document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
        try {
          const parsedLd = JSON.parse(el.textContent || '{}')
          const list = Array.isArray(parsedLd) ? parsedLd : parsedLd['@graph'] ? parsedLd['@graph'] : [parsedLd]
          list.forEach((item) => { if (item?.['@type']) schemaTypes.push(String(item['@type'])) })
        } catch { /* ignore */ }
      })
      return {
        title,
        h1,
        canonical,
        wordCount: text ? text.split(/\s+/).length : 0,
        schemaTypes: [...new Set(schemaTypes)],
      }
    })

    const renderGapRatio = rendered.wordCount > 0 ? Number((raw.wordCount / rendered.wordCount).toFixed(2)) : 1
    const hasJsRenderGap = rendered.wordCount >= 150 && raw.wordCount < rendered.wordCount * 0.25

    return {
      url: parsed.href,
      raw,
      rendered,
      diff: {
        rawWordCount: raw.wordCount,
        renderedWordCount: rendered.wordCount,
        rawToRenderedRatio: renderGapRatio,
        hasJsRenderGap,
        h1MissingInRaw: Boolean(rendered.h1 && !raw.h1),
        schemaOnlyClientSide: rendered.schemaTypes.filter((t) => !raw.schemaTypes.includes(t)),
      },
    }
  } finally {
    if (browser) await browser.close()
  }
}
