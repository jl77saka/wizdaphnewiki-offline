# -*- coding: utf-8 -*-
"""Scrape all Data: namespace pages from wizdaphne.huijiwiki.com via action=raw."""
import os, sys, json, time, threading, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests

LIST_FILE = r"C:\Users\36223\.myagents\projects\mino\workspace\allpages_data.txt"
OUT = r"D:\wizapp\wikidata"
BASE = "https://wizdaphne.huijiwiki.com/index.php?title=Data:{name}&action=raw"
WORKERS = 12

lock = threading.Lock()
stats = {"ok": 0, "skip": 0, "fail": 0, "bytes": 0}
local = threading.local()
t0 = time.time()

def get_session():
    if not hasattr(local, "s"):
        local.s = requests.Session()
    return local.s

def safe_rel(name):
    # name like "Character/101100430000.json" or "职业系数.tabx"
    parts = name.split("/")
    return os.path.join(OUT, *parts)

def fetch(name, tries=4):
    dst = safe_rel(name)
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        with lock:
            stats["skip"] += 1
        return
    url = BASE.format(name=urllib.parse.quote(name, safe="/"))
    last_err = None
    for i in range(tries):
        try:
            r = get_session().get(url, impersonate="chrome", timeout=60)
            if r.status_code == 200:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                tmp = f"{dst}.{threading.get_ident()}.tmp"
                with open(tmp, "w", encoding="utf-8", newline="") as f:
                    f.write(r.text)
                os.replace(tmp, dst)
                with lock:
                    stats["ok"] += 1
                    stats["bytes"] += len(r.text)
                    p = stats["ok"]
                    if p % 300 == 0:
                        print(f"ok={stats['ok']} skip={stats['skip']} fail={stats['fail']} t={time.time()-t0:.0f}s", flush=True)
                return
            last_err = f"HTTP {r.status_code}"
        except Exception as e:
            last_err = str(e)
        time.sleep(1.5 * (i + 1))
    with lock:
        stats["fail"] += 1
    print("FAIL", name, last_err, flush=True)

def main():
    lines = [l.strip() for l in open(LIST_FILE, encoding="utf-8") if l.strip()]
    names = []
    for l in lines:
        if "/wiki/Data:" in l:
            n = urllib.parse.unquote(l.split("/wiki/Data:", 1)[1])
            names.append(n)
    # skip /doc documentation pages (conflict with same-named data files on disk)
    names = [n for n in names if not n.endswith("/doc")]
    names = sorted(set(names))
    print("total pages:", len(names), flush=True)
    global t0
    t0 = time.time()
    with ThreadPoolExecutor(WORKERS) as ex:
        for f in [ex.submit(fetch, n) for n in names]:
            f.result()
    print("DONE", stats, f"{time.time()-t0:.0f}s", flush=True)

if __name__ == "__main__":
    main()
