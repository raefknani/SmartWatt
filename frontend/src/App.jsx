import { RefreshCw, TriangleAlert, WifiOff, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AssistantLauncher } from './components/assistant/AssistantLauncher'
import { AssistantPanel } from './components/assistant/AssistantPanel'
import { suggestionsFor } from './components/assistant/pageSuggestions'
import { LiveStatus } from './components/layout/LiveStatus'
import { NAV_ITEMS } from './components/layout/navigation'
import { Sidebar } from './components/layout/Sidebar'
import { Button, PageHeader } from './components/ui'
import AlertsPage from './pages/AlertsPage'
import DashboardPage from './pages/DashboardPage'
import DevicesPage from './pages/DevicesPage'
import HistoryPage from './pages/HistoryPage'
import SettingsPage from './pages/SettingsPage'
import { api } from './services/api'
import { formatSimTime } from './utils/format'

const MAX_POINTS = 60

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

// « #assistant » (ancienne page) n'est plus une page : il retombe sur le tableau
// de bord, et ChatProvider ouvre le widget (voir context/ChatContext.jsx).
const tabFromHash = () => {
  const key = window.location.hash.slice(1)
  return NAV_ITEMS.some((item) => item.key === key) ? key : 'dashboard'
}

// Format interne des tarifs : chaînes, pour les champs de saisie.
const toRates = (settings) => ({
  importRate: String(settings.tariff_eur_kwh),
  exportRate: String(settings.export_credit_eur_kwh),
  carbonFactor: String(settings.grid_co2_kg_kwh),
})

/**
 * Conteneur des données partagées (live, appareils, alertes, tarifs) avec les
 * mêmes appels et intervalles qu'avant. Chaque page reçoit ce dont elle a besoin.
 */
function App() {
  // Page courante reflétée dans l'URL (#devices…) : lien direct et bouton Retour.
  const [tab, setTabState] = useState(() => tabFromHash())
  const setTab = (key) => {
    setTabState(key)
    if (window.location.hash !== `#${key}`) window.location.hash = key
  }
  useEffect(() => {
    const onHash = () => setTabState(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const [live, setLive] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [history, setHistory] = useState([])
  const [devices, setDevices] = useState([])
  const [rooms, setRooms] = useState([])
  const [alerts, setAlerts] = useState([])
  const [rates, setRates] = useState({ importRate: '0.25', exportRate: '0', carbonFactor: '0.4' })
  const [error, setError] = useState('')
  const [devicesLoaded, setDevicesLoaded] = useState(false)
  const [alertsLoaded, setAlertsLoaded] = useState(false)

  const refreshLive = async () => {
    try {
      const data = await api.live()
      setLive(data)
      setHistory((points) => [...points, { ts: data.ts, load_w: data.load_w, pv_w: data.pv_w }].slice(-MAX_POINTS))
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
    } finally {
      setDevicesLoaded(true)
    }
  }

  const refreshAlerts = async () => {
    try {
      setAlerts(await api.alerts(false, 50))
    } catch {
      setError('Impossible de charger les alertes.')
    } finally {
      setAlertsLoaded(true)
    }
  }

  const refreshRates = async () => {
    try {
      setRates(toRates(await migrateLegacyRates(await api.settings())))
    } catch {
      setError('Impossible de charger les tarifs.')
    }
  }

  const saveRates = async ([tariff, credit, carbon]) => {
    setRates(toRates(await api.updateSettings({
      tariff_eur_kwh: tariff,
      export_credit_eur_kwh: credit,
      grid_co2_kg_kwh: carbon,
    })))
  }

  useEffect(() => {
    refreshLive()
    refreshDevices()
    refreshAlerts()
    refreshRates()
    const intervalId = setInterval(refreshLive, 2000)
    const alertIntervalId = setInterval(refreshAlerts, 5000)
    return () => {
      clearInterval(intervalId)
      clearInterval(alertIntervalId)
    }
  }, [])

  const activeAlerts = alerts.filter((alert) => !alert.acknowledged)
  const current = NAV_ITEMS.find((item) => item.key === tab) || NAV_ITEMS[0]
  const retryConnection = () => {
    refreshLive()
    refreshDevices()
    refreshAlerts()
  }

  return (
    <div className="min-h-screen md:pl-[4.5rem] lg:pl-64">
      <Sidebar tab={tab} onSelect={setTab} alertsCount={activeAlerts.length} />

      <main className="mx-auto flex min-h-screen w-full max-w-[100rem] min-w-0 flex-col gap-5 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <PageHeader title={current.label} subtitle={current.subtitle}>
          <LiveStatus live={live} unavailable={unavailable} />
        </PageHeader>

        {unavailable && (
          <div role="alert" className="flex flex-col gap-3 rounded-card border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger-strong sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 font-medium">
              <WifiOff className="size-4 shrink-0" aria-hidden="true" />
              Connexion à l’API impossible : les valeurs affichées peuvent être anciennes.
            </span>
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={retryConnection}>Réessayer</Button>
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-card border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-strong">
            <span className="flex items-center gap-2 font-medium">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              {error}
            </span>
            <Button size="sm" variant="ghost" iconOnly icon={X} aria-label="Fermer le message" onClick={() => setError('')} />
          </div>
        )}

        {tab === 'dashboard' && <DashboardPage live={live} liveHistory={history} onNavigate={setTab} />}
        {tab === 'devices' && (
          <DevicesPage devices={devices} rooms={rooms} live={live} loaded={devicesLoaded} onRefresh={refreshDevices} />
        )}
        {tab === 'history' && <HistoryPage rates={rates} />}
        {tab === 'alerts' && (
          <AlertsPage alerts={alerts} live={live} loaded={alertsLoaded} onRefresh={() => Promise.all([refreshLive(), refreshAlerts()])} />
        )}
        {tab === 'settings' && <SettingsPage live={live} rates={rates} onSaveRates={saveRates} onScenarioChanged={refreshLive} />}

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>SmartWatt · jumeau numérique de gestion énergétique</span>
          <span className="num">Heure simulée : {formatSimTime(live?.ts)}</span>
        </footer>
      </main>

      {/* Assistant : monté une seule fois, disponible sur toutes les pages. */}
      <AssistantPanel suggestions={suggestionsFor(tab)} />
      <AssistantLauncher />
    </div>
  )
}

export default App
