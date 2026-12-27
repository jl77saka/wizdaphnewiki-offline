# -*- coding: utf-8 -*-
"""Generate JS data files for skill / equipment / item / relic / enemy viewers
from D:\\wizapp\\wikidata (raw Data namespace dumps).
"""
import os, json, re, math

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

def ename(table, code, default="—"):
    if code is None:
        return default
    v = table.get(str(code)) if isinstance(table, dict) else None
    if v is None:
        return f"#{code}"
    if isinstance(v, dict):
        return v.get("name") or v.get("name_jp") or v.get("name_en") or f"#{code}"
    return str(v)

ENUM = load("Enum.json")
EFFECT = load("EffectKind.json")

STAT_NAME = {
    1: "攻击力", 2: "魔力", 3: "神力", 4: "防御力", 5: "法术防御力", 6: "抵抗",
    7: "会心", 8: "会心回避", 9: "探知", 10: "陷阱解除", 11: "陷阱回避",
    12: "行动速度", 13: "回避", 14: "命中", 20: "力量", 21: "智慧",
    22: "信仰心", 23: "生命力", 24: "敏捷", 25: "灵巧", 26: "运气",
    27: "等级", 28: "当前HP", 29: "最大HP",
}

def write_js(name, var, obj):
    s = f"window.{var} = " + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + ";"
    p = os.path.join(OUT, name)
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)
    print(f"written {name}: {len(s)/1024/1024:.2f} MB")

# ------------------------------------------------------------------ skills
def decode_damage(d):
    rf = d.get("rf")
    r2 = d.get("r2")
    return {
        "attack_rate": d.get("ar"), "attack_rate_both_hands": d.get("a2"),
        "add_damage_rate": d.get("ad"), "add_critical_rate": d.get("cr"),
        "valid_cap_parameter_value": d.get("vc"),
        "valid_cap_parameter_value_both_hands": d.get("v2"),
        "valid_start_parameter_value": d.get("vs"),
        "attack_type": d.get("at"),
        "reference_parameter": rf,
        "reference_parameter_name": STAT_NAME.get(rf) if rf is not None else None,
        "reference_parameter_2": r2,
        "reference_parameter_2_name": STAT_NAME.get(r2) if r2 is not None else None,
        "damage_type": d.get("dt"),
        "damage_type_name": ename(ENUM.get("damage_type"), d.get("dt")),
        "aptitude_ids": d.get("ap") or [],
        "fixed_damage": d.get("fd"), "hit_rate": d.get("hr"),
        "damage_count": d.get("dc"), "only_once": bool(d.get("oo")),
        "target": d.get("tg"),
        "target_text": ename(ENUM.get("target"), d.get("tg")),
    }

_FROM_MAP = {"d": "damage", "g": "effect_group", "a": "attack_start"}

_SB_OPT = {
    "reference_parameter": "rp", "reference_parameter_rate": "rr",
    "abnormal_valid_start_parameter_value": "as", "abnormal_valid_cap_parameter_value": "ac",
    "calc_reference_parameter": "cp", "calc_reference_parameter_2": "c2",
    "calc_reference_parameter_rate": "cq", "calc_reference_parameter_rate_2": "c3",
    "calc_valid_cap_parameter_value": "cc", "calc_valid_start_parameter_value": "cv",
    "reference_resist": "rs",
}

