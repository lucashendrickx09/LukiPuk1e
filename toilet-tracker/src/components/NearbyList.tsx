import { feeHeadline } from '../lib/fee'
import { distanceMeters, formatDistance, walkMinutes } from '../lib/geo'
import type { Listed } from '../types'
import { Stars } from './inputs'
import { VerifyBadge } from './ToiletSheet'

export function NearbyList({
  toilets,
  origin,
  fromUser,
  onPick,
  onClose,
}: {
  toilets: Listed[]
  origin: { lat: number; lng: number }
  fromUser: boolean
  onPick(t: Listed): void
  onClose(): void
}) {
  const rows = toilets
    .map((t) => ({ t, d: distanceMeters(origin, t) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 60)
  return (
    <aside className="sheet" aria-label="Nearby toilets">
      <div className="sheet-handle" aria-hidden />
      <button className="close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <h2>Nearest toilets</h2>
      <p className="muted">{fromUser ? 'From your location' : 'From the centre of the map — tap ◎ to use your location'}</p>
      {rows.length === 0 && <p className="muted">No toilets in this area yet. Zoom out, or add one.</p>}
      <ul className="list">
        {rows.map(({ t, d }) => (
          <li key={t.id}>
            <button className="list-item" onClick={() => onPick(t)}>
              {t.summary.coverUrl ? <img src={t.summary.coverUrl} alt="" /> : <span className={`list-dot ${t.summary.fee.status}`}>WC</span>}
              <span className="list-main">
                <b>{t.name}</b>
                <span className="list-meta">
                  <span className={`fee-pill ${t.summary.fee.status}`}>{feeHeadline(t.summary.fee)}</span>
                  {t.summary.overall != null && (
                    <span>
                      <Stars value={t.summary.overall} size={12} /> {t.summary.overall.toFixed(1)}
                    </span>
                  )}
                  <VerifyBadge status={t.summary.status} confirms={t.summary.confirms} disputes={t.summary.disputes} />
                </span>
              </span>
              <span className="list-dist">
                {formatDistance(d)}
                <small>{walkMinutes(d)} min</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}
