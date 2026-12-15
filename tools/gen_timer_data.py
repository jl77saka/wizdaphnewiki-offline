# -*- coding: utf-8 -*-
"""Generate data_timer.js from Data:DropRecorder.tabx + FixedDropConfig.json
(奖励计时器 / DropRecorder 数据)."""
import os, json

WIKI = r"D:\wizapp\wikidata"
OUT = r"D:\wizapp\app"

CATEGORIES = [
    {"i": 1, "name": "骨头"},
    {"i": 5, "name": "豪雪地带"},
    {"i": 4, "name": "不落的要塞"},
    {"i": 3, "name": "贸易水路"},
    {"i": 2, "name": "初始的奈落"},
    {"i": 99, "name": "其他"},
]

def main():
    tabx = json.load(open(os.path.join(WIKI, "DropRecorder.tabx"), encoding="utf-8"))
    fields = [f["name"] for f in tabx["schema"]["fields"]]
    drops = []
    for row in tabx["data"]:
        d = dict(zip(fields, row))
        img = d.get("image") or ""
        if img:
            img = os.path.splitext(img)[0] + ".jpg"
        drops.append({
            "index": d.get("index"),
            "id": d.get("id"),
            "category": d.get("category"),
            "title": d.get("title") or "",
            "description": d.get("description") or "",
            "image": img,
            "min_interval": d.get("min_interval") or 0,
            "max_interval": d.get("max_interval") or 0,
            "is_junk": bool(d.get("is_junk")),
        })
    drops.sort(key=lambda x: (x.get("index") or 0, x.get("id") or ""))

    fixed_raw = json.load(open(os.path.join(WIKI, "FixedDropConfig.json"), encoding="utf-8"))
    fixed = []
    for d in fixed_raw.get("drops", []):
        links = [{"url": l.get("url") or "", "text": l.get("text") or ""}
                 for l in (d.get("links") or []) if (l.get("url") or l.get("text"))]
        fixed.append({
            "id": d.get("id"),
            "title": d.get("title") or "",
            "description": d.get("description") or "",
            "refreshType": d.get("refreshType") or "",
            "refreshText": d.get("refreshText") or "",
            "links": links,
        })

    out = {"categories": CATEGORIES, "drops": drops, "fixed": fixed}
    s = "window.TIMER_DATA = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";"
    p = os.path.join(OUT, "data_timer.js")
    open(p, "w", encoding="utf-8").write(s)
    print("written data_timer.js", len(s), "bytes; drops", len(drops), "fixed", len(fixed))

if __name__ == "__main__":
    main()