def decode_sub_effect(sb, sub_kinds=None):
    k = sb.get("k")
    kd = EFFECT.get(str(k)) or {}
    if sub_kinds is not None and k is not None:
        sub_kinds.add(k)
    params = sb.get("p") or []
    plabels = kd.get("params") or []
    out = {
        "kind": k, "kind_name": kd.get("name") or f"#{k}",
        "params": params,
        "param_labels": [plabels[i] if i < len(plabels) else f"参数{i+1}" for i in range(len(params))],
        "strength": sb.get("s"), "turn": sb.get("t"),
        "target": sb.get("g"),
        "target_text": ename(ENUM.get("target"), sb.get("g")),
        "from": _FROM_MAP.get(sb.get("f"), sb.get("f")),
    }
    for long, short in _SB_OPT.items():
        if sb.get(short) is not None:
            out[long] = sb.get(short)
    if sb.get("fa"):
        out["force_apply"] = True
    if sb.get("tr"):
        out["target_race_ids"] = sb.get("tr")
    if sb.get("xp"):
        out["extension_params"] = sb.get("xp")
    if sb.get("cs"):
        out["child_sub_effects"] = [decode_sub_effect(c) for c in sb.get("cs") or [] if isinstance(c, dict)]
    if sb.get("xe"):
        out["extension_effects"] = [decode_sub_effect(c) for c in sb.get("xe") or [] if isinstance(c, dict)]
    if isinstance(sb.get("pr"), dict) and sb.get("pr"):
        out["param_refs"] = {str(kk): decode_sub_effect(vv) for kk, vv in sb.get("pr").items() if isinstance(vv, dict)}
    if sb.get("sx"):
        out["step_replace"] = [{"step": x.get("s"), "effects": [decode_sub_effect(c) for c in x.get("e") or [] if isinstance(c, dict)]} for x in sb.get("sx") or [] if isinstance(x, dict)]
    return out

def decode_action(a, sub_kinds=None):
    return {
        "id": a.get("i"),
        "name": a.get("zh") or a.get("name") or "",
        "name_jp": a.get("jp") or "",
        "damage": [decode_damage(d) for d in a.get("dm") or []],
        "sub_effects": [decode_sub_effect(s, sub_kinds) for s in a.get("sb") or []],
    }

def decode_skill(j):
    levels = []
    sub_kinds = set()
    for idx, lv in enumerate(j.get("lv") or []):
        dms = [decode_damage(d) for d in lv.get("dm") or []]
        sbs = [decode_sub_effect(sb, sub_kinds) for sb in lv.get("sb") or []]
        acts = [decode_action(a) for a in lv.get("ac") or []]
        lv_out = {
            "level": lv.get("l", idx + 1),
            "cost": lv.get("c"),
            "cost_kind": lv.get("ck"),
            "cost_kind_name": ename(ENUM.get("cost_kind"), lv.get("ck")),
            "use_timing": lv.get("ut"),
            "use_timing_name": ename(ENUM.get("use_timing"), lv.get("ut")),
            "use_limit": lv.get("ul"),
            "hate": lv.get("ht"),
            "range_type": lv.get("rt"),
            "skill_condition_ids": lv.get("cd") or None,
            "description": lv.get("d"),
            "name": lv.get("nm"),
            "damage": dms,
            "sub_effects": sbs,
        }
        if acts:
            lv_out["actions"] = acts
        ats = lv.get("at") or []
        if ats:
            lv_out["activate_timing"] = [{
                "timing": a.get("tm"),
                "conditions": [{"kind": c.get("k"), "kind_name": c.get("kn"), "params": c.get("p") or [], "is_reverse": bool(c.get("r"))} for c in a.get("cd") or [] if isinstance(c, dict)],
            } for a in ats]
        levels.append(lv_out)
    learn = [{"job": x.get("j"), "get_lv": x.get("l")} for x in (j.get("ln") or [])]
    # chain name: longest sequence of distinct action names
    chain = None
    best = []
    for lv in j.get("lv") or []:
        acts = lv.get("ac") or []
        if len(acts) < 2:
            continue
        names = [((a.get("zh") or a.get("nm") or a.get("name") or "")).strip() for a in acts]
        if any(not n for n in names):
            continue
        ded = [n for i, n in enumerate(names) if i == 0 or n != names[i-1]]
        if len(ded) > 1 and len(ded) > len(best):
            best = ded
    if len(best) > 1:
        chain = "→".join(best)
    return {
        "id": j.get("i"),
        "name": j.get("zh") or "",
        "name_jp": j.get("jp") or "",
        "name_en": j.get("en") or "",
        "kind": j.get("k"),
        "kind_name": ename(ENUM.get("skill_kind"), j.get("k")),
        "max_level": j.get("ml"),
        "passive": bool(j.get("p")),
        "player": bool(j.get("pl")),
        "level0": bool(j.get("l0")),
        "sources": j.get("s") or [],
        "jobs": j.get("j") or [],
        "learn": learn,
        "job_limited": j.get("jl") or [],
        "equipment_limited": j.get("el") or [],
        "tags": j.get("tg") or [],
        "summons": j.get("sm") or [],
        "description": j.get("d") or "",
        "detail_description": j.get("d2") or "",
        "description_lang": j.get("dl") or "",
        "chain_name": chain,
        "sub_kinds": sorted(x for x in sub_kinds if x is not None),
        "levels": levels,
    }

