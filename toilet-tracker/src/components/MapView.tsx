import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import type { Bounds, Listed } from '../types'

// MapLibre finds its worker next to its own module by default, which breaks once
// bundled; ship the worker as a separate asset and point at it.
maplibregl.setWorkerUrl(new URL(workerUrl, location.href).href)

/**
 * OpenFreeMap: free OpenStreetMap vector tiles with no API key: every road,
 * footpath, building, station and shop label. Override with VITE_MAP_STYLE.
 */
export const MAP_STYLES = {
  streets: 'https://tiles.openfreemap.org/styles/liberty',
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const
export type MapStyleName = keyof typeof MAP_STYLES

export interface MapHandle {
  flyTo(lat: number, lng: number, zoom?: number): void
  center(): { lat: number; lng: number }
  bounds(): Bounds | null
}

interface Props {
  toilets: Listed[]
  selectedId: string | null
  styleName: MapStyleName
  onSelect(id: string | null): void
  onMove(bounds: Bounds, zoom: number, center: { lat: number; lng: number }): void
  onUserLocation(pos: { lat: number; lng: number }): void
  ref?: Ref<MapHandle>
}

const COLORS = { free: '#16a34a', paid: '#ea580c', unknown: '#64748b' } as const
const START = { lat: 48.8566, lng: 2.3522, zoom: 4 }
const LAST_VIEW_KEY = 'toilet-tracker:view'

/** Draw a map pin for each fee status × verified combination. */
function pinImage(color: string, paid: boolean, verified: boolean): ImageData {
  const s = 2 // pixel ratio
  const w = 34 * s
  const h = 44 * s
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.scale(s, s)
  // drop shadow
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.beginPath()
  g.ellipse(17, 41, 6, 2.2, 0, 0, Math.PI * 2)
  g.fill()
  // teardrop
  g.beginPath()
  g.moveTo(17, 40)
  g.bezierCurveTo(10, 30, 3, 24, 3, 16)
  g.arc(17, 16, 14, Math.PI, 0)
  g.bezierCurveTo(31, 24, 24, 30, 17, 40)
  g.closePath()
  g.fillStyle = color
  g.fill()
  g.lineWidth = 2
  g.strokeStyle = '#fff'
  g.stroke()
  // label
  g.fillStyle = '#fff'
  g.font = 'bold 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('WC', 17, 16.5)
  if (paid) {
    g.beginPath()
    g.arc(27, 6, 6, 0, Math.PI * 2)
    g.fillStyle = '#facc15'
    g.fill()
    g.strokeStyle = '#fff'
    g.lineWidth = 1.5
    g.stroke()
    g.fillStyle = '#713f12'
    g.font = 'bold 8px system-ui, sans-serif'
    g.fillText('€', 27, 6.5)
  }
  if (verified) {
    g.beginPath()
    g.arc(7, 6, 6, 0, Math.PI * 2)
    g.fillStyle = '#2563eb'
    g.fill()
    g.strokeStyle = '#fff'
    g.lineWidth = 1.5
    g.stroke()
    g.beginPath()
    g.moveTo(4.3, 6.2)
    g.lineTo(6.3, 8.2)
    g.lineTo(9.8, 4.3)
    g.strokeStyle = '#fff'
    g.lineWidth = 1.6
    g.stroke()
  }
  return g.getImageData(0, 0, w, h)
}

function addPins(map: MLMap) {
  for (const [status, color] of Object.entries(COLORS)) {
    for (const verified of [false, true]) {
      const id = `pin-${status}${verified ? '-v' : ''}`
      if (!map.hasImage(id)) map.addImage(id, pinImage(color, status === 'paid', verified), { pixelRatio: 2 })
    }
  }
}

function toGeoJSON(toilets: Listed[], selectedId: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: toilets.map((t) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [t.lng, t.lat] },
      properties: {
        id: t.id,
        pin: `pin-${t.summary.fee.status}${t.summary.status === 'verified' ? '-v' : ''}`,
        rating: t.summary.overall != null ? `★ ${t.summary.overall.toFixed(1)}` : '',
        selected: t.id === selectedId,
      },
    })),
  }
}

