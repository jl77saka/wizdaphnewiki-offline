# -*- coding: utf-8 -*-
"""Generate minimal Tailwind-like utility CSS used by rendered wiki guide pages."""
import os, re, json
from collections import Counter

HTML_DIR = r"D:\wizapp\wikidata\wiki_pages\html"
OUT = r"D:\wizapp\app\guide_util.css"

classes = Counter()
for f in os.listdir(HTML_DIR):
    if not f.endswith(".html"):
        continue
    t = open(os.path.join(HTML_DIR, f), encoding="utf-8").read()
    for m in re.finditer(r'class="([^"]+)"', t):
        for c in m.group(1).split():
            classes[c] += 1

SPACING = {0: "0", 1: "0.25rem", 2: "0.5rem", 3: "0.75rem", 4: "1rem", 5: "1.25rem", 6: "1.5rem",
           7: "1.75rem", 8: "2rem", 9: "2.25rem", 10: "2.5rem", 11: "2.75rem", 12: "3rem",
           14: "3.5rem", 16: "4rem", 20: "5rem", 24: "6rem", 28: "7rem", 32: "8rem", 36: "9rem",
           40: "10rem", 44: "11rem", 48: "12rem", 52: "13rem", 56: "14rem", 60: "15rem", 64: "16rem",
           72: "18rem", 80: "20rem", 96: "24rem"}
COLORS = {
    "white": "#ffffff", "black": "#000000", "light": "#e3cc99",
    "gray-300": "#d1d5db", "gray-400": "#9ca3af", "gray-500": "#6b7280", "gray-600": "#4b5563", "gray-700": "#374151",
    "red-300": "#fca5a5", "red-400": "#f87171", "red-500": "#ef4444", "red-800": "#991b1b",
    "green-300": "#86efac", "green-400": "#4ade80", "green-500": "#22c55e", "green-600": "#16a34a", "green-700": "#15803d",
    "blue-200": "#bfdbfe", "blue-300": "#93c5fd", "blue-400": "#60a5fa", "blue-500": "#3b82f6",
    "purple-300": "#d8b4fe", "purple-400": "#c084fc", "purple-500": "#a855f7",
    "yellow-200": "#fef08a", "yellow-300": "#fde047", "yellow-400": "#facc15", "yellow-500": "#eab308",
    "pink-300": "#f9a8d4", "pink-500": "#ec4899", "orange-400": "#fb923c", "lime-300": "#bef264",
    "neutral-400": "#a3a3a3",
}
FONT_SIZE = {"xs": "0.75rem", "sm": "0.875rem", "base": "1rem", "lg": "1.125rem", "xl": "1.25rem",
             "2xl": "1.5rem", "3xl": "1.875rem", "4xl": "2.25rem", "5xl": "3rem"}

def esc_sel(tok):
    # escape CSS selector special chars
    return re.sub(r'([:\[\]/.!#%&,()])', r'\\\1', tok)

def arb(v):
    # arbitrary value e.g. [1rem_0] or [#e3cc99]
    return v.replace("_", " ")

def color_val(name):
    if name in COLORS:
        return COLORS[name]
    m0 = re.match(r'^([a-z]+)/(\d+)$', name)
    if m0 and m0.group(1) in COLORS:
        c = COLORS[m0.group(1)]
        alpha = int(m0.group(2)) / 100
        if c.startswith("#") and len(c) == 7:
            r, g, b = int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)
            return f"rgba({r},{g},{b},{alpha})"
    m = re.match(r'^([a-z]+-\d+)/(\d+)$', name)
    if m and m.group(1) in COLORS:
        c = COLORS[m.group(1)]
        alpha = int(m.group(2)) / 100
        if c.startswith("#") and len(c) == 7:
            r, g, b = int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)
            return f"rgba({r},{g},{b},{alpha})"
    if name == "black/20": return "rgba(0,0,0,0.2)"
    return None

