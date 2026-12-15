import type { Bounds, Details, Listed, NewToilet, ReviewInput, Toilet, Verdict } from '../types'

export interface Repo {
  /** 'local': this device only (no backend configured). 'cloud': shared with everyone via Supabase. */
  readonly mode: 'local' | 'cloud'
  userId(): Promise<string>
  /** Community toilets (added in the app, or OSM toilets someone has interacted with) in an area. */
  listInBounds(b: Bounds): Promise<Listed[]>
  get(id: string): Promise<Listed | null>
  details(id: string): Promise<Details>
  createToilet(input: NewToilet, photos: Blob[]): Promise<Toilet>
  /** Copy an OpenStreetMap toilet into the community table so it can collect photos, ratings and votes. */
  adoptOsm(t: Toilet): Promise<Toilet>
  addPhotos(toiletId: string, photos: Blob[]): Promise<void>
  /** One review per person per toilet: submitting again updates it. */
  saveReview(toiletId: string, review: ReviewInput): Promise<void>
  verify(toiletId: string, verdict: Verdict): Promise<void>
}

export function newId(): string {
  return crypto.randomUUID()
}
