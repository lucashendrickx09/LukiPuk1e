import { useState } from 'react'
import { useData } from '../lib/data'
import { checks, clearPlan, loadPlan, pressure, pressureLabel, savePlan, slotStats, type Slot } from '../lib/planner'
import { fmt } from '../lib/stats'
import { isCore, SUBJECT_GROUPS } from '../lib/subjects'
import { href } from '../router'
import { Card, inputCls, Meter } from './ui'

export function Planner() {
  const { teachers, reviewsFor, loading } = useData()
  const [plan, setPlan] = useState(loadPlan)

  function change(i: number, patch: Partial<Slot>) {
    const next = plan.map((s, j) => (j === i ? { ...s, ...patch } : s))
    setPlan(next)
    savePlan(next)
  }

  if (loading) return <p className="text-slate-500">Loading…</p>

  const rows = plan.map((slot) => ({ slot, stats: slotStats(slot, slot.teacherId ? reviewsFor(slot.teacherId) : []) }))
  const rated = rows.filter((r) => r.stats.count > 0)
  const p = pressure(rows)
  const label = p == null ? null : pressureLabel(p)
  const heaviest = [...rated].sort((a, b) => b.stats.workload! + b.stats.difficulty! - (a.stats.workload! + a.stats.difficulty!))[0]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">🗓️ DP Planner</h1>
          <p className="text-slate-500">Build your six subjects and see how heavy they'd be together. Saved in this browser only.</p>
        </div>
        {plan.some((s) => s.subject) && <button className="text-sm font-medium text-slate-500 hover:text-rose-600" onClick={() => setPlan(clearPlan())}>Clear plan</button>}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ol className="space-y-3 lg:col-span-2">
          {rows.map(({ slot, stats }, i) => {
            const options = teachers.filter((t) => t.subjects.includes(slot.subject))
            return (
              <li key={i} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_5rem_1fr]">
                  <select aria-label={`Subject ${i + 1}`} className={inputCls} value={slot.subject} onChange={(e) => change(i, { subject: e.target.value, teacherId: '' })}>
                    <option value="">Subject {i + 1}…</option>
                    {SUBJECT_GROUPS.filter((g) => !isCore(g.subjects[0])).map((g) => (
                      <optgroup key={g.group} label={g.group}>
                        {g.subjects.map((s) => <option key={s}>{s}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <select aria-label={`Level ${i + 1}`} className={inputCls} value={slot.level} onChange={(e) => change(i, { level: e.target.value as Slot['level'] })}>
                    <option>HL</option><option>SL</option>
                  </select>
                  <select aria-label={`Teacher ${i + 1}`} className={`${inputCls} col-span-2 sm:col-span-1`} value={slot.teacherId} disabled={!options.length} onChange={(e) => change(i, { teacherId: e.target.value })}>
                    <option value="">{!slot.subject ? 'Pick a subject first' : options.length ? 'Teacher…' : 'No teachers listed yet'}</option>
                    {options.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.school})</option>)}
                  </select>
                </div>
                {slot.teacherId && (
                  <p className="mt-2 text-xs text-slate-500">
                    {stats.count === 0 ? 'No reviews for this subject yet, so it isn\'t counted.' : (
                      <>Difficulty <b className="text-slate-800">{fmt(stats.difficulty)}</b> · Workload <b className="text-slate-800">{fmt(stats.workload)}</b> · Rating <b className="text-slate-800">{fmt(stats.overall)}</b> · {stats.count} review{stats.count === 1 ? '' : 's'}</>
                    )}{' '}
                    <a className="font-medium text-brand hover:underline" href={href.teacher(slot.teacherId)}>See teacher</a>
                  </p>
                )}
              </li>
            )
          })}
        </ol>

        <div className="space-y-5">
          <Card className="space-y-4">
            {label && p != null ? (
              <>
                <div className="text-center" data-testid="pressure">
                  <div className="text-5xl" aria-hidden>{label.emoji}</div>
                  <p className="mt-1 text-xl font-extrabold">{label.label}</p>
                  <p className="text-sm text-slate-600">{label.blurb}</p>
                </div>
                <Meter label="Total pressure" value={p} neutral />
                <p className="text-xs text-slate-500">
                  Difficulty and workload from {rated.length} of 6 subjects. HLs count 1.5×.
                  {heaviest && rated.length > 1 && <> Heaviest: <b>{heaviest.slot.subject} {heaviest.slot.level}</b>.</>}
                </p>
              </>
            ) : (
              <p className="text-center text-sm text-slate-500">Pick a subject and a reviewed teacher to see your pressure level.</p>
            )}
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">Diploma checklist</h2>
            <ul className="space-y-1.5 text-sm">
              {checks(plan).map((c) => (
                <li key={c.label} className={c.ok ? 'text-emerald-700' : 'text-slate-600'}>
                  <span aria-hidden>{c.ok ? '✓' : '○'}</span> {c.label}<span className="sr-only">{c.ok ? ' (done)' : ' (not yet)'}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">These are the usual rules. Your coordinator has the final say.</p>
          </Card>
        </div>
      </div>
    </div>
  )
}
