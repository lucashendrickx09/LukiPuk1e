import type { Bounds, PayMethod, Toilet } from '../types'
import { parseCharge } from './fee'

interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

const yesNo = (v: string | undefined): boolean | null => {
  if (!v) return null
  if (v === 'yes' || v === 'designated' || v === 'limited') return true
  if (v === 'no') return false
  return null
}

/** Turn one Overpass element (an amenity=toilets feature) into a Toilet. */
export function toiletFromOsm(el: OverpassElement): Toilet | null {
  const lat = el.lat ?? el.center?.lat
  const lng = el.lon ?? el.center?.lon
  if (lat == null || lng == null) return null
  const tags = el.tags ?? {}
  if (tags.access === 'private' || tags.access === 'no') return null

  const charge = parseCharge(tags.charge ?? tags['fee:amount'])
  const fee = tags.fee
  const status = fee === 'no' ? 'free' : fee === 'yes' || (charge && charge.amount > 0) ? 'paid' : charge?.amount === 0 ? 'free' : 'unknown'

  const methods: PayMethod[] = []
  if (tags['payment:coins'] === 'yes' || tags['payment:cash'] === 'yes') methods.push('coins')
  if (tags['payment:debit_cards'] === 'yes' || tags['payment:credit_cards'] === 'yes' || tags['payment:cards'] === 'yes') methods.push('card')
  if (tags['payment:contactless'] === 'yes') methods.push('contactless')
  if (tags['payment:app'] === 'yes' || tags['payment:qr_code'] === 'yes') methods.push('app')

  const countRaw = tags['toilets:number'] ?? tags.capacity
  const count = countRaw ? parseInt(countRaw, 10) : NaN
  const osmId = `${el.type}/${el.id}`

  const descriptor = [tags.operator, tags.description].filter(Boolean)[0]
  return {
    id: `osm:${osmId}`,
    source: 'osm',
    osmId,
    name: tags.name || tags['name:en'] || (descriptor ? `Toilet · ${descriptor}` : 'Public toilet'),
    lat,
    lng,
    fee: {
      status,
      amount: status === 'paid' ? (charge?.amount ?? null) : status === 'free' ? 0 : null,
      currency: charge?.currency ?? null,
      methods,
    },
    toiletCount: Number.isFinite(count) && count > 0 ? count : null,
    accessible: yesNo(tags.wheelchair),
    babyChange: yesNo(tags.changing_table ?? tags.diaper),
    openingHours: tags.opening_hours ?? null,
    notes: tags.description ?? null,
    customersOnly: tags.access === 'customers',
  }
}

export function parseOverpass(json: { elements?: OverpassElement[] }): Toilet[] {
  const out: Toilet[] = []
  for (const el of json.elements ?? []) {
    const t = toiletFromOsm(el)
    if (t) out.push(t)
  }
  return out
}

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

export function overpassQuery(b: Bounds): string {
  const bbox = `${b.south},${b.west},${b.north},${b.east}`
  return `[out:json][timeout:25];(node["amenity"="toilets"](${bbox});way["amenity"="toilets"](${bbox}););out center tags;`
}

/** Grid cell size in degrees. Areas are fetched and cached a cell at a time. */
const CELL = 0.25
const cache = new Map<string, Toilet[]>()
const inflight = new Map<string, Promise<void>>()

function cellsFor(b: Bounds): string[] {
  const keys: string[] = []
  for (let y = Math.floor(b.south / CELL); y <= Math.floor(b.north / CELL); y++) {
    for (let x = Math.floor(b.west / CELL); x <= Math.floor(b.east / CELL); x++) keys.push(`${y}:${x}`)
  }
  return keys
}

async function fetchCell(key: string): Promise<void> {
  const [y, x] = key.split(':').map(Number)
  const query = overpassQuery({ south: y * CELL, west: x * CELL, north: (y + 1) * CELL, east: (x + 1) * CELL })
  let lastErr: unknown
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }) })
      if (!res.ok) throw new Error(`Overpass ${res.status}`)
      cache.set(key, parseOverpass(await res.json()))
      return
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

/** Toilets from OpenStreetMap in the given area. Cells already fetched come from memory. */
export async function osmToiletsIn(b: Bounds, maxCells = 16): Promise<Toilet[]> {
  const keys = cellsFor(b)
  if (keys.length > maxCells) return []
  const missing = keys.filter((k) => !cache.has(k))
  const results = await Promise.allSettled(
    missing.map((k) => {
      let p = inflight.get(k)
      if (!p) {
        p = fetchCell(k).finally(() => inflight.delete(k))
        inflight.set(k, p)
      }
      return p
    }),
  )
  const failed = results.some((r) => r.status === 'rejected')
  const all = keys.flatMap((k) => cache.get(k) ?? [])
  if (failed && all.length === 0) throw new Error('Could not reach OpenStreetMap')
  return all
}
