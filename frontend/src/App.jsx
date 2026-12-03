import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from './services/api'
import { COLORS, hhmm, pct, watts } from './utils/format'

const MAX_POINTS = 60

function Tile({ title, className = '', children }) {
  return (
    <article className={`rounded-2xl bg-tile p-5 ${className}`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </article>
  )
}

function App() {
  const [live, setLive] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [history, setHistory] = useState([])

  useEffect(() => {
    let active = true

    const refreshLiveData = async () => {
      try {
        const data = await api.live()
        if (active) {
          setLive(data)
          setHistory((h) =>
            [...h, { t: hhmm(data.ts), load: data.load_w, pv: data.pv_w }].slice(-MAX_POINTS),
          )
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

    const net = live ? live.grid_import_w - live.grid_export_w : 0
    const selfUse = live && live.pv_w > 0
      ? Math.min(100, ((live.pv_w - live.grid_export_w) / live.pv_w) * 100)
      : 0
    const lowBattery = live && live.soc_pct < 20
  return (
  <main className="min-h-screen p-6">
    <section aria-label="Données énergétiques en direct" className="grid gap-5 lg:grid-cols-4">
      <Tile title="Consommation">
        <p className="mt-10 text-6xl font-bold">{live ? watts(live.load_w) : '—'}</p>
        <p className="mt-1 text-slate-300">maintenant</p>
        <div className="mt-6 h-1.5 rounded bg-load" />
      </Tile>

      <Tile title="Production solaire">
        <p className="mt-10 text-6xl font-bold">{live ? watts(live.pv_w) : '—'}</p>
        <p className="mt-1 text-slate-300">maintenant</p>
        <div className="mt-6 h-1.5 rounded bg-solar" />
      </Tile>

      <Tile
        title="Batterie"
        className={`border-2 ${lowBattery ? 'border-critical' : 'border-good'}`}
      >
        <p className="mt-10 text-6xl font-bold">{live ? pct(live.soc_pct) : '—'}</p>
        <p className="mt-1 text-slate-300">{lowBattery ? 'niveau faible' : 'niveau correct'}</p>
        <div className="mt-6 h-1.5 rounded bg-white/10">
          <div className="h-1.5 rounded bg-battery" style={{ width: `${live?.soc_pct ?? 0}%` }} />
        </div>
      </Tile>

      <Tile title="Réseau">
        <p className="mt-10 text-6xl font-bold">{live ? watts(Math.abs(net)) : '—'}</p>
        <p className="mt-1 text-slate-300">{net < 0 ? 'export' : 'import'}</p>
        <div className="mt-6 h-1.5 rounded bg-grid" />
      </Tile>

      <Tile title="Production vs consommation" className="lg:col-span-3">
        <div className="mt-4 h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history}>
              <CartesianGrid stroke="#ffffff22" vertical={false} />
              <XAxis dataKey="t" stroke="#cbd5e1" tick={{ fontSize: 12 }} />
              <YAxis stroke="#cbd5e1" tick={{ fontSize: 12 }} width={55} />
              <Tooltip contentStyle={{ background: '#14123a', border: 'none' }} />
              <Area type="monotone" dataKey="load" name="Consommation (W)"
                stroke={COLORS.load} fill={COLORS.load} fillOpacity={0.25} isAnimationActive={false} />
              <Area type="monotone" dataKey="pv" name="Solaire (W)"
                stroke={COLORS.solar} fill={COLORS.solar} fillOpacity={0.25} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Tile>

      <Tile title="Système">
        <p className={`mt-6 text-4xl font-bold ${unavailable ? 'text-critical' : 'text-good'}`}>
          {unavailable ? '▼ Down' : '▲ Up'}
        </p>
        <p className="mt-6 text-sm text-slate-300">Autoconsommation</p>
        <p className="text-3xl font-semibold">{live ? pct(selfUse) : '—'}</p>
      </Tile>
    </section>

    <footer className="mt-5 flex items-center justify-between text-slate-300">
      <span className="text-xl">⚡ SmartWatt — Tableau de bord énergie</span>
      <span className="text-2xl">{live ? hhmm(live.ts) : '--:--'}</span>
    </footer>
  </main>
)
}

export default App
