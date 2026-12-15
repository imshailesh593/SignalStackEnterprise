export function classifyUrl(urlStr) {
  const { pathname } = new URL(urlStr)
  if (pathname === '/' || /^\/(services|products|locations|pricing|work)\b/i.test(pathname)) {
    return { tier: 1, pageGroup: pathname === '/' ? 'home' : pathname.split('/')[1] }
  }
  if (/^\/(blog|portfolio|case-studies|author)\b/i.test(pathname)) {
    return { tier: 2, pageGroup: pathname.split('/')[1] }
  }
  return { tier: 3, pageGroup: 'other' }
}

export function parseSitemapXml(xmlText) {
  const locs = [...xmlText.matchAll(/<loc>\s*(https?:\/\/[^<\s]+)\s*<\/loc>/gi)].map((m) => m[1])
  const isIndex = /<sitemapindex\b/i.test(xmlText)
  return { isIndex, locs }
}

export async function fetchSitemapEntries(origin, maxUrls = 500) {
  const rootUrl = `${origin.replace(/\/$/, '')}/sitemap.xml`
  const res = await fetch(rootUrl, { signal: AbortSignal.timeout(10000) })
  if (!res.ok) return []

  const xml = await res.text()
  const { isIndex, locs } = parseSitemapXml(xml)
  let urls = []

  if (isIndex) {
    for (const childUrl of locs.slice(0, 5)) {
      const childRes = await fetch(childUrl, { signal: AbortSignal.timeout(10000) }).catch(() => null)
      if (!childRes?.ok) continue
      const childParsed = parseSitemapXml(await childRes.text())
      urls.push(...childParsed.locs)
      if (urls.length >= maxUrls) break
    }
  } else {
    urls = locs
  }

  return [...new Set(urls)].slice(0, maxUrls).map((url) => ({
    url,
    inSitemap: true,
    ...classifyUrl(url),
  }))
}
