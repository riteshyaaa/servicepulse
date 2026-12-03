# ServicePulse

A full-stack operations dashboard for a ten-minute morning review. ServicePulse turns a 30-day service-usage file into weighted KPIs, transparent costs, weekly deterioration warnings, and service-level investigations. This is a historical dataset viewer, not live production monitoring.

## Features

- Three calculated KPIs: total requests, weighted error rate, and known operational spend.
- Filter by service, inclusive date range, or case-insensitive service/region search; reset restores the dataset's actual date range.
- Weekly error and latency warnings show previous and current values, suggest investigations, and link directly to the affected service.
- Trend charts show daily requests, error rate, and spend, with latency available for a single-service selection. A daily-values disclosure provides a table alternative.
- Sortable service summaries support keyboard-accessible service selection and show observed service-day coverage and missing values.
- Data quality details explain source issues and the calculations used. Responsive layouts include loading, retry, empty, and invalid-date states.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, Recharts, Node.js, and Express.

## Getting started

Requires Node.js 22.12 or newer and npm.

```sh
npm ci
npm start
```

Open the dashboard at <http://localhost:5173>. The API runs at <http://localhost:3001>.

## Scripts

```sh
npm test             # Run tests
npm run build        # Build the frontend into dist/
npm run serve        # Serve the built frontend and API
npm run verify:data  # Reconcile source data with the running API
```

## API

- `GET /api/health`
- `GET /api/services`
- `GET /api/dashboard`
- `GET /api/usage`
- `GET /api/data-quality`

## Deployment

- **Render:** Create a Node web service from `render.yaml`. It runs `npm ci` and `npm run serve`.
- **Vercel:** Import the repository root, build with `npm run build`, and publish `dist/`. `vercel.json` routes API requests to Render.

If the Render service URL changes, update the destination in `vercel.json`.

## Data

The dashboard uses `data/service-usage.json`, a historical dataset loaded when the API starts. Its redistribution license was not provided; confirm permission before making the repository public.
