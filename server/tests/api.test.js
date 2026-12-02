import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../app.js';
import { loadData } from '../services/data.js';

let server;
let base;
before(async () => {
  server = createApp(await loadData()).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));

test('all five API endpoints respond with expected JSON', async () => {
  for (const [endpoint, check] of [
    ['health', body => assert.equal(body.status, 'ok')],
    ['services', body => { assert.equal(body.services.length, 8); assert.deepEqual(body.dateRange, { start: '2026-10-01', end: '2026-10-30' }); }],
    ['usage', body => assert.equal(body.records.length, 239)],
    ['dashboard', body => assert.equal(body.totals.requests, 44_229_319)],
    ['data-quality', body => assert.equal(body.summary.excludedRecords, 2)],
  ]) {
    const response = await fetch(`${base}/api/${endpoint}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /json/);
    check(await response.json());
  }
});

test('usage and dashboard apply combined service, date and search filters', async () => {
  const query = 'service=search&startDate=2026-10-24&endDate=2026-10-30&search=SOUTHEAST';
  const usage = await (await fetch(`${base}/api/usage?${query}`)).json();
  const data = await (await fetch(`${base}/api/dashboard?${query}`)).json();
  assert.equal(usage.records.length, 7);
  assert.ok(usage.records.every(r => r.service === 'search' && r.date >= '2026-10-24' && r.date <= '2026-10-30'));
  assert.equal(data.totals.requests, usage.records.reduce((sum, r) => sum + r.requests, 0));
  assert.equal(data.services.length, 1);
  assert.equal(data.comparison.status, 'insufficient_range');
});

test('invalid queries return meaningful HTTP 400 responses on both filtered endpoints', async () => {
  const queries = ['service=Payments-API', 'startDate=2026-02-30', 'startDate=2026-10-30&endDate=2026-10-01', 'startDate=', 'startDate=2026-10-01&startDate=2026-10-02', 'search[x]=y', 'unexpected=true', `search=${'a'.repeat(101)}`, 'startDate=2000-01-01&endDate=2026-10-30'];
  for (const route of ['usage', 'dashboard']) for (const query of queries) {
    const response = await fetch(`${base}/api/${route}?${query}`);
    assert.equal(response.status, 400, `${route}?${query}`);
    const body = await response.json();
    assert.equal(body.error.code, 'INVALID_QUERY');
    assert.ok(body.error.message.length > 5);
  }
});

test('unmatched search and dates return safe empty data, unknown endpoint returns JSON 404', async () => {
  for (const query of ['search=does-not-exist', 'startDate=2026-11-01&endDate=2026-11-14']) {
    const response = await fetch(`${base}/api/dashboard?${query}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.totals.recordCount, 0);
    assert.equal(body.totals.errorRate, null);
    assert.equal(body.totals.knownSpend, null);
    assert.equal(body.comparison.alerts.length, 0);
  }
  const response = await fetch(`${base}/api/not-found`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});
