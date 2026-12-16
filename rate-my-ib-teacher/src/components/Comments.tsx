import { useState } from 'react'
import { useData } from '../lib/data'
import { checkReply, MAX_REPLY } from '../lib/moderation'
import { hasReportedComment } from '../lib/store'
import type { Comment } from '../types'
import { HumanGate } from './HumanCheck'
import { Button, inputCls, timeAgo } from './ui'

const REASONS = ['Insult or personal attack', 'Private information', 'Spam', 'Other']

/** The replies under one review, folded away until someone opens them. */
export function Comments({ reviewId }: { reviewId: string }) {
  const { commentsFor } = useData()
  const comments = commentsFor(reviewId)
  const [open, setOpen] = useState(false)

  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-brand">
        💬 {comments.length === 0 ? 'Comment' : `${comments.length} comment${comments.length === 1 ? '' : 's'}`}
        <span className="ml-1">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2 border-l-2 border-indigo-100 pl-4">
          {comments.map((c) => <CommentRow key={c.id} comment={c} />)}
          {comments.length === 0 && <p className="text-xs text-slate-400">No comments yet. Had this teacher too? Add to it, or ask a question.</p>}
          <HumanGate>
            <CommentForm reviewId={reviewId} />
          </HumanGate>
        </div>
      )}
    </div>
  )
}

function CommentRow({ comment: c }: { comment: Comment }) {
  const { store, refresh } = useData()
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(() => hasReportedComment(c.id))
  const [error, setError] = useState('')

  async function report(reason: string) {
    try {
      await store?.reportComment(c.id, reason)
      setReported(true)
      setReporting(false)
      void refresh()
    } catch (e) {
      setError(`Couldn't report: ${(e as Error).message}`)
    }
  }

  return (
    <div className="group rounded-xl bg-slate-50 px-3 py-2">
      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-500">Anonymous student</span>
        <span>·</span>
        <span>{timeAgo(c.created_at)}</span>
        <span className="ml-auto">
          {reported ? (
            'Reported'
          ) : reporting ? (
            <button onClick={() => setReporting(false)} className="px-1">Cancel report</button>
          ) : (
            <button onClick={() => setReporting(true)} className="opacity-60 group-hover:opacity-100 hover:text-rose-600">⚑ Report</button>
          )}
        </span>
      </div>
      <p className="mt-0.5 text-sm whitespace-pre-line text-slate-800">{c.body}</p>
      {reporting && !reported && (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px]">
          <HumanGate compact>
            <span className="text-slate-500">Why?</span>
            {REASONS.map((r) => (
              <button key={r} onClick={() => report(r)} className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 hover:bg-rose-100">{r}</button>
            ))}
          </HumanGate>
          {error && <span role="alert" className="w-full text-rose-700">{error}</span>}
        </div>
      )}
    </div>
  )
}

function CommentForm({ reviewId }: { reviewId: string }) {
  const { store, refresh } = useData()
  const [body, setBody] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const { problems } = checkReply(body)
    setErrors(problems)
    if (problems.length || !store) return
    setSaving(true)
    try {
      await store.addComment({ review_id: reviewId, body: body.trim() })
      setBody('')
      await refresh()
    } catch (err) {
      setErrors([`Couldn't post: ${(err as Error).message}`])
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-1.5">
      <div className="flex gap-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={1}
          maxLength={MAX_REPLY + 20}
          placeholder="Add a comment… (keep it about the class)"
          aria-label="Add a comment"
          className={`${inputCls} min-h-10 resize-y`}
        />
        <Button type="submit" disabled={saving || !body.trim()} className="shrink-0">{saving ? '…' : 'Post'}</Button>
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="space-y-0.5 text-xs text-rose-700">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
      )}
    </form>
  )
}
