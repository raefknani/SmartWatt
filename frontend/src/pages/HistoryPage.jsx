import { ChartColumn, CloudOff, Coins, Factory, House, Leaf, Plug, RefreshCw, Sun, UtilityPole } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { ChartLegend, ChartTooltip } from '../components/dashboard/PowerChart'
import { Button, Card, EmptyState, InfoTip, SegmentedControl, Skeleton, TONE, cx } from '../components/ui'
import { api } from '../services/api'
import { FLOW, NEUTRAL, STRONG } from '../styles/colors'
import { ddmm, energyParts, formatCurrency, formatEnergy, formatMass, formatNumber, formatPercent, formatPower, hhmm } from '../utils/format'

const CHART_PERIODS = [
  { value: 'day', label: 'Jour' },
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
]
const SUMMARY_PERIODS = [
  { value: 'today', label: 'Aujourd’hui' },
  { value: 'yesterday', label: 'Hier' },
  { value: 'week', label: '7 jours' },
  { value: 'month', label: '30 jours' },
]
// Heures représentées par un point de /energy/history : week = moyenne horaire, month = moyenne journalière.
const POINT_HOURS = { week: 1, month: 24 }

const STACK = [
  { key: 'solar_kwh', name: 'Solaire direct', color: FLOW.solar },
  { key: 'battery_kwh', name: 'Batterie', color: FLOW.battery },
  { key: 'grid_kwh', name: 'Réseau', color: FLOW.grid },
]

/**
 * Semaine / Mois : énergie consommée par jour, décomposée par source.
 * À partir des puissances moyennes : batterie = décharge, réseau = import,
 * solaire direct = le reste de la consommation.
 */
function dailyBySource(points, period) {
  const hours = POINT_HOURS[period]
  const days = new Map()
  points.forEach((point) => {
    const key = point.ts.slice(0, 10)
    const day = days.get(key) || { ts: key, solar_kwh: 0, battery_kwh: 0, grid_kwh: 0, production_kwh: 0 }
    const load = (point.load_w * hours) / 1000
    const battery = (Math.max(-point.battery_w, 0) * hours) / 1000
    const grid = (point.grid_import_w * hours) / 1000
    day.battery_kwh += battery
    day.grid_kwh += grid
    day.solar_kwh += Math.max(load - battery - grid, 0)
    day.production_kwh += (point.pv_w * hours) / 1000
    days.set(key, day)
  })
  return [...days.values()]
}

/** Plafond d'axe : 98e centile × 1,25, pour que de rares pics n'écrasent pas la courbe. */
function axisCap(points) {
  const values = points.flatMap((point) => [point.pv_w, point.load_w]).sort((a, b) => a - b)
  if (values.length < 20) return null
  const max = values[values.length - 1]
  const p98 = values[Math.floor(values.length * 0.98)]
  const cap = Math.ceil((p98 * 1.25) / 500) * 500
  // On n'écrête que si le pic est nettement au-dessus (sinon autant tout montrer).
  return max > cap * 1.3 ? { cap, max } : null
}

function SummaryTile({ icon: Icon, tone, label, value, tip, detail }) {
  const colors = TONE[tone]
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <span className={cx('grid size-9 shrink-0 place-items-center rounded-lg', colors.soft, colors.text)}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-xs font-medium text-ink-3">{label}{tip && <InfoTip align="start">{tip}</InfoTip>}</p>
        <p className="num mt-0.5 text-xl font-bold text-ink">{value}</p>
        {detail && <p className="num mt-0.5 text-xs text-ink-3">{detail}</p>}
      </div>
    </div>
  )
}

