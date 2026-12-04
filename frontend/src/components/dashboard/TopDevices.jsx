import { Plug } from 'lucide-react'
import { formatPercent, formatPower } from '../../utils/format'
import { EmptyState } from '../ui'

/** Les 3 appareils qui tirent le plus de puissance maintenant (depuis live.devices). */
export function TopDevices({ live }) {
  const top = [...live.devices]
    .filter((device) => device.power_w > 1)
    .sort((a, b) => b.power_w - a.power_w)
    .slice(0, 3)
  if (top.length === 0) {
    return <EmptyState icon={Plug} title="Aucun appareil actif" description="Tous les appareils sont à l’arrêt." className="py-6" />
  }
  return (
    <ol className="space-y-4">
      {top.map((device, index) => {
        const share = live.load_w > 0 ? (device.power_w / live.load_w) * 100 : 0
        return (
          <li key={device.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="num grid size-5 shrink-0 place-items-center rounded-full bg-subtle text-[11px] font-bold text-ink-2">{index + 1}</span>
                <span className="truncate font-medium text-ink">{device.name}</span>
              </span>
              <span className="num shrink-0 font-semibold text-ink">{formatPower(device.power_w)}</span>
            </div>
            {/* Barre = part réelle de la consommation de la maison (donnée, pas décor). */}
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-load-soft">
                <div className="h-full rounded-full bg-load transition-[width] duration-200" style={{ width: `${Math.min(100, share)}%` }} />
              </div>
              <span className="num w-10 text-right text-xs text-ink-3">{formatPercent(share)}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
