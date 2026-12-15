# -*- coding: utf-8 -*-
"""Scrape Wizardry Daphne character data from huijiwiki into D:\\wiz."""
import json, os, re, sys, time
from curl_cffi import requests

API = "https://wizdaphne.huijiwiki.com/api.php"
OUT = r"D:\wiz"
REF = os.path.join(OUT, "_reference")
S = requests.Session()

def api_get(params, tries=4):
    params = dict(params); params["format"] = "json"; params["formatversion"] = "2"
    for i in range(tries):
        try:
            r = S.get(API, params=params, impersonate="chrome", timeout=60)
            if r.status_code == 200:
                return r.json()
            # Cloudflare challenge -> wait and retry
        except Exception as e:
            pass
        time.sleep(3 * (i + 1))
    raise RuntimeError("API failed: " + str(params))

def get_content(titles):
    """Fetch raw content for a list of titles (batched). Returns {title: content}."""
    out = {}
    for i in range(0, len(titles), 50):
        batch = titles[i:i+50]
        d = api_get({"action": "query", "prop": "revisions", "rvprop": "content",
                     "rvslots": "main", "titles": "|".join(batch)})
        for p in d.get("query", {}).get("pages", []):
            if "missing" in p:
                out[p["title"]] = None
                continue
            revs = p.get("revisions", [])
            if revs:
                out[p["title"]] = revs[0].get("slots", {}).get("main", {}).get("content", "")
            else:
                out[p["title"]] = None
        time.sleep(0.2)
    return out

def list_character_pages():
    titles = []
    cont = None
    while True:
        p = {"action": "query", "list": "allpages", "apnamespace": "3500",
             "apprefix": "Character/", "aplimit": "500"}
        if cont:
            p["apcontinue"] = cont
        d = api_get(p)
        pages = d["query"]["allpages"]
        if not pages:
            break
        titles += [x["title"] for x in pages]
        if "continue" in d:
            cont = d["continue"]["apcontinue"]
        else:
            break
    return titles

def safe_name(s):
    s = (s or "").strip()
    s = re.sub(r'[\\/:*?"<>|\r\n\t]', "_", s)
    s = s.strip(". ")
    return s or "unknown"

def full_name(j):
    zh = (j.get("zh") or "").strip()
    sty = (j.get("sty") or "").strip()
    if sty and sty != "基本" and zh:
        # some styles already embed the base name, e.g. "封印的叶卡捷琳娜"
        return sty if sty.endswith(zh) else sty + zh
    return zh

def main():
    os.makedirs(REF, exist_ok=True)

    char_titles = list_character_pages()
    ref_titles = ["Data:Character.schema", "Data:Character.tabx",
                  "Data:CharacterExtra.tabx", "Data:Class.schema",
                  "Data:Blessing.json", "Data:EffectKind.json"]
    print(f"char pages: {len(char_titles)}")

    # Fetch reference files
    ref_content = get_content(ref_titles)

    # Save reference files
    for t in ref_titles:
        c = ref_content.get(t)
        if c is None:
            print("  MISSING ref:", t); continue
        fn = os.path.basename(t.replace("Data:", ""))
        if not fn.endswith(".json"):
            fn += ".json"
        # keep tabx/schema readable
        try:
            parsed = json.loads(c)
            with open(os.path.join(REF, fn), "w", encoding="utf-8") as f:
                json.dump(parsed, f, ensure_ascii=False, indent=2)
        except Exception:
            with open(os.path.join(REF, fn), "w", encoding="utf-8") as f:
                f.write(c)
        print("  ref saved:", fn)

    # Build join maps from tabx
    extra_by_id = {}
    char_by_key = {}
    char_by_name = {}
    try:
        ext = json.loads(ref_content.get("Data:CharacterExtra.tabx", "{}"))
        efields = [f["name"] for f in ext["schema"]["fields"]]
        for row in ext.get("data", []):
            rec = dict(zip(efields, row))
            if rec.get("id") is not None:
                extra_by_id[int(rec["id"])] = rec
    except Exception as e:
        print("  warn extra.tabx:", e)
    try:
        ct = json.loads(ref_content.get("Data:Character.tabx", "{}"))
        cfields = [f["name"] for f in ct["schema"]["fields"]]
        for row in ct.get("data", []):
            rec = dict(zip(cfields, row))
            key = rec.get("key")
            if key:
                char_by_key[key] = rec
            nm = rec.get("name"); st = rec.get("style")
            char_by_name[(nm, st)] = rec
    except Exception as e:
        print("  warn char.tabx:", e)

    # Fetch all character JSONs
    print("fetching character JSONs...")
    content = get_content(char_titles)

    index = []
    used_names = {}
    ok = 0
    for t in char_titles:
        c = content.get(t)
        if c is None:
            print("  MISSING:", t); continue
        try:
            j = json.loads(c)
        except Exception as e:
            print("  BAD JSON:", t, e); continue

        cid = j.get("i") or int(os.path.basename(t)[:-5])
        zh = (j.get("zh") or "").strip()
        jp = (j.get("jp") or "").strip()
        en = (j.get("en") or "").strip()
        sty = (j.get("sty") or "").strip()
        name = full_name(j) or str(cid)

        # merge readable metadata
        meta = {
            "id": cid,
            "name": name,
            "name_zh": zh,
            "name_jp": jp,
            "name_en": en,
            "style": sty or None,
        }
        rec = char_by_key.get(name) or char_by_name.get((zh, sty or None))
        if rec:
            for k, v in rec.items():
                if k in ("index", "key", "name", "style", "bone", "rarity", "race",
                         "gender", "element", "personality", "fate_type", "class",
                         "passive_skill", "unique_skill", "inherit_skill",
                         "inherit_skill2", "discipline_skill", "discipline_tags",
                         "release_date", "character_voice", "name_jp", "name_en"):
                    if k not in meta or meta[k] in (None, ""):
                        meta[k] = v
        rec2 = extra_by_id.get(int(cid))
        if rec2:
            for k in ("banner", "release_date", "character_voice", "group"):
                if k not in meta or meta[k] in (None, ""):
                    meta[k] = rec2.get(k)

        # unique folder name
        base = safe_name(name)
        folder = base
        if base in used_names and used_names[base] != cid:
            folder = f"{base}_{cid}"
        used_names[base] = cid

        d = os.path.join(OUT, folder)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "data.json"), "w", encoding="utf-8") as f:
            json.dump(j, f, ensure_ascii=False, indent=2)
        with open(os.path.join(d, "meta.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=2)

        index.append({"id": cid, "name": name, "folder": folder})
        ok += 1

    with open(os.path.join(OUT, "_index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)

    print(f"DONE: {ok}/{len(char_titles)} characters written to {OUT}")

if __name__ == "__main__":
    main()
