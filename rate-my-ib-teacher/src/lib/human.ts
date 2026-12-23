/* ============================================================================
 *  human.ts — "are you a student or a spam bot?"
 * ----------------------------------------------------------------------------
 *  Shared mode: posting needs a Supabase session. The site gets one by
 *  passing a Cloudflare Turnstile check once, then calling
 *  signInAnonymously({ captchaToken }). Supabase verifies the token itself
 *  (Authentication → Bot and Abuse Protection), so a bot can't skip the check
 *  by talking to the API directly: no valid token, no session, no posting.
 *  The session is kept in the browser, so each student does this once.
 *
 *  Demo mode: there's no server to verify anything. If a site key is set the
 *  widget is shown anyway (to preview it); otherwise there's no check.
 * ========================================================================== */
import { useEffect, useState } from 'react'
import { getClient, isShared } from './store'

export const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
const DEMO_KEY = 'rmibt:demo-human'

let verified: boolean | null = null // null = not checked yet
const listeners = new Set<() => void>()
const set = (v: boolean) => {
  verified = v
  listeners.forEach((l) => l())
}

async function check(): Promise<boolean> {
  if (isShared()) {
    const { data } = await (await getClient()).auth.getSession()
    return !!data.session
  }
  return !SITE_KEY || sessionStorage.getItem(DEMO_KEY) === '1'
}

/** Turn a Turnstile token into the right to post. Throws if it's rejected. */
export async function proveHuman(token: string): Promise<void> {
  if (isShared()) {
    const client = await getClient()
    const { error } = await client.auth.signInAnonymously({ options: { captchaToken: token } })
    if (error) throw new Error(error.message)
  } else {
    sessionStorage.setItem(DEMO_KEY, '1')
  }
  set(true)
}

/** Call after the session is lost (e.g. admin signed out). */
export const recheckHuman = () => void check().then(set)

/** true / false once known, null while checking. Shared by every form. */
export function useHuman(): boolean | null {
  const [v, setV] = useState(verified)
  useEffect(() => {
    const l = () => setV(verified)
    listeners.add(l)
    if (verified === null) void check().then(set)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return v
}

/* ------------------------- Turnstile script loader ------------------------ */
interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string
  reset(id: string): void
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<TurnstileApi> | null = null

export function loadTurnstile(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile)
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile failed to start')))
    s.onerror = () => {
      scriptPromise = null // allow a retry
      reject(new Error("Couldn't load the spam check. Check your connection or turn off content blockers for this site."))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}
