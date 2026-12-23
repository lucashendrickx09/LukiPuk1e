import { useData } from '../lib/data'
import { easy7, ibScore, spread, spreadLabel, subjectRanks, trend, vibe } from '../lib/fun'
import type { Review, Teacher, TeacherStats } from '../types'
import { Card } from './ui'

/** Playful extras on a teacher's page. Shows only what there's enough data for. */
export function FunFacts({ teacher, reviews, stats }: { teacher: Teacher; reviews: Review[]; stats: TeacherStats }) {
  const { teachers, reviewsFor, commentsFor } = useData()
  if (!stats.count) return null
  const v = vibe(stats)
  const ib = ibScore(stats.overall)
  const agree = spreadLabel(spread(reviews))
  const e7 = easy7(stats)
  const t = trend(reviews)
  const ranks = subjectRanks(teacher, teachers, reviewsFor)
  const talk = reviews.reduce((n, r) => n + commentsFor(r.id).length, 0)

  return (
    <Card className="space-y-4">
      {v && (
        <div className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-indigo-50 to-purple-50 p-3">
          <span className="text-3xl" aria-hidden>{v.emoji}</span>
          <div>
            <p className="font-bold text-slate-900">{v.label}</p>
            <p className="text-sm text-slate-600">{v.blurb}</p>
          </div>
        </div>
      )}
      <h2 className="font-bold">Fun facts</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ib != null && <Fact big={String(ib)} label="Their grade on the IB scale" note="overall rating out of 7" />}
        {e7 != null && <Fact big={`${e7}`} label="Easy 7 score" note="high grades, low stress, out of 100" />}
        {ranks.map((r) => (
          <Fact key={r.subject} big={r.rank === 1 ? '🥇 #1' : `#${r.rank}`} label={`of ${r.of} ${r.subject} teachers`} note="at their school" />
        ))}
        <Fact big={`💬 ${talk}`} label={talk === 1 ? 'comment on reviews' : 'comments on reviews'} />
      </div>
      {(agree || t) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {agree && <span className="rounded-full bg-slate-100 px-3 py-1">{agree.emoji} {agree.label}</span>}
          {t && <span className="rounded-full bg-slate-100 px-3 py-1">{t.emoji} {t.label}</span>}
        </div>
      )}
    </Card>
  )
}

function Fact({ big, label, note }: { big: string; label: string; note?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <div className="text-2xl font-extrabold text-slate-900">{big}</div>
      <div className="text-xs font-medium text-slate-600">{label}</div>
      {note && <div className="text-[11px] text-slate-400">{note}</div>}
    </div>
  )
}