def rule_for(core):
    """return list of (prop, value)"""
    m = re.match(r'^(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|w|h|min-w|min-h|max-w|max-h)-(.+)$', core)
    if m:
        pfx, val = m.group(1), m.group(2)
        if val.startswith("["):
            v = arb(val[1:-1])
        elif val == "full": v = "100%"
        elif val == "auto": v = "auto"
        elif val == "screen": v = "100vw" if pfx.startswith("w") else "100vh"
        elif val == "fit": v = "fit-content"
        elif val == "min": v = "min-content"
        elif val == "max": v = "max-content"
        elif val in ("px",): v = "1px"
        elif re.match(r'^\d+/\d+$', val):
            a, b = val.split("/"); v = f"{int(a)/int(b)*100:.4f}%"
        elif val.isdigit():
            v = SPACING.get(int(val))
            if v is None: return None
        else:
            return None
        if pfx == "p": return [("padding", v)]
        if pfx == "px": return [("padding-left", v), ("padding-right", v)]
        if pfx == "py": return [("padding-top", v), ("padding-bottom", v)]
        if pfx == "pt": return [("padding-top", v)]
        if pfx == "pb": return [("padding-bottom", v)]
        if pfx == "pl": return [("padding-left", v)]
        if pfx == "pr": return [("padding-right", v)]
        if pfx == "m": return [("margin", v)]
        if pfx == "mx": return [("margin-left", v), ("margin-right", v)]
        if pfx == "my": return [("margin-top", v), ("margin-bottom", v)]
        if pfx == "mt": return [("margin-top", v)]
        if pfx == "mb": return [("margin-bottom", v)]
        if pfx == "ml": return [("margin-left", v)]
        if pfx == "mr": return [("margin-right", v)]
        if pfx == "gap": return [("gap", v)]
        if pfx == "gap-x": return [("column-gap", v)]
        if pfx == "gap-y": return [("row-gap", v)]
        return [(pfx, v)]
    if core == "w-full": return [("width", "100%")]
    if core == "h-full": return [("height", "100%")]
    if core == "h-auto": return [("height", "auto")]
    if core == "w-auto": return [("width", "auto")]
    if core == "hidden": return [("display", "none")]
    if core == "block": return [("display", "block")]
    if core == "inline-block": return [("display", "inline-block")]
    if core == "inline": return [("display", "inline")]
    if core == "flex": return [("display", "flex")]
    if core == "inline-flex": return [("display", "inline-flex")]
    if core == "grid": return [("display", "grid")]
    if core == "flex-col": return [("flex-direction", "column")]
    if core == "flex-row": return [("flex-direction", "row")]
    if core == "flex-wrap": return [("flex-wrap", "wrap")]
    if core == "flex-nowrap": return [("flex-wrap", "nowrap")]
    if core == "flex-1": return [("flex", "1 1 0%")]
    if core == "flex-none": return [("flex", "none")]
    if core == "shrink-0": return [("flex-shrink", "0")]
    if core == "grow": return [("flex-grow", "1")]
    if core == "items-center": return [("align-items", "center")]
    if core == "items-start": return [("align-items", "flex-start")]
    if core == "items-end": return [("align-items", "flex-end")]
    if core == "items-baseline": return [("align-items", "baseline")]
    if core == "justify-center": return [("justify-content", "center")]
    if core == "justify-between": return [("justify-content", "space-between")]
    if core == "justify-start": return [("justify-content", "flex-start")]
    if core == "justify-end": return [("justify-content", "flex-end")]
    if core == "text-center": return [("text-align", "center")]
    if core == "text-left": return [("text-align", "left")]
    if core == "text-right": return [("text-align", "right")]
    if core == "font-bold": return [("font-weight", "700")]
    if core == "font-semibold": return [("font-weight", "600")]
    if core == "font-medium": return [("font-weight", "500")]
    if core == "font-normal": return [("font-weight", "400")]
    if core == "rounded": return [("border-radius", "0.25rem")]
    if core == "rounded-lg": return [("border-radius", "0.5rem")]
    if core == "rounded-sm": return [("border-radius", "0.125rem")]
    if core == "rounded-full": return [("border-radius", "9999px")]
    if core == "border": return [("border-width", "1px"), ("border-style", "solid")]
    if core == "border-b-1": return [("border-bottom-width", "1px"), ("border-bottom-style", "solid")]
    if core == "border-t": return [("border-top-width", "1px"), ("border-top-style", "solid")]
    if core == "border-b": return [("border-bottom-width", "1px"), ("border-bottom-style", "solid")]
    if core == "border-passive": return None
    if core == "relative": return [("position", "relative")]
    if core == "absolute": return [("position", "absolute")]
    if core == "fixed": return [("position", "fixed")]
    if core == "sticky": return [("position", "sticky")]
    if core == "inset-0": return [("top", "0"), ("right", "0"), ("bottom", "0"), ("left", "0")]
    if core == "mx-auto": return [("margin-left", "auto"), ("margin-right", "auto")]
    if core == "overflow-hidden": return [("overflow", "hidden")]
    if core == "overflow-auto": return [("overflow", "auto")]
    if core == "overflow-x-auto": return [("overflow-x", "auto")]
    if core == "overflow-y-auto": return [("overflow-y", "auto")]
    if core == "whitespace-nowrap": return [("white-space", "nowrap")]
    if core == "whitespace-normal": return [("white-space", "normal")]
    if core == "whitespace-pre-line": return [("white-space", "pre-line")]
    if core == "whitespace-pre-wrap": return [("white-space", "pre-wrap")]
    if core == "break-words": return [("overflow-wrap", "break-word")]
    if core == "cursor-pointer": return [("cursor", "pointer")]
    if core == "cursor-move": return [("cursor", "move")]
    if core == "select-none": return [("user-select", "none")]
    if core == "object-cover": return [("object-fit", "cover")]
    if core == "object-contain": return [("object-fit", "contain")]
    if core == "object-center": return [("object-position", "center")]
    if core == "align-middle": return [("vertical-align", "middle")]
    if core == "align-top": return [("vertical-align", "top")]
    if core == "align-bottom": return [("vertical-align", "bottom")]
    if core == "float-right": return [("float", "right")]
    if core == "float-left": return [("float", "left")]
    if core == "truncate": return [("overflow", "hidden"), ("text-overflow", "ellipsis"), ("white-space", "nowrap")]
    if core == "drop-shadow": return [("filter", "drop-shadow(0 2px 2px rgba(0,0,0,.5))")]
    if core == "bg-transparent": return [("background-color", "transparent")]
    if core == "bg-card": return [("background-color", "var(--card)")]
    if core == "border-cardborder": return [("border-color", "var(--card-border)")]
    if core == "border-primary": return [("border-color", "#7a3dd6")]
    if core == "bg-trhoverbg": return [("background-color", "var(--hover)")]
    if core == "text-light": return [("color", "#e3cc99")]
    if core == "text-transparent": return [("color", "transparent")]
    if core == "text-shadow": return None
    if core == "w-fit": return [("width", "fit-content")]
    # text size
    m = re.match(r'^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl)$', core)
    if m: return [("font-size", FONT_SIZE[m.group(1)])]
    # text color
    m = re.match(r'^text-(.+)$', core)
    if m:
        val = m.group(1)
        if val.startswith("["):
            return [("color", arb(val[1:-1]))]
        c = color_val(val)
        if c: return [("color", c)]
    # bg color
    m = re.match(r'^bg-(.+)$', core)
    if m:
        val = m.group(1)
        if val.startswith("["):
            return [("background-color", arb(val[1:-1]))]
        c = color_val(val)
        if c: return [("background-color", c)]
    # border color
    m = re.match(r'^border-(.+)$', core)
    if m:
        val = m.group(1)
        if val.startswith("["):
            v = arb(val[1:-1])
            if "/" in v and not v.startswith("rgba"):
                base, alpha = v.rsplit("/", 1)
                try:
                    a = int(alpha) / 100
                    base = base.lstrip("#")
                    if len(base) == 6:
                        r, g, b = int(base[0:2], 16), int(base[2:4], 16), int(base[4:6], 16)
                        return [("border-color", f"rgba({r},{g},{b},{a})")]
                except Exception:
                    pass
            return [("border-color", v)]
        c = color_val(val)
        if c: return [("border-color", c)]
    # opacity
    m = re.match(r'^opacity-(\d+)$', core)
    if m: return [("opacity", str(int(m.group(1)) / 100))]
    # z-index
    m = re.match(r'^z-(\d+)$', core)
    if m: return [("z-index", m.group(1))]
    # order
    m = re.match(r'^order-(\d+)$', core)
    if m: return [("order", m.group(1))]
    # grid cols
    m = re.match(r'^grid-cols-(\d+)$', core)
    if m: return [("grid-template-columns", f"repeat({m.group(1)}, minmax(0, 1fr))")]
    m = re.match(r'^(col|row)-span-(\d+)$', core)
    if m: return [(("grid-column" if m.group(1) == "col" else "grid-row"), f"span {m.group(2)} / span {m.group(2)}")]
    # top/left/right/bottom
    m = re.match(r'^(top|left|right|bottom)-(.+)$', core)
    if m:
        v = SPACING.get(int(m.group(2))) if m.group(2).isdigit() else None
        if v: return [(m.group(1), v)]
    if core.startswith("leading-"):
        return None
    if core in ("group", "peer", "prose"):
        return None
    return None

