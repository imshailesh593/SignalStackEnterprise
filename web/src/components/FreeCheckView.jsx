import { useState } from 'react'

const PLANS = [
  { name: 'Starter (End User)', price: '₹999/mo', scope: '1 site · 500 inspections/day · 2.5K HTTP crawl · GA4 ROI Digest' },
  { name: 'Pro / Growth', price: '₹2,499/mo', scope: '3 sites · 1.5K inspections/day · 250 Playwright pages/wk · 410 & JSON-LD patches' },
  { name: 'Agency (White-Label)', price: '₹8,499/mo', scope: '25 sites · Custom domain · CI/CD PR gate · CMS plugins · LocalApex bridge' },
  { name: 'Enterprise', price: '₹34,999+/mo', scope: '100+ sites or 1M+ URLs · SSO/RBAC · BI connectors · Cloudflare edge rules' },
]

function Badge({ ok, label }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono border ${
        ok
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
      }`}
    >
      {label}
    </span>
  )
}

export default function FreeCheckView({ onOpenApp }) {
  const [url, setUrl] = useState('https://mavericinfotech.in/')
  const [dualPass, setDualPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [copiedIdx, setCopiedIdx] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const endpoint = dualPass ? '/v1/audit/dual-pass' : '/v1/public/check'
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Audit failed')
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const quick = result?.quickCheck || result
  const dp = result?.dualPass || null

  const copyPatch = (text, idx) => {
    navigator.clipboard?.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 1500)
  }

  return (
    <div className="space-y-12">
      {/* Hero / Wedge */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 p-8 md:p-10">
        <div className="max-w-3xl">
          <span className="inline-block text-xs font-mono uppercase tracking-widest text-sky-400 mb-3">
            Free 15-Second Site Audit
          </span>
          <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight">
            See what Googlebot &amp; AI crawlers <span className="text-sky-400">actually</span> see on your site.
          </h1>
          <p className="text-slate-300 mt-3 text-sm md:text-base">
            Checks raw HTML vs. JS rendering, <code>robots.txt</code>, <code>llms.txt</code>, spam query-param traps (<code>410</code> vs <code>301</code>), JSON-LD schema, and OpenAI/Anthropic crawler access.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-sm text-white focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors"
              >
                {loading ? 'Scanning…' : 'Run Free Audit →'}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={dualPass}
                onChange={(e) => setDualPass(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900"
              />
              Include Stage B Playwright Chromium JS-Render Diff (slower, checks SPA hydration gap)
            </label>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Results */}
      {quick && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <div className="text-xs font-mono text-slate-400">Audited URL</div>
              <div className="text-lg font-semibold text-white break-all">{quick.url}</div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs font-mono text-slate-400">Technical Score</div>
                <div className={`text-3xl font-bold ${quick.score >= 85 ? 'text-emerald-400' : quick.score >= 60 ? 'text-amber-400' : 'text-red-400'}`}>
                  {quick.score} / 100
                </div>
              </div>
              <button
                onClick={onOpenApp}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 border border-slate-700"
              >
                Connect GSC &amp; GA4 →
              </button>
            </div>
          </div>

          {/* Signal Pills */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <div className="text-xs text-slate-400 mb-1">Raw HTTP &amp; TTFB</div>
              <div className="text-lg font-bold text-white">HTTP {quick.http?.status} · {quick.http?.ttfbMs} ms</div>
              <div className="text-xs text-slate-400 mt-1">{quick.http?.wordCount} words in raw HTML</div>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <div className="text-xs text-slate-400 mb-1">Robots &amp; LLMs.txt</div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                <Badge ok={quick.robotsTxt?.status === 200} label={`robots.txt: ${quick.robotsTxt?.status}`} />
                <Badge ok={quick.llmsTxt?.status === 200} label={`llms.txt: ${quick.llmsTxt?.status}`} />
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <div className="text-xs text-slate-400 mb-1">Spam Param Probe (?n=...)</div>
              <div className="mt-1">
                <Badge
                  ok={quick.spamParamProbe?.status === 404 || quick.spamParamProbe?.status === 410}
                  label={`HTTP ${quick.spamParamProbe?.status} (${quick.spamParamProbe?.status === 410 ? '410 Gone' : 'Check'})`}
                />
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <div className="text-xs text-slate-400 mb-1">AI Search Crawlers</div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                <Badge ok={quick.aiBots?.OAI_SearchBot === 200} label={`OAI: ${quick.aiBots?.OAI_SearchBot}`} />
                <Badge ok={quick.aiBots?.ClaudeBot === 200} label={`Claude: ${quick.aiBots?.ClaudeBot}`} />
              </div>
            </div>
          </div>

          {dp && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
              <div className="text-xs font-mono uppercase tracking-wider text-sky-400 mb-2">Stage B Dual-Pass Render Diff</div>
              <div className="grid sm:grid-cols-3 gap-3 text-sm">
                <div><span className="text-slate-400">Raw Words:</span> <strong className="text-white">{dp.diff?.rawWordCount}</strong></div>
                <div><span className="text-slate-400">Rendered Words:</span> <strong className="text-white">{dp.diff?.renderedWordCount}</strong></div>
                <div><span className="text-slate-400">JS Render Gap:</span> <strong className={dp.diff?.hasJsRenderGap ? 'text-red-400' : 'text-emerald-400'}>{dp.diff?.hasJsRenderGap ? 'YES (Needs SSR)' : 'No'}</strong></div>
              </div>
            </div>
          )}

          {/* Schemas */}
          <div className="text-xs text-slate-300">
            <span className="text-slate-400 mr-2">Detected JSON-LD Schemas:</span>
            {quick.http?.schemaTypes?.length
              ? quick.http.schemaTypes.map((s) => (
                  <span key={s} className="inline-block mr-1.5 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/30 text-sky-300 font-mono">{s}</span>
                ))
              : <span className="text-amber-300">None detected</span>}
          </div>

          {/* Diagnostics & Patches */}
          {result?.diagnostics?.length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Actionable Diagnostics &amp; Patches</h3>
              {result.diagnostics.map((d, i) => (
                <div key={i} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300">{d.ruleCode} ({d.severity})</span>
                    {d.remediationPatch && (
                      <button
                        onClick={() => copyPatch(d.remediationPatch, i)}
                        className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300"
                      >
                        {copiedIdx === i ? 'Copied!' : 'Copy Patch'}
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-300">{d.summary}</p>
                  {d.remediationPatch && (
                    <pre className="text-xs bg-slate-900 border border-slate-800 rounded p-2.5 overflow-x-auto text-sky-200">{d.remediationPatch}</pre>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              No critical technical SEO or AI-crawler blockers detected on this URL.
            </div>
          )}
        </section>
      )}

      {/* Plans Strip */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-white">Plans for End Users, Agencies &amp; Enterprises</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLANS.map((p) => (
            <div key={p.name} className="rounded-xl border border-slate-800 bg-slate-900 p-5 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-sky-400">{p.name}</div>
                <div className="text-2xl font-bold text-white mt-1">{p.price}</div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{p.scope}</p>
              </div>
              <button
                onClick={onOpenApp}
                className="mt-4 w-full py-2 rounded-lg bg-slate-800 hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
              >
                Start 14-Day Trial
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
