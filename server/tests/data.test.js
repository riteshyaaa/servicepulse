import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, cleanData, comparePeriods, dashboard, filterRecords, loadData, shiftDate, validDate } from '../services/data.js';

const record = (patch = {}) => ({ date: '2026-10-01', service: 'search', region: 'ap-southeast-1', requests: 100, errors: 1, p95_ms: 100, cost_usd: 10, ...patch });
const fixture = rows => cleanData(rows).records;

test('exact duplicates are removed regardless of JSON key order, without mutating source', () => {
  const a = record();
  const raw = [a, { ...a }, Object.fromEntries(Object.entries(a).reverse())];
  const snapshot = structuredClone(raw);
  const result = cleanData(raw);
  assert.equal(result.records.length, 1);
  assert.equal(result.quality.summary.duplicates, 2);
  assert.equal(result.quality.summary.excludedRecords, 2);
  assert.deepEqual(raw, snapshot);
});

test('null latency is omitted from averages while the remaining fields are retained', () => {
  const rows = fixture([record({ p95_ms: null }), record({ date: '2026-10-02', p95_ms: 200 })]);
  assert.equal(rows[0].p95_ms, null);
  assert.equal(aggregate(rows).averageDailyP95, 200);
  assert.equal(aggregate(rows).requests, 200);
  assert.equal(aggregate(rows).knownSpend, 20);
});

test('weighted error rate uses total errors / total requests rather than mean percentages', () => {
  const rows = fixture([record({ requests: 10, errors: 5 }), record({ date: '2026-10-02', requests: 990, errors: 5 })]);
  assert.equal(aggregate(rows).errorRate, 1);
});

test('negative costs become unknown spend without dropping traffic or flipping signs', () => {
  const data = cleanData([record({ cost_usd: -130.28 }), record({ date: '2026-10-02', cost_usd: 10.12 })]);
  assert.equal(aggregate(data.records).knownSpend, 10.12);
  assert.equal(aggregate(data.records).requests, 200);
  assert.equal(data.records[0].cost_usd, null);
  assert.equal(data.records[0].cost_status, 'unverified_adjustment');
  assert.equal(data.quality.summary.negativeCosts, 1);
  assert.equal(aggregate([data.records[0]]).knownSpend, null);
});

test('ambiguous service identities are quarantined, not normalized or reassigned', () => {
  const data = cleanData([record({ service: 'Payments-API' }), record({ service: 'payments-api' })]);
  assert.equal(data.records.length, 1);
  assert.equal(data.records[0].service, 'payments-api');
  assert.equal(data.quality.summary.ambiguousRecords, 1);
});

test('service, inclusive date and case-insensitive region/name filters compose', () => {
  const rows = fixture([record(), record({ date: '2026-10-02' }), record({ date: '2026-10-02', service: 'auth-api', region: 'ap-south-1' })]);
  assert.equal(filterRecords(rows, { service: 'search', startDate: '2026-10-02', endDate: '2026-10-02', search: 'SOUTHEAST' }).length, 1);
  assert.equal(filterRecords(rows, { search: 'AUTH' })[0].service, 'auth-api');
  assert.equal(filterRecords(rows, { service: 'search', search: 'eu-west' }).length, 0);
});

test('deterioration is detected dynamically for any service', () => {
  const rows = fixture(Array.from({ length: 14 }, (_, i) => record({ service: 'ledger', date: shiftDate('2026-10-01', i), requests: 1000, errors: i < 7 ? 5 : 20, p95_ms: i < 7 ? 100 : 150 })));
  const comparison = comparePeriods(rows, '2026-10-01', '2026-10-14', ['ledger']);
  assert.equal(comparison.alerts.length, 1);
  assert.equal(comparison.alerts[0].service, 'ledger');
  assert.equal(comparison.alerts[0].errorPointChange, 1.5);
  assert.equal(comparison.alerts[0].latencyChange, 50);
  assert.equal(comparison.alerts[0].severity, 'high');
});

test('weekly comparisons use calendar dates, not the last 14 observations', () => {
  const rows = fixture(Array.from({ length: 14 }, (_, i) => record({ date: shiftDate('2026-10-01', i), errors: i < 7 ? 1 : 5, p95_ms: i < 7 ? 100 : 200 })));
  const short = comparePeriods(rows, '2026-10-02', '2026-10-14', ['search']);
  assert.equal(short.status, 'insufficient_range');
  const stale = comparePeriods(rows, '2026-10-01', '2026-10-30', ['search']);
  assert.equal(stale.status, 'insufficient_coverage');
  assert.equal(stale.alerts.length, 0);
  assert.deepEqual(stale.current, { start: '2026-10-24', end: '2026-10-30' });
});

test('coverage requirements are per metric; sparse latency cannot produce a latency alert', () => {
  const rows = fixture(Array.from({ length: 14 }, (_, i) => record({ date: shiftDate('2026-10-01', i), errors: i < 7 ? 1 : 5, p95_ms: [8, 9].includes(i) ? null : i < 7 ? 100 : 200 })));
  const result = comparePeriods(rows, '2026-10-01', '2026-10-14', ['search']);
  assert.equal(result.alerts[0].errorAlert, true);
  assert.equal(result.alerts[0].latencyAlert, false);
  assert.equal(result.assessments[0].latencyEligible, false);
});

