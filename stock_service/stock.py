"""Loopback-only stock reader. Terminate TLS and limit traffic at the reverse proxy."""
import base64
import functools
import http.client
import json
import os
import re
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, quote, urlsplit

ORIGIN = "https://fm.floorstock.by"
LIMIT = 4_000_000


def query(text):
    if not isinstance(text, str) or not re.fullmatch(r"[\w .,+/()–—-]{2,64}", text.strip()) or sum(c.isalnum() for c in text) < 2:
        raise ValueError("query")
    return text.strip()


def label(value):
    if not isinstance(value, (str, int)) or not str(value).strip() or len(str(value)) > 512:
        raise ValueError("field")
    return str(value).strip()


def amount(value):
    if not isinstance(value, (str, int, float)):
        raise ValueError("quantity")
    n = str(value).strip().replace("\u00a0","").replace(" ","").replace(",",".")
    if not re.fullmatch(r"-?\d{1,10}(?:\.\d{1,6})?", n):
        raise ValueError("quantity")
    return float(n)


def select_stock(data):
    result = data["result"]
    if isinstance(result, str):
        result = json.loads(result)
    if not isinstance(result["items"], list):
        raise ValueError("unexpected result")
    rows = []
    for item in result["items"][:100]:
        stores = []
        for wh in item["at_warehouse"]:
            arrivals = [{"date": label(entry["date"]), "qty": amount(entry["count_m2"])}
                        for entry in wh["soon"]]
            stores.append({"name": label(wh["title"]), "qty": amount(wh["count_m2"]), "incoming": arrivals})
        rows.append({"sku": label(item["code"]), "name": label(item["title"]), "warehouses": stores})
    return {"items": rows, "more":len(result["items"])>100, "checked":int(time.time())}


def search(profile, auth, text, connect=http.client.HTTPSConnection):
    if profile["enabled"] is not True or profile["method"] != "GET" or set(profile) != {"enabled","method","search"}:
        raise RuntimeError("disabled")
    dest = urlsplit(profile["search"])
    if (dest.scheme != "https" or not dest.hostname or dest.username or dest.password or dest.fragment
        or not re.fullmatch(r"[a-zA-Z0-9_]+=",dest.query) or not all(auth) or len(auth)!=2):
        raise RuntimeError("config")
    uri = dest.path + "?" + dest.query + quote(query(text), safe="")
    header = "Basic " + base64.b64encode(":".join(auth).encode("latin1")).decode("ascii")
    con = connect(dest.hostname, dest.port, timeout=8)
    try:
        con.request("GET",uri,headers={"Authorization":header, "Accept":"application/json"})
        response = con.getresponse()
        if response.status != 200:
            raise RuntimeError("upstream")
        raw = response.read(LIMIT+1)
        if len(raw)>LIMIT:
            raise ValueError("size")
        return select_stock(json.loads(raw))
    finally:
        con.close()


@functools.lru_cache(maxsize=32)
def lookup(text, minute):
    return search(PROFILE, AUTH, text)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self,status,data):
        payload=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin",ORIGIN)
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Length",str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        dest=urlsplit(self.path)
        if dest.path!="/api/stock" or dest.netloc or dest.scheme:
            return self.send(404,{})
        try:
            fields=parse_qs(dest.query,strict_parsing=True,max_num_fields=1)
            text=query(fields["q"][0])
        except (ValueError,KeyError,IndexError):
            return self.send(400,{"error":"query"})
        try:
            data=lookup(text,int(time.time()//60))
        except Exception:
            return self.send(502,{"error":"unavailable"})
        self.send(200,data)


if __name__=="__main__":
    with open(os.environ["FM_SEARCH_PROFILE"]) as f:
        PROFILE=json.load(f)
    AUTH=(os.environ["FM_SEARCH_USER"],os.environ["FM_SEARCH_PASS"])
    if PROFILE.get("enabled") is not True:
        raise SystemExit("Search disabled")
    HTTPServer(("127.0.0.1",18741),Handler).serve_forever()
