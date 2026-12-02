import { readFile } from 'node:fs/promises';

export const SERVICES = ['auth-api', 'payments-api', 'search', 'notifications', 'reports', 'media-resize', 'web-gateway', 'ledger'];
const DAY = 86_400_000;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const stableKey = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);

export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export const shiftDate = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
export function calendarDays(start, end) {
  if (!start || !end) return [];
  return Array.from({ length: daysBetween(start, end) }, (_, i) => shiftDate(start, i));
}

/** Pure cleaning: never changes the input objects or the original source file. */
export function cleanData(raw) {
  if (!Array.isArray(raw)) throw new Error('The dataset must be a JSON array.');
  const issues = [];
  const add = (type, row, record, message) => issues.push({ type, row, date: record?.date ?? null, service: record?.service ?? null, message });
  const seen = new Set();
  const candidates = [];
  for (const [index, record] of raw.entries()) {
    const row = index + 1;
    const key = stableKey(record);
    if (seen.has(key)) { add('duplicate', row, record, 'Exact duplicate removed; only its first occurrence is retained.'); continue; }
    seen.add(key);
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      add('invalid_record', row, record, 'Record is not an object; quarantined.'); continue;
    }
    if (!SERVICES.includes(record.service)) {
      add('ambiguous_service', row, record, 'Unrecognized service identity; quarantined without case normalization or reassignment.'); continue;
    }
    if (!validDate(record.date) || typeof record.region !== 'string' || !record.region.trim()
      || !Number.isSafeInteger(record.requests) || record.requests < 0
      || !Number.isSafeInteger(record.errors) || record.errors < 0 || record.errors > record.requests) {
      add('invalid_record', row, record, 'Invalid date, region, request count or error count; quarantined. Counts must be nonnegative safe integers and errors cannot exceed requests.'); continue;
    }
    candidates.push({ row, record });
  }
  // A daily regional observation is the source grain. Conflicting observations cannot be safely summed.
  const groups = Map.groupBy(candidates, ({ record: r }) => JSON.stringify([r.date, r.service, r.region]));
  const records = [];
  for (const group of groups.values()) {
    if (group.length > 1) {
      for (const { row, record } of group) add('conflicting_record', row, record, 'Different records share a date, service and region; all conflicting observations quarantined pending a source correction.');
      continue;
    }
    const { row, record: r } = group[0];
    let latency = r.p95_ms;
    if (latency == null) { latency = null; add('missing_latency', row, r, 'Missing latency preserved as null; other fields retained and latency averages omit this measurement.'); }
    else if (!finite(latency) || latency < 0) { latency = null; add('invalid_latency', row, r, 'Invalid latency replaced with null; other fields retained.'); }
    let cost = r.cost_usd;
    let costStatus = 'known';
    if (!finite(cost) || !Number.isSafeInteger(Math.round(cost * 100))) {
      cost = null; costStatus = 'invalid'; add('invalid_cost', row, r, 'Missing or invalid cost excluded from known spend; other fields retained.');
    } else if (cost < 0) {
      cost = null; costStatus = 'unverified_adjustment'; add('negative_cost', row, r, `Unverified billing adjustment (${r.cost_usd} USD) excluded from known operational spend; no sign conversion.`);
    }
    records.push({ date: r.date, service: r.service, region: r.region, requests: r.requests, errors: r.errors, p95_ms: latency, cost_usd: cost, cost_status: costStatus });
  }
  const validDates = raw.filter(r => validDate(r?.date)).map(r => r.date).sort();
  const dateRange = { start: validDates[0] ?? null, end: validDates.at(-1) ?? null };
  if (dateRange.start && daysBetween(dateRange.start, dateRange.end) > 3660) throw new Error('Dataset date span exceeds the supported 10-year limit.');
  if (validDates.length && raw.some((r, i) => i > 0 && validDate(r?.date) && validDate(raw[i - 1]?.date) && r.date < raw[i - 1].date)) {
    add('unsorted', null, null, 'Source records were out of chronological order; retained records sorted by date, service and region.');
  }
  records.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  const present = new Set(records.map(r => `${r.date}/${r.service}`));
  const missing = calendarDays(dateRange.start, dateRange.end).flatMap(date => SERVICES.filter(service => !present.has(`${date}/${service}`)).map(service => ({ date, service })));
  for (const item of missing) add('missing_service_day', null, item, 'No retained observation for this expected service and date; coverage is incomplete. No values imputed.');
  const count = type => issues.filter(issue => issue.type === type).length;
  const summary = {
    rawRecords: raw.length, retainedRecords: records.length, excludedRecords: raw.length - records.length,
    duplicates: count('duplicate'), missingLatency: count('missing_latency'), invalidLatency: count('invalid_latency'),
    negativeCosts: count('negative_cost'), invalidCosts: count('invalid_cost'), excludedCosts: count('negative_cost') + count('invalid_cost'),
    ambiguousRecords: count('ambiguous_service'), invalidRecords: count('invalid_record'), conflictingRecords: count('conflicting_record'),
    missingServiceDays: missing.length, reordered: count('unsorted') > 0, issueCount: issues.length,
  };
  const catalog = SERVICES.map(service => ({ service, regions: [...new Set(records.filter(r => r.service === service).map(r => r.region))].sort() }));
  return { records, dateRange, catalog, quality: { scope: 'entire_source_dataset', summary, issues } };
}

export async function loadData(path = new URL('../../data/service-usage.json', import.meta.url)) {
  return cleanData(JSON.parse(await readFile(path, 'utf8')));
}

export function filterRecords(records, filters = {}) {
  const search = (filters.search ?? '').toLowerCase();
  return records.filter(r => (!filters.service || r.service === filters.service)
    && (!filters.startDate || r.date >= filters.startDate) && (!filters.endDate || r.date <= filters.endDate)
    && (!search || r.service.toLowerCase().includes(search) || r.region.toLowerCase().includes(search)));
}

