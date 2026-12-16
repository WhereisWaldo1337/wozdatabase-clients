import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAddress, normPostcode, run } from '../src/core.js';

test('parseAddress handles the usual spellings', () => {
  assert.deepEqual(parseAddress('2803WG 159'), { postcode: '2803WG', huisnummer: 159, huisletter: null, toevoeging: null });
  assert.deepEqual(parseAddress('2803 wg 159a'), { postcode: '2803WG', huisnummer: 159, huisletter: 'A', toevoeging: null });
  assert.deepEqual(parseAddress('3511AB 12-2'), { postcode: '3511AB', huisnummer: 12, huisletter: null, toevoeging: '2' });
  assert.deepEqual(parseAddress('3511AB 12 bis'), { postcode: '3511AB', huisnummer: 12, huisletter: null, toevoeging: 'BIS' });
  assert.deepEqual(parseAddress('3511AB,12,B'), { postcode: '3511AB', huisnummer: 12, huisletter: 'B', toevoeging: null });
  assert.deepEqual(parseAddress({ postcode: '3511 ab', huisnummer: '7', toevoeging: 'h' }), { postcode: '3511AB', huisnummer: 7, huisletter: null, toevoeging: 'H' });
  assert.equal(parseAddress('Damrak 1, Amsterdam'), null);
  assert.equal(parseAddress('0123AB 1'), null);
  assert.equal(normPostcode('2803 wg'), '2803WG');
});

const A = n => ({ postcode: '2803WG', huisnummer: n, woz: { actueel: { peildatum: '2025-01-01', waarde: 271000 }, historie: [{ peildatum: '2014-01-01', waarde: 1 }] } });

function harness({ budget = Infinity, api }) {
  const paid = [], free = [];
  let left = budget;
  return { paid, free, deps: {
    api,
    canAfford: () => left,
    pushPaid: async rows => { const n = Math.min(rows.length, left); paid.push(...rows.slice(0, n)); left -= n; return { charged: n, stop: left <= 0 }; },
    pushFree: async r => { free.push(r); },
  } };
}

test('charges found addresses, not-found and invalid are free', async () => {
  const h = harness({ api: async p => p.includes('huisnummer=404') ? { status: 404, body: {} } : { status: 200, body: { resultaten: [A(1)] } } });
  const s = await run({ addresses: ['2803WG 1', '2803WG 404', 'nonsense'] }, h.deps);
  assert.deepEqual(s, { paid: 1, fetched: 1, notFound: 1, invalid: 1, stoppedByBudget: false });
  assert.equal(h.paid[0].woz_waarde, 271000);
  assert.deepEqual(h.free.map(r => r.error), ['not_found', 'invalid_input']);
});

test('postcode returns many rows; stops at the budget', async () => {
  let calls = 0;
  const h = harness({ budget: 3, api: async () => { calls++; return { status: 200, body: { resultaten: [A(1), A(2)] } }; } });
  const s = await run({ postcodes: ['2803WG', '2803WH', '2803WJ'] }, h.deps);
  assert.equal(h.paid.length, 3);
  assert.equal(s.stoppedByBudget, true);
  assert.equal(calls, 2, 'no API call once the budget is used up');
});

test('history can be left out; API errors stop the run', async () => {
  const h = harness({ api: async () => ({ status: 200, body: { resultaten: [A(1)] } }) });
  await run({ addresses: ['2803WG 1'], includeHistory: false }, h.deps);
  assert.equal('woz_historie' in h.paid[0], false);
  const h2 = harness({ api: async () => ({ status: 402, body: { error: { code: 'no_credits', message: 'op' } } }) });
  await assert.rejects(run({ addresses: ['2803WG 1'] }, h2.deps), /402 no_credits/);
});

test('counts fetched credits and keeps counters when a call fails halfway', async () => {
  const stats = {};
  let n = 0;
  const api = async () => (++n === 1 ? { status: 200, body: { resultaten: [{ postcode: '2803WG' }, { postcode: '2803WG' }], credits_gebruikt: 2 } } : { status: 500, body: {} });
  await assert.rejects(run({ addresses: ['2803WG 159', '2803WG 160'] }, { api, pushPaid: async r => ({ charged: r.length - 1 }), pushFree: async () => {}, canAfford: () => 99, stats }));
  assert.equal(stats.fetched, 2);
  assert.equal(stats.paid, 1);
});
