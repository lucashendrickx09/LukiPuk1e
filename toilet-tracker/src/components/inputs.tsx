import { useEffect, useId, useRef, useState } from 'react'
import { CURRENCIES, PAY_METHOD_LABELS } from '../lib/fee'
import { compressPhoto } from '../lib/image'
import { BUSYNESS_LABELS } from '../lib/stats'
import type { Busyness, Fee, FeeStatus, PayMethod } from '../types'

export function Stars({ value, size = 16 }: { value: number | null; size?: number }) {
  const v = value ?? 0
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={value == null ? 'Not rated' : `${v.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, v - (i - 1)))
        return (
          <span key={i} className="star">
            <span className="star-bg">★</span>
            <span className="star-fg" style={{ width: `${fill * 100}%` }}>
              ★
            </span>
          </span>
        )
      })}
    </span>
  )
}

export function StarInput({ label, value, onChange }: { label: string; value: number; onChange(v: number): void }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="star-input" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i} star${i > 1 ? 's' : ''}`}
            className={i <= value ? 'on' : ''}
            onClick={() => onChange(i)}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  )
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange(v: T): void
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function BusynessInput({ value, onChange }: { value: Busyness | null; onChange(v: Busyness): void }) {
  return (
    <Segmented<Busyness>
      label="How busy was it?"
      value={value}
      onChange={onChange}
      options={([1, 2, 3, 4] as Busyness[]).map((v) => ({ value: v, label: BUSYNESS_LABELS[v] }))}
    />
  )
}

const LAST_CURRENCY = 'toilet-tracker:currency'

export function FeeInput({ value, onChange, label = 'Do you have to pay?' }: { value: Fee; onChange(f: Fee): void; label?: string }) {
  const id = useId()
  const set = (patch: Partial<Fee>) => onChange({ ...value, ...patch })
  const methods = value.methods ?? []
  const toggle = (m: PayMethod) => set({ methods: methods.includes(m) ? methods.filter((x) => x !== m) : [...methods, m] })
  return (
    <div className="fee-input">
      <Segmented<FeeStatus>
        label={label}
        value={value.status}
        onChange={(status) =>
          set({
            status,
            currency: status === 'paid' ? (value.currency ?? localStorage.getItem(LAST_CURRENCY) ?? 'EUR') : value.currency,
          })
        }
        options={[
          { value: 'free', label: 'Free' },
          { value: 'paid', label: 'Paid' },
          { value: 'unknown', label: 'Not sure' },
        ]}
      />
      {value.status === 'paid' && (
        <>
          <div className="row">
            <label className="field grow" htmlFor={`${id}-amt`}>
              <span className="label">Price</span>
              <input
                id={`${id}-amt`}
                inputMode="decimal"
                placeholder="0.50"
                value={value.amount ?? ''}
                onChange={(e) => {
                  const n = parseFloat(e.target.value.replace(',', '.'))
                  set({ amount: e.target.value === '' ? null : Number.isFinite(n) ? n : value.amount })
                }}
              />
            </label>
            <label className="field" htmlFor={`${id}-cur`}>
              <span className="label">Currency</span>
              <select
                id={`${id}-cur`}
                value={value.currency ?? 'EUR'}
                onChange={(e) => {
                  localStorage.setItem(LAST_CURRENCY, e.target.value)
                  set({ currency: e.target.value })
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="field">
            <span className="label">How can you pay?</span>
            <div className="chips">
              {(Object.keys(PAY_METHOD_LABELS) as PayMethod[]).map((m) => (
                <button key={m} type="button" className={`chip ${methods.includes(m) ? 'on' : ''}`} aria-pressed={methods.includes(m)} onClick={() => toggle(m)}>
                  {PAY_METHOD_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function TriState({ label, value, onChange }: { label: string; value: boolean | null | undefined; onChange(v: boolean | null): void }) {
  return (
    <Segmented<'yes' | 'no' | 'unknown'>
      label={label}
      value={value == null ? 'unknown' : value ? 'yes' : 'no'}
      onChange={(v) => onChange(v === 'unknown' ? null : v === 'yes')}
      options={[
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
        { value: 'unknown', label: "Don't know" },
      ]}
    />
  )
}

/** Pick or take photos. Images are downscaled on the device before upload. */
export function PhotoPicker({ photos, onChange, hint }: { photos: Blob[]; onChange(p: Blob[]): void; hint?: string }) {
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [urls, setUrls] = useState<string[]>([])

  useEffect(() => {
    const u = photos.map((p) => URL.createObjectURL(p))
    setUrls(u)
    return () => u.forEach((x) => URL.revokeObjectURL(x))
  }, [photos])

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const compressed = await Promise.all([...files].slice(0, 6).map((f) => compressPhoto(f)))
      onChange([...photos, ...compressed].slice(0, 6))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="field">
      {hint && <span className="hint">{hint}</span>}
      <div className="photo-strip">
        {urls.map((u, i) => (
          <div key={u} className="thumb">
            <img src={u} alt={`New photo ${i + 1}`} />
            <button type="button" className="thumb-x" aria-label="Remove photo" onClick={() => onChange(photos.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
        {photos.length < 6 && (
          <>
            <button type="button" className="thumb add" onClick={() => camera.current?.click()} disabled={busy}>
              <span aria-hidden>📷</span>
              Take photo
            </button>
            <button type="button" className="thumb add" onClick={() => library.current?.click()} disabled={busy}>
              <span aria-hidden>🖼️</span>
              From library
            </button>
          </>
        )}
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
      <input
        ref={library}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="photo-input"
        onChange={(e) => (add(e.target.files), (e.target.value = ''))}
      />
      {busy && <span className="hint">Preparing photos…</span>}
    </div>
  )
}
