export declare const VERSION: string;

export interface WozWaarde { peildatum: string; waarde: number }

export interface Adres {
  postcode: string;
  huisnummer: number;
  huisletter: string | null;
  toevoeging: string | null;
  straat: string | null;
  woonplaats: string | null;
  gemeentecode: string | null;
  bag_verblijfsobject_id: string | null;
  woz_objectnummer: string | null;
  woz: { actueel: WozWaarde | null; historie: WozWaarde[] };
  gebruiksdoel: string | null;
  oppervlakte_m2: number | null;
  perceeloppervlakte_m2: number | null;
  bouwjaar: number | null;
  energielabel: { klasse: string; registratiedatum: string | null; geldig_tot: string | null } | null;
}

export interface AdresAntwoord { resultaten: Adres[]; credits_gebruikt: number }
export interface PostcodeAntwoord extends AdresAntwoord { postcode: string; adressen: number; afgekapt: boolean }
export interface Saldo { credits: number; gratis_deze_maand: number }

export declare class WozError extends Error {
  status: number;
  code: string;
}

export interface WozClientOptions {
  baseUrl?: string;
  timeout?: number;
  retries?: number;
  fetch?: typeof fetch;
}

export declare class WozClient {
  constructor(apiKey?: string, options?: WozClientOptions);
  creditsRemaining: number | null;
  freeRemaining: number | null;
  adres(postcode: string, huisnummer: number, opts?: { huisletter?: string; toevoeging?: string }): Promise<AdresAntwoord>;
  postcode(postcode: string): Promise<PostcodeAntwoord>;
  account(): Promise<Saldo>;
  wozWaarde(postcode: string, huisnummer: number, opts?: { huisletter?: string; toevoeging?: string }): Promise<number | null>;
}