def gen_skills():
    raw = load_dir("Skill")
    skills = [decode_skill(j) for j in raw]
    skills.sort(key=lambda s: s["id"] or 0)
    # enemy names keyed by category id (for summon effect params)
    enemy_names = {}
    for ej in load_dir("Enemy"):
        if ej.get("i") is not None:
            enemy_names[str(ej.get("i"))] = ej.get("zh") or ej.get("jp") or ""
    effect_kinds = {str(k): {"name": v.get("name"), "params": v.get("params")} for k, v in EFFECT.items()}
    out = {
        "skills": skills,
        "effectKinds": effect_kinds,
        "enums": {
            "skill_kind": ENUM.get("skill_kind"),
            "cost_kind": ENUM.get("cost_kind"),
            "use_timing": ENUM.get("use_timing"),
            "damage_type": ENUM.get("damage_type"),
            "target": ENUM.get("target"),
            "equipment_type": ENUM.get("equipment_type"),
            "race": ENUM.get("race"),
            "enemy_species": ENUM.get("enemy_species"),
            "job": ENUM.get("job"),
            "attribute": ENUM.get("attribute"),
            "enemy_names": enemy_names,
        },
    }
    write_js("data_skill.js", "SKILL_DATA", out)
    return raw

# ------------------------------------------------------------------ equipment
STAT_KEY_MAP = {
    "at": "atk", "c": "c", "mg": "mag", "dv": "div", "df": "def", "md": "mdef",
    "sp": "spe", "ac": "acc", "sr": "sur", "ev": "eva", "rs": "res",
    "dt": "det", "dp": "dtrap", "et": "etrap",
}
STAT_KEYS = ["atk", "c", "mag", "div", "def", "mdef", "spe", "acc", "sur", "eva", "res", "det", "dtrap", "etrap"]

def map_stats(d):
    return {k: (d or {}).get(v, 0) for v, k in STAT_KEY_MAP.items()}

def parse_base_stat_lua():
    p = r"E:\Mino\workspace\module_Api_GetV2Equipment.lua"
    t = open(p, encoding="utf-8").read()
    m = re.search(r"baseStat = \{(.*?)\n        \}\n    \}", t, re.S)
    body = m.group(1) if m else ""
    res = {}
    for mm in re.finditer(r"\['([^']+)'\]\s*=\s*\{([^}]*)\}", body):
        name, inner = mm.group(1), mm.group(2)
        d = {}
        for kv in re.finditer(r"(\w+)\s*=\s*(-?\d+)", inner):
            d[kv.group(1)] = int(kv.group(2))
        res[name] = d
    return res

