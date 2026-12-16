"""Vul een CSV met adressen aan met de WOZ-waarde.

    pip install wozdatabase
    set WOZDATABASE_API_KEY=wozdb_...        (Windows)   /  export WOZDATABASE_API_KEY=...  (Mac/Linux)
    python csv_aanvullen.py adressen.csv adressen_met_woz.csv

De CSV heeft minimaal de kolommen postcode en huisnummer (huisletter en toevoeging mogen).
"""
import sys
from wozdatabase import Client, enrich_csv

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    woz = Client()
    resultaat = enrich_csv(woz, sys.argv[1], sys.argv[2])
    print(f"gevonden: {resultaat['found']}, niet gevonden: {resultaat['missing']}, credits over: {woz.credits_remaining}")
    if resultaat["stopped"] == "no_credits":
        print("Gestopt: de credits zijn op. Koop een pakket op https://wozdatabase.com/prijzen en start opnieuw.")
