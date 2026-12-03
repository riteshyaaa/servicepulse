# ServicePulse

A full-stack operations dashboard for a ten-minute morning review. ServicePulse turns a 30-day service-usage file into weighted KPIs, transparent costs, weekly deterioration warnings, and service-level investigations. This is a historical dataset viewer, not live production monitoring.

## Run locally

Prerequisites: Node.js **22.12+** (Node 24 recommended), npm, and free local ports **5173** and **3001**. Run these commands from the repository root:

```sh
npm install
npm start
```

Dependency installation is a one-time setup. **`npm start` is the single startup command** for both the Vite frontend and Express backend. Ctrl+C stops both.

- Dashboard: **http://127.0.0.1:5173**
- API: **http://127.0.0.1:3001/api/health**

The supplied source is `data/service-usage.json`. It is read once at API startup; restart after changing the data. Startup fails with a clear message if the file is missing, malformed, or not a JSON array. The application does not generate substitute data.

```sh
npm test             # Unit tests, source regression tests, and HTTP API smoke tests
npm run build        # TypeScript check and production bundle in dist/
npm run verify:data  # Independent source-to-API reconciliation; requires npm start
```

Optional production preview: after `npm run build`, stop `npm start` and run `npm run serve`. Express serves the compiled dashboard and API together at **http://127.0.0.1:3001**.

## Features

- Three calculated KPIs: total requests, weighted error rate, and known operational spend.
- Service, inclusive date-range, and case-insensitive service/region search filters; reset restores the actual dataset dates.
- Weekly error/latency warnings with previous/current values, investigation suggestions, and a service filter button.
- Recharts views for daily requests, error rate and spend; latency when one service is in scope. A daily-values disclosure provides a readable table alternative.
- Sortable service table, keyboard-accessible service selection, observed service-day coverage, and explicit missing values.
- Source-wide data quality disclosure explaining every recorded issue and the calculation methodology.
- Responsive desktop/tablet/mobile layouts, loading, retry, empty, and invalid-date states. Tables scroll within their panels on smaller screens.

## Stack and structure

React 19, Vite 7, TypeScript, Tailwind CSS 4, Recharts, Lucide React, Node.js, Express 5, and the Node test runner. One root package and lockfile; no database, authentication, external data API, or environment secrets. Vite handles TSX with its built-in transform; no extra Babel pipeline is required.

```text
client/
  public/favicon.svg
  src/
    components/          # KPIs, alerts, trends, service table, data quality
    hooks/useDashboard.ts
    services/api.ts
    App.tsx
    format.ts
    main.tsx
    styles.css
    types.ts
  index.html
  vite.config.ts
server/
  services/data.js        # Pure cleaning, filtering, metrics and alert logic
  tests/                 # Unit, dataset regression and API tests
  app.js                 # Query validation and REST routes
  index.js               # File loading and server lifecycle
data/service-usage.json   # Unmodified supplied source
scripts/verify-data.js    # Independent reconciliation against the running API
package.json
package-lock.json
tsconfig.json
.gitignore
README.md
render.yaml
vercel.json
```

Keeping the domain logic in one reusable module makes the cleaning decisions easy to inspect and test. The server loads/cleans once, then derives each filtered response from retained records. Route handlers only validate input and call that module. Requests are debounced and superseded requests are aborted so stale responses cannot replace a newer filter selection.

## Dataset findings and cleaning decisions

The supplied file covers **October 1–30, 2026** and the eight expected services. It contains **241 raw records**, of which **239 are retained** and **2 are excluded**. Seven issues are recorded, including field-level issues and coverage/order observations; issue counts are not equivalent to excluded-row counts.

| Finding | Handling |
| --- | --- |
| One exact duplicate for `payments-api`, October 12 | Remove the second occurrence. All record fields must match; JSON property order does not matter. |
| Null p95 for `media-resize`, October 5, and `auth-api`, October 15 | Keep null and omit those measurements from latency averages. Requests, errors and cost remain usable. |
| Search cost of **−$130.28**, October 9 | Treat as an unverified billing adjustment. Cleaned cost becomes null, with `cost_status: unverified_adjustment`; other fields remain. Exclude it from known spend. The original negative value remains in the source and issue explanation. |
| `Payments-API`, October 19, alongside canonical `payments-api` | Quarantine the ambiguous row. Do not lowercase, merge, or reassign it to another service. Its 588,035 requests, 737 errors, 46 ms latency and $147.03 are excluded. |
| No retained `web-gateway` observation on October 19 | Report one missing service-day. Similarity to the ambiguous row is not authoritative evidence of identity. |
| Out-of-order source records | Sort retained records chronologically, then by service and region. |