def gen_equip(raw_skills):
    skill_map = {}
    for j in load_dir("Skill"):
        skill_map[j.get("i")] = {"name": j.get("zh") or j.get("jp") or "", "desc": j.get("d") or j.get("d2") or "", "kind": j.get("k")}

    extra = load("EquipmentExtra.tabx")
    ex_fields = [f["name"] for f in extra["schema"]["fields"]]
    extra_by_id = {}
    for row in extra["data"]:
        d = dict(zip(ex_fields, row))
        extra_by_id[str(d["id"])] = d

    tabx = load("Equipment.tabx")
    tx_fields = [f["name"] for f in tabx["schema"]["fields"]]
    tabx_by_id = {}
    tabx_by_name = {}
    for row in tabx["data"]:
        d = dict(zip(tx_fields, row))
        tabx_by_id[str(d["id"])] = d
        if d.get("n"):
            tabx_by_name[d["n"]] = d

    equipments = []
    for j in load_dir("Equipment"):
        cid = j.get("ci")
        ex = extra_by_id.get(str(j.get("i"))) or {}
        tx = None
        if cid is not None and str(cid) in tabx_by_id:
            tx = tabx_by_id[str(cid)]
        if tx is None and j.get("zh") in tabx_by_name:
            tx = tabx_by_name[j["zh"]]
        tx = tx or {}

        sou = ex.get("sou") if ex.get("sou") not in (None, "") else tx.get("sou")
        if sou is None:
            sou_list = []
        elif isinstance(sou, list):
            sou_list = sou
        else:
            sou_list = [str(sou)]
        soucate = ex.get("soucate")
        if soucate in (None, 0) and tx.get("soucate") not in (None, 0):
            soucate = tx.get("soucate")

        skills = []
        for s in j.get("sk") or []:
            sid = s.get("i")
            info = skill_map.get(sid) or {}
            skills.append({"id": sid, "level": s.get("l"), "name": info.get("name") or f"#{sid}",
                           "desc": info.get("desc") or ""})
        traits = [{"id": t.get("i"), "level": t.get("l"), "name": t.get("zh") or "", "desc": t.get("d") or ""}
                  for t in (j.get("tr") or [])]
        set_skills = []
        for s in j.get("ss") or []:
            info = skill_map.get(s.get("si")) or {}
            set_skills.append({
                "id": s.get("i"), "skill_id": s.get("si"), "skill_name": s.get("sn") or info.get("name") or "",
                "desc": info.get("desc") or "",
                "require_count": s.get("rc"), "max_level": s.get("ml"), "add_skill_level": s.get("al"),
            })

        levels = []
        for lv in j.get("lv") or []:
            row = {"level": lv.get("l")}
            row.update(map_stats(lv))
            levels.append(row)

        over_rank = []
        for o in j.get("or") or []:
            over_rank.append({
                "rank": o.get("r"), "level": o.get("l"), "cost": o.get("co"),
                "atk": o.get("at", 0), "mag": o.get("mg", 0), "div": o.get("dv", 0),
                "def": o.get("df", 0), "mdef": o.get("md", 0),
            })

        shop = []
        for s in j.get("sh") or []:
            shop.append({
                "shop_name": s.get("sn"), "shop_kind": s.get("k"), "price": s.get("p"),
                "currency": s.get("cu"), "currency_name": s.get("cn"), "quantity": s.get("q"),
                "limit_kind": s.get("lk"), "limit_num": s.get("ln"), "condition": s.get("cd"),
                "town": s.get("t"), "point_shop_id": s.get("ps"),
                "start_at": s.get("sa"), "end_at": s.get("ea"),
            })

        equipments.append({
            "id": j.get("i"),
            "name": j.get("zh") or "",
            "name_jp": j.get("jp") or "",
            "name_en": j.get("en") or "",
            "category": j.get("c") or "",
            "type_id": j.get("ti"),
            "type": j.get("ty") or "",
            "part": j.get("pt"),
            "rank": j.get("r") or 0,
            "collection_id": cid,
            "element": j.get("el"),
            "element_name": j.get("eln") or "",
            "special": bool(j.get("sp")),
            "note": j.get("nt") or "",
            "list_icon": j.get("li") or "",
            "icon": j.get("ic") or "",
            "soucate": soucate or 0,
            "sou": sou_list,
            "desc": tx.get("desc") or "",
            "req": tx.get("req") or "",
            "fa_can": j.get("fc") if j.get("fc") is not None else (tx.get("fa_can") or 0),
            "fa_sk": j.get("fs") or tx.get("fa_sk") or "",
            "fa_sk_desc": j.get("fd") or "",
            "job_limited": j.get("jl") or [],
            "race_limited": j.get("rl") or [],
            "reinforce_max": j.get("rm") or 0,
            "stats": map_stats(j.get("st")),
            "max_stats": map_stats(j.get("mx")),
            "skills": skills,
            "traits": traits,
            "set_skills": set_skills,
            "levels": levels,
            "over_rank": over_rank,
            "shop": shop,
        })

    base_stat = parse_base_stat_lua()
    out = {
        "equipments": equipments,
        "baseStat": base_stat,
        "statKeys": STAT_KEYS,
        "enums": {
            "attribute": ENUM.get("attribute"),
            "job": ENUM.get("job"),
            "race": ENUM.get("race"),
        },
    }
    write_js("data_equip.js", "EQUIP_DATA", out)

