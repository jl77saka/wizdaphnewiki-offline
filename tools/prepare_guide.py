# -*- coding: utf-8 -*-
"""Prepare offline guide pages:
- download & optimize images referenced by rendered wiki pages
- rewrite internal links / image paths, sanitize HTML
- build guide index (groups) -> app/data_guide.js
"""
import os, re, json, hashlib, time, urllib.parse, threading
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests
from bs4 import BeautifulSoup, Comment
from PIL import Image

WIKI_PAGES = r"D:\wizapp\wikidata\wiki_pages"
RAW_DIR = os.path.join(WIKI_PAGES, "raw")
HTML_DIR = os.path.join(WIKI_PAGES, "html")
IMG_RAW = os.path.join(WIKI_PAGES, "img_raw")
APP = r"D:\wizapp\app"
GUIDE_OUT = os.path.join(APP, "guide")
IMG_OUT = os.path.join(APP, "guide_img")
for d in (IMG_RAW, GUIDE_OUT, IMG_OUT):
    os.makedirs(d, exist_ok=True)

BASE_WIKI = "https://wizdaphne.huijiwiki.com"

TITLES = json.load(open(r"C:\Users\36223\.myagents\projects\mino\workspace\allpages_main.json", encoding="utf-8"))
SAFE = lambda t: re.sub(r'[\\/:*?"<>|]', "_", t).strip() or "page"

def load_raw(t):
    return open(os.path.join(RAW_DIR, SAFE(t) + ".txt"), encoding="utf-8").read()

def load_html(t):
    return open(os.path.join(HTML_DIR, SAFE(t) + ".html"), encoding="utf-8").read()

# ---------------------------------------------------------------- categories
char_titles = set(t for t in TITLES if "角色基本信息" in load_raw(t))
TOOL_TITLES = {"DataSearcher", "DataSearcherV2", "DropRecorder"}

# character title -> id mapping from data.js
def load_char_map():
    s = open(os.path.join(APP, "data.js"), encoding="utf-8").read()
    data = json.loads(s[s.index("=") + 1:].strip().rstrip(";"))
    chars = data["characters"]
    m = {}
    for c in chars:
        st = c.get("style") or ""
        if st and st != "基本":
            m.setdefault(st + c["name"], c["id"])
    for c in chars:
        if c.get("is_default"):
            m.setdefault(c["name"], c["id"])
    for c in chars:
        m.setdefault(c["name"], c["id"])
    return m

CHAR_MAP = load_char_map()
print("char titles:", len(char_titles), "mapped:", len(CHAR_MAP))

# ---------------------------------------------------------------- images
def collect_img_urls():
    urls = set()
    for t in TITLES:
        h = load_html(t)
        for m in re.finditer(r'<img[^>]+src="([^"]+)"', h):
            u = m.group(1)
            if u.startswith("//"):
                u = "https:" + u
            if u.startswith("http"):
                urls.add(u)
    return sorted(urls)

def ext_of(url):
    path = urllib.parse.urlparse(url).path
    e = os.path.splitext(path)[1].lower().lstrip(".")
    if e in ("png", "jpg", "jpeg", "webp", "gif"):
        return e
    return "png"

def url_id(url):
    return hashlib.md5(url.encode("utf-8")).hexdigest()

local = threading.local()
def sess():
    if not hasattr(local, "s"):
        local.s = requests.Session()
    return local.s

def download_img(url):
    base = url_id(url)
    # already optimized?
    for cand in (base + ".webp", base + ".gif"):
        if os.path.exists(os.path.join(IMG_OUT, cand)) and os.path.getsize(os.path.join(IMG_OUT, cand)) > 0:
            return url, cand
    raw_p = os.path.join(IMG_RAW, base + "." + ext_of(url))
    ok = os.path.exists(raw_p) and os.path.getsize(raw_p) > 0
    if not ok:
        for attempt in range(3):
            try:
                r = sess().get(url, impersonate="chrome", timeout=40)
                if r.status_code == 200 and len(r.content) > 50:
                    with open(raw_p, "wb") as f:
                        f.write(r.content)
                    ok = True
                    break
            except Exception:
                pass
            time.sleep(0.8 * (attempt + 1))
    if not ok:
        return url, None
    # optimize
    try:
        with Image.open(raw_p) as im:
            fmt = (im.format or "").upper()
            if fmt == "GIF":
                out = base + ".gif"
                with open(os.path.join(IMG_OUT, out), "wb") as f:
                    f.write(open(raw_p, "rb").read())
                return url, out
            im.load()
            w, h = im.size
            maxw = 1100
            if w > maxw:
                im = im.resize((maxw, max(1, int(h * maxw / w))), Image.LANCZOS)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA")
            out = base + ".webp"
            im.save(os.path.join(IMG_OUT, out), "WEBP", quality=80, method=4)
            return url, out
    except Exception as e:
        print("IMG OPT ERR", url[:80], e)
        return url, None

