import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from './services/api'
import { COLORS, dateTime, hhmm, kwh, pct, watts } from './utils/format'

const MAX_POINTS = 60
const SCENARIOS = [
  'normal', 'sunny', 'cloudy', 'night', 'battery_low',
  'battery_full', 'surplus', 'high_load',
]
const PROFILES = [
  'fridge', 'oven', 'dishwasher', 'washing_machine', 'water_heater', 'tv',
  'lighting', 'air_conditioner', 'computer', 'router', 'ev_charger',
]
const NAV_ITEMS = [
  ['dashboard', '◫', 'Tableau de bord'],
  ['devices', '⌁', 'Appareils'],
  ['history', '▥', 'Historique'],
  ['alerts', '!', 'Alertes'],
  ['settings', '⚙', 'Paramètres'],
]

function Tile({ title, className = '', action, children }) {
  return (
    <article className={`rounded-2xl border border-blue-200 bg-tile p-5 shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </article>
  )
}

function App() {
  const [tab, setTab] = useState('dashboard')
  const [live, setLive] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [history, setHistory] = useState([])
  const [devices, setDevices] = useState([])
  const [rooms, setRooms] = useState([])
  const [alerts, setAlerts] = useState([])
  const [energyHistory, setEnergyHistory] = useState([])
  const [historyPeriod, setHistoryPeriod] = useState('day')
  const [summary, setSummary] = useState(null)
  const [summaryPeriod, setSummaryPeriod] = useState('today')
  const [threshold, setThreshold] = useState(5000)
  const [simulation, setSimulation] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deviceEditor, setDeviceEditor] = useState(null)
  const [deviceForm, setDeviceForm] = useState({
    name: '', category: '', room_id: '', plug_id: '', nominal_power_w: 100,
    profile: 'router', is_on: true, shiftable: false, max_power_w: '',
  })

  const refreshLive = async () => {
    try {
      const data = await api.live()
      setLive(data)
      setHistory((points) =>
        [...points, { t: hhmm(data.ts), load: data.load_w, pv: data.pv_w }].slice(-MAX_POINTS),
      )
      setUnavailable(false)
    } catch {
      setUnavailable(true)
    }
  }

  const refreshDevices = async () => {
    try {
      const [deviceData, roomData] = await Promise.all([api.devices(), api.rooms()])
      setDevices(deviceData)
      setRooms(roomData)
    } catch {
      setError('Impossible de charger les appareils.')
    }
  }

  const refreshAlerts = async () => {
    try {
      setAlerts(await api.alerts(false, 50))
    } catch {
      setError('Impossible de charger les alertes.')
    }
  }

  const refreshEnergyHistory = async (period = historyPeriod) => {
    try {
      const [points, totals] = await Promise.all([
        api.energyHistory(period),
        api.energySummary(summaryPeriod),
      ])
      setEnergyHistory(points.points || [])
      setSummary(totals)
    } catch {
      setError("Impossible de charger l'historique.")
    }
  }

  const refreshSettings = async () => {
    try {
      const [thresholdData, state] = await Promise.all([
        api.thresholds(),
        api.simulationState(),
      ])
      setThreshold(thresholdData.house_max_power_w)
      setSimulation(state)
    } catch {
      setError('Impossible de charger les paramètres.')
    }
  }

  useEffect(() => {
    refreshLive()
    refreshDevices()
    refreshAlerts()
    refreshSettings()
    const intervalId = setInterval(refreshLive, 2000)
    const alertIntervalId = setInterval(refreshAlerts, 5000)
    return () => {
      clearInterval(intervalId)
      clearInterval(alertIntervalId)
    }
  }, [])

  useEffect(() => {
    refreshEnergyHistory(historyPeriod)
  }, [historyPeriod, summaryPeriod])

  const net = live ? live.grid_import_w - live.grid_export_w : 0
  const selfUse = live && live.pv_w > 0
    ? Math.min(100, ((live.pv_w - live.grid_export_w) / live.pv_w) * 100)
    : 0
  const lowBattery = live && live.soc_pct < 20
  const activeAlerts = alerts.filter((alert) => !alert.acknowledged)

  const openDeviceEditor = (device = null) => {
    setDeviceEditor(device?.id || 'new')
    setDeviceForm(device ? {
      name: device.name,
      category: device.category,
      room_id: device.room_id ?? '',
      plug_id: device.plug_id,
      nominal_power_w: device.nominal_power_w,
      profile: device.profile,
      is_on: device.is_on,
      shiftable: device.shiftable,
      max_power_w: device.max_power_w ?? '',
    } : {
      name: '', category: '', room_id: '', plug_id: '', nominal_power_w: 100,
      profile: 'router', is_on: true, shiftable: false, max_power_w: '',
    })
  }

  const saveDevice = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = {
      ...deviceForm,
      room_id: deviceForm.room_id === '' ? null : Number(deviceForm.room_id),
      plug_id: deviceForm.plug_id || null,
      nominal_power_w: Number(deviceForm.nominal_power_w),
      max_power_w: deviceForm.max_power_w === '' ? null : Number(deviceForm.max_power_w),
    }
    try {
      if (deviceEditor === 'new') await api.createDevice(payload)
      else await api.updateDevice(deviceEditor, payload)
      setDeviceEditor(null)
      await refreshDevices()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Enregistrement impossible.')
    } finally {
      setBusy(false)
    }
  }

  const removeDevice = async (device) => {
    if (!window.confirm(`Supprimer ${device.name} ?`)) return
    try {
      await api.deleteDevice(device.id)
      await refreshDevices()
    } catch {
      setError('Suppression impossible.')
    }
  }

  const toggleDevice = async (device) => {
    try {
      await api.toggleDevice(device.id)
      await refreshDevices()
    } catch {
      setError('Action impossible.')
    }
  }

  const saveThreshold = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api.updateThresholds(Number(threshold))
      await refreshSettings()
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Seuil invalide.')
    } finally {
      setBusy(false)
    }
  }

  const chooseScenario = async (scenario) => {
    setBusy(true)
    try {
      setSimulation(await api.setScenario(scenario))
      await refreshLive()
    } catch {
      setError('Impossible de changer le scénario.')
    } finally {
      setBusy(false)
    }
  }

  const ackAll = async () => {
    await api.acknowledgeAllAlerts()
    await refreshAlerts()
  }

  const simulateOverload = async () => {
    setBusy(true)
    try {
      await api.simulateOverload()
      await Promise.all([refreshLive(), refreshAlerts()])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen md:pl-72">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-blue-100 bg-white px-5 py-6 shadow-[8px_0_30px_rgba(37,125,224,0.06)] md:flex">
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-xl text-white shadow-lg shadow-blue-200" aria-hidden="true">
            ⚡
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">Jumeau numérique</p>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">SmartWatt</h1>
          </div>
        </div>
        <p className="mb-3 mt-10 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Menu principal</p>
        <nav className="flex flex-col gap-1.5" aria-label="Navigation principale">
          {NAV_ITEMS.map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-current={tab === key ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${
                tab === key
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                  : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <span className={`grid h-6 w-6 place-items-center text-base ${tab === key ? 'text-white' : 'text-blue-500'}`} aria-hidden="true">{icon}</span>
              <span className="flex-1">{label}</span>
              {key === 'alerts' && activeAlerts.length > 0 && (
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] ${tab === key ? 'bg-white text-blue-700' : 'bg-red-500 text-white'}`}>
                  {activeAlerts.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-xl border border-blue-100 bg-blue-50/70 p-4">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${unavailable ? 'bg-red-500' : 'bg-emerald-500'}`} />
            <span className="text-sm font-semibold text-slate-800">{unavailable ? 'Backend hors ligne' : 'Backend connecté'}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">SmartWatt · Gestion énergétique</p>
        </div>
      </aside>

      <main className="min-h-screen p-4 sm:p-6">
        <header className="sticky top-3 z-30 mb-6 rounded-2xl border border-blue-200/80 bg-white/95 p-4 shadow-sm backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-lg text-white" aria-hidden="true">⚡</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-500">Jumeau numérique</p>
              <h1 className="font-bold tracking-tight text-slate-900">SmartWatt</h1>
            </div>
          </div>
          <nav className="mt-4 flex gap-1 overflow-x-auto rounded-xl border border-blue-100 bg-blue-50/70 p-1" aria-label="Navigation principale">
            {NAV_ITEMS.map(([key, icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? 'page' : undefined}
                aria-label={label}
                className={`relative grid h-10 min-w-10 shrink-0 place-items-center rounded-lg px-3 text-sm font-medium transition-all ${
                  tab === key ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'text-slate-600 hover:bg-white hover:text-blue-700'
                }`}
              >
                <span aria-hidden="true">{icon}</span>
                {key === 'alerts' && activeAlerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] text-white">
                    {activeAlerts.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>

      {error && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-critical/50 bg-critical/10 px-4 py-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-bold" aria-label="Fermer">×</button>
        </div>
      )}

      {tab === 'dashboard' && (
        <section aria-label="Données énergétiques en direct" className="grid gap-5 lg:grid-cols-4">
          <Tile title="Consommation">
            <p className="mt-10 text-5xl font-bold">{live ? watts(live.load_w) : '—'}</p>
            <p className="mt-1 text-slate-500">maintenant</p>
            <div className="mt-6 h-1.5 rounded bg-load" />
          </Tile>
          <Tile title="Production solaire">
            <p className="mt-10 text-5xl font-bold">{live ? watts(live.pv_w) : '—'}</p>
            <p className="mt-1 text-slate-500">maintenant</p>
            <div className="mt-6 h-1.5 rounded bg-solar" />
          </Tile>
          <Tile title="Batterie" className={`border-2 ${lowBattery ? 'border-critical' : 'border-good'}`}>
            <p className="mt-10 text-5xl font-bold">{live ? pct(live.soc_pct) : '—'}</p>
            <p className="mt-1 text-slate-500">{lowBattery ? 'niveau faible' : 'niveau correct'}</p>
            <div className="mt-6 h-1.5 rounded bg-blue-100">
              <div className="h-1.5 rounded bg-battery" style={{ width: `${live?.soc_pct ?? 0}%` }} />
            </div>
          </Tile>
          <Tile title="Réseau">
            <p className="mt-10 text-5xl font-bold">{live ? watts(Math.abs(net)) : '—'}</p>
            <p className="mt-1 text-slate-500">{net < 0 ? 'export' : 'import'}</p>
            <div className="mt-6 h-1.5 rounded bg-grid" />
          </Tile>
          <Tile title="Production vs consommation" className="lg:col-span-3">
            <div className="mt-4 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history}>
                  <CartesianGrid stroke="#dbeafe" vertical={false} />
                  <XAxis dataKey="t" stroke="#64748b" tick={{ fontSize: 12 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 12 }} width={55} />
                  <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #bfdbfe', color: '#0f172a' }} />
                  <Area type="monotone" dataKey="load" name="Consommation (W)" stroke={COLORS.load} fill={COLORS.load} fillOpacity={0.25} isAnimationActive={false} />
                  <Area type="monotone" dataKey="pv" name="Solaire (W)" stroke={COLORS.solar} fill={COLORS.solar} fillOpacity={0.25} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Tile>
          <Tile title="Système">
            <p className={`mt-6 text-4xl font-bold ${unavailable ? 'text-critical' : 'text-good'}`}>
              {unavailable ? '▼ Hors ligne' : '▲ En ligne'}
            </p>
            <p className="mt-6 text-sm text-slate-500">Autoconsommation</p>
            <p className="text-3xl font-semibold">{live ? pct(selfUse) : '—'}</p>
            <p className="mt-4 text-sm text-slate-500">{live ? live.weather : 'Météo indisponible'}</p>
          </Tile>
        </section>
      )}

      {tab === 'devices' && (
        <section>
          <Tile title="Gestion des appareils" action={
            <button type="button" onClick={() => openDeviceEditor()} className="rounded-lg bg-good px-3 py-2 text-sm">+ Ajouter</button>
          }>
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {devices.map((device) => (
                <article key={device.id} className="rounded-xl border border-blue-100 bg-blue-50/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{device.name}</h3>
                      <p className="text-sm text-slate-500">{device.room_name || 'Sans pièce'} · {device.category}</p>
                    </div>
                    <button type="button" onClick={() => toggleDevice(device)} className={`rounded-full px-3 py-1 text-xs ${device.is_on ? 'bg-good' : 'bg-slate-600'}`}>
                      {device.is_on ? 'Allumé' : 'Éteint'}
                    </button>
                  </div>
                  <div className="mt-5 flex items-end justify-between">
                    <div><p className="text-2xl font-bold">{watts(device.power_w)}</p><p className="text-xs text-slate-500">{kwh(device.energy_today_kwh)} aujourd'hui</p></div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => openDeviceEditor(device)} className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-blue-700">Modifier</button>
                      <button type="button" onClick={() => removeDevice(device)} className="rounded-lg bg-critical/20 px-3 py-2 text-sm text-critical">Supprimer</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Tile>
        </section>
      )}

      {tab === 'history' && (
        <section className="grid gap-5 lg:grid-cols-3">
          <Tile title="Période" className="lg:col-span-3">
            <div className="mt-3 flex flex-wrap gap-2">
              {['day', 'week', 'month'].map((period) => (
                <button key={period} type="button" onClick={() => setHistoryPeriod(period)} className={`rounded-lg px-3 py-2 ${historyPeriod === period ? 'bg-blue-600 text-white' : 'border border-blue-200 bg-blue-50 text-blue-700'}`}>
                  {{ day: 'Jour', week: 'Semaine', month: 'Mois' }[period]}
                </button>
              ))}
            </div>
          </Tile>
          {summary && (
            <>
              <Tile title="Consommation"><p className="mt-4 text-4xl font-bold">{kwh(summary.consumption_kwh)}</p></Tile>
              <Tile title="Production solaire"><p className="mt-4 text-4xl font-bold">{kwh(summary.production_kwh)}</p></Tile>
              <Tile title="Import / Export"><p className="mt-4 text-2xl font-bold">{kwh(summary.import_kwh)} / {kwh(summary.export_kwh)}</p></Tile>
            </>
          )}
          <Tile title="Évolution énergétique" className="lg:col-span-3">
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={energyHistory}>
                  <CartesianGrid stroke="#dbeafe" vertical={false} />
                  <XAxis dataKey="ts" stroke="#64748b" tickFormatter={(value) => hhmm(value)} />
                  <YAxis stroke="#64748b" width={55} />
                  <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #bfdbfe', color: '#0f172a' }} />
                  <Line type="monotone" dataKey="pv_w" name="Solaire (W)" stroke={COLORS.solar} dot={false} />
                  <Line type="monotone" dataKey="load_w" name="Charge (W)" stroke={COLORS.load} dot={false} />
                  <Line type="monotone" dataKey="soc_pct" name="Batterie (%)" stroke={COLORS.battery} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Tile>
          {summary?.devices && (
            <Tile title="Consommation par appareil" className="lg:col-span-3">
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.devices}>
                    <CartesianGrid stroke="#dbeafe" vertical={false} />
                    <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#64748b" />
                    <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #bfdbfe', color: '#0f172a' }} />
                    <Bar dataKey="energy_kwh" name="Énergie (kWh)" fill={COLORS.load} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Tile>
          )}
        </section>
      )}

      {tab === 'alerts' && (
        <section>
          <Tile title="Centre d'alertes" action={
            <div className="flex gap-2">
              <button type="button" onClick={simulateOverload} disabled={busy} className="rounded-lg bg-warning px-3 py-2 text-sm text-[#14123a]">Simuler surcharge</button>
              <button type="button" onClick={ackAll} disabled={!activeAlerts.length} className="rounded-lg bg-good px-3 py-2 text-sm">Tout acquitter</button>
            </div>
          }>
            <div className="mt-5 space-y-3">
              {alerts.length === 0 && <p className="text-slate-500">Aucune alerte.</p>}
              {alerts.map((alert) => (
                <article key={alert.id} className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${alert.acknowledged ? 'border-slate-200 bg-slate-50 opacity-70' : alert.severity === 'critical' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${alert.severity === 'critical' ? 'bg-critical' : 'bg-warning'}`} />
                      <h3 className="font-semibold">{alert.message}</h3>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{dateTime(alert.ts)} · {watts(alert.value_w)} / seuil {watts(alert.threshold_w)}</p>
                    {alert.culprits && <p className="mt-1 text-sm">{alert.culprits}</p>}
                  </div>
                  {!alert.acknowledged && (
                    <button type="button" onClick={async () => { await api.acknowledgeAlert(alert.id); await refreshAlerts() }} className="shrink-0 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-blue-700">Acquitter</button>
                  )}
                </article>
              ))}
            </div>
          </Tile>
        </section>
      )}

      {tab === 'settings' && (
        <section className="grid gap-5 lg:grid-cols-2">
          <Tile title="Seuil de puissance de la maison">
            <form onSubmit={saveThreshold} className="mt-5">
              <label className="block text-sm text-slate-500" htmlFor="threshold">Puissance maximale (W)</label>
              <input id="threshold" type="number" min="1" value={threshold} onChange={(event) => setThreshold(event.target.value)} className="mt-2 w-full rounded-lg border border-blue-200 bg-white px-3 py-3 text-slate-900" />
              <button type="submit" disabled={busy} className="mt-4 rounded-lg bg-good px-4 py-2">Enregistrer</button>
            </form>
          </Tile>
          <Tile title="Scénario de simulation">
            <p className="mt-2 text-sm text-slate-500">Scénario actif : {simulation?.scenario || '—'}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {SCENARIOS.map((scenario) => (
                <button key={scenario} type="button" disabled={busy} onClick={() => chooseScenario(scenario)} className={`rounded-lg px-3 py-2 text-sm ${simulation?.scenario === scenario ? 'bg-blue-600 text-white' : 'border border-blue-200 bg-blue-50 text-blue-700'}`}>
                  {scenario}
                </button>
              ))}
            </div>
          </Tile>
        </section>
      )}

      {deviceEditor !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Éditeur d'appareil">
          <form onSubmit={saveDevice} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-blue-300 bg-tile p-5 text-slate-900 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{deviceEditor === 'new' ? 'Ajouter un appareil' : 'Modifier l’appareil'}</h2>
              <button type="button" onClick={() => setDeviceEditor(null)} aria-label="Fermer">×</button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ['name', 'Nom', 'text'],
                ['category', 'Catégorie', 'text'],
                ['plug_id', 'Identifiant prise', 'text'],
                ['nominal_power_w', 'Puissance nominale (W)', 'number'],
                ['max_power_w', 'Puissance maximale (W)', 'number'],
              ].map(([field, label, type]) => (
                <label key={field} className="text-sm text-slate-500">
                  {label}
                  <input type={type} required={field === 'name' || field === 'category' || field === 'nominal_power_w'} value={deviceForm[field]} onChange={(event) => setDeviceForm({ ...deviceForm, [field]: event.target.value })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900" />
                </label>
              ))}
              <label className="text-sm text-slate-500">Pièce
                <select value={deviceForm.room_id} onChange={(event) => setDeviceForm({ ...deviceForm, room_id: event.target.value })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900">
                  <option value="">Sans pièce</option>
                  {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                </select>
              </label>
              <label className="text-sm text-slate-500">Profil
                <select value={deviceForm.profile} onChange={(event) => setDeviceForm({ ...deviceForm, profile: event.target.value })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900">
                  {PROFILES.map((profile) => <option key={profile} value={profile}>{profile}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deviceForm.is_on} onChange={(event) => setDeviceForm({ ...deviceForm, is_on: event.target.checked })} /> Allumé</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deviceForm.shiftable} onChange={(event) => setDeviceForm({ ...deviceForm, shiftable: event.target.checked })} /> Déplaçable</label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setDeviceEditor(null)} className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-blue-700">Annuler</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-good px-4 py-2">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      <footer className="mt-5 flex items-center justify-between text-slate-500">
        <span className="text-sm sm:text-lg">SmartWatt — Gestion énergétique</span>
        <span>{live ? hhmm(live.ts) : '--:--'}</span>
      </footer>
      </main>
    </div>
  )
}

export default App
