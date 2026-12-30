// Score, search performance and open issues for the selected website.
const change = (now, before) => {
  if (!before) return ''
  const pct = Math.round(((now - before) / before) * 100)
  return `${pct >= 0 ? '+' : ''}${pct}% on the 28 days before`
}

function Stat({ label, value, note }) {
  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="text-2xl font-bold text-white mt-1">{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{note}</div>
    </div>
  )
}

function Top({ title, rows }) {
  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 min-w-0">
      <div className="text-xs font-semibold text-white mb-2">{title}</div>
      {rows.length === 0 && <div className="text-[11px] text-slate-500">No Search Console data yet.</div>}
      {rows.map((r) => (
        <div key={r.key} className="flex justify-between gap-3 text-[11px] text-slate-300 py-1">
          <span className="truncate" title={r.key}>{r.key}</span>
          <span className="shrink-0 text-slate-400">{r.clicks} clicks · pos {r.position}</span>
        </div>
      ))}
    </div>
  )
}

export default function SeoPanel({ performance, issues }) {
  if (!performance) return null
  const { current, previous, scores, topQueries, topPages } = performance
  const latest = scores[0]
  const rank = ['critical', 'high', 'medium', 'low']
  const open = issues.filter((i) => i.status !== 'resolved').sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity))
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="grid sm:grid-cols-4 gap-3">
        <Stat label="Site score" value={latest ? `${latest.score}/100` : '–'} note={latest ? `${latest.pages_checked} pages checked` : 'Run a sync'} />
        <Stat label="Clicks, 28 days" value={current.clicks} note={change(current.clicks, previous.clicks)} />
        <Stat label="Impressions" value={current.impressions} note={change(current.impressions, previous.impressions)} />
        <Stat label="Average position" value={current.position ?? '–'} note={previous.position ? `was ${previous.position}` : ''} />
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Top title="Top search terms" rows={topQueries} />
        <Top title="Top pages" rows={topPages} />
      </div>
      <div>
        <div className="text-xs font-semibold text-white mb-2">Open issues ({open.length})</div>
        {open.map((i) => (
          <details key={i.id} className="border-t border-slate-800 py-2 text-xs text-slate-300">
            <summary className="cursor-pointer">
              <span className="uppercase text-[10px] text-sky-400 mr-2">{i.severity}</span>{i.summary}
            </summary>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-500 break-all">
              {(i.details || []).map((d) => <li key={d}>{d}</li>)}
            </ul>
          </details>
        ))}
      </div>
    </div>
  )
}
