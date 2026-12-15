# -*- coding: utf-8 -*-
"""Generate JS data files for shop / map / enemy pool / blessing / junk / achievement."""
import os, json, glob, re

WIKI = r"D:\wizapp\wikidata"
OUT = r"D:\wizapp\app"

def load(rel):
    with open(os.path.join(WIKI, rel), "r", encoding="utf-8") as f:
        return json.load(f)

def load_dir(name):
    d = os.path.join(WIKI, name)
    res = []
    for fn in sorted(os.listdir(d)):
        if fn.endswith(".json"):
            try:
                res.append(load(os.path.join(name, fn)))
            except Exception as e:
                print("WARN bad json", fn, e)
    return res

def write_js(name, var, obj):
    s = f"window.{var} = " + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + ";"
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(s)
    print(f"written {name}: {len(s.encode('utf-8'))/1024/1024:.2f} MB")

# ---------------------------------------------------------------- shop
def gen_shop():
    cond = load("ShopCondition.tabx")
    cf = [f["name"] for f in cond["schema"]["fields"]]
    cond_names = {}
    for row in cond["data"]:
        d = dict(zip(cf, row))
        if d.get("name"):
            cond_names[str(d["id"])] = d["name"]
    cond_ids = set()
    for row in cond["data"]:
        d = dict(zip(cf, row))
        cond_ids.add(str(d["id"]))

    # item relic rank lookup
    relic_rank = {}
    for j in load_dir("Item"):
        re_ = j.get("re")
        if re_ and j.get("i") is not None:
            relic_rank[str(j["i"])] = re_.get("r") or 0

    shops = []
    for j in load_dir("Shop"):
        items = []
        for it in j.get("it") or []:
            ci = it.get("ci")
            items.append({
                "shop_id": it.get("si"),
                "name": it.get("n") or "",
                "content_type": it.get("ct") or "",
                "content_id": ci,
                "content_ident": it.get("ce"),
                "icon": it.get("ic") or "",
                "price": it.get("p"),
                "currency": it.get("cu"),
                "currency_name": it.get("cn") or "",
                "quantity": it.get("q") or 1,
                "limit_kind": it.get("lk") or 0,
                "limit_num": it.get("ln"),
                "repeat": it.get("rp"),
                "condition": it.get("cd") or 0,
                "start_at": it.get("sa"),
                "end_at": it.get("ea"),
                "relic_rank": relic_rank.get(str(ci), 0) if it.get("ct") == "Item::Relic" else 0,
            })
        shops.append({
            "id": j.get("i"),
            "key": j.get("k") or "",
            "group": j.get("gp") or 1,
            "group_name": j.get("gn") or "",
            "kind": j.get("kd") or 0,
            "kind_name": j.get("kn") or "",
            "name": j.get("zh") or "",
            "category": j.get("c"),
            "point_shop_id": j.get("ps"),
            "point_shop_name": j.get("pn"),
            "point_id": j.get("pi"),
            "point_name": j.get("pt"),
            "start_at": j.get("sa"),
            "end_at": j.get("ea"),
            "town": j.get("t"),
            "town_name": j.get("tn"),
            "items": items,
        })
    shops.sort(key=lambda s: s["id"] or 0)
    out = {"shops": shops, "condition_names": cond_names}
    write_js("data_shop.js", "SHOP_DATA", out)

# ---------------------------------------------------------------- map
def gen_map():
    mm = load("MapMeta.json")
    maps = []
    meta_name = {}
    for m in mm.get("maps") or []:
        maps.append({
            "id": m.get("id"),
            "name": m.get("name") or "",
            "kind": m.get("kind"),
            "group_id": m.get("group_id"),
            "town_name": m.get("town_name") or "",
            "floor_ids": m.get("floor_ids") or [],
        })
        if m.get("id") is not None:
            meta_name[m.get("id")] = m.get("name") or ""
    floors = []
    for j in load_dir("Map"):
        mi = j.get("mi")
        ne = [{"enemy_id": x.get("i"), "lv_min": x.get("lo"), "lv_max": x.get("hi"), "rows": x.get("r")}
              for x in (j.get("ne") or [])]
        sn = [{"enemy_id": x.get("i"), "lv_min": x.get("lo"), "lv_max": x.get("hi"), "rows": x.get("r")}
              for x in (j.get("sn") or [])]
        floors.append({
            "id": j.get("i"),
            "name": j.get("n") or "",
            "map_id": mi,
            "map_name": meta_name.get(mi) or j.get("mn") or "",
            "area_id": j.get("a"),
            "scene_name": j.get("sc") or "",
            "ceiling": bool(j.get("c")),
            "floor_attribute": j.get("fa"),
            "enemy_placement": j.get("ep") or [],
            "bgm": j.get("bg") or "",
            "normal_enemies": ne,
            "notorious_enemies": sn,
            "formation_count": len(j.get("f") or []),
        })
    floors.sort(key=lambda x: x["id"] or 0)
    write_js("data_map.js", "MAP_DATA", {"maps": maps, "floors": floors})

