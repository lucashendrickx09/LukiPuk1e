import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { verifyStatus } from '../lib/stats'
import type { Bounds, Busyness, Details, Fee, FeeStatus, Listed, NewToilet, PayMethod, ReviewInput, Toilet, Verdict } from '../types'
import { newId, type Repo } from './repo'

const BUCKET = 'toilet-photos'

interface ToiletRow {
  id: string
  osm_id: string | null
  name: string
  lat: number
  lng: number
  fee_status: FeeStatus
  fee_amount: number | null
  fee_currency: string | null
  pay_methods: PayMethod[] | null
  toilet_count: number | null
  accessible: boolean | null
  baby_change: boolean | null
  opening_hours: string | null
  notes: string | null
  created_by: string | null
  created_at: string
}

interface StatsRow extends ToiletRow {
  review_count: number
  avg_overall: number | null
  avg_cleanliness: number | null
  avg_busyness: number | null
  photo_count: number
  cover_path: string | null
  confirms: number
  disputes: number
  reported_fee_status: FeeStatus | null
  reported_fee_amount: number | null
  reported_fee_currency: string | null
  reported_pay_methods: PayMethod[] | null
  reported_fee_at: string | null
}

const num = (v: unknown) => (v == null ? null : Number(v))

function toToilet(r: ToiletRow): Toilet {
  return {
    id: r.id,
    source: 'community',
    osmId: r.osm_id,
    name: r.name,
    lat: r.lat,
    lng: r.lng,
    fee: { status: r.fee_status, amount: num(r.fee_amount), currency: r.fee_currency, methods: r.pay_methods ?? [] },
    toiletCount: r.toilet_count,
    accessible: r.accessible,
    babyChange: r.baby_change,
    openingHours: r.opening_hours,
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at,
  }
}

function feeRow(fee: Fee | null | undefined) {
  return {
    fee_status: fee?.status ?? 'unknown',
    fee_amount: fee?.status === 'paid' ? (fee.amount ?? null) : fee?.status === 'free' ? 0 : null,
    fee_currency: fee?.status === 'paid' ? (fee.currency ?? null) : null,
    pay_methods: fee?.status === 'paid' ? (fee.methods ?? []) : [],
  }
}

/** Shared backend: everyone sees the same toilets, photos, ratings and votes. */
export class CloudRepo implements Repo {
  readonly mode = 'cloud' as const
  private sb: SupabaseClient
  private session: Promise<string>

  constructor(url: string, key: string) {
    this.sb = createClient(url, key)
    this.session = this.ensureSession()
  }

  private async ensureSession(): Promise<string> {
    const { data } = await this.sb.auth.getSession()
    if (data.session) return data.session.user.id
    // Anonymous sign-in gives each device a stable account without asking for an
    // email. It must be switched on in Supabase: Authentication → Sign In / Providers.
    const { data: anon, error } = await this.sb.auth.signInAnonymously()
    if (error || !anon.user) throw new Error(`Sign-in failed: ${error?.message ?? 'no user'}`)
    return anon.user.id
  }

  userId() {
    return this.session
  }

  private publicUrl(path: string) {
    return this.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  }

  private toListed(r: StatsRow): Listed {
    const t = toToilet(r)
    const confirms = Number(r.confirms)
    const disputes = Number(r.disputes)
    const reported: Fee | null =
      r.reported_fee_status && r.reported_fee_status !== 'unknown'
        ? {
            status: r.reported_fee_status,
            amount: num(r.reported_fee_amount),
            currency: r.reported_fee_currency,
            methods: r.reported_pay_methods?.length ? r.reported_pay_methods : t.fee.methods,
            reportedAt: r.reported_fee_at,
          }
        : null
    return {
      ...t,
      summary: {
        reviewCount: Number(r.review_count),
        overall: num(r.avg_overall),
        cleanliness: num(r.avg_cleanliness),
        busyness: num(r.avg_busyness),
        photoCount: Number(r.photo_count),
        coverUrl: r.cover_path ? this.publicUrl(r.cover_path) : null,
        confirms,
        disputes,
        status: verifyStatus(confirms, disputes),
        fee: reported ?? t.fee,
      },
    }
  }

