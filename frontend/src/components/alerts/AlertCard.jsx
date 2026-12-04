import { BatteryWarning, Check, OctagonAlert, Plug, TriangleAlert } from 'lucide-react'
import { dateTime, formatNumber, formatPercent, formatPower, relativeTime } from '../../utils/format'
import { ALERT_TYPES, SEVERITY } from '../../utils/labels'
import { Button, StatusBadge, cx } from '../ui'

const TYPE_ICONS = { house_threshold: OctagonAlert, device_threshold: Plug, battery_low: BatteryWarning }
const SEVERITY_STYLE = {
  critical: { border: 'border-l-danger', icon: 'bg-danger-soft text-danger-strong', tone: 'danger', badgeIcon: OctagonAlert },
  warning: { border: 'border-l-warning', icon: 'bg-warning-soft text-warning-strong', tone: 'warning', badgeIcon: TriangleAlert },
}

/** « Four électrique (2.2 kW), Chauffe-eau (2.0 kW) » -> [{ name, watts }]. */
export function parseCulprits(text) {
  return (text || '').split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
    const match = part.match(/^(.*?)\s*\(([\d.]+)\s*kW\)$/)
    return match ? { name: match[1], watts: Number(match[2]) * 1000 } : { name: part, watts: null }
  })
}

export function AlertCard({ alert, simTime, onAcknowledge, acknowledging }) {
  const style = SEVERITY_STYLE[alert.severity] || SEVERITY_STYLE.warning
  const Icon = TYPE_ICONS[alert.type] || TriangleAlert
  const isBattery = alert.type === 'battery_low'
  let value = isBattery ? formatPercent(alert.value_w, 1) : formatPower(alert.value_w)
  let threshold = isBattery ? formatPercent(alert.threshold_w) : formatPower(alert.threshold_w)
  // « 4 kW pour un seuil de 4 kW » serait trompeur : on passe alors en W exacts.
  if (!isBattery && value === threshold) {
    value = `${formatNumber(alert.value_w, 0)} W`
    threshold = `${formatNumber(alert.threshold_w, 0)} W`
  }
  const culprits = parseCulprits(alert.culprits)

  return (
    <article
      className={cx(
        'flex flex-col gap-4 rounded-card border border-l-4 border-line bg-surface p-4 shadow-card transition-opacity duration-150 sm:flex-row sm:items-start',
        alert.acknowledged ? 'border-l-line-strong opacity-70' : style.border,
      )}
    >
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-full', alert.acknowledged ? 'bg-subtle text-ink-3' : style.icon)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-ink">{ALERT_TYPES[alert.type] || alert.type}</h3>
          {alert.acknowledged
            ? <StatusBadge tone="off" icon={Check}>Acquittée</StatusBadge>
            : <StatusBadge tone={style.tone} icon={style.badgeIcon}>{SEVERITY[alert.severity] || alert.severity}</StatusBadge>}
          <time dateTime={alert.ts} title={`${dateTime(alert.ts)} (heure simulée)`} className="text-xs text-ink-3">
            {relativeTime(alert.ts, simTime)}
          </time>
        </div>
        <p className="mt-1 text-sm text-ink-2">{alert.message}</p>
        <p className="num mt-2 text-sm">
          <span className="font-bold text-ink">{value}</span>
          <span className="text-ink-3"> pour un seuil de {threshold}</span>
        </p>
        {culprits.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-medium text-ink-3">Appareils responsables</p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {culprits.map((culprit) => (
                <li key={culprit.name} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink-2">
                  {culprit.name}
                  {culprit.watts !== null && <span className="num font-bold text-ink">{formatPower(culprit.watts)}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {!alert.acknowledged && (
        <Button size="sm" icon={Check} loading={acknowledging} onClick={() => onAcknowledge(alert)} className="self-start">
          Acquitter
        </Button>
      )}
    </article>
  )
}
