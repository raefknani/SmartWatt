const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

export const COLORS = {
  load: '#257de0',
  solar: '#f47230',
  battery: '#00b894',
  grid: '#6a4ce2',
  critical: '#dc3c3d',
  good: '#0aac23',
  warning: '#fbb315',
}

export function kw(w) {
  return `${numberFormat.format(w / 1000)} kW`
}

export function watts(w) {
  return Math.abs(w) < 1000 ? `${numberFormat.format(w)} W` : kw(w)
}

export function kwh(v) {
  return `${numberFormat.format(v)} kWh`
}

export function pct(v) {
  return `${numberFormat.format(v)} %`
}

export function hhmm(iso) {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function dateTime(iso) {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso))
}
