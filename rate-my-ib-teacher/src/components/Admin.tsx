import { useCallback, useEffect, useMemo, useState } from 'react'
import { getAdmin, type AdminComment, type AdminData, type AdminReview } from '../lib/admin'
import { useData } from '../lib/data'
import { SITE_KEY } from '../lib/human'
import { Turnstile } from './HumanCheck'
import { href } from '../router'
import type { Teacher } from '../types'
import { Button, Card, inputCls, timeAgo } from './ui'

type Tab = 'overview' | 'reports' | 'reviews' | 'teachers'

export function Admin() {
  const admin = getAdmin()
  const [who, setWho] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    admin.currentAdmin().then(setWho, () => setWho(null))
  }, [admin])

  if (who === undefined) return <p className="text-slate-500">Checking sign-in…</p>
  if (who === null) return <SignIn onIn={setWho} />
  return <Dashboard who={who} onOut={() => setWho(null)} />
}

function SignIn({ onIn }: { onIn: (who: string) => void }) {
  const admin = getAdmin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Once captcha is on in Supabase, password sign-in needs a token too.
  const needsToken = admin.mode === 'shared' && !!SITE_KEY
  const [token, setToken] = useState('')
  const [widget, setWidget] = useState(0) // bump to get a fresh single-use token
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await admin.signIn(email, password, token || undefined)
      onIn((await admin.currentAdmin()) ?? email)
    } catch (err) {
      setError((err as Error).message)
      setToken('')
      setWidget((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-extrabold">Admin sign-in</h1>
      <Card className="space-y-3">
        <label className="block text-sm font-semibold">Email<input type="email" autoComplete="username" className={`${inputCls} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="block text-sm font-semibold">Password<input type="password" autoComplete="current-password" className={`${inputCls} mt-1`} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {needsToken && <Turnstile key={widget} onToken={setToken} />}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <Button type="submit" disabled={busy || (needsToken && !token)} className="w-full">{busy ? 'Signing in…' : 'Sign in'}</Button>
      </Card>
      <p className="text-xs text-slate-500">Admin accounts are set up in Supabase. See the README.</p>
    </form>
  )
}

function Dashboard({ who, onOut }: { who: string; onOut: () => void }) {
  const admin = getAdmin()
  const { refresh } = useData()
  const [tab, setTab] = useState<Tab>('overview')
  const [days, setDays] = useState(30)
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setData(await admin.load(days))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }, [admin, days])
  useEffect(() => {
    void reload()
  }, [reload])

  /** Run an action, then refresh both the admin data and the public site. */
  const act = async (fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    }
    await Promise.all([reload(), refresh()])
  }

  const openReports = data ? data.reviews.filter((r) => r.reports > 0).length + data.comments.filter((c) => c.reports > 0).length : 0
  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'reports', label: `Reports${openReports ? ` (${openReports})` : ''}` },
    { key: 'reviews', label: 'Reviews & comments' },
    { key: 'teachers', label: 'Teachers' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">🛠️ Admin</h1>
        <span className="text-sm text-slate-500">{admin.mode === 'local' ? 'Demo mode: this browser only, no sign-in needed' : `Signed in as ${who}`}</span>
        {admin.mode === 'shared' && (
          <Button variant="ghost" className="ml-auto" onClick={async () => { await admin.signOut(); onOut() }}>Sign out</Button>
        )}
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === t.key ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-slate-800'} ${t.key === 'reports' && openReports ? 'text-rose-600' : ''}`}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {!data ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <>
          {tab === 'overview' && <Overview data={data} days={days} setDays={setDays} />}
          {tab === 'reports' && <Reports data={data} act={act} />}
          {tab === 'reviews' && <AllReviews data={data} act={act} />}
          {tab === 'teachers' && <Teachers data={data} act={act} />}
        </>
      )}
    </div>
  )
}