# ---------------------------------------------------------------- enemy pool
def gen_pool():
    pools = []
    for j in load_dir("EnemyPool"):
        lr = []
        for x in j.get("lr") or []:
            if isinstance(x, list) and len(x) >= 2:
                lr.append([x[0], x[1]])
        def refs(arr):
            return [{"enemy_id": x.get("i"), "lv_min": x.get("lo"), "lv_max": x.get("hi"), "rows": x.get("r")}
                    for x in (arr or [])]
        forms = []
        for f in j.get("f") or []:
            members = []
            for m in f.get("m") or []:
                members.append({
                    "enemy_id": m.get("i"), "lv_min": m.get("lo"), "lv_max": m.get("hi"),
                    "pos_x": m.get("px"), "pos_y": m.get("py"),
                    "notorious": bool(m.get("no")), "wanted": bool(m.get("wa")), "hate": bool(m.get("ha")),
                })
            forms.append({
                "id": f.get("i"), "row_id": f.get("r"), "layout_id": f.get("l"),
                "weight": f.get("w"), "lv_min": f.get("lo"), "lv_max": f.get("hi"),
                "escape": f.get("e"), "surprise": f.get("s"), "preemption": f.get("p"),
                "exp_rate": f.get("x"), "drop_probability": f.get("dp"),
                "members": members,
            })
        fl = [{"id": x.get("i"), "name": x.get("n") or "", "map_name": x.get("mn") or ""}
              for x in (j.get("fl") or [])]
        pools.append({
            "id": j.get("i"),
            "category": j.get("ct") or "",
            "row_count": j.get("rc"),
            "lv_ranges": lr,
            "normal_enemies": refs(j.get("ne")),
            "notorious_enemies": refs(j.get("sn")),
            "floors": fl,
            "formation_count": len(forms),
            "formations": forms,
        })
    pools.sort(key=lambda x: x["id"] or 0)
    write_js("data_pool.js", "POOL_DATA", {"pools": pools})

# ---------------------------------------------------------------- blessing
def gen_blessing():
    b = load("Blessing.json")
    out = {
        "stats": b.get("stats") or {},
        "species": b.get("species") or {},
        "attributes": b.get("attributes") or {},
        "groups": b.get("groups") or {},
        "items": b.get("items") or [],
        "pools": {"2000": "初始的奈落", "2001": "贸易水路", "2002": "不落的要塞", "2003": "豪雪地带",
                  "7015": "北穿幽灵城", "600000": "古城遗迹"},
    }
    write_js("data_blessing.js", "BLESSING_DATA", out)

# ---------------------------------------------------------------- achievement
def gen_achievement():
    t = load("成就.tabx")
    fields = [f["name"] for f in t["schema"]["fields"]]
    items = []
    for row in t["data"]:
        d = dict(zip(fields, row))
        items.append({
            "i": d.get("i"),
            "id": str(d.get("id") or ""),
            "uid": d.get("uid"),
            "cate": d.get("cate") or "",
            "sub": d.get("sub") or "",
            "name": d.get("name") or "",
            "desc": d.get("desc") or "",
            "comment": d.get("comment") or "",
        })
    items.sort(key=lambda x: x.get("i") or 0)
    write_js("data_ach.js", "ACH_DATA", {"items": items})

# ---------------------------------------------------------------- junk
JS_NUM_RE = re.compile(r"^[0-9]+(\.[0-9]+)?[eE][+-]?[0-9]+$")
def junk_hash(s):
    e = 107
    for ch in reversed(s):
        e = ((((e << 5) + e) & 0xFFFFFFFF) ^ ord(ch)) & 0xFFFFFFFF
    h = format(e, "x")
    if JS_NUM_RE.match(h):
        h += "X"
    return h