export function aggregate(records) {
  const requests = records.reduce((sum, r) => sum + r.requests, 0);
  const errors = records.reduce((sum, r) => sum + r.errors, 0);
  const knownCosts = records.filter(r => r.cost_usd !== null);
  const dailyLatencies = [...Map.groupBy(records, r => r.date).values()].map(rows => mean(rows.map(r => r.p95_ms).filter(value => value !== null))).filter(value => value !== null);
  return {
    requests, errors, errorRate: requests > 0 ? errors / requests * 100 : null,
    knownSpend: knownCosts.length ? knownCosts.reduce((sum, r) => sum + Math.round(r.cost_usd * 100), 0) / 100 : null,
    excludedCosts: records.length - knownCosts.length, costRecords: knownCosts.length,
    averageDailyP95: mean(dailyLatencies), latencyDays: dailyLatencies.length,
    observedDays: new Set(records.map(r => r.date)).size,
    trafficDays: new Set(records.filter(r => r.requests > 0).map(r => r.date)).size,
    recordCount: records.length,
  };
}

export function comparePeriods(records, start, end, services) {
  const current = end ? { start: shiftDate(end, -6), end } : null;
  const previous = end ? { start: shiftDate(end, -13), end: shiftDate(end, -7) } : null;
  const thresholds = { minimumDays: 6, errorRelativeIncreasePercent: 50, errorPercentagePointIncrease: 0.5, latencyIncreasePercent: 30 };
  if (!start || !end || daysBetween(start, end) < 14) return { status: 'insufficient_range', current, previous, thresholds, alerts: [], assessments: [] };
  const assessments = services.map(service => {
    const rows = records.filter(r => r.service === service);
    const before = aggregate(filterRecords(rows, { startDate: previous.start, endDate: previous.end }));
    const after = aggregate(filterRecords(rows, { startDate: current.start, endDate: current.end }));
    const errorEligible = before.trafficDays >= 6 && after.trafficDays >= 6;
    const latencyEligible = before.latencyDays >= 6 && after.latencyDays >= 6 && before.averageDailyP95 > 0;
    const errorPointChange = before.errorRate !== null && after.errorRate !== null ? after.errorRate - before.errorRate : null;
    const errorRelativeChange = before.errorRate > 0 && after.errorRate !== null ? (after.errorRate / before.errorRate - 1) * 100 : null;
    const latencyChange = before.averageDailyP95 > 0 && after.averageDailyP95 !== null ? (after.averageDailyP95 / before.averageDailyP95 - 1) * 100 : null;
    const errorAlert = errorEligible && errorPointChange >= 0.5 && (before.errorRate === 0 || errorRelativeChange >= 50);
    const latencyAlert = latencyEligible && latencyChange >= 30;
    return { service, before, after, errorEligible, latencyEligible, errorPointChange, errorRelativeChange, latencyChange, errorAlert, latencyAlert, attention: errorAlert || latencyAlert };
  });
  const alerts = assessments.filter(a => a.attention).map(a => ({ ...a, severity: a.errorAlert && a.latencyAlert ? 'high' : 'warning', investigation: 'Review deployments and traffic changes in the comparison window. Inspect error logs, slow dependencies and resource saturation.' }));
  return { status: !records.length ? 'no_matches' : assessments.some(a => a.errorEligible || a.latencyEligible) ? 'evaluated' : 'insufficient_coverage', current, previous, thresholds, alerts, assessments };
}

export function dashboard(data, filters = {}) {
  const start = filters.startDate || data.dateRange.start;
  const end = filters.endDate || data.dateRange.end;
  const records = filterRecords(data.records, { ...filters, startDate: start, endDate: end });
  const search = (filters.search ?? '').toLowerCase();
  const expectedServices = data.catalog.filter(item => (!filters.service || item.service === filters.service)
    && (!search || item.service.toLowerCase().includes(search) || item.regions.some(region => region.toLowerCase().includes(search)))).map(item => item.service);
  const days = calendarDays(start, end);
  const comparison = comparePeriods(records, start, end, expectedServices);
  const dailyGroups = Map.groupBy(records, r => r.date);
  const daily = days.map(date => {
    const rows = dailyGroups.get(date) ?? [];
    const totals = aggregate(rows);
    return { date, ...totals, requests: rows.length ? totals.requests : null, errors: rows.length ? totals.errors : null, observedServices: new Set(rows.map(r => r.service)).size, expectedServices: expectedServices.length };
  });
  const perService = [...Map.groupBy(records, r => r.service)].map(([service, rows]) => ({
    service, regions: [...new Set(rows.map(r => r.region))].sort(), ...aggregate(rows),
    attention: comparison.alerts.some(a => a.service === service),
    comparisonEligible: comparison.assessments.some(a => a.service === service && (a.errorEligible || a.latencyEligible)),
  })).sort((a, b) => b.requests - a.requests);
  const observedServiceDays = new Set(records.map(r => `${r.date}/${r.service}`)).size;
  const expectedServiceDays = days.length * expectedServices.length;
  return {
    scope: { start, end, service: filters.service ?? null, search: filters.search ?? '' },
    totals: aggregate(records), daily, services: perService, comparison,
    coverage: { observedServiceDays, expectedServiceDays, missingServiceDays: expectedServiceDays - observedServiceDays, percent: expectedServiceDays ? observedServiceDays / expectedServiceDays * 100 : null, expectedServices: expectedServices.length, days: days.length, retainedRecords: records.length, missingLatency: records.filter(r => r.p95_ms === null).length, excludedCosts: records.filter(r => r.cost_usd === null).length },
  };
}