# ------------------------------------------------------------------ items
ITEM_TYPE_GROUP = {
    "Item::Expendable": "其他消耗品", "Item::NamedExpendable": "其他消耗品",
    "Item::InheritSkill": "技能书", "Item::LimitedSkillLevelup": "技能书",
    "Item::JobChangeable": "转职书", "Item::JobReturnable": "转职书",
    "Item::Relic": "遗物", "Item::EquipmentSubEffectChange": "精炼石",
    "Item::VipPass": "通行证", "Item::MissionPass": "通行证",
}
JUNK_GROUP_NAME = {"角色抽卡": "骨头", "装备抽卡": "杂物", "未分类": "未分类"}

def item_type_group(j):
    ty = j.get("ty") or ""
    g = ITEM_TYPE_GROUP.get(ty)
    if g == "其他消耗品" and j.get("cg") == "消耗品":
        return None
    return g

def item_display_group(j):
    cg = j.get("cg")
    if cg:
        return cg
    jg = j.get("jg")
    if jg and jg != "未分类":
        return JUNK_GROUP_NAME.get(jg, jg)
    return item_type_group(j) or "未分类"

def item_unclassified(j):
    return (not j.get("cg")) and ((not j.get("jg")) or j.get("jg") == "未分类") and item_type_group(j) is None

def gen_items():
    items = []
    for j in load_dir("Item"):
        items.append({
            "id": j.get("i"),
            "name": j.get("zh") or "",
            "name_jp": j.get("jp") or "",
            "name_en": j.get("en") or "",
            "type": j.get("ty") or "",
            "type_name": (j.get("ty") or "").replace("Item::", ""),
            "category": j.get("c") or "",
            "desc": j.get("d") or "",
            "desc_lang": j.get("dl") or "",
            "icon": j.get("ic") or "",
            "list_icon": j.get("li") or "",
            "value": j.get("v") or 0,
            "sort_id": j.get("so") or 0,
            "use_skill": j.get("sk") or None,
            "shop": j.get("sh") or [],
            "relic": j.get("re") or None,
            "collection_group": j.get("cg") or "",
            "collection": j.get("col") or None,
            "junk_group": j.get("jg") or "",
            "group": item_display_group(j),
            "unclassified": bool(item_unclassified(j)),
            "fishing": j.get("fi") or None,
        })
    items.sort(key=lambda x: (x["id"] or 0))
    out = {"items": items}
    write_js("data_item.js", "ITEM_DATA", out)

# ------------------------------------------------------------------ relics
def gen_relics():
    skill_map = {j.get("i"): (j.get("zh") or j.get("jp") or "") for j in load_dir("Skill")}
    relics = []
    for j in load_dir("Relic"):
        inc = j.get("u") or []
        dec = j.get("d") or []
        relics.append({
            "id": j.get("i"),
            "name": j.get("zh") or "",
            "brew": j.get("b") or "",
            "power": j.get("p") or "",
            "skill_id": j.get("sk"),
            "skill_name": skill_map.get(j.get("sk")) or "",
            "align": j.get("a") or "",
            "grade": j.get("g") or 0,
            "icon": j.get("ic") or "",
            "inc": inc if isinstance(inc, list) else [inc],
            "dec": dec if isinstance(dec, list) else [dec],
        })
    relics.sort(key=lambda x: x["id"] or 0)
    out = {"relics": relics}
    write_js("data_relic.js", "RELIC_DATA", out)

