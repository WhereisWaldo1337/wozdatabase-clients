// Node/JavaScript client for the wozdatabase.com WOZ API. No dependencies (uses global fetch, Node 18+).
//
//   import { WozClient } from 'wozdatabase';
//   const woz = new WozClient(process.env.WOZDATABASE_API_KEY);
//   const r = await woz.adres('2803WG', 159);
//   console.log(r.resultaten[0].woz.actueel);

export const VERSION = '1.0.0';

export class WozError extends Error {
  constructor(status, code, message) {
    super(`${status} ${code}: ${message}`);
    this.name = 'WozError';
    this.status = status;
    this.code = code;
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class WozClient {
  constructor(apiKey = globalThis.process?.env?.WOZDATABASE_API_KEY, { baseUrl = 'https://wozdatabase.com', timeout = 30000, retries = 3, fetch: f } = {}) {
    if (!apiKey) throw new Error('No API key: pass one or set WOZDATABASE_API_KEY');
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeout = timeout;
    this.retries = retries;
    this.fetch = f || globalThis.fetch;
    this.creditsRemaining = null;
    this.freeRemaining = null;
  }

  async #get(path, params) {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetch(url, {
        headers: { 'X-API-Key': this.apiKey, Accept: 'application/json', 'User-Agent': `wozdatabase-node/${VERSION}` },
        signal: AbortSignal.timeout(this.timeout),
      });
      const c = res.headers.get('x-credits-remaining'), f = res.headers.get('x-free-remaining');
      if (c !== null) this.creditsRemaining = Number(c);
      if (f !== null) this.freeRemaining = Number(f);
      const body = await res.json().catch(() => ({}));
      if (res.ok) return body;
      if ([429, 500, 502, 503, 504].includes(res.status) && attempt < this.retries) { await sleep(Math.min(30000, 1000 * 2 ** attempt)); continue; }
      throw new WozError(res.status, body?.error?.code || 'http_error', body?.error?.message || res.statusText);
    }
  }

  /** One address. 1 credit per address returned; not found throws WozError(404) and costs nothing. */
  adres(postcode, huisnummer, { huisletter, toevoeging } = {}) {
    return this.#get('/v1/adres', { postcode, huisnummer, huisletter, toevoeging });
  }

  /** Every address in a postcode (max. 500). 1 credit per address returned. */
  postcode(postcode) {
    return this.#get('/v1/postcode/' + encodeURIComponent(String(postcode).replace(/\s+/g, '').toUpperCase()));
  }

  /** Balance. Free. */
  account() {
    return this.#get('/v1/account');
  }

  /** Shortcut: the latest WOZ value in euros, or null if the address is not found. */
  async wozWaarde(postcode, huisnummer, opts) {
    try {
      const r = await this.adres(postcode, huisnummer, opts);
      return r.resultaten?.[0]?.woz?.actueel?.waarde ?? null;
    } catch (e) {
      if (e instanceof WozError && e.status === 404) return null;
      throw e;
    }
  }
}
