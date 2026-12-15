# -*- coding: utf-8 -*-
"""Decode raw character JSON into readable data.js for the offline app."""
import json, os, hashlib

DATA_DIR = r"D:\wizapp\wizchar"
JOBS_DIR = r"D:\wizapp\wikidata\Job"
OUT_DIR = r"D:\wizapp\app"
os.makedirs(OUT_DIR, exist_ok=True)

GALLERY_MAP = {}
_gm = os.path.join(OUT_DIR, "_gallery_map.json")
if os.path.exists(_gm):
    try:
        GALLERY_MAP = json.load(open(_gm, encoding="utf-8"))
    except Exception:
        GALLERY_MAP = {}

def build_gallery(j, banner_str):
    im = j.get("im") or {}
    res = []
    def add(key, label, file):
        if not file:
            return
        rel = GALLERY_MAP.get(file)
        if not rel:
            return
        res.append({"key": key, "label": label, "src": rel, "file": file})
    add("fate_image", "结缘立绘", im.get("fi"))
    add("fate_face", "结缘头像", im.get("ff"))
    add("fate_chara", "结缘全身立绘", im.get("fc"))
    add("portrait", "肖像大图", im.get("pr"))
    add("portrait_detail", "肖像画", im.get("pd"))
    add("gacha_item_banner", "卡池列表横幅", im.get("gb"))
    add("legend_character_sale", "卡池详情图", im.get("gd"))
    if banner_str:
        seen = set()
        for x in str(banner_str).replace(";", ",").split(","):
            x = x.strip()
            if x.isdigit() and x not in seen:
                seen.add(x)
                n = int(x)
                add("banner_%d" % n, "卡池横幅 %05d" % n, "gacha_banner_%05d.png" % n)
    return res

def load_jobs():
    """职业数据（Data:Job/*.json）：b=职业初始加成、g=职业成长补正、m=倍率、sk=职业技能。
    wiki 的 1 级数值公式：角色.base + 职业.b + ceil((角色.growth + 职业.g) / 100)"""
    jobs = {}
    if os.path.isdir(JOBS_DIR):
        for fn in sorted(os.listdir(JOBS_DIR)):
            if not fn.endswith(".json"):
                continue
            try:
                j = json.load(open(os.path.join(JOBS_DIR, fn), encoding="utf-8"))
            except Exception:
                continue
            if not isinstance(j, dict) or "i" not in j:
                continue
            jobs[str(j["i"])] = {k: j.get(k) for k in
                                 ("i", "zh", "jp", "en", "ab", "o", "c", "al",
                                  "b", "g", "m", "sk", "sc")}
    return jobs

# --- enums (from Api/GetV2Enum) ---
RARITY = {"100": {"name": "无名的冒险者", "short": "无名"},
          "200": {"name": "普通的冒险者", "short": "一般"},
          "300": {"name": "传说的冒险者", "short": "传说"}}
RACE = {"1": "人类", "2": "精灵", "3": "矮人", "4": "兽人", "6": "妖精",
        "50": "加尔卡", "51": "休姆", "52": "艾尔凡"}
ATTRIBUTE = {"1": "火", "2": "水", "3": "风", "4": "土", "5": "光", "6": "暗",
             "7": "无", "999": "没有"}
GENDER = ["男", "女", "---"]  # 1-indexed
PERSONALITY = ["真面目", "熱血", "穏やか", "慎重", "傲慢", "臆病"]  # 1-indexed
ALIGNMENT = ["善", "中立", "恶"]  # 1-indexed
GRADE = ["无阶", "铅阶", "青铜阶", "铁阶", "钢阶", "铜阶", "银阶", "金阶",
         "白金阶", "秘银阶", "精金阶", "奥利哈尔钢阶"]  # 1-indexed