# ------------------------------------------------------------------ enemies
ENEMY_KIND_NAME = {0: "普通", 1: "强化1", 2: "强化2", 3: "首领", 4: "强敌"}
ENEMY_SIZE_NAME = {1: "小型", 2: "中型", 3: "大型", 4: "特大"}

def map_enemy_variant(v):
    lv = v.get("lv")
    if isinstance(lv, list):
        lm, lx = (lv + [None, None])[:2]
    elif isinstance(lv, dict):
        lm, lx = lv.get("min"), lv.get("max")
    else:
        lm = lx = None
    return {
        "id": v.get("i"),
        "name": v.get("zh") or v.get("name") or "",
        "name_jp": v.get("jp") or v.get("name_jp") or "",
        "name_en": v.get("en") or v.get("name_en") or "",
        "thumbnail": v.get("th") or "",
        "kind": v.get("k"),
        "kind_name": ENEMY_KIND_NAME.get(v.get("k"), f"#{v.get('k')}" if v.get("k") is not None else ""),
        "level_min": lm, "level_max": lx,
        "attribute": v.get("at") or v.get("ar") or [],
        "attack_attribute": v.get("aa") or [],
        "weak": v.get("wk") or [],
        "characteristics": v.get("ch") or [],
        "skills": v.get("sk") or [],
        "stats": v.get("st") or {},
        "resist": v.get("rs") or {},
        "freeze": v.get("fz") or {},
    }

def gen_enemies():
    skill_map = {j.get("i"): (j.get("zh") or j.get("jp") or "") for j in load_dir("Skill")}
    enemies = []
    used_skills = set()
    for j in load_dir("Enemy"):
        lv = j.get("lv") or {}
        variants = [map_enemy_variant(v) for v in (j.get("v") or [])]
        for sid in (j.get("sk") or []):
            used_skills.add(sid)
        for v in (j.get("v") or []):
            for sid in (v.get("sk") or []):
                used_skills.add(sid)
        enemies.append({
            "id": j.get("i"),
            "no": j.get("n"),
            "book": j.get("bk"),
            "name": j.get("zh") or "",
            "name_jp": j.get("jp") or "",
            "name_en": j.get("en") or "",
            "thumbnail": j.get("th") or "",
            "boss": bool(j.get("b")),
            "race": j.get("ra"),
            "lineage": j.get("li"),
            "size": j.get("sz"),
            "size_name": ENEMY_SIZE_NAME.get(j.get("sz"), ""),
            "attack_type": j.get("at"),
            "damage_type": j.get("dt"),
            "attribute": j.get("ar") or [],
            "attack_attribute": j.get("aa") or [],
            "weak": j.get("wk") or [],
            "characteristics": j.get("ch") or [],
            "gimmicks": j.get("gm") or [],
            "kinds": j.get("ks") or [],
            "kind_names": [ENEMY_KIND_NAME.get(k, f"#{k}") for k in (j.get("ks") or [])],
            "level_min": lv.get("lo"), "level_max": lv.get("hi"),
            "fly": bool(j.get("f")),
            "body_size": j.get("bs") or [],
            "resist": j.get("rs") or {},
            "freeze": j.get("fz") or {},
            "skills": j.get("sk") or [],
            "variants": variants,
        })
    enemies.sort(key=lambda e: (e["no"] is None, e["no"] or 0, e["id"] or 0))
    out = {
        "enemies": enemies,
        "skill_names": {str(sid): skill_map.get(sid) or f"#{sid}" for sid in sorted(used_skills)},
        "enums": {
            "attribute": ENUM.get("attribute"),
            "enemy_species": ENUM.get("enemy_species"),
            "enemy_characteristic": ENUM.get("enemy_characteristic"),
            "target": ENUM.get("target"),
        },
    }
    write_js("data_enemy.js", "ENEMY_DATA", out)

def main():
    raw_skills = gen_skills()
    gen_equip(raw_skills)
    gen_items()
    gen_relics()
    gen_enemies()

if __name__ == "__main__":
    main()
