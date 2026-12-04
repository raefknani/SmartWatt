// Décomposition des flux à partir des seuls champs de /api/energy/live.
// Chaque branche relie un nœud au « bus » central de la maison : la somme des
// flux entrants égale la somme des flux sortants (loi des nœuds).
const ACTIVE_W = 1

export function computeFlows(live) {
  const importing = live.grid_import_w >= live.grid_export_w
  const charging = live.battery_w > 0
  return {
    solar: { power: live.pv_w, direction: 'in' },
    grid: {
      power: importing ? live.grid_import_w : live.grid_export_w,
      direction: importing ? 'in' : 'out',
      label: importing ? 'Import' : 'Export',
    },
    battery: {
      power: Math.abs(live.battery_w),
      direction: charging ? 'out' : 'in',
      label: charging ? 'Charge' : 'Décharge',
    },
    house: { power: live.load_w, direction: 'out' },
  }
}

export const isActive = (power) => power > ACTIVE_W
