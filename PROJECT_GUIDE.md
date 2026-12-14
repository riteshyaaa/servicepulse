# ServicePulse Project Guide

## What the project does

ServicePulse is a dashboard for reviewing historical service usage. It takes a month of usage records and helps an operator see request volume, errors, known costs, service health changes, and gaps in the data. It is a historical dataset viewer; it does not monitor live services.

## Features and how they work

- **Summary KPIs:** The dashboard shows total requests, weighted error rate, and known spend. The error rate is calculated from total errors divided by total requests, so services with different traffic levels are represented fairly. Costs are added in cents to avoid rounding drift.
- **Filters:** An operator can select a service, choose an inclusive date range, or search service and region names. Filters combine, and the API validates their values before using them. Resetting the filters returns to the dataset's actual date range.
- **Weekly warnings:** Services are evaluated by comparing the latest seven days with the seven days before them. Warnings are created from the data when error rate or latency rises past set thresholds and enough observations exist. Each warning shows the comparison and suggests places to investigate.
- **Charts and daily data:** Charts show daily requests, error rate, and spend. Latency is shown when the selection is for one service, where the measurement is easier to interpret. A daily values view provides the underlying numbers in a readable table.
- **Service summaries:** The table shows service-level totals, supports sorting and selection, and lets an operator focus the dashboard on one service. It also exposes observation and coverage information.
- **Data quality details:** The dashboard explains issues found in the source file, such as duplicates, missing latency, uncertain costs, ambiguous service names, and missing service-days.
- **Interface states and accessibility:** The UI provides loading, retry, empty-result, and invalid-date feedback. Tables remain usable on smaller screens, and service selection can be operated from the keyboard.
- **API and deployment:** The Express API provides health, service catalog, usage, dashboard, and data-quality endpoints. Render serves the backend, while Vercel serves the frontend and forwards API requests to Render.

## How the data is handled

The API reads `data/service-usage.json` at startup. It keeps the source file unchanged and cleans records in memory before calculations:

- Exact duplicate records are counted once.
- Unknown or unclear service identities are excluded instead of being renamed or merged.
- Invalid dates, regions, request counts, and error counts are excluded. Errors cannot be greater than requests.
- Missing or invalid latency stays unavailable; it is not treated as zero. Other usable fields in that record remain available.
- Missing, invalid, or negative costs are left out of known spend and reported as data issues. Negative values are not silently turned into positive costs.
- Conflicting records with the same date, service, and region are excluded together because the source does not say whether they should be added or replaced.
- Records are sorted consistently. Missing service-days are reported as gaps, with no invented values filled in.

## Problems addressed

| Problem | How it was handled |
| --- | --- |
| Duplicate data could inflate request and cost totals. | Exact duplicates are detected and only the first copy is retained. |
| A simple average of service error rates could misrepresent overall reliability. | The overall rate uses total errors divided by total requests. |
| Missing latency or cost could be mistaken for a real zero. | Missing values remain null, are omitted from the relevant average or total, and are exposed in the quality details. |
| Similar service names could be incorrectly combined. | Service names must match the known catalog exactly; ambiguous records are quarantined. |
| Warnings could be misleading with too few observations. | Comparisons require a minimum coverage level and at least a 14-day selected range. |
| Averages of daily p95 values can be misread as an overall request-level p95. | Latency is treated as an average of the available daily service measurements and labeled accordingly. It does not claim to reconstruct request-level latency. |
| Bad or unexpected filter values could produce unclear results. | API query parameters, dates, service names, search length, and date range are validated and invalid requests return a clear 400 response. |
| Slow or failed requests could leave the dashboard confusing. | The frontend provides loading and error states, retry behavior, and avoids allowing an older request to overwrite a newer filter result. |
| Missing records could be hidden by charts or totals. | The dashboard reports expected versus observed service-days and preserves empty days rather than fabricating traffic. |

## Main parts of the code

- `client/src/` contains the React interface, charts, tables, data-quality display, and API hook.
- `server/app.js` validates API requests and defines the routes.
- `server/services/data.js` cleans records, applies filters, calculates metrics, and creates warnings.
- `server/tests/` contains the automated tests for data handling and API behavior.
- `scripts/verify-data.js` independently compares API results with the source data.
- `render.yaml` and `vercel.json` contain the deployment configuration.

## Running and checking the project

Install dependencies and start both the API and frontend from the repository root:

```sh
npm ci
npm start
```

The dashboard runs at <http://localhost:5173> and the API at <http://localhost:3001>.

```sh
npm test
npm run build
npm run verify:data
```

`verify:data` checks the running API, so start the application before running it.

## Current limits

The dashboard uses a fixed historical file loaded into memory when the server starts. It has no live ingestion, database, authentication, or persistent updates. Daily summary data cannot identify the cause of a service problem or calculate a request-level latency percentile. The dataset's redistribution license was not provided, so permission should be confirmed before sharing the repository publicly.
