import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { SUBJECT_GROUPS } from '../lib/subjects'
import { computeStats, fmt } from '../lib/stats'
import { funAvg, vibe } from '../lib/fun'
import { go, href } from '../router'
import type { Teacher, TeacherStats } from '../types'
import { toggleCompare, useCompare, MAX_COMPARE } from '../lib/compare'
import { inputCls, LinkButton, ScoreBox, Tag } from './ui'

type SortKey = 'best' | 'most' | 'easiest' | 'hardest' | 'workload' | 'feedback' | 'grade' | 'takeagain' | 'funniest' | 'chill' | 'name' | 'newest'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'best', label: 'Highest rated' },
  { key: 'most', label: 'Most reviewed' },
  { key: 'takeagain', label: 'Would take again %' },
  { key: 'easiest', label: 'Easiest' },
  { key: 'hardest', label: 'Hardest' },
  { key: 'workload', label: 'Lightest workload' },
  { key: 'feedback', label: 'Best IA / EE feedback' },
  { key: 'grade', label: 'Highest avg. IB grade' },
  { key: 'funniest', label: '😂 Funniest' },
  { key: 'chill', label: '🧘 Most chill' },
  { key: 'name', label: 'Name A–Z' },
  { key: 'newest', label: 'Recently added' },
]

interface Row { teacher: Teacher; stats: TeacherStats; humour: number | null; chill: number | null }

/** Null scores always sink to the bottom, whichever direction we sort. */
function byNum(get: (s: TeacherStats, r: Row) => number | null, dir: 1 | -1) {
  return (a: Row, b: Row) => {
    const x = get(a.stats, a), y = get(b.stats, b)
    if (x == null && y == null) return b.stats.count - a.stats.count
    if (x == null) return 1
    if (y == null) return -1
    return (x - y) * dir || b.stats.count - a.stats.count
  }
}

const SORTERS: Record<SortKey, (a: Row, b: Row) => number> = {
  best: byNum((s) => s.overall, -1),
  most: (a, b) => b.stats.count - a.stats.count || a.teacher.name.localeCompare(b.teacher.name),
  takeagain: byNum((s) => s.takeAgainPct, -1),
  easiest: byNum((s) => s.difficulty, 1),
  hardest: byNum((s) => s.difficulty, -1),
  workload: byNum((s) => s.workload, 1),
  feedback: byNum((s) => s.feedback, -1),
  grade: byNum((s) => s.avgGrade, -1),
  funniest: byNum((_, r) => r.humour, -1),
  chill: byNum((_, r) => r.chill, -1),
  name: (a, b) => a.teacher.name.localeCompare(b.teacher.name),
  newest: (a, b) => b.teacher.created_at.localeCompare(a.teacher.created_at),
}

