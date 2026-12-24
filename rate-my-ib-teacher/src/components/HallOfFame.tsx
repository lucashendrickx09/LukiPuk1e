import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { classLike, easy7, funAvg, spread, withTips } from '../lib/fun'
import { computeStats, fmt } from '../lib/stats'
import { href } from '../router'
import type { Review, Teacher, TeacherStats } from '../types'
import { Card, inputCls } from './ui'

interface Row { teacher: Teacher; reviews: Review[]; stats: TeacherStats; talk: number }

interface Award {
  emoji: string
  title: string
  blurb: string
  score: (r: Row) => number | null
  show: (r: Row) => string
}

const AWARDS: Award[] = [
  { emoji: '🏆', title: 'Fan favourite', blurb: 'Highest overall rating', score: (r) => r.stats.overall, show: (r) => `${fmt(r.stats.overall)} / 5` },
  { emoji: '📝', title: 'IA hero', blurb: 'Most useful IA / EE feedback', score: (r) => r.stats.feedback, show: (r) => `${fmt(r.stats.feedback)} / 5` },
  { emoji: '💡', title: 'Lightbulb award', blurb: 'Explains things most clearly', score: (r) => r.stats.clarity, show: (r) => `${fmt(r.stats.clarity)} / 5` },
  { emoji: '🧗', title: 'The Everest', blurb: 'Hardest class', score: (r) => r.stats.difficulty, show: (r) => `${fmt(r.stats.difficulty)} / 5 difficulty` },
  { emoji: '📚', title: 'Homework machine', blurb: 'Heaviest workload', score: (r) => r.stats.workload, show: (r) => `${fmt(r.stats.workload)} / 5 workload` },
  { emoji: '🎯', title: 'Easy 7', blurb: 'High grades, low stress', score: (r) => easy7(r.stats), show: (r) => `${easy7(r.stats)} / 100` },
  { emoji: '🎓', title: 'Grade booster', blurb: 'Highest average IB grade reported', score: (r) => r.stats.avgGrade, show: (r) => `avg. ${fmt(r.stats.avgGrade)}` },
  { emoji: '😂', title: 'Comedy gold', blurb: 'Funniest lessons', score: (r) => funAvg(r.reviews, 'humour'), show: (r) => `${fmt(funAvg(r.reviews, 'humour'))} / 5` },
  { emoji: '⚡', title: 'Human espresso', blurb: 'Most energy', score: (r) => funAvg(r.reviews, 'energy'), show: (r) => `${fmt(funAvg(r.reviews, 'energy'))} / 5` },
  { emoji: '📖', title: 'Story time legend', blurb: 'Best at going off on a story', score: (r) => funAvg(r.reviews, 'stories'), show: (r) => `${fmt(funAvg(r.reviews, 'stories'))} / 5` },
  { emoji: '🧘', title: 'Zen master', blurb: 'Most chill classroom', score: (r) => funAvg(r.reviews, 'chill'), show: (r) => `${fmt(funAvg(r.reviews, 'chill'))} / 5` },
  { emoji: '🎲', title: 'Pop quiz alert', blurb: 'Best to always be ready', score: (r) => funAvg(r.reviews, 'quiz_risk'), show: (r) => `${fmt(funAvg(r.reviews, 'quiz_risk'))} / 5 danger` },
  { emoji: '🌶️', title: 'Most divisive', blurb: 'Students disagree the most', score: (r) => spread(r.reviews), show: (r) => `±${fmt(spread(r.reviews))} stars` },
  { emoji: '💬', title: 'Most talked about', blurb: 'Most reviews + comments', score: (r) => (r.stats.count + r.talk || null), show: (r) => `${r.stats.count} reviews, ${r.talk} comments` },
]

