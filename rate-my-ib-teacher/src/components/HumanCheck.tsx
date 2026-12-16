import { useEffect, useRef, useState, type ReactNode } from 'react'
import { loadTurnstile, proveHuman, SITE_KEY, useHuman } from '../lib/human'

/**
 * Shows the Turnstile widget until this browser has passed it once, then
 * shows `children` (usually the submit button or report options).
 * Most people never see a puzzle: Turnstile decides quietly and only asks for
 * a click when something looks off.
 */
export function HumanGate({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  const human = useHuman()
  if (human === null) return <p className="text-xs text-slate-400">Checking…</p>
  if (human) return <>{children}</>
  if (!SITE_KEY) {
    return (
      <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Posting is switched off: this site is shared but has no spam-check key set up yet (VITE_TURNSTILE_SITE_KEY). See the README.
      </p>
    )
  }
  return <Turnstile compact={compact} />
}

/**
 * The raw widget. By default a passed check becomes an anonymous session
 * (proveHuman); pass onToken to use the token for something else, like the
 * admin sign-in. Tokens are single-use: remount (change `key`) to get another.
 */
export function Turnstile({ compact = false, onToken = proveHuman }: { compact?: boolean; onToken?: (token: string) => Promise<void> | void }) {
  const box = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let id: string | null = null
    let cancelled = false
    loadTurnstile().then(
      (ts) => {
        if (cancelled || !box.current) return
        id = ts.render(box.current, {
          sitekey: SITE_KEY,
          size: compact ? 'compact' : 'flexible',
          theme: 'light',
          callback: async (token: string) => {
            setBusy(true)
            setError('')
            try {
              await onToken(token) // default: flips useHuman() → children appear
            } catch (e) {
              setError(`The spam check didn't go through (${(e as Error).message}). Please try again.`)
              if (id) ts.reset(id)
            } finally {
              setBusy(false)
            }
          },
          'error-callback': () => setError('The spam check hit a problem. Reload the page and try again.'),
          'expired-callback': () => setError('The check expired. Please do it again.'),
        })
      },
      (e: Error) => setError(e.message),
    )
    return () => {
      cancelled = true
      if (id) window.turnstile?.remove(id)
    }
    // onToken is read once per widget; remount to change it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact])

  return (
    <div className="space-y-1.5" data-testid="human-check">
      {!compact && <p className="text-xs text-slate-500">Quick check that you're a student, not a spam bot. You only do this once.</p>}
      <div ref={box} />
      {busy && <p className="text-xs text-slate-500">Verifying…</p>}
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
    </div>
  )
}
