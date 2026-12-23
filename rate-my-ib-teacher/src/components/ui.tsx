import type { ReactNode } from 'react'
import { fmt, qualityTone } from '../lib/stats'

export function ScoreBox({ value, size = 'md', label }: { value: number | null; size?: 'md' | 'lg'; label?: string }) {
  const dims = size === 'lg' ? 'h-24 w-24 text-4xl' : 'h-14 w-14 text-xl'
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`${dims} ${qualityTone(value)} grid place-items-center rounded-xl font-bold`} aria-label={`${label ?? 'Overall'} ${fmt(value)} out of 5`}>
        {fmt(value)}
      </div>
      {label && <span className="text-xs font-medium text-slate-500">{label}</span>}
    </div>
  )
}

/** A 1–5 bar. `neutral` for metrics with no right answer (difficulty, workload). */
export function Meter({ label, value, hint, neutral = false }: { label: string; value: number | null; hint?: string; neutral?: boolean }) {
  const pct = value == null ? 0 : (value / 5) * 100
  // Hard or heavy isn't "bad" — some students want a demanding class — so
  // those metrics get a neutral colour instead of a red/green verdict.
  const colour = value == null ? 'bg-slate-300' : neutral ? 'bg-brand' : value >= 4 ? 'bg-emerald-500' : value >= 3 ? 'bg-amber-400' : 'bg-rose-500'
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-medium text-slate-700">
          {label}
          {hint && <span className="ml-1 text-xs font-normal text-slate-400">{hint}</span>}
        </span>
        <span className="font-semibold text-slate-900">{fmt(value)}<span className="text-slate-400">/5</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${colour}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Tag({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'brand' }) {
  const t = tone === 'brand' ? 'bg-brand-soft text-brand-dark' : 'bg-slate-100 text-slate-700'
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${t}`}>{children}</span>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>{children}</div>
}

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  const v = {
    primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-slate-300',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100',
  }[variant]
  return (
    <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${v} ${className}`} {...rest}>
      {children}
    </button>
  )
}

export function LinkButton({ href, children, variant = 'primary', className = '' }: { href: string; children: ReactNode; variant?: 'primary' | 'secondary'; className?: string }) {
  const v = variant === 'primary' ? 'bg-brand text-white hover:bg-brand-dark' : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
  return (
    <a href={href} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${v} ${className}`}>
      {children}
    </a>
  )
}

/** Five tappable 1–5 options with words, used in the review form. */
export function ScaleInput({
  label,
  value,
  onChange,
  words,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  words: [string, string]
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-slate-800">{label}</legend>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={`h-11 flex-1 rounded-lg border text-sm font-semibold transition ${
              value === n ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{words[0]}</span>
        <span>{words[1]}</span>
      </div>
    </fieldset>
  )
}

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30'

export function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days < 1) return 'today'
  if (days < 30) return `${days}d ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}
