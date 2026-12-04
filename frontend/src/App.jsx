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
import ChatbotPage from './pages/ChatbotPage'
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
  ['assistant', '✦', 'Assistant'],
  ['settings', '⚙', 'Paramètres'],
]

// Anciennes clés localStorage des tarifs -> champs de /api/settings.
const LEGACY_RATE_KEYS = {
  'smartwatt.importRate': 'tariff_eur_kwh',
  'smartwatt.exportRate': 'export_credit_eur_kwh',
  'smartwatt.carbonFactor': 'grid_co2_kg_kwh',
}

// Migration unique : si des tarifs existent encore dans ce navigateur, on les
// envoie au backend puis on les supprime. En cas d'échec, on les restaure.
async function migrateLegacyRates(serverSettings) {
  const legacy = {}
  for (const [key, field] of Object.entries(LEGACY_RATE_KEYS)) {
    const stored = window.localStorage.getItem(key)
    const value = Number(stored)
    if (stored !== null && Number.isFinite(value) && value >= 0) legacy[key] = { field, value, stored }
  }
  if (Object.keys(legacy).length === 0) return serverSettings
  Object.keys(legacy).forEach((key) => window.localStorage.removeItem(key))
  const merged = { ...serverSettings }
  Object.values(legacy).forEach(({ field, value }) => { merged[field] = value })
  try {
    return await api.updateSettings(merged)
  } catch (error) {
    Object.entries(legacy).forEach(([key, { stored }]) => window.localStorage.setItem(key, stored))
    throw error
  }
}

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

