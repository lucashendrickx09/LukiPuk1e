# Stockpile (working title)

A mobile investing companion that ingests market news, analyst ratings, company
filings, and newsletter/social chatter, processes it into explained stock theses,
and serves them as a daily Tinder-style swipe deck — alongside a personal
portfolio tracker.

**Status:** v0.1 shipped (2026-06-12), extended 2026-06-17 with portfolio
**Suggestions** and **groups** (folders, inside the Catalog tab). See *Running the app* below.

---

## Running the app

You can't run a React Native app straight off a GitHub page like a website — it
has to be bundled and run in a mobile runtime. Two real paths:

### Option A — install it on your phone from GitHub (no dev setup), via EAS

This builds a real installable app in Expo's cloud from this repo.

1. Create a free account at [expo.dev](https://expo.dev).
2. Install the CLI: `npm install -g eas-cli`, then `eas login`.
3. From the repo root: `eas init` (links it to your Expo account and writes the
   project id), then `eas build -p android --profile preview`.
4. Expo builds in the cloud (~10–15 min) and gives you a link to an **APK** —
   open it on an Android phone to install. (`eas.json` ships a `preview` profile
   that produces an APK.)
5. iOS has no sideloadable equivalent: use Option B with Expo Go, or
   `eas build -p ios` + TestFlight (needs a paid Apple Developer account).

> Prefer no local CLI at all? In the Expo dashboard you can connect this GitHub
> repo and trigger the same build from the web.

### Option B — run it locally with Expo (dev mode)

Prerequisites: Node 20+, and **Expo Go** on your phone (App Store / Play Store).

```bash
npm install
npx expo start        # add --tunnel if phone and computer aren't on one network
```

Scan the QR with Expo Go (Android) or the Camera app (iOS).

Either way, the app starts in **demo mode** — every screen works with
illustrative data. To go live, add keys in **Settings**:

1. **Finnhub** (free): sign up at [finnhub.io](https://finnhub.io) → copy your
   API key. Unlocks live quotes, analyst trends, news, profiles — and real deck
   builds (a build takes ~2 minutes on the free tier's rate limit).
2. **Anthropic** (~$1–5/month at default settings): create a key at
   [console.anthropic.com](https://console.anthropic.com). Unlocks Claude-written
   theses on each card; without it the app generates template theses from the
   raw signals.

Keys are stored in the device keychain and sent only to Finnhub/Anthropic.

### Code map

```
src/app/        screens (expo-router): (tabs)/ portfolio·discover·catalog·research·settings,
                company/[symbol] detail, folder/[id] detail, add-position modal
src/engine/     analysis pipeline (signals → gate → scoring → personalization →
                thesis) + recommend (portfolio suggestions). Pure TS, lifts to a server in v0.2
src/api/        finnhub · stooq (price history) · EDGAR (filings) · anthropic
src/store/      zustand stores persisted to AsyncStorage (portfolio, deck, catalog,
                folders, settings, market cache)
src/components/ swipe deck (core Animated, no native deps) + hand-rolled SVG charts
```

---

## Product decisions (from founder interview)

| Area | Decision |
|---|---|
| Platform | Cross-platform mobile: **React Native + Expo** (TypeScript) |
| Audience | Personal tool now, architected to go **public later** |
| Markets | **US stocks (NYSE/NASDAQ) + ETFs/funds** — EU stocks deferred |
| Portfolio data | **Manual entry** of positions; broker sync deferred |
| Base currency | **USD** |
| Analysis engine | **Hybrid pipeline**: cheap structured signals shortlist candidates, an LLM deep-reads sources only for the shortlist and writes the thesis |
| Budget | **Free-tier data APIs**; LLM usage is the only paid component (~$1–5/month at daily-deck volume, Haiku-class model) |
| Freshness | **Daily deck** built by an overnight batch; portfolio prices refresh live-ish (every few minutes while app is open) |
| Sources | All four types: mainstream finance news, analyst ratings & targets, SEC filings & company releases, newsletters & social |
| Investing style | Dual scoring: **long-term buy & hold** + **growth & momentum**; every card shows both scores |
| Deck bar | **Moderate**: 2+ independent source *types* must align within the lookback window (~5–10 cards/day) |
| Personalization | Swipes train the deck (sector / cap-size / style weighting), but every card carries a **"why you're seeing this"** tag — no black box |
| Notifications | Daily deck ready · portfolio moves (±5%) & news on owned stocks · major updates on catalogued stocks |
| Backend | **Supabase** (Postgres + auth-ready + storage) with a scheduled worker (cron) running the nightly pipeline |
| v0.1 scope | **Thin slice of all four screens** end-to-end, then deepen iteratively |

---

## The screens

### The look

Night-sky dark, rune gold and a little northern light, carried over from the
passcode screen (`theme.ts`):

- **Gold** (`accent`) is anything you can tap, and whatever is selected.
- **Green and red** only ever mean up and down. **Ember** (`warn`) means worth
  a look, and **frost** is plain information.
- **Chart categories** use `chartPalette`, always in order. Neighbours were
  checked to stay apart for colour-blind readers as well.
- **The sky** (`components/Sky.web.tsx`) is one slow aurora and a few stars
  behind every screen, painted by the same code as the passcode's
  (`lib/aurora.ts`). Screens and cards are see-through so it shows. It stands
  still with Reduce Motion on and rests while the passcode covers it. Its
  brightest moment leaves the palest grey text above 4.5:1, so measure again
  before turning it up. Native builds draw a still version per screen.
- **Full height on iPhone**: opened from the home screen, iOS can lay the page
  out short by the height of the status bar. `app/+html.tsx` stretches it when
  it measures exactly that, and otherwise leaves it alone.
- **Runes** (`components/Rune.tsx`) are decoration: one in front of each tab's
  title, and a ring on empty screens. During deep research the ring lights one
  rune for every tenth done. They are never labelled, and screen readers skip
  them.
- **Carving**: section titles trail a line ending in a lozenge, the computer
  sidebar ends in a strip of knotwork, and each tab closes on a fjord with a
  longship above the first six runes.
- **The logo** is Fehu, the rune for wealth, whose arms point up and to the
  right. The drawing is `assets/images/icon-source.svg`, and `BrandMark.tsx`
  is the same shape inside the app.

### 0. The passcode

Opening the app asks for a four-symbol passcode on a number pad whose numbers
are runes: the first eight letters of the Elder Futhark for 1–8, then Jera and
Dagaz for 9 and 0. The first time, it asks you to choose one. On a computer the
number keys work too. Get it right and the runes lift off the pad, gather into
a turning ring and open a gateway onto the app (`components/lock/`); with
Reduce Motion on, it simply fades.

- **When it asks:** every time the app is opened or reloaded, and after being
  away for 5 minutes (Settings → Passcode: no wait, 1, 5 or 15 minutes).
- **Wrong tries:** after five in a row the pad closes for 30 seconds, then for
  1, 5 and 15 minutes. Reloading doesn't reset it.
- **Forgot it:** the password for the saved portfolio lets you choose a new one.
  Without that, clearing the site's data on the device resets it, along with
  everything else saved there.
- **What it is for:** it belongs to one device and keeps people who pick it up
  out of the app. It is not encryption: what is saved in the browser is stored
  as before, and someone with developer tools could read it. The passcode
  itself is only ever saved as a salted hash.

**Getting around on a phone.** Tap a tab, or press on the tab bar and slide
along it to drag through the tabs: the glass highlight swells while you hold
it (stretching when you slide fast) and follows your finger, a label
names the tab under it, the screen shows which tab you're on, and letting go
opens it. Let go back on the tab you started from to stay put. An up or down
swipe that starts on the bar does nothing.

### 1. Portfolio
Tracks every position the user entered manually (ticker, shares, buy price, buy date).

- **Import** from a spreadsheet/broker table — paste a table or point it at a
  published Google Sheet. Uses the same flexible column format as the Momentum
  app (ticker/symbol, shares/quantity, cost/cost-basis, name), with a live
  preview before importing and a replace-or-append choice.
- Header: total value, total P/L ($ and %), day change.
- **Suggestions** — cross-references holdings against the catalog: flags
  underperformers to review, sector concentration, strong catalog picks you
  don't own, and possible rotations (worst holding → best cross-sector pick).
  Educational only, not advice; each suggestion deep-links to the company.
- Holdings list: per-position price, P/L, day move, sparkline.
- Visual breakdowns: allocation by **industry/sector**, by **market-cap size**
  (mega/large/mid/small), by **profit percentage** (winners vs losers), and
  portfolio-value-over-time chart. The chart here is the simple line; a
  **Detailed chart** link opens the Charts tab.
- Prices poll every few minutes while the app is foregrounded (free-tier quote API).

**Analytics** (from the Portfolio tab) works out what your price history says,
in four views. The three findings that matter most also sit on the Portfolio
tab, under the holdings.

- **Overview**: what stands out in plain words, growth against the S&P 500 on
  one graph, and returns from one week to five years beside the market's.
- **Returns**: every month of every year, and the risk-adjusted figures.
- **Risk**: what a bad day costs in dollars, each holding's share of your money
  beside its share of your ups and downs, how what you own did when the market
  fell, your own deepest falls and how long they took to recover, and how bumpy
  it has been.
- **Holdings**: every holding in one table you can sort, plus the breakdowns.

Each **holding's page** adds its past-year range with your average cost marked,
its returns against the market, how it usually moves, and, with a Finnhub key,
the company's figures, analyst ratings and earnings dates.

The sums live in `engine/insights.ts`, on their own, with no fetching or
drawing. Returns assume today's shares were held all along, as the portfolio
chart does, so "1Y" is the same number everywhere. Risk uses today's mix over
past days. Both are by daily close and leave out dividends.

### 2. Discover (swipe deck)
The daily deck of companies the pipeline found "semi-agreeable potential" in.

Each card shows:
- Company logo + a representative visual (v0.1: logo on a sector-themed card design).
- Main selling point / appeal — one LLM-written hook sentence.
- Current stock price + day move.
- Market/sector, and a recognizability indicator (market cap tier + "how well known").
- Style scores: long-term score and momentum score.
- The **"why you're seeing this"** tag (e.g. "2 analyst upgrades + earnings-beat
  coverage this week" or "matches your right-swipes in semiconductors").

Mechanics:
- **Swipe right** → company enters the Catalog.
- **Swipe left** → discarded with a **21-day cooldown**; it may reappear sooner
  only if a *new* major catalyst fires, and always with a fresh thesis.
- Deck entry rule: signals from **≥2 independent source types** (e.g. analyst
  upgrade AND positive news coverage) within the 7-day lookback window.
- Swipe history feeds the personalization weights (transparent, see above).

### 3. Catalog
Everything swiped right, persisted as a research shortlist.

- Grid/list of catalogued companies with price + change at a glance.
- **Long-press** → quick-peek sheet: one-paragraph "what they do" + key stats.
- **Tap** → full detail view:
  - Price history charts (1W/1M/1Y/5Y), valuation + fundamentals stats,
    analyst consensus, recent news timeline.
  - The recommendation thesis: why it surfaced, what they do, and the LLM-written
    **bull case / bear case** ("why you should or shouldn't buy").
  - Source receipts: links to the actual articles/filings/ratings behind the thesis.
- Catalogued stocks are monitored: major news/earnings/thesis-changing events
  trigger a push notification.
- **Groups** (folders) live in the Catalog tab — there is no separate Folders
  tab. Organize catalogued stocks into named groups (e.g. "AI", "Dividends",
  "Watch closely"):
  - File a stock into any number of groups from its tile, or spin up a new group
    inline; dragging one tile onto another groups the two.
  - The groups are listed under the grid. **Tap** one to open it (live prices per
    stock, tap-through to the full company analysis), rename it or ungroup it.
  - Remove a stock from a group with a long-press. Removing a stock from the
    catalog automatically prunes it from every group.

### 4. Charts
The detailed charts, one tab for all of them. Pick **Portfolio** or any
holding from the chips at the top (a stock page's **Detailed chart** link opens
that stock here, even one from Discover you don't hold).

- Price scale on the right with gridlines, dates along the bottom, the range's
  high and low, and the latest price tagged on the scale.
- Drag for a crosshair, with the price and day tagged on the scale and axis.
- Ranges 1M / 3M / 6M / 1Y / 2Y / 5Y, and a Start / High / Low / Change row.
- On a stock: volume bars along the bottom (green up day, red down day; on
  long ranges days are grouped so each bar stays readable), with the day's
  volume on the scale and the bar under your finger lit while you drag.
- On a holding: your average cost as a dashed gold line (an arrow says which
  way when it's off the visible range) and a gold dot on each day you bought.
- On the portfolio: how each holding moved over the same range; tap one to
  chart it.

**How the portfolio line is drawn.** Imported holdings carry the import day as
their buy date, so counting each from its buy date drew a portfolio that
"started" that day. Instead, the holdings already on the device when this
arrived are charted as if held for the whole range (the trend of what you own
now), and anything added after that counts from its own buy date, so new money
shows as a step. The cutoff is remembered once per device
(`settings.fullHistoryUntil`); the Charts tab says what it is. A holding with
less history than the range is held at its first price before it.

**History depth.** Twelve Data is asked for about five years (1300 days, still
one credit per symbol) with volume, and the cache stores it packed (~23 KB per
symbol). A copy that isn't complete (a published file, the encrypted bundle, or
one saved by an older version) gets one fresh fetch behind it per session when
a key is saved.

The Portfolio tab and stock pages keep the simple line.

**Expanding a graph (web layout, 900px and wider).** Every graph on the
Portfolio dashboard, the Charts tab chart and a stock page's chart have an
**Expand** button. It opens the graph full-window, drawn at that size rather
than scaled up. A price chart expands into the full chart (portfolio or any
holding, every range, volume, average cost and buys). Point at a price chart to
read any day, no click needed. Keys while it's open: ← → previous or next holding,
1–6 for the ranges, Esc to close (as does a click outside). Phone layouts don't
show the button.

### 5. Settings & utility
- Deck tuning: strictness (1/2/3+ sources), cards per day, style filter
  (long-term vs momentum lean), reset personalization.
- Notification toggles (deck ready / portfolio alerts / catalog alerts) and
  portfolio move threshold.
- Watched sources management (enable/disable feeds, add RSS/newsletter URLs).
- Display: theme, currency display options.
- Data: export/erase local data. (Auth/account section arrives in the public phase.)

---

## Intelligence pipeline (nightly batch)

```
ingest → extract & tag tickers → score signals → consensus gate (≥2 source types)
      → personalization weighting → LLM thesis writer (shortlist only) → publish deck
```

1. **Ingest** (free sources):
   - News: Google News RSS per-ticker/sector queries, CNBC/MarketWatch/Yahoo
     Finance RSS, Finnhub free company-news endpoint.
   - Analyst signal: Finnhub free *recommendation trends* (buy/hold/sell counts,
     upgrades/downgrades deltas).
   - Filings & releases: SEC EDGAR submissions + full-text APIs (free, official) —
     8-K, 10-K/Q, earnings releases, guidance changes.
   - Newsletters & social: user-added newsletter RSS feeds, Reddit JSON endpoints
     (r/stocks, r/investing), StockTwits public sentiment.
2. **Score** each company per source type: mention velocity, sentiment direction,
   analyst-consensus delta, filing-event significance.
3. **Consensus gate**: keep companies where ≥2 *independent source types* align
   positively in the window. Output: ~10–25 candidates.
4. **Personalize**: re-rank by swipe-history weights; attach the transparency tag.
5. **LLM thesis writer** (Haiku-class, the only paid step): for the top ~10, read
   the underlying articles/filings and write the hook line, what-they-do blurb,
   bull case, bear case, and dual style scores with citations.
6. **Publish**: write deck to Postgres, fire the "deck ready" push.

A lighter intraday job (every few hours) only watches **owned + catalogued**
tickers for alert-worthy events — it does not rebuild the deck.

### Free-tier reality check
- Quotes/fundamentals/logos/news: **Finnhub free** (60 calls/min) covers quotes,
  company profile (incl. logo URL), recommendation trends, and company news.
- Historical candles for charts: **Twelve Data free** (800 req/day) or Stooq EOD.
- EDGAR, RSS, Reddit, StockTwits: free.
- **The LLM step cannot be free** — no usable free LLM API exists. At ~10 theses
  + alert summaries per day on a Haiku-class model this is roughly **$1–5/month**.
  This is the single budget exception, accepted in the interview.

---

## Architecture

- **App**: Expo (React Native, TypeScript), Expo Router for the 4-tab layout,
  React Native Skia / Victory Native for charts, gesture-handler + reanimated for
  the swipe deck, Expo Notifications for push.
- **Backend**: Supabase — Postgres (positions, deck cards, swipes, catalog,
  theses, source documents, signal scores), Row Level Security ready for the
  multi-user public phase, scheduled Edge Functions (or a small worker) for the
  nightly pipeline and intraday alert watcher.
- **Auth**: none in v0.1 (single user); Supabase Auth flips on for the public phase.

### Public-phase notes (deferred, but architected for)
- Multi-user via RLS; per-user decks, swipes, portfolios.
- Compliance: reframe "should you buy" language as educational bull/bear analysis
  with "not financial advice" disclaimers; review data-API licensing (free tiers
  are typically personal-use only).
- Replace free feeds with licensed equivalents; add broker sync (e.g. Plaid /
  SnapTrade) as the portfolio upgrade.

---

## Roadmap

- **v0.1 — thin slice (✅ shipped)**: all four screens working end-to-end —
  manual portfolio with live quotes + breakdown charts (sector/holding donuts,
  P/L bars, 3-month value line); the analysis pipeline on the reduced source set
  (Finnhub recommendation trends + company news + EDGAR 8-K check) feeding a
  real swipe deck with the 2-source consensus gate, 21-day left-swipe cooldown,
  taste weighting with "why you're seeing this" tags, and Claude-written theses
  (template fallback without a key); catalog with quick-peek and full detail
  view; settings with keys, deck tuning, and notification preferences.
  *v0.1 simplification:* the pipeline runs **on-device when you open Discover**
  rather than on a nightly server — same logic, different trigger; it lifts into
  the Supabase scheduled function in v0.2 unchanged.
- **v0.2**: full source set (RSS newsletters, Reddit, StockTwits), personalization
  weights live, intraday alert watcher + all three push types, richer infographics.
- **v0.3**: deck tuning UI depth, card visuals upgrade, portfolio analytics
  (FX-impact display, dividend tracking for ETFs).
- **Public phase**: auth, compliance pass, licensed data, broker sync, app-store
  release.
