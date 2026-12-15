import type { Fee, PayMethod } from '../types'

export const CURRENCIES = ['EUR', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'ISK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY', 'USD', 'CAD', 'AUD', 'JPY'] as const

const SYMBOLS: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', CHF: 'CHF ', JPY: '¥', CAD: 'C$', AUD: 'A$' }

export const PAY_METHOD_LABELS: Record<PayMethod, string> = {
  coins: 'Coins',
  card: 'Card',
  contactless: 'Contactless',
  app: 'App / QR',
  attendant: 'Pay attendant',
}

export function formatMoney(amount: number, currency: string | null | undefined): string {
  const cur = (currency ?? 'EUR').toUpperCase()
  const n = Number.isInteger(amount) ? String(amount) : amount.toFixed(2)
  const sym = SYMBOLS[cur]
  if (sym) return `${sym}${n}`
  return `${n} ${cur}`
}

export function feeHeadline(fee: Fee): string {
  if (fee.status === 'free') return 'Free'
  if (fee.status === 'paid') return fee.amount != null ? `Paid · ${formatMoney(fee.amount, fee.currency)}` : 'Paid'
  return 'Fee unknown'
}

const CURRENCY_WORDS: Record<string, string> = {
  '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR',
  '£': 'GBP', gbp: 'GBP', p: 'GBP',
  $: 'USD', usd: 'USD',
  chf: 'CHF', fr: 'CHF', 'fr.': 'CHF',
  sek: 'SEK', kr: 'SEK', nok: 'NOK', dkk: 'DKK', isk: 'ISK',
  pln: 'PLN', 'zł': 'PLN', zl: 'PLN', czk: 'CZK', 'kč': 'CZK', huf: 'HUF', ft: 'HUF',
  ron: 'RON', lei: 'RON', bgn: 'BGN', try: 'TRY', jpy: 'JPY', '¥': 'JPY',
}

/**
 * Parse an OpenStreetMap `charge` tag such as "0.50 EUR", "€1", "1,00 €",
 * "20p" or "0.50 EUR/entry". Returns null when no amount can be found.
 */
export function parseCharge(raw: string | undefined | null): { amount: number; currency: string | null } | null {
  if (!raw) return null
  const first = raw.split(/[;|]/)[0].trim().toLowerCase()
  const m = first.match(/(\d+(?:[.,]\d+)?)/)
  if (!m) return null
  let amount = Number(m[1].replace(',', '.'))
  if (!Number.isFinite(amount)) return null
  const rest = first.replace(m[1], ' ').replace(/\/.*$/, '')
  const tokens = rest.split(/\s+/).filter(Boolean)
  let currency: string | null = null
  for (const t of tokens) {
    if (CURRENCY_WORDS[t]) {
      currency = CURRENCY_WORDS[t]
      break
    }
  }
  if (!currency) {
    for (const [k, v] of Object.entries(CURRENCY_WORDS)) {
      if (k.length === 1 && rest.includes(k)) {
        currency = v
        break
      }
    }
  }
  // "20p" -> £0.20
  if (/\d\s*p\b/.test(first) && currency === 'GBP' && !first.includes('£')) amount = amount / 100
  return { amount, currency }
}
