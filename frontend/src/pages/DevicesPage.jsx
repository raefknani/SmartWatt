import { Plug, Plus, Search, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DeviceCard } from '../components/devices/DeviceCard'
import { DeviceEditor } from '../components/devices/DeviceEditor'
import { STATES, deviceState } from '../components/devices/deviceState'
import { Button, CardSkeleton, EmptyState, Modal, SelectField, StatusBadge, useToast } from '../components/ui'
import { api } from '../services/api'
import { formatPower } from '../utils/format'

const NO_ROOM = 'Sans pièce'

export default function DevicesPage({ devices, rooms, live, loaded, onRefresh }) {
  const notify = useToast()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState(null)       // null | 'new' | device
  const [deleting, setDeleting] = useState(null)     // device à confirmer
  const [busyId, setBusyId] = useState(null)

  const liveById = useMemo(() => new Map((live?.devices || []).map((item) => [item.id, item])), [live])
  const categories = useMemo(() => [...new Set(devices.map((device) => device.category))].sort(), [devices])

  const counts = useMemo(() => {
    const result = { on: 0, standby: 0, off: 0 }
    devices.forEach((device) => { result[deviceState(device, liveById.get(device.id))] += 1 })
    return result
  }, [devices, liveById])

  // Filtre (recherche sans accents + catégorie) puis regroupement par pièce.
  const groups = useMemo(() => {
    const fold = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    const needle = fold(query.trim())
    const visible = devices.filter((device) =>
      (!category || device.category === category)
      && (!needle || fold(`${device.name} ${device.category} ${device.room_name || ''}`).includes(needle)))
    const order = [...rooms.map((room) => room.name), NO_ROOM]
    const byRoom = new Map()
    visible.forEach((device) => {
      const room = device.room_name || NO_ROOM
      if (!byRoom.has(room)) byRoom.set(room, [])
      byRoom.get(room).push(device)
    })
    return [...byRoom.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  }, [devices, rooms, query, category])

  const toggle = async (device) => {
    setBusyId(device.id)
    try {
      await api.toggleDevice(device.id)
      await onRefresh()
      notify(`« ${device.name} » ${device.is_on ? 'éteint' : 'allumé'}.`)
    } catch {
      notify('Action impossible.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    const device = deleting
    setBusyId(device.id)
    try {
      await api.deleteDevice(device.id)
      await onRefresh()
      notify(`« ${device.name} » supprimé.`)
      setDeleting(null)
    } catch {
      notify('Suppression impossible.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <label htmlFor="device-search" className="sr-only">Rechercher un appareil</label>
          <input
            id="device-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher un appareil, une pièce…"
            className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-3"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SelectField aria-label="Filtrer par catégorie" value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-44 flex-1 lg:flex-none">
            <option value="">Toutes les catégories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </SelectField>
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Ajouter</Button>
        </div>
      </div>

      {loaded && devices.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Répartition des états">
          {Object.entries(STATES).map(([key, meta]) => (
            <li key={key}><StatusBadge tone={meta.tone} icon={meta.icon}>{counts[key]} {meta.label.toLowerCase()}</StatusBadge></li>
          ))}
        </ul>
      )}

      {!loaded && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, index) => <CardSkeleton key={index} lines={2} />)}
        </div>
      )}

      {loaded && devices.length === 0 && (
        <EmptyState icon={Plug} title="Aucun appareil" description="Ajoutez une prise connectée pour commencer à mesurer." action={<Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Ajouter un appareil</Button>} />
      )}
      {loaded && devices.length > 0 && groups.length === 0 && (
        <EmptyState icon={SearchX} title="Aucun résultat" description="Aucun appareil ne correspond à la recherche ou au filtre." action={<Button onClick={() => { setQuery(''); setCategory('') }}>Réinitialiser les filtres</Button>} />
      )}

      {groups.map(([room, items]) => {
        const roomPower = items.reduce((sum, device) => sum + (liveById.get(device.id)?.power_w ?? device.power_w), 0)
        return (
          <section key={room} aria-labelledby={`room-${room}`}>
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h2 id={`room-${room}`} className="text-sm font-bold uppercase tracking-wide text-ink-2">
                {room} <span className="font-medium normal-case tracking-normal text-ink-3">· {items.length} appareil{items.length > 1 ? 's' : ''}</span>
              </h2>
              <span className="num text-sm font-semibold text-ink-2">{formatPower(roomPower)}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {items.map((device) => (
                <DeviceCard
                  key={device.id}
                  device={device}
                  liveDevice={liveById.get(device.id)}
                  toggling={busyId === device.id}
                  onToggle={toggle}
                  onEdit={setEditing}
                  onDelete={setDeleting}
                />
              ))}
            </div>
          </section>
        )
      })}

      <DeviceEditor target={editing} rooms={rooms} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await onRefresh() }} />

      <Modal
        open={deleting !== null}
        size="sm"
        onClose={() => setDeleting(null)}
        title="Supprimer l’appareil ?"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>Annuler</Button>
            <Button variant="danger" loading={busyId === deleting?.id} onClick={confirmDelete}>Supprimer</Button>
          </>
        )}
      >
        <p className="text-sm text-ink-2">
          « {deleting?.name} » et toutes ses mesures seront définitivement supprimés. Cette action est irréversible.
        </p>
      </Modal>
    </div>
  )
}