JOB = {"100": "战士", "101": "盗贼", "102": "僧侣", "103": "法师", "104": "骑士",
       "105": "忍者", "106": "武士", "107": "游侠", "108": "治愈师",
       "200": "巴斯图克的暗黑骑士", "201": "东之国的宫司", "202": "塔布纳基亚的忌讳之子",
       "800": "黑杖的法师", "801": "高大的法师", "802": "银发修女", "803": "黑杖的武士",
       "900": "流浪者"}

# 缘分（fate_type）6 种，映射到统一命名
FATE_TYPE_MAP = {"力": "力量", "智慧": "智慧", "灵巧": "灵巧",
                 "信仰心": "信仰", "信仰": "信仰",
                 "生命力": "生命", "生命": "生命", "敏捷": "敏捷"}

SKILL_INDEX = {}

def load_skill_index():
    """Load raw Skill data for resolving character skill ids -> names / passive flags."""
    idx = {}
    d = os.path.join(os.path.dirname(DATA_DIR), "wikidata", "Skill")
    if os.path.isdir(d):
        for fn in os.listdir(d):
            if not fn.endswith(".json"):
                continue
            try:
                j = json.load(open(os.path.join(d, fn), encoding="utf-8"))
            except Exception:
                continue
            if isinstance(j, dict) and "i" in j:
                idx[j["i"]] = {
                    "name": j.get("zh") or j.get("jp") or f"#{j['i']}",
                    "desc": j.get("d") or "",
                    "passive": bool(j.get("p")),
                    "kind": j.get("k"),
                }
    return idx

def _sk_item(sid, extra_skill_idx=None):
    info = (extra_skill_idx or SKILL_INDEX).get(sid) or {}
    return {"id": sid, "name": info.get("name") or f"#{sid}", "desc": info.get("desc") or ""}

def build_skill_details(j):
    """Group character skills like wiki CharacterSkillsInline:
    - unique minus inherit, split by passive flag -> 固有技能 / 角色专用技能
    - inherit deduped by name (prefer same_identifications > unique > others)
    - potential -> 潜在继承技能
    - discipline -> 克己技能 (first entry)
    """
    sk = j.get("sk") or {}
    getp = lambda sid: bool((SKILL_INDEX.get(sid) or {}).get("passive"))
    u = list(sk.get("u") or [])
    ih = list(sk.get("ih") or [])
    pt = list(sk.get("pt") or [])
    dc = sk.get("dc") or []
    same = set(sk.get("sm") or [])
    ih_set = set(ih)
    u_set = set(u)
    inherit_map = {}
    for sid in ih:
        info = SKILL_INDEX.get(sid) or {}
        nm = info.get("name") or f"#{sid}"
        score = 2 if sid in same else (1 if sid in u_set else 0)
        cur = inherit_map.get(nm)
        if cur is None or score > cur[0]:
            inherit_map[nm] = (score, sid)
    inherit = [_sk_item(sid) for _, sid in inherit_map.values()]
    unique_not_inherit = [sid for sid in u if sid not in ih_set]
    passive = [_sk_item(sid) for sid in unique_not_inherit if getp(sid)]
    active = [_sk_item(sid) for sid in unique_not_inherit if not getp(sid)]
    potential = [_sk_item(sid) for sid in pt]
    discipline = []
    if dc:
        d0 = dc[0]
        sid = d0.get("i") if isinstance(d0, dict) else d0
        it = _sk_item(sid)
        if isinstance(d0, dict) and d0.get("l") is not None:
            it["level"] = d0.get("l")
        discipline.append(it)
    return {"passive": passive, "active": active, "inherit": inherit,
            "potential": potential, "discipline": discipline}

STAT_KEYS = ["str", "int", "pie", "vit", "dex", "agi", "luk"]
STAT_LABELS = {"str": "力", "int": "智慧", "pie": "信仰心", "vit": "生命力",
               "dex": "灵巧", "agi": "敏捷", "luk": "运"}

