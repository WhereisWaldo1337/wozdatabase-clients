"""Tests against a local fake of the API (no network, no credits)."""
import csv
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
from wozdatabase import Client, WozError, enrich_csv  # noqa: E402

ADDR = {"postcode": "2803WG", "huisnummer": 159, "huisletter": None, "toevoeging": None,
        "woz": {"actueel": {"peildatum": "2025-01-01", "waarde": 271000},
                "historie": [{"peildatum": "2014-01-01", "waarde": 118000}, {"peildatum": "2025-01-01", "waarde": 271000}]}}
STATE = {"credits": 3, "calls": []}


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-Credits-Remaining", str(STATE["credits"]))
        self.send_header("X-Free-Remaining", "0")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        STATE["calls"].append((u.path, q, self.headers.get("X-API-Key")))
        if self.headers.get("X-API-Key") != "wozdb_test":
            return self.send(401, {"error": {"code": "unauthorized", "message": "Geen geldige sleutel"}})
        if u.path == "/v1/account":
            return self.send(200, {"credits": STATE["credits"], "gratis_deze_maand": 0})
        if u.path == "/v1/adres":
            if q.get("huisnummer") == "404":
                return self.send(404, {"error": {"code": "not_found", "message": "Niet gevonden"}})
            if STATE["credits"] <= 0:
                return self.send(402, {"error": {"code": "no_credits", "message": "Onvoldoende credits."}})
            STATE["credits"] -= 1
            return self.send(200, {"resultaten": [dict(ADDR, huisnummer=int(q["huisnummer"]))], "credits_gebruikt": 1})
        if u.path.startswith("/v1/postcode/"):
            return self.send(200, {"postcode": u.path.rsplit("/", 1)[1], "adressen": 1, "afgekapt": False,
                                   "resultaten": [ADDR], "credits_gebruikt": 1})
        self.send(404, {"error": {"code": "not_found", "message": "?"}})


class ClientTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.srv.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        STATE.update(credits=3, calls=[])
        self.c = Client("wozdb_test", base_url=self.base, retries=0)

    def test_adres_and_headers(self):
        r = self.c.adres("2803WG", 159, toevoeging="2")
        self.assertEqual(r["resultaten"][0]["woz"]["actueel"]["waarde"], 271000)
        path, q, key = STATE["calls"][-1]
        self.assertEqual((path, q["toevoeging"], key), ("/v1/adres", "2", "wozdb_test"))
        self.assertNotIn("huisletter", q)
        self.assertEqual(self.c.credits_remaining, 2)

    def test_woz_waarde_shortcut(self):
        self.assertEqual(self.c.woz_waarde("2803WG", 159), 271000)
        self.assertIsNone(self.c.woz_waarde("2803WG", 404))

    def test_postcode_normalised(self):
        self.c.postcode("2803 wg")
        self.assertEqual(STATE["calls"][-1][0], "/v1/postcode/2803WG")

    def test_errors(self):
        with self.assertRaises(WozError) as e:
            Client("wrong", base_url=self.base, retries=0).account()
        self.assertEqual((e.exception.status, e.exception.code), (401, "unauthorized"))

    def test_no_key(self):
        os.environ.pop("WOZDATABASE_API_KEY", None)
        with self.assertRaises(ValueError):
            Client()

    def test_enrich_csv_stops_when_credits_run_out(self):
        d = tempfile.mkdtemp()
        src, dst = os.path.join(d, "in.csv"), os.path.join(d, "out.csv")
        with open(src, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["naam", "postcode", "huisnummer"])
            for i, nr in enumerate(["1", "404", "2", "3", "4", "5"]):
                w.writerow([f"r{i}", "2803WG", nr])
        res = enrich_csv(self.c, src, dst)
        self.assertEqual(res, {"found": 3, "missing": 1, "stopped": "no_credits"})
        rows = list(csv.DictReader(open(dst, encoding="utf-8")))
        self.assertEqual([r["woz_waarde"] for r in rows], ["271000", "", "271000", "271000", ""])
        self.assertEqual(rows[0]["naam"], "r0")


if __name__ == "__main__":
    unittest.main()