export function HallOfFame() {
  const { teachers, reviews, comments, reviewsFor, commentsFor, loading } = useData()
  const schools = useMemo(() => [...new Set(teachers.map((t) => t.school))].sort(), [teachers])
  const [school, setSchool] = useState('')

  const rows: Row[] = useMemo(
    () =>
      teachers
        .filter((t) => !school || t.school === school)
        .map((teacher) => {
          const rs = reviewsFor(teacher.id)
          return { teacher, reviews: rs, stats: computeStats(rs), talk: rs.reduce((n, r) => n + commentsFor(r.id).length, 0) }
        })
        .filter((r) => r.stats.count > 0),
    [teachers, school, reviewsFor, commentsFor],
  )
  const scopedReviews = rows.flatMap((r) => r.reviews)
  const all = computeStats(scopedReviews)
  const scopedComments = school ? rows.reduce((n, r) => n + r.talk, 0) : comments.length

  // Prefer teachers with 2+ reviews so one glowing review can't win an award.
  const pool = rows.filter((r) => r.stats.count >= 2).length >= 2 ? rows.filter((r) => r.stats.count >= 2) : rows
  // One award per teacher, so one great teacher doesn't sweep the board.
  // Each award goes to the best teacher who hasn't already won one; if
  // everyone has, it goes to the overall best.
  const awarded = new Set<string>()
  const winners = AWARDS.map((a) => {
    const ranked = pool
      .filter((r) => a.score(r) != null)
      .sort((x, y) => (a.score(y)! - a.score(x)!) || y.stats.count - x.stats.count)
    const best = ranked.find((r) => !awarded.has(r.teacher.id)) ?? ranked[0]
    if (best) awarded.add(best.teacher.id)
    return { award: a, row: best }
  }).filter((w) => w.row)

  if (loading) return <p className="text-slate-500">Loading…</p>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">🏆 Hall of Fame</h1>
          <p className="text-slate-500">Awards, leaderboards and fun numbers from every review.</p>
        </div>
        <label className="text-xs font-semibold text-slate-500">
          School
          <select className={`${inputCls} mt-1 min-w-48`} value={school} onChange={(e) => setSchool(e.target.value)}>
            <option value="">All schools</option>
            {schools.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Total n={String(rows.length)} label="teachers reviewed" />
        <Total n={String(scopedReviews.length)} label="reviews" />
        <Total n={String(scopedComments)} label="comments" />
        <Total n={fmt(all.overall)} label="avg. rating" />
        <Total n={all.takeAgainPct == null ? '–' : `${all.takeAgainPct}%`} label="would take again" />
        <Total n={fmt(all.avgGrade)} label="avg. IB grade" />
      </section>

      {reviews.length === 0 ? (
        <Card className="text-center text-slate-500">No reviews yet. Awards appear once students start rating.</Card>
      ) : (
        <>
          <section>
            <h2 className="text-lg font-bold">Awards</h2>
            <p className="mb-3 text-xs text-slate-500">Awards are spread across as many teachers as possible. Teachers with 2+ reviews get priority.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {winners.map(({ award, row }) => (
                <a key={award.title} href={href.teacher(row!.teacher.id)} className="group flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand hover:shadow-md">
                  <span className="text-4xl" aria-hidden>{award.emoji}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-brand uppercase">{award.title}</p>
                    <p className="truncate font-bold text-slate-900 group-hover:text-brand">{row!.teacher.name}</p>
                    <p className="text-xs text-slate-500">{award.blurb} · <b className="text-slate-700">{award.show(row!)}</b></p>
                  </div>
                </a>
              ))}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <SubjectBoard reviews={scopedReviews} />
            <div className="space-y-4">
              <GradeChart reviews={scopedReviews} />
              <TagCloud reviews={scopedReviews} />
            </div>
          </div>
          <TopTips rows={rows} />
        </>
      )}
    </div>
  )
}

