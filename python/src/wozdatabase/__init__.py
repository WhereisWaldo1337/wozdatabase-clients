"""Python client for the wozdatabase.com WOZ API.

    from wozdatabase import Client
    woz = Client("wozdb_...")            # or set WOZDATABASE_API_KEY
    adres = woz.adres("2803WG", 159)
    print(adres["resultaten"][0]["woz"]["actueel"])

No dependencies: only the Python standard library.
"""
from __future__ import annotations

import csv
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Iterable, Optional

__version__ = "1.0.0"
__all__ = ["Client", "WozError", "enrich_csv"]

BASE_URL = "https://wozdatabase.com"


class WozError(Exception):
    """An error answer from the API. `status` is the HTTP status, `code` the API error code
    (bad_request, unauthorized, no_credits, not_found, rate_limited, internal)."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code, self.message = status, code, message


class Client:
    def __init__(self, api_key: Optional[str] = None, base_url: str = BASE_URL, timeout: float = 30,
                 retries: int = 3):
        self.api_key = api_key or os.environ.get("WOZDATABASE_API_KEY")
        if not self.api_key:
            raise ValueError("No API key: pass api_key or set WOZDATABASE_API_KEY")
        self.base_url = base_url.rstrip("/")
        self.timeout, self.retries = timeout, retries
        self.credits_remaining: Optional[int] = None
        self.free_remaining: Optional[int] = None

    def _get(self, path: str, params: Optional[dict] = None) -> dict:
        url = self.base_url + path
        if params:
            url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v not in (None, "")})
        req = urllib.request.Request(url, headers={"X-API-Key": self.api_key, "Accept": "application/json",
                                                   "User-Agent": f"wozdatabase-python/{__version__}"})
        for attempt in range(self.retries + 1):
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as res:
                    self._remember(res.headers)
                    return json.loads(res.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                self._remember(e.headers)
                try:
                    err = json.loads(e.read().decode("utf-8")).get("error", {})
                except Exception:
                    err = {}
                finally:
                    e.close()
                if e.code in (429, 500, 502, 503, 504) and attempt < self.retries:
                    time.sleep(min(30, 2 ** attempt))
                    continue
                raise WozError(e.code, err.get("code", "http_error"), err.get("message", str(e))) from None
        raise AssertionError("unreachable")

    def _remember(self, headers) -> None:
        if headers is None:
            return
        for attr, name in (("credits_remaining", "X-Credits-Remaining"), ("free_remaining", "X-Free-Remaining")):
            if headers.get(name) is not None:
                setattr(self, attr, int(headers.get(name)))

    def adres(self, postcode: str, huisnummer: int, huisletter: Optional[str] = None,
              toevoeging: Optional[str] = None) -> dict:
        """One address. 1 credit per address returned; not found raises WozError(404) and costs nothing."""
        return self._get("/v1/adres", {"postcode": postcode, "huisnummer": huisnummer,
                                       "huisletter": huisletter, "toevoeging": toevoeging})

    def postcode(self, postcode: str) -> dict:
        """Every address in a postcode (max. 500). 1 credit per address returned."""
        return self._get("/v1/postcode/" + urllib.parse.quote(postcode.replace(" ", "").upper()))

    def account(self) -> dict:
        """Balance. Free."""
        return self._get("/v1/account")

    def woz_waarde(self, postcode: str, huisnummer: int, huisletter: Optional[str] = None,
                   toevoeging: Optional[str] = None) -> Optional[int]:
        """Shortcut: the latest WOZ value in euros, or None if the address is not found."""
        try:
            r = self.adres(postcode, huisnummer, huisletter, toevoeging)
        except WozError as e:
            if e.status == 404:
                return None
            raise
        actueel = r["resultaten"][0]["woz"]["actueel"] if r.get("resultaten") else None
        return actueel["waarde"] if actueel else None


def enrich_csv(client: Client, src: str, dst: str, postcode_col: str = "postcode",
               huisnummer_col: str = "huisnummer", toevoeging_col: str = "toevoeging",
               huisletter_col: str = "huisletter", encoding: str = "utf-8") -> dict:
    """Copy a CSV with addresses and add the columns woz_waarde and woz_peildatum.
    Stops (and keeps what it wrote) when the credits run out. Returns counts."""
    found = missing = 0
    with open(src, newline="", encoding=encoding) as fin, open(dst, "w", newline="", encoding=encoding) as fout:
        reader = csv.DictReader(fin)
        fields: Iterable[str] = list(reader.fieldnames or []) + ["woz_waarde", "woz_peildatum"]
        writer = csv.DictWriter(fout, fieldnames=fields)
        writer.writeheader()
        for row in reader:
            value = date = ""
            try:
                r = client.adres(row[postcode_col], int(row[huisnummer_col]),
                                 row.get(huisletter_col) or None, row.get(toevoeging_col) or None)
                actueel = r["resultaten"][0]["woz"]["actueel"] if r.get("resultaten") else None
                if actueel:
                    value, date = actueel["waarde"], actueel["peildatum"]
                    found += 1
                else:
                    missing += 1
            except WozError as e:
                if e.status == 402:
                    writer.writerow({**row, "woz_waarde": "", "woz_peildatum": ""})
                    return {"found": found, "missing": missing, "stopped": "no_credits"}
                if e.status not in (400, 404):
                    raise
                missing += 1
            except ValueError:
                missing += 1
            writer.writerow({**row, "woz_waarde": value, "woz_peildatum": date})
    return {"found": found, "missing": missing, "stopped": None}
