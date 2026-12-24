import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { classLike, FUN_RATINGS, reactionTotal } from '../lib/fun'
import { computeStats, fmt } from '../lib/stats'
import { hasReported } from '../lib/store'
import { toggleCompare, useCompare } from '../lib/compare'
import { href } from '../router'
import type { Review } from '../types'
import { Comments } from './Comments'
import { FunFacts } from './FunFacts'
import { HumanGate } from './HumanCheck'
import { Reactions } from './Reactions'
import { VibeCheck } from './VibeCheck'
import { Button, Card, LinkButton, Meter, ScoreBox, Tag, timeAgo } from './ui'

type ReviewSort = 'newest' | 'liked' | 'highest' | 'lowest'

export function TeacherPage({ id }: { id: string }) {
  const { teachers, reviewsFor, loading } = useData()
  const teacher = teachers.find((t) => t.id === id)
  const all = reviewsFor(id)
  const [subject, setSubject] = useState('')
  const [sort, setSort] = useState<ReviewSort>('newest')
  const compare = useCompare()

  const shown = useMemo(() => all.filter((r) => !subject || r.subject === subject), [all, subject])
  const stats = useMemo(() => computeStats(shown), [shown])
  const sorted = useMemo(() => {
    const s = [...shown]
    if (sort === 'newest') s.sort((a, b) => b.created_at.localeCompare(a.created_at))
    if (sort === 'liked') s.sort((a, b) => reactionTotal(b) - reactionTotal(a))
    if (sort === 'highest') s.sort((a, b) => b.overall - a.overall)
    if (sort === 'lowest') s.sort((a, b) => a.overall - b.overall)
    return s
  }, [shown, sort])

  if (loading) return <p className="text-slate-500">Loading…</p>
  if (!teacher) {
    return (
      <Card className="text-center">
        <p className="font-semibold">Teacher not found.</p>
        <a className="text-brand hover:underline" href={href.browse()}>Back to all teachers</a>
      </Card>
    )
  }

  const reviewedSubjects = [...new Set(all.map((r) => r.subject))]

  return (
    <div className="space-y-6">
      <a href={href.browse()} className="text-sm font-medium text-slate-500 hover:text-brand">← All teachers</a>

      <Card className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <ScoreBox value={stats.overall} size="lg" label={`${stats.count} review${stats.count === 1 ? '' : 's'}`} />
        <div className="flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{teacher.name}</h1>
          <p className="text-slate-500">{teacher.school}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {teacher.subjects.map((s) => <Tag key={s} tone="brand">{s}</Tag>)}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <LinkButton href={href.review(teacher.id)}>Rate this teacher</LinkButton>
          <Button variant="secondary" onClick={() => toggleCompare(teacher.id)}>
            {compare.includes(teacher.id) ? '✓ In compare' : '+ Compare'}
          </Button>
        </div>
      </Card>

      {reviewedSubjects.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by subject">
          {['', ...reviewedSubjects].map((s) => (
            <button
              key={s || 'all'}
              role="tab"
              aria-selected={subject === s}
              onClick={() => setSubject(s)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${subject === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400'}`}
            >
              {s || 'All subjects'}
            </button>
          ))}
        </div>
      )}

      {stats.count === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">No reviews yet.</p>
          <p className="mt-1 text-sm text-slate-500">Had {teacher.name}? Help the next class out.</p>
          <LinkButton href={href.review(teacher.id)} className="mt-4">Write the first review</LinkButton>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="space-y-4 lg:col-span-2">
            <h2 className="font-bold">The breakdown</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Meter label="Clarity" hint="explains well" value={stats.clarity} />
              <Meter label="IA / EE feedback" hint="useful + on time" value={stats.feedback} />
              <Meter label="Difficulty" hint="higher = harder" value={stats.difficulty} neutral />
              <Meter label="Workload" hint="higher = more" value={stats.workload} neutral />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <BigStat value={stats.takeAgainPct == null ? '–' : `${stats.takeAgainPct}%`} label="would take again" />
              <BigStat value={fmt(stats.avgGrade)} label="avg. IB grade reported (1–7)" />
            </div>
          </Card>
          <Card className="space-y-4">
            <h2 className="font-bold">Rating spread</h2>
            <Distribution d={stats.distribution} />
            {stats.topTags.length > 0 && (
              <>
                <h3 className="pt-2 text-sm font-semibold text-slate-700">Students say</h3>
                <div className="flex flex-wrap gap-1.5">
                  {stats.topTags.map((t) => <Tag key={t.tag}>{t.tag} <span className="ml-1 text-slate-400">×{t.n}</span></Tag>)}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      <VibeCheck reviews={shown} />

      <FunFacts teacher={teacher} reviews={shown} stats={stats} />

      {sorted.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Reviews</h2>
            <select aria-label="Sort reviews" value={sort} onChange={(e) => setSort(e.target.value as ReviewSort)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              <option value="newest">Newest</option>
              <option value="liked">Most reactions</option>
              <option value="highest">Highest rated</option>
              <option value="lowest">Lowest rated</option>
            </select>
          </div>
          {sorted.map((r) => <ReviewCard key={r.id} review={r} />)}
        </section>
      )}
    </div>
  )
}

function BigStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  )
}

function Distribution({ d }: { d: number[] }) {
  const max = Math.max(1, ...d)
  const labels = ['Awful', 'Poor', 'OK', 'Good', 'Awesome']
  return (
    <div className="space-y-1.5">
      {[4, 3, 2, 1, 0].map((i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 text-slate-600">{labels[i]} {i + 1}</span>
          <div className="h-3 flex-1 rounded bg-slate-100">
            <div className="h-full rounded bg-brand" style={{ width: `${(d[i] / max) * 100}%` }} />
          </div>
          <span className="w-5 text-right font-semibold">{d[i]}</span>
        </div>
      ))}
    </div>
  )
}

const REPORT_REASONS = ['Personal attack or insult', 'Not about teaching', 'Private information', 'Fake / spam', 'Other']

function ReviewCard({ review: r }: { review: Review }) {
  const { store, refresh } = useData()
  const like = classLike(r.class_like)
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(() => hasReported(r.id))

  const [reportError, setReportError] = useState('')

  async function report(reason: string) {
    try {
      await store?.reportReview(r.id, reason)
      setReported(true)
      setReporting(false)
      void refresh()
    } catch (e) {
      setReportError(`Couldn't report: ${(e as Error).message}`)
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex gap-3">
          <ScoreBox value={r.overall} label="Quality" />
          <div className="flex flex-col items-center gap-1">
            <div className="grid h-14 w-14 place-items-center rounded-xl bg-slate-100 text-xl font-bold">{r.difficulty}</div>
            <span className="text-xs font-medium text-slate-500">Difficulty</span>
          </div>
        </div>
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold">{r.subject} {r.level !== 'Core' && r.level}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500">{r.year}</span>
            {r.grade != null && <><span className="text-slate-400">·</span><span className="text-slate-500">Got a {r.grade}</span></>}
            <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${r.would_take_again ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              {r.would_take_again ? 'Would take again' : "Wouldn't take again"}
            </span>
          </div>
          {r.comment ? (
            <p className="mt-2 whitespace-pre-line text-slate-800">{r.comment}</p>
          ) : (
            <p className="mt-2 text-sm text-slate-400">Left ratings only.</p>
          )}
          {r.tip && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">🛟 <b>Survival tip:</b> {r.tip}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {like && <Tag tone="brand">{like.emoji} Like {like.label}</Tag>}
            {FUN_RATINGS.filter((f) => r[f.key] != null).map((f) => (
              <span key={f.key} title={`${f.label}: ${r[f.key]} out of 5`} className="text-xs font-medium text-slate-600">{f.emoji} {r[f.key]}</span>
            ))}
            {r.tags.map((t) => <Tag key={t}>{t}</Tag>)}
            <span className="ml-auto text-xs text-slate-400">
              Workload {r.workload} · Clarity {r.clarity} · Feedback {r.feedback} · {timeAgo(r.created_at)}
            </span>
          </div>
          <Reactions review={r} />
        </div>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3 border-t border-slate-100 pt-2">
        <div className="min-w-0 flex-1"><Comments reviewId={r.id} /></div>
        <div className="shrink-0 pt-1 text-right">
        {reported ? (
          <span className="text-xs text-slate-400">Reported — thanks, we'll take a look.</span>
        ) : reporting ? (
          <div className="flex max-w-md flex-wrap justify-end gap-1.5">
            <HumanGate compact>
              {REPORT_REASONS.map((reason) => (
                <button key={reason} onClick={() => report(reason)} className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100">
                  {reason}
                </button>
              ))}
            </HumanGate>
            <button onClick={() => setReporting(false)} className="px-2 text-xs text-slate-500">Cancel</button>
            {reportError && <span role="alert" className="w-full text-xs text-rose-700">{reportError}</span>}
          </div>
        ) : (
          <button onClick={() => setReporting(true)} className="text-xs text-slate-400 hover:text-rose-600">⚑ Report</button>
        )}
        </div>
      </div>
    </article>
  )
}
