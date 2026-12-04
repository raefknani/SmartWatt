import { CheckCheck, ChevronDown, ShieldCheck, Zap } from 'lucide-react'
import { useState } from 'react'
import { AlertCard } from '../components/alerts/AlertCard'
import { Button, CardSkeleton, EmptyState, SegmentedControl, useToast } from '../components/ui'
import { api } from '../services/api'

const PAGE_SIZE = 10

export default function AlertsPage({ alerts, live, loaded, onRefresh }) {
  const notify = useToast()
  const [filter, setFilter] = useState('active')
  const [busy, setBusy] = useState(null) // 'simulate' | 'all' | id d'alerte
  const [limit, setLimit] = useState(PAGE_SIZE)
  const active = alerts.filter((alert) => !alert.acknowledged)
  const shown = filter === 'active' ? active : alerts

  const run = async (key, action, success, failure) => {
    setBusy(key)
    try {
      const result = await action()
      await onRefresh()
      const message = typeof success === 'function' ? success(result) : success
      notify(message, result?.live && !result.live.overload ? 'info' : 'success')
    } catch {
      notify(failure, 'error')
    } finally {
      setBusy(null)
    }
  }

  // Le message dépend du résultat réel : si la charge reste sous le seuil, on le dit.
  const simulate = () => run('simulate', () => api.simulateOverload(), (result) => (
    result?.live?.overload
      ? 'Surcharge simulée : le seuil est dépassé et une alerte critique est active.'
      : 'Appareils démarrés, mais la puissance reste sous le seuil de la maison.'
  ), 'Simulation impossible.')
  const acknowledgeAll = () => run('all', () => api.acknowledgeAllAlerts(), `${active.length} alerte${active.length > 1 ? 's' : ''} acquittée${active.length > 1 ? 's' : ''}.`, 'Acquittement impossible.')
  const acknowledge = (alert) => run(alert.id, () => api.acknowledgeAlert(alert.id), 'Alerte acquittée.', 'Acquittement impossible.')

  return (
    <div className="flex flex-col gap-4">
      {/* Bloc de démonstration : la surcharge est un moment clé de la présentation. */}
      <section className="flex flex-col gap-4 rounded-card bg-brand p-5 text-white shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-ink">
            <Zap className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-bold">Tester la détection de surcharge</h2>
            <p className="mt-0.5 text-sm text-slate-300">
              Démarre le four, le chauffe-eau, la borne et le lave-linge au même moment pour dépasser le seuil de la maison.
            </p>
          </div>
        </div>
        <Button size="lg" variant="secondary" icon={Zap} loading={busy === 'simulate'} onClick={simulate}>
          Simuler une surcharge
        </Button>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          label="Filtrer les alertes"
          value={filter}
          onChange={(value) => { setFilter(value); setLimit(PAGE_SIZE) }}
          options={[
            { value: 'active', label: `Actives (${active.length})` },
            { value: 'all', label: `Toutes (${alerts.length})` },
          ]}
        />
        <Button icon={CheckCheck} disabled={active.length === 0} loading={busy === 'all'} onClick={acknowledgeAll}>
          Tout acquitter
        </Button>
      </div>

      {!loaded && Array.from({ length: 3 }, (_, index) => <CardSkeleton key={index} lines={2} />)}

      {loaded && shown.length === 0 && (
        <div className="rounded-card border border-line bg-surface shadow-card">
          <EmptyState
            icon={ShieldCheck}
            tone="success"
            title={filter === 'active' ? 'Aucune alerte active' : 'Aucune alerte enregistrée'}
            description="La maison fonctionne normalement. Les dépassements de seuil et la batterie faible apparaîtront ici."
          />
        </div>
      )}

      {loaded && shown.length > 0 && (
        <ul className="flex flex-col gap-3">
          {shown.slice(0, limit).map((alert) => (
            <li key={alert.id}>
              <AlertCard alert={alert} simTime={live?.ts} acknowledging={busy === alert.id} onAcknowledge={acknowledge} />
            </li>
          ))}
        </ul>
      )}
      {loaded && shown.length > limit && (
        <Button icon={ChevronDown} onClick={() => setLimit(limit + PAGE_SIZE)} className="self-center">
          Afficher plus ({shown.length - limit} restantes)
        </Button>
      )}
    </div>
  )
}
