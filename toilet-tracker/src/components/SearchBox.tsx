import { useState } from 'react'

interface Place {
  display_name: string
  lat: string
  lon: string
}

/** Place search via OpenStreetMap Nominatim (searches on submit, to respect its usage policy). */
export function SearchBox({ onGo }: { onGo(lat: number, lng: number): void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [busy, setBusy] = useState(false)

  const search = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    setBusy(true)
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(q.trim())}&accept-language=${navigator.language}`
      const res = await fetch(url)
      setResults(res.ok ? await res.json() : [])
    } catch {
      setResults([])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="search">
      <form onSubmit={search} role="search">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            if (!e.target.value) setResults(null)
          }}
          placeholder="Search a city, station, street…"
          aria-label="Search places"
        />
        <button className="btn primary small" disabled={busy} aria-label="Search">
          {busy ? '…' : '🔍'}
        </button>
      </form>
      {results && (
        <ul className="search-results">
          {results.length === 0 && <li className="muted">No places found</li>}
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button
                onClick={() => {
                  onGo(Number(r.lat), Number(r.lon))
                  setResults(null)
                }}
              >
                {r.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
