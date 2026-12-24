import { FUN_RATINGS, funAvg, topClassLike, withTips } from '../lib/fun'
import { fmt } from '../lib/stats'
import type { Review } from '../types'
import { Card } from './ui'

/** The fun ratings on a teacher's page. Hidden until someone fills them in. */
export function VibeCheck({ reviews }: { reviews: Review[] }) {
  const bars = FUN_RATINGS.map((f) => ({ ...f, value: funAvg(reviews, f.key) })).filter((f) => f.value != null)
  const like = topClassLike(reviews)
  const tips = withTips(reviews).slice(0, 3)
  if (!bars.length && !like && !tips.length) return null
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Vibe check</h2>
        {like && <p className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">{like.emoji} This class is like {like.label}</p>}
      </div>
      {bars.length > 0 && (
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {bars.map((b) => (
            <li key={b.key} className="flex items-center gap-3">
              <span className="text-2xl" aria-hidden>{b.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-slate-700">{b.label}</span>
                  <span className="font-semibold">{fmt(b.value)}<span className="text-slate-400">/5</span></span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(b.value! / 5) * 100}%` }} />
                </div>
                <div className="mt-0.5 flex justify-between text-[11px] text-slate-500"><span>{b.words[0]}</span><span>{b.words[1]}</span></div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {tips.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">🛟 Survival tips</h3>
          <ul className="space-y-1.5">
            {tips.map((r) => <li key={r.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800">{r.tip}</li>)}
          </ul>
        </div>
      )}
    </Card>
  )
}
