import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import { PROFILES } from '../../utils/labels'
import { Button, Checkbox, Modal, SelectField, TextField, useToast } from '../ui'

const EMPTY = {
  name: '', category: '', room_id: '', plug_id: '', nominal_power_w: 100,
  profile: 'router', is_on: true, shiftable: false, max_power_w: '',
}

const toForm = (device) => (device ? {
  name: device.name,
  category: device.category,
  room_id: device.room_id ?? '',
  plug_id: device.plug_id,
  nominal_power_w: device.nominal_power_w,
  profile: device.profile,
  is_on: device.is_on,
  shiftable: device.shiftable,
  max_power_w: device.max_power_w ?? '',
} : EMPTY)

/** Création / modification d'un appareil. Même payload qu'avant (POST/PUT /devices). */
export function DeviceEditor({ target, rooms, onClose, onSaved }) {
  const notify = useToast()
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isNew = target === 'new'

  useEffect(() => {
    setForm(toForm(isNew ? null : target))
    setError('')
  }, [target, isNew])

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload = {
      ...form,
      room_id: form.room_id === '' ? null : Number(form.room_id),
      plug_id: form.plug_id || null,
      nominal_power_w: Number(form.nominal_power_w),
      max_power_w: form.max_power_w === '' ? null : Number(form.max_power_w),
    }
    try {
      if (isNew) await api.createDevice(payload)
      else await api.updateDevice(target.id, payload)
      notify(isNew ? `« ${payload.name} » ajouté.` : `« ${payload.name} » enregistré.`)
      onSaved()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title={isNew ? 'Ajouter un appareil' : 'Modifier l’appareil'}
      description="Les mesures commencent au prochain pas de simulation."
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="device-form" loading={saving}>Enregistrer</Button>
        </>
      )}
    >
      <form id="device-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-strong sm:col-span-2">{error}</p>}
        <TextField label="Nom" required value={form.name} onChange={set('name')} />
        <TextField label="Catégorie" required value={form.category} onChange={set('category')} />
        <SelectField label="Pièce" value={form.room_id} onChange={set('room_id')}>
          <option value="">Sans pièce</option>
          {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
        </SelectField>
        <SelectField label="Profil de consommation" value={form.profile} onChange={set('profile')}>
          {Object.entries(PROFILES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </SelectField>
        <TextField label="Puissance nominale" type="number" min="1" required unit="W" value={form.nominal_power_w} onChange={set('nominal_power_w')} />
        <TextField label="Seuil d’alerte" type="number" min="1" unit="W" hint="Optionnel : alerte au-delà de cette puissance." value={form.max_power_w} onChange={set('max_power_w')} />
        <TextField label="Identifiant de prise" hint="Généré automatiquement si vide." value={form.plug_id} onChange={set('plug_id')} className="sm:col-span-2" />
        <Checkbox label="Allumé" checked={form.is_on} onChange={set('is_on')} />
        <Checkbox label="Déplaçable (programmable)" checked={form.shiftable} onChange={set('shiftable')} />
      </form>
    </Modal>
  )
}
