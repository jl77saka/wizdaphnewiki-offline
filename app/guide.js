/* 攻略（离线 wiki 文章浏览） */
(function () {
  "use strict";

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  let currentTitle = null;
  let guideSearch = "";
  let initialized = false;
  const expandedGroups = {}; // 默认折叠，点击分组标题后展开
  const pageCache = {};

  function D() { return window.GUIDE_DATA || { pages: {}, groups: [], tools: [] }; }

  function getGroupOf(title) {
    const d = D();
    for (const g of d.groups || []) {
      if (g.pages && g.pages.includes(title)) return g.name;
    }
    return "";
  }

  /* ---------- 侧栏树 ---------- */
  function itemHtml(t) {
    const ix = t.indexOf("/");
    const disp = ix >= 0 ? t.slice(ix + 1) : t;
    return `<button class="guide-item${ix >= 0 ? " sub" : ""}${t === currentTitle ? " active" : ""}" data-guide-title="${esc(t)}" title="${esc(t)}">${esc(disp)}</button>`;
  }

  function groupPagesHtml(pages) {
    const plain = [];
    const subs = new Map();
    pages.forEach(t => {
      const ix = t.indexOf("/");
      if (ix < 0) plain.push(t);
      else {
        const pfx = t.slice(0, ix);
        if (!subs.has(pfx)) subs.set(pfx, []);
        subs.get(pfx).push(t);
      }
    });
    let h = plain.map(itemHtml).join("");
    subs.forEach((arr, pfx) => {
      h += `<div class="guide-subgroup-title">${esc(pfx)}（${arr.length}）</div>` + arr.map(itemHtml).join("");
    });
    return h;
  }

  function renderTree() {
    const tree = $("#guide-tree");
    if (!tree) return;
    const d = D();
    const q = guideSearch.trim().toLowerCase();
    let html = "";
    (d.groups || []).forEach(g => {
      const pages = q ? g.pages.filter(t => t.toLowerCase().includes(q)) : g.pages;
      if (!pages.length) return;
      const collapsed = !q && !expandedGroups[g.name];
      html += `<div class="guide-group">
        <div class="guide-group-title" data-group-toggle="${esc(g.name)}"><span>${collapsed ? "▸" : "▾"} ${esc(g.name)}</span><span class="cnt">${pages.length}</span></div>
        ${collapsed ? "" : '<div class="guide-items">' + groupPagesHtml(pages) + "</div>"}
      </div>`;
    });
    if (!html) html = '<div class="v2-rel" style="padding:8px">没有匹配的页面</div>';
    tree.innerHTML = html;
    tree.querySelectorAll("[data-group-toggle]").forEach(el => el.addEventListener("click", () => {
      const name = el.dataset.groupToggle;
      expandedGroups[name] = !expandedGroups[name];
      renderTree();
    }));
    tree.querySelectorAll("[data-guide-title]").forEach(btn => btn.addEventListener("click", () => {
      loadGuidePage(btn.dataset.guideTitle, null);
    }));
  }

  /* ---------- 页面加载 ---------- */
  async function loadGuidePage(title, anchor) {
    const d = D();
    const p = d.pages && d.pages[title];
    if (!p) return;
    currentTitle = title;
    renderTree();
    const head = $("#guide-head"), art = $("#wiki-article"), ph = $("#guide-placeholder");
    if (!head || !art) return;
    if (ph) ph.hidden = true;
    head.hidden = false;
    const groupName = getGroupOf(title);
    head.innerHTML = `<div><div class="guide-title">${esc(title)}</div><div class="guide-breadcrumb">攻略 · ${esc(groupName || "其他")}</div></div>
      <div class="guide-head-actions">
        <button class="v2-btn small" id="guide-copy-title" title="复制页面标题">复制标题</button>
        <button class="v2-btn small" id="guide-top">返回顶部</button>
      </div>`;
    const cp = head.querySelector("#guide-copy-title");
    if (cp) cp.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(title); cp.textContent = "已复制"; setTimeout(() => { cp.textContent = "复制标题"; }, 1200); }
      catch (e) { /* ignore */ }
    });
    const gt = head.querySelector("#guide-top");
    if (gt) gt.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

    art.innerHTML = '<div class="guide-placeholder">加载中…</div>';
    try {
      if (!pageCache[title]) {
        const r = await fetch("guide/" + p.id + ".html", { cache: "no-store" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        pageCache[title] = await r.text();
      }
      if (currentTitle !== title) return;
      art.innerHTML = pageCache[title];
      initGuideContent(art);
      if (anchor) scrollToAnchor(art, anchor);
    } catch (e) {
      art.innerHTML = '<div class="guide-placeholder">页面加载失败：' + esc(e.message) + "</div>";
    }
  }

  function findAnchor(root, anchor) {
    if (!anchor) return null;
    const tries = [anchor, decodeURIComponentSafe(anchor), anchor.replace(/ /g, "_"), decodeURIComponentSafe(anchor).replace(/ /g, "_")];
    for (const a of tries) {
      const el = root.querySelector("#" + CSS.escape(a)) || document.getElementById(a);
      if (el) return el;
    }
    return null;
  }
  function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }

  function scrollToAnchor(root, anchor) {
    const el = findAnchor(root, anchor);
    if (el) el.scrollIntoView({ block: "start" });
  }

  /* ---------- 内容组件初始化 ---------- */
  function initTabbers(root) {
    root.querySelectorAll(".tabber").forEach(tab => {
      const filter = tab.querySelector(":scope > .tabber-filter");
      const content = tab.querySelector(":scope > .tabber-content");
      if (!content) return;
      const items = [...content.children].filter(el => el.classList && el.classList.contains("tabber-item"));
      if (!items.length) return;
      if (!filter) {
        items.forEach(it => it.classList.add("tabber-active"));
        return;
      }
      const btns = [...filter.children].filter(el => el.classList && el.classList.contains("tabber-filter-item"));
      if (!btns.length) { items.forEach(it => it.classList.add("tabber-active")); return; }
      const apply = key => {
        btns.forEach(b => b.classList.toggle("selected", b.dataset.test === key));
        items.forEach(it => it.classList.toggle("tabber-active", it.dataset.test === key));
      };
      const sel = btns.find(b => b.classList.contains("selected")) || btns[0];
      apply(sel.dataset.test);
      btns.forEach(b => b.addEventListener("click", e => { e.stopPropagation(); apply(b.dataset.test); }));
    });
  }

  function initCollapsibles(root) {
    root.querySelectorAll(".mw-customtoggle").forEach(el => {
      const cls = [...el.classList].find(c => c.startsWith("mw-customtoggle-"));
      if (!cls) return;
      const id = "mw-customcollapsible-" + cls.slice("mw-customtoggle-".length);
      el.addEventListener("click", e => {
        e.preventDefault();
        const target = document.getElementById(id) || root.querySelector("#" + CSS.escape(id));
        if (target) target.classList.toggle("mw-collapsed");
      });
    });
    // simple collapse modal
    root.querySelectorAll("[data-toggle='collapse']").forEach(a => {
      const href = a.getAttribute("href") || "";
      if (!href.startsWith("#")) return;
      a.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        const target = root.querySelector(href) || document.getElementById(href.slice(1));
        if (!target) return;
        const isOpen = target.classList.contains("show");
        root.querySelectorAll(".panel-collapse.show").forEach(x => x.classList.remove("show"));
        if (!isOpen) target.classList.add("show");
      });
    });
    root.querySelectorAll(".panel-collapse").forEach(panel => {
      panel.addEventListener("click", e => {
        if (e.target === panel) panel.classList.remove("show");
      });
    });
  }

  /* ---------- 跨页面跳转 / 数据联动 ---------- */
  function handleAppNav(nav) {
    if (!nav) return;
    const setView = window.__appSetView;
    if (nav === "timer") {
      if (setView) setView("timer");
      return;
    }
    if (nav === "rating") {
      if (window.__appOpenRating) window.__appOpenRating();
      return;
    }
    if (nav.startsWith("wiki:")) {
      const tab = nav.slice(5) || "character";
      if (setView) setView("wiki");
      if (tab === "character" && window.__v2ShowCharacter) { window.__v2ShowCharacter(); return; }
      if (window.__v2SetTab) window.__v2SetTab(tab);
    }
  }

  function findCharIdByName(name) {
    const chars = (window.CHAR_DATA && window.CHAR_DATA.characters) || [];
    if (!name) return null;
    let c = chars.find(x => x.style && x.style !== "基本" && (x.style + x.name) === name);
    if (c) return c.id;
    c = chars.find(x => x.name === name && x.is_default);
    if (c) return c.id;
    c = chars.find(x => x.name === name);
    return c ? c.id : null;
  }

  function openSkillSmart(id, name) {
    const V = window.WIZ_V2;
    if (!V) return;
    V.ensureData("skill").then(data => {
      const arr = (data && data.skills) || [];
      let s = id != null && String(id) !== "0" ? arr.find(x => String(x.id) === String(id)) : null;
      if (!s && name) s = arr.find(x => x.name === name || x.chain_name === name || x.name_jp === name);
      if (s) V.openSkillModal(s.id);
    }).catch(() => {});
  }
  function openEquipSmart(id, name) {
    const V = window.WIZ_V2;
    if (!V) return;
    V.ensureData("equip").then(data => {
      const arr = (data && data.equipments) || [];
      let e = id != null && String(id) !== "0" ? arr.find(x => String(x.id) === String(id)) : null;
      if (!e && name) e = arr.find(x => x.name === name || x.name_jp === name);
      if (e) V.openEquipModal(e.id);
    }).catch(() => {});
  }
  function openItemSmart(id, name) {
    const V = window.WIZ_V2;
    if (!V) return;
    V.ensureData("item").then(data => {
      const arr = (data && data.items) || [];
      let e = id != null && String(id) !== "0" ? arr.find(x => String(x.id) === String(id)) : null;
      if (!e && name) e = arr.find(x => x.name === name || x.name_jp === name);
      if (e) V.openItemModal(e.id);
    }).catch(() => {});
  }
  function openEnemySmart(name) {
    const V = window.WIZ_V2;
    if (!V || !name) return;
    V.ensureData("enemy").then(data => {
      const arr = (data && data.enemies) || [];
      const e = arr.find(x => x.name === name || x.name_jp === name);
      if (e) V.openEnemyModal(e.id, null);
    }).catch(() => {});
  }

  function initGuideContent(root) {
    initTabbers(root);
    initCollapsibles(root);

    root.querySelectorAll("a.guide-link[data-guide]").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      loadGuidePage(a.dataset.guide, a.dataset.guideAnchor || null);
    }));
    root.querySelectorAll("a.guide-char-link[data-char-id]").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      const cid = Number(a.dataset.charId);
      if (window.__appGotoDetail) window.__appGotoDetail(cid);
    }));
    root.querySelectorAll("a.guide-app-link[data-app-nav]").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      handleAppNav(a.dataset.appNav);
    }));
    root.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
      const raw = a.getAttribute("href");
      if (!raw || raw === "#") return;
      const el = findAnchor(root, raw.slice(1));
      if (el) { e.preventDefault(); el.scrollIntoView({ block: "start" }); }
    }));

    root.querySelectorAll(".skill-inline").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      openSkillSmart(el.dataset.id, el.dataset.name || el.textContent.trim());
    }));
    root.querySelectorAll(".equipment-inline").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      openEquipSmart(el.dataset.id, el.dataset.name || el.textContent.trim());
    }));
    root.querySelectorAll(".item-inline").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      openItemSmart(el.dataset.id, el.dataset.name || el.textContent.trim());
    }));
    root.querySelectorAll(".character-inline").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      const name = el.dataset.name || el.textContent.trim();
      const cid = findCharIdByName(name);
      if (cid != null && window.__appGotoDetail) window.__appGotoDetail(cid);
    }));
    root.querySelectorAll(".monster-inline").forEach(el => el.addEventListener("click", e => {
      e.preventDefault();
      openEnemySmart(el.dataset.name || el.textContent.trim());
    }));
  }

  /* ---------- 初始化 ---------- */
  function renderShell() {
    const root = $("#view-guide");
    if (!root) return;
    const d = D();
    root.innerHTML = `<div class="guide-layout">
      <aside class="guide-sidebar">
        <input id="guide-search" class="guide-search" placeholder="搜索攻略页面标题…">
        <div id="guide-tree"></div>
        <div class="guide-tools-box">
          <div class="guide-group-title" style="cursor:default">本应用快捷入口</div>
          ${(d.tools || []).map(t => `<button class="guide-tool-btn" data-app-nav="${esc(t.app)}">${esc(t.label)}<div class="sub">${esc(t.desc || "")}</div></button>`).join("")}
        </div>
      </aside>
      <section class="guide-content">
        <div id="guide-head" class="guide-head" hidden></div>
        <div id="wiki-article" class="wiki-article"></div>
        <div id="guide-placeholder" class="guide-placeholder">从左侧选择一篇攻略页面</div>
      </section>
    </div>`;
    const search = root.querySelector("#guide-search");
    search.addEventListener("input", () => { guideSearch = search.value || ""; renderTree(); });
    root.querySelectorAll(".guide-tool-btn").forEach(btn => btn.addEventListener("click", () => handleAppNav(btn.dataset.appNav)));
    renderTree();
    if (!currentTitle) {
      const d = D();
      let def = d.pages && (d.pages["食用指南"] ? "食用指南" : (d.pages["首页"] ? "首页" : null));
      if (!def && d.groups && d.groups[0] && d.groups[0].pages[0]) def = d.groups[0].pages[0];
      if (def) loadGuidePage(def, null);
    } else {
      loadGuidePage(currentTitle, null);
    }
  }

  window.__guideShow = function () {
    const root = $("#view-guide");
    if (!root) return;
    if (!initialized || !root.querySelector(".guide-layout")) {
      initialized = true;
      renderShell();
    } else {
      renderTree();
    }
  };
})();
