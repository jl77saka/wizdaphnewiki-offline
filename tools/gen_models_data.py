# -*- coding: utf-8 -*-
import os, glob, json, struct
from collections import Counter

RAW = r"C:\Users\36223\.myagents\projects\mino\workspace\model_thumbs_raw"
APP = r"D:\wizapp\app"
MODELS = os.path.join(APP, "models")
THUMBS = os.path.join(APP, "model_thumbs")
os.makedirs(THUMBS, exist_ok=True)

# slug: (category, 中文名, 副标题/原名, 备注)
META = {
  "abenius": ("character", "雅蓓妮斯", "Abenius", ""),
  "abenius_alt": ("character", "雅蓓妮斯（异装）", "Abenius Alt", ""),
  "adam": ("character", "亚当", "Adam", ""),
  "alex": ("character", "亚历克斯", "Alex", ""),
  "alice_alt_outfit": ("character", "爱丽丝（异装）", "Alice Alt Outfit", ""),
  "beast_thief": ("character", "无名兽人女盗贼", "Beast-Thief", "无名冒险者"),
  "berkanan": ("character", "贝卡南", "Berkanan", ""),
  "chloe": ("character", "克洛艾", "Chloe", ""),
  "chloe_summer": ("character", "克洛艾（夏日）", "Chloe Summer", ""),
  "clarissa": ("character", "克拉丽莎", "Clarissa", ""),
  "dancer_debra_t_pose": ("character", "黛波拉（舞姬 T-pose）", "Dancer Debra T-pose", "金兽的舞姬"),
  "debra": ("character", "黛波拉", "Debra", ""),
  "debra_alternate": ("character", "黛波拉（异装）", "Debra Alternate", ""),
  "eldorado": ("character", "埃尔多拉多", "Eldorado", ""),
  "elise": ("character", "艾莉赛", "Elise", ""),
  "eulalia": ("character", "欧拉莉亚", "Eulalia", ""),
  "fairie_low_poly": ("character", "妖精（Low Poly）", "Fairie Low Poly", "妖精种族"),
  "galina": ("character", "嘉莉娜", "Galina", ""),
  "gerard": ("character", "吉拉德", "Gerard", ""),
  "human_samurai": ("character", "无名人类武士", "Human Samurai", "无名冒险者"),
  "jean": ("character", "让", "Jean", ""),
  "kiriha": ("character", "切羽", "Kiriha", ""),
  "lanavaille": ("character", "拉纳维尔", "Lanavaille", ""),
  "lanavaillewana": ("character", "拉纳维尔（Wana）", "Lanavaille Wana", ""),
  "ophelia": ("character", "奥菲丽雅", "Ophelia", ""),
  "playermc": ("character", "主角（冒险者）", "Player MC", ""),
  "rinne": ("character", "凛音", "Rinne", ""),
  "rinne_alt_outfit": ("character", "凛音（异装）", "Rinne Alt Outfit", ""),
  "savia": ("character", "萨维亚", "Savia", ""),
  "shiou": ("character", "狮樱", "Shiou", ""),
  "valdor": ("character", "瓦尔多尔", "Valdor", ""),
  "winter_flut": ("character", "芙尔特（冬装）", "Winter Flut", ""),
  "yekaterina_alt_t_pose": ("character", "叶卡捷琳娜（异装 T-pose）", "Yekaterina Alt T-pose", ""),
  "ysra": ("character", "尤尔萨", "Ysra", ""),
  "yuzunamiki": ("character", "柚奈壬姬", "Yuzunamiki", ""),

  "dylanhardt": ("npc", "狄兰赫特", "Dylanhardt", "剧情角色"),
  "elmon": ("npc", "艾尔蒙", "Elmon", "剧情角色"),
  "guild_receptionist": ("npc", "公会接待员", "Guild Receptionist", "王都公会"),
  "harri": ("npc", "哈里", "Harri", "有缘人 · 彷徨的冒险者"),
  "lulunarde": ("npc", "露露娜蒂", "Lulunarde", "剧情角色"),
  "pulgritte": ("npc", "Pulgritte", "Pulgritte", "剧情角色"),
  "sister_kristel": ("npc", "修女克里斯蒂尔", "Sister Kristel", "教会修女"),
  "tessa": ("npc", "泰莎", "Tessa", "剧情角色"),

  "bonnie": ("enemy", "邦妮", "Bonnie", "敌人"),
  "clyde": ("enemy", "克莱德", "Clyde", "敌人"),
  "greater_demon": ("enemy", "大恶魔", "Greater Demon", "敌人"),
  "vernant": ("enemy", "维尔南", "Vernant", "敌人"),
}
CATS = [("character", "角色"), ("npc", "NPC"), ("enemy", "敌人")]


