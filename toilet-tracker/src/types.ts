export type FeeStatus = 'free' | 'paid' | 'unknown'
export type PayMethod = 'coins' | 'card' | 'contactless' | 'app' | 'attendant'

export interface Fee {
  status: FeeStatus
  amount?: number | null
  currency?: string | null
  methods?: PayMethod[]
  /** When this fee info was last reported by a visitor (ISO), if it came from a review. */
  reportedAt?: string | null
}

export type ToiletSource = 'community' | 'osm'

export interface Toilet {
  /** uuid for community toilets; `osm:node/123` for toilets only known from OpenStreetMap. */
  id: string
  source: ToiletSource
  /** `node/123` or `way/456` when the toilet is (or came from) an OpenStreetMap feature. */
  osmId?: string | null
  name: string
  lat: number
  lng: number
  fee: Fee
  toiletCount?: number | null
  accessible?: boolean | null
  babyChange?: boolean | null
  openingHours?: string | null
  notes?: string | null
  /** OSM access=customers etc. */
  customersOnly?: boolean
  createdAt?: string | null
  createdBy?: string | null
}

/** 1 = quiet, 2 = a few people, 3 = busy, 4 = queues */
export type Busyness = 1 | 2 | 3 | 4

export interface Review {
  id: string
  toiletId: string
  userId: string
  authorName?: string | null
  overall: number
  cleanliness: number
  busyness: Busyness
  fee?: Fee | null
  comment?: string | null
  createdAt: string
  updatedAt: string
}

export interface Photo {
  id: string
  toiletId: string
  userId: string
  url: string
  createdAt: string
}

export type Verdict = 'exists' | 'gone'

export interface Verification {
  toiletId: string
  userId: string
  verdict: Verdict
  createdAt: string
}

export type VerifyStatus = 'verified' | 'pending' | 'disputed'

export interface ToiletSummary {
  reviewCount: number
  overall: number | null
  cleanliness: number | null
  busyness: number | null
  photoCount: number
  coverUrl: string | null
  confirms: number
  disputes: number
  status: VerifyStatus
  /** Effective fee: the latest visitor report, falling back to the toilet's own info. */
  fee: Fee
}

export type Listed = Toilet & { summary: ToiletSummary }

export interface Bounds {
  south: number
  west: number
  north: number
  east: number
}

export interface Details {
  reviews: Review[]
  photos: Photo[]
  verifications: Verification[]
}

export interface NewToilet {
  name: string
  lat: number
  lng: number
  fee: Fee
  toiletCount?: number | null
  accessible?: boolean | null
  babyChange?: boolean | null
  openingHours?: string | null
  notes?: string | null
  osmId?: string | null
}

export interface ReviewInput {
  overall: number
  cleanliness: number
  busyness: Busyness
  fee?: Fee | null
  comment?: string | null
  authorName?: string | null
}
