import { useState, useEffect } from 'react'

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
  const [diagnostics, setDiagnostics] = useState([])
  const [subdomains, setSubdomains] = useState(null)
  const [statusMsg, setStatusMsg] = useState('')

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
    ])
      .then(([h, u, d]) => {
        setHealth(h)
        setUrls(u.urls || [])
        setDiagnostics(d.diagnostics || [])
      })
      .catch((e) => setStatusMsg(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, selectedId])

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
    </div>
  )
}
