# wozdatabase: WOZ API clients (Python, Node)

Officiële clients voor de [WOZ API van wozdatabase.com](https://wozdatabase.com): de WOZ-waarde en de
volledige WOZ-historie (2014-2025) van elk Nederlands adres, plus bouwjaar, oppervlakte en gebruiksdoel
uit de BAG. Per adres of voor een hele postcode in één call.

*English below.*

| Taal | Map | Installeren |
|---|---|---|
| Python 3.8+ | [`python/`](python) | `pip install wozdatabase` |
| Node 18+ / JavaScript | [`node/`](node) | `npm install wozdatabase` |
| Apify (no code) | [`apify/`](apify) | WOZ Value API Actor in the Apify Store |

Beide clients hebben geen afhankelijkheden.

## Snel starten

1. Maak een gratis account op [wozdatabase.com](https://wozdatabase.com/aanmelden) en een API-sleutel.
   De eerste 200 opvragingen per maand zijn gratis; daarna vanaf € 5,99 per 1.000 adressen
   ([prijzen](https://wozdatabase.com/prijzen)).
2. Zet de sleutel in de omgevingsvariabele `WOZDATABASE_API_KEY`.

```python
from wozdatabase import Client

woz = Client()                                   # leest WOZDATABASE_API_KEY
print(woz.woz_waarde("2803WG", 159))             # 271000
adres = woz.adres("2803WG", 159)["resultaten"][0]
for jaar in adres["woz"]["historie"]:
    print(jaar["peildatum"], jaar["waarde"])
```

```js
import { WozClient } from 'wozdatabase';

const woz = new WozClient();                     // leest WOZDATABASE_API_KEY
console.log(await woz.wozWaarde('2803WG', 159)); // 271000
const { resultaten } = await woz.postcode('2803WG');
```

Een hele CSV-lijst aanvullen met de WOZ-waarde: zie [`examples/csv_aanvullen.py`](examples/csv_aanvullen.py).

## Kosten en fouten

- Eén credit per gevonden adres; niet gevonden kost niets (Python: `WozError` met `status == 404`,
  of `None` via `woz_waarde`).
- Bij te weinig saldo komt er een 402 en wordt niets afgeschreven.
- Na elke call staan `credits_remaining` / `creditsRemaining` op de client.
- 429 en 5xx worden automatisch een paar keer opnieuw geprobeerd.

Documentatie van de API: [wozdatabase.com/docs](https://wozdatabase.com/docs) ·
[openapi.json](https://wozdatabase.com/openapi.json)

---

## English

Clients for the [wozdatabase.com WOZ API](https://wozdatabase.com/woz-value-api): the WOZ value (the
official yearly municipal property valuation in the Netherlands) and its full history since 2014 for any
Dutch address, plus build year, floor area and use. One address or a whole postcode per call.
200 free lookups a month, then from € 5.99 per 1,000 addresses. Field names in the responses are Dutch
(`woz.actueel.waarde` = latest value in euros, `peildatum` = valuation date).

## Licence

MIT. The clients are free to use; the API itself has its own
[terms](https://wozdatabase.com/voorwaarden).
