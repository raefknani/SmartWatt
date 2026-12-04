import {
  BatteryFull, BatteryLow, Check, Cloud, CloudSun, Coins, Flame, FlaskConical, Gauge, Moon, Sun, Sunrise,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card, Skeleton, TextField, cx, useToast } from '../components/ui'
import { api } from '../services/api'
import { formatPercent, formatPower } from '../utils/format'
import { SCENARIOS, SCENARIO_ORDER } from '../utils/labels'

const SCENARIO_ICONS = {
  normal: CloudSun,
  sunny: Sun,
  cloudy: Cloud,
  night: Moon,
  surplus: Sunrise,
  high_load: Flame,
  battery_low: BatteryLow,
  battery_full: BatteryFull,
}

function ThresholdCard({ live }) {
  const notify = useToast()
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.thresholds().then((data) => setValue(String(data.house_max_power_w))).catch(() => setError('Seuil indisponible.'))
  }, [])

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const data = await api.updateThresholds(Number(value))
      setValue(String(data.house_max_power_w))
      notify(`Seuil enregistré : ${formatPower(data.house_max_power_w)}.`)
    } catch (requestError) {
      setError(requestError.response?.data?.detail ? 'Valeur refusée : le seuil doit être positif.' : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  const share = live && Number(value) > 0 ? (live.load_w / Number(value)) * 100 : null
  return (
    <Card title="Seuil de puissance de la maison" subtitle="Au-delà, une alerte critique est créée" icon={Gauge} className="col-span-12 lg:col-span-6">
      <form onSubmit={save} className="flex flex-col gap-4">
        {value === '' && !error ? <Skeleton className="h-16 w-full" /> : (
          <TextField
            label="Puissance maximale"
            type="number"
            min="1"
            required
            unit="W"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            hint="Valeur typique d’un abonnement : 6 000 à 9 000 W."
          />
        )}
        {/* Aperçu immédiat : la puissance actuelle face au seuil saisi. */}
        {share !== null && (
          <div>
            <div className="flex justify-between text-xs text-ink-3">
              <span>Consommation actuelle</span>
              <span className="num font-semibold text-ink-2">{formatPower(live.load_w)} · {formatPercent(share)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
              <div className={cx('h-full rounded-full transition-[width] duration-200', share > 100 ? 'bg-danger' : share > 80 ? 'bg-warning' : 'bg-load')} style={{ width: `${Math.min(100, share)}%` }} />
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
        <div><Button type="submit" variant="primary" loading={saving}>Enregistrer</Button></div>
      </form>
    </Card>
  )
}

function RatesCard({ rates, onSave }) {
  const notify = useToast()
  const [form, setForm] = useState(rates)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { setForm(rates) }, [rates])

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value })
  const save = async (event) => {
    event.preventDefault()
    const values = [form.importRate, form.exportRate, form.carbonFactor].map(Number)
    if (values.some((v) => !Number.isFinite(v) || v < 0)) {
      setError('Les tarifs et le facteur carbone doivent être des nombres positifs ou nuls.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave(values)
      notify('Tarifs enregistrés : l’historique et l’assistant les utilisent.')
    } catch (requestError) {
      setError(requestError.response?.status === 422 ? 'Valeurs refusées par le serveur.' : 'Enregistrement des tarifs impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Tarifs et facteur carbone" subtitle="Enregistrés sur le serveur, utilisés par l’historique et l’assistant" icon={Coins} className="col-span-12 lg:col-span-6">
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Tarif d’achat" type="number" min="0" step="0.001" required unit="€/kWh" value={form.importRate} onChange={set('importRate')} />
          <TextField label="Crédit d’export" type="number" min="0" step="0.001" required unit="€/kWh" value={form.exportRate} onChange={set('exportRate')} />
          <TextField label="Intensité carbone du réseau" type="number" min="0" step="0.001" required unit="kg CO₂/kWh" value={form.carbonFactor} onChange={set('carbonFactor')} className="sm:col-span-2" />
        </div>
        {error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
        <div><Button type="submit" variant="primary" loading={saving}>Enregistrer</Button></div>
      </form>
    </Card>
  )
}

function ScenarioPicker({ onChanged }) {
  const notify = useToast()
  const [state, setState] = useState(null)
  const [pending, setPending] = useState(null)

  useEffect(() => { api.simulationState().then(setState).catch(() => setState({ scenario: null })) }, [])

  const choose = async (scenario) => {
    setPending(scenario)
    try {
      setState(await api.setScenario(scenario))
      await onChanged()
      notify(`Scénario « ${SCENARIOS[scenario].label} » appliqué.`)
    } catch {
      notify('Impossible de changer le scénario.', 'error')
    } finally {
      setPending(null)
    }
  }

  return (
    <Card title="Scénario de simulation" subtitle="Change instantanément la météo, l’heure ou l’état de la maison simulée" icon={FlaskConical} className="col-span-12">
      <div role="radiogroup" aria-label="Scénario de simulation" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SCENARIO_ORDER.map((key) => {
          const Icon = SCENARIO_ICONS[key]
          const active = state?.scenario === key
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={pending !== null || !state}
              onClick={() => choose(key)}
              className={cx(
                'relative flex items-start gap-3 rounded-card border p-4 text-left transition-colors duration-150 disabled:cursor-wait',
                active ? 'border-ink bg-subtle ring-1 ring-ink' : 'border-line bg-surface hover:border-line-strong hover:bg-subtle',
              )}
            >
              <span className={cx('grid size-9 shrink-0 place-items-center rounded-lg', active ? 'bg-brand text-accent' : 'bg-subtle text-ink-2')}>
                <Icon className={cx('size-[18px]', pending === key && 'animate-pulse')} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold text-ink">
                  {SCENARIOS[key].label}
                  {active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">
                      <Check className="size-3" aria-hidden="true" /> Actif
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{SCENARIOS[key].description}</span>
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

export default function SettingsPage({ live, rates, onSaveRates, onScenarioChanged }) {
  return (
    <div className="grid grid-cols-12 gap-4">
      <ThresholdCard live={live} />
      <RatesCard rates={rates} onSave={onSaveRates} />
      <ScenarioPicker onChanged={onScenarioChanged} />
    </div>
  )
}