def prepare_images():
    urls = collect_img_urls()
    print("unique img urls:", len(urls))
    mapping = {}
    t0 = time.time(); fails = []
    with ThreadPoolExecutor(12) as ex:
        for url, local_name in ex.map(download_img, urls):
            if local_name:
                mapping[url] = "guide_img/" + local_name
            else:
                fails.append(url)
    print("images ok:", len(mapping), "fails:", len(fails), fails[:5], f"t={time.time()-t0:.0f}s")
    json.dump(mapping, open(os.path.join(WIKI_PAGES, "img_map.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    return mapping

# ---------------------------------------------------------------- classify
GROUPS_ORDER = ["入门与导航", "迷宫与地图攻略", "委托与任务", "高难与活动", "有缘人", "职业与技能", "系统与机制", "特效装备", "成就与其它"]

NAV_PAGES = ["首页", "食用指南", "新人冒险家手册", "节奏榜", "角色严选指南", "刷本推荐", "强化速查表", "经验速查表", "装备强化思路"]
MAZE_MAIN_ORDER = ["地下城", "初始的奈落", "初始的奈落流程攻略", "初始的奈落全分支",
                   "贸易水路", "贸易水路流程攻略", "贸易水路全分支",
                   "不落的要塞", "不落的要塞流程攻略", "不落的要塞全分支",
                   "豪雪地带", "豪雪地带流程攻略", "豪雪地带全分支", "豪雪地带固定宝箱", "古城遗迹"]
CLASS_PAGES = ["战士", "盗贼", "僧侣", "法师", "骑士", "忍者", "武士", "游侠", "治愈师", "特殊职业",
               "东之国的宫司", "塔布纳基亚的忌讳之子", "巴斯图克的暗黑骑士", "银发修女", "黑杖的法师", "黑杖的武士", "高大的法师"]
TRIAL_PAGES = ["铅阶试炼", "青铜阶试炼", "铁阶试炼", "钢阶试炼", "银阶试炼", "铜阶试炼"]
BOSS_PAGES = ["大异形守门人", "大异形戈弗罗", "大异形梅尔吉娜与奥克多纳拉斯", "大异形赫尔穆特", "独眼巨人", "雪山独眼巨人", "宝箱怪", "黄金宝箱怪"]
SYS_ORDER = ["状态", "能力值", "能力值被动", "减伤被动", "意志力", "异常状态耐性", "速度和回合", "转职", "克己", "同化",
             "诅咒之轮", "角色死亡", "装备", "可刷新奖励", "固定周期奖励", "公会点数", "奥尔格宝石", "官网商店免费石领取方法",
             "仓库整理", "派遣", "哈肯", "徒弟训练场", "心器之渊", "断绝之砦", "妖精", "好感度与提升方法"]

def classify(t):
    if t in NAV_PAGES or t.startswith("新人冒险家手册/"):
        return "入门与导航"
    if t.startswith("委托/") or t == "委托" or t.startswith("悬赏令") or t.startswith("遗物酒") or t.startswith("钓鱼"):
        return "委托与任务"
    if t.startswith("有缘人") or t in ("冒险者有缘人", "好感度与提升方法"):
        return "有缘人"
    if t.startswith("地下城") or t in ("初始的奈落", "初始的奈落流程攻略", "初始的奈落全分支",
                                      "贸易水路", "贸易水路流程攻略", "贸易水路全分支",
                                      "不落的要塞", "不落的要塞流程攻略", "不落的要塞全分支",
                                      "豪雪地带", "豪雪地带流程攻略", "豪雪地带全分支", "豪雪地带固定宝箱", "古城遗迹"):
        return "迷宫与地图攻略"
    if t.startswith("强敌") or t.startswith("英雄战域") or t in BOSS_PAGES or t in TRIAL_PAGES:
        return "高难与活动"
    if t.startswith("专属技能") or t in CLASS_PAGES or t in ("继承技能", "能力值被动", "减伤被动", "主角性格与初始属性设定"):
        return "职业与技能"
    if t.startswith("特效装备"):
        return "特效装备"
    if t in ("成就", "倒霉玩家A") or t.startswith("攻略/"):
        return "成就与其它"
    return "系统与机制"

def page_sort_index(t):
    if t in MAZE_MAIN_ORDER:
        return (0, MAZE_MAIN_ORDER.index(t), t)
    if t in SYS_ORDER:
        return (0, SYS_ORDER.index(t), t)
    if t in NAV_PAGES:
        return (0, NAV_PAGES.index(t), t)
    if "/" in t:
        return (1, 0, t)
    return (0, 1000, t)

# ---------------------------------------------------------------- link rewriting
def norm_title(s):
    s = urllib.parse.unquote(s or "").strip()
    s = s.replace("_", " ")
    s = re.sub(r"\s+", " ", s)
    return s

ALL_NORM = {}
for t in TITLES:
    ALL_NORM[norm_title(t)] = t

TAB_MAP = {
    "character": "character", "skill": "skill", "weapon": "weapon", "armor": "armor",
    "fairy": "fairy", "junk": "junk", "achievement": "achievement", "item": "item",
    "shop": "shop", "relic": "relic", "enemy": "enemy", "map": "map",
    "enemypool": "enemyPool", "blessing": "blessing", "equipment": "weapon",
}

def app_nav_for_tool(title, href):
    if title == "DropRecorder":
        return "timer"
    q = urllib.parse.parse_qs(urllib.parse.urlparse(href).query)
    tab = (q.get("tab") or q.get("v2tab") or [""])[0].strip().lower()
    if not tab:
        return "wiki:character"
    return "wiki:" + TAB_MAP.get(tab, "character")

def parse_internal_href(href):
    """Return (title, anchor) if href points to a page on this wiki, else None."""
    if not href:
        return None
    if href.startswith("#"):
        return None
    u = urllib.parse.urlparse(href)
    if href.startswith("/wiki/"):
        path = href[6:]
    elif u.netloc in ("wizdaphne.huijiwiki.com", "www.wizdaphne.huijiwiki.com") and u.path.startswith("/wiki/"):
        path = u.path[6:]
    elif href.startswith("/index.php") or (u.netloc in ("wizdaphne.huijiwiki.com", "www.wizdaphne.huijiwiki.com") and u.path == "/index.php"):
        q = urllib.parse.parse_qs(u.query)
        if "title" in q:
            raw_title = q["title"][0]
            return norm_title(raw_title), (u.fragment or None), href
        return None
    elif u.netloc in ("wizdaphne.huijiwiki.com", "www.wizdaphne.huijiwiki.com"):
        return None
    else:
        return None
    path, _, frag = path.partition("#")
    title = norm_title(path)
    return title, (urllib.parse.unquote(frag) if frag else None), href

def process_html(title, html, img_map, guide_set):
    soup = BeautifulSoup("<div id='__guide_root'>" + html + "</div>", "lxml")
    root = soup.find(id="__guide_root")

    # remove scripts / comments
    for tag in root.find_all(["script", "style", "link", "noscript"]):
        tag.decompose()
    for c in root.find_all(string=lambda s: isinstance(s, Comment)):
        c.extract()

    # sanitize attributes
    for tag in root.find_all(True):
        for attr in list(tag.attrs):
            if attr.lower().startswith("on"):
                del tag.attrs[attr]

    # simplecollapse: fixed-button overlay -> attach toggle to the following thumbnail link
    for fb in root.select("a.fixed-button[data-toggle='collapse']"):
        target = fb.get("href")
        nxt = fb.find_next_sibling()
        while nxt is not None and not getattr(nxt, "name", None):
            nxt = nxt.find_next_sibling()
        if nxt is not None and nxt.name == "a" and nxt.find("img") is not None and target:
            nxt["data-toggle"] = "collapse"
            nxt["href"] = target
            nxt["role"] = "button"
            fb.decompose()
    for fb in root.select("a.fixed-button"):
        fb.decompose()

    # rewrite images
    for img in root.find_all("img"):
        src = img.get("src") or ""
        if src.startswith("//"):
            src = "https:" + src
        if src in img_map:
            img["src"] = img_map[src]
        if img.has_attr("srcset"):
            del img["srcset"]
        img["loading"] = "lazy"

    # rewrite anchors
    for a in root.find_all("a"):
        href = a.get("href") or ""
        if not href:
            continue
        if href.startswith("#"):
            continue
        parsed = parse_internal_href(href)
        if parsed is None:
            if href.startswith("http://") or href.startswith("https://") or href.startswith("//"):
                if not href.startswith("//"):
                    a["target"] = "_blank"
                    a["rel"] = "noopener noreferrer"
            continue
        t, anchor, _orig = parsed
        if t.startswith("文件:") or t.startswith("File:") or t.startswith("Image:"):
            img = a.find("img")
            if img and img.get("src"):
                a["href"] = img["src"]
                a["target"] = "_blank"
                a["rel"] = "noopener"
            else:
                a["href"] = "javascript:void(0)"
            continue
        if t.startswith("分类:") or t.startswith("Category:"):
            a["href"] = BASE_WIKI + "/wiki/" + urllib.parse.quote(t, safe="")
            a["target"] = "_blank"
            a["rel"] = "noopener"
            continue
        actual = ALL_NORM.get(t)
        if actual is None:
            # unknown page -> external wiki link
            a["href"] = BASE_WIKI + "/wiki/" + urllib.parse.quote(t.replace(" ", "_"), safe="")
            a["target"] = "_blank"
            a["rel"] = "noopener"
            continue
        if actual in char_titles:
            cid = CHAR_MAP.get(actual)
            if cid is not None:
                a["href"] = "javascript:void(0)"
                a["data-char-id"] = str(cid)
                a["title"] = actual
                classes = a.get("class") or []
                a["class"] = classes + ["guide-char-link"]
                continue
        if actual in TOOL_TITLES:
            a["href"] = "javascript:void(0)"
            a["data-app-nav"] = app_nav_for_tool(actual, href)
            classes = a.get("class") or []
            a["class"] = classes + ["guide-app-link"]
            continue
        if actual in guide_set:
            a["href"] = "javascript:void(0)"
            a["data-guide"] = actual
            if anchor:
                a["data-guide-anchor"] = anchor
            classes = a.get("class") or []
            a["class"] = classes + ["guide-link"]
            continue
        # existing guide page but excluded (e.g. empty placeholder) -> external wiki
        a["href"] = BASE_WIKI + "/wiki/" + urllib.parse.quote(actual.replace(" ", "_"), safe="")
        a["target"] = "_blank"
        a["rel"] = "noopener"

    return str(root)

def main():
    t0 = time.time()
    img_map = prepare_images()
    # kept guide pages: exclude characters, tools and empty-text pages
    kept = []
    skipped = []
    for t in TITLES:
        if t in char_titles or t in TOOL_TITLES:
            continue
        h = load_html(t)
        text = BeautifulSoup(h, "lxml").get_text(" ", strip=True)
        if len(text) < 8:
            skipped.append(t)
            continue
        kept.append(t)
    print("kept pages:", len(kept), "skipped empty:", len(skipped), skipped[:20])
    guide_set = set(kept)

    # assign ids and process
    pages = {}
    for idx, t in enumerate(kept, 1):
        pid = "g" + hashlib.md5(t.encode("utf-8")).hexdigest()[:10]
        out = process_html(t, load_html(t), img_map, guide_set)
        with open(os.path.join(GUIDE_OUT, pid + ".html"), "w", encoding="utf-8") as f:
            f.write(out)
        pages[t] = {"id": pid}

    # groups
    grouped = {g: [] for g in GROUPS_ORDER}
    for t in kept:
        g = classify(t)
        grouped[g].append(t)
    for g in grouped:
        grouped[g].sort(key=page_sort_index)
    groups = [{"name": g, "pages": grouped[g]} for g in GROUPS_ORDER if grouped[g]]
    for g in groups:
        print(f"  {g['name']}: {len(g['pages'])}")

    # remaining sanity: any page unreachable from links? all included in groups by classify
    data = {
        "pages": pages,
        "groups": groups,
        "tools": [
            {"label": "角色评级", "app": "rating", "desc": "拖动调整评级、填写推荐与评语"},
            {"label": "数据查看器", "app": "wiki:character", "desc": "角色/技能/武器/防具/妖精/杂物/成就/物品/商店/遗物/敌人/地图/敌群/加护"},
            {"label": "奖励计时器", "app": "timer", "desc": "固定宝箱与委托刷新倒计时（DropRecorder）"},
        ],
        "charPages": sorted(list(char_titles)),
    }
    s = "window.GUIDE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";"
    open(os.path.join(APP, "data_guide.js"), "w", encoding="utf-8").write(s)
    print("written data_guide.js", len(s), "bytes; html pages", len(kept), f"t={time.time()-t0:.0f}s")

if __name__ == "__main__":
    main()
