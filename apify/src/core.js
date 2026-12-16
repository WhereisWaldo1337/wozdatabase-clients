// Pure logic of the Actor, kept apart from the Apify SDK so it can be tested without the platform.

const PC = /^([1-9][0-9]{3})\s*([A-Za-z]{2})$/;

/** "2803WG 159", "2803 wg 159A", "2803WG 159-2", "2803WG,159,A,2" -> {postcode, huisnummer, huisletter, toevoeging} or null. */
export function parseAddress(s) {
  if (s && typeof s === 'object') {
    const pc = normPostcode(s.postcode), nr = parseInt(s.huisnummer, 10);
    return pc && nr > 0 ? { postcode: pc, huisnummer: nr, huisletter: clean(s.huisletter, 1), toevoeging: clean(s.toevoeging, 4) } : null;
  }
  const t = String(s || '').trim().replace(/[,;]+/g, ' ').replace(/\s+/g, ' ');
  const m = t.match(/^([1-9][0-9]{3})\s?([A-Za-z]{2})\s+([0-9]{1,5})(?:\s*([A-Za-z])(?![A-Za-z0-9]))?(?:\s*[- ]\s*([A-Za-z0-9]{1,4}))?$/);
  if (!m) return null;
  return { postcode: `${m[1]}${m[2].toUpperCase()}`, huisnummer: Number(m[3]), huisletter: m[4] ? m[4].toUpperCase() : null, toevoeging: m[5] ? m[5].toUpperCase() : null };
}

export function normPostcode(s) {
  const m = String(s || '').trim().match(PC);
  return m ? `${m[1]}${m[2].toUpperCase()}` : null;
}

const clean = (v, max) => { const x = String(v ?? '').trim().toUpperCase(); return x && x.length <= max ? x : null; };

/** One API address object -> one flat dataset row. */
export function toRow(a, input, includeHistory = true) {
  const act = a.woz?.actueel || null;
  const row = {
    input, found: true,
    postcode: a.postcode, huisnummer: a.huisnummer, huisletter: a.huisletter, toevoeging: a.toevoeging,
    straat: a.straat, woonplaats: a.woonplaats, gemeentecode: a.gemeentecode,
    woz_waarde: act ? act.waarde : null, woz_peildatum: act ? act.peildatum : null,
    bouwjaar: a.bouwjaar, oppervlakte_m2: a.oppervlakte_m2, gebruiksdoel: a.gebruiksdoel,
    woz_objectnummer: a.woz_objectnummer, bag_verblijfsobject_id: a.bag_verblijfsobject_id,
  };
  if (includeHistory) row.woz_historie = a.woz?.historie || [];
  return row;
}

/**
 * Runs all lookups. `api(path)` returns {status, body}; `pushPaid(rows)` stores rows that are charged
 * per row and returns {stop:boolean} when the user's budget is used up; `pushFree(row)` stores rows
 * that cost nothing (not found / invalid input); `canAfford()` returns how many paid rows still fit.
 */
export async function run({ addresses = [], postcodes = [], includeHistory = true }, { api, pushPaid, pushFree, canAfford, log = () => {}, stats: into = {} }) {
  // Counters live in the caller's object, so they survive a run that throws halfway.
  const stats = Object.assign(into, { paid: 0, fetched: 0, notFound: 0, invalid: 0, stoppedByBudget: false });
  const jobs = [
    ...addresses.map(a => ({ kind: 'adres', raw: a, q: parseAddress(a) })),
    ...postcodes.map(p => ({ kind: 'postcode', raw: p, q: normPostcode(p) })),
  ];
  for (const job of jobs) {
    const input = typeof job.raw === 'string' ? job.raw : JSON.stringify(job.raw);
    if (!job.q) { stats.invalid++; await pushFree({ input, found: false, error: 'invalid_input' }); continue; }
    if (canAfford() < 1) { stats.stoppedByBudget = true; log('Budget limit reached, stopping.'); break; }
    const path = job.kind === 'adres'
      ? '/v1/adres?' + new URLSearchParams(Object.entries(job.q).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, String(v)]))
      : `/v1/postcode/${job.q}`;
    const { status, body } = await api(path);
    if (status === 404) { stats.notFound++; await pushFree({ input, found: false, error: 'not_found' }); continue; }
    if (status === 400) { stats.invalid++; await pushFree({ input, found: false, error: 'invalid_input', message: body?.error?.message }); continue; }
    if (status !== 200) throw new Error(`WOZ API answered ${status} ${body?.error?.code || ''}: ${body?.error?.message || ''}`);
    const rows = (body.resultaten || []).map(a => toRow(a, input, includeHistory));
    stats.fetched += Number.isInteger(body.credits_gebruikt) ? body.credits_gebruikt : rows.length;
    const res = await pushPaid(rows);
    stats.paid += res.charged ?? rows.length;
    if (res.stop) { stats.stoppedByBudget = true; log('Budget limit reached, stopping.'); break; }
  }
  return stats;
}
