import { createStore, get, set } from 'idb-keyval'
import { summarize } from '../lib/stats'
import type { Bounds, Details, Listed, NewToilet, Photo, Review, ReviewInput, Toilet, Verdict, Verification } from '../types'
import { newId, type Repo } from './repo'

interface StoredPhoto extends Omit<Photo, 'url'> {
  blob: Blob
}

interface DB {
  toilets: Toilet[]
  reviews: Review[]
  photos: StoredPhoto[]
  verifications: Verification[]
}

const store = createStore('toilet-tracker', 'kv')
const KEY = 'db-v1'
const USER_KEY = 'toilet-tracker:user-id'

const urlCache = new Map<string, string>()
function photoUrl(p: StoredPhoto): string {
  let url = urlCache.get(p.id)
  if (!url) {
    url = URL.createObjectURL(p.blob)
    urlCache.set(p.id, url)
  }
  return url
}

/** Everything is kept in IndexedDB on this device. Used when no Supabase project is configured. */
export class LocalRepo implements Repo {
  readonly mode = 'local' as const
  private db: Promise<DB>

  constructor() {
    this.db = get<DB>(KEY, store).then((d) => d ?? { toilets: [], reviews: [], photos: [], verifications: [] })
  }

  private async write(fn: (db: DB) => void) {
    const db = await this.db
    fn(db)
    await set(KEY, db, store)
  }

  async userId() {
    let id = localStorage.getItem(USER_KEY)
    if (!id) {
      id = newId()
      localStorage.setItem(USER_KEY, id)
    }
    return id
  }

  private list(db: DB, t: Toilet): Listed {
    const photos = db.photos.filter((p) => p.toiletId === t.id).map((p) => ({ ...p, url: photoUrl(p) }))
    return {
      ...t,
      summary: summarize(
        t,
        db.reviews.filter((r) => r.toiletId === t.id),
        db.verifications.filter((v) => v.toiletId === t.id),
        photos,
      ),
    }
  }

  async listInBounds(b: Bounds) {
    const db = await this.db
    return db.toilets
      .filter((t) => t.lat >= b.south && t.lat <= b.north && t.lng >= b.west && t.lng <= b.east)
      .map((t) => this.list(db, t))
  }

  async get(id: string) {
    const db = await this.db
    const t = db.toilets.find((x) => x.id === id)
    return t ? this.list(db, t) : null
  }

  async details(id: string): Promise<Details> {
    const db = await this.db
    return {
      reviews: db.reviews.filter((r) => r.toiletId === id).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      photos: db.photos
        .filter((p) => p.toiletId === id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((p) => ({ ...p, url: photoUrl(p) })),
      verifications: db.verifications.filter((v) => v.toiletId === id),
    }
  }

  async createToilet(input: NewToilet, photos: Blob[]) {
    const userId = await this.userId()
    const t: Toilet = {
      ...input,
      id: newId(),
      source: 'community',
      createdAt: new Date().toISOString(),
      createdBy: userId,
    }
    await this.write((db) => {
      db.toilets.push(t)
    })
    await this.addPhotos(t.id, photos)
    return t
  }

  async adoptOsm(osm: Toilet) {
    const db = await this.db
    const existing = db.toilets.find((t) => t.osmId === osm.osmId)
    if (existing) return existing
    const userId = await this.userId()
    const t: Toilet = { ...osm, id: newId(), source: 'community', createdAt: new Date().toISOString(), createdBy: userId }
    await this.write((d) => {
      d.toilets.push(t)
    })
    return t
  }

  async addPhotos(toiletId: string, blobs: Blob[]) {
    if (!blobs.length) return
    const userId = await this.userId()
    const now = Date.now()
    await this.write((db) => {
      blobs.forEach((blob, i) => {
        db.photos.push({ id: newId(), toiletId, userId, blob, createdAt: new Date(now + i).toISOString() })
      })
    })
  }

  async saveReview(toiletId: string, input: ReviewInput) {
    const userId = await this.userId()
    const now = new Date().toISOString()
    await this.write((db) => {
      const existing = db.reviews.find((r) => r.toiletId === toiletId && r.userId === userId)
      if (existing) Object.assign(existing, input, { updatedAt: now })
      else db.reviews.push({ ...input, id: newId(), toiletId, userId, createdAt: now, updatedAt: now })
    })
  }

  async verify(toiletId: string, verdict: Verdict) {
    const userId = await this.userId()
    const now = new Date().toISOString()
    await this.write((db) => {
      db.verifications = db.verifications.filter((v) => !(v.toiletId === toiletId && v.userId === userId))
      db.verifications.push({ toiletId, userId, verdict, createdAt: now })
    })
  }
}
