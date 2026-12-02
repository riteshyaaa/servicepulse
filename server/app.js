import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SERVICES, validDate, daysBetween, filterRecords, dashboard } from './services/data.js';

function parseFilters(query, data) {
  const allowed = ['service', 'startDate', 'endDate', 'search'];
  for (const key of Object.keys(query)) {
    if (!allowed.includes(key)) throw new Error(`Unknown query parameter: ${key}.`);
    if (typeof query[key] !== 'string') throw new Error(`${key} must be a single string value.`);
  }
  const filters = { ...query };
  if (filters.service && !SERVICES.includes(filters.service)) throw new Error(`Unknown service. Choose one of: ${SERVICES.join(', ')}.`);
  for (const key of ['startDate', 'endDate']) {
    if (key in filters && !validDate(filters[key])) throw new Error(`${key} must be a valid calendar date in YYYY-MM-DD format.`);
  }
  const start = filters.startDate || data.dateRange.start;
  const end = filters.endDate || data.dateRange.end;
  if (start && end && start > end) throw new Error('startDate must be on or before endDate.');
  if (start && end && daysBetween(start, end) > 3660) throw new Error('Date range cannot exceed 3,660 days.');
  if (filters.search?.length > 100) throw new Error('search cannot exceed 100 characters.');
  if (filters.search) filters.search = filters.search.trim();
  return filters;
}

export function createApp(data) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', datasetLoaded: true }));
  app.get('/api/services', (_req, res) => res.json({ services: data.catalog, dateRange: data.dateRange, historical: true }));
  app.get('/api/data-quality', (_req, res) => res.json(data.quality));
  for (const route of ['usage', 'dashboard']) {
    app.get(`/api/${route}`, (req, res) => {
      let filters;
      try { filters = parseFilters(req.query, data); }
      catch (error) { return res.status(400).json({ error: { code: 'INVALID_QUERY', message: error.message } }); }
      res.json(route === 'usage' ? { records: filterRecords(data.records, filters) } : dashboard(data, filters));
    });
  }
  app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } }));
  const buildPath = fileURLToPath(new URL('../dist', import.meta.url));
  if (existsSync(buildPath)) {
    app.use(express.static(buildPath));
    app.get('/', (_req, res) => res.sendFile(`${buildPath}/index.html`));
  }
  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unable to process this request.' } });
  });
  return app;
}