  async listInBounds(b: Bounds) {
    const { data, error } = await this.sb
      .from('toilets_with_stats')
      .select('*')
      .gte('lat', b.south)
      .lte('lat', b.north)
      .gte('lng', b.west)
      .lte('lng', b.east)
      .limit(2000)
    if (error) throw error
    return (data as StatsRow[]).map((r) => this.toListed(r))
  }

  async get(id: string) {
    const { data, error } = await this.sb.from('toilets_with_stats').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data ? this.toListed(data as StatsRow) : null
  }

  async details(id: string): Promise<Details> {
    const [reviews, photos, verifications] = await Promise.all([
      this.sb.from('reviews').select('*').eq('toilet_id', id).order('updated_at', { ascending: false }),
      this.sb.from('photos').select('*').eq('toilet_id', id).order('created_at', { ascending: false }),
      this.sb.from('verifications').select('*').eq('toilet_id', id),
    ])
    for (const r of [reviews, photos, verifications]) if (r.error) throw r.error
    return {
      reviews: (reviews.data ?? []).map((r) => ({
        id: r.id,
        toiletId: r.toilet_id,
        userId: r.user_id,
        authorName: r.author_name,
        overall: r.overall,
        cleanliness: r.cleanliness,
        busyness: r.busyness as Busyness,
        fee:
          r.fee_status && r.fee_status !== 'unknown'
            ? { status: r.fee_status, amount: num(r.fee_amount), currency: r.fee_currency, methods: r.pay_methods ?? [] }
            : null,
        comment: r.comment,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      photos: (photos.data ?? []).map((p) => ({
        id: p.id,
        toiletId: p.toilet_id,
        userId: p.user_id,
        url: this.publicUrl(p.path),
        createdAt: p.created_at,
      })),
      verifications: (verifications.data ?? []).map((v) => ({
        toiletId: v.toilet_id,
        userId: v.user_id,
        verdict: v.verdict,
        createdAt: v.created_at,
      })),
    }
  }

  async createToilet(input: NewToilet, photos: Blob[]) {
    await this.session
    const { data, error } = await this.sb
      .from('toilets')
      .insert({
        osm_id: input.osmId ?? null,
        name: input.name,
        lat: input.lat,
        lng: input.lng,
        ...feeRow(input.fee),
        toilet_count: input.toiletCount ?? null,
        accessible: input.accessible ?? null,
        baby_change: input.babyChange ?? null,
        opening_hours: input.openingHours || null,
        notes: input.notes || null,
      })
      .select()
      .single()
    if (error) throw error
    const t = toToilet(data as ToiletRow)
    await this.addPhotos(t.id, photos)
    return t
  }

  async adoptOsm(osm: Toilet) {
    await this.session
    const { data: existing } = await this.sb.from('toilets').select('*').eq('osm_id', osm.osmId!).maybeSingle()
    if (existing) return toToilet(existing as ToiletRow)
    try {
      return await this.createToilet({ ...osm, osmId: osm.osmId }, [])
    } catch (e) {
      // Someone else adopted it at the same moment: use theirs.
      const { data } = await this.sb.from('toilets').select('*').eq('osm_id', osm.osmId!).maybeSingle()
      if (data) return toToilet(data as ToiletRow)
      throw e
    }
  }

  async addPhotos(toiletId: string, blobs: Blob[]) {
    if (!blobs.length) return
    const uid = await this.session
    for (const blob of blobs) {
      const path = `${uid}/${toiletId}/${newId()}.jpg`
      const up = await this.sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (up.error) throw up.error
      const { error } = await this.sb.from('photos').insert({ toilet_id: toiletId, path })
      if (error) throw error
    }
  }

  async saveReview(toiletId: string, input: ReviewInput) {
    const uid = await this.session
    const { error } = await this.sb.from('reviews').upsert(
      {
        toilet_id: toiletId,
        user_id: uid,
        author_name: input.authorName || null,
        overall: input.overall,
        cleanliness: input.cleanliness,
        busyness: input.busyness,
        ...feeRow(input.fee),
        comment: input.comment || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'toilet_id,user_id' },
    )
    if (error) throw error
  }

  async verify(toiletId: string, verdict: Verdict) {
    const uid = await this.session
    const { error } = await this.sb
      .from('verifications')
      .upsert({ toilet_id: toiletId, user_id: uid, verdict, created_at: new Date().toISOString() }, { onConflict: 'toilet_id,user_id' })
    if (error) throw error
  }
}
