import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { matchTeacher, QUESTIONS, type Answers } from '../lib/match'
import { href } from '../router'
import { Card, inputCls, LinkButton } from './ui'

export function Match() {
  const { teachers, reviews, reviewsFor, loading } = useData()
  const [school, setSchool] = useState('')
  const [subject, setSubject] = useState('')
  const [answers, setAnswers] = useState<Answers>({})

  const schools = useMemo(() => [...new Set(teachers.map((t) => t.school))].sort(), [teachers])
  const subjects = useMemo(() => [...new Set(reviews.map((r) => r.subject))].sort(), [reviews])
  const done = QUESTIONS.every((q) => answers[q.key])

  const results = useMemo(
    () =>
      teachers
        .filter((t) => !school || t.school === school)
        .map((teacher) => {
          const rs = reviewsFor(teacher.id).filter((r) => !subject || r.subject === subject)
          return { teacher, count: rs.length, match: matchTeacher(rs, answers) }
        })
        .filter((r) => r.match)
        .sort((a, b) => b.match!.pct - a.match!.pct || b.count - a.count),
    [teachers, reviewsFor, school, subject, answers],
  )

  if (loading) return <p className="text-slate-500">Loading…</p>

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">💘 Teacher Match</h1>
        <p className="text-slate-500">Four quick questions, then see whose class would suit you.</p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-800">
          School
          <select className={`${inputCls} mt-1`} value={school} onChange={(e) => setSchool(e.target.value)}>
            <option value="">All schools</option>
            {schools.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800">
          Subject
          <select className={`${inputCls} mt-1`} value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">Any subject</option>
            {subjects.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </Card>

      {QUESTIONS.map((q, i) => (
        <Card key={q.key}>
          <fieldset>
            <legend className="mb-3 font-bold">{i + 1}. {q.title}</legend>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => {
                const on = answers[q.key] === o.value
                return (
                  <button key={o.value} type="button" aria-pressed={on} onClick={() => setAnswers((a) => ({ ...a, [q.key]: o.value }))}
                    className={`min-h-11 flex-1 basis-36 rounded-xl border px-3 py-2 text-sm font-semibold transition ${on ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand'}`}>
                    <span className="mr-1" aria-hidden>{o.emoji}</span>{o.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        </Card>
      ))}

      {!done ? (
        <p className="text-center text-sm text-slate-500">Answer all four to see your matches ({Object.keys(answers).length} of {QUESTIONS.length}).</p>
      ) : results.length === 0 ? (
        <Card className="text-center">
          <p className="font-semibold">No reviewed teachers match that school and subject yet.</p>
          <LinkButton href={href.browse()} className="mt-4">Browse all teachers</LinkButton>
        </Card>
      ) : (
        <section className="space-y-3" aria-live="polite">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Your matches</h2>
            <button className="text-sm font-medium text-brand hover:underline" onClick={() => setAnswers({})}>Start over</button>
          </div>
          {results.slice(0, 5).map(({ teacher, count, match }, i) => (
            <a key={teacher.id} href={href.teacher(teacher.id)} className={`flex items-center gap-4 rounded-2xl border bg-white p-4 shadow-sm transition hover:border-brand ${i === 0 ? 'border-brand ring-2 ring-brand/20' : 'border-slate-200'}`}>
              <span className="w-16 shrink-0 text-center text-2xl font-extrabold text-brand">{match!.pct}%</span>
              <div className="min-w-0">
                <p className="font-bold text-slate-900">{teacher.name}</p>
                <p className="text-xs text-slate-500">{teacher.subjects.join(' · ')} · {count} review{count === 1 ? '' : 's'}</p>
                {match!.reasons.length > 0 && <p className="mt-1 text-sm text-slate-700">{match!.reasons.join(' · ')}</p>}
              </div>
            </a>
          ))}
          <p className="text-xs text-slate-500">Worked out from student ratings, so with only a review or two, read the reviews before you trust the number.</p>
        </section>
      )}
    </div>
  )
}