def arr_get(a, code):
    if code is None:
        return None
    try:
        return a[int(code) - 1]
    except Exception:
        return None

def dict_get(d, code):
    return d.get(str(code)) if code is not None else None

def decode_char(j, extra_meta):
    cid = j.get("i")
    # images
    im = j.get("im") or {}
    thumb = im.get("t") or ""          # e.g. tmb_chara_01001_00_02
    thumb_file = im.get("tf") or ""    # e.g. tmb_chara_01001_00_02.png
    avatar = ""
    portrait = ""
    if thumb:
        avatar = thumb[0].upper() + thumb[1:] + "_s.png"
    if thumb_file:
        portrait = thumb_file[0].upper() + thumb_file[1:]

    # stats
    st = j.get("st") or {}
    base = st.get("b") or {}
    growth = st.get("g") or {}
    pools = st.get("p") or {}
    growth_rate = st.get("r") or []

    stats = {"base": {k: (base.get(k) or 0) for k in STAT_KEYS},
             "growth": {k: (growth.get(k) or 0) for k in STAT_KEYS},
             "pools": {
                 "hp": {"base": (pools.get("hp") or {}).get("b") or 0,
                        "growth": (pools.get("hp") or {}).get("g") or 0},
                 "mp": {"base": (pools.get("mp") or {}).get("b") or 0,
                        "growth": (pools.get("mp") or {}).get("g") or 0},
                 "sp": {"base": (pools.get("sp") or {}).get("b") or 0,
                        "growth": (pools.get("sp") or {}).get("g") or 0}}}

    # talent
    ta = j.get("ta") or {}
    talent = {"id": ta.get("i") or 0,
              "min": {k: (ta.get("lo") or {}).get(k) or 0 for k in STAT_KEYS},
              "max": {k: (ta.get("hi") or {}).get(k) or 0 for k in STAT_KEYS}}

    # jobs
    jobs = []
    for jo in (j.get("jo") or []):
        jid = jo.get("i")
        jobs.append({"id": jid, "name": dict_get(JOB, jid) or f"#{jid}",
                     "primary": bool(jo.get("p"))})

    # skills (ids only)
    sk = j.get("sk") or {}
    skills = {"unique": sk.get("u") or [], "inherit": sk.get("ih") or [],
              "potential": sk.get("pt") or [],
              "discipline": sk.get("dc") or []}

    r = j.get("r")
    rarity = dict_get(RARITY, r) or {"name": f"#{r}", "short": f"#{r}"}
    return {
        "id": cid,
        "group": j.get("g"),
        "name": j.get("zh") or "",
        "name_jp": j.get("jp") or "",
        "name_en": j.get("en") or "",
        "style": j.get("sty") or "",
        "is_default": bool(j.get("d")),
        "rarity": rarity,
        "rarity_code": r,
        "race": dict_get(RACE, j.get("ra")) or "",
        "attribute": dict_get(ATTRIBUTE, j.get("at")) or "",
        "gender": arr_get(GENDER, j.get("ge")) or "",
        "personality": arr_get(PERSONALITY, j.get("pe")) or "",
        "alignment": arr_get(ALIGNMENT, j.get("al")) or "",
        "grade": arr_get(GRADE, j.get("gr")) or "",
        "fate": j.get("fa"),
        "potential_grade": j.get("pg"),
        "jobs": jobs,
        "stats": stats,
        "talent": talent,
        "mental": j.get("me"),
        "grade_code": j.get("gr"),
        "gallery": build_gallery(j, extra_meta.get("banner")),
        "skills": skills,
        "skill_details": build_skill_details(j),
        "avatar": avatar,
        "portrait": portrait,
        "voice": (j.get("vo") or {}).get("s"),
        "voice_breakup": (j.get("vo") or {}).get("b"),
        "dialogue": (j.get("dg") or {}).get("c") or [],
        "tavern": (j.get("dg") or {}).get("t") or [],
        # readable skill names + extra from tabx meta
        "skill_names": extra_meta.get("skill_names", {}),
        "class_names": extra_meta.get("class_names", ""),
        "release_date": extra_meta.get("release_date"),
        "character_voice": extra_meta.get("character_voice"),
        "bone": extra_meta.get("bone"),
        "fate_type": FATE_TYPE_MAP.get(extra_meta.get("fate_type", ""), extra_meta.get("fate_type") or ""),
    }

