import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FLOW, NEUTRAL } from '../../styles/colors'
import { formatNumber, formatPower, hhmm } from '../../utils/format'

const SERIES = [
  { key: 'pv_w', name: 'Production solaire', color: FLOW.solar },
  { key: 'load_w', name: 'Consommation', color: FLOW.load },
]

export function ChartLegend({ items }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
      {items.map((item) => (
        <li key={item.name} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} aria-hidden="true" />
          {item.name}
          {item.value && <span className="num font-semibold text-ink">{item.value}</span>}
        </li>
      ))}
    </ul>
  )
}

export function ChartTooltip({ active, payload, label, formatLabel = hhmm, formatValue = formatPower }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-control border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="num mb-1 font-semibold text-ink">{formatLabel(label)}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} aria-hidden="true" />
          {entry.name}
          <span className="num ml-auto pl-3 font-semibold text-ink">{formatValue(entry.value, entry)}</span>
        </p>
      ))}
    </div>
  )
}

/** Production et consommation sur les dernières 24 h simulées (W, axe en kW). */
export function PowerChart({ points }) {
  return (
    <div className="h-64 w-full lg:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            {SERIES.map((serie) => (
              <linearGradient key={serie.key} id={`fill-${serie.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={serie.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={serie.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={NEUTRAL.line} vertical={false} />
          <XAxis dataKey="ts" tickFormatter={hhmm} minTickGap={48} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: NEUTRAL.line }} />
          <YAxis tickFormatter={(value) => `${formatNumber(value / 1000, 1)} kW`} width={56} stroke={NEUTRAL.ink3} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: NEUTRAL.lineStrong }} />
          {SERIES.map((serie) => (
            <Area
              key={serie.key}
              type="monotone"
              dataKey={serie.key}
              name={serie.name}
              stroke={serie.color}
              strokeWidth={2}
              fill={`url(#fill-${serie.key})`}
              isAnimationActive={false}
              dot={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export { SERIES as POWER_SERIES }
