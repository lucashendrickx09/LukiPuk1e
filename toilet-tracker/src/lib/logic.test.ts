import { describe, expect, it } from 'vitest'
import type { Review, Toilet, Verification } from '../types'
import { feeHeadline, parseCharge } from './fee'
import { parseOverpass } from './osm'
import { countVotes, effectiveFee, summarize, verifyStatus } from './stats'

const toilet: Toilet = {
  id: 't1', source: 'community', name: 'Station WC', lat: 52.37, lng: 4.89,
  fee: { status: 'paid', amount: 0.5, currency: 'EUR', methods: ['coins'] },
  createdBy: 'alice', createdAt: '2026-01-01T00:00:00Z',
}
const review = (userId: string, at: string, extra: Partial<Review> = {}): Review => ({
  id: `r-${userId}`, toiletId: 't1', userId, overall: 4, cleanliness: 3, busyness: 2, createdAt: at, updatedAt: at, ...extra,
})
const vote = (userId: string, verdict: Verification['verdict'], at: string): Verification => ({ toiletId: 't1', userId, verdict, createdAt: at })

describe('verification', () => {
  it('needs three different people', () => {
    expect(verifyStatus(2, 0)).toBe('pending')
    expect(verifyStatus(3, 0)).toBe('verified')
    expect(verifyStatus(3, 3)).toBe('disputed')
    expect(verifyStatus(1, 2)).toBe('disputed')
    expect(verifyStatus(5, 1)).toBe('verified')
  })

  it('counts the adder, reviewers and voters once each, using their latest word', () => {
    const { confirms, disputes } = countVotes(
      toilet,
      [review('bob', '2026-02-01T00:00:00Z'), review('alice', '2026-02-02T00:00:00Z')],
      [vote('bob', 'gone', '2026-03-01T00:00:00Z'), vote('carol', 'exists', '2026-02-05T00:00:00Z')],
    )
    // alice: added + reviewed -> exists; bob: reviewed then said gone -> gone; carol: exists
    expect({ confirms, disputes }).toEqual({ confirms: 2, disputes: 1 })
  })

  it('does not count whoever copied an OpenStreetMap toilet as confirming it', () => {
    expect(countVotes({ ...toilet, osmId: 'node/1' }, [], [])).toEqual({ confirms: 0, disputes: 0 })
  })
})

describe('summary', () => {
  it('averages ratings and prefers the newest visitor fee report', () => {
    const s = summarize(
      toilet,
      [
        review('bob', '2026-02-01T00:00:00Z', { overall: 5, cleanliness: 4, busyness: 1, fee: { status: 'paid', amount: 1, currency: 'EUR' } }),
        review('carol', '2026-03-01T00:00:00Z', { overall: 3, cleanliness: 2, busyness: 3, fee: { status: 'free' } }),
      ],
      [],
      [{ id: 'p1', toiletId: 't1', userId: 'alice', url: 'old', createdAt: '2026-01-01' }, { id: 'p2', toiletId: 't1', userId: 'bob', url: 'new', createdAt: '2026-02-01' }],
    )
    expect(s.overall).toBe(4)
    expect(s.cleanliness).toBe(3)
    expect(s.busyness).toBe(2)
    expect(s.fee.status).toBe('free')
    expect(s.coverUrl).toBe('new')
    expect(s.status).toBe('verified')
  })

  it('keeps the toilet fee when nobody reported one', () => {
    expect(effectiveFee(toilet.fee, [review('bob', '2026-02-01')])).toEqual(toilet.fee)
  })
})

describe('fees', () => {
  it.each([
    ['0.50 EUR', 0.5, 'EUR'],
    ['€1', 1, 'EUR'],
    ['1,00 €', 1, 'EUR'],
    ['20p', 0.2, 'GBP'],
    ['£0.40', 0.4, 'GBP'],
    ['1 CHF', 1, 'CHF'],
    ['0.50 EUR/entry', 0.5, 'EUR'],
    ['5 kr', 5, 'SEK'],
    ['2 zł', 2, 'PLN'],
    ['0.70', 0.7, null],
  ])('parses %s', (raw, amount, currency) => {
    expect(parseCharge(raw)).toEqual({ amount, currency })
  })

  it('formats headlines', () => {
    expect(feeHeadline({ status: 'paid', amount: 0.5, currency: 'EUR' })).toBe('Paid · €0.50')
    expect(feeHeadline({ status: 'paid', amount: 1, currency: 'CHF' })).toBe('Paid · CHF 1')
    expect(feeHeadline({ status: 'free' })).toBe('Free')
  })
})

describe('OpenStreetMap', () => {
  it('maps amenity=toilets tags and skips private ones', () => {
    const list = parseOverpass({
      elements: [
        { type: 'node', id: 1, lat: 48.1, lon: 11.5, tags: { amenity: 'toilets', fee: 'yes', charge: '0.50 EUR', wheelchair: 'yes', changing_table: 'no', 'payment:coins': 'yes', 'payment:contactless': 'yes', name: 'Marienplatz WC' } },
        { type: 'way', id: 2, center: { lat: 48.2, lon: 11.6 }, tags: { amenity: 'toilets', fee: 'no', 'toilets:number': '3', access: 'customers' } },
        { type: 'node', id: 3, lat: 48.3, lon: 11.7, tags: { amenity: 'toilets', access: 'private' } },
      ],
    })
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({
      id: 'osm:node/1', name: 'Marienplatz WC', accessible: true, babyChange: false,
      fee: { status: 'paid', amount: 0.5, currency: 'EUR', methods: ['coins', 'contactless'] },
    })
    expect(list[1]).toMatchObject({ id: 'osm:way/2', lat: 48.2, fee: { status: 'free' }, toiletCount: 3, customersOnly: true, name: 'Public toilet' })
  })
})
