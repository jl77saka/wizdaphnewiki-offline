# -*- coding: utf-8 -*-
"""Download character avatars + portraits from huiji-static CDN."""
import json, os, hashlib
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests

BASE = "https://huiji-public.huijistatic.com"
PREFIX = "wizdaphne"
OUT = r"D:\wizapp\app\img"
os.makedirs(os.path.join(OUT, "avatar"), exist_ok=True)
os.makedirs(os.path.join(OUT, "portrait"), exist_ok=True)

def url_for(name):
    md5 = hashlib.md5(name.encode()).hexdigest()
    return f"{BASE}/{PREFIX}/uploads/{md5[0]}/{md5[:2]}/{name}"

def dl(item):
    cid = item["id"]
    results = {}
    # avatar (_s small)
    if item["avatar"]:
        u = url_for(item["avatar"])
        try:
            r = requests.get(u, impersonate="chrome", timeout=30)
            if r.status_code == 200 and len(r.content) > 100:
                open(os.path.join(OUT, "avatar", f"{cid}.png"), "wb").write(r.content)
                results["avatar"] = len(r.content)
        except Exception:
            pass
    # portrait (full)
    if item["portrait"]:
        u = url_for(item["portrait"])
        try:
            r = requests.get(u, impersonate="chrome", timeout=30)
            if r.status_code == 200 and len(r.content) > 100:
                open(os.path.join(OUT, "portrait", f"{cid}.png"), "wb").write(r.content)
                results["portrait"] = len(r.content)
        except Exception:
            pass
    return cid, item["name"], results

def main():
    items = json.load(open(r"D:\wizapp\app\_images.json", encoding="utf-8"))
    ok_a = ok_p = 0
    failed = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        for cid, name, res in ex.map(dl, items):
            if "avatar" in res:
                ok_a += 1
            else:
                failed.append((cid, name, "avatar"))
            if "portrait" in res:
                ok_p += 1
    print(f"avatars ok: {ok_a}/{len(items)}")
    print(f"portraits ok: {ok_p}/{len(items)}")
    if failed:
        print("failed:", failed[:20])

if __name__ == "__main__":
    main()
