import {
  AirVent, Car, CookingPot, Droplets, Lightbulb, Monitor, Moon, Plug, PowerOff,
  Refrigerator, Router, Tv, UtensilsCrossed, WashingMachine, Zap,
} from 'lucide-react'

/**
 * Trois états visuels calculés à partir de is_on, running (live) et power_w :
 * - Éteint   : relais coupé (is_on = false) ;
 * - En marche: programme en cours OU puissance > max(5 W ; 10 % du nominal) ;
 * - Veille   : allumé mais quasiment sans consommation (éclairage à 0 W…).
 */
export function deviceState(device, liveDevice) {
  if (!device.is_on) return 'off'
  const power = liveDevice?.power_w ?? device.power_w
  if (liveDevice?.running || power > Math.max(5, 0.1 * device.nominal_power_w)) return 'on'
  return 'standby'
}

export const STATES = {
  on: { label: 'En marche', tone: 'success', icon: Zap },
  standby: { label: 'Veille', tone: 'standby', icon: Moon },
  off: { label: 'Éteint', tone: 'off', icon: PowerOff },
}

export const PROFILE_ICONS = {
  fridge: Refrigerator,
  oven: CookingPot,
  dishwasher: UtensilsCrossed,
  washing_machine: WashingMachine,
  water_heater: Droplets,
  tv: Tv,
  lighting: Lightbulb,
  air_conditioner: AirVent,
  computer: Monitor,
  router: Router,
  ev_charger: Car,
}
export const profileIcon = (profile) => PROFILE_ICONS[profile] || Plug
