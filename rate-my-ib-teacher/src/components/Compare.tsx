import { useData } from '../lib/data'
import { clearCompare, toggleCompare, useCompare } from '../lib/compare'
import { computeStats, fmt } from '../lib/stats'
import { go, href } from '../router'
import type { TeacherStats } from '../types'
import { Card, LinkButton, ScoreBox, Tag } from './ui'

type Metric = { label: string; get: (s: TeacherStats) => number | null; show: (s: TeacherStats) => string; better: 'high' | 'low' }

const METRICS: Metric[] = [
  { label: 'Overall', get: (s) => s.overall, show: (s) => fmt(s.overall), better: 'high' },
  { label: 'Would take again', get: (s) => s.takeAgainPct, show: (s) => (s.takeAgainPct == null ? '–' : `${s.takeAgainPct}%`), better: 'high' },
  { label: 'Clarity', get: (s) => s.clarity, show: (s) => fmt(s.clarity), better: 'high' },
  { label: 'IA / EE feedback', get: (s) => s.feedback, show: (s) => fmt(s.feedback), better: 'high' },
  { label: 'Difficulty', get: (s) => s.difficulty, show: (s) => fmt(s.difficulty), better: 'low' },
  { label: 'Workload', get: (s) => s.workload, show: (s) => fmt(s.workload), better: 'low' },
  { label: 'Avg. IB grade reported', get: (s) => s.avgGrade, show: (s) => fmt(s.avgGrade), better: 'high' },
  { label: 'Reviews', get: (s) => s.count, show: (s) => String(s.count), better: 'high' },
]

export function Compare({ ids: urlIds }: { ids: string[] }) {
  const { teachers, reviewsFor, loading } = useData()
  const tray = useCompare()
  const ids = urlIds.length ? urlIds : tray
  const cols = ids
    .map((id) => teachers.find((t) => t.id === id))
    .filter((t) => t != null)
    .map((teacher) => ({ teacher, stats: computeStats(reviewsFor(teacher.id)) }))

  if (loading) return <p className="text-slate-500">Loading…</p>
  if (cols.length < 2) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <p className="font-semibold">Pick at least two teachers to compare.</p>
        <p className="mt-1 text-sm text-slate-500">Tick “Compare” on up to three teacher cards — handy when two teachers teach the same subject.</p>
        <LinkButton href={href.browse()} className="mt-4">Browse teachers</LinkButton>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Compare teachers</h1>
        <button className="text-sm font-medium text-slate-500 hover:text-rose-600" onClick={() => { clearCompare(); go(href.browse()) }}>Clear</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              <th className="w-44" />
              {cols.map(({ teacher, stats }) => (
                <th key={teacher.id} className="p-4 text-center align-top">
                  <div className="flex flex-col items-center gap-2">
                    <ScoreBox value={stats.overall} />
                    <a href={href.teacher(teacher.id)} className="font-bold hover:text-brand">{teacher.name}</a>
                    <span className="text-xs font-normal text-slate-500">{teacher.subjects.join(' · ')}</span>
                    <button className="text-xs font-normal text-slate-400 hover:text-rose-600" onClick={() => toggleCompare(teacher.id)}>Remove</button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => {
              const vals = cols.map((c) => m.get(c.stats)).filter((v): v is number => v != null)
              const best = vals.length > 1 ? (m.better === 'high' ? Math.max(...vals) : Math.min(...vals)) : null
              return (
                <tr key={m.label} className="border-b border-slate-100 last:border-0">
                  <th className="p-3 text-left font-medium text-slate-600">
                    {m.label}
                    <span className="block text-[11px] font-normal text-slate-400">{m.better === 'high' ? 'higher is better' : 'higher = more demanding'}</span>
                  </th>
                  {cols.map((c) => {
                    const v = m.get(c.stats)
                    const win = best != null && v === best && m.better === 'high' && m.label !== 'Reviews'
                    return (
                      <td key={c.teacher.id} className={`p-3 text-center text-base font-semibold ${win ? 'bg-emerald-50 text-emerald-700' : ''}`}>
                        {m.show(c.stats)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            <tr>
              <th className="p-3 text-left font-medium text-slate-600">Students say</th>
              {cols.map((c) => (
                <td key={c.teacher.id} className="p-3 text-center">
                  <div className="flex flex-wrap justify-center gap-1">{c.stats.topTags.map((t) => <Tag key={t.tag}>{t.tag}</Tag>)}</div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Green marks the best value in each row (difficulty and workload are left for you to judge). A score from 1–2 reviews says a lot less than one from 10.</p>
    </div>
  )
}

/** Floating bar that appears once teachers are ticked for comparison. */
export function CompareTray() {
  const ids = useCompare()
  const { teachers } = useData()
  if (ids.length === 0) return null
  const names = ids.map((id) => teachers.find((t) => t.id === id)?.name).filter(Boolean)
  return (
    <div className="fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
      <div className="flex max-w-xl flex-1 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-2xl">
        <span className="min-w-0 flex-1 truncate text-sm">
          <b>Compare:</b> {names.join(', ')}
        </span>
        <button onClick={clearCompare} className="text-xs text-slate-300 hover:text-white">Clear</button>
        <a href={href.compare(ids)} aria-disabled={ids.length < 2}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${ids.length < 2 ? 'pointer-events-none bg-slate-700 text-slate-400' : 'bg-white text-slate-900 hover:bg-indigo-50'}`}>
          {ids.length < 2 ? 'Pick 1 more' : `Compare ${ids.length}`}
        </a>
      </div>
    </div>
  )
}
