# wozdatabase (Node / JavaScript)

Client for the [WOZ API of wozdatabase.com](https://wozdatabase.com): the WOZ value and WOZ history
(2014-2025) of any Dutch address or postcode. No dependencies, Node 18+, TypeScript types included.

```
npm install wozdatabase
```

```js
import { WozClient, WozError } from 'wozdatabase';

const woz = new WozClient('wozdb_...');   // or set WOZDATABASE_API_KEY
await woz.wozWaarde('2803WG', 159);       // latest WOZ value in euros, or null
await woz.adres('2803WG', 159, { toevoeging: '2' });
await woz.postcode('2803WG');             // every address in the postcode (max. 500)
await woz.account();                      // balance (free)
woz.creditsRemaining;                     // updated after every call
```

Errors throw `WozError` with `.status` and `.code`. Keep the key on the server: never ship it to a
browser. 200 free lookups a month, then from € 5.99 per 1,000 addresses:
[pricing](https://wozdatabase.com/prijzen) · [docs](https://wozdatabase.com/docs) ·
[source](https://github.com/WhereisWaldo1337/wozdatabase-clients). MIT licence.
