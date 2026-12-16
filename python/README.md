# wozdatabase (Python)

Python client for the [WOZ API of wozdatabase.com](https://wozdatabase.com): the WOZ value and WOZ
history (2014-2025) of any Dutch address or postcode. No dependencies.

```
pip install wozdatabase
```

```python
from wozdatabase import Client, WozError, enrich_csv

woz = Client("wozdb_...")          # or set WOZDATABASE_API_KEY
woz.woz_waarde("2803WG", 159)      # latest WOZ value in euros, or None
woz.adres("2803WG", 159, toevoeging="2")
woz.postcode("2803WG")             # every address in the postcode (max. 500)
woz.account()                      # balance (free)
enrich_csv(woz, "in.csv", "out.csv")  # adds woz_waarde + woz_peildatum columns
```

Errors raise `WozError` with `.status` and `.code`. 200 free lookups a month, then from € 5.99 per
1,000 addresses: [pricing](https://wozdatabase.com/prijzen) · [docs](https://wozdatabase.com/docs) ·
[source](https://github.com/WhereisWaldo1337/wozdatabase-clients). MIT licence.
