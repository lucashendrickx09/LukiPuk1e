import { useState } from 'react'
import { distanceMeters, formatDistance } from '../lib/geo'
import type { Busyness, Fee, Listed, NewToilet, ReviewInput } from '../types'
import { BusynessInput, FeeInput, PhotoPicker, StarInput, TriState } from './inputs'

interface Props {
  at: { lat: number; lng: number }
  nearby: Listed[]
  onOpenExisting(id: string): void
  onSubmit(t: NewToilet, photos: Blob[], review: ReviewInput | null): Promise<void>
  onMovePin(): void
  onCancel(): void
}

export function AddToiletForm({ at, nearby, onOpenExisting, onSubmit, onMovePin, onCancel }: Props) {
  const [name, setName] = useState('')
  const [photos, setPhotos] = useState<Blob[]>([])
  const [fee, setFee] = useState<Fee>({ status: 'unknown' })
  const [count, setCount] = useState('')
  const [accessible, setAccessible] = useState<boolean | null>(null)
  const [babyChange, setBabyChange] = useState<boolean | null>(null)
  const [hours, setHours] = useState('')
  const [notes, setNotes] = useState('')
  const [overall, setOverall] = useState(0)
  const [cleanliness, setCleanliness] = useState(0)
  const [busyness, setBusyness] = useState<Busyness | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = nearby
    .map((t) => ({ t, d: distanceMeters(at, t) }))
    .filter((x) => x.d < 40)
    .sort((a, b) => a.d - b.d)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!photos.length) return setError('Add at least one photo of the outside so people can find it.')
    if (fee.status === 'paid' && fee.amount == null) return setError('Enter the price, or choose "Not sure".')
    const rated = overall || cleanliness || busyness
    if (rated && !(overall && cleanliness && busyness)) return setError('To rate it now, fill in overall, cleanliness and busyness — or leave all three empty.')
    const n = count ? parseInt(count, 10) : null
    setSaving(true)
    setError(null)
    try {
      await onSubmit(
        {
          name: name.trim() || 'Public toilet',
          lat: at.lat,
          lng: at.lng,
          fee,
          toiletCount: n && n > 0 ? n : null,
          accessible,
          babyChange,
          openingHours: hours.trim() || null,
          notes: notes.trim() || null,
        },
        photos,
        rated ? { overall, cleanliness, busyness: busyness!, fee: fee.status === 'unknown' ? null : fee } : null,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the toilet')
      setSaving(false)
    }
  }

  return (
    <aside className="sheet" aria-label="Add a toilet">
      <div className="sheet-handle" aria-hidden />
      <button className="close" onClick={onCancel} aria-label="Close" type="button">
        ×
      </button>
      <form className="form flat" onSubmit={submit}>
        <h2>Add a toilet</h2>
        <p className="muted">
          📍 {at.lat.toFixed(5)}, {at.lng.toFixed(5)}{' '}
          <button type="button" className="link" onClick={onMovePin}>
            Move pin
          </button>
        </p>

        {close.length > 0 && (
          <div className="notice">
            <b>Already on the map?</b>
            {close.map(({ t, d }) => (
              <button type="button" key={t.id} className="link" onClick={() => onOpenExisting(t.id)}>
                {t.name} · {formatDistance(d)} away
              </button>
            ))}
            <span className="muted">If it's the same one, rate or confirm it instead.</span>
          </div>
        )}

        <div className="field">
          <span className="label">Photos of the outside *</span>
          <PhotoPicker photos={photos} onChange={setPhotos} hint="Show the entrance and signs so others can spot it. No photos of people, please." />
        </div>

        <label className="field">
          <span className="label">Name or landmark</span>
          <input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Toilets by the north entrance of Central Station" />
        </label>

        <FeeInput value={fee} onChange={setFee} />

        <label className="field">
          <span className="label">Number of toilets</span>
          <input inputMode="numeric" pattern="[0-9]*" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="e.g. 4" />
        </label>

        <TriState label="Wheelchair accessible?" value={accessible} onChange={setAccessible} />
        <TriState label="Baby changing table?" value={babyChange} onChange={setBabyChange} />

        <label className="field">
          <span className="label">Opening hours (optional)</span>
          <input maxLength={200} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 06:00–22:00, or 24/7" />
        </label>
        <label className="field">
          <span className="label">Notes (optional)</span>
          <textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Down the stairs, code on receipt, ask the attendant…" />
        </label>

        <fieldset className="subform">
          <legend>Used it? Rate it now (optional)</legend>
          <StarInput label="Overall" value={overall} onChange={setOverall} />
          <StarInput label="Cleanliness" value={cleanliness} onChange={setCleanliness} />
          <BusynessInput value={busyness} onChange={setBusyness} />
        </fieldset>

        {error && <p className="error">{error}</p>}
        <div className="actions sticky">
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving}>
            {saving ? 'Adding…' : 'Add toilet'}
          </button>
        </div>
      </form>
    </aside>
  )
}
