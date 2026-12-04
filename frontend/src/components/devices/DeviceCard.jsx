import { Pencil, Trash2 } from 'lucide-react'
import { energyParts, formatEnergy, powerParts } from '../../utils/format'
import { Menu, StatusBadge, Switch, TONE, cx } from '../ui'
import { STATES, deviceState, profileIcon } from './deviceState'

export function DeviceCard({ device, liveDevice, onToggle, onEdit, onDelete, toggling }) {
  const state = deviceState(device, liveDevice)
  const meta = STATES[state]
  const Icon = profileIcon(device.profile)
  const power = powerParts(liveDevice?.power_w ?? device.power_w)
  const off = state === 'off'

  return (
    <article className={cx('flex flex-col rounded-card border border-line bg-surface p-4 shadow-card transition-colors duration-150', off && 'bg-subtle')}>
      <div className="flex items-start gap-3">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', off ? 'bg-line text-ink-3' : 'bg-load-soft text-load-strong')}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-ink">{device.name}</h3>
          <p className="truncate text-xs text-ink-3">{device.category} · {device.plug_id}</p>
        </div>
        <Menu
          label={`Actions pour ${device.name}`}
          items={[
            { label: 'Modifier', icon: Pencil, onSelect: () => onEdit(device) },
            { label: 'Supprimer', icon: Trash2, onSelect: () => onDelete(device), danger: true },
          ]}
        />
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className={cx('num flex items-baseline gap-1', off ? 'text-ink-3' : 'text-ink')}>
            <span className="text-2xl font-bold tracking-tight">{power.value}</span>
            <span className="text-sm font-semibold text-ink-3">{power.unit}</span>
          </p>
          <p className="num mt-0.5 text-xs text-ink-3">
            {formatEnergy(device.energy_today_kwh) === '—' ? '—' : `${energyParts(device.energy_today_kwh).value} kWh aujourd’hui`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusBadge tone={meta.tone} icon={meta.icon}>{meta.label}</StatusBadge>
          <Switch
            checked={device.is_on}
            disabled={toggling}
            onChange={() => onToggle(device)}
            label={`${device.is_on ? 'Éteindre' : 'Allumer'} ${device.name}`}
          />
        </div>
      </div>
      {/* Barre de ton : état lisible même en survol rapide de la grille. */}
      <span className={cx('mt-4 h-0.5 rounded-full', TONE[meta.tone].fill, state === 'on' ? 'opacity-100' : 'opacity-40')} aria-hidden="true" />
    </article>
  )
}
