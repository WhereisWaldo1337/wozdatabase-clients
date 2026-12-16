// Tests against a local fake of the API (no network, no credits): node --test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WozClient, WozError } from '../index.js';

const ADDR = { postcode: '2803WG', huisnummer: 159, woz: { actueel: { peildatum: '2025-01-01', waarde: 271000 }, historie: [] } };
let srv, base, calls = [], fail = 0;

before(async () => {
  srv = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    calls.push({ path: u.pathname, q: Object.fromEntries(u.searchParams), key: req.headers['x-api-key'] });
    const send = (s, b) => { res.writeHead(s, { 'content-type': 'application/json', 'x-credits-remaining': '41', 'x-free-remaining': '0' }); res.end(JSON.stringify(b)); };
    if (req.headers['x-api-key'] !== 'wozdb_test') return send(401, { error: { code: 'unauthorized', message: 'Geen geldige sleutel' } });
    if (u.pathname === '/v1/adres') {
      if (fail > 0) { fail--; return send(503, { error: { code: 'internal', message: 'even weg' } }); }
      if (u.searchParams.get('huisnummer') === '404') return send(404, { error: { code: 'not_found', message: 'Niet gevonden' } });
      return send(200, { resultaten: [ADDR], credits_gebruikt: 1 });
    }
    if (u.pathname.startsWith('/v1/postcode/')) return send(200, { postcode: '2803WG', adressen: 1, afgekapt: false, resultaten: [ADDR], credits_gebruikt: 1 });
    if (u.pathname === '/v1/account') return send(200, { credits: 41, gratis_deze_maand: 0 });
    send(404, {});
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => srv.close());

test('adres sends key and params, skips empty ones, reads balance headers', async () => {
  const c = new WozClient('wozdb_test', { baseUrl: base, retries: 0 });
  const r = await c.adres('2803WG', 159, { toevoeging: '2' });
  assert.equal(r.resultaten[0].woz.actueel.waarde, 271000);
  const last = calls.at(-1);
  assert.deepEqual([last.path, last.q.toevoeging, last.key, 'huisletter' in last.q], ['/v1/adres', '2', 'wozdb_test', false]);
  assert.equal(c.creditsRemaining, 41);
});

test('wozWaarde returns null when not found', async () => {
  const c = new WozClient('wozdb_test', { baseUrl: base, retries: 0 });
  assert.equal(await c.wozWaarde('2803WG', 159), 271000);
  assert.equal(await c.wozWaarde('2803WG', 404), null);
});

test('postcode is normalised', async () => {
  await new WozClient('wozdb_test', { baseUrl: base }).postcode('2803 wg');
  assert.equal(calls.at(-1).path, '/v1/postcode/2803WG');
});

test('errors carry status and code', async () => {
  await assert.rejects(new WozClient('nope', { baseUrl: base, retries: 0 }).account(), e => e instanceof WozError && e.status === 401 && e.code === 'unauthorized');
});

test('retries a 503', async () => {
  fail = 1;
  const r = await new WozClient('wozdb_test', { baseUrl: base, retries: 1 }).adres('2803WG', 159);
  assert.equal(r.credits_gebruikt, 1);
});

test('no key throws', () => {
  const k = process.env.WOZDATABASE_API_KEY; delete process.env.WOZDATABASE_API_KEY;
  assert.throws(() => new WozClient());
  if (k) process.env.WOZDATABASE_API_KEY = k;
});
