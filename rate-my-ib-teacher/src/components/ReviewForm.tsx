import { useState } from 'react'
import { useData } from '../lib/data'
import { CLASS_LIKE, FUN_RATINGS } from '../lib/fun'
import { checkComment, checkTip, MAX_COMMENT, MAX_TIP } from '../lib/moderation'
import { DuplicateError, hasReviewed } from '../lib/store'
import { isCore, MAX_TAGS, schoolYears, SUBJECT_GROUPS, TAGS } from '../lib/subjects'
import { go, href } from '../router'
import type { FunKey, Level } from '../types'
import { HumanGate } from './HumanCheck'
import { Button, Card, inputCls, ScaleInput } from './ui'

export function ReviewForm({ id }: { id: string }) {
  const { teachers, store, refresh } = useData()
  const teacher = teachers.find((t) => t.id === id)
  const years = schoolYears()

  const [subject, setSubject] = useState(teacher?.subjects[0] ?? '')
  const [level, setLevel] = useState<Level>(teacher && isCore(teacher.subjects[0]) ? 'Core' : 'HL')
  const [year, setYear] = useState(years[0])
  const [overall, setOverall] = useState(0)
  const [difficulty, setDifficulty] = useState(0)
  const [workload, setWorkload] = useState(0)
  const [clarity, setClarity] = useState(0)
  const [feedback, setFeedback] = useState(0)
  const [takeAgain, setTakeAgain] = useState<boolean | null>(null)
  const [grade, setGrade] = useState<number | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [fun, setFun] = useState<Partial<Record<FunKey, number>>>({})
  const [like, setLike] = useState<string | null>(null)
  const [tip, setTip] = useState('')
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  if (!teacher) return <Card>Teacher not found. <a className="text-brand" href={href.browse()}>Back</a></Card>

  const already = subject && hasReviewed(teacher.id, subject)

  function pickSubject(s: string) {
    setSubject(s)
    setLevel(isCore(s) ? 'Core' : level === 'Core' ? 'HL' : level)
  }

  function toggleTag(t: string) {
    setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length < MAX_TAGS ? [...cur, t] : cur))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const problems: string[] = []
    if (!subject) problems.push('Pick the subject you took with them.')
    if (!overall || !difficulty || !workload || !clarity || !feedback) problems.push('Fill in all five ratings.')
    if (takeAgain == null) problems.push('Would you take them again? Pick yes or no.')
    if (!agree) problems.push('Tick the box to confirm your review follows the guidelines.')
    // A Set, so the same problem in both boxes is only listed once.
    problems.push(...new Set([...checkComment(comment).problems, ...checkTip(tip).problems]))
    setErrors(problems)
    if (problems.length || !store || !teacher) return

    setSaving(true)
    try {
      if (!teacher.subjects.includes(subject)) await store.addSubjectToTeacher(teacher.id, subject)
      await store.addReview({
        teacher_id: teacher.id, subject, level, year, overall, difficulty, workload, clarity, feedback,
        would_take_again: takeAgain!, grade, tags, comment: comment.trim(),
        ...fun, class_like: like, tip: tip.trim() || null,
      })
      await refresh()
      go(href.teacher(teacher.id))
    } catch (err) {
      setErrors([err instanceof DuplicateError ? `You've already reviewed ${teacher.name} for ${subject}.` : `Couldn't save: ${(err as Error).message}`])
    } finally {
      setSaving(false)
    }
  }

  const left = MAX_COMMENT - comment.length

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5">
      <a href={href.teacher(teacher.id)} className="text-sm font-medium text-slate-500 hover:text-brand">← {teacher.name}</a>
      <div>
        <h1 className="text-2xl font-extrabold">Rate {teacher.name}</h1>
        <p className="text-sm text-slate-500">Anonymous. Be honest, be fair, and think about what you'd have wanted to know before picking the class.</p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold text-slate-800 sm:col-span-3">
          Subject
          <select className={`${inputCls} mt-1`} value={subject} onChange={(e) => pickSubject(e.target.value)}>
            <option value="" disabled>Choose…</option>
            <optgroup label={`${teacher.name} teaches`}>
              {teacher.subjects.map((s) => <option key={s}>{s}</option>)}
            </optgroup>
            {SUBJECT_GROUPS.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.subjects.filter((s) => !teacher.subjects.includes(s)).map((s) => <option key={s}>{s}</option>)}
              </optgroup>
            ))}
          </select>
          {already && <span className="mt-1 block text-xs font-normal text-rose-600">You've already reviewed this teacher for {subject}.</span>}
        </label>
        <label className="text-sm font-semibold text-slate-800">
          Level
          <select className={`${inputCls} mt-1`} value={level} disabled={isCore(subject)} onChange={(e) => setLevel(e.target.value as Level)}>
            {isCore(subject) ? <option value="Core">Core</option> : <><option>HL</option><option>SL</option></>}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800">
          School year
          <select className={`${inputCls} mt-1`} value={year} onChange={(e) => setYear(e.target.value)}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800">
          Your IB grade <span className="font-normal text-slate-400">(optional)</span>
          <select className={`${inputCls} mt-1`} value={grade ?? ''} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Prefer not to say</option>
            {[7, 6, 5, 4, 3, 2, 1].map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      </Card>

      <Card className="space-y-5">
        <ScaleInput label="Overall, how good a teacher are they?" value={overall} onChange={setOverall} words={['Awful', 'Awesome']} />
        <ScaleInput label="How difficult is the class?" value={difficulty} onChange={setDifficulty} words={['Very easy', 'Very hard']} />
        <ScaleInput label="How heavy is the workload?" value={workload} onChange={setWorkload} words={['Light', 'Crushing']} />
        <ScaleInput label="How clearly do they explain things?" value={clarity} onChange={setClarity} words={['Confusing', 'Crystal clear']} />
        <ScaleInput label="How useful is their IA / EE / IO feedback?" value={feedback} onChange={setFeedback} words={['Useless or late', 'Detailed + on time']} />
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800">Would you take this teacher again?</legend>
          <div className="flex gap-2">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" aria-pressed={takeAgain === v} onClick={() => setTakeAgain(v)}
                className={`h-11 flex-1 rounded-lg border text-sm font-semibold ${takeAgain === v ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:border-brand'}`}>
                {v ? 'Yes' : 'No'}
              </button>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="space-y-5">
        <div>
          <h2 className="font-bold">The fun part <span className="font-normal text-slate-400">(optional)</span></h2>
          <p className="text-sm text-slate-500">Rate any you like. Tap again to undo.</p>
        </div>
        {FUN_RATINGS.map((f) => (
          <ScaleInput key={f.key} label={`${f.emoji} ${f.question}`} value={fun[f.key] ?? 0} words={f.words}
            onChange={(n) => setFun((cur) => ({ ...cur, [f.key]: cur[f.key] === n ? undefined : n }))} />
        ))}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">This class is like…</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CLASS_LIKE.map((c) => (
              <button key={c.key} type="button" aria-pressed={like === c.key} onClick={() => setLike(like === c.key ? null : c.key)}
                className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${like === c.key ? 'border-brand bg-brand-soft text-brand-dark' : 'border-slate-300 bg-white text-slate-700 hover:border-brand'}`}>
                <span className="block text-2xl" aria-hidden>{c.emoji}</span>{c.label}
              </button>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="space-y-4">
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">Tags <span className="font-normal text-slate-400">— up to {MAX_TAGS}</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {TAGS.map((t) => {
              const on = tags.includes(t)
              const disabled = !on && tags.length >= MAX_TAGS
              return (
                <button key={t} type="button" aria-pressed={on} disabled={disabled} onClick={() => toggleTag(t)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${on ? 'bg-brand text-white ring-brand' : disabled ? 'text-slate-300 ring-slate-200' : 'bg-white text-slate-700 ring-slate-300 hover:ring-brand'}`}>
                  {t}
                </button>
              )
            })}
          </div>
        </fieldset>
        <label className="block text-sm font-semibold text-slate-800">
          Your review <span className="font-normal text-slate-400">(optional)</span>
          <textarea
            className={`${inputCls} mt-1 min-h-36`}
            value={comment}
            maxLength={MAX_COMMENT + 50}
            onChange={(e) => setComment(e.target.value)}
            placeholder="What are lessons like? How do they help with the IA? How do tests compare to the real exams? Who would this class suit?"
          />
          <span className={`mt-1 block text-right text-xs font-normal ${left < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
            {left} left
          </span>
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          🛟 One survival tip <span className="font-normal text-slate-400">(optional)</span>
          <input className={`${inputCls} mt-1`} value={tip} maxLength={MAX_TIP} onChange={(e) => setTip(e.target.value)} placeholder="Start the IA before winter break." />
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-brand" />
          <span>
            I actually took this class, and my review is about the teaching — no insults, rumours or personal details.
            {' '}<a href={href.guidelines()} target="_blank" className="text-brand underline">Guidelines</a>
          </span>
        </label>
      </Card>

      {errors.length > 0 && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <ul className="list-disc space-y-1 pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      <HumanGate>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => go(href.teacher(teacher.id))}>Cancel</Button>
          <Button type="submit" disabled={saving || !!already}>{saving ? 'Posting…' : 'Post review'}</Button>
        </div>
      </HumanGate>
    </form>
  )
}

