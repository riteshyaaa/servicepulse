// Independent reconciliation: intentionally does not import the application's cleaning or aggregation code.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const raw = JSON.parse(await readFile(new URL('../data/service-usage.json', import.meta.url), 'utf8'));
const allowed = new Set(['auth-api', 'payments-api', 'search', 'notifications', 'reports', 'media-resize', 'web-gateway', 'ledger']);
const unique = [...new Map(raw.map(row => [JSON.stringify(Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)))), row])).values()];
const retained = unique.filter(row => allowed.has(row.service));
assert.equal(retained.length, 239);
for (const row of retained) {
  assert.equal(new Date(row.date).toISOString().slice(0, 10), row.date);
  assert.ok(Number.isSafeInteger(row.requests) && row.requests >= 0);
  assert.ok(Number.isSafeInteger(row.errors) && row.errors >= 0 && row.errors <= row.requests);
  assert.ok(Number.isFinite(row.cost_usd));
  assert.ok(row.p95_ms === null || (Number.isFinite(row.p95_ms) && row.p95_ms >= 0));
}
const cases = [
  { query: '', select: () => true },
  { query: 'service=search', select: row => row.service === 'search' },
  { query: 'startDate=2026-10-10&endDate=2026-10-20', select: row => row.date >= '2026-10-10' && row.date <= '2026-10-20' },
  { query: 'search=ap-south-1', select: row => row.region === 'ap-south-1' },
  { query: 'service=search&startDate=2026-10-24&endDate=2026-10-30', select: row => row.service === 'search' && row.date >= '2026-10-24' },
  { query: 'search=no-such-service', select: () => false },
];
for (const { query, select } of cases) {
  const rows = retained.filter(select);
  const expected = rows.reduce((sum, row) => ({ requests: sum.requests + row.requests, errors: sum.errors + row.errors, cents: sum.cents + (row.cost_usd >= 0 ? Math.round(row.cost_usd * 100) : 0) }), { requests: 0, errors: 0, cents: 0 });
  const response = await fetch(`http://127.0.0.1:3001/api/dashboard?${query}`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.totals.requests, expected.requests);
  assert.equal(data.totals.errors, expected.errors);
  assert.equal(data.totals.knownSpend, rows.some(row => row.cost_usd >= 0) ? expected.cents / 100 : null);
  assert.equal(data.totals.errorRate, expected.requests ? expected.errors / expected.requests * 100 : null);
  console.log(`PASS ${query || 'full dataset'}: ${expected.requests.toLocaleString('en-US')} requests, ${expected.errors.toLocaleString('en-US')} errors, ${data.totals.knownSpend === null ? 'unknown' : '$' + data.totals.knownSpend} spend`);
}
console.log('Independent source-to-API reconciliation passed for all six scopes.');