The original file is never modified. Its SHA-256 was checked against the supplied file when copied into this project. There are **238 usable cost records**, **237 usable latency measurements**, and **239/240 observed service-days (99.58%)** in the full dataset.

General validation rejects invalid calendar dates, blank/missing regions, negative or noninteger request/error counts, unsafe integer counts, and errors greater than requests. Unknown service identities are quarantined. Invalid or missing optional costs/latencies become null without discarding usable traffic fields. Nonidentical rows with the same `(date, service, region)` key are all quarantined because the source does not establish whether they are replacements or additive observations. No such conflict or invalid required-field record was found in the supplied file.

Quality counts describe the **entire source dataset**, regardless of filters. KPI exclusions and coverage describe the **current selection**. The date bounds come from valid dates in the original source, including excluded rows, so missing days at the source boundaries remain visible.

## Calculations

- **Total requests:** sum of retained request counts in the selected scope.
- **Total errors:** sum of retained error counts.
- **Weighted error rate:** `100 × total errors / total requests`. A zero denominator yields null/N/A, not zero percent. Daily rates use the same formula within each date.
- **Known spend:** sum nonnegative, finite costs, rounding each record to integer cents before summing. Excluded costs do not become zero-cost records. If no usable costs exist, spend is null/N/A; an actual recorded zero cost remains zero.
- **Average daily p95:** average available p95 measurements within each date, then average those daily values. With this source's one-region-per-service grain, it is the mean of available daily measurements for that service. It is **not a combined request-level p95**. Missing measurements are omitted and charted as gaps.
- **Coverage:** distinct retained `(service, date)` pairs divided by selected calendar days × expected services matching service/search filters. Records are not synthesized for missing days. A date with no observations has null chart metrics; partially observed days retain their known totals and expose service coverage in the tooltip.

Regions displayed in the catalog are derived from retained data. Coverage is at service-day level, not region-day level. Region search narrows matching records and expected services; it does not establish an authoritative regional deployment inventory.

## Alert methodology

For a selected end date `E`, compare **E−6 through E** against **E−13 through E−7**, inclusively. The selection must contain at least 14 calendar days. These are fixed calendar windows, never the last seven available observations.

- Error warning: weighted error rate rises **at least 50% relatively AND 0.5 percentage points absolutely**.
- Latency warning: average available daily p95 rises **at least 30%**.
- Each error window needs **at least 6 days with positive request volume**. Each latency window needs **at least 6 days with a usable latency measurement**. Eligibility is calculated independently for the two metrics.
- A zero prior error rate is treated as a new-error warning only when the current rate reaches 0.5%. Its relative change is null. A zero prior latency cannot support a percentage change and is unassessed.
- Both warnings together receive **High attention**; a single warning receives **Warning**. Insufficient coverage is explicitly unassessed. No detected warning is not a claim of system health.

These are investigation heuristics, not contractual SLOs, causal diagnoses, or a statistical anomaly model. The suggested investigation is to inspect deployments, traffic changes, errors, slow dependencies and resource saturation.

### Main operational insight

**Search is the first service to investigate.** For October 24–30 versus October 17–23, its weighted error rate increases from **0.8405% to 2.6951%** (**+1.8546 percentage points**), while average daily p95 increases from **330.86 ms to 1,058.71 ms** (**about +220%**). Both windows have seven usable observations. The service and warning are detected from the data; neither is hardcoded.

Full-scope independently reconciled totals:

| Metric | Value |
| --- | ---: |
| Requests | 44,229,319 |
| Errors | 167,518 |
| Weighted error rate | 0.3787487662% |
| Known operational spend | $16,713.25 |

## REST API

All endpoints return JSON. No authentication is required for this local assignment.

| Method and endpoint | Response |
| --- | --- |
| `GET /api/health` | Server status and dataset-loaded flag |
| `GET /api/services` | Eight canonical services, observed regions, dataset date range and historical flag |
| `GET /api/usage` | `{ records: [...] }` with cleaned, chronological records and cost status |
| `GET /api/dashboard` | Scope, totals, daily series, per-service summaries, comparison assessments/alerts and coverage |
| `GET /api/data-quality` | Global cleaning summary and individual issue explanations, source row numbers where applicable |

