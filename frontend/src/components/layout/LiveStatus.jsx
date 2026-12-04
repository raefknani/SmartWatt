import { Clock, Cloud, CloudSun, Moon, Sun, WifiOff } from 'lucide-react'
import { formatSimTime } from '../../utils/format'
import { WEATHER } from '../../utils/labels'

const WEATHER_ICONS = { sunny: Sun, variable: CloudSun, cloudy: Cloud }

/** Heure simulée, météo traduite et indicateur « En direct » (ou « Hors ligne »). */
export function LiveStatus({ live, unavailable }) {
  const night = live && live.pv_w <= 0
  const WeatherIcon = night ? Moon : WEATHER_ICONS[live?.weather] || CloudSun
  const chip = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink-2'
  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="off">
      <span className={chip} title="Horloge de la simulation (pas l’heure réelle)">
        <Clock className="size-3.5 text-ink-3" aria-hidden="true" />
        <span className="num">{formatSimTime(live?.ts)}</span>
        <span className="font-medium text-ink-3">· simulé</span>
      </span>
      {live && (
        <span className={chip}>
          <WeatherIcon className="size-3.5 text-solar-strong" aria-hidden="true" />
          {WEATHER[live.weather] || live.weather}{night ? ' · nuit' : ''}
        </span>
      )}
      {unavailable ? (
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger-soft px-3 text-xs font-semibold text-danger-strong">
          <WifiOff className="size-3.5" aria-hidden="true" /> Hors ligne
        </span>
      ) : (
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success-soft px-3 text-xs font-semibold text-success-strong">
          <span className="size-2 animate-live rounded-full bg-success" aria-hidden="true" /> En direct
        </span>
      )}
    </div>
  )
}
