import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AddToiletForm } from './components/AddToiletForm'
import { MapView, type MapHandle, type MapStyleName } from './components/MapView'
import { NearbyList } from './components/NearbyList'
import { SearchBox } from './components/SearchBox'
import { ToiletSheet } from './components/ToiletSheet'
import { repo } from './data'
import { osmToiletsIn } from './lib/osm'
import { emptySummary } from './lib/stats'
import type { Bounds, Listed, NewToilet, ReviewInput, Toilet } from './types'

/** Below this zoom we don't ask OpenStreetMap (areas get too big). */
const OSM_MIN_ZOOM = 11

interface Filters {
  free: boolean
  accessible: boolean
  verified: boolean
  topRated: boolean
}

type Panel = { kind: 'none' } | { kind: 'list' } | { kind: 'place' } | { kind: 'add'; at: { lat: number; lng: number } }

function pad(b: Bounds, f = 0.3): Bounds {
  const dy = (b.north - b.south) * f
  const dx = (b.east - b.west) * f
  return { south: b.south - dy, north: b.north + dy, west: b.west - dx, east: b.east + dx }
}

export default function App() {
  const mapRef = useRef<MapHandle>(null)
  const [community, setCommunity] = useState<Listed[]>([])
  const [osm, setOsm] = useState<Toilet[]>([])
  const [view, setView] = useState<{ bounds: Bounds; zoom: number; center: { lat: number; lng: number } } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<Listed | null>(null)
  const [panel, setPanel] = useState<Panel>({ kind: 'none' })
  const [filters, setFilters] = useState<Filters>({ free: false, accessible: false, verified: false, topRated: false })
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null)
  const [osmState, setOsmState] = useState<'idle' | 'loading' | 'error' | 'zoom'>('idle')
  const [toast, setToast] = useState<string | null>(null)
  const [styleName, setStyleName] = useState<MapStyleName>(() => (localStorage.getItem('toilet-tracker:style') as MapStyleName) || 'streets')
  const seq = useRef(0)

  const flash = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200)
  }, [])

  const loadCommunity = useCallback(async (b: Bounds) => {
    try {
      setCommunity(await repo.listInBounds(pad(b)))
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Could not load toilets')
    }
  }, [flash])

  // Fetch whenever the map settles.
  useEffect(() => {
    if (!view) return
    const my = ++seq.current
    const timer = window.setTimeout(async () => {
      loadCommunity(view.bounds)
      if (view.zoom < OSM_MIN_ZOOM) {
        setOsmState('zoom')
        return
      }
      setOsmState('loading')
      try {
        const list = await osmToiletsIn(pad(view.bounds, 0.15))
        if (my === seq.current) {
          setOsm(list)
          setOsmState('idle')
        }
      } catch {
        if (my === seq.current) setOsmState('error')
      }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [view, loadCommunity])

  const all: Listed[] = useMemo(() => {
    const adopted = new Set(community.map((t) => t.osmId).filter(Boolean))
    const seen = new Set<string>()
    const out: Listed[] = []
    for (const t of community) {
      seen.add(t.id)
      out.push(t)
    }
    for (const t of osm) {
      if (adopted.has(t.osmId) || seen.has(t.id)) continue
      seen.add(t.id)
      out.push({ ...t, summary: emptySummary(t) })
    }
    return out
  }, [community, osm])

  const visible = useMemo(
    () =>
      all.filter(
        (t) =>
          (!filters.free || t.summary.fee.status === 'free') &&
          (!filters.accessible || t.accessible === true) &&
          (!filters.verified || t.summary.status === 'verified') &&
          (!filters.topRated || (t.summary.overall ?? 0) >= 4) &&
          (t.summary.status !== 'disputed' || t.id === selectedId),
      ),
    [all, filters, selectedId],
  )

  const selected = all.find((t) => t.id === selectedId) ?? (snapshot?.id === selectedId ? snapshot : null)
  useEffect(() => {
    if (selected && selected !== snapshot) setSnapshot(selected)
  }, [selected, snapshot])

  const select = useCallback((id: string | null) => {
    setSelectedId(id)
    if (id) setPanel((p) => (p.kind === 'place' || p.kind === 'add' ? p : { kind: 'none' }))
  }, [])

  const refresh = useCallback(async () => {
    const b = mapRef.current?.bounds()
    if (b) await loadCommunity(b)
  }, [loadCommunity])

  const ensureCommunity = useCallback(async (t: Listed) => {
    if (t.source === 'community') return t.id
    const adopted = await repo.adoptOsm(t)
    return adopted.id
  }, [])

  const onChanged = useCallback(
    async (id: string, message: string) => {
      const fresh = await repo.get(id)
      if (fresh) setSnapshot(fresh)
      setSelectedId(id)
      await refresh()
      flash(message)
    },
    [refresh, flash],
  )

  const addToilet = async (input: NewToilet, photos: Blob[], review: ReviewInput | null) => {
    const t = await repo.createToilet(input, photos)
    if (review) await repo.saveReview(t.id, review)
    setPanel({ kind: 'none' })
    await onChanged(t.id, 'Toilet added — thanks! Others can now verify it.')
  }

  const setStyle = (s: MapStyleName) => {
    localStorage.setItem('toilet-tracker:style', s)
    setStyleName(s)
  }

  const toggle = (k: keyof Filters) => setFilters((f) => ({ ...f, [k]: !f[k] }))
  const placing = panel.kind === 'place'

  return (
    <div className={`app ${placing ? 'placing' : ''}`}>
      <MapView
        ref={mapRef}
        toilets={visible}
        selectedId={selectedId}
        styleName={styleName}
        onSelect={(id) => !placing && select(id)}
        onMove={(bounds, zoom, center) => setView({ bounds, zoom, center })}
        onUserLocation={setUserPos}
      />

      <div className="topbar">
        <SearchBox onGo={(lat, lng) => mapRef.current?.flyTo(lat, lng, 15)} />
        <div className="chips filters" role="group" aria-label="Filters">
          <button className={`chip ${filters.free ? 'on' : ''}`} aria-pressed={filters.free} onClick={() => toggle('free')}>
            Free
          </button>
          <button className={`chip ${filters.verified ? 'on' : ''}`} aria-pressed={filters.verified} onClick={() => toggle('verified')}>
            ✓ Verified
          </button>
          <button className={`chip ${filters.topRated ? 'on' : ''}`} aria-pressed={filters.topRated} onClick={() => toggle('topRated')}>
            ★ 4+
          </button>
          <button className={`chip ${filters.accessible ? 'on' : ''}`} aria-pressed={filters.accessible} onClick={() => toggle('accessible')}>
            ♿ Accessible
          </button>
          <select className="chip" value={styleName} onChange={(e) => setStyle(e.target.value as MapStyleName)} aria-label="Map style">
            <option value="streets">Streets map</option>
            <option value="light">Light map</option>
            <option value="dark">Dark map</option>
          </select>
        </div>
        <div className="status-line">
          {osmState === 'zoom' && <span>Zoom in to load toilets from OpenStreetMap</span>}
          {osmState === 'loading' && <span>Loading toilets…</span>}
          {osmState === 'error' && <span>OpenStreetMap is busy — showing community toilets only</span>}
          {repo.mode === 'local' && <span className="local">Demo mode: saved on this device only</span>}
        </div>
      </div>

      <div className="legend" aria-label="Legend">
        <span><i className="dot free" /> Free</span>
        <span><i className="dot paid" /> Paid</span>
        <span><i className="dot unknown" /> Fee unknown</span>
        <span><i className="dot verified" /> Verified</span>
      </div>

      {placing && (
        <>
          <div className="crosshair" aria-hidden>
            <span>📍</span>
          </div>
          <div className="place-bar">
            <span>Move the map so the pin is on the toilet entrance</span>
            <div className="actions">
              <button className="btn ghost" onClick={() => setPanel({ kind: 'none' })}>
                Cancel
              </button>
              <button className="btn primary" onClick={() => setPanel({ kind: 'add', at: mapRef.current!.center() })}>
                Pin is here
              </button>
            </div>
          </div>
        </>
      )}

      {!placing && panel.kind !== 'add' && (
        <div className="fabs">
          <button className="fab secondary" onClick={() => (setSelectedId(null), setPanel({ kind: 'list' }))}>
            ☰ Nearby
          </button>
          <button
            className="fab"
            onClick={() => {
              setSelectedId(null)
              if (userPos) mapRef.current?.flyTo(userPos.lat, userPos.lng, 18)
              else if (view && view.zoom < 16) mapRef.current?.flyTo(view.center.lat, view.center.lng, 17)
              setPanel({ kind: 'place' })
            }}
          >
            ＋ Add toilet
          </button>
        </div>
      )}

      {panel.kind === 'list' && !selected && (
        <NearbyList
          toilets={visible}
          origin={userPos ?? view?.center ?? { lat: 0, lng: 0 }}
          fromUser={!!userPos}
          onPick={(t) => {
            mapRef.current?.flyTo(t.lat, t.lng)
            setSnapshot(t)
            setSelectedId(t.id)
          }}
          onClose={() => setPanel({ kind: 'none' })}
        />
      )}

      {panel.kind === 'add' && (
        <AddToiletForm
          at={panel.at}
          nearby={all}
          onOpenExisting={(id) => {
            setPanel({ kind: 'none' })
            setSelectedId(id)
          }}
          onMovePin={() => setPanel({ kind: 'place' })}
          onSubmit={addToilet}
          onCancel={() => setPanel({ kind: 'none' })}
        />
      )}

      {selected && panel.kind !== 'add' && !placing && (
        <ToiletSheet
          key={selected.id}
          toilet={selected}
          userPos={userPos}
          ensureCommunity={ensureCommunity}
          onChanged={onChanged}
          onClose={() => setSelectedId(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
