# Loo Tracker

Find, add, verify and rate public toilets while travelling. It shows whether a
toilet is free or paid (and how much, and how you can pay), which matters most
in Europe.

**Live app (once deployed):** https://lucashendrickx09.github.io/LukiPuk1e/toilets/

## Features

- **A detailed street map.** It's an OpenStreetMap vector map
  ([OpenFreeMap](https://openfreemap.org), free with no API key) with every
  road, footpath, building, station and shop label. You can rotate and tilt it,
  and switch between a streets, light or dark style. Your location is tracked,
  and you can search for places through OSM Nominatim.
- **Real toilets from day one.** Every `amenity=toilets` in OpenStreetMap
  appears automatically, with its fee, price, payment methods, wheelchair
  access, baby changing and opening hours, so the map is useful before anyone
  adds anything.
- **Add a toilet.** Drop a pin on the entrance and add **at least one photo of
  the outside** (required). Then enter the name, **free / paid + price +
  currency + payment methods** (coins, card, contactless, app, attendant), the
  **number of toilets**, accessibility, baby changing, hours and notes. You can
  also rate it straight away. If a toilet already exists within 40 m, you get a
  warning so you don't add a duplicate.
- **Verification.** A toilet is **✓ Verified** once **3 different people**
  confirm it's there. Adding it, rating it or tapping "It's here" each count,
  and each person counts once, by whatever they said most recently. If at least
  two people report it gone and they match or outnumber the confirmations, it's
  marked as disputed and hidden from the map.
- **Ratings.** **Overall ★1–5**, **cleanliness ★1–5** and **how busy** it
  usually is (quiet → queues). Each person has one rating per toilet, and
  rating again updates it. Ratings can also report the fee: **the latest
  visitor report overrides older fee info**, so prices stay current.
- **Photos.** Add more at any time from the camera or the photo library.
  Photos are shrunk on the phone before upload.
- **Nearby list.** The nearest toilets with distance and walking minutes, fee,
  rating and verification status. **Directions** opens Apple or Google Maps in
  walking mode.
- **Filters.** Free only, verified only, 4★+, wheelchair accessible.
- **Installable PWA.** Add it to your phone's home screen and it opens
  full-screen like a native app. Map tiles you've already viewed are cached for
  patchy travel connections.

Pin colours: green = free, orange with a coin = paid, grey = fee unknown, blue
tick = verified.

## Two modes

| | Demo mode (default) | Shared mode (Supabase) |
|---|---|---|
| Toilets from OpenStreetMap | ✅ | ✅ |
| Your additions, photos, ratings | stored on this device only | shared with everyone |
| Verification by other people | — | ✅ |

### Turn on shared mode (about 5 minutes, free tier is fine)

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: paste [`supabase/setup.sql`](supabase/setup.sql)
   and click **Run**. It creates the tables, the stats view, row-level
   security and the public `toilet-photos` storage bucket. It's safe to run
   again.
3. **Authentication → Sign In / Providers**: enable **Allow anonymous
   sign-ins**. Every visitor gets an account automatically, with no signup, so
   each person gets one vote and one rating per toilet.
4. **Project Settings → API**: copy the project URL and the `anon` public key.
   - Local: create `toilet-tracker/.env.local` containing
     `VITE_SUPABASE_URL=…` and `VITE_SUPABASE_ANON_KEY=…`
   - GitHub Pages: **Settings → Secrets and variables → Actions →
     Variables**, add `TOILETS_SUPABASE_URL` and `TOILETS_SUPABASE_ANON_KEY`.

Both values are safe to publish: the database rules only let people write as
themselves.

## Run it

```bash
cd toilet-tracker
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests: verification rules, fee parsing, OSM import
npm run build    # static site in dist/
```

The Pages workflow (`.github/workflows/deploy-pages.yml`) builds it into
`/toilets/` next to the other apps.

## Code map

- `src/App.tsx`: screen state, loading toilets as the map moves, filters
- `src/components/MapView.tsx`: the MapLibre map, clustered pins and pin icons
- `src/components/ToiletSheet.tsx`: the toilet details, photos, rating,
  verification and reviews
- `src/components/AddToiletForm.tsx`: the add-a-toilet form;
  `ReviewForm.tsx` is the rating form; `inputs.tsx` holds stars, the fee
  editor and the photo picker
- `src/lib/stats.ts`: the verification rules, averages and the "latest fee
  report wins" logic
- `src/lib/osm.ts`: OpenStreetMap queries (Overpass), cached in 0.25° cells
- `src/data/`: `LocalRepo` (IndexedDB, demo mode) and `CloudRepo` (Supabase)
  behind one interface
- `supabase/setup.sql`: the schema, row-level security, the
  `toilets_with_stats` view and storage policies

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
(ODbL). Tiles by OpenFreeMap. Rendering by MapLibre GL JS.
