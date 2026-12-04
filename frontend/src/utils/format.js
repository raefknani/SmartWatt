// Formatage des nombres et dates, locale fr-FR partout.
// Les fonction *Parts renvoient { value, unit } pour afficher l'unité plus
// petite que le nombre (« 302,2 » en gros, « W » en discret).

const EMPTY = '—'
const nf = (digits) => new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: digits,
})
const ONE = nf(1)
const TWO = nf(2)
const NONE = nf(0)
const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/** W sous 1 000, kW au-dessus, 1 décimale. Valeur absolue : le sens se dit en texte. */
export function powerParts(watts) {
  if (!isNumber(watts)) return { value: EMPTY, unit: '' }
  const abs = Math.abs(watts)
  return abs < 1000
    ? { value: ONE.format(abs), unit: 'W' }
    : { value: ONE.format(abs / 1000), unit: 'kW' }
}

export function formatPower(watts) {
  const { value, unit } = powerParts(watts)
  return unit ? `${value} ${unit}` : value
}

/** kWh : 2 décimales sous 10 kWh, 1 au-dessus. */
export function energyParts(kwh) {
  if (!isNumber(kwh)) return { value: EMPTY, unit: '' }
  return { value: (Math.abs(kwh) < 10 ? TWO : ONE).format(kwh), unit: 'kWh' }
}

export function formatEnergy(kwh) {
  const { value, unit } = energyParts(kwh)
  return unit ? `${value} ${unit}` : value
}

export function formatPercent(value, digits = 0) {
  return isNumber(value) ? `${nf(digits).format(value)} %` : EMPTY
}

export function formatCurrency(value) {
  return isNumber(value) ? EUR.format(value) : EMPTY
}

export function formatNumber(value, digits = 1) {
  return isNumber(value) ? nf(digits).format(value) : EMPTY
}

export function formatMass(kg) {
  return isNumber(kg) ? `${TWO.format(kg)} kg` : EMPTY
}

/* ------------------------------------------------------------------ dates */
// Le backend renvoie des dates « naïves » (sans fuseau) en heure simulée :
// on les affiche telles quelles, sans conversion.

const pad = (n) => String(n).padStart(2, '0')

export function toDate(iso) {
  return iso instanceof Date ? iso : new Date(iso)
}

export function hhmm(iso) {
  if (!iso) return '--:--'
  const date = toDate(iso)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ddmm(iso) {
  const date = toDate(iso)
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`
}

/** « 04/12 · 03:05 » */
export function formatSimTime(iso) {
  return iso ? `${ddmm(iso)} · ${hhmm(iso)}` : '--/-- · --:--'
}

export function dateTime(iso) {
  return iso ? `${ddmm(iso)} ${hhmm(iso)}` : EMPTY
}

const RELATIVE = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })

/**
 * Temps relatif par rapport à une référence (l'heure SIMULÉE, pas l'horloge
 * du navigateur) : « il y a 40 min », « il y a 3 h », « hier ».
 */
export function relativeTime(iso, referenceIso) {
  if (!iso || !referenceIso) return EMPTY
  const minutes = Math.round((toDate(iso) - toDate(referenceIso)) / 60000)
  if (Math.abs(minutes) < 1) return "à l'instant"
  if (Math.abs(minutes) < 60) return RELATIVE.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return RELATIVE.format(hours, 'hour')
  return RELATIVE.format(Math.round(hours / 24), 'day')
}

/* ------------------------------------------- compatibilité (Assistant) */
export { FLOW as COLORS } from '../styles/colors'
export const watts = formatPower
export const kwh = formatEnergy
export const pct = (value) => formatPercent(value, 1)
