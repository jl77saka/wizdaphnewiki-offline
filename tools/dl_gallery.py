# -*- coding: utf-8 -*-
"""Download character gallery images (fate / portrait / banner etc.) from huiji CDN."""
import os, json, hashlib, time, threading
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests
from PIL import Image

BASE = "https://huiji-public.huijistatic.com"
PREFIX = "wizdaphne"
WIZCHAR = r"D:\wizapp\wizchar"
OUT = r"D:\wizapp\app\img\gallery"
os.makedirs(OUT, exist_ok=True)

def url_for(name):
    name = name[0].upper() + name[1:]
    md5 = hashlib.md5(name.encode()).hexdigest()
    return f"{BASE}/{PREFIX}/uploads/{md5[0]}/{md5[:2]}/{name}"

def collect():
    names = set()
    for d in os.listdir(WIZCHAR):
        p = os.path.join(WIZCHAR, d)
        dj = os.path.join(p, "data.json"); mj = os.path.join(p, "meta.json")
        if not os.path.isdir(p) or not os.path.exists(dj):
            continue
        try:
            j = json.load(open(dj, encoding="utf-8"))
        except Exception:
            continue
        im = j.get("im") or {}
        for k in ("fi", "ff", "fc", "gb", "gd", "pr", "pd"):
            v = im.get(k)
            if v and isinstance(v, str):
                names.add(v)
        if os.path.exists(mj):
            try:
                m = json.load(open(mj, encoding="utf-8"))
            except Exception:
                m = {}
            b = m.get("banner")
            if b:
                for x in str(b).replace(";", ",").split(","):
                    x = x.strip()
                    if x.isdigit():
                        names.add("gacha_banner_%05d.png" % int(x))
    return sorted(names)

local = threading.local()
def sess():
    if not hasattr(local, "s"):
        local.s = requests.Session()
    return local.s

def process(name):
    base = os.path.splitext(name)[0]
    out_webp = os.path.join(OUT, base + ".webp")
    out_gif = os.path.join(OUT, base + ".gif")
    if (os.path.exists(out_webp) and os.path.getsize(out_webp) > 0):
        return name, "img/gallery/" + base + ".webp"
    if (os.path.exists(out_gif) and os.path.getsize(out_gif) > 0):
        return name, "img/gallery/" + base + ".gif"
    u = url_for(name)
    content = None
    for attempt in range(3):
        try:
            r = sess().get(u, impersonate="chrome", timeout=40)
            if r.status_code == 200 and len(r.content) > 50:
                content = r.content
                break
        except Exception:
            pass
        time.sleep(0.8 * (attempt + 1))
    if content is None:
        return name, None
    tmp = os.path.join(OUT, base + ".raw")
    with open(tmp, "wb") as f:
        f.write(content)
    try:
        with Image.open(tmp) as im:
            if (im.format or "").upper() == "GIF":
                os.replace(tmp, out_gif)
                return name, "img/gallery/" + base + ".gif"
            im.load()
            w, h = im.size
            if w > 1400:
                im = im.resize((1400, max(1, int(h * 1400 / w))), Image.LANCZOS)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA")
            im.save(out_webp, "WEBP", quality=82, method=4)
        os.remove(tmp)
        return name, "img/gallery/" + base + ".webp"
    except Exception as e:
        try: os.remove(tmp)
        except Exception: pass
        print("ERR", name, e)
        return name, None

def main():
    names = collect()
    print("gallery image names:", len(names))
    t0 = time.time(); mp = {}; fails = []
    with ThreadPoolExecutor(10) as ex:
        for name, rel in ex.map(process, names):
            if rel: mp[name] = rel
            else: fails.append(name)
    print("ok:", len(mp), "fails:", len(fails), fails[:10], f"t={time.time()-t0:.0f}s")
    json.dump(mp, open(r"D:\wizapp\app\_gallery_map.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)

if __name__ == "__main__":
    main()