function installLayers(map: MLMap, data: GeoJSON.FeatureCollection) {
  addPins(map)
  if (map.getSource('toilets')) return
  map.addSource('toilets', { type: 'geojson', data, cluster: true, clusterRadius: 42, clusterMaxZoom: 14 })
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'toilets',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#0f766e',
      'circle-opacity': 0.9,
      'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 50, 24],
      'circle-stroke-width': 3,
      'circle-stroke-color': '#fff',
    },
  })
  map.addLayer({
    id: 'cluster-count',
    type: 'symbol',
    source: 'toilets',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#fff' },
  })
  map.addLayer({
    id: 'pins',
    type: 'symbol',
    source: 'toilets',
    filter: ['!', ['has', 'point_count']],
    layout: {
      'icon-image': ['get', 'pin'],
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
      'icon-size': ['case', ['get', 'selected'], 1.35, 1],
      'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
      'text-field': ['step', ['zoom'], '', 15, ['get', 'rating']],
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      'text-anchor': 'top',
      'text-offset': [0, 0.2],
      'text-optional': true,
    },
    paint: { 'text-color': '#1e293b', 'text-halo-color': '#fff', 'text-halo-width': 1.6 },
  })
}

export function MapView({ toilets, selectedId, styleName, onSelect, onMove, onUserLocation, ref }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const dataRef = useRef<GeoJSON.FeatureCollection>(toGeoJSON([], null))
  const cbs = useRef({ onSelect, onMove, onUserLocation })
  cbs.current = { onSelect, onMove, onUserLocation }

  useImperativeHandle(ref, () => ({
    flyTo(lat, lng, zoom) {
      mapRef.current?.flyTo({ center: [lng, lat], zoom: zoom ?? Math.max(mapRef.current.getZoom(), 16), essential: true })
    },
    center() {
      const c = mapRef.current!.getCenter()
      return { lat: c.lat, lng: c.lng }
    },
    bounds() {
      const b = mapRef.current?.getBounds()
      return b ? { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() } : null
    },
  }))

  useEffect(() => {
    let start = START
    try {
      start = JSON.parse(localStorage.getItem(LAST_VIEW_KEY) ?? '') ?? START
    } catch {
      /* first visit */
    }
    const map = new maplibregl.Map({
      container: el.current!,
      style: (import.meta.env.VITE_MAP_STYLE as string | undefined) ?? MAP_STYLES[styleName],
      center: [start.lng, start.lat],
      zoom: start.zoom,
      attributionControl: { compact: true },
      maxPitch: 70,
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    const geo = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
      showAccuracyCircle: true,
    })
    map.addControl(geo, 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    geo.on('geolocate', (e) => cbs.current.onUserLocation({ lat: e.coords.latitude, lng: e.coords.longitude }))

    const emitMove = () => {
      const b = map.getBounds()
      const c = map.getCenter()
      localStorage.setItem(LAST_VIEW_KEY, JSON.stringify({ lat: c.lat, lng: c.lng, zoom: map.getZoom() }))
      cbs.current.onMove({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, map.getZoom(), { lat: c.lat, lng: c.lng })
    }

    map.on('style.load', () => installLayers(map, dataRef.current))
    // Style images can be dropped on style switches; re-add any that go missing.
    map.on('styleimagemissing', (e) => {
      if (e.id.startsWith('pin-')) addPins(map)
    })
    map.on('load', () => {
      emitMove()
      // First visit: jump to the user's location if they allow it.
      if (!localStorage.getItem('toilet-tracker:located')) {
        localStorage.setItem('toilet-tracker:located', '1')
        geo.trigger()
      }
    })
    map.on('moveend', emitMove)

    map.on('click', 'clusters', async (e) => {
      const f = e.features?.[0]
      if (!f) return
      const src = map.getSource('toilets') as GeoJSONSource
      const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id)
      map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom })
    })
    map.on('click', 'pins', (e) => {
      const f = e.features?.[0]
      if (f) cbs.current.onSelect(f.properties.id)
    })
    map.on('click', (e) => {
      const hit = map.queryRenderedFeatures(e.point, { layers: ['pins', 'clusters'].filter((l) => map.getLayer(l)) })
      if (!hit.length) cbs.current.onSelect(null)
    })
    for (const layer of ['clusters', 'pins']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''))
    }

    return () => map.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Switch base map style, keeping our toilet layers.
  const firstStyle = useRef(true)
  useEffect(() => {
    if (firstStyle.current) {
      firstStyle.current = false
      return
    }
    mapRef.current?.setStyle(MAP_STYLES[styleName])
  }, [styleName])

  useEffect(() => {
    dataRef.current = toGeoJSON(toilets, selectedId)
    const src = mapRef.current?.getSource('toilets') as GeoJSONSource | undefined
    src?.setData(dataRef.current)
  }, [toilets, selectedId])

  return <div ref={el} className="map" data-testid="map" />
}