def gen_junk():
    jr = load("JunkRates.json")
    sm = jr.get("strMap") or []
    data = jr.get("data") or []
    eq = {}
    for j in load_dir("Equipment"):
        zh = j.get("zh")
        if zh and zh not in eq:
            eq[zh] = {"id": j.get("i"), "tier": j.get("r") or 0}

    sup = load("JunkSupplementary.tabx")
    sf = [f["name"] for f in sup["schema"]["fields"]]
    sup_by_hash = {}
    sup_by_name = {}
    for row in sup["data"]:
        d = dict(zip(sf, row))
        sup_by_hash[d["id"]] = d
        if d.get("name"):
            sup_by_name[d["name"]] = d

    junks = []
    matched_sup = set()
    for entry in data:
        gidx, groups = entry
        name = sm[gidx] if isinstance(gidx, int) and 0 <= gidx < len(sm) else f"未知杂物{gidx}"
        # raw structure for hash: [name, [[groupWeight, [[itemName, weight, qw, gw], ...]], ...]]
        raw_groups = []
        for gw, items in groups:
            raw_items = []
            for it in items:
                ni = it[0]
                iname = sm[ni] if isinstance(ni, int) and 0 <= ni < len(sm) else f"未知物品{ni}"
                raw_items.append([iname, it[1], it[2], it[3]])
            raw_groups.append([gw, raw_items])
        raw = [name, raw_groups]
        h = junk_hash(json.dumps(raw, ensure_ascii=False, separators=(",", ":")))
        supp = sup_by_hash.get(h) or sup_by_name.get(name)
        if supp:
            matched_sup.add(supp.get("id"))

        cells = {}
        f_sum = sum(gr[0] for gr in groups)
        for gw, items in groups:
            y_sum = sum(it[1] for it in items)
            k = gw / f_sum if f_sum else 0
            for it in items:
                ni = it[0]
                iname = sm[ni] if isinstance(ni, int) and 0 <= ni < len(sm) else f"未知物品{ni}"
                qw = it[2] or []
                grw = it[3] or []
                T = sum(qw)
                N = sum(grw)
                D = it[1] / y_sum if y_sum else 0
                for r, c in enumerate(qw):
                    hh = c / T if T else 0
                    for S, G in enumerate(grw):
                        jj = G / N if N else 0
                        rate = k * D * hh * jj
                        if rate <= 0:
                            continue
                        key = (iname, r + 1, S + 1)
                        cells[key] = cells.get(key, 0.0) + rate

        items_agg = {}
        for (iname, q, g), rate in cells.items():
            e = eq.get(iname)
            a = items_agg.get(iname)
            if a is None:
                a = {
                    "name": iname,
                    "name_cn": iname,
                    "equip_id": e["id"] if e else None,
                    "tier": e["tier"] if e else 0,
                    "rates": 0.0,
                    "maxQuality": 0,
                    "maxGrade": 0,
                    "cells": [],
                }
                items_agg[iname] = a
            a["rates"] += rate
            if q > a["maxQuality"]:
                a["maxQuality"] = q
            if g > a["maxGrade"]:
                a["maxGrade"] = g
            a["cells"].append([q, g, round(rate, 8)])

        items_list = sorted(items_agg.values(), key=lambda a: (-a["tier"], -a["rates"], a["name"]))
        maxQ = max((a["maxQuality"] for a in items_list), default=0)
        maxG = max((a["maxGrade"] for a in items_list), default=0)
        maxT = max((a["tier"] for a in items_list), default=0)
        for a in items_list:
            a["rates"] = round(a["rates"], 8)
        junks.append({
            "name": name,
            "index": len(junks) + 1,
            "notObt": bool(supp and supp.get("not_obt") == 1),
            "desc": (supp.get("desc") if supp else "") or "",
            "maxQuality": maxQ,
            "maxGrade": maxG,
            "maxTier": maxT,
            "items": items_list,
        })
    unmatched = [r for r in sup["data"] if dict(zip(sf, r)).get("id") not in matched_sup]
    print("junk: items", len(junks), "unmatched supplementary", len(unmatched), [x[3] for x in unmatched[:5]])
    write_js("data_junk.js", "JUNK_DATA", {"junks": junks})

def main():
    gen_shop()
    gen_map()
    gen_pool()
    gen_blessing()
    gen_achievement()
    gen_junk()

if __name__ == "__main__":
    main()