def main():
    global SKILL_INDEX
    SKILL_INDEX = load_skill_index()
    print("skill index:", len(SKILL_INDEX))
    chars = []
    # load meta (from _index.json + per-char meta.json)
    index = json.load(open(os.path.join(DATA_DIR, "_index.json"), encoding="utf-8"))
    meta_by_id = {}
    for d in os.listdir(DATA_DIR):
        p = os.path.join(DATA_DIR, d)
        if os.path.isdir(p) and d not in ("_reference",):
            mp = os.path.join(p, "meta.json")
            if os.path.exists(mp):
                try:
                    m = json.load(open(mp, encoding="utf-8"))
                    meta_by_id[m.get("id")] = m
                except Exception:
                    pass

    for d in sorted(os.listdir(DATA_DIR)):
        p = os.path.join(DATA_DIR, d)
        if not os.path.isdir(p) or d in ("_reference",):
            continue
        dj = os.path.join(p, "data.json")
        if not os.path.exists(dj):
            continue
        try:
            j = json.load(open(dj, encoding="utf-8"))
        except Exception:
            continue
        cid = j.get("i")
        m = meta_by_id.get(cid) or {}
        extra = {"skill_names": {
                     "passive": m.get("passive_skill"),
                     "unique": m.get("unique_skill"),
                     "inherit": m.get("inherit_skill"),
                     "inherit2": m.get("inherit_skill2"),
                     "discipline": m.get("discipline_skill"),
                     "discipline_tags": m.get("discipline_tags"),
                 },
                 "class_names": m.get("class", ""),
                 "release_date": m.get("release_date"),
                 "character_voice": m.get("character_voice"),
                 "bone": m.get("bone"),
                 "banner": m.get("banner"),
                 "fate_type": m.get("fate_type")}
        chars.append(decode_char(j, extra))

    # 变体角色（SP/觉醒）的缘分与基本形态相同：用 group（=基本角色 id）回填空值
    fate_by_id = {c["id"]: c["fate_type"] for c in chars if c["is_default"] and c["fate_type"] and c["fate_type"] != "待补充"}
    for c in chars:
        if not c["fate_type"] or c["fate_type"] == "待补充":
            c["fate_type"] = fate_by_id.get(c["group"], c["fate_type"])

    # sort: 上线时间从新到旧（release_date 为 "##YYYY-MM-DD"，字符串降序即新到旧）
    chars.sort(key=lambda c: (c["release_date"] or "", c["id"]), reverse=True)

    data = {"characters": chars,
            "jobs": load_jobs(),
            "stat_labels": STAT_LABELS,
            "stat_keys": STAT_KEYS,
            "enums": {"rarity": RARITY, "race": RACE, "attribute": ATTRIBUTE,
                      "gender": GENDER, "personality": PERSONALITY,
                      "alignment": ALIGNMENT, "grade": GRADE, "job": JOB}}

    out = "window.CHAR_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";"
    with open(os.path.join(OUT_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write(out)
    print("characters:", len(chars))
    print("written:", os.path.join(OUT_DIR, "data.js"), len(out), "bytes")

    # also write a JSON index for image download script
    imgs = [{"id": c["id"], "name": c["name"], "avatar": c["avatar"], "portrait": c["portrait"]}
            for c in chars]
    json.dump(imgs, open(os.path.join(OUT_DIR, "_images.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("image index:", len(imgs), "chars")

if __name__ == "__main__":
    main()
