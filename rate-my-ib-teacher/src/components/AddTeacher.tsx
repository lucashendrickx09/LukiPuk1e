import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { checkTeacherName, normaliseName } from '../lib/moderation'
import { DuplicateError } from '../lib/store'
import { SUBJECT_GROUPS } from '../lib/subjects'
import { go, href } from '../router'
import { HumanGate } from './HumanCheck'
import { Button, Card, inputCls } from './ui'

export function AddTeacher() {
  const { teachers, store, refresh } = useData()
  const schools = useMemo(() => [...new Set(teachers.map((t) => t.school))].sort(), [teachers])
  const [name, setName] = useState('')
  const [school, setSchool] = useState(schools[0] ?? '')
  const [subjects, setSubjects] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  // Spot "Ms Jansen" when someone types "jansen" so we don't get duplicates.
  const similar = useMemo(() => {
    const n = normaliseName(name)
    if (n.length < 3) return []
    return teachers.filter((t) => normaliseName(t.name).includes(n) || n.includes(normaliseName(t.name))).slice(0, 4)
  }, [name, teachers])

  const toggle = (s: string) => setSubjects((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const problems = [...checkTeacherName(name).problems]
    if (school.trim().length < 2) problems.push('Enter the school name.')
    if (subjects.length === 0) problems.push('Pick at least one subject they teach.')
    setErrors(problems)
    if (problems.length || !store) return
    setSaving(true)
    try {
      const t = await store.addTeacher({ name: name.trim().replace(/\s+/g, ' '), school: school.trim(), subjects })
      await refresh()
      go(href.review(t.id))
    } catch (err) {
      if (err instanceof DuplicateError) {
        setErrors([`${name} at ${school} is already on the site.`])
        const id = teachers.find((t) => t.id === err.message || normaliseName(t.name) === normaliseName(name))?.id
        if (id) go(href.teacher(id))
      } else setErrors([`Couldn't save: ${(err as Error).message}`])
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5">
      <a href={href.browse()} className="text-sm font-medium text-slate-500 hover:text-brand">← All teachers</a>
      <div>
        <h1 className="text-2xl font-extrabold">Add a teacher</h1>
        <p className="text-sm text-slate-500">Just their name as students use it, their school and what they teach. Nothing else.</p>
      </div>

      <Card className="space-y-4">
        <label className="block text-sm font-semibold text-slate-800">
          Teacher's name
          <input className={`${inputCls} mt-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ms. Jansen" autoFocus />
        </label>
        {similar.length > 0 && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Already here? →{' '}
            {similar.map((t, i) => (
              <span key={t.id}>{i > 0 && ', '}<a className="font-semibold underline" href={href.teacher(t.id)}>{t.name}</a> <span className="text-amber-700">({t.school})</span></span>
            ))}
          </div>
        )}
        <label className="block text-sm font-semibold text-slate-800">
          School
          <input className={`${inputCls} mt-1`} list="schools" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="Your school's name" />
          <datalist id="schools">{schools.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
      </Card>

      <Card>
        <p className="mb-3 text-sm font-semibold text-slate-800">Subjects they teach <span className="font-normal text-slate-400">({subjects.length} picked)</span></p>
        <div className="space-y-4">
          {SUBJECT_GROUPS.map((g) => (
            <div key={g.group}>
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.group}</p>
              <div className="flex flex-wrap gap-2">
                {g.subjects.map((s) => {
                  const on = subjects.includes(s)
                  return (
                    <button key={s} type="button" aria-pressed={on} onClick={() => toggle(s)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-700 ring-slate-300 hover:ring-brand'}`}>
                      {s}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {errors.length > 0 && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <ul className="list-disc space-y-1 pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      <HumanGate>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => go(href.browse())}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Adding…' : 'Add and write a review'}</Button>
        </div>
      </HumanGate>
    </form>
  )
}