/* ------------------------------- overview -------------------------------- */
function Overview({ data, days, setDays }: { data: AdminData; days: number; setDays: (n: number) => void }) {
  const since = data.traffic.by_day[0]?.day ?? ''
  const inRange = (iso: string) => iso.slice(0, 10) >= since
  const newReviews = data.reviews.filter((r) => inRange(r.created_at))
  const newComments = data.comments.filter((c) => inRange(c.created_at))
  const name = useTeacherNames(data.teachers)

  const activity = data.traffic.by_day.map((d) => ({
    day: d.day,
    a: newReviews.filter((r) => r.created_at.startsWith(d.day)).length,
    b: newComments.filter((c) => c.created_at.startsWith(d.day)).length,
  }))

  const schools = new Map<string, number>()
  for (const r of data.reviews) {
    const s = data.teachers.find((t) => t.id === r.teacher_id)?.school ?? '?'
    schools.set(s, (schools.get(s) ?? 0) + 1)
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-1">
        {[7, 30, 90].map((n) => (
          <button key={n} onClick={() => setDays(n)} aria-pressed={days === n}
            className={`rounded-full px-3 py-1 text-sm font-medium ${days === n ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            Last {n} days
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile n={data.traffic.visitors} label="visitors" />
        <Tile n={data.traffic.views} label="page views" />
        <Tile n={newReviews.length} label="new reviews" />
        <Tile n={newComments.length} label="new comments" />
        <Tile n={data.teachers.filter((t) => inRange(t.created_at)).length} label="new teachers" />
        <Tile n={data.reviews.filter((r) => r.reports > 0).length + data.comments.filter((c) => c.reports > 0).length} label="items reported" warn />
      </div>

      <Card>
        <h2 className="font-bold">Traffic</h2>
        <Legend a="Page views" b="Visitors" />
        <Bars rows={data.traffic.by_day.map((d) => ({ day: d.day, a: d.views, b: d.visitors }))} overlay />
      </Card>
      <Card>
        <h2 className="font-bold">New content</h2>
        <Legend a="Reviews" b="Comments" />
        <Bars rows={activity} />
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-bold">Most visited pages</h2>
          {data.traffic.top_pages.length === 0 && <p className="text-sm text-slate-500">No visits in this period yet.</p>}
          <ol className="space-y-1 text-sm">
            {data.traffic.top_pages.map((p) => (
              <li key={p.path} className="flex justify-between gap-3">
                <span className="truncate">{pageLabel(p.path, name)}</span>
                <b>{p.views}</b>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <h2 className="mb-2 font-bold">Reviews per school (all time)</h2>
          <ol className="space-y-1 text-sm">
            {[...schools.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => (
              <li key={s} className="flex justify-between"><span>{s}</span><b>{n}</b></li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  )
}

function Tile({ n, label, warn = false }: { n: number; label: string; warn?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 text-center ${warn && n > 0 ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-white'}`}>
      <div className={`text-2xl font-extrabold ${warn && n > 0 ? 'text-rose-700' : ''}`}>{n}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  )
}

function Legend({ a, b }: { a: string; b: string }) {
  return (
    <div className="mt-1 mb-3 flex gap-4 text-xs text-slate-500">
      <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-300" />{a}</span>
      <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-brand" />{b}</span>
    </div>
  )
}

/**
 * Daily bars. `overlay`: b is a subset of a (visitors within views), drawn on
 * top of it. Otherwise a and b are stacked (reviews + comments).
 */
function Bars({ rows, overlay = false }: { rows: { day: string; a: number; b: number }[]; overlay?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => (overlay ? r.a : r.a + r.b)))
  const label = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const every = Math.ceil(rows.length / 8)
  return (
    <div>
      <div className="flex h-36 items-end gap-px">
        {rows.map((r) => {
          const ha = (r.a / max) * 100
          const hb = (r.b / max) * 100
          return (
            <div key={r.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${label(r.day)}: ${r.a} / ${r.b}`}>
              {overlay ? (
                <div className="relative w-full rounded-t-sm bg-indigo-300" style={{ height: `${ha}%` }}>
                  <div className="absolute inset-x-0 bottom-0 rounded-t-sm bg-brand" style={{ height: ha ? `${(hb / ha) * 100}%` : 0 }} />
                </div>
              ) : (
                <>
                  <div className="w-full rounded-t-sm bg-brand" style={{ height: `${hb}%` }} />
                  <div className="w-full bg-indigo-300" style={{ height: `${ha}%` }} />
                </>
              )}
              <span className="pointer-events-none absolute -top-6 left-1/2 z-10 hidden -translate-x-1/2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-white group-hover:block">
                {label(r.day)} · {r.a} / {r.b}
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex gap-px text-[10px] whitespace-nowrap text-slate-400">
        {rows.map((r, i) => <span key={r.day} className="flex-1 text-center">{i % every === 0 ? label(r.day) : ''}</span>)}
      </div>
    </div>
  )
}

function useTeacherNames(teachers: Teacher[]) {
  return useMemo(() => new Map(teachers.map((t) => [t.id, t.name])), [teachers])
}

function pageLabel(path: string, name: Map<string, string>): string {
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) return '🏠 Home (browse)'
  if (parts[0] === 'teacher') {
    const n = name.get(parts[1]) ?? 'deleted teacher'
    return parts[2] === 'review' ? `✍️ Rate ${n}` : `👤 ${n}`
  }
  return { stats: '🏆 Hall of Fame', add: '➕ Add a teacher', compare: '⚖️ Compare', guidelines: '📜 Guidelines' }[parts[0]] ?? path
}

/* -------------------------------- reports -------------------------------- */
type Act = (fn: () => Promise<void>) => Promise<void>

function Reports({ data, act }: { data: AdminData; act: Act }) {
  const admin = getAdmin()
  const name = useTeacherNames(data.teachers)
  const items = [
    ...data.reviews.filter((r) => r.reports > 0).map((r) => ({ kind: 'review' as const, item: r })),
    ...data.comments.filter((c) => c.reports > 0).map((c) => ({ kind: 'comment' as const, item: c })),
  ].sort((a, b) => b.item.reports - a.item.reports)

  if (items.length === 0) return <Card className="text-center text-slate-500">Nothing reported. 🎉</Card>
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500"><b>Delete</b> removes it for good. <b>Keep</b> clears its reports and puts it back if it was hidden.</p>
      {items.map(({ kind, item }) => {
        const review = kind === 'review' ? (item as AdminReview) : data.reviews.find((r) => r.id === (item as AdminComment).review_id)
        const teacher = review ? name.get(review.teacher_id) : undefined
        return (
          <Card key={item.id} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-slate-900 px-2 py-0.5 font-semibold text-white">{kind}</span>
              {teacher && review && <a className="font-semibold text-brand hover:underline" href={href.teacher(review.teacher_id)}>{teacher}</a>}
              <span className="text-slate-400">{timeAgo(item.created_at)}</span>
              {item.hidden && <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-700">hidden from site</span>}
              <span className="ml-auto font-semibold text-rose-700">⚑ {item.reports} report{item.reports === 1 ? '' : 's'}</span>
            </div>
            <p className="text-slate-800">{kind === 'review' ? <ReviewText review={item as AdminReview} /> : (item as AdminComment).body}</p>
            <div className="flex flex-wrap gap-1">
              {Object.entries(count(item.reasons)).map(([reason, n]) => (
                <span key={reason} className="rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-700">{reason}{n > 1 && ` ×${n}`}</span>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => act(() => (kind === 'review' ? admin.clearReviewReports(item.id) : admin.clearCommentReports(item.id)))}>Keep</Button>
              <Button className="bg-rose-600 hover:bg-rose-700" onClick={() => act(() => (kind === 'review' ? admin.deleteReview(item.id) : admin.deleteComment(item.id)))}>Delete</Button>
            </div>
          </Card>
        )
      })}
    </div>
  )
}

/** Everything a student typed into a review, so moderators see all of it. */
function ReviewText({ review: r }: { review: AdminReview }) {
  if (!r.comment && !r.tip) return <span className="text-slate-400">(ratings only, nothing written)</span>
  return <>{r.comment}{r.tip && <span className="block text-sm text-slate-600">🛟 Tip: {r.tip}</span>}</>
}

const count = (xs: string[]) => xs.reduce<Record<string, number>>((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {})

/* ------------------------------ all reviews ------------------------------ */
function AllReviews({ data, act }: { data: AdminData; act: Act }) {
  const admin = getAdmin()
  const name = useTeacherNames(data.teachers)
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const reviews = [...data.reviews]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((r) => {
      if (!needle) return true
      const comments = data.comments.filter((c) => c.review_id === r.id).map((c) => c.body).join(' ')
      return `${r.comment} ${r.tip ?? ''} ${comments} ${name.get(r.teacher_id)} ${r.subject}`.toLowerCase().includes(needle)
    })

  return (
    <div className="space-y-3">
      <input className={inputCls} placeholder="Search reviews, comments, teachers, subjects…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search reviews" />
      <p className="text-xs text-slate-500">{reviews.length} review{reviews.length === 1 ? '' : 's'}</p>
      {reviews.map((r) => (
        <Card key={r.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <a className="font-semibold text-brand hover:underline" href={href.teacher(r.teacher_id)}>{name.get(r.teacher_id)}</a>
            <span>{r.subject} {r.level !== 'Core' && r.level}</span>
            <span>· {r.overall}/5 · {timeAgo(r.created_at)}</span>
            {r.hidden && <span className="rounded-full bg-rose-100 px-2 font-semibold text-rose-700">hidden</span>}
            {r.reports > 0 && <span className="text-rose-600">⚑ {r.reports}</span>}
            <button className="ml-auto rounded px-2 py-1 font-semibold text-rose-600 hover:bg-rose-50" onClick={() => confirm('Delete this review and its comments?') && act(() => admin.deleteReview(r.id))}>
              Delete review
            </button>
          </div>
          <p className="text-sm text-slate-800"><ReviewText review={r} /></p>
          {data.comments.filter((c) => c.review_id === r.id).map((c) => (
            <div key={c.id} className="ml-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
              <span className="flex-1">💬 {c.body}{c.reports > 0 && <span className="ml-2 text-xs text-rose-600">⚑ {c.reports}</span>}</span>
              <button className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => act(() => admin.deleteComment(c.id))}>Delete</button>
            </div>
          ))}
        </Card>
      ))}
    </div>
  )
}

/* -------------------------------- teachers ------------------------------- */
function Teachers({ data, act }: { data: AdminData; act: Act }) {
  const admin = getAdmin()
  const [q, setQ] = useState('')
  const rows = data.teachers
    .filter((t) => `${t.name} ${t.school}`.toLowerCase().includes(q.trim().toLowerCase()))
    .map((t) => ({ t, n: data.reviews.filter((r) => r.teacher_id === t.id).length }))
    .sort((a, b) => b.t.created_at.localeCompare(a.t.created_at))
  return (
    <div className="space-y-3">
      <input className={inputCls} placeholder="Search teachers or schools…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search teachers" />
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
            <tr><th className="p-3">Teacher</th><th className="p-3">School</th><th className="p-3 text-right">Reviews</th><th className="p-3">Added</th><th /></tr>
          </thead>
          <tbody>
            {rows.map(({ t, n }) => (
              <tr key={t.id} className="border-b border-slate-50 last:border-0">
                <td className="p-3"><a className="font-semibold hover:text-brand" href={href.teacher(t.id)}>{t.name}</a><div className="text-xs text-slate-400">{t.subjects.join(', ')}</div></td>
                <td className="p-3 text-slate-600">{t.school}</td>
                <td className="p-3 text-right font-semibold">{n}</td>
                <td className="p-3 text-slate-500">{timeAgo(t.created_at)}</td>
                <td className="p-3 text-right">
                  <button className="rounded px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    onClick={() => confirm(`Delete ${t.name} and all ${n} of their reviews? This can't be undone.`) && act(() => admin.deleteTeacher(t.id))}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Use delete for joke entries, duplicates, or when a teacher or school asks to be removed.</p>
    </div>
  )
}
