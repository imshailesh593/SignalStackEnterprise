import { useState } from 'react'
import FreeCheckView from './components/FreeCheckView'
import DashboardView from './components/DashboardView'

export default function App() {
  const [tab, setTab] = useState('check')

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center font-bold text-slate-950 text-sm">
              S
            </div>
            <div>
              <div className="font-bold text-white tracking-tight leading-none">SignalStack</div>
              <div className="text-[11px] font-mono text-slate-400">Enterprise SEO &amp; AI Visibility</div>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              onClick={() => setTab('check')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'check' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Free Site Audit (/check)
            </button>
            <button
              onClick={() => setTab('app')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'app' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              SaaS Dashboard (/app)
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">
        {tab === 'check' ? <FreeCheckView onOpenApp={() => setTab('app')} /> : <DashboardView />}
      </main>
    </div>
  )
}