/** The best-liked survival tips across every teacher. */
function TopTips({ rows }: { rows: Row[] }) {
  const name = new Map(rows.map((r) => [r.teacher.id, r.teacher.name]))
  const tips = withTips(rows.flatMap((r) => r.reviews)).slice(0, 6)
  if (!tips.length) return null
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">🛟 Top survival tips</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {tips.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-800">{r.tip}</p>
            <p className="mt-1 text-xs text-slate-500">
              <a className="font-semibold text-brand hover:underline" href={href.teacher(r.teacher_id)}>{name.get(r.teacher_id)}</a> · {r.subject}
              {classLike(r.class_like) && <> · like {classLike(r.class_like)!.label} {classLike(r.class_like)!.emoji}</>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Total({ n, label }: { n: string; label: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
      <div className="text-2xl font-extrabold">{n}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  )
}

/** Which subjects are hardest, heaviest and best-taught. */
function SubjectBoard({ reviews }: { reviews: Review[] }) {
  const [sort, setSort] = useState<'difficulty' | 'workload' | 'overall'>('difficulty')
  const rows = [...new Set(reviews.map((r) => r.subject))]
    .map((subject) => ({ subject, s: computeStats(reviews.filter((r) => r.subject === subject)) }))
    .sort((a, b) => (b.s[sort] ?? 0) - (a.s[sort] ?? 0))
  const head = (key: typeof sort, label: string) => (
    <th className="p-2 text-right">
      <button onClick={() => setSort(key)} className={`font-semibold ${sort === key ? 'text-brand' : 'text-slate-500 hover:text-slate-800'}`}>
        {label}{sort === key && ' ▾'}
      </button>
    </th>
  )
  return (
    <Card>
      <h2 className="font-bold">Subject leaderboard</h2>
      <p className="mb-3 text-xs text-slate-500">Tap a column to re-rank. Based on every review of that subject.</p>
      <table className="w-full text-sm">
        <thead className="border-b border-slate-100 text-xs">
          <tr>
            <th className="p-2 text-left font-semibold text-slate-500">Subject</th>
            {head('difficulty', 'Difficulty')}
            {head('workload', 'Workload')}
            {head('overall', 'Rating')}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ subject, s }, i) => (
            <tr key={subject} className="border-b border-slate-50 last:border-0">
              <td className="p-2">
                <span className="mr-2 text-slate-400">{i + 1}</span>{subject}
                <span className="ml-1 text-xs text-slate-400">({s.count})</span>
              </td>
              <td className="p-2 text-right font-semibold">{fmt(s.difficulty)}</td>
              <td className="p-2 text-right font-semibold">{fmt(s.workload)}</td>
              <td className="p-2 text-right font-semibold">{fmt(s.overall)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function GradeChart({ reviews }: { reviews: Review[] }) {
  const counts = [1, 2, 3, 4, 5, 6, 7].map((g) => reviews.filter((r) => r.grade === g).length)
  const total = counts.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...counts)
  return (
    <Card>
      <h2 className="font-bold">IB grades students reported</h2>
      <p className="mb-3 text-xs text-slate-500">{total} of {reviews.length} reviewers shared their grade.</p>
      <div className="flex h-32 items-end gap-2">
        {counts.map((n, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-semibold text-slate-600">{n || ''}</span>
            <div className={`w-full rounded-t-md ${i === 6 ? 'bg-amber-400' : 'bg-brand'}`} style={{ height: `${(n / max) * 88}px`, minHeight: n ? 4 : 0 }} />
            <span className="text-xs font-bold text-slate-700">{i + 1}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

function TagCloud({ reviews }: { reviews: Review[] }) {
  const counts = new Map<string, number>()
  for (const r of reviews) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  const tags = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const max = Math.max(1, ...counts.values())
  return (
    <Card>
      <h2 className="mb-3 font-bold">What students say most</h2>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {tags.map(([t, n]) => (
          <span key={t} title={`${n}×`} className="font-semibold text-indigo-700" style={{ fontSize: `${0.8 + (n / max) * 0.9}rem`, opacity: 0.55 + (n / max) * 0.45 }}>
            {t}
          </span>
        ))}
      </div>
    </Card>
  )
}
