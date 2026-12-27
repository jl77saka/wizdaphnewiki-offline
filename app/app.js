(function () {
  "use strict";

  const DATA = window.CHAR_DATA || { characters: [], stat_labels: {}, stat_keys: [], enums: {} };
  const CHARS = DATA.characters;
  const STAT_KEYS = DATA.stat_keys || ["str", "int", "pie", "vit", "dex", "agi", "luk"];
  const STAT_LABELS = DATA.stat_labels || {};
  const TIERS = ["S+", "S", "A", "B", "C"];
  const TIER_COLORS = { "S+": "var(--tier-splus)", "S": "var(--tier-s)", "A": "var(--tier-a)", "B": "var(--tier-b)", "C": "var(--tier-c)" };
  const ELEM_COLORS = { "火": "#e5484d", "水": "#3b82f6", "风": "#22c55e", "土": "#d97706", "光": "#eab308", "暗": "#a855f7", "无": "#9ca3af" };
  const FATE_ORDER = ["力量", "信仰", "智慧", "灵巧", "敏捷", "生命"];
  const JOBS = DATA.jobs || {};
  // 职业不利属性（wiki 中红底标注）
  const STAT_WEAK = {
    "战士-智慧": 1, "战士-信仰心": 1, "骑士-智慧": 1, "骑士-敏捷": 1,
    "盗贼-信仰心": 1, "法师-力": 1, "僧侣-敏捷": 1,
  };
  // wiki 公式：1 级数值 = 角色.base + 职业.b + ceil((角色.growth + 职业.g) / 100)
  function jobStat(c, jobId, key) {
    const j = JOBS[String(jobId)] || {};
    const base = (c.stats.base[key] || 0) + ((j.b || {})[key] || 0);
    const growth = (c.stats.growth[key] || 0) + ((j.g || {})[key] || 0);
    return base + Math.ceil(growth / 100);
  }
  function weakCls(jobName, label) { return STAT_WEAK[jobName + "-" + label] ? " weak" : ""; }
  const TAVERN_TOPICS = {
    "全员生存": ["碰巧罢了", "花了不少功夫", "下次试试新的作战计划吧"],
    "战斗不能": ["狩猎地点不合适", "过度信任伙伴的实力", "应该回到安全的猎场"],
    "大异形讨伐": ["令人恐惧的敌人", "没什么大不了的", "感觉很恶心"],
    "奇袭对策": ["避开强敌", "这次运气不好", "提高警惕"],
    "陷阱对策": ["谨慎前进", "感受到危险时立刻返回", "不顾一切勇往直前"],
  };

  const byId = {};
  CHARS.forEach(c => { byId[c.id] = c; });
  // 保持 data.js 里的顺序：上线时间从新到旧

  const state = {
    view: "wiki",
    ratings: {},
    filters: { q: "", rarity: "", race: "", attribute: "", gender: "", alignment: "", fate_type: "", job: "" },
    wikiList: "list",   // 'list' | 'detail'
    detailId: null,
    editingId: null,
  };

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const imgAvatar = c => "img/avatar/" + c.id + ".png";
  const imgPortrait = c => "img/portrait/" + c.id + ".png";

  /* ---------- persistence ---------- */
  // 只有 Windows 版本地服务器（127.0.0.1/localhost）才有 /api 接口；PWA/安卓/静态站使用 localStorage + 内置默认评级
  const IS_LOCAL_SERVER = (location.protocol === "http:" || location.protocol === "https:") &&
    (location.hostname === "127.0.0.1" || location.hostname === "localhost");
  async function loadRatings() {
    if (IS_LOCAL_SERVER) {
      try {
        const r = await fetch("/api/ratings", { cache: "no-store" });
        if (r.ok) { const j = await r.json(); if (j && typeof j === "object" && Object.keys(j).length > 0) return j; }
      } catch (e) { /* fallback */ }
    }
    try {
      const local = JSON.parse(localStorage.getItem("wiz_ratings") || "{}");
      if (local && typeof local === "object" && Object.keys(local).length > 0) return local;
    } catch (e) { /* ignore */ }
    return (window.DEFAULT_RATINGS && typeof window.DEFAULT_RATINGS === "object") ? window.DEFAULT_RATINGS : {};
  }
  async function saveRatings() {
    if (IS_LOCAL_SERVER) {
      try {
        await fetch("/api/ratings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(state.ratings) });
      } catch (e) { /* ignore */ }
    }
    try { localStorage.setItem("wiz_ratings", JSON.stringify(state.ratings)); } catch (e) { /* ignore */ }
  }

  /* ---------- navigation ---------- */
  function setView(v) {
    if (v === "rating") v = "wiki";
    state.view = v;
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === v));
    $("#view-rating").hidden = true;
    $("#btn-rating").classList.remove("active");
    $("#view-wiki").hidden = v !== "wiki";
    $("#view-timer").hidden = v !== "timer";
    $("#view-guide").hidden = v !== "guide";
    if (v === "wiki") renderWiki();
    else if (v === "timer" && window.__timerShow) window.__timerShow();
    else if (v === "guide" && window.__guideShow) window.__guideShow();
  }
  // 个人排级（原「角色评级」）：默认隐藏，点左上角按钮才显示，再点一次或切换页签即收起
  function openRatingPanel() {
    state.view = "rating";
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    $("#view-wiki").hidden = true;
    $("#view-timer").hidden = true;
    $("#view-guide").hidden = true;
    $("#view-rating").hidden = false;
    const b = $("#btn-rating");
    if (b) b.classList.add("active");
    renderRating();
  }
  window.__appOpenRating = openRatingPanel;
  window.__appSetView = setView;
  function gotoDetail(id) { state.wikiList = "detail"; state.detailId = id; setView("wiki"); if (window.__v2ShowCharacter) window.__v2ShowCharacter(); }
  window.__appGotoDetail = gotoDetail;
  function gotoList() { state.wikiList = "list"; renderWiki(); }
  function openEditor(id) { state.editingId = id; renderEditor(); }

  /* ---------- rating view ---------- */
  function renderRating() {
    const root = $("#tier-list");
    const groups = { "S+": [], "S": [], "A": [], "B": [], "C": [], "": [] };
    CHARS.forEach(c => {
      const t = (state.ratings[c.id] && state.ratings[c.id].tier) || "";
      if (groups[t]) groups[t].push(c);
    });
    let html = "";
    TIERS.forEach(tier => {
      const list = groups[tier] || [];
      html += `<div class="tier-section">
        <div class="tier-head">
          <div class="tier-badge" style="background:${TIER_COLORS[tier]}">${tier}</div>
          <span class="tier-count">${list.length} 名角色</span>
        </div>
        <div class="tier-body" data-tier="${tier}">${list.map(chip).join("") || '<div class="muted tier-empty" style="grid-column:1/-1;padding:8px">暂无角色 · 拖到这里</div>'}</div>
      </div>`;
    });
    const un = groups[""] || [];
    html += `<div class="tier-section">
      <div class="tier-head"><div class="tier-badge" style="background:var(--hover);color:var(--text-muted)">未评级</div><span class="tier-count">${un.length} 名角色</span></div>
      <div class="tier-body" data-tier="">${un.map(chip).join("") || '<div class="muted tier-empty" style="grid-column:1/-1;padding:8px">全部已评级</div>'}</div>
    </div>`;
    root.innerHTML = html;
    root.querySelectorAll(".char-chip").forEach(el => {
      el.addEventListener("dragstart", e => {
        e.dataTransfer.setData("text/plain", el.dataset.id);
        e.dataTransfer.effectAllowed = "move";
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => el.classList.remove("dragging"));
      el.addEventListener("click", () => openEditor(Number(el.dataset.id)));
    });
    root.querySelectorAll(".tier-body").forEach(body => {
      body.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; body.classList.add("drop-hover"); });
      body.addEventListener("dragleave", e => { if (!body.contains(e.relatedTarget)) body.classList.remove("drop-hover"); });
      body.addEventListener("drop", e => {
        e.preventDefault();
        body.classList.remove("drop-hover");
        const id = Number(e.dataTransfer.getData("text/plain"));
        if (!id || !byId[id]) return;
        const tier = body.dataset.tier || "";
        const rec = state.ratings[id] || {};
        rec.tier = tier;
        state.ratings[id] = rec;
        saveRatings();
        renderRating();
      });
    });
  }
  function chip(c) {
    const r = state.ratings[c.id] || {};
    return `<div class="char-chip" draggable="true" data-id="${c.id}" title="拖动调整评级，点击编辑评价">
      <img src="${imgAvatar(c)}" alt="${esc(c.name)}" loading="lazy" draggable="false">
      ${c.rarity_code === 300 ? '<span class="chip-tag" style="color:#fdba74">传说</span>' : ""}
      <div class="chip-name">${esc(c.name)}</div>
      <div class="chip-meta">${esc(c.jobs.map(j => j.name).join("/") || "")}</div>
    </div>`;
  }

  /* ---------- rating editor (modal) ---------- */
  function renderEditor() {
    const c = byId[state.editingId];
    if (!c) return;
    const r = state.ratings[c.id] || {};
    const tier = r.tier || "";
    const picker = TIERS.map(t => `<div class="tier-pick ${tier === t ? "active" : ""}" data-tier="${t}" style="background:${TIER_COLORS[t]}">${t}</div>`).join("") +
      `<div class="tier-pick unset ${!tier ? "active" : ""}" data-tier="">未评级</div>`;
    $("#modal-root").innerHTML = `<div class="modal-overlay" id="editor-overlay">
      <div class="modal">
        <div class="modal-head">
          <img src="${imgPortrait(c)}" alt="">
          <div>
            <div class="m-title">${esc(c.name)}</div>
            <div class="m-sub">${esc(c.name_jp)} · ${esc(c.name_en)}</div>
            <div class="m-sub">${esc(c.rarity.name)} · ${esc(c.attribute)} · ${esc(c.race)}</div>
          </div>
        </div>
        <div class="modal-body">
          <div class="field"><label>评级</label><div class="tier-picker">${picker}</div></div>
          <div class="field"><label>推荐个体和加点</label>
            <textarea id="ed-recommend" placeholder="例如：个体优先力量/敏捷，加点推荐……">${esc(r.recommend || "")}</textarea></div>
          <div class="field"><label>角色评语</label>
            <textarea id="ed-review" placeholder="对这个角色的评价……">${esc(r.review || "")}</textarea></div>
        </div>
        <div class="modal-foot">
          <button class="btn" id="ed-goto">查看图鉴详情</button>
          <div style="flex:1"></div>
          <button class="btn" id="ed-cancel">取消</button>
          <button class="btn primary" id="ed-save">保存</button>
        </div>
      </div>
    </div>`;
    $("#editor-overlay").addEventListener("click", e => { if (e.target.id === "editor-overlay") closeEditor(); });
    $("#ed-cancel").addEventListener("click", closeEditor);
    $("#ed-save").addEventListener("click", () => {
      const t = state.ratings[c.id] || {};
      t.tier = $("#editor-overlay .tier-pick.active").dataset.tier || "";
      t.recommend = $("#ed-recommend").value;
      t.review = $("#ed-review").value;
      state.ratings[c.id] = t;
      saveRatings();
      closeEditor();
      renderRating();
    });
    $("#ed-goto").addEventListener("click", () => { closeEditor(); gotoDetail(c.id); });
    $("#editor-overlay").querySelectorAll(".tier-pick").forEach(p => {
      p.addEventListener("click", () => {
        $("#editor-overlay").querySelectorAll(".tier-pick").forEach(x => x.classList.remove("active"));
        p.classList.add("active");
      });
    });
  }
  function closeEditor() { $("#modal-root").innerHTML = ""; state.editingId = null; }

  /* ---------- wiki: filters ---------- */
  function renderFilters() {
    const e = DATA.enums || {};
    const rarityOpts = ["", "100", "200", "300"].map(c => c === "" ? '<div class="filter-opt active" data-v="">全部</div>' : `<div class="filter-opt" data-v="${c}">${(e.rarity[c] || {}).short || c}</div>`).join("");
    const mk = (vals, label) => `<div class="filter-group"><span class="filter-label">${label}</span><div class="filter-options">
      <div class="filter-opt active" data-v="">全部</div>${vals.map(v => `<div class="filter-opt" data-v="${esc(v)}">${esc(v)}</div>`).join("")}</div></div>`;

    const raceVals = Object.values(e.race || {});
    const attrVals = Object.values(e.attribute || {}).filter(v => v !== "没有");
    const genderVals = (e.gender || []).filter(v => v !== "---");
    const alignVals = (e.alignment || []);                       // 性格 = 善/中立/恶
    const fateVals = FATE_ORDER.filter(v => CHARS.some(c => c.fate_type === v));  // 缘分
    const jobVals = Object.values(e.job || {});

    $("#filter-panel").innerHTML = `
      <div class="filter-group"><span class="filter-label">搜索词 <span style="opacity:.6">(角色名/风格/技能名)</span></span>
        <input class="filter-search" id="f-q" placeholder="搜索…" value="${esc(state.filters.q)}"></div>
      <div class="filter-group"><span class="filter-label">稀有度</span><div class="filter-options">${rarityOpts}</div></div>
      ${mk(raceVals, "种族")}
      ${mk(attrVals, "属性")}
      ${mk(genderVals, "性别")}
      ${mk(alignVals, "性格")}
      ${mk(fateVals, "缘分")}
      ${mk(jobVals, "职业")}
      <button class="btn filter-reset" id="f-reset">重置</button>`;

    $("#f-q").addEventListener("input", e => { state.filters.q = e.target.value; renderWikiList(); });
    $("#f-reset").addEventListener("click", () => { state.filters = { q: "", rarity: "", race: "", attribute: "", gender: "", alignment: "", fate_type: "", job: "" }; renderFilters(); renderWikiList(); });
    $("#filter-panel").querySelectorAll(".filter-options").forEach(group => {
      const label = group.closest(".filter-group").querySelector(".filter-label").textContent.trim();
      const key = { "稀有度": "rarity", "种族": "race", "属性": "attribute", "性别": "gender", "性格": "alignment", "缘分": "fate_type", "职业": "job" }[label];
      if (!key) return;
      group.querySelectorAll(".filter-opt").forEach(opt => {
        if (opt.dataset.v === state.filters[key]) opt.classList.add("active");
        opt.addEventListener("click", () => {
          group.querySelectorAll(".filter-opt").forEach(x => x.classList.remove("active"));
          opt.classList.add("active");
          state.filters[key] = opt.dataset.v;
          renderWikiList();
        });
      });
    });
  }

  function filtered() {
    const f = state.filters;
    const q = f.q.trim().toLowerCase();
    return CHARS.filter(c => {
      if (f.rarity && String(c.rarity_code) !== f.rarity) return false;
      if (f.race && c.race !== f.race) return false;
      if (f.attribute && c.attribute !== f.attribute) return false;
      if (f.gender && c.gender !== f.gender) return false;
      if (f.alignment && c.alignment !== f.alignment) return false;
      if (f.fate_type && c.fate_type !== f.fate_type) return false;
      if (f.job && !c.jobs.some(j => j.name === f.job)) return false;
      if (q) {
        const hay = [c.name, c.name_jp, c.name_en, c.style, c.class_names,
          c.skill_names.passive, c.skill_names.unique, c.skill_names.inherit, c.skill_names.inherit2,
          c.skill_names.discipline].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /* ---------- wiki list ---------- */
  function renderWiki() {
    renderFilters();
    if (state.wikiList === "detail" && state.detailId != null) renderDetail(state.detailId);
    else renderWikiList();
  }
  function renderWikiList() {
    const list = filtered();
    $("#wiki-content").innerHTML = `
      <div class="wiki-toolbar">
        <h1 style="margin:0">角色数据</h1>
        <span class="result-count">共有 ${list.length} 个符合条件的角色</span>
      </div>
      ${list.length ? `<div class="char-grid">${list.map(card).join("")}</div>` : '<div class="muted" style="padding:40px;text-align:center">没有符合条件的角色</div>'}`;
    $("#wiki-content").querySelectorAll(".card").forEach(el => {
      el.addEventListener("click", () => gotoDetail(Number(el.dataset.id)));
    });
  }
  function card(c) {
    const elem = c.attribute;
    const ec = ELEM_COLORS[elem] || "#9ca3af";
    const badges = [];
    if (!c.is_default) badges.push('<span class="badge sp">SP</span>');
    if (c.rarity_code === 300) badges.push('<span class="badge legend">传说</span>');
    return `<div class="card" data-id="${c.id}">
      <div class="card-imgwrap">
        <img src="${imgAvatar(c)}" alt="${esc(c.name)}" loading="lazy">
        <div class="card-badges">${badges.join("")}</div>
        <div class="elem-badge" style="background:${ec}">${esc(elem)}</div>
      </div>
      <div class="card-name">${esc(c.name)}</div>
      <div class="card-sub">${esc(c.race)} / ${esc(c.alignment || "—")} · ${esc(c.jobs.map(j => j.name).join("/"))}</div>
    </div>`;
  }

  /* ---------- 特性/能力值 计算（移植自 wiki CharacterDetail） ---------- */
  const ST_KEYS_D = ["str", "int", "pie", "vit", "dex", "agi", "luk"];
  const ST_LABELS_D = { str: "力量", int: "智慧", pie: "信仰心", vit: "生命力", dex: "灵巧", agi: "敏捷", luk: "幸运" };
  const GRADE_LV = [20, 30, 40, 50, 60, 70];
  const GRADE_BONUS = [0, 1, 2, 3, 4, 6];
  const DISC_THRESH = [1, 11, 30, 40, 50, 60, 70];
  const INDIV_MOD = {
    str: { str: 0.04, int: -0.02, pie: -0.02 },
    int: { int: 0.04, str: -0.02, vit: -0.02 },
    pie: { pie: 0.04, agi: -0.02, dex: -0.02 },
    vit: { vit: 0.04, agi: -0.02, luk: -0.02 },
    agi: { agi: 0.04, str: -0.02, int: -0.02 },
    dex: { dex: 0.04, str: -0.02, pie: -0.02 },
    luk: { luk: 0.04, str: -0.02, vit: -0.02 },
  };
  const WILL_BONUS = { 100: 0, 90: 0.01, 80: 0.02 };
  const RARITY_GROW = { 100: 0, 200: 0, 300: 0.02 };
  const AB_DEFS = [
    { label: "攻击力", parts: [["str", 1]], mult: "atk" },
    { label: "魔力", parts: [["int", 1]], mult: "mag" },
    { label: "神力", parts: [["pie", 1]], mult: "div" },
    { label: "防御力", parts: [["vit", 1]], mult: "def" },
    { label: "法术防御力", parts: [["pie", 1]], mult: "mdef" },
    { label: "会心", parts: [["dex", 0.2]] },
    { label: "探知", parts: [["int", 0.7], ["luk", 0.3]], mult: "det" },
    { label: "陷阱解除", parts: [["dex", 0.7], ["luk", 0.3]], mult: "dtrap" },
    { label: "陷阱回避", parts: [["agi", 0.7], ["luk", 0.3]], mult: "etrap" },
    { label: "行动速度", parts: [["agi", 1]], mult: "speed" },
    { label: "命中", parts: [["dex", 0.7], ["luk", 0.3]], mult: "acc" },
    { label: "回避", parts: [["agi", 0.7], ["luk", 0.3]], mult: "eva" },
    { label: "抵抗", parts: [["pie", 0.6], ["vit", 0.3]], mult: "res" },
  ];
  const HE_MAP = {
    5010: "HP", 5020: "MP", 5030: "SP", 5040: "攻击力", 5050: "魔力", 5060: "神力",
    5070: "防御力", 5080: "法术防御力", 5090: "命中", 5100: "回避", 5110: "抵抗",
    5140: "会心", 5160: "行动速度", 5170: "探知", 5180: "陷阱解除", 5190: "陷阱回避",
  };
  const DISC_KIND_STAT = { 8120: "pie" };
  const RESIST_MAP = {
    5300: "毒耐性", 5320: "睡眠耐性", 5330: "气绝耐性", 5340: "麻痹耐性", 5350: "诅咒耐性",
    5370: "封印耐性", 5380: "恐惧耐性", 5390: "混乱耐性", 5400: "魅惑耐性", 5430: "暴击耐性",
  };
  function round6(x) { return Math.round(x * 1e6) / 1e6; }
  function ceil6(x) { return Math.ceil(round6(x)); }
  let skillDataPromise = null;
  function ensureSkillData() {
    if (window.SKILL_DATA) return Promise.resolve(window.SKILL_DATA);
    if (window.WIZ_V2 && window.WIZ_V2.ensureData) return window.WIZ_V2.ensureData("skill");
    if (!skillDataPromise) {
      skillDataPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "data_skill.js";
        s.onload = () => resolve(window.SKILL_DATA);
        s.onerror = () => reject(new Error("skill data load failed"));
        document.head.appendChild(s);
      });
    }
    return skillDataPromise;
  }
  function gradeNameById(id) {
    const arr = (DATA.enums && DATA.enums.grade) || [];
    return arr[id - 1] || ("#" + id);
  }
  function getDisciplineSkill(c) {
    const arr = (c.skills && c.skills.discipline) || [];
    if (!arr.length) return null;
    const first = arr[0];
    const id = (first && typeof first === "object") ? first.i : first;
    if (id == null) return null;
    const D = window.SKILL_DATA;
    if (!D || !D.skills) return null;
    return D.skills.find(s => s.id === id) || null;
  }
  function getDiscAdditions(discLevel, discSkill) {
    const out = { stat: {}, ability: {}, other: [] };
    if (!discSkill || !discLevel) return out;
    const lv = (discSkill.levels || []).find(l => l.level === discLevel);
    if (!lv) return out;
    const effKinds = (window.SKILL_DATA && window.SKILL_DATA.effectKinds) || {};
    (lv.sub_effects || []).forEach(s => {
      const kind = s.kind;
      const p0 = (s.params || [])[0] || 0;
      if (kind == null || !p0) return;
      if (DISC_KIND_STAT[kind]) {
        out.stat[DISC_KIND_STAT[kind]] = (out.stat[DISC_KIND_STAT[kind]] || 0) + p0;
        return;
      }
      if (HE_MAP[kind]) {
        const lbl = HE_MAP[kind];
        out.ability[lbl] = (out.ability[lbl] || 0) + p0;
        return;
      }
      let label;
      if (RESIST_MAP[kind]) label = RESIST_MAP[kind];
      else if (effKinds[String(kind)] && effKinds[String(kind)].name) label = effKinds[String(kind)].name;
      else label = s.kind_name || ("效果 #" + kind);
      const ex = out.other.find(x => x.label === label);
      if (ex) ex.value += p0;
      else out.other.push({ label, value: p0 });
    });
    out.other.sort((a, b) => a.label.localeCompare(b.label, "zh"));
    return out;
  }
  function computeCharStats(c, st, discSkill) {
    const job = JOBS[String(st.jobId)] || {};
    const lvl = st.level;
    const autoId = Math.min(GRADE_LV.length, 1 + GRADE_LV.filter(x => x <= lvl).length);
    let gradeId = autoId;
    if (st.gradeSel !== "auto") {
      const gid = Number(st.gradeSel);
      if ((GRADE_LV[gid - 1] ?? 0) >= lvl) gradeId = gid;
    }
    const gradeBonus = GRADE_BONUS[gradeId - 1] ?? 0;
    const rarityBonus = RARITY_GROW[c.rarity_code] ?? 0;
    const willBonus = WILL_BONUS[st.will] ?? 0;
    const indiv = st.individual === "none" ? {} : (INDIV_MOD[st.individual] || {});
    const discCount = DISC_THRESH.filter(x => x <= lvl).length;
    const disc = getDiscAdditions(st.discLevel, discSkill);
    const statsMap = {};
    const rows = ST_KEYS_D.map(key => {
      const label = ST_LABELS_D[key];
      const isInd = st.individual === key;
      const N = lvl + (isInd ? discCount : 0);
      const K = disc.stat[key] || 0;
      const O = (c.stats.base[key] || 0) + ((job.b || {})[key] || 0) + gradeBonus + (Number(st.corrections[key]) || 0) + K;
      const X = ((c.stats.growth[key] || 0) + ((job.g || {})[key] || 0)) / 100 + rarityBonus;
      const q = indiv[key] || 0;
      const R = X + 0.06 + q;
      const C = X + 0.09 + q + willBonus;
      const gmin = R * N, gmax = C * N;
      const S = O + Math.ceil(round6(gmin));
      const W = O + Math.ceil(round6(gmax));
      const growthText = Math.abs(R - C) < 1e-12 ? R.toFixed(2) : (R.toFixed(2) + "~" + C.toFixed(2));
      const dval = st.raw ? (O + round6(gmin)) : S;
      const kval = st.raw ? (O + round6(gmax)) : W;
      const dstr = String(Math.round(dval * 1e6) / 1e6);
      const kstr = String(Math.round(kval * 1e6) / 1e6);
      const rangeText = dstr === kstr ? dstr : (dstr + "~" + kstr);
      const row = { key, label, individual: isInd, growthText, rangeText, valueMin: S, valueMax: W, discipline: K };
      statsMap[key] = row;
      return row;
    });
    const mult = job.m || {};
    const dpart = (parts, getter) => parts.reduce((sum, p) => sum + (statsMap[p[0]] ? getter(statsMap[p[0]]) * p[1] : 0), 0);
    const abilities = {};
    AB_DEFS.forEach(def => {
      const m = def.mult ? ((mult[def.mult] ?? 100) / 100) : 1;
      const a = Math.ceil(round6(dpart(def.parts, x => x.valueMin) * m));
      const b = Math.ceil(round6(dpart(def.parts, x => x.valueMax) * m));
      abilities[def.label] = a === b ? String(a) : (a + "~" + b);
    });
    const F = (lvl >= 40 && lvl <= 89) ? lvl - 1 : lvl;
    const poolCalc = (pool, parts, m) => {
      const p = (c.stats.pools || {})[pool] || {};
      const base = (p.base || 0) + ((job.b || {})[pool] || 0);
      const growth = ((p.growth || 0) + ((job.g || {})[pool] || 0)) / 100;
      const kk = (w) => ceil6(base + (1 + w / 1000) * growth * F * m);
      const a = kk(dpart(parts, x => x.valueMin));
      const b = kk(dpart(parts, x => x.valueMax));
      return a === b ? String(a) : (a + "~" + b);
    };
    abilities.HP = poolCalc("hp", [["vit", 1]], 1);
    abilities.MP = poolCalc("mp", [["int", 0.7], ["pie", 0.3]], (mult.mp ?? 100) / 100);
    abilities.SP = poolCalc("sp", [["str", 0.25], ["vit", 0.25], ["agi", 0.25], ["dex", 0.25]], (mult.sp ?? 100) / 100);
    const addSuffix = (text, extra) => !extra ? text : text.split("~").map(p => {
      const n = Number(p);
      return Number.isFinite(n) ? String(n + extra) : p;
    }).join("~");
    Object.keys(abilities).forEach(lb => { if (disc.ability[lb]) abilities[lb] = addSuffix(abilities[lb], disc.ability[lb]); });
    return { rows, abilities, discOther: disc.other, gradeId };
  }

  function buildStatsUI(c, root) {
    const discSkill = getDisciplineSkill(c);
    const maxDisc = discSkill && discSkill.levels ? Math.min(9, Math.max(...discSkill.levels.map(l => l.level || 0))) : 0;
    const primaryJob = c.jobs.find(j => j.primary) || c.jobs[0];
    const willVals = [100, 90, 80];
    const mental = (c.mental != null && c.mental !== 0) ? c.mental : 100;
    if (!willVals.includes(mental)) willVals.unshift(mental);
    const st = {
      level: 70, gradeSel: "auto", individual: "none", will: mental,
      discLevel: 0, jobId: primaryJob ? primaryJob.id : null,
      corrections: { str: 0, int: 0, pie: 0, vit: 0, dex: 0, agi: 0, luk: 0 },
      raw: false,
    };
    const autoGradeLabel = lvl => "自动·" + gradeNameById(Math.min(GRADE_LV.length, 1 + GRADE_LV.filter(x => x <= lvl).length));
    const gradeOptions = lvl => {
      let html = `<option value="auto">${esc(autoGradeLabel(lvl))}</option>`;
      for (let id = 1; id <= GRADE_LV.length; id++) {
        if ((GRADE_LV[id - 1] ?? 0) >= lvl) html += `<option value="${id}">${esc(gradeNameById(id))}</option>`;
      }
      return html;
    };
    const indivOpts = [["none", "无"], ...ST_KEYS_D.map(k => [k, ST_LABELS_D[k]])];
    root.innerHTML = `
      <div class="detail-section">
        <h2>计算条件</h2>
        <div class="stats-controls">
          <div class="st-ctrl"><label>等级</label><input type="range" id="st-level" min="1" max="70" value="70"><input type="number" id="st-level-num" class="st-num" min="1" max="70" value="70"></div>
          <div class="st-ctrl"><label>阶级</label><select id="st-grade">${gradeOptions(70)}</select></div>
          <div class="st-ctrl"><label>个体</label><select id="st-indiv">${indivOpts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join("")}</select></div>
          <div class="st-ctrl"><label>意志力</label><select id="st-will">${willVals.map(v => `<option value="${v}"${v === mental ? " selected" : ""}>${v}</option>`).join("")}</select></div>
          ${discSkill ? `<div class="st-ctrl"><label>克己</label><select id="st-disc">${Array.from({ length: maxDisc + 1 }, (_, i) => i).map(i => `<option value="${i}">${i}</option>`).join("")}</select></div>` : ""}
          ${c.jobs.length > 1 ? `<div class="st-ctrl"><label>职业</label><select id="st-job">${c.jobs.map(j => `<option value="${j.id}"${j.id === st.jobId ? " selected" : ""}>${esc(j.name)}</option>`).join("")}</select></div>` : ""}
        </div>
      </div>
      <div class="detail-section">
        <h2>特性</h2>
        <table class="stat-table st-table">
          <thead><tr><th>特性</th><th>成长率</th><th>特性值</th><th>修正值</th></tr></thead>
          <tbody id="st-feature-body"></tbody>
        </table>
        <label class="v2-check" style="margin-top:8px"><input type="checkbox" id="st-raw">显示取整前数值</label>
        <div class="st-note">所有特性值、能力值均不包含任何被动技能、装备等效果，克己技能除外：按上方的克己等级叠加，括号内为克己部分</div>
        <div class="st-note">计算方法不能确保与游戏内完全相同，数值仅供参考</div>
      </div>
      <div class="detail-section">
        <h2>能力值</h2>
        <div class="st-abilities" id="st-abilities"></div>
        <div id="st-disc-extra"></div>
      </div>`;

    const tbody = root.querySelector("#st-feature-body");
    // create rows once
    tbody.innerHTML = ST_KEYS_D.map(key => `<tr data-st-row="${key}">
      <th class="st-label">${esc(ST_LABELS_D[key])}</th>
      <td class="st-growth"></td>
      <td class="st-value"></td>
      <td><input type="number" class="st-num st-corr" data-corr="${key}" value="0"></td>
    </tr>`).join("");

    const update = () => {
      const res = computeCharStats(c, st, discSkill);
      res.rows.forEach(r => {
        const tr = tbody.querySelector('tr[data-st-row="' + r.key + '"]');
        if (!tr) return;
        tr.querySelector(".st-label").className = "st-label" + (r.individual ? " st-ind" : "");
        tr.querySelector(".st-growth").textContent = r.growthText;
        const valCell = tr.querySelector(".st-value");
        valCell.className = "st-value" + (r.individual ? " st-ind" : "");
        valCell.innerHTML = esc(r.rangeText) + (r.discipline ? ' <span class="st-disc">(+' + esc(r.discipline) + ")</span>" : "");
      });
      const groups = [
        ["HP", "MP", "SP"],
        ["探知", "陷阱解除", "陷阱回避"],
        ["攻击力", "魔力", "神力", "防御力", "法术防御力"],
        ["行动速度", "命中", "会心", "回避", "抵抗"],
      ];
      const tableHtml = labels => `<table class="stat-table st-ability-table"><thead><tr><th>能力值</th><th>数值</th></tr></thead><tbody>` +
        labels.map(lb => `<tr><th>${esc(lb)}</th><td>${esc(res.abilities[lb] || "—")}</td></tr>`).join("") + "</tbody></table>";
      root.querySelector("#st-abilities").innerHTML = `<div class="st-ability-grid">${groups.map(tableHtml).join("")}</div>`;
      const extra = root.querySelector("#st-disc-extra");
      if (res.discOther.length) {
        extra.innerHTML = `<table class="stat-table st-ability-table" style="margin-top:10px"><thead><tr><th>克己能力值</th><th>数值</th></tr></thead><tbody>` +
          res.discOther.map(o => `<tr><th>${esc(o.label)}</th><td>+${esc(o.value)}</td></tr>`).join("") + "</tbody></table>";
      } else extra.innerHTML = "";
    };

    const $r = sel => root.querySelector(sel);
    const refreshGradeOptions = () => {
      const sel = $r("#st-grade");
      const cur = st.gradeSel;
      const opts = gradeOptions(st.level);
      sel.innerHTML = opts;
      // keep current if still available
      if (cur !== "auto" && (GRADE_LV[Number(cur) - 1] ?? 0) < st.level) {
        st.gradeSel = "auto";
        sel.value = "auto";
      } else {
        sel.value = cur;
      }
    };
    $r("#st-level").addEventListener("input", e => {
      const v = Math.min(70, Math.max(1, Number(e.target.value) || 1));
      st.level = v;
      $r("#st-level-num").value = v;
      refreshGradeOptions();
      update();
    });
    $r("#st-level-num").addEventListener("input", e => {
      let v = Number(e.target.value);
      if (!Number.isFinite(v)) return;
      v = Math.min(70, Math.max(1, Math.round(v)));
      st.level = v;
      $r("#st-level").value = v;
      refreshGradeOptions();
      update();
    });
    $r("#st-grade").addEventListener("change", e => { st.gradeSel = e.target.value; update(); });
    $r("#st-indiv").addEventListener("change", e => { st.individual = e.target.value; update(); });
    $r("#st-will").addEventListener("change", e => { st.will = Number(e.target.value); update(); });
    const discSel = $r("#st-disc");
    if (discSel) discSel.addEventListener("change", e => { st.discLevel = Number(e.target.value) || 0; update(); });
    const jobSel = $r("#st-job");
    if (jobSel) jobSel.addEventListener("change", e => { st.jobId = Number(e.target.value); update(); });
    $r("#st-raw").addEventListener("change", e => { st.raw = e.target.checked; update(); });
    root.querySelectorAll(".st-corr").forEach(inp => inp.addEventListener("input", e => {
      const key = inp.dataset.corr;
      st.corrections[key] = Number(e.target.value) || 0;
      update();
    }));
    update();
  }

  async function initStatsTab(c) {
    const root = document.getElementById("stats-root");
    if (!root || root.dataset.ready === "1") return;
    root.dataset.ready = "1";
    try { await ensureSkillData(); } catch (e) { /* ignore */ }
    if (!document.body.contains(root)) return;
    buildStatsUI(c, root);
  }

  function openGalleryLightbox(item) {
    let ov = document.getElementById("gallery-overlay");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "gallery-overlay";
      ov.className = "gallery-overlay";
      ov.addEventListener("click", e => {
        if (e.target === ov || e.target.classList.contains("gallery-close")) ov.remove();
      });
      document.addEventListener("keydown", function onEsc(e) {
        if (e.key === "Escape") { const el = document.getElementById("gallery-overlay"); if (el) el.remove(); document.removeEventListener("keydown", onEsc); }
      });
      document.body.appendChild(ov);
    }
    ov.innerHTML = `<div class="gallery-lightbox"><button class="gallery-close">关闭</button><img src="${esc(item.src)}" alt="${esc(item.label)}"><div class="gallery-caption">${esc(item.label)}</div></div>`;
  }


  /* ---------- wiki detail ---------- */
  function renderDetail(id) {
    const c = byId[id];
    if (!c) { renderWikiList(); return; }
    const r = state.ratings[c.id] || {};
    const rarityCls = c.rarity_code === 300 ? "rarity-legend" : c.rarity_code === 200 ? "rarity-normal" : "rarity-noname";
    const elem = c.attribute;
    const ec = ELEM_COLORS[elem] || "#9ca3af";
    const job1 = c.jobs.find(j => j.primary) || c.jobs[0];
    const job2 = c.jobs.find(j => !j.primary) || null;
    const jobs = c.jobs.map(j => j.name).join(" / ");
    const badges = [
      !c.is_default ? '<span class="badge sp">SP</span>' : "",
      c.rarity_code === 300 ? '<span class="badge legend">传说</span>' : "",
    ].join("");
    const statCols = job2 ? [job1, job2] : [job1];
    const statHead = `<tr><th>特性</th><th colspan="${statCols.length}">1级数值</th></tr>`;
    const jobRow = `<tr><th>职业</th>${statCols.map(j => `<td class="job-cell">${esc(j ? j.name : "—")}</td>`).join("")}</tr>`;
    const statRows = STAT_KEYS.map(k => {
      const label = STAT_LABELS[k] || k;
      const cells = statCols.map(j => `<td class="${j ? weakCls(j.name, label) : ""}">${j ? jobStat(c, j.id, k) : "—"}</td>`).join("");
      return `<tr><th>${esc(label)}</th>${cells}</tr>`;
    }).join("");
    const sn = c.skill_names || {};
    const sd = c.skill_details || null;
    let skillGroups;
    if (sd) {
      skillGroups = [
        ["固有技能", sd.passive || []],
        ["角色专用技能", sd.active || []],
        ["继承技能", sd.inherit || []],
        ["潜在继承技能", sd.potential || []],
        ["克己技能", sd.discipline || []],
      ];
    } else {
      skillGroups = [
        ["固有技能", sn.passive ? [{ name: sn.passive }] : []],
        ["角色专用技能", sn.unique ? [{ name: sn.unique }] : []],
        ["继承技能", [sn.inherit, sn.inherit2].filter(Boolean).map(n => ({ name: n }))],
        ["克己技能", sn.discipline ? [{ name: sn.discipline }] : []],
      ];
    }
    const dialogue = c.dialogue || [];
    const campHtml = dialogue.length ? dialogue.map(d => `
      <div class="dialog-item">
        <div class="dialog-q">${esc(d.q)}</div>
        <div class="dialog-a">${esc(d.a)}</div>
      </div>`).join("") : '<div class="muted" style="padding:20px;text-align:center">暂无营地对话</div>';
    const tavern = c.tavern || [];
    const tavernHtml = tavern.filter(t => TAVERN_TOPICS[t.k]).map(t => {
      const replies = TAVERN_TOPICS[t.k];
      const ci = (t.o || 1) - 1;
      return `<div class="tavern-item">
        <div class="tavern-topic">${esc(t.k)}</div>
        <div class="tavern-replies">${replies.map((r, i) => `<span class="tavern-reply${i === ci ? " correct" : ""}">${esc(r)}</span>`).join("")}</div>
      </div>`;
    }).join("");
    const gallery = c.gallery || [];
    const galleryHtml = gallery.length
      ? `<div class="gallery-grid">${gallery.map((g, i) => `<div class="gallery-item" data-gidx="${i}" title="点击查看大图"><div class="gimg"><img src="${esc(g.src)}" alt="${esc(g.label)}" loading="lazy"></div><div class="glabel">${esc(g.label)}</div></div>`).join("")}</div>`
      : '<div class="muted" style="padding:20px;text-align:center">暂无可展示的图片</div>';

    $("#wiki-content").innerHTML = `
      <div class="wiki-toolbar">
        <button class="btn" id="d-back">← 返回列表</button>
        <span class="result-count">角色详情</span>
        <button class="btn primary" id="d-rate">${r.tier ? "评价 " + esc(r.tier) : "写评价"}</button>
      </div>
      <div class="detail-layout">
        <aside class="detail-sidebar">
          <div class="portrait-card">
            <img src="${imgPortrait(c)}" alt="${esc(c.name)}">
            <div class="portrait-badges">${badges}</div>
            <div class="portrait-elem" style="background:${ec}">${esc(elem)}</div>
            <div class="portrait-name">
              <div class="p-name">${esc(c.name)}</div>
              <div class="p-sub">${esc(c.race)} / ${esc(c.alignment || "—")}</div>
            </div>
          </div>
          <div class="detail-tabs">
            <button class="dtab active" data-dtab="info">基本信息</button>
            <button class="dtab" data-dtab="stats">特性/能力值</button>
            <button class="dtab" data-dtab="dialogue">对话</button>
            <button class="dtab" data-dtab="gallery">画廊</button>
          </div>
        </aside>
        <div class="detail-main">
          <div class="dtab-panel" id="dtab-info">
            <div class="detail-section">
              <h2>情报</h2>
              <table class="info-table">
                <tr><th>日文名</th><td>${esc(c.name_jp)}</td></tr>
                <tr><th>英文名</th><td>${esc(c.name_en)}</td></tr>
                <tr><th>上线</th><td>${esc((c.release_date || "").replace(/^##/, ""))}</td></tr>
                <tr><th>声优</th><td>${esc(c.character_voice || "—")}</td></tr>
              </table>
            </div>
            <div class="detail-section">
              <h2>信息</h2>
              <table class="info-table">
                <tr><th>风格</th><td>${esc(c.style || "基本")}</td></tr>
                <tr><th>稀有度</th><td class="${rarityCls}">${esc(c.rarity.name)}</td></tr>
                <tr><th>种族</th><td>${esc(c.race)}</td></tr>
                <tr><th>性别</th><td>${esc(c.gender)}</td></tr>
                <tr><th>性格</th><td>${esc(c.alignment || "—")}</td></tr>
                <tr><th>缘分</th><td>${esc(c.fate_type || "—")}</td></tr>
                <tr><th>阶级</th><td>${esc(c.grade || "—")}</td></tr>
              </table>
              <table class="stat-table" style="margin-top:10px">
                <thead>${statHead}</thead>
                <tbody>
                  ${jobRow}
                  ${statRows}
                </tbody>
              </table>
            </div>
            ${skillGroups.filter(g => g[1].length).map(g => `
              <div class="detail-section skill-section">
                <h2>${esc(g[0])}</h2>
                ${g[1].map(it => `<div class="skill-item">
                  ${it.id != null ? `<span class="skill-name skill-link" data-skill-id="${esc(it.id)}" title="点击查看「${esc(it.name)}」详情">${esc(it.name)}</span>` : `<span class="skill-name">${esc(it.name)}</span>`}${it.level ? `<span class="muted skill-lv"> Lv ${esc(it.level)}</span>` : ""}
                  ${it.desc ? `<div class="skill-desc">${esc(it.desc)}</div>` : ""}
                </div>`).join("")}
              </div>`).join("") || ""}
          </div>
          <div class="dtab-panel" id="dtab-dialogue" hidden>
            <div class="detail-section">
              <h2>营地对话</h2>
              ${campHtml}
            </div>
            <div class="detail-section">
              <h2>酒馆对话</h2>
              <div class="tavern-sub">选择饮料的类型不影响信赖度</div>
              ${tavernHtml || '<div class="muted" style="padding:10px;text-align:center">暂无酒馆对话</div>'}
            </div>
          </div>
          <div class="dtab-panel" id="dtab-stats" hidden>
            <div id="stats-root"><div class="detail-section"><div class="muted" style="padding:20px;text-align:center">加载中…</div></div></div>
          </div>
          <div class="dtab-panel" id="dtab-gallery" hidden>
            <div class="detail-section">
              <h2>画廊</h2>
              ${galleryHtml}
            </div>
          </div>
        </div>
      </div>`;
    $("#d-back").addEventListener("click", gotoList);
    $("#d-rate").addEventListener("click", () => openEditor(c.id));
    $("#wiki-content").querySelectorAll(".dtab").forEach(t => {
      t.addEventListener("click", () => {
        $("#wiki-content").querySelectorAll(".dtab").forEach(x => x.classList.remove("active"));
        t.classList.add("active");
        const tab = t.dataset.dtab;
        $("#wiki-content").querySelectorAll(".dtab-panel").forEach(p => p.hidden = (p.id !== "dtab-" + tab));
        if (tab === "stats") initStatsTab(c);
      });
    });
    $("#wiki-content").querySelectorAll(".gallery-item").forEach(el => {
      el.addEventListener("click", () => {
        const g = gallery[Number(el.dataset.gidx)];
        if (g) openGalleryLightbox(g);
      });
    });
    $("#wiki-content").querySelectorAll(".skill-link[data-skill-id]").forEach(el => {
      el.addEventListener("click", () => {
        const sid = Number(el.dataset.skillId);
        if (window.WIZ_V2 && window.WIZ_V2.openSkillById) window.WIZ_V2.openSkillById(sid);
      });
    });
  }

  /* ---------- export ---------- */
  $("#btn-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.ratings, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "wiz_ratings.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- 连接保活：EventSource 长连接；页面关闭连接断开后服务器自动退出 ---------- */
  (function keepAlive() {
    if (!IS_LOCAL_SERVER) return;
    if ("EventSource" in window) {
      let es = null;
      try { es = new EventSource("/api/events"); } catch (e) { es = null; }
      if (es) {
        window.addEventListener("pagehide", () => { try { es.close(); } catch (e) { /* ignore */ } });
        window.addEventListener("pageshow", ev => { if (ev.persisted) location.reload(); });
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden && es && es.readyState === 2) {
            try { es.close(); es = new EventSource("/api/events"); } catch (e) { /* ignore */ }
          }
        });
        return;
      }
    }
    // 兜底：浏览器不支持 EventSource 时用低频心跳
    setInterval(() => { fetch("/api/ping").catch(() => {}); }, 5000);
  })();

  /* ---------- init ---------- */
  document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => setView(t.dataset.view)));
  $("#btn-rating").addEventListener("click", () => {
    if (state.view === "rating") setView("wiki");
    else openRatingPanel();
  });
  (async function init() {
    state.ratings = await loadRatings();
    setView("wiki");
  })();
})();
