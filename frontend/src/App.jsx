import { useEffect, useState } from 'react'
import { api } from './services/api'
import { hhmm, pct, watts } from './utils/format'

const cardStyles = {
  load: { label: 'Consommation', color: 'text-load', value: (data) => watts(data.load_w) },
  solar: { label: 'Production solaire', color: 'text-solar', value: (data) => watts(data.pv_w) },
  battery: { label: 'Batterie', color: 'text-battery', value: (data) => pct(data.soc_pct) },
  grid: {
    label: 'Réseau',
    color: 'text-grid',
    value: (data) => watts(data.grid_import_w - data.grid_export_w),
    detail: (data) => data.grid_import_w - data.grid_export_w < 0 ? 'export' : 'import',
  },
}

function App() {
  const [live, setLive] = useState(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let active = true

    const refreshLiveData = async () => {
      try {
        const data = await api.live()
        if (active) {
          setLive(data)
          setUnavailable(false)
        }
      } catch {
        if (active) {
          setUnavailable(true)
        }
      }
    }

    refreshLiveData()
    const intervalId = setInterval(refreshLiveData, 2000)

    return () => {
      active = false
      clearInterval(intervalId)
    }
  }, [])

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-10 sm:px-8">
      <header className="mb-9">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">⚡ SmartWatt</h1>
        <p className="mt-2 text-slate-600">Suivi énergétique en temps réel</p>
      </header>

      {unavailable && (
        <p className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-critical">
          Backend injoignable : lancez uvicorn sur le port 8000
        </p>
      )}

      <section aria-label="Données énergétiques en direct" className="grid gap-4 sm:grid-cols-2">
        {Object.entries(cardStyles).map(([key, card]) => (
          <article key={key} className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-sm font-medium text-slate-600">{card.label}</h2>
            <p className={`mt-4 text-3xl font-semibold ${card.color}`}>
              {live ? card.value(live) : '—'}
            </p>
            {card.detail && live && (
              <p className="mt-1 text-sm capitalize text-slate-500">{card.detail(live)}</p>
            )}
          </article>
        ))}
      </section>

      <p className="mt-6 text-sm text-slate-500">
        Heure simulée : <span className="font-medium text-slate-700">{live ? hhmm(live.ts) : '—'}</span>
      </p>
    </main>
  )
}

export default App