out_rules = []
unknown = []
media_buckets = {"md": [], "lg": [], "xl": [], "2xl": []}

for tok in sorted(classes):
    if tok.startswith("mw-") or tok.startswith("tabber") or tok in ("wiztable", "wikitable", "center", "infobox", "infobox-title", "infobox-label", "infobox-data", "infobox-header", "toc", "tocnumber", "toctext", "toclevel-1", "toclevel-2", "toclevel-3", "toctitle", "toctogglespan", "toctogglelabel", "toctogglecheckbox", "mw-content-ltr", "mw-parser-output", "mw-default-size", "mw-file-element", "mw-file-description", "mw-selflink", "selflink", "mw-halign-right", "new", "external", "text", "selected", "sortable", "heimu", "img-fullwidth", "img-fit", "darken", "panel-collapse", "collapse", "tright", "item-inline", "equipment-inline", "skill-inline", "character-inline", "monster-inline", "junk-inline", "relic-inline", "shop-inline", "character-item", "job-skills-v2", "shop-list-table", "mainpage-menu-block", "mainpage-menu-header", "filter", "name", "image", "icon", "fixed-button", "huiji-css-hook", "n-modal", "n-modal-mask", "infobox-image"):
        continue
    if re.match(r'^\d+$', tok):
        continue
    # modifiers
    mods = []
    core = tok
    if ":" in core:
        parts = core.split(":")
        mods = parts[:-1]
        core = parts[-1]
    important = False
    if core.endswith("!"):
        important = True; core = core[:-1]
    if core.startswith("!"):
        important = True; core = core[1:]
    decls = rule_for(core)
    if not decls:
        unknown.append(tok)
        continue
    sel = ".wiki-article ." + esc_sel(tok)
    if "hover" in mods:
        sel += ":hover"
    decl_txt = "; ".join(f"{p}: {v}" + (" !important" if important else "") for p, v in decls) + ";"
    rule = f"{sel} {{ {decl_txt} }}"
    media = [x for x in mods if x in media_buckets]
    if media:
        media_buckets[media[0]].append(rule)
    else:
        out_rules.append(rule)

with open(OUT, "w", encoding="utf-8") as f:
    f.write("/* Auto-generated minimal utility CSS for offline wiki guide pages */\n")
    f.write("\n".join(out_rules) + "\n")
    for m, rules in media_buckets.items():
        px = {"md": 768, "lg": 1024, "xl": 1280, "2xl": 1536}[m]
        f.write(f"@media (min-width: {px}px) {{\n")
        f.write("\n".join(rules) + "\n}\n")
print("rules:", len(out_rules), "media:", {k: len(v) for k, v in media_buckets.items()})
print("unknown classes:", len(unknown))
print(unknown[:80])