export function Browse() {
  const { teachers, reviewsFor, loading } = useData()
  const [q, setQ] = useState('')
  const [school, setSchool] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState<'' | 'HL' | 'SL'>('')
  const [sort, setSort] = useState<SortKey>('best')
  const [minReviews, setMinReviews] = useState(0)

  const schools = useMemo(() => [...new Set(teachers.map((t) => t.school))].sort(), [teachers])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return teachers
      .filter((t) => !school || t.school === school)
      .filter((t) => !subject || t.subjects.includes(subject))
      .filter((t) => !needle || t.name.toLowerCase().includes(needle) || t.subjects.some((s) => s.toLowerCase().includes(needle)))
      .map((teacher) => {
        // When filtering by subject / level, only count the matching reviews,
        // so "Chemistry HL" ratings aren't diluted by the same teacher's SL class.
        const rs = reviewsFor(teacher.id)
          .filter((r) => !subject || r.subject === subject)
          .filter((r) => !level || r.level === level)
        return { teacher, stats: computeStats(rs), humour: funAvg(rs, 'humour'), chill: funAvg(rs, 'chill') }
      })
      .filter((r) => r.stats.count >= minReviews)
      .sort(SORTERS[sort])
  }, [teachers, reviewsFor, q, school, subject, level, sort, minReviews])

  const filtered = !!(q || school || subject || level || minReviews)

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-10 text-white sm:px-10">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Know what you're signing up for.</h1>
        <p className="mt-2 max-w-xl text-indigo-100">
          Honest reviews of IB teachers by the students who've had them — difficulty, workload, IA support and more,
          so you can pick your HLs and SLs with your eyes open.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a teacher or subject…"
            aria-label="Search teachers"
            className="w-full rounded-xl border-0 bg-white px-4 py-3 text-base text-slate-900 shadow-lg placeholder:text-slate-400 focus:ring-4 focus:ring-white/40 focus:outline-none sm:max-w-md"
          />
          <a href={href.add()} className="inline-flex items-center justify-center rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold ring-1 ring-white/40 hover:bg-white/25">
            + Add a teacher
          </a>
        </div>
      </section>

      <nav aria-label="Things to try" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile emoji="💘" title="Teacher Match" note="4 questions, your best fit" onClick={() => go(href.match())} />
        <Tile emoji="🗓️" title="DP Planner" note="How heavy are your six?" onClick={() => go(href.planner())} />
        <Tile emoji="🏆" title="Hall of Fame" note="Awards and leaderboards" onClick={() => go(href.stats())} />
        <Tile emoji="🎲" title="Surprise me" note="Open a random teacher" disabled={!teachers.length}
          onClick={() => go(href.teacher(teachers[Math.floor(Math.random() * teachers.length)].id))} />
      </nav>

      <section className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-5">
        <label className="col-span-2 text-xs font-semibold text-slate-500 lg:col-span-1">
          School
          <select className={`${inputCls} mt-1`} value={school} onChange={(e) => setSchool(e.target.value)}>
            <option value="">All schools</option>
            {schools.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="col-span-2 text-xs font-semibold text-slate-500 lg:col-span-1">
          Subject
          <select className={`${inputCls} mt-1`} value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>
            {SUBJECT_GROUPS.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.subjects.map((s) => <option key={s}>{s}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Level
          <select className={`${inputCls} mt-1`} value={level} onChange={(e) => setLevel(e.target.value as '' | 'HL' | 'SL')}>
            <option value="">HL + SL</option>
            <option value="HL">HL only</option>
            <option value="SL">SL only</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">
          Minimum reviews
          <select className={`${inputCls} mt-1`} value={minReviews} onChange={(e) => setMinReviews(Number(e.target.value))}>
            <option value={0}>Any</option>
            <option value={1}>1+</option>
            <option value={3}>3+</option>
            <option value={5}>5+</option>
          </select>
        </label>
        <label className="col-span-2 text-xs font-semibold text-slate-500 lg:col-span-1">
          Sort by
          <select className={`${inputCls} mt-1`} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </section>

      <div className="flex items-baseline justify-between">
        <p className="text-sm text-slate-500">
          {loading ? 'Loading…' : `${rows.length} teacher${rows.length === 1 ? '' : 's'}`}
          {(subject || level) && !loading && <> · ratings shown for <b>{[subject, level].filter(Boolean).join(' ')}</b> reviews only</>}
        </p>
        {filtered && (
          <button className="text-sm font-medium text-brand hover:underline" onClick={() => { setQ(''); setSchool(''); setSubject(''); setLevel(''); setMinReviews(0) }}>
            Clear filters
          </button>
        )}
      </div>

      {!loading && rows.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center">
          <p className="font-semibold text-slate-800">No teachers match that.</p>
          <p className="mt-1 text-sm text-slate-500">Can't find yours? Be the first to add them.</p>
          <LinkButton href={href.add()} className="mt-4">+ Add a teacher</LinkButton>
        </div>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {rows.map((r) => <TeacherCard key={r.teacher.id} {...r} />)}
      </ul>
    </div>
  )
}

function Tile({ emoji, title, note, onClick, disabled }: { emoji: string; title: string; note: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-brand hover:shadow-md disabled:opacity-50">
      <span className="text-3xl" aria-hidden>{emoji}</span>
      <span>
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="block text-xs text-slate-500">{note}</span>
      </span>
    </button>
  )
}

function TeacherCard({ teacher, stats }: Row) {
  const compare = useCompare()
  const inCompare = compare.includes(teacher.id)
  const full = !inCompare && compare.length >= MAX_COMPARE
  const v = vibe(stats)
  return (
    <li className="relative flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand hover:shadow-md">
      <ScoreBox value={stats.overall} label="Overall" />
      <div className="min-w-0 flex-1">
        <a href={href.teacher(teacher.id)} className="text-lg font-bold text-slate-900 after:absolute after:inset-0 hover:text-brand">
          {teacher.name}
        </a>
        <p className="truncate text-sm text-slate-500">{teacher.subjects.join(' · ')}</p>
        <p className="text-xs text-slate-400">{teacher.school}</p>
        {v && <span className="mt-1.5 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">{v.emoji} {v.label}</span>}
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Take again" value={stats.takeAgainPct == null ? '–' : `${stats.takeAgainPct}%`} />
          <Stat label="Difficulty" value={fmt(stats.difficulty)} />
          <Stat label="Workload" value={fmt(stats.workload)} />
        </dl>
        {stats.topTags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {stats.topTags.slice(0, 3).map((t) => <Tag key={t.tag}>{t.tag}</Tag>)}
          </div>
        )}
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">{stats.count === 0 ? 'No reviews yet' : `${stats.count} review${stats.count === 1 ? '' : 's'}`}</span>
          <label className={`relative z-10 flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs font-medium ${full ? 'cursor-not-allowed text-slate-300' : 'text-slate-600 hover:bg-slate-100'}`}>
            <input type="checkbox" checked={inCompare} disabled={full} onChange={() => toggleCompare(teacher.id)} className="accent-brand" />
            Compare
          </label>
        </div>
      </div>
    </li>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 py-1.5">
      <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
      <dd className="text-sm font-bold text-slate-900">{value}</dd>
    </div>
  )
}
