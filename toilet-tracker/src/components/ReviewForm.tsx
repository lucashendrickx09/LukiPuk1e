import { useState } from 'react'
import type { Busyness, Fee, Review, ReviewInput } from '../types'
import { BusynessInput, FeeInput, StarInput } from './inputs'

const NAME_KEY = 'toilet-tracker:name'

export function ReviewForm({
  existing,
  currentFee,
  onSubmit,
  onCancel,
}: {
  existing?: Review | null
  currentFee: Fee
  onSubmit(r: ReviewInput): Promise<void>
  onCancel(): void
}) {
  const [overall, setOverall] = useState(existing?.overall ?? 0)
  const [cleanliness, setCleanliness] = useState(existing?.cleanliness ?? 0)
  const [busyness, setBusyness] = useState<Busyness | null>(existing?.busyness ?? null)
  const [fee, setFee] = useState<Fee>(existing?.fee ?? { ...currentFee, reportedAt: null })
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [name, setName] = useState(existing?.authorName ?? localStorage.getItem(NAME_KEY) ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const missing = !overall ? 'Give an overall rating' : !cleanliness ? 'Rate the cleanliness' : !busyness ? 'Say how busy it was' : null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (missing) return setError(missing)
    setSaving(true)
    setError(null)
    try {
      localStorage.setItem(NAME_KEY, name.trim())
      await onSubmit({
        overall,
        cleanliness,
        busyness: busyness!,
        fee: fee.status === 'unknown' ? null : fee,
        comment: comment.trim() || null,
        authorName: name.trim() || null,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your rating')
      setSaving(false)
    }
  }

  return (
    <form className="form" onSubmit={submit} aria-label="Rate this toilet">
      <h3>{existing ? 'Update your rating' : 'Rate this toilet'}</h3>
      <StarInput label="Overall" value={overall} onChange={setOverall} />
      <StarInput label="Cleanliness" value={cleanliness} onChange={setCleanliness} />
      <BusynessInput value={busyness} onChange={setBusyness} />
      <FeeInput label="Did you have to pay?" value={fee} onChange={setFee} />
      <label className="field">
        <span className="label">Comment (optional)</span>
        <textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Toilet paper? Soap? Hard to find?" />
      </label>
      <label className="field">
        <span className="label">Your name (optional)</span>
        <input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Traveller" />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save rating'}
        </button>
      </div>
    </form>
  )
}
