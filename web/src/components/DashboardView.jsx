import { useState, useEffect } from 'react'
import SeoPanel from './SeoPanel.jsx'

export default function DashboardView() {
  const [token, setToken] = useState(() => localStorage.getItem('ss_token') || '')
  const [mode, setMode] = useState('login')
  const [authForm, setAuthForm] = useState({ tenantName: '', email: '', password: '' })
  const [authErr, setAuthErr] = useState('')

  const [properties, setProperties] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [newProp, setNewProp] = useState({ gscSiteUrl: 'sc-domain:mavericinfotech.in', canonicalOrigin: 'https://mavericinfotech.in' })
  const [health, setHealth] = useState(null)
  const [urls, setUrls] = useState([])
  const [performance, setPerformance] = useState(null)
  const [diagnostics, setDiagnostics] = useState([])
  const [subdomains, setSubdomains] = useState(null)
  const [statusMsg, setStatusMsg] = useState('')
  const [subTab, setSubTab] = useState('overview')

  // Sprint 3 state
  const [digest, setDigest] = useState(null)
  const [decay, setDecay] = useState([])
  const [competitors, setCompetitors] = useState([])
  const [compInput, setCompInput] = useState('')
  const [ragQuestion, setRagQuestion] = useState('')
  const [ragAnswer, setRagAnswer] = useState(null)
  const [billing, setBilling] = useState(null)
  const [plans, setPlans] = useState([])
  const [addonPacks, setAddonPacks] = useState([])
  const [cmsBundle, setCmsBundle] = useState(null)

  const api = async (path, opts = {}) => {
    const res = await fetch(path, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
    return data
  }

  useEffect(() => {
    if (!token) return
    api('/v1/properties')
      .then((d) => {
        setProperties(d.properties || [])
        if (d.properties?.[0] && !selectedId) setSelectedId(d.properties[0].id)
      })
      .catch((e) => setStatusMsg(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!token || !selectedId) return
    Promise.all([
      api(`/v1/properties/${selectedId}/health`),
      api(`/v1/properties/${selectedId}/urls`),
      api(`/v1/properties/${selectedId}/diagnostics`),
      api(`/v1/properties/${selectedId}/digest`),
      api(`/v1/properties/${selectedId}/decay`),
      api(`/v1/properties/${selectedId}/competitors`),
      api(`/v1/properties/${selectedId}/performance`),
    ])
      .then(([h, u, d, dig, dec, comp, perf]) => {
        setPerformance(perf)
        setHealth(h)
        setUrls(u.urls || [])
        setDiagnostics(d.diagnostics || [])
        setDigest(dig)
        setDecay(dec.decayingPages || [])
        setCompetitors(comp.snapshots || [])
      })
      .catch((e) => setStatusMsg(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, selectedId])

  useEffect(() => {
    if (!token) return
    Promise.all([api('/v1/billing/subscription'), api('/v1/billing/plans')])
      .then(([sub, p]) => {
        setBilling(sub)
        setPlans(p.plans || [])
        setAddonPacks(p.addonPacks || [])
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const handleAuth = async (e) => {
    e.preventDefault()
    setAuthErr('')
    try {
      const path = mode === 'register' ? '/v1/auth/register' : '/v1/auth/login'
      const data = await api(path, { method: 'POST', body: JSON.stringify(authForm) })
      localStorage.setItem('ss_token', data.token)
      setToken(data.token)
    } catch (err) {
      setAuthErr(err.message)
    }
  }

  const handleAddProperty = async (e) => {
    e.preventDefault()
    setStatusMsg('')
    try {
      const p = await api('/v1/properties', { method: 'POST', body: JSON.stringify(newProp) })
      setProperties((prev) => [p, ...prev])
      setSelectedId(p.id)
      setStatusMsg('Property added.')
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleSync = async () => {
    if (!selectedId) return
    setStatusMsg('Queueing sync...')
    try {
      const res = await api(`/v1/properties/${selectedId}/sync`, { method: 'POST', body: JSON.stringify({ withPlaywright: false }) })
      setStatusMsg(`Sync queued (${res.mode} · ${res.jobId}). Refresh in a few seconds.`)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleScanSubdomains = async () => {
    const prop = properties.find((p) => p.id === selectedId)
    const domain = prop ? new URL(prop.canonical_origin).hostname : 'mavericinfotech.in'
    try {
      const res = await api(`/v1/subdomains/scan?domain=${encodeURIComponent(domain)}`)
      setSubdomains(res.subdomains || [])
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleScanCompetitor = async (e) => {
    e.preventDefault()
    if (!selectedId || !compInput.trim()) return
    setStatusMsg('Scanning competitor AI & Schema signals...')
    try {
      const snap = await api(`/v1/properties/${selectedId}/competitors/scan`, {
        method: 'POST',
        body: JSON.stringify({ competitorDomain: compInput.trim() }),
      })
      setCompetitors((prev) => [{
        competitor_domain: snap.competitorDomain,
        ai_citation_share: snap.aiCitationShare,
        schema_types: snap.schemaTypes,
        captured_at: snap.capturedAt,
      }, ...prev])
      setCompInput('')
      setStatusMsg(`Scanned ${snap.competitorDomain} (AI Readiness: ${snap.aiCitationShare}%).`)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleRagIndex = async () => {
    if (!selectedId) return
    setStatusMsg('Indexing property URLs & diagnostics into RAG knowledge store...')
    try {
      const res = await api(`/v1/properties/${selectedId}/rag/index`, { method: 'POST' })
      setStatusMsg(`Indexed ${res.indexed} knowledge chunks.`)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleRagAsk = async (e) => {
    e.preventDefault()
    if (!selectedId || !ragQuestion.trim()) return
    try {
      const res = await api(`/v1/properties/${selectedId}/rag/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: ragQuestion.trim() }),
      })
      setRagAnswer(res)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleCheckout = async (planId) => {
    try {
      const res = await api('/v1/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId, provider: 'razorpay', currency: 'INR' }),
      })
      setStatusMsg(`14-day reverse trial started for ${res.plan.toUpperCase()} (Session: ${res.sessionId}).`)
      const sub = await api('/v1/billing/subscription')
      setBilling(sub)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleTopup = async (packId) => {
    try {
      const res = await api('/v1/billing/credits/topup', {
        method: 'POST',
        body: JSON.stringify({ packId }),
      })
      setStatusMsg(`Added ${res.added} ${res.creditType} credits (Balance: ${res.balance}).`)
      const sub = await api('/v1/billing/subscription')
      setBilling(sub)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleLoadCmsBundle = async () => {
    if (!selectedId) return
    try {
      const res = await api(`/v1/properties/${selectedId}/cms-bundle`)
      setCmsBundle(res)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  const handleDownloadCsv = async () => {
    if (!selectedId) return
    try {
      const res = await fetch(`/v1/properties/${selectedId}/export?format=csv`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const csv = await res.text()
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `signalstack-${selectedId}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setStatusMsg(err.message)
    }
  }

  if (!token) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border border-slate-800 bg-slate-900 p-7">
        <div className="flex gap-2 mb-5">
          <button
            onClick={() => setMode('login')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold ${mode === 'login' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          >
            Sign In
          </button>
          <button
            onClick={() => setMode('register')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold ${mode === 'register' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          >
            Create Workspace
          </button>
        </div>
        <form onSubmit={handleAuth} className="space-y-3">
          {mode === 'register' && (
            <input
              type="text"
              required
              placeholder="Company / Agency Name"
              value={authForm.tenantName}
              onChange={(e) => setAuthForm({ ...authForm, tenantName: e.target.value })}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
            />
          )}
          <input
            type="email"
            required
            placeholder="Work Email"
            value={authForm.email}
            onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={authForm.password}
            onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
          />
          {authErr && <div className="text-xs text-red-300">{authErr}</div>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
            {mode === 'register' ? 'Create SignalStack Account' : 'Sign In'}
          </button>
        </form>
        <p className="text-[11px] text-slate-400 mt-4">
          Requires PostgreSQL configured via <code>DATABASE_URL</code> and <code>npm run migrate</code>.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            {properties.length === 0 && <option value="">No properties yet</option>}
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.gsc_site_url}</option>
            ))}
          </select>
          <button onClick={handleSync} disabled={!selectedId} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-40">
            Run Sync
          </button>
          <button onClick={handleScanSubdomains} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300">
            Scan Subdomains
          </button>
        </div>
        <button
          onClick={() => { localStorage.removeItem('ss_token'); setToken('') }}
          className="text-xs text-slate-400 hover:text-white"
        >
          Sign Out
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">{statusMsg}</div>
      )}

      {/* Sprint 3 Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          ['overview', 'Overview & Decay'],
          ['competitors', 'Competitors & AI SoV'],
          ['copilot', 'RAG SEO Copilot'],
          ['exports', 'CMS Bundle & BI Export'],
          ['billing', 'Billing & Credits'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === id ? 'bg-blue-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <>

      <SeoPanel performance={performance} issues={diagnostics} />

      {/* Add Property */}
      <form onSubmit={handleAddProperty} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 grid sm:grid-cols-3 gap-3">
        <input
          type="text"
          required
          placeholder="GSC Site URL (e.g. sc-domain:example.com)"
          value={newProp.gscSiteUrl}
          onChange={(e) => setNewProp({ ...newProp, gscSiteUrl: e.target.value })}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
        />
        <input
          type="url"
          required
          placeholder="Canonical Origin (https://example.com)"
          value={newProp.canonicalOrigin}
          onChange={(e) => setNewProp({ ...newProp, canonicalOrigin: e.target.value })}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
        />
        <button type="submit" className="rounded-lg bg-slate-800 hover:bg-blue-600 text-xs font-semibold text-white py-2">
          + Add Property
        </button>
      </form>

      {health && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="text-xs text-slate-400">Health Score</div>
            <div className="text-3xl font-bold text-emerald-400 mt-1">{health.healthScore} / 100</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="text-xs text-slate-400">Tracked URLs</div>
            <div className="text-3xl font-bold text-white mt-1">{health.trackedUrls}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="text-xs text-slate-400">Open Diagnostics</div>
            <div className="text-3xl font-bold text-amber-400 mt-1">{diagnostics.length}</div>
          </div>
        </div>
      )}

      {subdomains && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="text-sm font-bold text-white mb-3">Subdomain DNS &amp; robots.txt Health</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs font-mono">
            {subdomains.map((s) => (
              <div key={s.host} className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                <div className="text-white truncate">{s.host}</div>
                <div className={s.dnsStatus === 'OK' ? 'text-emerald-400' : 'text-slate-400'}>
                  {s.dnsStatus} {s.robotsStatus !== null ? `· robots:${s.robotsStatus}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* URL Explorer */}
      {urls.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 overflow-x-auto">
          <h3 className="text-sm font-bold text-white mb-3">Tracked URLs (Priority Tiered)</h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Tier</th>
                <th className="py-2 pr-4">URL</th>
                <th className="py-2 pr-4">HTTP</th>
                <th className="py-2 pr-4">Raw Words</th>
                <th className="py-2">Schemas</th>
              </tr>
            </thead>
            <tbody>
              {urls.map((u) => (
                <tr key={u.id} className="border-b border-slate-800/60">
                  <td className="py-2 pr-4 font-mono text-sky-400">T{u.tier}</td>
                  <td className="py-2 pr-4 text-white max-w-md truncate">{u.url}</td>
                  <td className="py-2 pr-4 font-mono">{u.http_status ?? '—'}</td>
                  <td className="py-2 pr-4 font-mono">{u.raw_word_count ?? '—'}</td>
                  <td className="py-2 text-slate-300">{(u.schema_types || []).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {digest && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Monday Morning ROI Digest</div>
          <div className="text-sm font-semibold text-white mt-1">{digest.summaryLine}</div>
          <div className="text-xs text-slate-300 mt-1">Next Best Action: {digest.nextBestAction}</div>
        </div>
      )}

      {decay.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900 p-5">
          <h3 className="text-sm font-bold text-amber-300 mb-2">Content Decay Alerts (30d vs Prior 30d)</h3>
          <div className="space-y-2 text-xs">
            {decay.map((d) => (
              <div key={d.url} className="rounded-lg bg-slate-950 border border-slate-800 p-3 flex flex-wrap justify-between gap-2">
                <span className="text-white font-mono">{d.url}</span>
                <span className="text-amber-400 font-semibold">-{d.dropPct}% clicks ({d.priorClicks} → {d.recentClicks})</span>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}

      {subTab === 'competitors' && (
        <div className="space-y-4">
          <form onSubmit={handleScanCompetitor} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap gap-3">
            <input
              type="text"
              required
              placeholder="Competitor domain (e.g. rivalagency.in)"
              value={compInput}
              onChange={(e) => setCompInput(e.target.value)}
              className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button type="submit" disabled={!selectedId} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-40">
              Scan Competitor AI Readiness
            </button>
          </form>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="text-sm font-bold text-white mb-3">Competitor &amp; AI Share-of-Voice Snapshots</h3>
            {competitors.length === 0 ? (
              <p className="text-xs text-slate-400">No competitor snapshots yet. Scan a domain above to benchmark schema &amp; AI-bot openness.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {competitors.map((c, idx) => (
                  <div key={`${c.competitor_domain}-${idx}`} className="rounded-lg bg-slate-950 border border-slate-800 p-3 flex flex-wrap justify-between gap-2">
                    <span className="text-white font-semibold">{c.competitor_domain}</span>
                    <span className="text-sky-400 font-mono">AI Readiness: {c.ai_citation_share}%</span>
                    <span className="text-slate-400">Schemas: {(c.schema_types || []).join(', ') || 'None'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'copilot' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Grounded RAG SEO Copilot</h3>
              <p className="text-xs text-slate-400">Answers strictly from your indexed URL snapshots &amp; diagnostic patches.</p>
            </div>
            <button onClick={handleRagIndex} disabled={!selectedId} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 disabled:opacity-40">
              Index Property Knowledge
            </button>
          </div>
          <form onSubmit={handleRagAsk} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex gap-3">
            <input
              type="text"
              required
              placeholder="Ask e.g. Which pages have missing schema or JS render gaps?"
              value={ragQuestion}
              onChange={(e) => setRagQuestion(e.target.value)}
              className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button type="submit" disabled={!selectedId} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-40">
              Ask Copilot
            </button>
          </form>
          {ragAnswer && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-2">
              <div className="text-xs font-semibold text-emerald-400">
                {ragAnswer.grounded ? 'Grounded Answer' : 'No Indexed Matches'}
              </div>
              <pre className="whitespace-pre-wrap text-xs text-slate-200 font-sans">{ragAnswer.answer}</pre>
            </div>
          )}
        </div>
      )}

      {subTab === 'exports' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Zero-Code CMS Patch Bundle &amp; BI Export</h3>
              <p className="text-xs text-slate-400">Generate .htaccess 410 rules, AI-ready robots.txt, llms.txt, JSON-LD, or export CSV for Looker/BigQuery.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleLoadCmsBundle} disabled={!selectedId} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-40">
                Generate CMS Bundle
              </button>
              <button onClick={handleDownloadCsv} disabled={!selectedId} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 disabled:opacity-40">
                Download CSV Export
              </button>
            </div>
          </div>
          {cmsBundle && (
            <div className="grid lg:grid-cols-2 gap-4">
              {[
                ['.htaccess (410 Gone + HTTPS)', cmsBundle.htaccess],
                ['robots.txt (AI Search Openness)', cmsBundle.robotsTxt],
                ['llms.txt (AI Citation Summary)', cmsBundle.llmsTxt],
                ['Organization JSON-LD', cmsBundle.jsonLd],
              ].map(([title, content]) => (
                <div key={title} className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">{title}</span>
                    <button
                      onClick={() => { navigator.clipboard?.writeText(content); setStatusMsg(`Copied ${title}.`) }}
                      className="text-[11px] text-sky-400 hover:text-sky-300"
                    >
                      Copy
                    </button>
                  </div>
                  <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 overflow-x-auto">{content}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'billing' && (
        <div className="space-y-4">
          {billing && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400">Current Plan</div>
                <div className="text-xl font-bold text-white uppercase">{billing.plan} ({billing.maxProperties} properties)</div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {(billing.credits || []).map((c) => (
                  <span key={c.credit_type} className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-sky-300 font-mono">
                    {c.credit_type}: {c.balance}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {plans.map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col justify-between">
                <div>
                  <div className="text-sm font-bold text-white">{p.name}</div>
                  <div className="text-lg font-bold text-emerald-400 mt-1">₹{p.inrMonthly.toLocaleString()}/mo</div>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
                    {p.features.map((f) => <li key={f}>• {f}</li>)}
                  </ul>
                </div>
                <button
                  onClick={() => handleCheckout(p.id)}
                  className="mt-4 w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  Start 14-Day Trial
                </button>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="text-sm font-bold text-white mb-3">Metered Add-On Packs</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              {addonPacks.map((pack) => (
                <div key={pack.id} className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">{pack.label}</div>
                    <div className="text-sm font-bold text-sky-400 mt-1">₹{pack.inrPrice}</div>
                  </div>
                  <button
                    onClick={() => handleTopup(pack.id)}
                    className="mt-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                  >
                    Top Up Credits
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