function Tile({ title, className = '', action, children }) {
  return (
    <article className={`min-w-0 rounded-lg border border-blue-200 bg-tile p-3 shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </article>
  )
}

function App() {
  const [tab, setTab] = useState('dashboard')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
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
  const [importRate, setImportRate] = useState('0.25')
  const [exportRate, setExportRate] = useState('0')
  const [carbonFactor, setCarbonFactor] = useState('0.4')
  const [ratesSaved, setRatesSaved] = useState(false)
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

  const applyRates = (rates) => {
    setImportRate(String(rates.tariff_eur_kwh))
    setExportRate(String(rates.export_credit_eur_kwh))
    setCarbonFactor(String(rates.grid_co2_kg_kwh))
  }

  const refreshRates = async () => {
    try {
      applyRates(await migrateLegacyRates(await api.settings()))
    } catch {
      setError('Impossible de charger les tarifs.')
    }
  }

  useEffect(() => {
    refreshLive()
    refreshDevices()
    refreshAlerts()
    refreshSettings()
    refreshRates()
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
  const estimatedCost = summary
    ? summary.import_kwh * Number(importRate) - summary.export_kwh * Number(exportRate)
    : null
  const estimatedEmissions = summary ? summary.import_kwh * Number(carbonFactor) : null
  const avoidedEmissions = summary
    ? Math.max(summary.production_kwh - summary.export_kwh, 0) * Number(carbonFactor)
    : null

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

  const saveRates = async (event) => {
    event.preventDefault()
    const values = [importRate, exportRate, carbonFactor].map(Number)
    if (values.some((value) => !Number.isFinite(value) || value < 0)) {
      setError('Les tarifs et le facteur carbone doivent être des nombres positifs ou nuls.')
      return
    }
    setBusy(true)
    try {
      applyRates(await api.updateSettings({
        tariff_eur_kwh: values[0],
        export_credit_eur_kwh: values[1],
        grid_co2_kg_kwh: values[2],
      }))
      setRatesSaved(true)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.status === 422 ? 'Valeurs refusées par le serveur.' : 'Enregistrement des tarifs impossible.')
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
    <div className="min-h-screen xl:pl-72">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-72 flex-col border-r border-blue-100 bg-white px-5 py-6 shadow-[8px_0_30px_rgba(37,125,224,0.06)] xl:flex">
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
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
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
      </aside>

      <main className="flex min-h-screen min-w-0 flex-col p-3 sm:p-4">
        <header className="sticky top-2 z-50 mb-4 rounded-lg border border-blue-200/80 bg-white/95 p-2.5 shadow-sm backdrop-blur-xl xl:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-lg text-white" aria-hidden="true">⚡</div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-500">Jumeau numérique</p>
                <h1 className="font-bold tracking-tight text-slate-900">SmartWatt</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((open) => !open)}
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
              aria-label={mobileNavOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-blue-200 bg-blue-50 text-xl text-blue-700 hover:bg-blue-100"
            >
              {mobileNavOpen ? '×' : '☰'}
            </button>
          </div>
          {mobileNavOpen && (
            <nav id="mobile-navigation" className="absolute left-2 right-2 top-full z-50 mt-2 flex flex-col gap-1 rounded-xl border border-blue-100 bg-white p-2 shadow-lg shadow-blue-900/10" aria-label="Navigation principale">
              {NAV_ITEMS.map(([key, icon, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTab(key)
                    setMobileNavOpen(false)
                  }}
                  aria-current={tab === key ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium ${
                    tab === key ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-blue-50'
                  }`}
                >
                  <span className={`grid h-6 w-6 place-items-center ${tab === key ? 'text-white' : 'text-blue-600'}`} aria-hidden="true">{icon}</span>
                  <span className="flex-1">{label}</span>
                  {key === 'alerts' && activeAlerts.length > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[10px] text-white">
                      {activeAlerts.length}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          )}
        </header>

      {error && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-critical/50 bg-critical/10 px-4 py-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-bold" aria-label="Fermer">×</button>
        </div>
      )}

      {tab === 'dashboard' && (
        <section aria-label="Données énergétiques en direct" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
          <Tile title="Consommation">
            <p className="mt-4 text-2xl font-bold">{live ? watts(live.load_w) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">maintenant</p>
            <div className="mt-4 h-1 rounded bg-load" />
          </Tile>
          <Tile title="Production solaire">
            <p className="mt-4 text-2xl font-bold">{live ? watts(live.pv_w) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">maintenant</p>
            <div className="mt-4 h-1 rounded bg-solar" />
          </Tile>
          <Tile title="Batterie" className={`border-2 ${lowBattery ? 'border-critical' : 'border-good'}`}>
            <p className="mt-4 text-2xl font-bold">{live ? pct(live.soc_pct) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">{lowBattery ? 'niveau faible' : 'niveau correct'}</p>
            <div className="mt-4 h-1 rounded bg-blue-100">
              <div className="h-1 rounded bg-battery" style={{ width: `${live?.soc_pct ?? 0}%` }} />
            </div>
          </Tile>
          <Tile title="Réseau">
            <p className="mt-4 text-2xl font-bold">{live ? watts(Math.abs(net)) : '—'}</p>
            <p className="mt-1 text-xs text-slate-500">{net < 0 ? 'export' : 'import'}</p>
            <div className="mt-4 h-1 rounded bg-grid" />
          </Tile>
          <Tile title="Production vs consommation" className="min-[420px]:col-span-2 xl:col-span-3">
            <div className="mt-2 h-44">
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
            <p className={`mt-3 text-xl font-bold ${unavailable ? 'text-critical' : 'text-good'}`}>
              {unavailable ? '▼ Hors ligne' : '▲ En ligne'}
            </p>
            <p className="mt-4 text-xs text-slate-500">Autoconsommation</p>
            <p className="text-xl font-semibold">{live ? pct(selfUse) : '—'}</p>
            <p className="mt-3 text-xs text-slate-500">{live ? live.weather : 'Météo indisponible'}</p>
          </Tile>
        </section>
      )}

      {tab === 'devices' && (
        <section>
          <Tile title="Gestion des appareils" action={
            <button type="button" onClick={() => openDeviceEditor()} className="rounded-lg bg-good px-3 py-2 text-sm">+ Ajouter</button>
          }>
            <div className="mt-4 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {devices.map((device) => (
                <article key={device.id} className="rounded-lg border border-blue-100 bg-blue-50/40 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{device.name}</h3>
                      <p className="text-sm text-slate-500">{device.room_name || 'Sans pièce'} · {device.category}</p>
                    </div>
                    <button type="button" onClick={() => toggleDevice(device)} className={`rounded-full px-3 py-1 text-xs ${device.is_on ? 'bg-good' : 'bg-slate-600'}`}>
                      {device.is_on ? 'Allumé' : 'Éteint'}
                    </button>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div><p className="text-xl font-bold">{watts(device.power_w)}</p><p className="text-xs text-slate-500">{kwh(device.energy_today_kwh)} aujourd'hui</p></div>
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
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Tile title="Période" className="sm:col-span-2 xl:col-span-3">
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="mb-2 text-sm text-slate-500">Graphiques d'énergie</p>
                <div className="flex flex-wrap gap-2">
                  {['day', 'week', 'month'].map((period) => (
                    <button key={period} type="button" onClick={() => setHistoryPeriod(period)} className={`rounded-lg px-3 py-2 ${historyPeriod === period ? 'bg-blue-600 text-white' : 'border border-blue-200 bg-blue-50 text-blue-700'}`}>
                      {{ day: 'Jour', week: 'Semaine', month: 'Mois' }[period]}
                    </button>
                  ))}
                </div>
              </div>
              <label className="text-sm text-slate-500">
                Bilan, coût et carbone
                <select value={summaryPeriod} onChange={(event) => setSummaryPeriod(event.target.value)} className="mt-1 block rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900">
                  <option value="today">Aujourd'hui</option>
                  <option value="yesterday">Hier</option>
                  <option value="week">7 derniers jours</option>
                  <option value="month">30 derniers jours</option>
                </select>
              </label>
            </div>
          </Tile>
          {summary && (
            <>
              <Tile title="Consommation"><p className="mt-2 text-xl font-bold">{kwh(summary.consumption_kwh)}</p></Tile>
              <Tile title="Production solaire"><p className="mt-2 text-xl font-bold">{kwh(summary.production_kwh)}</p></Tile>
              <Tile title="Import / Export"><p className="mt-2 text-lg font-bold">{kwh(summary.import_kwh)} / {kwh(summary.export_kwh)}</p></Tile>
              <Tile title="Coût énergétique estimé">
                <p className="mt-2 text-xl font-bold text-blue-700">{euro.format(estimatedCost)}</p>
                <p className="mt-2 text-sm text-slate-500">Après crédit estimé pour l'énergie exportée</p>
              </Tile>
              <Tile title="Émissions du réseau">
                <p className="mt-2 text-xl font-bold">{decimal.format(estimatedEmissions)} kg</p>
                <p className="mt-2 text-sm text-slate-500">CO₂ estimé pour l'électricité importée</p>
              </Tile>
              <Tile title="Émissions solaires évitées">
                <p className="mt-2 text-xl font-bold text-good">{decimal.format(avoidedEmissions)} kg</p>
                <p className="mt-2 text-sm text-slate-500">Estimation basée sur le solaire autoconsommé</p>
              </Tile>
            </>
          )}
          <Tile title="Évolution énergétique" className="sm:col-span-2 xl:col-span-3">
            <div className="mt-2 h-52">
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
            <Tile title="Consommation par appareil" className="sm:col-span-2 xl:col-span-3">
              <div className="mt-2 h-52">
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
        <section className="grid gap-3 lg:grid-cols-2">
          <Tile title="Seuil de puissance de la maison">
            <form onSubmit={saveThreshold} className="mt-5">
              <label className="block text-sm text-slate-500" htmlFor="threshold">Puissance maximale (W)</label>
              <input id="threshold" type="number" min="1" value={threshold} onChange={(event) => setThreshold(event.target.value)} className="mt-2 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900" />
              <button type="submit" disabled={busy} className="mt-4 rounded-lg bg-good px-4 py-2">Enregistrer</button>
            </form>
          </Tile>
          <Tile title="Tarifs et facteur carbone">
            <p className="mt-2 text-sm text-slate-500">
              Ces valeurs servent à estimer le coût et l'impact dans l'historique et dans les réponses de l'assistant. Elles sont enregistrées sur le serveur.
            </p>
            <form onSubmit={saveRates} className="mt-5 space-y-4">
              <label className="block text-sm text-slate-600" htmlFor="import-rate">
                Tarif d'achat (€/kWh)
                <input id="import-rate" type="number" min="0" step="0.001" required value={importRate} onChange={(event) => { setImportRate(event.target.value); setRatesSaved(false) }} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900" />
              </label>
              <label className="block text-sm text-slate-600" htmlFor="export-rate">
                Crédit d'export (€/kWh)
                <input id="export-rate" type="number" min="0" step="0.001" required value={exportRate} onChange={(event) => { setExportRate(event.target.value); setRatesSaved(false) }} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900" />
              </label>
              <label className="block text-sm text-slate-600" htmlFor="carbon-factor">
                Intensité carbone du réseau (kg CO₂/kWh)
                <input id="carbon-factor" type="number" min="0" step="0.001" required value={carbonFactor} onChange={(event) => { setCarbonFactor(event.target.value); setRatesSaved(false) }} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-slate-900" />
              </label>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">Enregistrer</button>
                {ratesSaved && <span role="status" className="text-sm text-good">Valeurs enregistrées</span>}
              </div>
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

      {/* Toujours monté (simplement masqué) pour conserver la conversation quand on change d'onglet. */}
      <div hidden={tab !== 'assistant'}>
        <ChatbotPage />
      </div>

      {deviceEditor !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Éditeur d'appareil">
          <form onSubmit={saveDevice} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-blue-300 bg-tile p-4 text-slate-900 shadow-xl">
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

      <footer className="mt-auto flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
        <span>SmartWatt · Gestion énergétique</span>
        <span>{live ? `Mis à jour à ${hhmm(live.ts)}` : '--:--'}</span>
      </footer>
      </main>
    </div>
  )
}

export default App