test('empty data, zero requests, zero baseline and all-missing latency stay finite', () => {
  const empty = dashboard(cleanData([]));
  assert.equal(empty.totals.errorRate, null);
  assert.equal(empty.totals.knownSpend, null);
  assert.equal(empty.coverage.percent, null);
  assert.equal(empty.daily.length, 0);
  const zero = aggregate(fixture([record({ requests: 0, errors: 0, p95_ms: null, cost_usd: 0 })]));
  assert.equal(zero.errorRate, null);
  assert.equal(zero.knownSpend, 0);
  assert.equal(zero.averageDailyP95, null);
  const rows = fixture(Array.from({ length: 14 }, (_, i) => record({ date: shiftDate('2026-10-01', i), errors: i < 7 ? 0 : 1, p95_ms: 0 })));
  const result = comparePeriods(rows, '2026-10-01', '2026-10-14', ['search']);
  assert.equal(result.alerts[0].errorAlert, true);
  assert.equal(result.alerts[0].errorRelativeChange, null);
  assert.equal(result.alerts[0].latencyEligible, false);
  assert.ok(!JSON.stringify(result).includes('Infinity'));
});

test('invalid required fields are quarantined, invalid optional metrics preserve traffic', () => {
  const raw = [record({ date: '2026-02-30' }), record({ requests: -1 }), record({ errors: 101 }), record({ requests: '100' }), record({ region: '' }), null,
    record({ p95_ms: -10, cost_usd: '10' })];
  const data = cleanData(raw);
  assert.equal(data.quality.summary.invalidRecords, 6);
  assert.equal(data.records.length, 1);
  assert.equal(data.records[0].p95_ms, null);
  assert.equal(data.records[0].cost_usd, null);
  assert.equal(data.quality.summary.invalidLatency, 1);
  assert.equal(data.quality.summary.invalidCosts, 1);
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2026-02-29'), false);
});

test('nonidentical records with the same daily regional key are quarantined', () => {
  const data = cleanData([record(), record({ requests: 200 })]);
  assert.equal(data.records.length, 0);
  assert.equal(data.quality.summary.conflictingRecords, 2);
});

test('chronological output and service-day gaps are explicit', () => {
  const data = cleanData([record({ date: '2026-10-03' }), record()]);
  assert.equal(data.records[0].date, '2026-10-01');
  assert.equal(data.quality.summary.reordered, true);
  const result = dashboard(data, { service: 'search' });
  assert.equal(result.daily[1].requests, null);
  assert.equal(result.daily[1].errorRate, null);
  assert.equal(result.coverage.observedServiceDays, 2);
  assert.equal(result.coverage.expectedServiceDays, 3);
  assert.equal(result.coverage.missingServiceDays, 1);
});

test('daily latency averages give equal weight to dates, not regional record counts', () => {
  const rows = fixture([record({ p95_ms: 100 }), record({ region: 'eu-west-1', p95_ms: 300 }), record({ date: '2026-10-02', p95_ms: 400 })]);
  assert.equal(aggregate(rows).averageDailyP95, 300);
});

test('supplied dataset regression: cleaning counts, totals, missing day and search warning', async () => {
  const data = await loadData();
  const result = dashboard(data);
  assert.equal(data.quality.summary.rawRecords, 241);
  assert.equal(data.quality.summary.retainedRecords, 239);
  assert.equal(data.quality.summary.excludedRecords, 2);
  assert.equal(data.quality.summary.duplicates, 1);
  assert.equal(data.quality.summary.missingLatency, 2);
  assert.equal(data.quality.summary.negativeCosts, 1);
  assert.equal(data.quality.summary.ambiguousRecords, 1);
  assert.equal(data.quality.summary.missingServiceDays, 1);
  assert.equal(result.totals.requests, 44_229_319);
  assert.equal(result.totals.errors, 167_518);
  assert.equal(result.totals.knownSpend, 16_713.25);
  assert.ok(Math.abs(result.totals.errorRate - 0.37874876617476294) < 1e-12);
  assert.deepEqual(result.comparison.alerts.map(a => a.service), ['search']);
  const alert = result.comparison.alerts[0];
  assert.ok(Math.abs(alert.before.errorRate - 0.8405125164427792) < 1e-12);
  assert.ok(Math.abs(alert.after.errorRate - 2.6950827972703943) < 1e-12);
  assert.equal(alert.before.averageDailyP95, 2316 / 7);
  assert.equal(alert.after.averageDailyP95, 7411 / 7);
  assert.equal(result.coverage.expectedServiceDays, 240);
  assert.equal(result.coverage.observedServiceDays, 239);
  assert.equal(data.quality.issues.find(i => i.type === 'missing_service_day').service, 'web-gateway');
});
