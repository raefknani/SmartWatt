import { Activity, BatteryCharging, ChartArea, Gauge, House, Network, Sun, TriangleAlert, UtilityPole } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { EnergyFlow } from '../components/dashboard/EnergyFlow'
import { ChartLegend, POWER_SERIES, PowerChart } from '../components/dashboard/PowerChart'
import { TopDevices } from '../components/dashboard/TopDevices'
import { Button, Card, CardSkeleton, InfoTip, KpiCard, Skeleton } from '../components/ui'
import { api } from '../services/api'
import { formatEnergy, formatPercent, formatPower, powerParts } from '../utils/format'

const DAY_MS = 24 * 60 * 60 * 1000
const ACTIVE_W = 1

function batteryCaption(live) {
  if (live.battery_w > ACTIVE_W) return `En charge · ${formatPower(live.battery_w)}`
  if (live.battery_w < -ACTIVE_W) return `En décharge · ${formatPower(live.battery_w)}`
  return 'Au repos'
}

function gridCaption(live) {
  if (live.grid_import_w > ACTIVE_W) return 'Import depuis le réseau'
  if (live.grid_export_w > ACTIVE_W) return 'Export vers le réseau'
  return 'Aucun échange'
}

/** Jauge de SOC : vraie donnée (pas une barre décorative), seuil bas marqué. */
function SocGauge({ value }) {
  const low = value < 20
  return (
    <div className="mt-3">
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-label="État de charge de la batterie"
        className="relative h-2 overflow-hidden rounded-full bg-battery-soft"
      >
        <div className={`h-full rounded-full transition-[width] duration-200 ${low ? 'bg-danger' : 'bg-battery'}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
        <span className="absolute inset-y-0 left-[20%] w-px bg-ink-3/40" aria-hidden="true" />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-ink-3">
        <span>0 %</span>
        <span className={low ? 'font-semibold text-danger-strong' : undefined}>{low ? 'Niveau faible' : 'Seuil bas 20 %'}</span>
        <span>100 %</span>
      </div>
    </div>
  )
}

function Metric({ label, value, tip, tipAlign }) {
  return (
    <div className="rounded-control bg-subtle px-3 py-2.5">
      <dt className="flex items-center gap-1 text-xs text-ink-3">{label}{tip && <InfoTip align={tipAlign}>{tip}</InfoTip>}</dt>
      <dd className="num mt-0.5 text-lg font-bold text-ink">{value}</dd>
    </div>
  )
}

export default function DashboardPage({ live, liveHistory, onNavigate }) {
  const [dayPoints, setDayPoints] = useState(null)

  // Fond du graphique : les 24 dernières heures (endpoint existant), complétées
  // ensuite par les points live accumulés par App.
  useEffect(() => {
    let cancelled = false
    const load = () => api.energyHistory('day')
      .then((data) => { if (!cancelled) setDayPoints(data.points || []) })
      .catch(() => { if (!cancelled) setDayPoints((points) => points ?? []) })
    load()
    const id = setInterval(load, 5 * 60 * 1000)
    return () => { cancelled = true; clearInterval(id) }
  }, [])

  const chartPoints = useMemo(() => {
    const base = dayPoints ?? []
    const last = base.length ? new Date(base[base.length - 1].ts).getTime() : 0
    const merged = [...base, ...liveHistory.filter((point) => new Date(point.ts).getTime() > last)]
    const end = merged.length ? new Date(merged[merged.length - 1].ts).getTime() : 0
    return merged.filter((point) => new Date(point.ts).getTime() > end - DAY_MS)
  }, [dayPoints, liveHistory])

  if (!live) {
    return (
      <div className="grid grid-cols-12 gap-4">
        {[0, 1, 2, 3].map((index) => <div key={index} className="col-span-12 sm:col-span-6 xl:col-span-3"><KpiCard label="Chargement…" loading /></div>)}
        <CardSkeleton lines={6} className="col-span-12 xl:col-span-5" />
        <CardSkeleton lines={6} className="col-span-12 xl:col-span-7" />
      </div>
    )
  }

  const night = live.pv_w <= ACTIVE_W
  const today = live.today
  const loadParts = powerParts(live.load_w)
  const pvParts = powerParts(live.pv_w)
  const net = live.grid_import_w - live.grid_export_w
  const gridParts = powerParts(net)
  const thresholdShare = live.house_max_power_w ? (live.load_w / live.house_max_power_w) * 100 : 0

  return (
    <div className="grid grid-cols-12 gap-4">
      {live.overload && (
        <div role="alert" className="col-span-12 flex flex-col gap-3 rounded-card bg-danger px-4 py-3 text-white shadow-card sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2.5 text-sm font-semibold">
            <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
            <span>
              Surcharge en cours : <span className="num">{formatPower(live.load_w)}</span> pour un seuil de{' '}
              <span className="num">{formatPower(live.house_max_power_w)}</span>.
            </span>
          </p>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('alerts')}>Voir les alertes</Button>
        </div>
      )}

      <div className="col-span-12 sm:col-span-6 xl:col-span-3">
        <KpiCard
          label="Consommation"
          icon={House}
          tone="load"
          value={loadParts.value}
          unit={loadParts.unit}
          alert={live.overload}
          caption={live.overload ? `Au-dessus du seuil de ${formatPower(live.house_max_power_w)}` : `Aujourd’hui : ${formatEnergy(today?.consumption_kwh)}`}
        />
      </div>
      <div className="col-span-12 sm:col-span-6 xl:col-span-3">
        <KpiCard
          label="Production solaire"
          icon={Sun}
          tone="solar"
          value={pvParts.value}
          unit={pvParts.unit}
          caption={night ? 'Pas de production (nuit)' : `Aujourd’hui : ${formatEnergy(today?.production_kwh)}`}
        />
      </div>
      <div className="col-span-12 sm:col-span-6 xl:col-span-3">
        <KpiCard
          label="Batterie"
          icon={BatteryCharging}
          tone="battery"
          value={formatPercent(live.soc_pct).replace(' %', '')}
          unit="%"
          caption={batteryCaption(live)}
        >
          <SocGauge value={live.soc_pct} />
        </KpiCard>
      </div>
      <div className="col-span-12 sm:col-span-6 xl:col-span-3">
        <KpiCard label="Réseau" icon={UtilityPole} tone="grid" value={gridParts.value} unit={gridParts.unit} caption={gridCaption(live)} />
      </div>

      <Card title="Flux d’énergie" subtitle="Épaisseur proportionnelle à la puissance" icon={Network} className="col-span-12 lg:col-span-5">
        <EnergyFlow live={live} />
      </Card>

      <Card
        title="Production et consommation"
        subtitle="24 dernières heures simulées"
        icon={ChartArea}
        className="col-span-12 lg:col-span-7"
      >
        <ChartLegend items={POWER_SERIES.map((serie) => ({ ...serie, value: formatPower(live[serie.key]) }))} />
        <div className="mt-3">
          {dayPoints === null ? <Skeleton className="h-64 w-full lg:h-80" /> : <PowerChart points={chartPoints} />}
        </div>
      </Card>

      <Card title="Appareils les plus actifs" subtitle="Part de la consommation actuelle" icon={Activity} className="col-span-12 md:col-span-6 xl:col-span-4">
        <TopDevices live={live} />
      </Card>

      <Card title="Bilan du jour" subtitle="Depuis minuit (heure simulée)" icon={Sun} className="col-span-12 md:col-span-6 xl:col-span-4">
        <dl className="grid grid-cols-2 gap-2.5">
          <Metric label="Consommée" value={formatEnergy(today?.consumption_kwh)} />
          <Metric label="Produite" value={formatEnergy(today?.production_kwh)} />
          <Metric
            label="Autoconsommation"
            tipAlign="start"
            value={today?.production_kwh > 0 ? formatPercent(today.self_consumption_pct) : '—'}
            tip="Part de la production solaire consommée sur place (non exportée)."
          />
          <Metric
            label="Autonomie"
            tipAlign="end"
            value={today?.consumption_kwh > 0 ? formatPercent(today.autonomy_pct) : '—'}
            tip="Part de la consommation couverte sans le réseau (solaire + batterie)."
          />
        </dl>
      </Card>

      <Card title="Puissance appelée" subtitle="Par rapport au seuil de la maison" icon={Gauge} className="col-span-12 xl:col-span-4">
        <p className="num flex items-baseline gap-1.5">
          <span className="text-2xl font-bold text-ink">{loadParts.value}</span>
          <span className="text-sm font-semibold text-ink-3">{loadParts.unit} / {formatPower(live.house_max_power_w)}</span>
        </p>
        <div
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(thresholdShare)}
          aria-label="Puissance appelée par rapport au seuil"
          className="mt-3 h-2 overflow-hidden rounded-full bg-subtle"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${live.overload ? 'bg-danger' : thresholdShare > 80 ? 'bg-warning' : 'bg-load'}`}
            style={{ width: `${Math.min(100, thresholdShare)}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-ink-3">
          {live.overload ? 'Seuil dépassé : une alerte est générée.' : `${formatPercent(thresholdShare)} du seuil utilisé.`}
          {' '}
          <button type="button" onClick={() => onNavigate('settings')} className="font-semibold text-load-strong underline-offset-2 hover:underline">Modifier le seuil</button>
        </p>
      </Card>
    </div>
  )
}