def glb_stats(path):
    with open(path, "rb") as f:
        f.read(12)
        clen, ctype = struct.unpack("<II", f.read(8))
        j = json.loads(f.read(clen))
    tris = 0
    for m in j.get("meshes", []):
        for pr in m.get("primitives", []):
            if "indices" in pr:
                tris += j["accessors"][pr["indices"]]["count"] // 3
    return {"triangles": tris, "meshes": len(j.get("meshes", [])), "materials": len(j.get("materials", [])), "textures": len(j.get("images", []))}


def slugify(stem):
    ix = stem.find("_wizard")
    if ix > 0:
        stem = stem[:ix]
    stem = stem.replace("-", "_")
    while "__" in stem:
        stem = stem.replace("__", "_")
    return stem.strip("_")


raws = {}
for f in glob.glob(os.path.join(RAW, "*.png")):
    stem = slugify(os.path.basename(f)[:-4])
    raws[stem] = f


def find_raw(slug):
    if slug in raws:
        return raws[slug]
    cand = slug.replace("_", "")
    for k, v in raws.items():
        if k.replace("_", "") == cand:
            return v
    return None


files = sorted(glob.glob(os.path.join(MODELS, "*.glb")))
items = []
missing = []
for fp in files:
    base = os.path.basename(fp)
    slug = slugify(base[:-4])
    if slug not in META:
        missing.append((base, slug))
        continue
    cat, name, sub, note = META[slug]
    raw = find_raw(slug)
    if not raw:
        missing.append((base, slug, "NO_THUMB"))
        continue
    items.append({"id": slug, "file": "models/" + base, "thumb": "model_thumbs/" + slug + ".webp", "raw": raw,
                  "category": cat, "name": name, "sub": sub, "note": note, "size": os.path.getsize(fp), **glb_stats(fp)})

print("matched:", len(items), "missing:", missing)
if missing:
    raise SystemExit(1)

from PIL import Image
for it in items:
    im = Image.open(it.pop("raw")).convert("RGB").resize((320, 320), Image.LANCZOS)
    im.save(os.path.join(APP, it["thumb"]), "WEBP", quality=82, method=6)

order = {c[0]: i for i, c in enumerate(CATS)}
items.sort(key=lambda x: (order[x["category"]], x["name"], x["sub"]))

manifest = {
    "attribution": {
        "title": "Tessa - Wizardry Variants Daphne",
        "author": "fiststate",
        "url": "https://skfb.ly/pH7X7",
        "license": "Creative Commons Attribution (CC BY 4.0)",
        "licenseUrl": "http://creativecommons.org/licenses/by/4.0/",
        "text_en": '"Tessa - Wizardry Variants Daphne" (https://skfb.ly/pH7X7) by fiststate is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).',
    },
    "categories": [{"id": c[0], "label": c[1]} for c in CATS],
    "models": items,
}
out = os.path.join(APP, "data_models.js")
with open(out, "w", encoding="utf-8") as f:
    f.write("window.MODEL_DATA = " + json.dumps(manifest, ensure_ascii=False, indent=1) + ";\n")

print(Counter(x["category"] for x in items), "total size MB:", round(sum(x["size"] for x in items) / 1048576, 1))
thumbs = glob.glob(os.path.join(THUMBS, "*.webp"))
print("thumbs:", len(thumbs), "kB:", round(sum(os.path.getsize(t) for t in thumbs) / 1024))
