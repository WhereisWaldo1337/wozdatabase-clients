// Apify Actor entry point. Billing: pay per event "address-result" (one per address returned),
// configured in the Apify Console. The wozdatabase key is the Actor's secret env var WOZDATABASE_API_KEY.
import { Actor, log } from 'apify';
import { run } from './core.js';

const EVENT = 'address-result';
const BASE = process.env.WOZDATABASE_BASE_URL || 'https://wozdatabase.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

await Actor.init();
try {
  const input = (await Actor.getInput()) || {};
  const key = process.env.WOZDATABASE_API_KEY;
  if (!key) throw new Error('WOZDATABASE_API_KEY is not configured for this Actor.');
  const charging = Actor.getChargingManager();

  async function api(path) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(BASE + path, { headers: { 'X-API-Key': key, 'User-Agent': 'wozdatabase-apify/1.0' }, signal: AbortSignal.timeout(30000) });
      const body = await res.json().catch(() => ({}));
      if ((res.status === 429 || res.status >= 500) && attempt < 4) { await sleep(1000 * 2 ** attempt); continue; }
      return { status: res.status, body };
    }
  }

  const stats = await run({
    addresses: input.addresses || [],
    postcodes: input.postcodes || [],
    includeHistory: input.includeHistory !== false,
  }, {
    api,
    canAfford: () => charging.calculateMaxEventChargeCountWithinLimit(EVENT),
    pushPaid: async rows => {
      if (!rows.length) return { charged: 0, stop: false };
      const r = await Actor.pushData(rows, EVENT);
      // Without pay-per-event pricing (local runs) nothing is charged and every row is stored.
      const ppe = charging.getPricingInfo().isPayPerEvent;
      return { charged: ppe ? r.chargedCount : rows.length, stop: ppe && r.eventChargeLimitReached };
    },
    pushFree: row => Actor.pushData(row),
    log: m => log.info(m),
  });
  log.info(`Done: ${stats.paid} addresses returned, ${stats.notFound} not found, ${stats.invalid} invalid inputs${stats.stoppedByBudget ? ', stopped at the budget limit' : ''}.`);
  await Actor.setValue('STATS', stats);
} catch (e) {
  log.exception(e, 'Run failed');
  await Actor.fail(String(e.message || e));
}
await Actor.exit();
