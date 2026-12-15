# -*- coding: utf-8 -*-
"""Scrape all main-namespace wiki pages (raw wikitext + server-rendered HTML)."""
import os, json, time, threading, re
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests

BASE = "https://wizdaphne.huijiwiki.com/index.php"
OUT = r"D:\wizapp\wikidata\wiki_pages"
RAW_DIR = os.path.join(OUT, "raw")
HTML_DIR = os.path.join(OUT, "html")
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(HTML_DIR, exist_ok=True)

TITLES = json.load(open(r"C:\Users\36223\.myagents\projects\mino\workspace\allpages_main.json", encoding="utf-8"))

lock = threading.Lock()
stats = {"ok": 0, "skip": 0, "fail": 0}
local = threading.local()
t0 = time.time()

def sess():
    if not hasattr(local, "s"):
        local.s = requests.Session()
    return local.s

def safe_name(title):
    # replace path separators and illegal windows filename chars
    return re.sub(r'[\\/:*?"<>|]', "_", title).strip() or "page"

def fetch_one(title):
    fn = safe_name(title)
    raw_p = os.path.join(RAW_DIR, fn + ".txt")
    html_p = os.path.join(HTML_DIR, fn + ".html")
    need_raw = not (os.path.exists(raw_p) and os.path.getsize(raw_p) > 0)
    need_html = not (os.path.exists(html_p) and os.path.getsize(html_p) > 0)
    if not need_raw and not need_html:
        with lock:
            stats["skip"] += 1
        return
    s = sess()
    if need_raw:
        ok = False
        last = None
        for attempt in range(3):
            try:
                r = s.get(BASE, params={"title": title, "action": "raw"}, impersonate="chrome", timeout=60)
                if r.status_code == 200:
                    with open(raw_p, "w", encoding="utf-8", newline="") as f:
                        f.write(r.text)
                    ok = True
                    break
                last = r.status_code
            except Exception as e:
                last = str(e)
            time.sleep(1.2 * (attempt + 1))
        if not ok:
            with lock:
                stats["fail"] += 1
            print("FAIL raw", title, last, flush=True)
    if need_html:
        ok = False
        last = None
        for attempt in range(3):
            try:
                r = s.get(BASE, params={"title": title, "action": "render"}, impersonate="chrome", timeout=60)
                if r.status_code == 200:
                    with open(html_p, "w", encoding="utf-8", newline="") as f:
                        f.write(r.text)
                    ok = True
                    break
                last = r.status_code
            except Exception as e:
                last = str(e)
            time.sleep(1.2 * (attempt + 1))
        if not ok:
            with lock:
                stats["fail"] += 1
            print("FAIL html", title, last, flush=True)
    with lock:
        stats["ok"] += 1
        if stats["ok"] % 50 == 0:
            print(f"ok={stats['ok']} skip={stats['skip']} fail={stats['fail']} t={time.time()-t0:.0f}s", flush=True)

def main():
    print("pages:", len(TITLES), flush=True)
    with ThreadPoolExecutor(10) as ex:
        for f in [ex.submit(fetch_one, t) for t in TITLES]:
            f.result()
    print("DONE", stats, f"{time.time()-t0:.0f}s", flush=True)

if __name__ == "__main__":
    main()
