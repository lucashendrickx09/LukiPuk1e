import { useCallback, useEffect, useState } from 'react'
import { repo } from '../data'
import { feeHeadline, formatMoney, PAY_METHOD_LABELS } from '../lib/fee'
import { directionsUrl, distanceMeters, formatDistance, timeAgo, walkMinutes } from '../lib/geo'
import { BUSYNESS_LABELS, busynessLabel, VERIFY_THRESHOLD } from '../lib/stats'
import type { Details, Listed, ReviewInput, Verdict } from '../types'
import { PhotoPicker, Stars } from './inputs'
import { ReviewForm } from './ReviewForm'

interface Props {
  toilet: Listed
  userPos: { lat: number; lng: number } | null
  /** Returns the community id, copying an OpenStreetMap toilet into the database first if needed. */
  ensureCommunity(t: Listed): Promise<string>
  onChanged(id: string, message: string): Promise<void>
  onClose(): void
}

const EMPTY: Details = { reviews: [], photos: [], verifications: [] }

export function ToiletSheet({ toilet: t, userPos, ensureCommunity, onChanged, onClose }: Props) {
  const [details, setDetails] = useState<Details>(EMPTY)
  const [me, setMe] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'review' | 'photos'>('view')
  const [newPhotos, setNewPhotos] = useState<Blob[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewer, setViewer] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (t.source !== 'community') return setDetails(EMPTY)
    try {
      setDetails(await repo.details(t.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load details')
    }
  }, [t.id, t.source, t.summary])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    repo.userId().then(setMe, () => setMe(null))
  }, [])

  const myReview = details.reviews.find((r) => r.userId === me) ?? null
  const myVote = details.verifications.find((v) => v.userId === me)?.verdict ?? (myReview || (t.createdBy === me && !t.osmId) ? 'exists' : null)

  const run = async (fn: (id: string) => Promise<void>, message: string) => {
    setBusy(true)
    setError(null)
    try {
      const id = await ensureCommunity(t)
      await fn(id)
      setMode('view')
      setNewPhotos([])
      await onChanged(id, message)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const vote = (v: Verdict) => run((id) => repo.verify(id, v), v === 'exists' ? 'Thanks for confirming!' : 'Thanks — reported as gone')
  const saveReview = (r: ReviewInput) => run((id) => repo.saveReview(id, r), 'Rating saved')

  const s = t.summary
  const fee = s.fee
  const dist = userPos ? distanceMeters(userPos, t) : null

  return (
    <aside className="sheet" aria-label={`Details for ${t.name}`}>
      <div className="sheet-handle" aria-hidden />
      <button className="close" onClick={onClose} aria-label="Close">
        ×
      </button>

      {details.photos.length > 0 ? (
        <div className="gallery">
          {details.photos.map((p) => (
            <button key={p.id} className="gallery-item" onClick={() => setViewer(p.url)}>
              <img src={p.url} alt="Outside of the toilet" loading="lazy" />
            </button>
          ))}
        </div>
      ) : (
        <div className="gallery empty">
          <span>No photos yet</span>
          <button className="btn small" onClick={() => setMode('photos')}>
            Add the first photo
          </button>
        </div>
      )}

      <header className="sheet-head">
        <h2>{t.name}</h2>
        <div className="sub">
          <VerifyBadge status={s.status} confirms={s.confirms} disputes={s.disputes} />
          {t.source === 'osm' && <span className="badge muted">From OpenStreetMap</span>}
          {t.customersOnly && <span className="badge warn">Customers only</span>}
          {dist != null && (
            <span className="muted">
              {formatDistance(dist)} · {walkMinutes(dist)} min walk
            </span>
          )}
        </div>
      </header>

      <section className={`fee-banner ${fee.status}`}>
        <strong>{fee.status === 'paid' ? '💶' : fee.status === 'free' ? '✅' : '❔'} {feeHeadline(fee)}</strong>
        {fee.status === 'paid' && fee.methods && fee.methods.length > 0 && <span>Pay by {fee.methods.map((m) => PAY_METHOD_LABELS[m].toLowerCase()).join(', ')}</span>}
        {fee.reportedAt && <span className="muted">reported by a visitor {timeAgo(fee.reportedAt)}</span>}
      </section>

      <section className="stat-grid">
        <div className="stat">
          <span className="stat-label">Overall</span>
          <Stars value={s.overall} size={18} />
          <span className="stat-sub">{s.overall != null ? `${s.overall.toFixed(1)} · ${s.reviewCount} rating${s.reviewCount === 1 ? '' : 's'}` : 'No ratings yet'}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Cleanliness</span>
          <Stars value={s.cleanliness} size={18} />
          <span className="stat-sub">{s.cleanliness != null ? s.cleanliness.toFixed(1) : '—'}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Busyness</span>
          <BusyMeter value={s.busyness} />
          <span className="stat-sub">{busynessLabel(s.busyness)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Toilets</span>
          <span className="stat-big">{t.toiletCount ?? '?'}</span>
          <span className="stat-sub">{t.toiletCount ? `${t.toiletCount === 1 ? 'cubicle' : 'cubicles'}` : 'Not known'}</span>
        </div>
      </section>

      <ul className="facts">
        <li>♿ Wheelchair accessible: <b>{fmtBool(t.accessible)}</b></li>
        <li>🚼 Baby changing: <b>{fmtBool(t.babyChange)}</b></li>
        {t.openingHours && <li>🕒 Hours: <b>{t.openingHours}</b></li>}
        {t.notes && <li>📝 {t.notes}</li>}
      </ul>

      <div className="actions wrap">
        <a className="btn primary" href={directionsUrl(t.lat, t.lng)} target="_blank" rel="noreferrer">
          Directions
        </a>
        <button className="btn" onClick={() => setMode('review')} disabled={busy}>
          {myReview ? 'Edit my rating' : '★ Rate'}
        </button>
        <button className="btn" onClick={() => setMode('photos')} disabled={busy}>
          📷 Add photos
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {mode === 'review' && <ReviewForm existing={myReview} currentFee={fee} onSubmit={saveReview} onCancel={() => setMode('view')} />}

      {mode === 'photos' && (
        <div className="form">
          <h3>Add photos</h3>
          <PhotoPicker photos={newPhotos} onChange={setNewPhotos} hint="Show the outside and entrance, so others can spot it. No photos of people, please." />
          <div className="actions">
            <button className="btn ghost" onClick={() => (setMode('view'), setNewPhotos([]))}>
              Cancel
            </button>
            <button className="btn primary" disabled={!newPhotos.length || busy} onClick={() => run((id) => repo.addPhotos(id, newPhotos), 'Photos added')}>
              {busy ? 'Uploading…' : `Upload ${newPhotos.length || ''} photo${newPhotos.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}

      <section className="verify">
        <h3>Is this toilet really here?</h3>
        <p className="muted">
          {s.status === 'verified'
            ? `Verified by ${s.confirms} people.`
            : s.status === 'disputed'
              ? `${s.disputes} people say it's gone. Confirm if you found it.`
              : `${s.confirms}/${VERIFY_THRESHOLD} confirmations needed to verify it.${s.disputes ? ` ${s.disputes} said it's gone.` : ''}`}
        </p>
        <div className="actions">
          <button className={`btn ${myVote === 'exists' ? 'on' : ''}`} onClick={() => vote('exists')} disabled={busy} aria-pressed={myVote === 'exists'}>
            👍 It's here
          </button>
          <button className={`btn ${myVote === 'gone' ? 'on danger' : ''}`} onClick={() => vote('gone')} disabled={busy} aria-pressed={myVote === 'gone'}>
            🚫 It's gone / closed
          </button>
        </div>
      </section>

      <section className="reviews">
        <h3>Ratings {details.reviews.length > 0 && <span className="muted">({details.reviews.length})</span>}</h3>
        {details.reviews.length === 0 && <p className="muted">No ratings yet. Been here? Be the first.</p>}
        {details.reviews.map((r) => (
          <article key={r.id} className="review">
            <div className="review-head">
              <b>{r.authorName || 'Traveller'}</b>
              {r.userId === me && <span className="badge muted">You</span>}
              <span className="muted">{timeAgo(r.updatedAt)}</span>
            </div>
            <div className="review-scores">
              <span>
                <Stars value={r.overall} /> overall
              </span>
              <span>
                <Stars value={r.cleanliness} /> clean
              </span>
              <span>{BUSYNESS_LABELS[r.busyness]}</span>
              {r.fee && <span>{r.fee.status === 'free' ? 'Was free' : r.fee.amount != null ? `Paid ${formatMoney(r.fee.amount, r.fee.currency)}` : 'Paid'}</span>}
            </div>
            {r.comment && <p>{r.comment}</p>}
          </article>
        ))}
      </section>

      {t.osmId && (
        <p className="muted small">
          Map data ©{' '}
          <a href={`https://www.openstreetmap.org/${t.osmId}`} target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
        </p>
      )}

      {viewer && (
        <div className="viewer" onClick={() => setViewer(null)} role="dialog" aria-label="Photo">
          <img src={viewer} alt="Toilet photo, full size" />
        </div>
      )}
    </aside>
  )
}

function fmtBool(v: boolean | null | undefined) {
  return v == null ? 'unknown' : v ? 'yes' : 'no'
}

export function VerifyBadge({ status, confirms, disputes }: { status: Listed['summary']['status']; confirms: number; disputes: number }) {
  if (status === 'verified') return <span className="badge verified">✓ Verified</span>
  if (status === 'disputed') return <span className="badge danger">Reported gone ({disputes})</span>
  return <span className="badge pending">Unverified · {confirms}/{VERIFY_THRESHOLD}</span>
}

function BusyMeter({ value }: { value: number | null }) {
  const v = value == null ? 0 : Math.round(value)
  return (
    <span className="busy-meter" aria-hidden>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={i <= v ? `on l${v}` : ''} />
      ))}
    </span>
  )
}
