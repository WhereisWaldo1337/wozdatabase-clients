# WOZ Value API Netherlands (WOZ-waarde + WOZ history 2014-2025)

Get the **WOZ value** (WOZ-waarde) of any Dutch address, with the **full WOZ history since 2014**, plus
**build year, floor area and use** from the national building register (BAG). Look up single addresses
or **every address in a postcode** at once.

- **Instant:** no browser, no scraping. The data is pre-built, so a lookup takes milliseconds.
- **Pay per address returned.** Addresses that are not found and invalid input are free.
- **History included:** every WOZ value per valuation date (peildatum) since 2014, at no extra cost.
- **Whole postcodes:** up to 500 addresses per postcode in one go.
- Covers about 7.1 million addresses in all 342 Dutch municipalities.

## What is a WOZ value?

WOZ (Waardering Onroerende Zaken) is the official valuation every Dutch municipality sets for each
property once a year, as of 1 January. It is used for property tax and income tax, and it is the most
widely used public indicator of what a home is worth.

## Input

| Field | Example | |
|---|---|---|
| `addresses` | `["2803WG 159", "1012 AB 5A", "3511AB 12-2"]` | postcode + house number, optional letter/addition |
| `postcodes` | `["2803WG"]` | every address in the postcode (max. 500) |
| `includeHistory` | `true` | add all WOZ values since 2014 (free) |

## Output (one row per address)

```json
{
  "input": "2803WG 159",
  "found": true,
  "postcode": "2803WG", "huisnummer": 159, "huisletter": null, "toevoeging": null,
  "straat": "Acaciaplein", "woonplaats": "Gouda", "gemeentecode": "0513",
  "woz_waarde": 271000, "woz_peildatum": "2025-01-01",
  "bouwjaar": 1965, "oppervlakte_m2": 64, "gebruiksdoel": "woonfunctie",
  "woz_objectnummer": "051300000191", "bag_verblijfsobject_id": "0513010013056092",
  "woz_historie": [ { "peildatum": "2014-01-01", "waarde": 118000 }, "..." ]
}
```

Addresses that are not found come back as `{"input": "...", "found": false, "error": "not_found"}` and
are not charged. Field names are Dutch: `woz_waarde` = WOZ value in euros, `peildatum` = valuation date,
`bouwjaar` = build year, `oppervlakte_m2` = floor area, `gebruiksdoel` = use.

## Use cases

- Enrich a CRM or spreadsheet of Dutch addresses with property values
- Real-estate, mortgage and insurance analytics
- Checking homes against a WOZ limit for subsidy schemes
- Neighbourhood research per postcode

## Want to call it directly?

The same data is available as a REST API with a free tier and volume packs on
[wozdatabase.com](https://wozdatabase.com/woz-value-api), with clients for
[Python and Node](https://github.com/WhereisWaldo1337/wozdatabase-clients).

*Not an official government service. The official WOZ value of a property is on its WOZ assessment and
on wozwaardeloket.nl.*
