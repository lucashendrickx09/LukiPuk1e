import { useState } from 'react'
import { useData } from '../lib/data'
import { REACTIONS } from '../lib/fun'
import { useHuman } from '../lib/human'
import { hasReacted } from '../lib/store'
import type { ReactionKind, Review } from '../types'
import { HumanGate } from './HumanCheck'

/** Tap to react, tap again to take it back. */
export function Reactions({ review }: { review: Review }) {
  const { store, refresh } = useData()
  const human = useHuman()
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')

  async function toggle(kind: ReactionKind) {
    if (!human) return setAsking(true)
    setBusy(true)
    setError('')
    try {
      await store?.setReaction(review.id, kind, !hasReacted(review.id, kind))
      await refresh()
    } catch (e) {
      setError(`Couldn't save that: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {REACTIONS.map((x) => {
          const on = hasReacted(review.id, x.kind)
          const n = review.reactions?.[x.kind] ?? 0
          return (
            <button key={x.kind} type="button" aria-pressed={on} disabled={busy} onClick={() => toggle(x.kind)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ${on ? 'bg-brand-soft text-brand-dark ring-brand' : 'bg-white text-slate-600 ring-slate-200 hover:ring-brand'}`}>
              {x.emoji} {x.label}{n > 0 && <b className="ml-1">{n}</b>}
            </button>
          )
        })}
      </div>
      {asking && !human && <HumanGate compact>{null}</HumanGate>}
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
    </div>
  )
}
