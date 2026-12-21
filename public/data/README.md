# Screener cache

Written by `.github/workflows/screener-nightly.yml`, read by the app. Nothing
here is hand-edited.

- `index.json` — every company in the universe with its raw metrics, sector and
  profile, plus a 90-point sparkline. Budgeted under 1.5 MB.
- `charts/{TICKER}.json` — about 19 months of daily closes as `[date, close]`
  pairs. Written by `.github/workflows/charts-nightly.yml`.
- `charts.json` — which tickers that job published, and when.

The charts exist because the web build cannot fetch price history itself.
Neither Stooq nor Yahoo sends CORS headers, so a browser `fetch` to either is
blocked before it is sent, and every chart in the PWA came back empty. The
app's own origin is the one host it can always reach, so the history is fetched
on a runner and served from here. Native builds read the live source directly
and only fall back to these files.

The app computes percentiles, bucket scores and the composite itself, because
the composite depends on the user's factor weights and concentration lambda and
has to change the moment those sliders move. Percentiles are sector-relative, so
they need the whole universe — which is why the universe ships as one file.

## portfolio.enc.json — your holdings, encrypted

Your current holdings, published so every device you unlock shows the same
portfolio. The repo and the site are public, so the file is encrypted
(PBKDF2-SHA256, 600,000 rounds, then AES-256-GCM); without the password it
reveals nothing — not the tickers, the share counts or the prices.

To update it, keep the plaintext OUTSIDE the repo and run:

    PORTFOLIO_PASSWORD='XXXX-XXXX-XXXX-XXXX' npm run portfolio:encrypt -- /path/outside/repo/holdings.json

Keep each holding's id as `gh-<SYMBOL>`. Devices merge a new file against the
one they last loaded by id, so a changed share count lands as an edit and
anything added on a device in the meantime is kept.

## portfolio-charts.enc.json — your holdings' price history, encrypted

Written nightly by `charts-nightly.yml` from Twelve Data, encrypted with the
same password and salt as `portfolio.enc.json`. A plain chart file per holding
would announce which stocks you own, so only the app's generic candidate list
gets plain files in `charts/`; the job deletes any plain file outside that list
and never names one of your holdings in its (public) log.

The job needs two repository secrets: `TWELVE_DATA_KEY` and
`PORTFOLIO_PASSWORD`.