`/api/usage` and `/api/dashboard` accept the same optional parameters:

| Parameter | Behavior |
| --- | --- |
| `service` | Exact canonical service name; omitted/empty means all services |
| `startDate` | Inclusive ISO calendar date (`YYYY-MM-DD`); defaults to the dataset start |
| `endDate` | Inclusive ISO calendar date; defaults to the dataset end |
| `search` | Trimmed, case-insensitive substring of service or region, up to 100 characters |

Filters combine with AND; the search matches service OR region. Explicit dates outside the source range are permitted and produce incomplete coverage or empty results, not fabricated measurements. At most 3,660 selected days are supported to bound response size.

Example:

```text
http://127.0.0.1:3001/api/dashboard?service=search&startDate=2026-10-17&endDate=2026-10-30
```

Invalid or repeated parameters, unknown keys/services, invalid dates, reversed ranges and excessive ranges/search lengths return **400**, for example:

```json
{"error":{"code":"INVALID_QUERY","message":"startDate must be on or before endDate."}}
```

Unknown API endpoints return JSON **404**; unexpected server errors return JSON **500**. Empty valid selections return **200** with an empty service list, null undefined metrics and explicit coverage. There is no pagination because this source is small.

## Deployment

The repository includes a Render Blueprint for the Express API and a Vercel rewrite for the Vite frontend. Create a Render service from `render.yaml`; it installs dependencies with `npm ci`, starts with `npm run serve`, and checks `/api/health`. The backend listens on Render's `PORT` and `0.0.0.0`.

Import the repository into Vercel from the repository root. Use `npm ci` as the install command, `npm run build` as the build command, and `dist` as the output directory. After Render creates the API, replace `YOUR-RENDER-SERVICE` in `vercel.json` with the assigned `onrender.com` hostname, then push the change and redeploy Vercel. The rewrite keeps browser API calls on the Vercel origin.

The GitHub repository includes `data/service-usage.json`. Its redistribution license was not supplied, so confirm permission before making the repository public.

## Verification

- **19 automated tests passed** in the current review, covering data cleaning, weighted calculations, filtering, dynamic warnings, coverage, empty values, source totals, and HTTP responses.
- **TypeScript check passed.** `npm run build` could not complete in the current Windows workspace because Application Control blocked Rollup's native addon. The Vite production build therefore remains unverified in this review environment.
- **Independent source-to-API reconciliation passed for six scopes:** full source, service, date range, region search, combined service/date filters, and an empty search.
- **`npm audit` reported zero vulnerabilities**, and all declared top-level dependencies resolved with `npm ls --depth=0`.
- **Browser checks passed against the existing `dist` bundle served by Express:** expected KPIs and alert, service and search filters, empty and reset states, chart selection, daily values, data-quality disclosure, error and retry states, and 320/390/768/1440 px layouts. The visible service table scrolls inside its panel on narrow screens; the document itself did not overflow at those sizes. No browser console errors were observed.

## Assumptions and limitations

- One observation per date/service/region is the assumed grain. Daily aggregates cannot recover request-level percentile distributions or identify the cause of deterioration.
- The eight expected service identities are a deliberate source contract. All are expected on every day within the selected range; outages, intentional shutdowns, and missing collection cannot be distinguished from this file alone.
- A negative billing amount may be a legitimate credit, but no billing authority is present to verify it. Known spend is therefore incomplete operational spend, not a reconciled invoice.
- Six-of-seven coverage can miss a bad unobserved day. Service-day coverage also cannot prove regional completeness.
- Data is loaded in memory at startup. There is no live ingestion, persistence layer, or authentication. The Express API binds to `0.0.0.0` and uses `PORT` (default `3001`); the local Vite development server binds to loopback.
- Currency assumes USD and rounds each record to cents. Extremely large datasets would require stronger aggregate precision checks and a different storage/query strategy.
- Browser spot checks supplement the automated backend suite; they are not a committed cross-browser regression suite.

**Next improvement:** agree on a versioned data contract with authoritative service IDs, expected service/region/day coverage, and explicit billing transaction types. That would let us resolve the October 19 identity and distinguish valid credits from invalid costs without guessing.

## Repository

The project is in the GitHub repository configured as `origin`, on branch `main`. `.gitignore` excludes dependencies, build output, local verification artifacts, logs, and environment files. No credentials or environment files are required by the application. Confirm the dataset's redistribution permission before making the repository public. A fresh clone needs `npm install` followed by `npm start`.