function DayChart({ points }) {
  const clip = axisCap(points)
  return (
    <>
      <ChartLegend items={[
        { name: 'Production solaire', color: FLOW.solar },
        { name: 'Consommation', color: FLOW.load },
        { name: 'Batterie (%)', color: FLOW.battery },
      ]}
      />
      <div className="mt-3 h-72 lg:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="h-pv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={FLOW.solar} stopOpacity={0.3} /><stop offset="100%" stopColor={FLOW.solar} stopOpacity={0.02} /></linearGradient>
              <linearGradient id="h-load" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={FLOW.load} stopOpacity={0.22} /><stop offset="100%" stopColor={FLOW.load} stopOpacity={0.02} /></linearGradient>
            </defs>
            <CartesianGrid stroke={NEUTRAL.line} vertical={false} />
            <XAxis dataKey="ts" tickFormatter={hhmm} minTickGap={48} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: NEUTRAL.line }} />
            <YAxis yAxisId="w" domain={clip ? [0, clip.cap] : [0, 'auto']} allowDataOverflow={Boolean(clip)} tickFormatter={(v) => `${formatNumber(v / 1000, 1)} kW`} width={56} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v} %`} width={44} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip
              content={<ChartTooltip formatValue={(value, entry) => (entry.dataKey === 'soc_pct' ? formatPercent(value) : formatPower(value))} />}
              cursor={{ stroke: NEUTRAL.lineStrong }}
            />
            <Area yAxisId="w" type="monotone" dataKey="pv_w" name="Production solaire" stroke={FLOW.solar} strokeWidth={2} fill="url(#h-pv)" dot={false} isAnimationActive={false} />
            <Area yAxisId="w" type="monotone" dataKey="load_w" name="Consommation" stroke={FLOW.load} strokeWidth={1.75} fill="url(#h-load)" dot={false} isAnimationActive={false} />
            <Line yAxisId="pct" type="monotone" dataKey="soc_pct" name="Batterie (%)" stroke={FLOW.battery} strokeWidth={1.75} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {clip && (
        <p className="mt-2 text-xs text-ink-3">
          Échelle limitée à {formatPower(clip.cap)} pour garder la courbe lisible : le pic de {formatPower(clip.max)} dépasse du graphique (valeur exacte au survol).
        </p>
      )}
    </>
  )
}

function StackedChart({ days }) {
  return (
    <>
      <ChartLegend items={[...STACK, { name: 'Production solaire', color: STRONG.solar }]} />
      <div className="mt-3 h-72 lg:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={days} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={NEUTRAL.line} vertical={false} />
            <XAxis dataKey="ts" tickFormatter={(v) => ddmm(`${v}T00:00:00`)} minTickGap={16} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: NEUTRAL.line }} />
            <YAxis tickFormatter={(v) => `${formatNumber(v, 0)} kWh`} width={64} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip content={<ChartTooltip formatLabel={(v) => ddmm(`${v}T00:00:00`)} formatValue={formatEnergy} />} cursor={{ fill: NEUTRAL.line, fillOpacity: 0.4 }} />
            {STACK.map((serie, index) => (
              <Bar key={serie.key} dataKey={serie.key} name={serie.name} stackId="load" fill={serie.color} radius={index === STACK.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={40} isAnimationActive={false} />
            ))}
            <Line type="monotone" dataKey="production_kwh" name="Production solaire" stroke={STRONG.solar} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-ink-3">Barres : consommation de chaque jour selon sa source. Calcul à partir des puissances moyennes horaires ou journalières.</p>
    </>
  )
}

export default function HistoryPage({ rates }) {
  const [chartPeriod, setChartPeriod] = useState('day')
  const [summaryPeriod, setSummaryPeriod] = useState('today')
  const [points, setPoints] = useState(null)
  const [summary, setSummary] = useState(null)
  const [failed, setFailed] = useState(false)

  // Mêmes appels qu'avant : /energy/history?period= et /energy/summary?period=.
  const load = useCallback(async () => {
    setFailed(false)
    try {
      const [history, totals] = await Promise.all([api.energyHistory(chartPeriod), api.energySummary(summaryPeriod)])
      setPoints(history.points || [])
      setSummary(totals)
    } catch {
      setFailed(true)
    }
  }, [chartPeriod, summaryPeriod])

  useEffect(() => { load() }, [load])

  const days = useMemo(() => (points && chartPeriod !== 'day' ? dailyBySource(points, chartPeriod) : []), [points, chartPeriod])
  const devices = useMemo(() => [...(summary?.devices || [])].sort((a, b) => b.energy_kwh - a.energy_kwh), [summary])

  const importRate = Number(rates.importRate)
  const exportRate = Number(rates.exportRate)
  const carbon = Number(rates.carbonFactor)
  const cost = summary ? summary.import_kwh * importRate - summary.export_kwh * exportRate : null
  const emissions = summary ? summary.import_kwh * carbon : null
  const avoided = summary ? Math.max(summary.production_kwh - summary.export_kwh, 0) * carbon : null

  if (failed) {
    return (
      <Card>
        <EmptyState icon={CloudOff} tone="danger" title="Historique indisponible" description="Les données n’ont pas pu être chargées." action={<Button icon={RefreshCw} onClick={load}>Réessayer</Button>} />
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold text-ink">Bilan de la période</h2>
        <SegmentedControl label="Période du bilan" options={SUMMARY_PERIODS} value={summaryPeriod} onChange={setSummaryPeriod} />
      </div>

      {!summary ? (
        Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="col-span-12 h-20 sm:col-span-6 xl:col-span-4 2xl:col-span-2" />)
      ) : (
        <>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2"><SummaryTile icon={House} tone="load" label="Consommation" value={formatEnergy(summary.consumption_kwh)} detail={`Autonomie ${summary.consumption_kwh ? formatPercent(summary.autonomy_pct) : '—'}`} /></div>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2"><SummaryTile icon={Sun} tone="solar" label="Production solaire" value={formatEnergy(summary.production_kwh)} detail={`Autoconsommation ${summary.production_kwh ? formatPercent(summary.self_consumption_pct) : '—'}`} /></div>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2"><SummaryTile icon={UtilityPole} tone="grid" label="Import / export" value={`${energyParts(summary.import_kwh).value} / ${formatEnergy(summary.export_kwh)}`} detail="Échanges avec le réseau" /></div>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2">
            <SummaryTile icon={Coins} tone="info" label="Coût estimé" value={formatCurrency(cost)} tip={`Import × ${formatNumber(importRate, 3)} €/kWh − export × ${formatNumber(exportRate, 3)} €/kWh. Tarifs modifiables dans Paramètres.`} detail="Après crédit d’export" />
          </div>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2">
            <SummaryTile icon={Factory} tone="warning" label="Émissions du réseau" value={formatMass(emissions)} tip={`Énergie importée × ${formatNumber(carbon, 3)} kg CO₂/kWh (intensité du réseau).`} detail="CO₂ de l’électricité importée" />
          </div>
          <div className="col-span-12 sm:col-span-6 xl:col-span-4 2xl:col-span-2">
            <SummaryTile icon={Leaf} tone="success" label="Émissions évitées" value={formatMass(avoided)} tip="Solaire consommé sur place (production − export) × intensité carbone du réseau." detail="Grâce au solaire autoconsommé" />
          </div>
        </>
      )}

      <Card
        title="Évolution énergétique"
        subtitle={chartPeriod === 'day' ? '24 dernières heures, pas de 5 minutes' : chartPeriod === 'week' ? '7 derniers jours, par jour' : '30 derniers jours, par jour'}
        icon={ChartColumn}
        className="col-span-12"
        action={<SegmentedControl label="Période du graphique" size="sm" options={CHART_PERIODS} value={chartPeriod} onChange={setChartPeriod} />}
      >
        {points === null && <Skeleton className="h-80 w-full" />}
        {points?.length === 0 && <EmptyState icon={ChartColumn} title="Aucune mesure sur cette période" />}
        {points?.length > 0 && (chartPeriod === 'day' ? <DayChart points={points} /> : <StackedChart days={days} />)}
      </Card>

      <Card title="Consommation par appareil" subtitle={SUMMARY_PERIODS.find((p) => p.value === summaryPeriod).label} icon={Plug} className="col-span-12">
        {!summary && <Skeleton className="h-64 w-full" />}
        {summary && devices.length === 0 && <EmptyState icon={Plug} title="Aucune mesure d’appareil sur cette période" />}
        {devices.length > 0 && (
          <div style={{ height: Math.max(220, devices.length * 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={devices} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={NEUTRAL.line} horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `${formatNumber(v, v < 1 ? 2 : 1)} kWh`} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={172} stroke={NEUTRAL.ink2} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatLabel={(v) => v} formatValue={formatEnergy} />} cursor={{ fill: NEUTRAL.line, fillOpacity: 0.4 }} />
                <Bar dataKey="energy_kwh" name="Énergie" fill={FLOW.load} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  )
}

