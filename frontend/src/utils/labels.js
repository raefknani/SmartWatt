// Dictionnaire des libellés : l'API renvoie des codes techniques en anglais,
// l'interface n'affiche que du français.

export const SCENARIOS = {
  normal: { label: 'Normal', description: 'Journée type : météo variable et usages habituels.' },
  sunny: { label: 'Ensoleillé', description: 'Ciel dégagé : production solaire maximale.' },
  cloudy: { label: 'Nuageux', description: 'Couverture nuageuse forte : production réduite.' },
  night: { label: 'Nuit', description: 'Avance à 22 h : aucune production, la batterie prend le relais.' },
  surplus: { label: 'Surplus solaire', description: 'Matinée ensoleillée, appareils arrêtés : export vers le réseau.' },
  high_load: { label: 'Forte consommation', description: 'Four, chauffe-eau, borne et lave-linge démarrent ensemble.' },
  battery_low: { label: 'Batterie faible', description: 'Batterie à 12 % : import réseau et alerte probable.' },
  battery_full: { label: 'Batterie pleine', description: 'Batterie à 98 % : le surplus part vers le réseau.' },
}
export const SCENARIO_ORDER = [
  'normal', 'sunny', 'cloudy', 'night', 'surplus', 'high_load', 'battery_low', 'battery_full',
]

export const WEATHER = {
  sunny: 'Ensoleillé',
  variable: 'Variable',
  cloudy: 'Nuageux',
}

export const SEVERITY = {
  critical: 'Critique',
  warning: 'Avertissement',
}

export const ALERT_TYPES = {
  house_threshold: 'Surcharge de la maison',
  device_threshold: 'Appareil au-dessus de son seuil',
  battery_low: 'Batterie faible',
}

export const PROFILES = {
  fridge: 'Réfrigérateur',
  oven: 'Four',
  dishwasher: 'Lave-vaisselle',
  washing_machine: 'Lave-linge',
  water_heater: 'Chauffe-eau',
  tv: 'Téléviseur',
  lighting: 'Éclairage',
  air_conditioner: 'Climatiseur',
  computer: 'Ordinateur',
  router: 'Box internet',
  ev_charger: 'Borne de recharge',
}

export const label = (dictionary, key) => {
  const entry = dictionary[key]
  if (!entry) return key ?? '—'
  return typeof entry === 'string' ? entry : entry.label
}
