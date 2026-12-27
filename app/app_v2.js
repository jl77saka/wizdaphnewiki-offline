/* 数据查看器 v2：技能 / 武器 / 防具 / 物品 / 遗物 / 敌人 */
(function () {
  "use strict";

  const DATA = window.CHAR_DATA || { characters: [], jobs: {}, enums: {} };
  const JOBS = DATA.jobs || {};
  const PAGE_SIZE = 20;

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  function nl2br(s) { return esc(s).replace(/\r?\n/g, "<br>"); }
  function stripMarkup(t) {
    return String(t == null ? "" : t)
      .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[icon=[^\]]+\]/g, "")
      .replace(/<\/?color[^>]*>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "");
  }
  function cmpZh(a, b) { return String(a).localeCompare(String(b), "zh"); }
  function uniqueSortedZh(arr) { return [...new Set(arr.filter(Boolean))].sort(cmpZh); }

  /* ---------- data lazy loading ---------- */
  const DATA_DEFS = {
    skill: { file: "data_skill.js", global: "SKILL_DATA" },
    equip: { file: "data_equip.js", global: "EQUIP_DATA" },
    item: { file: "data_item.js", global: "ITEM_DATA" },
    relic: { file: "data_relic.js", global: "RELIC_DATA" },
    enemy: { file: "data_enemy.js", global: "ENEMY_DATA" },
    shop: { file: "data_shop.js", global: "SHOP_DATA" },
    map: { file: "data_map.js", global: "MAP_DATA" },
    pool: { file: "data_pool.js", global: "POOL_DATA" },
    blessing: { file: "data_blessing.js", global: "BLESSING_DATA" },
    junk: { file: "data_junk.js", global: "JUNK_DATA" },
    achievement: { file: "data_ach.js", global: "ACH_DATA" },
    fairy: { file: "data_equip.js", global: "EQUIP_DATA" },
  };
  const loadPromises = {};
  function ensureData(key) {
    const def = DATA_DEFS[key];
    if (window[def.global]) return Promise.resolve(window[def.global]);
    if (!loadPromises[key]) {
      loadPromises[key] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = def.file;
        s.onload = () => resolve(window[def.global]);
        s.onerror = () => reject(new Error("数据加载失败：" + def.file));
        document.head.appendChild(s);
      });
    }
    return loadPromises[key];
  }

  /* ---------- state ---------- */
  const P = {
    skill: { keyword: "", kind: "", job: "", source: "", subKind: "", page: 1 },
    weapon: { category: "", searchText: "", skill: "", soucateFilter: "all", showMaxLv: false, showMaxOverRank: false, page: 1 },
    armor: { category: "", searchText: "", skill: "", soucateFilter: "all", fairyFilter: "", fairySkill: "", showMaxLv: false, showMaxOverRank: false, page: 1 },
    item: { keyword: "", type: "", group: "all", page: 1 },
    relic: { searchText: "", align: "", inc: "", dec: "", double: false, showBrew: false, showPower: false, page: 1 },
    enemy: { keyword: "", race: "", attribute: "", kind: "", category: "all", bookOnly: false, page: 1 },
    fairy: {},
    junk: { searchText: "", maxQuality: "0", maxGrade: "0", maxTier: "0", page: 1 },
    achievement: { searchText: "", category: "", subCategory: "", status: "incomplete", page: 1 },
    shop: { group: 1, keyword: "", selectedId: null },
    map: { mapId: "", keyword: "", enemyOnly: false, page: 1 },
    pool: { keyword: "", page: 1 },
    blessing: { keyword: "", rarity: "-1", pool: 0, group: 0, page: 1 },
  };
  let currentTab = "character";

  /* ---------- tabs ---------- */
  function setActiveTab(name) {
    currentTab = name;
    document.querySelectorAll("#v2-tabbar .v2tab").forEach(b => b.classList.toggle("active", b.dataset.v2tab === name));
    const charBox = $("#v2-character"), panel = $("#v2-panel");
    if (name === "character") {
      charBox.hidden = false;
      panel.hidden = true;
      return;
    }
    charBox.hidden = true;
    panel.hidden = false;
    renderTab(name);
  }
  window.__v2ShowCharacter = function () { setActiveTab("character"); };
  window.__v2SetTab = function (tab) { setActiveTab(tab); };

  const TAB_DATA = {
    skill: ["skill"], weapon: ["equip"], armor: ["equip"], fairy: ["fairy"],
    junk: ["junk"], achievement: ["achievement"], item: ["item"], shop: ["shop", "item"],
    relic: ["relic"], enemy: ["enemy"], map: ["map", "enemy"], enemyPool: ["pool", "enemy"],
    blessing: ["blessing"],
  };
  function renderTab(name) {
    const panel = $("#v2-panel");
    const needs = TAB_DATA[name] || [];
    const notLoaded = needs.filter(k => !window[DATA_DEFS[k].global]);
    if (notLoaded.length) {
      panel.innerHTML = '<div class="v2-loading">数据加载中…</div>';
      Promise.all(needs.map(ensureData)).then(() => {
        if (currentTab === name) renderTabNow(name);
      }).catch(err => {
        if (currentTab === name) panel.innerHTML = '<div class="v2-loading">' + esc(err.message) + '</div>';
      });
      return;
    }
    renderTabNow(name);
  }
  function renderTabNow(name) {
    if (name === "skill") renderSkill();
    else if (name === "weapon") renderEquip("weapon");
    else if (name === "armor") renderEquip("armor");
    else if (name === "fairy") renderFairy();
    else if (name === "junk") renderJunk();
    else if (name === "achievement") renderAchievement();
    else if (name === "item") renderItem();
    else if (name === "shop") renderShop();
    else if (name === "relic") renderRelic();
    else if (name === "enemy") renderEnemy();
    else if (name === "map") renderMap();
    else if (name === "enemyPool") renderPool();
    else if (name === "blessing") renderBlessing();
  }

  /* ---------- helpers ---------- */
  function withFocus(root, fn) {
    const ae = document.activeElement;
    const id = ae && ae.id;
    let ss = null, se = null;
    try {
      if (ae && typeof ae.selectionStart === "number") { ss = ae.selectionStart; se = ae.selectionEnd; }
    } catch (e) { /* ignore */ }
    fn();
    if (id) {
      const el = document.getElementById(id);
      if (el) {
        el.focus();
        try { if (ss != null && typeof el.setSelectionRange === "function") el.setSelectionRange(ss, se); } catch (e) { /* ignore */ }
      }
    }
  }

  function pagerHtml(page, pages) {
    if (pages <= 1) return "";
    const nums = new Set([1, pages]);
    for (let p = Math.max(2, page - 2); p <= Math.min(pages - 1, page + 2); p++) nums.add(p);
    const sorted = [...nums].sort((a, b) => a - b);
    let html = '<div class="v2-pager"><button data-pg="prev"' + (page <= 1 ? " disabled" : "") + '>‹ 上一页</button>';
    let last = 0;
    for (const n of sorted) {
      if (n - last > 1) html += '<span class="pinfo">…</span>';
      html += '<button data-pg="' + n + '" class="' + (n === page ? "cur" : "") + '">' + n + "</button>";
      last = n;
    }
    html += '<button data-pg="next"' + (page >= pages ? " disabled" : "") + '>下一页 ›</button>';
    html += '<span class="pinfo">第 ' + page + " / " + pages + " 页</span></div>";
    return html;
  }
  function bindPager(root, st, rerender) {
    root.querySelectorAll("[data-pg]").forEach(btn => {
      btn.addEventListener("click", () => {
        const v = btn.dataset.pg;
        const pages = st._pages || 1;
        if (v === "prev") { if (st.page > 1) st.page--; }
        else if (v === "next") { if (st.page < pages) st.page++; }
        else st.page = Number(v);
        rerender();
      });
    });
  }

  function optionsHtml(list, value, placeholder) {
    let h = placeholder != null ? '<option value="">' + esc(placeholder) + "</option>" : "";
    for (const it of list) {
      const v = Array.isArray(it) ? it[0] : it;
      const l = Array.isArray(it) ? it[1] : it;
      h += '<option value="' + esc(v) + '"' + (String(v) === String(value) ? " selected" : "") + ">" + esc(l) + "</option>";
    }
    return h;
  }

  function jobName(id) {
    const j = JOBS[String(id)];
    if (j && j.zh) return j.zh;
    const e = DATA.enums && DATA.enums.job && DATA.enums.job[String(id)];
    return e || ("#" + id);
  }

  /* ---------- modal ---------- */
  let escHandler = null;
  function closeV2Modal() {
    const el = document.getElementById("v2-modal-overlay");
    if (el) el.remove();
    if (escHandler) { document.removeEventListener("keydown", escHandler); escHandler = null; }
  }
  function openV2Modal(html) {
    closeV2Modal();
    const div = document.createElement("div");
    div.className = "modal-overlay";
    div.id = "v2-modal-overlay";
    div.innerHTML = '<div class="v2-modal">' + html + "</div>";
    div.addEventListener("mousedown", e => { if (e.target === div) closeV2Modal(); });
    document.body.appendChild(div);
    const btn = div.querySelector(".v2-modal-close");
    if (btn) btn.addEventListener("click", closeV2Modal);
    escHandler = e => { if (e.key === "Escape") closeV2Modal(); };
    document.addEventListener("keydown", escHandler);
    return div;
  }

  const SOURCE_LABELS = {
    job: "职业", unique: "固有", inherit: "继承", potential: "潜在",
    discipline: "克己", equipment: "装备", equip_set: "套装",
    relic: "遗物", fate: "才能", bond: "缘",
  };
  function sourceLabel(s) { return SOURCE_LABELS[s] || s; }

  /* ================================================================
   *  技能
   * ================================================================ */
  function renderSkill() {
    const root = $("#v2-panel");
    const D = window.SKILL_DATA;
    const s = P.skill;
    const skills = D.skills;
    const kindMap = new Map();
    skills.forEach(x => { if (x.kind != null && x.kind_name) kindMap.set(x.kind, x.kind_name); });
    const kindOpts = [...kindMap.entries()].sort((a, b) => a[0] - b[0]).map(e => [e[0], e[1]]);
    const jobOpts = Object.values(JOBS).map(j => [j.i, j.zh || ("#" + j.i)]);
    const sortedJobs = [...jobOpts].sort((a, b) => (JOBS[String(a[0])].o || 0) - (JOBS[String(b[0])].o || 0));
    const srcSet = new Set();
    skills.forEach(x => (x.sources || []).forEach(v => srcSet.add(v)));
    const srcOpts = [...srcSet].map(v => [v, sourceLabel(v)]);
    const usedSub = new Set();
    skills.forEach(x => (x.sub_kinds || []).forEach(v => usedSub.add(v)));
    const subOpts = [...usedSub].sort((a, b) => a - b).map(v => [v, (v + " " + ((D.effectKinds[String(v)] || {}).name || "")).trim()]);

    const kw = s.keyword.trim().toLowerCase();
    const isNum = /^\d+$/.test(kw);
    const filtered = skills.filter(x => {
      if (s.kind !== "" && String(x.kind) !== String(s.kind)) return false;
      if (s.job !== "" && !(x.jobs || []).map(String).includes(String(s.job))) return false;
      if (s.source && !(x.sources || []).includes(s.source)) return false;
      if (s.subKind !== "" && !(x.sub_kinds || []).map(String).includes(String(s.subKind))) return false;
      if (kw) {
        if (isNum) { if (String(x.id) !== kw) return false; }
        else {
          const hay = [x.name, x.name_jp, x.name_en, x.chain_name].filter(Boolean).map(v => String(v).toLowerCase());
          if (!hay.some(h => h.includes(kw))) return false;
        }
      }
      return true;
    });
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(x => {
      const jn = (x.jobs || []).map(jobName).join(" / ") || "—";
      const sn = (x.sources || []).map(sourceLabel).join(" / ") || "—";
      return `<tr data-id="${x.id}">
        <td class="id-cell">${x.id}</td>
        <td class="left"><div>${esc(x.chain_name || x.name || "—")}</div><div class="sub">${esc(x.name_jp || "")}</div></td>
        <td class="nowrap">${esc(x.kind_name || "—")}</td>
        <td class="wrap">${esc(jn)}</td>
        <td class="wrap">${esc(sn)}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="5">没有符合条件的技能</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="sk-kw" class="v2-input w-search" placeholder="搜索技能名（中/日/英）或 ID" value="${esc(s.keyword)}">
        <select id="sk-kind">${optionsHtml(kindOpts, s.kind, "类型")}</select>
        <select id="sk-job">${optionsHtml(sortedJobs, s.job, "职业")}</select>
        <select id="sk-source">${optionsHtml(srcOpts, s.source, "来源")}</select>
        <select id="sk-sub">${optionsHtml(subOpts, s.subKind, "子效果")}</select>
        <button id="sk-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共 ${filtered.length} 条</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th style="width:8em">ID</th><th>技能</th><th style="width:8em">类型</th><th style="width:11em">职业</th><th style="width:11em">来源</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderSkill);
    $("#sk-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#sk-kind").addEventListener("change", e => { s.kind = e.target.value; s.page = 1; renderSkill(); });
    $("#sk-job").addEventListener("change", e => { s.job = e.target.value; s.page = 1; renderSkill(); });
    $("#sk-source").addEventListener("change", e => { s.source = e.target.value; s.page = 1; renderSkill(); });
    $("#sk-sub").addEventListener("change", e => { s.subKind = e.target.value; s.page = 1; renderSkill(); });
    $("#sk-reset").addEventListener("click", () => { P.skill = { keyword: "", kind: "", job: "", source: "", subKind: "", page: 1 }; renderSkill(); });
    bindPager(root, s, renderSkill);
    root.querySelectorAll("tbody tr[data-id]").forEach(tr => {
      tr.addEventListener("click", () => openSkillModal(Number(tr.dataset.id)));
    });
  }

  let charSkillIndex = null;
  function getCharSkillIndex() {
    if (charSkillIndex) return charSkillIndex;
    const idx = {};
    const add = (id, name, kind, cid) => {
      if (id == null) return;
      const k = String(id);
      const arr = (idx[k] = idx[k] || []);
      if (!arr.some(x => x.cid === cid && x.kind === kind)) arr.push({ name, kind, cid });
    };
    (DATA.characters || []).forEach(c => {
      const sk = c.skills || {};
      (sk.unique || []).forEach(id => add(id, c.name, "固有", c.id));
      (sk.inherit || []).forEach(id => add(id, c.name, "继承", c.id));
      (sk.potential || []).forEach(id => add(id, c.name, "潜在继承", c.id));
      (sk.discipline || []).forEach(d => add(typeof d === "object" ? d.i : d, c.name, "克己", c.id));
    });
    charSkillIndex = idx;
    return idx;
  }

  /* ----------------------------------------------------------------
   *  技能详情（仿 wiki DataSearcherV2 SkillModal）
   *  基本信息 / 描述 / 详细数值（重点项目 × 各等级）/ 等级效果（折叠）
   * ---------------------------------------------------------------- */
  const SK_STAT_NAME = {
    1: "攻击力", 2: "魔力", 3: "神力", 4: "防御力", 5: "法术防御力", 6: "抵抗", 7: "会心", 8: "会心回避",
    9: "探知", 10: "陷阱解除", 11: "陷阱回避", 12: "行动速度", 13: "回避", 14: "命中",
    20: "力量", 21: "智慧", 22: "信仰心", 23: "生命力", 24: "敏捷", 25: "灵巧", 26: "运气", 27: "等级", 28: "当前HP", 29: "最大HP",
  };
  const SK_RANGE_NAME = { 0: "近距离", 1: "中距离", 10: "远距离", 99: "依武器" };
  const SK_BUFF_TARGET = { 1: "HP", 2: "MP", 3: "SP", 4: "攻击力", 5: "防御力", 6: "魔力", 7: "法术防御力", 8: "神力", 9: "命中", 10: "回避", 11: "抵抗", 12: "会心", 14: "行动速度" };
  const SK_ATTR = { 1: "火", 2: "水", 3: "风", 4: "土", 5: "光", 6: "暗" };
  const SK_KIND_FOR_COND = { 1: "普通攻击", 2: "攻击技能", 3: "辅助技能", 4: "攻击魔法", 5: "回复魔法", 6: "强化魔法", 7: "妨碍魔法", 20: "设置陷阱", 90: "特殊" };
  const SK_HEAL_KINDS = new Set([1000, 1010, 1060]);       // 「恢复量」类效果
  const SK_PASSIVE_TIMINGS = new Set([1, 5]);              // 非战斗类发动时机（被动）
  const SK_SPELL_KINDS = new Set([4, 5, 6, 7]);            // 咒文
  const SK_JOB_NAMES = (DATA && DATA.enums && DATA.enums.job) || {};
  const SK_ONCE_RE = /一度しか使用でき|一度だけ使用される|只能使用一次|仅能使用一次|只能使用1次|仅可使用一次/;
  const SK_LABEL_SUF_RE = /@([a-z]{2})\s*$/i;

  function skEnumOf(table, code) {
    if (table == null || code == null) return null;
    const v = table[String(code)];
    if (v == null) return null;
    return typeof v === "string" ? v : (v.name || v.name_jp || null);
  }
  function skEnumText(D, key, code) { return skEnumOf((D.enums || {})[key], code); }
  function skSuffix(label) {
    const m = String(label == null ? "" : label).match(SK_LABEL_SUF_RE);
    return m ? m[1].toLowerCase() : null;
  }
  function skCleanLabel(label, idx) {
    const t = String(label == null ? ("参数" + (idx + 1)) : label).replace(/%+$/, "").replace(SK_LABEL_SUF_RE, "").trim();
    return t || ("参数" + (idx + 1));
  }
  function skEnumValue(D, suf, v) {
    switch (suf) {
      case "eq": return skEnumText(D, "equipment_type", v);
      case "el": return skEnumText(D, "attribute", v);
      case "bp": return SK_STAT_NAME[v] || null;
      case "bt": return SK_BUFF_TARGET[v] || null;
      case "ef": return ((D.effectKinds || {})[String(v)] || {}).name || null;
      case "kk": return skEnumText(D, "skill_kind", v);
      case "jb": return skEnumText(D, "job", v);
      case "dt": return skEnumText(D, "damage_type", v);
      case "tg": return skEnumText(D, "target", v);
      case "rc": return skEnumText(D, "race", v);
      case "sk": { const s = D.skillIndex && D.skillIndex[String(v)]; return s ? (s.name || null) : null; }
      default: return null;
    }
  }
  function skParamValue(D, rawLabel, v) {
    const suf = skSuffix(rawLabel);
    if (suf) {
      const r = skEnumValue(D, suf, v);
      if (r != null) return r;
    }
    const raw = String(rawLabel == null ? "" : rawLabel);
    if (/%+$/.test(raw)) return v + "%";
    return String(v);
  }
  // 单条子效果的字段列表 [{name, value, slot}]
  function skEffectFields(D, e, skill) {
    const out = [];
    const tbl = ((D.effectKinds || {})[String(e.kind)] || {});
    const labels = tbl.params || e.param_labels || [];
    (e.params || []).forEach((v, i) => {
      const rawLabel = labels[i];
      const name = skCleanLabel(rawLabel, i);
      let val;
      const suf = skSuffix(rawLabel);
      if (suf) {
        val = skEnumValue(D, suf, v) || String(v);
      } else if (e.kind === 6000 && i === 0) {
        const names = (D.enums || {}).enemy_names || {};
        const sm = (skill && skill.summons) || [];
        if (sm.length) {
          const uniq = [];
          sm.forEach(t => { if (t && t.c != null) { const n = names[String(t.c)] || ("#" + t.c); if (!uniq.includes(n)) uniq.push(n); } });
          val = uniq.length ? uniq.join(" / ") : String(v);
        } else val = String(v);
      } else {
        val = skParamValue(D, rawLabel, v);
      }
      out.push({ name, value: val, slot: i });
    });
    if (e.strength && !(e.params || []).includes(e.strength)) out.push({ name: "强度", value: String(e.strength) });
    if (e.turn) out.push({ name: "回合", value: Number(e.turn) >= 9999 ? "永久" : String(e.turn) });
    // 参照能力值的回复量 / 效果量（calc_*）
    const le = SK_HEAL_KINDS.has(e.kind || 0) ? "恢复量" : "效果量";
    const statName = c => (c == null || c === 0) ? "" : (SK_STAT_NAME[c] || ("#" + c));
    if (e.calc_reference_parameter_rate) {
      const d = statName(e.calc_reference_parameter);
      out.push({ name: d ? (le + " · " + d) : le, value: e.calc_reference_parameter_rate + "%" });
    }
    if (e.calc_reference_parameter_rate_2) {
      const d = statName(e.calc_reference_parameter_2);
      out.push({ name: d ? (le + "2 · " + d) : (le + "2"), value: e.calc_reference_parameter_rate_2 + "%" });
    }
    const hasCalc = !!(e.calc_reference_parameter_rate || e.calc_reference_parameter);
    if (hasCalc && e.calc_valid_cap_parameter_value) out.push({ name: le + "阈值", value: String(e.calc_valid_cap_parameter_value) });
    if (hasCalc && e.calc_valid_start_parameter_value) out.push({ name: le + "阈值起点", value: String(e.calc_valid_start_parameter_value) });
    if (e.reference_resist) out.push({ name: "抵抗类型", value: String(e.reference_resist) });
    if (e.target_race_ids && e.target_race_ids.length) {
      out.push({ name: "目标种族", value: e.target_race_ids.map(r => skEnumText(D, "enemy_species", r) || skEnumText(D, "race", r) || ("#" + r)).join(" / ") });
    }
    return out;
  }
  function skEffectFrom(D, e) {
    const nm = ((D.effectKinds || {})[String(e.kind)] || {}).name || e.kind_name || ("效果 #" + e.kind);
    return (e.from === "attack_start" ? "攻击前 · " : "") + nm;
  }
  // 同名技能变体的来源标签
  function skVariantOrigin(x) {
    const s = x.sources || [];
    if (s.includes("inherit")) return "继承版本";
    if (s.includes("equipment")) return "装备";
    if (s.includes("relic")) return "遗物";
    if (s.includes("discipline")) return "克己";
    if (s.includes("potential")) return "潜在";
    if (s.includes("fate")) return "才能";
    if (s.includes("bond")) return "缘";
    if (s.includes("equip_set")) return "套装技能";
    return "";
  }

  function openSkillModal(id) {
    const D = window.SKILL_DATA;
    if (!D) return;
    if (!D.skillIndex) {
      D.skillIndex = {};
      (D.skills || []).forEach(s => { if (!D.skillIndex[String(s.id)]) D.skillIndex[String(s.id)] = s; });
    }
    const x = D.skills.find(v => v.id === id);
    if (!x) return;
    const levels = x.levels || [];
    const eqt = (D.enums && D.enums.equipment_type) || {};
    const limits = (x.job_limited || []).map(jobName).join(" / ") || "—";
    const eqLimits = (x.equipment_limited || []).map(v => {
      const t = eqt[String(v)];
      return typeof t === "string" ? t : ((t && t.name) || ("#" + v));
    }).join(" / ") || "—";
    const chars = getCharSkillIndex()[String(x.id)] || [];
    const charHtml = chars.length ? chars.map(c => `<span class="v2-char-link v2-clickable" data-cid="${esc(c.cid)}">${esc(c.name)}</span>（${esc(c.kind)}）`).join("、") : "—";
    const learnHtml = (x.learn && x.learn.length)
      ? x.learn.map(l => esc(jobName(l.job)) + (l.get_lv != null ? " Lv" + l.get_lv : "")).join(" / ")
      : ((x.jobs || []).map(jobName).join(" / ") || "—");
    const srcHtml = (x.sources || []).map(sourceLabel).join(" / ") || "—";

    // ---- 同名技能（变体）下拉切换 ----
    const sameName = (D.skills || []).filter(v => v.name === x.name).sort((a, b) => a.id - b.id);
    const charIdx = getCharSkillIndex();
    const variantLabel = v => {
      let who = "";
      const ch = (charIdx[String(v.id)] || []).find(c => c.kind === "固有");
      if (ch) who = ch.name;
      else if (v.learn && v.learn.length && SK_JOB_NAMES[v.learn[0].job] != null) who = jobName(v.learn[0].job);
      else if ((v.jobs || []).length) who = jobName(v.jobs[0]);
      if (!who) who = skVariantOrigin(v);
      return who ? ("No." + v.id + " · " + who) : ("No." + v.id);
    };
    const variantBar = sameName.length > 1
      ? `<div class="sk-variant-wrap"><span class="sk-variants-label">同名技能</span><select id="sk-variant-sel" class="sk-variant-sel">${sameName.map(v => `<option value="${v.id}"${v.id === x.id ? " selected" : ""}>${esc(variantLabel(v))}</option>`).join("")}</select></div>`
      : "";

    // ---- 多动作技能（actions）页签 ----
    const actionsAll = [];
    {
      const seen = new Map();
      levels.forEach(l => (l.actions || []).forEach(a => { if (!seen.has(a.id)) seen.set(a.id, a); }));
      const arr = [...seen.values()];
      const maxLen = Math.max(0, ...levels.map(l => (l.actions || []).length));
      const multiLevels = levels.filter(l => (l.actions || []).length >= 2).length;
      const allUnnamed = arr.length > 0 && arr.every(a => !((a.name || a.name_jp || "").trim()));
      const ok = arr.length >= 2 && !(arr.length > maxLen || allUnnamed || (multiLevels > 0 && multiLevels < levels.length));
      if (ok) actionsAll.push(...arr);
    }
    const state = { actionId: actionsAll.length >= 2 ? actionsAll[0].id : null };
    function skillLevelsForAction(actionId) {
      if (actionId == null) return levels;
      return levels.map(l => {
        const acts = l.actions || [];
        if (!acts.length) return l;
        const a = acts.find(v => v.id === actionId);
        return Object.assign({}, l, {
          damage: (a && a.damage) || [],
          sub_effects: (a && a.sub_effects) || [],
        });
      });
    }

    // ---- 详细数值：构建行 ----
    function buildDetailRows(levels2) {
      const rows = [];
      const push = p => { if (p) rows.push(p); };
      const perLevel = (label, fn) => {
        const vals = levels2.map(l => { const v = fn(l); return (v == null || v === "") ? "" : String(v); });
        if (!vals.some(v => v !== "")) return null;
        return { label, values: vals };
      };
      const perDamage = (label, fn) => perLevel(label, l => (l.damage || []).map(fn).filter(v => v !== "" && v != null).join(" / "));
      const first = levels2[0] || {};
      const costUnit = first.cost_kind_name || "SP";
      push(perLevel("消耗 " + costUnit, l => l.cost == null ? "" : l.cost));
      const useLim = perLevel("使用次数", l => l.use_limit ? l.use_limit : "");
      push(useLim || (SK_ONCE_RE.test(x.description || "") ? { label: "使用次数", values: levels2.map(() => "1") } : null));
      push(perLevel("仇恨", l => l.hate ? l.hate : ""));
      push(perLevel("使用条件", l => (l.skill_condition_ids || []).length ? l.skill_condition_ids.map(c => "#" + c).join(" / ") : ""));
      push(perDamage("固定伤害", d => d.fixed_damage ? d.fixed_damage : ""));

      // 威力主属性：所有等级都只参照同一属性时，行名带上属性（如「威力 · 攻击力」）
      const refSet = new Set(), refSet2 = new Set();
      levels2.forEach(l => (l.damage || []).forEach(d => {
        if (d.reference_parameter) refSet.add(d.reference_parameter);
        if (d.reference_parameter_2) refSet2.add(d.reference_parameter_2);
      }));
      let refHtml = "", Ue = "威力";
      if (refSet.size === 1) {
        const a = [...refSet][0];
        const aName = SK_STAT_NAME[a];
        if (aName) {
          const r2 = [...refSet2].map(v => SK_STAT_NAME[v]).filter(Boolean);
          refHtml = r2.length === 1 ? (aName + "＋" + r2[0]) : aName;
          Ue = "威力 · " + refHtml;
        }
      }
      const atkRow = perDamage(Ue, d => d.attack_rate == null ? "" : (d.attack_rate + "%"));
      if (atkRow && refHtml) { atkRow.group = "威力"; atkRow.name = refHtml; }
      push(atkRow);
      push(perDamage("阈值", d => d.valid_cap_parameter_value ? d.valid_cap_parameter_value : ""));
      push(perDamage("双手威力", d => d.attack_rate_both_hands ? d.attack_rate_both_hands + "%" : ""));
      push(perDamage("双手阈值", d => d.valid_cap_parameter_value_both_hands ? d.valid_cap_parameter_value_both_hands : ""));
      push(perDamage("下限阈值", d => d.valid_start_parameter_value ? d.valid_start_parameter_value : ""));
      push(perDamage("命中修正", d => d.hit_rate == null ? "" : d.hit_rate));
      push(perDamage("会心修正", d => d.add_critical_rate ? String(d.add_critical_rate) : ""));
      push(perDamage("伤害倍率修正", d => (d.add_damage_rate && d.add_damage_rate !== 100) ? (d.add_damage_rate + "%") : ""));

      const isSpell = SK_SPELL_KINDS.has(x.kind || 0);
      const hideRange = !isSpell && (!!x.passive || SK_PASSIVE_TIMINGS.has(first.use_timing || 0));
      if (!hideRange) {
        const p = perLevel("射程", l => l.range_type == null ? "" : (SK_RANGE_NAME[l.range_type] || ("#" + l.range_type)));
        if (p && p.values.every(v => v === "依武器")) p.dim = true;
        push(p);
      }
      const dc = perDamage("攻击次数", d => d.damage_count ? (d.damage_count === 99 ? "依武器" : "×" + d.damage_count) : "");
      if (dc && dc.values.every(v => v === "依武器")) dc.dim = true;
      push(dc);
      push(perDamage("仅一次", d => d.only_once ? "是" : ""));

      // ---- 子效果分组（按显示名，如「攻击前 · 」前缀会并入组名）----
      const groups = new Map();
      levels2.forEach(l => (l.sub_effects || []).forEach(e => {
        const key = skEffectFrom(D, e);
        if (!groups.has(key)) groups.set(key, e.kind || 0);
      }));
      const groupKeys = [...groups.entries()].sort((a, b) => (a[1] - b[1]) || a[0].localeCompare(b[0]));
      const handledKinds = new Set(groups.values());
      const combo = [];

      // 嵌套子效果（child / extension / param_refs 带 kind / step_replace）→ 扁平列表
      function nestedOf(e) {
        const out = [];
        const walk = (list, depth, prefix) => {
          const cnt = new Map();
          list.forEach(f => { const q = skEffectFrom(D, f); cnt.set(q, (cnt.get(q) || 0) + 1); });
          const seq = new Map();
          list.forEach(f => {
            const g = skEffectFrom(D, f);
            let label = g;
            if ((cnt.get(g) || 1) > 1) { const n = (seq.get(g) || 0) + 1; seq.set(g, n); label = g + " " + n; }
            const path = prefix ? (prefix + " › " + label) : label;
            out.push({ depth, path, kind: f.kind, label, fields: skEffectFields(D, f, x) });
            walk(f.children || [], depth + 1, path);
          });
        };
        walk([...(e.child_sub_effects || []), ...(e.extension_effects || [])], 1, "");
        Object.entries(e.param_refs || {}).sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([pi, pr]) => {
          if (pr.kind == null && !((pr.children || []).length)) return;
          const u = Number(pi);
          const pl = skCleanLabel((e.param_labels || [])[u - 1], u - 1);
          const tmp = [];
          walk([pr], 1, "");
          tmp.forEach(f => out.push(Object.assign({}, f, { label: pl + " · " + f.label, path: "P:" + u + ":" + f.path, pl })));
        });
        (e.step_replace || []).forEach(sr => {
          const tmp = [];
          walk(sr.effects || [], 1, "");
          tmp.forEach(f => out.push(Object.assign({}, f, { label: "Step " + sr.step + " · " + f.label, path: "S:" + sr.step + ":" + f.path, dedupe: false })));
        });
        return out;
      }

      groupKeys.forEach(([gk, kindCode]) => {
        const of = l => (l.sub_effects || []).filter(e => skEffectFrom(D, e) === gk);
        const items = [];
        const add = (order, row) => items.push({ order, row });

        // 1) 效果名（无参数无字段时）→ 勾选行
        if (!levels2.some(l => of(l).some(e => skEffectFields(D, e, x).length > 0))) {
          if (levels2.some(l => of(l).some(e => (e.params || []).some(Boolean)))) {
            add(-1, { label: gk, values: levels2.map(l => of(l).length ? "✓" : ""), group: gk, kind: kindCode, always: true });
            items.sort((a, b) => a.order - b.order);
            items.forEach(it => combo.push(it.row));
          } else if (!/空データ/.test(gk)) {
            add(-1, { label: gk, values: levels2.map(l => of(l).length ? "✓" : ""), group: gk, kind: kindCode, always: true });
            items.sort((a, b) => a.order - b.order);
            items.forEach(it => combo.push(it.row));
          }
          return;
        }

        // 2) param_refs 中只有 params 的扩展参数
        const extMap = new Map();
        levels2.forEach((l, li) => of(l).forEach(e => {
          Object.entries(e.param_refs || {}).forEach(([pi, pr]) => {
            if (pr.kind != null || (pr.children && pr.children.length) || !(pr.params && pr.params.length)) return;
            const K = Number(pi);
            if (!extMap.has(K)) extMap.set(K, new Map());
            pr.params.forEach((pv, qi) => {
              const nm = "扩展参数" + (qi + 1);
              const arr = extMap.get(K).get(nm) || levels2.map(() => "");
              arr[li] = String(pv);
              extMap.get(K).set(nm, arr);
            });
          });
        }));
        const slotLabel = b => {
          for (const l of levels2) for (const e of of(l)) { const t = (e.param_labels || [])[b - 1]; if (t) return skCleanLabel(t, b - 1); }
          return "参数" + b;
        };
        for (const [K, mp] of [...extMap].sort((a, b) => a[0] - b[0])) {
          const kn = slotLabel(K);
          for (const [nm, vals] of mp) add((K - 1) * 10 + 5, { label: gk + " · " + kn + " · " + nm, values: vals, group: gk, name: kn + " · " + nm, kind: kindCode });
        }

        // 3) 各字段（参数 / 强度 / 回合 / 回复量 等），按出现顺序
        const names = [];
        const slotMap = new Map();
        levels2.forEach(l => of(l).forEach(e => skEffectFields(D, e, x).forEach(f => {
          if (!names.includes(f.name)) { names.push(f.name); if (f.slot != null) slotMap.set(f.name, f.slot); }
        })));
        names.forEach((nm, idx) => {
          const vals = levels2.map(l => of(l).map(e => { const f = skEffectFields(D, e, x).find(q => q.name === nm); return f ? f.value : null; }).filter(q => q != null && q !== "").join(" / "));
          if (!vals.some(v => v !== "")) return;
          const E = slotMap.get(nm);
          add(E != null ? E * 10 : 1000 + idx, { label: gk + " · " + nm, values: vals, group: gk, name: nm, kind: kindCode });
        });

        // 4) 施加率 / 阈值（reference_parameter_rate 系列）
        if (levels2.some(l => of(l).some(e => e.reference_parameter_rate))) {
          const refStat = levels2.map(l => { const e = of(l).find(v => v.reference_parameter_rate); return e ? SK_STAT_NAME[e.reference_parameter] : null; }).find(Boolean);
          const addRate = (nm, fn) => {
            const vals = levels2.map(l => of(l).map(fn).filter(Boolean).join(" / "));
            if (vals.some(v => v !== "")) add(2000 + items.length, { label: gk + " · " + nm, values: vals, group: gk, name: nm, kind: kindCode });
          };
          addRate(refStat ? ("施加率（" + refStat + "）") : "施加率", e => e.reference_parameter_rate ? (e.reference_parameter_rate + "%") : "");
          addRate("施加率阈值", e => e.abnormal_valid_cap_parameter_value ? e.abnormal_valid_cap_parameter_value : "");
          addRate("施加率下限阈值", e => e.abnormal_valid_start_parameter_value ? e.abnormal_valid_start_parameter_value : "");
        }

        // 5) 嵌套子效果（跨等级按路径合并）
        const merged = new Map();
        levels2.forEach((l, li) => of(l).forEach(e => nestedOf(e).forEach(f => {
          if (f.dedupe !== false && f.kind != null && handledKinds.has(f.kind)) return;
          if (!merged.has(f.path)) merged.set(f.path, Object.assign({}, f, { occ: levels2.map(() => []) }));
          merged.get(f.path).occ[li].push(f);
        })));
        for (const b of merged.values()) {
          const slot = b.pl != null ? Number(b.pl) : null;
          const order = (b.pl != null && !/^S:/.test(b.path)) ? (slot * 10 + 6) : (3000 + items.length);
          const fieldNames = [];
          b.fields.forEach(fd => { if (!fieldNames.includes(fd.name)) fieldNames.push(fd.name); });
          if (!fieldNames.length) {
            add(order, { label: b.label, values: levels2.map((_, li) => b.occ[li].length ? "✓" : ""), group: b.label, kind: b.kind, depth: b.depth, always: true });
            continue;
          }
          for (const fname of fieldNames) {
            const vals = levels2.map((_, li) => b.occ[li].map(it => { const ff = it.fields.find(q => q.name === fname); return ff ? ff.value : null; }).filter(q => q != null && q !== "").join(" / "));
            if (!vals.some(v => v !== "")) continue;
            add(order, { label: b.label + " · " + fname, values: vals, group: b.label, name: fname, kind: b.kind, depth: b.depth });
          }
        }

        items.sort((a, b) => a.order - b.order);
        items.forEach(it => combo.push(it.row));
      });

      // 双手威力 / 双手阈值 与单手完全相同时省略
      const dropIfSame = (a, b) => {
        const A = rows.find(r => r.label === a);
        const B = rows.find(r => r.label === b);
        if (A && B && A.values.join("|") === B.values.join("|")) rows.splice(rows.indexOf(A), 1);
      };
      dropIfSame("双手威力", Ue);
      dropIfSame("双手阈值", "阈值");
      return rows.concat(combo);
    }

    function detailTableHtml(rows2, lvCount) {
      const vis = rows2.filter(r => r.always || r.values.some(v => v !== ""));
      if (!vis.length) return "";
      const colSpan = lvCount + 1;
      let h = `<table class="sk-detail-table"><tbody>`;
      h += `<tr><th class="sk-dt-title" colspan="${colSpan}">详细数值</th></tr>`;
      h += `<tr><th class="sk-dt-item">项目</th>${levels.map(l => `<th>Lv${esc(l.level)}</th>`).join("")}</tr>`;
      vis.forEach(r => {
        const constant = new Set(r.values).size === 1;
        const dimCls = r.dim ? " sk-dim" : "";
        const indStyle = r.depth ? ` style="padding-left:${(0.5 + r.depth * 0.9).toFixed(2)}rem"` : "";
        const nameCell = r.group
          ? `${r.kind != null ? `<span class="sk-kind-badge">${esc(r.kind)}</span>` : ""}<span class="sk-gname">${esc(r.group)}</span>${r.name ? `<span class="sk-sepdot">·</span><span class="sk-subname">${esc(r.name)}</span>` : ""}`
          : esc(r.label);
        if (constant) {
          const v = r.values[0];
          h += `<tr><td class="sk-dt-item${dimCls}"${indStyle}>${nameCell}</td><td class="sk-dt-const${dimCls}" colspan="${lvCount}">${v === "" ? '<span class="sk-dt-dash">—</span>' : esc(v)}</td></tr>`;
        } else {
          h += `<tr><td class="sk-dt-item"${indStyle}>${nameCell}</td>${r.values.map(v => `<td class="${dimCls.trim()}">${v === "" ? '<span class="sk-dt-dash">—</span>' : esc(v)}</td>`).join("")}</tr>`;
        }
      });
      h += "</tbody></table>";
      return h;
    }

    // ---- 逐级效果（折叠）----
    function levelEffectsHtml(lv2) {
      return lv2.map((lv, idx) => {
        const meta = [];
        if (lv.cost != null) meta.push("消耗 " + lv.cost + " " + (lv.cost_kind_name || ""));
        if (lv.use_timing_name) meta.push(lv.use_timing_name);
        if (lv.use_limit != null) meta.push("次数 " + lv.use_limit);
        if (lv.hate != null) meta.push("仇恨 " + lv.hate);
        const desc = lv.description || (idx === 0 ? x.description : "");
        const eff = (lv.sub_effects || []).map(e => {
          let t = "◆ " + esc(e.kind_name || ("效果 #" + e.kind));
          if (e.params && e.params.length) {
            t += "（" + e.params.map((v, i2) => esc((e.param_labels || [])[i2] || ("参数" + (i2 + 1))) + " " + v).join("，") + "）";
          }
          if (e.strength != null) t += " · 强度 " + esc(e.strength);
          if (e.turn != null) t += " · " + (e.turn >= 9999 ? "永久" : esc(e.turn) + " 回合");
          if (e.target_text) t += " · 目标：" + esc(e.target_text);
          return '<div class="eff">' + t + "</div>";
        }).join("");
        const dm = lv.damage || [];
        let dmgHtml = "";
        if (dm.length) {
          dmgHtml = '<table class="v2-dmg-table"><thead><tr><th>伤害类型</th><th>威力</th><th>双手威力</th><th>伤害倍率</th><th>固定伤害</th><th>命中修正</th><th>会心修正</th><th>次数</th><th>参照属性</th><th>目标</th></tr></thead><tbody>' +
            dm.map(d => "<tr>" +
              "<td>" + esc(d.damage_type_name || "—") + "</td>" +
              "<td>" + (d.attack_rate != null ? esc(d.attack_rate) + "%" : "—") + "</td>" +
              "<td>" + (d.attack_rate_both_hands != null ? esc(d.attack_rate_both_hands) + "%" : "—") + "</td>" +
              "<td>" + (d.add_damage_rate != null ? esc(d.add_damage_rate) + "%" : "—") + "</td>" +
              "<td>" + (d.fixed_damage != null ? esc(d.fixed_damage) : "—") + "</td>" +
              "<td>" + (d.hit_rate != null ? esc(d.hit_rate) : "—") + "</td>" +
              "<td>" + (d.add_critical_rate != null ? esc(d.add_critical_rate) : "—") + "</td>" +
              "<td>" + (d.damage_count != null ? esc(d.damage_count) : "—") + "</td>" +
              "<td>" + esc(d.reference_parameter_name || "—") + "</td>" +
              "<td>" + esc(d.target_text || "—") + "</td>" +
              "</tr>").join("") + "</tbody></table>";
        }
        return `<div class="v2-skill-block">
          <div class="lv-title">Lv ${esc(lv.level != null ? lv.level : idx + 1)}${meta.length ? " · " + esc(meta.join(" · ")) : ""}</div>
          ${desc ? '<div class="desc">' + esc(desc) + "</div>" : ""}
          ${eff}
          ${dmgHtml}
        </div>`;
      }).join("") || '<div class="v2-rel">无等级数据</div>';
    }

    // ---- 基本信息 ----
    const lv0 = skillLevelsForAction(state.actionId)[0] || {};
    const dmg0 = lv0.damage || [];
    const targets = [...new Set([...dmg0.map(d => d.target_text), ...((lv0.sub_effects || []).map(e => e.target_text))].filter(t => t && t !== "#N/A"))];
    const isPassiveSkill = !!x.passive || SK_PASSIVE_TIMINGS.has(lv0.use_timing || 0);
    const typeTags = [SK_SPELL_KINDS.has(x.kind || 0) ? "咒文" : (isPassiveSkill ? "被动" : "主动"), x.kind_name || ("#" + x.kind)];
    const timingTexts = [];
    levels.forEach(l => (l.activate_timing || []).forEach(r => {
      const parts = [];
      (r.conditions || []).forEach(g => {
        const p0 = (g.params || [])[0];
        if (g.kind === 470) {
          const q = (g.params || []).map(k => SK_KIND_FOR_COND[k] || ("技能种类 " + k));
          if (q.length) parts.push(q.join(" / ") + "时");
        } else if (g.kind === 440) {
          if (p0 != null) parts.push("概率 " + p0 + "%");
        } else if (g.kind_name) {
          parts.push((g.params || []).length ? (g.kind_name + " " + g.params.join(" ")) : g.kind_name);
        }
      });
      const f = parts.join(" · ");
      if (f && !timingTexts.includes(f)) timingTexts.push(f);
    }));
    const useTimings = [...new Set(levels.map(l => l.use_timing_name).filter(Boolean))];
    const dmgTypes = [...new Set(levels.flatMap(l => (l.damage || []).map(d => {
      const attrs = (d.aptitude_ids || []).map(a => SK_ATTR[a]).filter(Boolean).join("");
      const dt = d.damage_type_name || (d.damage_type != null ? ("#" + d.damage_type) : "");
      return attrs ? (dt + " · " + attrs) : dt;
    }).filter(Boolean)))];
    const basic = [];
    basic.push(["类型", `<span class="sk-tagrow">${typeTags.map(t => `<span class="sk-tag">${esc(t)}</span>`).join("")}</span>`, true]);
    basic.push(["最大等级", esc(x.max_level != null ? x.max_level : "—"), false]);
    if (timingTexts.length) basic.push(["发动时机", esc(timingTexts.join(" / ")), false]);
    if (targets.length) basic.push(["技能目标", esc(targets.join(" / ")), false]);
    if (dmgTypes.length) basic.push(["伤害种类", esc(dmgTypes.join(" / ")), false]);
    if ((x.summons || []).length) {
      const en = (D.enums || {}).enemy_names || {};
      const smap = new Map();
      x.summons.forEach(sm => {
        if (!sm || sm.c == null) return;
        const key = sm.c + "-" + (sm.v == null ? "" : sm.v) + "-" + (sm.lv || 0);
        const cur = smap.get(key);
        if (cur) cur.count += (sm.n || 1);
        else smap.set(key, { c: sm.c, name: en[String(sm.c)] || ("#" + sm.c), level: sm.lv || 0, count: sm.n || 1 });
      });
      if (smap.size) {
        basic.push(["召唤", esc([...smap.values()].map(v => v.name + " ×" + v.count).join("、")), false]);
      }
    }
    if ((x.job_limited || []).length) basic.push(["职业限制", esc(limits), false]);
    if ((x.equipment_limited || []).length) basic.push(["武器限制", esc(eqLimits), false]);
    basic.push(["来源", esc(srcHtml), false]);
    basic.push(["职业", learnHtml, false]);
    basic.push(["角色", charHtml, false]);
    let basicHtml = "";
    for (let i = 0; i < basic.length; i++) {
      const a = basic[i], b = basic[i + 1];
      if (b && !a[2] && !b[2]) {
        basicHtml += `<tr><th>${esc(a[0])}</th><td>${a[1]}</td><th>${esc(b[0])}</th><td>${b[1]}</td></tr>`;
        i++;
      } else {
        basicHtml += `<tr><th>${esc(a[0])}</th><td colspan="3">${a[1]}</td></tr>`;
      }
    }

    const lvDesc = [];
    {
      let prev = x.description || "";
      levels.forEach(l => {
        const t = l.description;
        if (t && t !== prev) { prev = t; lvDesc.push({ level: l.level, text: t }); }
      });
    }
    const descHtml = `<div class="sk-desc-main">${esc(x.description || "—")}</div>${x.detail_description ? `<div class="sk-desc-sub">${esc(x.detail_description)}</div>` : ""}${lvDesc.map(d => `<div class="sk-desc-sub"><span class="sk-desc-lv">${esc(d.level)}级以上：</span>${esc(d.text)}</div>`).join("")}`;
    const actionTabs = actionsAll.length >= 2
      ? `<div class="sk-action-tabs">${actionsAll.map((a, i) => `<button class="sk-atab${i === 0 ? " active" : ""}" data-aid="${esc(a.id)}">${esc(a.name || a.name_jp || ("技能 " + (i + 1)))}</button>`).join("")}</div>`
      : "";

    function renderDetail() {
      const lv2 = skillLevelsForAction(state.actionId);
      const rows2 = buildDetailRows(lv2);
      const tbl = detailTableHtml(rows2, lv2.length);
      const wrap = document.getElementById("sk-detail-wrap");
      if (wrap) wrap.innerHTML = tbl || '<div class="v2-rel">无详细数值</div>';
      const lvWrap = document.getElementById("sk-level-wrap");
      if (lvWrap) lvWrap.innerHTML = levelEffectsHtml(lv2);
    }

    openV2Modal(`<div class="v2-modal-head">
        <div>
          <div class="v2-modal-title">${esc(x.name || x.name_jp || ("#" + x.id))}</div>
          <div class="v2-modal-sub">${esc([x.name_jp, x.name_en].filter(Boolean).join(" / "))} · ID ${x.id}</div>
        </div>
        <button class="v2-modal-close">关闭</button>
      </div>
      ${variantBar}
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基本信息</h2>
          <table class="v2-kv sk-basic"><tbody>${basicHtml}</tbody></table>
        </div>
        <div class="detail-section">
          <h2>描述</h2>
          <div class="v2-skill-block">${descHtml}</div>
        </div>
        <div class="detail-section">
          <h2>详细数值（${levels.length} 级）</h2>
          ${actionTabs}
          <div class="sk-detail-wrap" id="sk-detail-wrap"></div>
        </div>
        <div class="detail-section">
          <h2>等级效果（${levels.length}）</h2>
          <details class="v2-details"><summary>展开 / 收起逐级效果</summary><div id="sk-level-wrap"></div></details>
        </div>
      </div>`);
    renderDetail();
    const smodal = document.getElementById("v2-modal-overlay");
    if (smodal) {
      smodal.querySelectorAll(".v2-char-link").forEach(el => el.addEventListener("click", () => {
        const cid = Number(el.dataset.cid);
        closeV2Modal();
        if (window.__appGotoDetail) window.__appGotoDetail(cid);
      }));
      const vsel = smodal.querySelector("#sk-variant-sel");
      if (vsel) vsel.addEventListener("change", () => openSkillModal(Number(vsel.value)));
      smodal.querySelectorAll(".sk-atab").forEach(el => el.addEventListener("click", () => {
        state.actionId = Number(el.dataset.aid);
        smodal.querySelectorAll(".sk-atab").forEach(b => b.classList.toggle("active", b === el));
        renderDetail();
      }));
    }
  }

  /* ================================================================
   *  武器 / 防具
   * ================================================================ */
  const STAT_COLS_WEAPON = ["atk", "c", "mag", "div", "def", "mdef", "spe", "acc", "sur", "eva", "res"];
  const STAT_COLS_ARMOR = ["atk", "mag", "div", "def", "mdef", "spe", "acc", "sur", "eva", "res"];
  const EQ_SHORT = { atk: "攻击", c: "次数", mag: "魔力", div: "神力", def: "防御", mdef: "魔防", spe: "速度", acc: "命中", sur: "会心", eva: "回避", res: "抵抗", det: "探知", dtrap: "陷解", etrap: "陷回" };
  const EQ_FULL = { atk: "攻击力", c: "次数", mag: "魔力", div: "神力", def: "防御力", mdef: "法术防御力", spe: "速度", acc: "命中", sur: "会心", eva: "回避", res: "抵抗", det: "探知", dtrap: "陷阱解除", etrap: "陷阱回避" };
  const EQ_OVER_KEYS = ["atk", "mag", "div", "def", "mdef"];

  function eqOver(e, k, st) {
    if (!st.showMaxOverRank || !EQ_OVER_KEYS.includes(k)) return 0;
    const or = e.over_rank && e.over_rank.length ? e.over_rank[e.over_rank.length - 1] : null;
    return or ? (or[k] || 0) : 0;
  }
  function eqVal(e, k, st) {
    const base = ((st.showMaxLv ? e.max_stats : e.stats) || {})[k] || 0;
    return base + eqOver(e, k, st);
  }
  function eqBaseRef(D, e) {
    return D.baseStat[e.type + "R" + e.rank] || D.baseStat[e.type] || {};
  }
  function eqCellClass(D, e, k, v, st, isWeapon) {
    if (st.showMaxOverRank && eqOver(e, k, st) > 0) return "c-blue";
    if (e.type === "工具") return "";
    if (st.showMaxLv) {
      const mx = ((e.max_stats || {})[k] || 0) + eqOver(e, k, st);
      const mn = ((e.stats || {})[k] || 0) + eqOver(e, k, st);
      const diff = mx - mn;
      if (k === "c" && diff === 1) return "";
      if (diff > 0) return "c-green";
      if (diff < 0) return "c-red";
      return ((e.stats || {})[k] || 0) === 0 ? "c-gray" : "";
    }
    const base = eqBaseRef(D, e)[k];
    if (base === -1) return "";
    const b = base || 0;
    if (isWeapon) {
      if (k === "atk" && v > 0 || k === "c" && v === 1 || k === "mag" && v > 0 || k === "div" && v > 0) return "";
    } else {
      if (k === "def" && v > 0 || k === "mdef" && v > 0) return "";
    }
    if (v > b) return "c-green";
    if (v < b) return "c-red";
    if (b === 0) return "c-gray";
    return "";
  }
  function eqTraitText(e) {
    const arr = [...(e.traits || []), ...(e.skills || [])].filter(x => x && x.name && x.name !== "力量适应+");
    return arr.map(x => (x.level ? x.name + " Lv" + x.level : x.name)).join(" / ");
  }

  function renderEquip(group) {
    const root = $("#v2-panel");
    const D = window.EQUIP_DATA;
    const isWeapon = group === "weapon";
    const s = P[group];
    const all = D.equipments;
    const isWeaponEquip = e => e.category === "武器" || e.category === "工具";
    const pool = all.filter(e => isWeapon === isWeaponEquip(e));

    // categories from baseStat (exclude R variants)
    let catOpts = Object.entries(D.baseStat || {})
      .filter(([t, v]) => !t.includes("R") && (isWeapon ? v.i < 100 : v.i >= 100))
      .sort((a, b) => a[1].i - b[1].i)
      .map(a => a[0]);
    pool.forEach(e => { if (e.type && !catOpts.includes(e.type) && !Object.keys(D.baseStat || {}).includes(e.type)) catOpts.push(e.type); });
    catOpts = [...new Set(catOpts)];
    if (s.category && !catOpts.includes(s.category)) s.category = "";

    const traitSet = new Set();
    pool.forEach(e => {
      [...(e.traits || []), ...(e.skills || [])].forEach(x => { if (x && x.name) traitSet.add(x.name); });
    });
    const traitOpts = [...traitSet].sort(cmpZh);
    let fairySkillOpts = [];
    if (!isWeapon) {
      const fs = new Set();
      pool.forEach(e => (e.set_skills || []).forEach(x => { if (x.skill_name) fs.add(x.skill_name); }));
      fairySkillOpts = [...fs].sort(cmpZh);
    }

    const kw = s.searchText.trim().toLowerCase();
    const isNum = /^\d+$/.test(kw);
    const filtered = pool.filter(e => {
      if (kw) {
        if (isNum) {
          if (String(e.id) !== kw && String(e.collection_id) !== kw) return false;
        } else {
          if (!((e.name || "").includes(s.searchText.trim()) || (e.name_jp || "").includes(s.searchText.trim()))) return false;
        }
      }
      if (s.category && e.type !== s.category) return false;
      if (s.skill && ![...(e.skills || []), ...(e.traits || [])].some(x => x && x.name === s.skill)) return false;
      if (s.soucateFilter === "show" && e.soucate !== 9) return false;
      if (s.soucateFilter === "hide" && e.soucate === 9) return false;
      if (!isWeapon) {
        if (s.fairyFilter === "0" && e.fa_can !== 0) return false;
        if (s.fairyFilter === "1" && e.fa_can !== 1 && e.fa_can !== 2) return false;
        if (s.fairyFilter === "2" && e.fa_can !== 2) return false;
        if (s.fairySkill && !(e.set_skills || []).some(x => x.skill_name === s.fairySkill)) return false;
      }
      return true;
    }).sort((a, b) => {
      if (a.rank !== b.rank) return b.rank - a.rank;
      if (a.soucate !== b.soucate) return b.soucate - a.soucate;
      return b.id - a.id;
    });

    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const statCols = isWeapon ? STAT_COLS_WEAPON : STAT_COLS_ARMOR;
    const extraCols = ["det", "dtrap", "etrap"];
    const headCells = statCols.map(k => '<th style="width:2.4em">' + EQ_SHORT[k] + "</th>").join("") +
      extraCols.map(k => "<th>" + EQ_SHORT[k] + "</th>").join("");
    const body = rows.length ? rows.map(e => {
      const cells = statCols.map(k => {
        const v = eqVal(e, k, s);
        const cls = k === "c" ? "" : eqCellClass(D, e, k, v, s, isWeapon);
        const text = k === "c" ? (isWeapon ? "×" + v : "—") : v;
        return '<td class="' + cls + '">' + text + "</td>";
      }).join("");
      const extra = extraCols.map(k => {
        const v = eqVal(e, k, s);
        const cls = v > 0 ? "c-green" : "c-gray";
        return '<td class="' + cls + '">' + v + "</td>";
      }).join("");
      const nmCls = e.soucate === 9 ? "c-special" : "";
      return `<tr data-id="${e.id}">
        <td class="left"><div class="${nmCls}" title="${esc((e.sou || []).join(" / "))}">${esc(e.name)}${e.soucate === 9 ? '<span class="tag cls">特典</span>' : ""}</div><div class="sub">${esc(e.name_jp || "")}</div></td>
        <td class="nowrap">${esc(e.type)}</td>
        <td>${esc(e.rank)}</td>
        ${cells}
        ${extra}
        <td class="left wrap" style="max-width:220px">${esc(eqTraitText(e) || "—")}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="' + (5 + statCols.length + extraCols.length) + '">没有符合条件的装备</td></tr>';

    const catBtns = '<button class="v2-btn small ' + (s.category === "" ? "primary" : "") + '" data-cat="">全部</button>' +
      catOpts.map(c => '<button class="v2-btn small ' + (s.category === c ? "primary" : "") + '" data-cat="' + esc(c) + '">' + esc(c) + "</button>").join("");

    const armorExtraCtl = isWeapon ? "" : `
        <select id="eq-fairy">${optionsHtml([["0", "不适用"], ["1", "可用"], ["2", "专用"]], s.fairyFilter, "妖精")}</select>
        <select id="eq-fairyskill">${optionsHtml(fairySkillOpts, s.fairySkill, "妖精技能")}</select>`;

    const legend = (s.showMaxOverRank ? '<div>※ 淡蓝色表示该属性已叠加满材质补强；没有补强数据的装备不变。</div>' : "") +
      (s.showMaxLv ? "<div>※ 表中绿色表示升级时有数值提升的属性。</div>"
        : "<div>※ 表中红色表示比同类型装备的基准值低，绿色表示比同类型装备的基准值高。部分装备主要属性不参与该比较。</div>");

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-catbar">${catBtns}</div>
      <div class="v2-toolbar">
        <input id="eq-kw" class="v2-input w-search" placeholder="支持中日名字、ID" value="${esc(s.searchText)}">
        <select id="eq-skill">${optionsHtml(traitOpts, s.skill, "特性")}</select>
        <select id="eq-sou">${optionsHtml([["all", "全部显示"], ["show", "只显示特典"], ["hide", "不显示特典"]], s.soucateFilter, null)}</select>
        ${armorExtraCtl}
        <label class="v2-check"><input type="checkbox" id="eq-maxlv" ${s.showMaxLv ? "checked" : ""}>显示满强化</label>
        <label class="v2-check"><input type="checkbox" id="eq-maxover" ${s.showMaxOverRank ? "checked" : ""}>显示满材质补强</label>
        <button id="eq-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共 ${filtered.length} 个符合条件的装备</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th class="left" style="width:13em">装备</th><th style="width:6em">类型</th><th style="width:3em">阶级</th>${headCells}<th class="left">特性</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-legend">${legend}</div>
    </div>`;

    const rerender = () => withFocus(root, () => renderEquip(group));
    $("#eq-kw").addEventListener("input", e => { s.searchText = e.target.value; s.page = 1; rerender(); });
    $("#eq-skill").addEventListener("change", e => { s.skill = e.target.value; s.page = 1; renderEquip(group); });
    $("#eq-sou").addEventListener("change", e => { s.soucateFilter = e.target.value; s.page = 1; renderEquip(group); });
    if (!isWeapon) {
      $("#eq-fairy").addEventListener("change", e => { s.fairyFilter = e.target.value; s.page = 1; renderEquip(group); });
      $("#eq-fairyskill").addEventListener("change", e => { s.fairySkill = e.target.value; s.page = 1; renderEquip(group); });
    }
    $("#eq-maxlv").addEventListener("change", e => { s.showMaxLv = e.target.checked; renderEquip(group); });
    $("#eq-maxover").addEventListener("change", e => { s.showMaxOverRank = e.target.checked; renderEquip(group); });
    $("#eq-reset").addEventListener("click", () => {
      if (isWeapon) P.weapon = { category: "", searchText: "", skill: "", soucateFilter: "all", showMaxLv: false, showMaxOverRank: false, page: 1 };
      else P.armor = { category: "", searchText: "", skill: "", soucateFilter: "all", fairyFilter: "", fairySkill: "", showMaxLv: false, showMaxOverRank: false, page: 1 };
      renderEquip(group);
    });
    root.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
      s.category = b.dataset.cat; s.page = 1; renderEquip(group);
    }));
    bindPager(root, s, () => renderEquip(group));
    root.querySelectorAll("tbody tr[data-id]").forEach(tr => {
      tr.addEventListener("click", () => openEquipModal(Number(tr.dataset.id)));
    });
  }

  function openEquipModal(id) {
    const D = window.EQUIP_DATA;
    if (!D) return;
    const e = D.equipments.find(v => v.id === id);
    if (!e) return;
    const raceName = rid => {
      const r = (D.enums && D.enums.race || {})[String(rid)];
      return typeof r === "string" ? r : ((r && r.name) || ("#" + rid));
    };
    const faText = e.fa_can === 2 ? "专用" : e.fa_can === 1 ? "可用" : "不适用";
    const shopHtml = (e.shop || []).length
      ? '<table class="v2-shop-table"><thead><tr><th>商店</th><th>价格</th><th>货币</th><th>数量</th></tr></thead><tbody>' +
        e.shop.map(sh => "<tr><td>" + esc(sh.shop_name || "—") + '</td><td class="num">' + esc(sh.price != null ? sh.price : "—") + "</td><td>" + esc(sh.currency_name || "—") + '</td><td class="num">' + esc(sh.quantity != null ? sh.quantity : "—") + "</td></tr>").join("") +
        "</tbody></table>"
      : '<span class="v2-rel">—</span>';

    const traitBlocks = (e.traits || []).map(x => `<div class="v2-skill-block">
        <div class="lv-title">${esc(x.name || "—")}${x.level ? " Lv" + esc(x.level) : ""}</div>
        ${x.desc ? '<div class="desc">' + esc(x.desc) + "</div>" : ""}
      </div>`).join("");
    const skillBlocks = (e.skills || []).map(x => `<div class="v2-skill-block">
        <div class="lv-title"><span class="v2-clickable" data-skill-id="${esc(x.id)}" title="点击查看技能详情">${esc(x.name || "—")}${x.level ? " Lv" + esc(x.level) : ""}</span></div>
        ${x.desc ? '<div class="desc">' + esc(x.desc) + "</div>" : ""}
      </div>`).join("");
    const skillsHtml = (traitBlocks + skillBlocks) || '<div class="v2-rel">无</div>';

    const setHtml = (e.set_skills || []).length ? e.set_skills.map(x => `<div class="v2-skill-block">
        <div class="lv-title">${x.skill_id != null ? `<span class="v2-clickable" data-skill-id="${esc(x.skill_id)}" title="点击查看技能详情">${esc(x.skill_name || "—")}</span>` : esc(x.skill_name || "—")}${x.desc ? "（" + esc(x.desc.split("\n")[0]) + "）" : ""}</div>
        <div class="eff">需要装备 ${esc(x.require_count)} 件 · 最大 Lv ${esc(x.max_level)} · 每件 +${esc(x.add_skill_level)} 级</div>
        ${x.desc ? '<div class="desc">' + esc(x.desc) + "</div>" : ""}
      </div>`).join("") : '<div class="v2-rel">无</div>';

    const statKeys = (D.statKeys || Object.keys(EQ_FULL));
    const presentKeys = statKeys.filter(k => ((e.stats || {})[k] || 0) !== 0 || ((e.max_stats || {})[k] || 0) !== 0);
    const statHtml = '<table class="v2-kv"><thead><tr><th>属性</th><th>+0</th><th>满强化</th><th>强化提升</th></tr></thead><tbody>' +
      presentKeys.map(k => {
        const a = (e.stats || {})[k] || 0, b = (e.max_stats || {})[k] || 0;
        const diff = b - a;
        return "<tr><th>" + esc(EQ_FULL[k] || k) + '</th><td class="num">' + a + '</td><td class="num">' + b + '</td><td class="num ' + (diff > 0 ? "c-green" : "c-gray") + '">' + (diff > 0 ? "+" + diff : "—") + "</td></tr>";
      }).join("") + "</tbody></table>";

    const lvKeys = presentKeys.length ? presentKeys : statKeys.slice(0, 5);
    const lvHtml = (e.levels || []).length ? '<details class="v2-details"><summary>强化曲线（${e.levels.length} 级）</summary><table class="v2-kv"><thead><tr><th>等级</th>' +
      lvKeys.map(k => "<th>" + esc(EQ_SHORT[k] || EQ_FULL[k] || k) + "</th>").join("") + "</tr></thead><tbody>" +
      e.levels.map(lv => "<tr><th>Lv " + esc(lv.level) + "</th>" + lvKeys.map(k => '<td class="num">' + esc(lv[k] != null ? lv[k] : 0) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></details>" : "";
    const overKeys = EQ_OVER_KEYS.filter(k => (e.over_rank || []).some(o => (o[k] || 0) !== 0));
    const overHtml = (e.over_rank || []).length ? '<details class="v2-details"><summary>材质补强（${e.over_rank.length} 条）</summary><table class="v2-kv"><thead><tr><th>目标阶级</th><th>等级</th><th>费用</th>' +
      overKeys.map(k => "<th>" + esc(EQ_FULL[k] || k) + "</th>").join("") + "</tr></thead><tbody>" +
      e.over_rank.map(o => "<tr><th>" + esc(o.rank) + " 阶</th><td class=\"num\">" + esc(o.level) + '</td><td class="num">' + esc(o.cost != null ? o.cost : "—") + "</td>" +
        overKeys.map(k => '<td class="num">' + (o[k] > 0 ? "+" + esc(o[k]) : "—") + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></details>" : "";

    openV2Modal(`<div class="v2-modal-head">
        <div>
          <div class="v2-modal-title">${esc(e.name)}${e.soucate === 9 ? '<span class="tag cls" style="font-size:12px;vertical-align:middle">特典</span>' : ""}</div>
          <div class="v2-modal-sub">${esc([e.name_jp, e.name_en].filter(Boolean).join(" / "))} · ID ${e.id}</div>
        </div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基础</h2>
          <table class="v2-kv">
            <tr><th>装备类型</th><td>${esc(e.category)} / ${esc(e.type)}</td></tr>
            <tr><th>阶级</th><td>${esc(e.rank)}${e.rank > 0 ? " 阶" : ""}${e.reinforce_max ? " · 强化上限 +" + esc(e.reinforce_max) : ""}</td></tr>
            <tr><th>职业限制</th><td>${esc((e.job_limited || []).map(jobName).join(" / ") || "—")}</td></tr>
            <tr><th>种族限制</th><td>${esc((e.race_limited || []).map(raceName).join(" / ") || "—")}</td></tr>
            <tr><th>妖精</th><td>${esc(faText)}${e.fa_sk ? " · " + esc(e.fa_sk) : ""}${e.fa_sk_desc ? '<div class="v2-rel">' + esc(e.fa_sk_desc) + "</div>" : ""}</td></tr>
            <tr><th>获取途径</th><td>${esc((e.sou || []).join(" / ") || "—")}</td></tr>
            ${e.note ? "<tr><th>备注</th><td>" + esc(e.note) + "</td></tr>" : ""}
            ${e.desc ? "<tr><th>描述</th><td>" + esc(e.desc) + "</td></tr>" : ""}
          </table>
        </div>
        <div class="detail-section">
          <h2>购买来源</h2>
          ${shopHtml}
        </div>
        <div class="detail-section">
          <h2>特性 / 技能</h2>
          ${skillsHtml}
        </div>
        ${(e.set_skills || []).length ? '<div class="detail-section"><h2>套装技能</h2>' + setHtml + "</div>" : ""}
        <div class="detail-section">
          <h2>属性值</h2>
          ${statHtml}
          ${lvHtml}
          ${overHtml}
        </div>
      </div>`);
    const emodal = document.getElementById("v2-modal-overlay");
    if (emodal) emodal.querySelectorAll("[data-skill-id]").forEach(el => el.addEventListener("click", () => {
      openSkillById(el.dataset.skillId);
    }));
  }

  /* ================================================================
   *  物品
   * ================================================================ */
  const ITEM_COLL_GROUPS = ["出售", "消耗品", "贵重品", "其他"];
  const ITEM_JUNK_GROUPS = ["角色抽卡", "装备抽卡"];
  const ITEM_JUNK_LABEL = { "角色抽卡": "骨头", "装备抽卡": "杂物" };
  function itemFormatNo(n) {
    if (n == null) return "—";
    return (n >= 500 && n <= 599) ? "EX" : String(n);
  }
  function itemRelicName(id) {
    const D = window.ITEM_DATA;
    return id;
  }
  function itemGroupCount(items, g) {
    if (g === "all") return items.length;
    if (g === "unclassified") return items.filter(x => x.unclassified).length;
    if (ITEM_COLL_GROUPS.includes(g)) return items.filter(x => x.collection_group === g).length;
    if (ITEM_JUNK_GROUPS.includes(g)) return items.filter(x => x.junk_group === g).length;
    return items.filter(x => x.group === g).length;
  }

  function renderItem() {
    const root = $("#v2-panel");
    const D = window.ITEM_DATA;
    const s = P.item;
    const items = D.items;
    const typeOpts = uniqueSortedZh(items.map(x => x.type_name));

    const kw = s.keyword.trim().toLowerCase();
    const isNum = /^\d+$/.test(kw);
    const filtered = items.filter(x => {
      if (s.group === "unclassified") { if (!x.unclassified) return false; }
      else if (s.group !== "all") {
        if (ITEM_COLL_GROUPS.includes(s.group)) { if (x.collection_group !== s.group) return false; }
        else if (ITEM_JUNK_GROUPS.includes(s.group)) { if (x.junk_group !== s.group) return false; }
        else if (x.group !== s.group) return false;
      }
      if (s.type && x.type_name !== s.type) return false;
      if (kw) {
        if (isNum) {
          const no = x.collection && x.collection.no != null ? String(x.collection.no) : "";
          if (String(x.id) !== kw && no !== kw) return false;
        } else {
          if (!((x.name || "").toLowerCase().includes(kw) || (x.name_jp || "").toLowerCase().includes(kw))) return false;
        }
      }
      return true;
    }).sort((a, b) => (a.sort_id || 0) - (b.sort_id || 0) || (a.id || 0) - (b.id || 0));

    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(x => {
      const no = x.collection && x.collection.no != null ? itemFormatNo(x.collection.no) : "—";
      const stars = x.relic && x.relic.rank ? '<span class="c-gold">' + "★".repeat(Math.min(x.relic.rank, 10)) + "</span>" : "";
      const desc = stripMarkup(x.desc);
      return `<tr data-id="${x.id}">
        <td class="nowrap">${esc(no)}</td>
        <td class="left"><div>${esc(x.name)} ${stars}</div><div class="sub">${esc(x.name_jp || "")}</div></td>
        <td class="nowrap">${esc(x.group)}</td>
        <td>${x.value > 0 ? esc(x.value) : '<span class="c-gray">—</span>'}</td>
        <td class="left wrap" style="max-width:520px">${esc(desc.length > 90 ? desc.slice(0, 90) + "…" : desc)}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="5">没有符合条件的物品</td></tr>';

    const btn = (g, label) => '<button class="v2-btn small ' + (s.group === g ? "primary" : "") + '" data-group="' + esc(g) + '">' + esc(label) + " " + itemGroupCount(items, g) + "</button>";
    let catHtml = btn("all", "全部");
    catHtml += ITEM_COLL_GROUPS.map(g => btn(g, g)).join("");
    catHtml += '<span class="v2-sep"></span>' + ["其他消耗品", "遗物", "精炼石"].map(g => btn(g, g)).join("");
    catHtml += '<span class="v2-sep"></span>' + ["技能书", "转职书"].map(g => btn(g, g)).join("");
    catHtml += '<span class="v2-sep"></span>' + ["角色抽卡", "装备抽卡"].map(g => btn(g, ITEM_JUNK_LABEL[g] || g)).join("") + btn("通行证", "通行证");
    catHtml += '<span class="v2-sep"></span>' + btn("unclassified", "未分类");

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-catbar">${catHtml}</div>
      <div class="v2-toolbar">
        <input id="it-kw" class="v2-input w-search" placeholder="中文名 / 日文名 / ID" value="${esc(s.keyword)}">
        <select id="it-type">${optionsHtml(typeOpts, s.type, "类型")}</select>
        <button id="it-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 个符合条件的物品</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th style="width:5em">编号</th><th class="left" style="width:17em">名称</th><th style="width:8em">分类</th><th style="width:6em">出售价格</th><th class="left">描述</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderItem);
    $("#it-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#it-type").addEventListener("change", e => { s.type = e.target.value; s.page = 1; renderItem(); });
    $("#it-reset").addEventListener("click", () => { P.item = { keyword: "", type: "", group: "all", page: 1 }; renderItem(); });
    root.querySelectorAll("[data-group]").forEach(b => b.addEventListener("click", () => {
      s.group = b.dataset.group; s.page = 1; renderItem();
    }));
    bindPager(root, s, renderItem);
    root.querySelectorAll("tbody tr[data-id]").forEach(tr => {
      tr.addEventListener("click", () => openItemModal(Number(tr.dataset.id)));
    });
  }

  function openItemModal(id) {
    const D = window.ITEM_DATA;
    if (!D) return;
    const x = D.items.find(v => v.id === id);
    if (!x) return;
    const no = x.collection && x.collection.no != null ? itemFormatNo(x.collection.no) : "—";
    const shopHtml = (x.shop || []).length
      ? '<table class="v2-shop-table"><thead><tr><th>商店</th><th>价格</th><th>货币</th><th>数量</th></tr></thead><tbody>' +
        x.shop.map(sh => "<tr><td>" + esc(sh.sn || sh.shop_name || "—") + '</td><td class="num">' + esc(sh.p != null ? sh.p : (sh.price != null ? sh.price : "—")) + "</td><td>" + esc(sh.cn || sh.currency_name || "—") + '</td><td class="num">' + esc(sh.q != null ? sh.q : (sh.quantity != null ? sh.quantity : "—")) + "</td></tr>").join("") +
        "</tbody></table>"
      : '<span class="v2-rel">—</span>';
    const relicHtml = x.relic ? `<tr><th>遗物信息</th><td>阶级 ${esc(x.relic.g != null ? x.relic.g : "—")} · 星级 ${esc(x.relic.r != null ? x.relic.r : "—")}${x.relic.al != null ? " · 性格 " + esc(x.relic.al) : ""}</td></tr>` : "";
    const useSkill = x.use_skill ? (x.use_skill.n || x.use_skill.name || "") : "";
    openV2Modal(`<div class="v2-modal-head">
        <div>
          <div class="v2-modal-title">${esc(x.name)}</div>
          <div class="v2-modal-sub">${esc([x.name_jp, x.name_en].filter(Boolean).join(" / "))} · ID ${x.id}</div>
        </div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基本信息</h2>
          <table class="v2-kv">
            <tr><th>编号</th><td>${esc(no)}</td></tr>
            <tr><th>类型</th><td>${esc(x.type_name || "—")}</td></tr>
            <tr><th>分类</th><td>${esc(x.group || "—")}${x.category ? "（" + esc(x.category) + "）" : ""}</td></tr>
            <tr><th>出售价格</th><td>${x.value > 0 ? esc(x.value) : "—"}</td></tr>
            ${relicHtml}
            ${useSkill ? "<tr><th>使用技能</th><td>" + esc(useSkill) + "</td></tr>" : ""}
          </table>
        </div>
        <div class="detail-section">
          <h2>描述</h2>
          <div class="v2-skill-block"><div class="desc">${nl2br(stripMarkup(x.desc) || "—")}</div></div>
        </div>
        <div class="detail-section">
          <h2>商店</h2>
          ${shopHtml}
        </div>
      </div>`);
  }

  /* ================================================================
   *  遗物
   * ================================================================ */
  function renderRelic() {
    const root = $("#v2-panel");
    const D = window.RELIC_DATA;
    const s = P.relic;
    const relics = D.relics;
    const alignOpts = uniqueSortedZh(relics.map(x => x.align));
    const incOpts = uniqueSortedZh(relics.flatMap(x => x.inc || []));
    const decOpts = uniqueSortedZh(relics.flatMap(x => x.dec || []));
    const kw = s.searchText.trim().toLowerCase();
    const filtered = relics.filter(x => {
      if (kw) {
        const hay = ((x.name || "") + " " + (x.brew || "") + " " + (x.power || "")).toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      if (s.align && x.align !== s.align) return false;
      if (s.inc && !(x.inc || []).includes(s.inc)) return false;
      if (s.dec && !(x.dec || []).includes(s.dec)) return false;
      if (s.double && (x.inc || []).length < 2) return false;
      return true;
    });
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const cols = 5 + (s.showBrew ? 1 : 0) + (s.showPower ? 1 : 0);
    const body = rows.length ? rows.map(x => {
      const sk = x.skill_id != null
        ? '<span class="v2-clickable" data-skill="' + esc(x.skill_id) + '">' + esc(x.skill_name || ("#" + x.skill_id)) + "</span>"
        : "—";
      return `<tr data-id="${x.id}">
        <td class="left"><div>${esc(x.name)}</div></td>
        ${s.showBrew ? '<td class="left">' + esc(x.brew || "—") + "</td>" : ""}
        ${s.showPower ? '<td class="left">' + esc(x.power || "—") + "</td>" : ""}
        <td>${esc(x.align || "—")}</td>
        <td class="wrap">${esc((x.inc || []).join(" / ") || "—")}</td>
        <td class="wrap">${esc((x.dec || []).join(" / ") || "—")}</td>
        <td class="left">${sk}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="' + cols + '">没有符合条件的遗物</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="rl-kw" class="v2-input w-search" placeholder="搜索遗物名称 / 遗物酒名 / 遗物之力" value="${esc(s.searchText)}">
        <select id="rl-align">${optionsHtml(alignOpts, s.align, "性格")}</select>
        <select id="rl-inc">${optionsHtml(incOpts, s.inc, "提升属性")}</select>
        <select id="rl-dec">${optionsHtml(decOpts, s.dec, "降低属性")}</select>
        <label class="v2-check"><input type="checkbox" id="rl-double" ${s.double ? "checked" : ""}>仅显示双提升遗物</label>
        <label class="v2-check"><input type="checkbox" id="rl-brew" ${s.showBrew ? "checked" : ""}>显示遗物酒名</label>
        <label class="v2-check"><input type="checkbox" id="rl-power" ${s.showPower ? "checked" : ""}>显示遗物之力</label>
        <button id="rl-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共 ${filtered.length} 件遗物</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th class="left" style="width:13em">遗物名称</th>
            ${s.showBrew ? "<th>遗物酒名</th>" : ""}
            ${s.showPower ? "<th>遗物之力</th>" : ""}
            <th style="width:5em">性格</th><th style="width:10em">提升属性</th><th style="width:10em">降低属性</th><th class="left">技能</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderRelic);
    $("#rl-kw").addEventListener("input", e => { s.searchText = e.target.value; s.page = 1; rerender(); });
    $("#rl-align").addEventListener("change", e => { s.align = e.target.value; s.page = 1; renderRelic(); });
    $("#rl-inc").addEventListener("change", e => { s.inc = e.target.value; s.page = 1; renderRelic(); });
    $("#rl-dec").addEventListener("change", e => { s.dec = e.target.value; s.page = 1; renderRelic(); });
    $("#rl-double").addEventListener("change", e => { s.double = e.target.checked; s.page = 1; renderRelic(); });
    $("#rl-brew").addEventListener("change", e => { s.showBrew = e.target.checked; renderRelic(); });
    $("#rl-power").addEventListener("change", e => { s.showPower = e.target.checked; renderRelic(); });
    $("#rl-reset").addEventListener("click", () => { P.relic = { searchText: "", align: "", inc: "", dec: "", double: false, showBrew: false, showPower: false, page: 1 }; renderRelic(); });
    bindPager(root, s, renderRelic);
    root.querySelectorAll("[data-skill]").forEach(el => el.addEventListener("click", e => {
      e.stopPropagation();
      const sid = Number(el.dataset.skill);
      ensureData("skill").then(() => openSkillModal(sid)).catch(() => {});
    }));
  }

  /* ================================================================
   *  敌人
   * ================================================================ */
  const ENEMY_KIND = { 0: "普通", 1: "强化1", 2: "强化2", 3: "首领", 4: "强敌" };
  const ENEMY_STAT_KEYS = [["hp", "HP"], ["mp", "MP"], ["sp", "SP"], ["attack", "攻击力"], ["magic", "魔力"], ["divine", "神力"], ["defence", "防御力"], ["magic_defence", "法术防御力"], ["hit", "命中"], ["avoid", "回避"], ["resist", "抵抗"], ["critical", "会心"], ["avoid_critical", "会心回避"], ["initiative", "行动速度"], ["covert", "隐蔽"]];
  const ENEMY_RESIST_KEYS = [["poison", "毒"], ["sleep", "睡眠"], ["stun", "气绝"], ["paralys", "麻痹"], ["curse", "诅咒"], ["fear", "恐惧"], ["seal", "封印"], ["charm", "魅惑"], ["instant_death", "即死"], ["wt_change", "行动延迟"], ["confuse", "混乱"], ["stone", "石化"], ["critical", "暴击"], ["freeze", "冻结"], ["extinction", "消灭"], ["parameter_down", "能力下降"]];

  function enemyEnumName(table, code) {
    const v = table && table[String(code)];
    if (v == null) return "#" + code;
    if (typeof v === "string") return v;
    return v.name || v.name_jp || v.name_en || ("#" + code);
  }
  function enemyAttrNames(D, ids) { return (ids || []).map(id => enemyEnumName(D.enums.attribute, id)).join(" / "); }
  function enemyVariantName(v, e) {
    const nm = v.name || v.name_jp || "";
    if (nm && nm !== e.name && nm !== e.name_jp) return nm;
    return "";
  }
  function enemyDistinctVariants(e) {
    const seen = new Set(), out = [];
    (e.variants || []).forEach(v => {
      const nm = enemyVariantName(v, e);
      if (!nm || seen.has(nm)) return;
      seen.add(nm);
      out.push({ variant: v, name: nm });
    });
    return out;
  }

  function renderEnemy() {
    const root = $("#v2-panel");
    const D = window.ENEMY_DATA;
    const s = P.enemy;
    const enemies = D.enemies;
    const HIDDEN_RACES = new Set([11, 12, 13, 14, 15, 16, 17, 18]);
    const raceSet = new Set();
    enemies.forEach(e => { if (e.race != null && !HIDDEN_RACES.has(e.race)) raceSet.add(e.race); });
    const raceOpts = [...raceSet].sort((a, b) => a - b).map(r => [r, enemyEnumName(D.enums.enemy_species, r)]);
    const attrSet = new Set();
    enemies.forEach(e => (e.attribute || []).forEach(a => attrSet.add(a)));
    const attrOpts = [...attrSet].sort((a, b) => a - b).map(a => [a, enemyEnumName(D.enums.attribute, a)]);
    const kindSet = new Set();
    enemies.forEach(e => (e.kinds || []).forEach(k => kindSet.add(k)));
    const kindOpts = [...kindSet].sort((a, b) => a - b).map(k => [k, ENEMY_KIND[k] || ("#" + k)]);

    const kw = s.keyword.trim().toLowerCase();
    const isNum = /^\d+$/.test(kw);
    const filtered = enemies.filter(e => {
      if (s.category === "boss" && !e.boss) return false;
      if (s.category === "normal" && (e.boss || e.no == null)) return false;
      if (s.category === "unbooked" && e.no != null) return false;
      if (s.bookOnly && e.no == null) return false;
      if (s.race !== "" && String(e.race) !== String(s.race)) return false;
      if (s.attribute !== "" && !(e.attribute || []).map(String).includes(String(s.attribute))) return false;
      if (s.kind !== "" && !(e.kinds || []).map(String).includes(String(s.kind))) return false;
      if (kw) {
        if (isNum) {
          const hit = String(e.id) === kw || String(e.no) === kw || (e.variants || []).some(v => String(v.id) === kw);
          if (!hit) return false;
        } else {
          const fields = [e.name, e.name_jp, e.name_en];
          (e.variants || []).forEach(v => fields.push(v.name, v.name_jp, v.name_en));
          if (!fields.filter(Boolean).some(v => String(v).toLowerCase().includes(kw))) return false;
        }
      }
      return true;
    }).sort((a, b) => {
      if (a.no != null && b.no != null && a.no !== b.no) return a.no - b.no;
      if (a.no != null && b.no == null) return -1;
      if (a.no == null && b.no != null) return 1;
      return (a.id || 0) - (b.id || 0);
    });

    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(e => {
      const vs = enemyDistinctVariants(e);
      const chips = vs.length ? '<div class="chips">' + vs.map(o =>
        '<span class="chip" data-variant="' + o.variant.id + '">' + esc(o.name) + "</span>").join("") + "</div>" : "";
      const lvText = e.level_min == null && e.level_max == null ? "—"
        : (e.level_min === e.level_max ? String(e.level_min) : (e.level_min + "-" + e.level_max));
      const attrs = enemyAttrNames(D, e.attribute);
      const weak = enemyAttrNames(D, e.weak);
      return `<tr data-id="${e.id}">
        <td class="nowrap">${e.no != null ? "No." + esc(e.no) : '<span class="c-gray">—</span>'}</td>
        <td class="left"><div>${esc(e.name)}${e.boss ? '<span class="tag boss">首领</span>' : ""}${e.no == null ? '<span class="tag unbooked">无图鉴</span>' : ""}</div><div class="sub">${esc(e.name_jp || "")}</div>${chips}</td>
        <td class="nowrap">${esc(enemyEnumName(D.enums.enemy_species, e.race))}</td>
        <td class="wrap">${attrs ? esc(attrs) : '<span class="c-gray">无</span>'}</td>
        <td class="wrap">${weak ? esc(weak) : '<span class="c-gray">无</span>'}</td>
        <td class="wrap">${esc((e.kind_names || []).join(" / ") || "—")}</td>
        <td class="nowrap">${esc(lvText)}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="7">没有符合条件的敌人</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="en-kw" class="v2-input w-search" placeholder="搜索敌人名（中/日/英）、图鉴编号或 ID" value="${esc(s.keyword)}">
        <select id="en-race">${optionsHtml(raceOpts, s.race, "种族")}</select>
        <select id="en-attr">${optionsHtml(attrOpts, s.attribute, "属性")}</select>
        <select id="en-kind">${optionsHtml(kindOpts, s.kind, "强度")}</select>
        <select id="en-cat">${optionsHtml([["all", "全部"], ["normal", "普通怪物"], ["boss", "首领怪物"], ["unbooked", "无图鉴怪物"]], s.category, null)}</select>
        <label class="v2-check"><input type="checkbox" id="en-book" ${s.bookOnly ? "checked" : ""}>只看图鉴</label>
        <button id="en-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 条</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th style="width:6em">编号</th><th class="left">敌人</th><th style="width:8em">种族</th><th style="width:7em">属性</th><th style="width:7em">弱点</th><th style="width:12em">强度</th><th style="width:6em">等级</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderEnemy);
    $("#en-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#en-race").addEventListener("change", e => { s.race = e.target.value; s.page = 1; renderEnemy(); });
    $("#en-attr").addEventListener("change", e => { s.attribute = e.target.value; s.page = 1; renderEnemy(); });
    $("#en-kind").addEventListener("change", e => { s.kind = e.target.value; s.page = 1; renderEnemy(); });
    $("#en-cat").addEventListener("change", e => { s.category = e.target.value; s.page = 1; renderEnemy(); });
    $("#en-book").addEventListener("change", e => { s.bookOnly = e.target.checked; s.page = 1; renderEnemy(); });
    $("#en-reset").addEventListener("click", () => { P.enemy = { keyword: "", race: "", attribute: "", kind: "", category: "all", bookOnly: false, page: 1 }; renderEnemy(); });
    bindPager(root, s, renderEnemy);
    root.querySelectorAll(".chip[data-variant]").forEach(ch => ch.addEventListener("click", ev => {
      ev.stopPropagation();
      const tr = ch.closest("tr[data-id]");
      openEnemyModal(Number(tr.dataset.id), Number(ch.dataset.variant));
    }));
    root.querySelectorAll("tbody tr[data-id]").forEach(tr => {
      tr.addEventListener("click", () => openEnemyModal(Number(tr.dataset.id), null));
    });
  }

  function enemyStatValue(st, lv) {
    const corr = (st.cr != null ? st.cr : (st.correction != null ? st.correction : 100)) / 100;
    const base = st.b != null ? st.b : (st.base || 0);
    const growth = st.g != null ? st.g : (st.growth || 0);
    return Math.ceil((base + growth * lv / 100) * corr);
  }
  function enemyHpValue(st, lv) {
    const corr = (st.cr != null ? st.cr : (st.correction != null ? st.correction : 100)) / 100;
    const base = st.b != null ? st.b : (st.base || 0);
    const growth = st.g != null ? st.g : (st.growth || 0);
    const mn = st.lo != null ? st.lo : (st.min != null ? st.min : 100);
    const mx = st.hi != null ? st.hi : (st.max != null ? st.max : 100);
    const d = growth * lv / 100;
    return [Math.floor((base * mn / 100 + d) * corr), Math.ceil((base * mx / 100 + d) * corr)];
  }
  function enemyStatsHtml(variant, lv) {
    const stats = variant.stats || {};
    const cells = ENEMY_STAT_KEYS.filter(([k]) => stats[k]).map(([k, label]) => {
      let val;
      if (k === "hp") {
        const r = enemyHpValue(stats[k], lv);
        val = r[0] === r[1] ? String(r[0]) : r[0] + " ~ " + r[1];
      } else {
        val = String(enemyStatValue(stats[k], lv));
      }
      return '<div class="v2-stat-cell"><span class="k">' + esc(label) + '</span><span class="v">' + esc(val) + "</span></div>";
    }).join("");
    return cells || '<div class="v2-rel">无能力值数据</div>';
  }

  function openEnemyModal(enemyId, variantId) {
    const D = window.ENEMY_DATA;
    if (!D) return;
    const e = D.enemies.find(x => x.id === enemyId);
    if (!e) return;
    let vi = 0;
    if (variantId != null) {
      const ix = (e.variants || []).findIndex(v => v.id === variantId);
      if (ix >= 0) vi = ix;
    }
    renderEnemyModal(e, vi);
  }

  function renderEnemyModal(e, vi) {
    const D = window.ENEMY_DATA;
    const variants = e.variants || [];
    const variant = variants[vi] || variants[0] || { stats: {}, resist: {}, skills: [], level_min: 1, level_max: 99, kind_name: "" };
    const vname = enemyVariantName(variant, e);
    const title = e.name + (vname ? " · " + vname : "");
    const lvMin = variant.level_min || 1;
    const lvMax = variant.level_max || Math.max(lvMin, 99);
    let lv = lvMin;
    if (lvMax < lv) lv = lvMax;

    const variantBar = variants.length > 1 ? '<div class="v2-variant-bar">' + variants.map((v, idx) => {
      const nm = enemyVariantName(v, e) || v.name || v.name_jp || ("#" + v.id);
      const lvt = v.level_min != null ? " Lv" + v.level_min + (v.level_max != null && v.level_max !== v.level_min ? "-" + v.level_max : "") : "";
      return '<button class="v2-variant-chip ' + (idx === vi ? "active" : "") + '" data-vi="' + idx + '">' +
        esc(nm + " " + (v.kind_name || "") + lvt) + "</button>";
    }).join("") + "</div>" : "";

    const resist = variant.resist && Object.keys(variant.resist).length ? variant.resist : (e.resist || {});
    const resistRows = ENEMY_RESIST_KEYS.filter(([k]) => typeof resist[k] === "number").map(([k, label]) =>
      "<tr><th>" + esc(label) + '</th><td class="num">' + esc(resist[k]) + "</td></tr>").join("");

    const skillIds = (variant.skills && variant.skills.length) ? variant.skills : (e.skills || []);
    const skillNames = skillIds.map(id => (D.skill_names && D.skill_names[String(id)]) || ("#" + id));
    const skillsHtml = skillIds.length ? skillIds.map((id, i) => '<span class="tag v2-clickable" data-skill-id="' + esc(id) + '" style="font-size:12px;padding:2px 8px;margin:2px;cursor:pointer" title="点击查看技能详情">' + esc(skillNames[i]) + "</span>").join("") : '<span class="v2-rel">无</span>';

    const baseRows = [
      ["图鉴编号", e.no != null ? "No." + e.no : "—"],
      ["ID", e.id],
      ["名称", esc(e.name) + (e.name_jp ? " / " + esc(e.name_jp) : "") + (e.name_en ? " / " + esc(e.name_en) : "")],
      ["种族", esc(enemyEnumName(D.enums.enemy_species, e.race))],
      ["体型", esc(e.size_name || "—")],
      ["属性", esc(enemyAttrNames(D, e.attribute) || "无")],
      ["攻击属性", esc(enemyAttrNames(D, e.attack_attribute) || "无")],
      ["弱点", esc(enemyAttrNames(D, e.weak) || "无")],
      ["特性", esc((e.characteristics || []).map(c => enemyEnumName(D.enums.enemy_characteristic, c)).join(" / ") || "—")],
      ["强度", esc((e.kind_names || []).join(" / ") || "—")],
      ["飞行", e.fly ? "是" : "否"],
      ["等级", e.level_min == null && e.level_max == null ? "—" : (e.level_min === e.level_max ? String(e.level_min) : e.level_min + "-" + e.level_max)],
    ].map(([k, v]) => "<tr><th>" + esc(k) + "</th><td>" + v + "</td></tr>").join("");

    openV2Modal(`<div class="v2-modal-head">
        <div>
          <div class="v2-modal-title">${esc(title)}${e.boss ? '<span class="tag boss" style="font-size:12px;vertical-align:middle">首领</span>' : ""}${e.no == null ? '<span class="tag unbooked" style="font-size:12px;vertical-align:middle">无图鉴</span>' : ""}</div>
          <div class="v2-modal-sub">${esc([e.name_jp, e.name_en].filter(Boolean).join(" / "))} · ID ${e.id}</div>
        </div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        ${variantBar}
        <div class="detail-section">
          <h2>基础情报</h2>
          <table class="v2-kv">${baseRows}</table>
        </div>
        <div class="detail-section">
          <h2>变体信息</h2>
          <table class="v2-kv">
            <tr><th>变体 ID</th><td>${esc(variant.id != null ? variant.id : "—")}</td></tr>
            <tr><th>类型</th><td>${esc(variant.kind_name || "—")}</td></tr>
            <tr><th>等级</th><td>${lvMin}${lvMax !== lvMin ? "-" + lvMax : ""}</td></tr>
          </table>
        </div>
        <div class="detail-section">
          <h2>能力值（<span id="en-lv-title">Lv ${lv}</span>）</h2>
          <div class="v2-level-range">
            <span>等级</span>
            <input type="range" id="en-lv" min="${lvMin}" max="${lvMax}" value="${lv}">
            <span id="en-lv-val">Lv ${lv}</span>
          </div>
          <div class="v2-stat-grid" id="en-stats">${enemyStatsHtml(variant, lv)}</div>
        </div>
        <div class="detail-section">
          <h2>状态有效度</h2>
          <table class="v2-kv">${resistRows || '<tr><td class="v2-rel">无</td></tr>'}</table>
        </div>
        <div class="detail-section">
          <h2>技能（${skillIds.length}）</h2>
          ${skillsHtml}
        </div>
      </div>`);

    const modal = document.getElementById("v2-modal-overlay");
    if (!modal) return;
    modal.querySelectorAll(".v2-variant-chip").forEach(btn => btn.addEventListener("click", () => {
      renderEnemyModal(e, Number(btn.dataset.vi));
    }));
    modal.querySelectorAll("[data-skill-id]").forEach(el => el.addEventListener("click", () => {
      openSkillById(el.dataset.skillId);
    }));
    const slider = modal.querySelector("#en-lv");
    if (slider) slider.addEventListener("input", () => {
      const v = Number(slider.value);
      const t1 = modal.querySelector("#en-lv-title"), t2 = modal.querySelector("#en-lv-val"), box = modal.querySelector("#en-stats");
      if (t1) t1.textContent = "Lv " + v;
      if (t2) t2.textContent = "Lv " + v;
      if (box) box.innerHTML = enemyStatsHtml(variant, v);
    });
  }

  /* ================================================================
   *  跨页面链接辅助
   * ================================================================ */
  function openSkillById(id) {
    if (id == null) return Promise.resolve();
    return ensureData("skill").then(() => { openSkillModal(Number(id)); }).catch(() => {});
  }
  function openEquipById(id) {
    if (id == null) return Promise.resolve();
    return ensureData("equip").then(() => { openEquipModal(Number(id)); }).catch(() => {});
  }
  function openItemById(id) {
    if (id == null) return Promise.resolve();
    return ensureData("item").then(() => { openItemModal(Number(id)); }).catch(() => {});
  }
  function openEnemyById(id, variantId) {
    if (id == null) return Promise.resolve();
    return ensureData("enemy").then(() => { openEnemyModal(Number(id), variantId != null ? Number(variantId) : null); }).catch(() => {});
  }

  let enemyVariantIndex = null;
  function getEnemyVariantIndex() {
    if (enemyVariantIndex) return enemyVariantIndex;
    const byVariant = new Map();
    const E = window.ENEMY_DATA;
    if (E) E.enemies.forEach(e => (e.variants || []).forEach(v => byVariant.set(v.id, { enemy: e, variant: v })));
    enemyVariantIndex = { byVariant };
    return enemyVariantIndex;
  }
  function enemyRefName(refId) {
    const idx = getEnemyVariantIndex().byVariant.get(refId);
    if (!idx) return "#" + refId;
    const vn = enemyVariantName(idx.variant, idx.enemy);
    return idx.enemy.name + (vn ? "·" + vn : "");
  }
  function enemyRefTag(refId) {
    const idx = getEnemyVariantIndex().byVariant.get(refId);
    if (!idx) return '<span class="tag">#' + esc(refId) + "</span>";
    return '<span class="tag v2-clickable" data-enemy-id="' + esc(idx.enemy.id) + '" data-variant-id="' + esc(idx.variant.id) + '" style="cursor:pointer" title="点击查看敌人详情">' + esc(enemyRefName(refId)) + "</span>";
  }
  function bindEnemyLinks(container) {
    if (!container) return;
    container.querySelectorAll("[data-enemy-id]").forEach(el => el.addEventListener("click", e => {
      e.stopPropagation();
      openEnemyById(el.dataset.enemyId, el.dataset.variantId);
    }));
  }
  function lvRangeText(min, max) {
    if (min == null && max == null) return "—";
    if (min === max) return String(min);
    return (min == null ? "?" : min) + "-" + (max == null ? "?" : max);
  }

  /* ================================================================
   *  妖精（专用装备一览）
   * ================================================================ */
  const FAIRY_CATS = ["武器", "头部", "手部", "身体", "盾", "脚部", "饰品"];
  const FAIRY_SUFFIXES = ["之盾", "小圆盾", "纱罗盾", "长袍", "小法杖", "法杖", "魔杖", "衣服", "手套", "手环", "帽子", "帽", "衣", "鞋", "盾"];
  function fairyBaseName(n) {
    let s = String(n || "");
    if (s.startsWith("优质")) s = s.slice(2);
    for (const suf of FAIRY_SUFFIXES) {
      if (s.endsWith(suf) && s.length > suf.length) return s.slice(0, -suf.length);
    }
    return s;
  }
  function renderFairy() {
    const root = $("#v2-panel");
    const D = window.EQUIP_DATA;
    const bySkill = new Map();
    (D.equipments || []).filter(e => e.fa_can === 2).forEach(e => {
      (e.set_skills || []).forEach(sk => {
        const w = sk.skill_name;
        if (!w) return;
        let g = bySkill.get(w);
        if (!g) { g = { skillId: sk.skill_id || null, items: [] }; bySkill.set(w, g); }
        if (!g.skillId && sk.skill_id) g.skillId = sk.skill_id;
        if (!g.items.includes(e)) g.items.push(e);
      });
    });
    const entries = [];
    bySkill.forEach((g, name) => {
      const rankMap = new Map();
      g.items.forEach(e => {
        const r = e.rank || 0;
        if (!rankMap.has(r)) rankMap.set(r, []);
        rankMap.get(r).push(e);
      });
      const ranks = [...rankMap.entries()].sort((a, b) => a[0] - b[0]);
      const groups = [];
      ranks.forEach(([rank, items]) => {
        const counts = new Map();
        items.forEach(e => { const b = fairyBaseName(e.name); counts.set(b, (counts.get(b) || 0) + 1); });
        let E = null, best = -1;
        counts.forEach((c, b) => { if (c > best) { best = c; E = b; } });
        if (!E) E = "Lv" + rank;
        const cells = {};
        FAIRY_CATS.forEach(c => { cells[c] = []; });
        items.forEach(e => {
          const cat = FAIRY_CATS.includes(e.category) ? e.category : null;
          if (!cat) return;
          let label, cls;
          if ((e.name || "").startsWith("优质")) { label = "优质"; cls = "c-blue"; }
          else if (fairyBaseName(e.name) === E) { label = "普通"; cls = "c-green"; }
          else { label = "特殊"; cls = "c-purple"; }
          cells[cat].push({ id: e.id, label, cls });
        });
        FAIRY_CATS.forEach(c => cells[c].sort((a, b) => cmpZh(a.label, b.label)));
        groups.push({ key: name + "-" + rank, label: E, cells });
      });
      const withDesc = g.items.find(e => e.fa_sk_desc);
      entries.push({ name, skillId: g.skillId, desc: withDesc ? withDesc.fa_sk_desc : "", groups });
    });
    entries.sort((a, b) => cmpZh(a.name, b.name));

    const body = entries.map(en => en.groups.map((gr, gi) => `<tr>
      ${gi === 0 ? `<td class="left nowrap" rowspan="${en.groups.length}">${en.skillId != null ? `<span class="v2-clickable" data-skill-id="${esc(en.skillId)}">${esc(en.name)}</span>` : esc(en.name)}</td>` : ""}
      <td>${esc(gr.label)}</td>
      ${FAIRY_CATS.map(c => `<td>${gr.cells[c].map(x => `<span class="block v2-clickable ${x.cls}" data-equip-id="${esc(x.id)}">${esc(x.label)}</span>`).join("")}</td>`).join("")}
      ${gi === 0 ? `<td class="left wrap" rowspan="${en.groups.length}" style="max-width:260px">${esc(en.desc || "")}</td>` : ""}
    </tr>`).join("")).join("");

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-legend">妖精专用的装备只有妖精可以装备，其中带套装技能的装备凑齐 3 件即可生效。</div>
      ${entries.length ? `<div class="v2-table-wrap"><table class="v2-table">
        <thead><tr><th class="left" style="width:8em">技能</th><th style="width:6em">装备组</th>${FAIRY_CATS.map(c => `<th style="width:5em">${c}</th>`).join("")}<th class="left">描述</th></tr></thead>
        <tbody>${body}</tbody>
      </table></div>` : '<div class="v2-legend">没有妖精专用装备</div>'}
    </div>`;

    root.querySelectorAll("[data-skill-id]").forEach(el => el.addEventListener("click", () => openSkillById(el.dataset.skillId)));
    root.querySelectorAll("[data-equip-id]").forEach(el => el.addEventListener("click", () => openEquipById(el.dataset.equipId)));
  }

  /* ================================================================
   *  杂物
   * ================================================================ */
  const JUNK_GRADE_CLASS = { 1: "c-white", 2: "c-green", 3: "c-blue", 4: "c-purple", 5: "c-gold" };
  function renderJunk() {
    const root = $("#v2-panel");
    const D = window.JUNK_DATA;
    const s = P.junk;
    const junks = D.junks || [];
    const tiers = [...new Set(junks.map(j => j.maxTier))].filter(v => v != null).sort((a, b) => b - a);
    const kw = s.searchText.trim().toLowerCase();
    const filtered = junks.filter(j => {
      if (kw && !(j.name || "").toLowerCase().includes(kw)) return false;
      if (s.maxQuality !== "0" && String(j.maxQuality) !== s.maxQuality) return false;
      if (s.maxGrade !== "0" && String(j.maxGrade) !== s.maxGrade) return false;
      if (s.maxTier !== "0" && String(j.maxTier) !== s.maxTier) return false;
      return true;
    });
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const qOpts = [["0", "全部"], ["5", "5"], ["4", "4"], ["3", "3"], ["2", "2"], ["1", "1"]];
    const gOpts = [["0", "全部"], ["5", "5"], ["4", "4"], ["3", "3"], ["2", "2"], ["1", "1"]];
    const tOpts = [["0", "全部"], ...tiers.map(t => [String(t), String(t)])];
    const body = rows.length ? rows.map(j => `<tr data-junk-name="${esc(j.name)}">
      <td class="left"><span class="${j.notObt ? "tm-near-hidden" : ""}">${esc(j.name)}</span>${j.notObt ? '<span class="sub"> (无法获取)</span>' : ""}</td>
      <td>${(j.items || []).length}</td>
      <td>${esc(j.maxQuality)}</td>
      <td class="${JUNK_GRADE_CLASS[j.maxGrade] || ""}">${esc(j.maxGrade)}</td>
      <td>${esc(j.maxTier)}</td>
    </tr>`).join("") : '<tr class="noresult"><td colspan="5">没有符合条件的杂物</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="jk-kw" class="v2-input w-search" placeholder="支持中日名字搜索杂物分类" value="${esc(s.searchText)}">
        <label class="v2-check">最高星级 <select id="jk-q">${optionsHtml(qOpts, s.maxQuality, null)}</select></label>
        <label class="v2-check">最高颜色 <select id="jk-g">${optionsHtml(gOpts, s.maxGrade, null)}</select></label>
        <label class="v2-check">最高阶级 <select id="jk-t">${optionsHtml(tOpts, s.maxTier, null)}</select></label>
        <button id="jk-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 个符合条件的杂物</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th class="left">杂物名称</th><th>包含物品数量</th><th>最高星级</th><th>最高颜色</th><th>最高阶级</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-legend">※ 数据来自官方提供的数据（装备抽卡掉落率）；点击杂物行可查看包含物品与详细几率。</div>
    </div>`;

    const rerender = () => withFocus(root, renderJunk);
    $("#jk-kw").addEventListener("input", e => { s.searchText = e.target.value; s.page = 1; rerender(); });
    $("#jk-q").addEventListener("change", e => { s.maxQuality = e.target.value; s.page = 1; renderJunk(); });
    $("#jk-g").addEventListener("change", e => { s.maxGrade = e.target.value; s.page = 1; renderJunk(); });
    $("#jk-t").addEventListener("change", e => { s.maxTier = e.target.value; s.page = 1; renderJunk(); });
    $("#jk-reset").addEventListener("click", () => { P.junk = { searchText: "", maxQuality: "0", maxGrade: "0", maxTier: "0", page: 1 }; renderJunk(); });
    bindPager(root, s, renderJunk);
    root.querySelectorAll("tbody tr[data-junk-name]").forEach(tr => tr.addEventListener("click", () => {
      const j = junks.find(x => x.name === tr.dataset.junkName);
      if (j) openJunkModal(j);
    }));
  }

  function openJunkModal(j) {
    const items = (j.items || []).filter(x => x.rates > 0);
    const rows = items.map(it => {
      const cellsSorted = (it.cells || []).slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const nameHtml = it.equip_id != null
        ? `<span class="v2-clickable" data-equip-id="${esc(it.equip_id)}" title="点击查看装备详情">${esc(it.name)}</span>`
        : esc(it.name);
      const main = `<tr class="junk-item-row">
        <td class="left">${nameHtml}</td>
        <td>${esc(it.tier != null ? it.tier : "—")}</td>
        <td>${(it.rates * 100).toFixed(4)}%</td>
        <td>${esc(it.maxQuality)}</td>
        <td class="${JUNK_GRADE_CLASS[it.maxGrade] || ""}">${esc(it.maxGrade)}</td>
      </tr>`;
      const detail = `<tr class="junk-detail-row" hidden><td colspan="5" class="left">
        <table class="v2-dmg-table"><thead><tr><th>星级</th><th>颜色</th><th>出现几率</th></tr></thead><tbody>
          ${cellsSorted.map(c => `<tr><td>${c[0]}</td><td>${c[1]}</td><td>${(c[2] * 100).toFixed(4)}%</td></tr>`).join("")}
        </tbody></table>
      </td></tr>`;
      return main + detail;
    }).join("") || '<tr class="noresult"><td colspan="5">无物品数据</td></tr>';

    const html = `<div class="v2-modal-head">
        <div><div class="v2-modal-title">${esc(j.name)}${j.notObt ? '<span class="tag unbooked" style="font-size:12px;vertical-align:middle">无法获取</span>' : ""}</div><div class="v2-modal-sub">杂物 · 索引 ${esc(j.index)}</div></div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        ${j.notObt ? '<div class="detail-section"><div class="v2-legend">※ 可能是早期版本的杂物，目前游戏中可获取的不是这个版本</div></div>' : ""}
        ${j.desc ? `<div class="detail-section"><h2>说明</h2><div class="tm-desc">${esc(stripMarkup(j.desc))}</div></div>` : ""}
        <div class="detail-section">
          <h2>基本信息</h2>
          <table class="v2-kv">
            <tr><th>包含物品数量</th><td>${items.length}</td></tr>
            <tr><th>最高星级</th><td>${esc(j.maxQuality)}</td></tr>
            <tr><th>最高颜色</th><td class="${JUNK_GRADE_CLASS[j.maxGrade] || ""}">${esc(j.maxGrade)}</td></tr>
            <tr><th>最高阶级</th><td>${esc(j.maxTier)}</td></tr>
          </table>
        </div>
        <div class="detail-section">
          <h2>物品列表</h2>
          <div class="v2-table-wrap"><table class="v2-table">
            <thead><tr><th class="left">物品名称</th><th>阶级</th><th>出现几率</th><th>最高星级</th><th>最高颜色</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <div class="v2-legend" style="margin-top:6px">※ 点击物品行可查看单个物品几率，点击物品名查看装备</div>
        </div>
      </div>`;
    openV2Modal(html);
    const modal = document.getElementById("v2-modal-overlay");
    if (!modal) return;
    modal.querySelectorAll("tr.junk-item-row").forEach(tr => tr.addEventListener("click", e => {
      if (e.target.closest("[data-equip-id]")) return;
      const d = tr.nextElementSibling;
      if (d && d.classList.contains("junk-detail-row")) d.hidden = !d.hidden;
    }));
    modal.querySelectorAll("[data-equip-id]").forEach(el => el.addEventListener("click", e => {
      e.stopPropagation();
      openEquipById(el.dataset.equipId);
    }));
  }

  /* ================================================================
   *  成就
   * ================================================================ */
  const ACH_CATS = ["奈落", "冒险者", "装备", "战斗", "探索", "其他"];
  let achDoneCache = null;
  function getAchDone() {
    if (achDoneCache) return achDoneCache;
    try {
      achDoneCache = JSON.parse(localStorage.getItem("wiz_achievement_done") || "[]");
      if (!Array.isArray(achDoneCache)) achDoneCache = [];
    } catch (e) { achDoneCache = []; }
    return achDoneCache;
  }
  function saveAchDone() { try { localStorage.setItem("wiz_achievement_done", JSON.stringify(achDoneCache || [])); } catch (e) { /* ignore */ } }
  function renderAchievement() {
    const root = $("#v2-panel");
    const D = window.ACH_DATA;
    const s = P.achievement;
    const items = D.items || [];
    const done = getAchDone();
    const subs = [...new Set(items.filter(x => x.cate === "奈落").map(x => x.sub).filter(Boolean))];
    const kw = s.searchText.trim().toLowerCase();
    const filtered = items.filter(x => {
      if (kw && !((x.name || "").toLowerCase().includes(kw) || (x.desc || "").toLowerCase().includes(kw))) return false;
      if (s.category && x.cate !== s.category) return false;
      if (s.subCategory && x.sub !== s.subCategory) return false;
      const isDone = done.includes(x.id);
      if (s.status === "completed" && !isDone) return false;
      if (s.status === "incomplete" && isDone) return false;
      return true;
    }).sort((a, b) => (a.i || 0) - (b.i || 0));
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(x => {
      const isDone = done.includes(x.id);
      const comment = x.comment ? '<div class="sub">' + esc(stripMarkup(x.comment)) + "</div>" : "";
      return `<tr>
        <td><input type="checkbox" class="ach-check" data-ach-id="${esc(x.id)}" ${isDone ? "checked" : ""}></td>
        <td class="left">${esc(x.name)}</td>
        <td class="nowrap">${esc(x.cate)}</td>
        <td class="nowrap">${esc(x.sub || "-")}</td>
        <td class="left wrap">${esc(x.desc)}${comment}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="5">没有符合条件的成就</td></tr>';

    const catBtns = `<button class="v2-btn small ${s.category === "" ? "primary" : ""}" data-ach-cat="">全部</button>` +
      ACH_CATS.map(c => `<button class="v2-btn small ${s.category === c ? "primary" : ""}" data-ach-cat="${esc(c)}">${esc(c)}</button>`).join("");
    const subSelect = s.category === "奈落"
      ? `<select id="ach-sub">${optionsHtml([["", "全部"], ...subs.map(v => [v, v])], s.subCategory, null)}</select>` : "";

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-catbar">${catBtns}</div>
      <div class="v2-toolbar">
        <input id="ach-kw" class="v2-input w-search" placeholder="搜索成就名称 / 描述" value="${esc(s.searchText)}">
        ${subSelect}
        <select id="ach-status">${optionsHtml([["all", "全部"], ["completed", "已完成"], ["incomplete", "未完成"]], s.status, null)}</select>
        <button id="ach-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 个符合条件的成就</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th style="width:3.4em">完成</th><th class="left" style="width:16em">成就名称</th><th style="width:6em">分类</th><th style="width:9em">子分类</th><th class="left">描述</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-legend">※ 完成成就数据保存在本机浏览器中</div>
    </div>`;

    const rerender = () => withFocus(root, renderAchievement);
    $("#ach-kw").addEventListener("input", e => { s.searchText = e.target.value; s.page = 1; rerender(); });
    $("#ach-status").addEventListener("change", e => { s.status = e.target.value; s.page = 1; renderAchievement(); });
    const subSel = $("#ach-sub");
    if (subSel) subSel.addEventListener("change", e => { s.subCategory = e.target.value; s.page = 1; renderAchievement(); });
    $("#ach-reset").addEventListener("click", () => { P.achievement = { searchText: "", category: "", subCategory: "", status: "incomplete", page: 1 }; renderAchievement(); });
    root.querySelectorAll("[data-ach-cat]").forEach(btn => btn.addEventListener("click", () => {
      s.category = btn.dataset.achCat;
      if (s.category !== "奈落") s.subCategory = "";
      s.page = 1;
      renderAchievement();
    }));
    bindPager(root, s, renderAchievement);
    root.querySelectorAll(".ach-check").forEach(cb => cb.addEventListener("change", () => {
      const id = cb.dataset.achId;
      const arr = getAchDone();
      const ix = arr.indexOf(id);
      if (cb.checked) { if (ix === -1) arr.push(id); }
      else if (ix !== -1) arr.splice(ix, 1);
      saveAchDone();
      renderAchievement();
    }));
  }

  /* ================================================================
   *  商店
   * ================================================================ */
  const SHOP_KINDS = { 1: "金币商店", 2: "宝石商", 3: "黒樽亭", 4: "银鳞伯爵府" };
  const SHOP_CURRENCIES = { 1: "金币", 2: "无偿宝石", 3: "有偿宝石", 4: "宝石 / 直购", 5: "兑换点数" };
  const SHOP_LIMIT_KINDS = { 0: "不限购", 1: "每日", 2: "每周", 3: "每月", 4: "活动期间" };
  function shopDate(sec) {
    if (!sec) return "—";
    return new Date(sec * 1000).toLocaleDateString("zh-CN");
  }
  function shopRangeHtml(it) {
    if (!it.end_at) return "";
    const nowSec = Date.now() / 1000;
    let status = "上架中", cls = "c-green";
    if (it.start_at && nowSec < it.start_at) { status = "未上架"; cls = "c-gold"; }
    else if (nowSec > it.end_at) { status = "已结束"; cls = "c-gray"; }
    const s = it.start_at ? shopDate(it.start_at) : "不限";
    const e = shopDate(it.end_at);
    return `<div class="sub tm-shop-range"><span class="${cls}">[${status}]</span> ${esc(s)} ~ ${esc(e)}</div>`;
  }
  function shopLimitText(it) {
    if (!it.limit_kind) return it.limit_num ? "共 " + it.limit_num + " 次" : "";
    const k = it.limit_kind === 4 ? "限购" : (SHOP_LIMIT_KINDS[it.limit_kind] || "");
    const n = it.limit_num ? it.limit_num + " 次" : "";
    return [k, n].filter(Boolean).join(" ");
  }
  function renderShop() {
    const root = $("#v2-panel");
    const D = window.SHOP_DATA;
    const ITEMS = window.ITEM_DATA;
    const itemById = new Map(((ITEMS && ITEMS.items) || []).map(x => [x.id, x]));
    const s = P.shop;
    const allShops = (D.shops || []).slice().sort((a, b) => (a.group || 1) - (b.group || 1) || (a.kind || 0) - (b.kind || 0) || (a.id || 0) - (b.id || 0));
    const kw = s.keyword.trim().toLowerCase();
    const inGroup = allShops.filter(sh => (sh.group || 1) === s.group);
    const filtered = inGroup.filter(sh => {
      if (!kw) return true;
      if ((sh.name || "").toLowerCase().includes(kw)) return true;
      return (sh.items || []).some(it => (it.name || "").toLowerCase().includes(kw));
    });
    if (!filtered.some(sh => sh.id === s.selectedId)) s.selectedId = filtered.length ? filtered[0].id : null;
    const selected = filtered.find(sh => sh.id === s.selectedId) || null;
    const totalItems = filtered.reduce((n, sh) => n + (sh.items || []).length, 0);

    const kindMap = new Map();
    filtered.forEach(sh => {
      const k = sh.kind || 0;
      if (!kindMap.has(k)) kindMap.set(k, []);
      kindMap.get(k).push(sh);
    });
    const kindOrder = [1, 2, 3, 4];
    const kinds = [...kindMap.keys()].sort((a, b) => {
      const ia = kindOrder.indexOf(a), ib = kindOrder.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a - b;
    });
    const listHtml = kinds.length ? kinds.map(k => {
      const arr = kindMap.get(k);
      const nm = arr[0].kind_name || SHOP_KINDS[k] || ("#" + k);
      return `<div class="tm-shop-kind"><div class="tm-shop-kind-title">${esc(nm)}</div>` +
        arr.map(sh => `<button class="tm-shop-item ${sh.id === s.selectedId ? "active" : ""}" data-shop-id="${sh.id}"><span class="tm-shop-item-name">${esc(sh.name)}</span><span class="tm-shop-count">${(sh.items || []).length}</span></button>`).join("") +
        "</div>";
    }).join("") : '<div class="v2-rel">没有匹配的商店</div>';

    let goodsHtml = '<div class="v2-rel">—</div>';
    if (selected) {
      const currencies = [];
      (selected.items || []).forEach(it => {
        let nm = it.currency_name || SHOP_CURRENCIES[it.currency] || "";
        if (nm === "兑换点数" && selected.point_name) nm = selected.point_name;
        if (nm && !currencies.includes(nm)) currencies.push(nm);
      });
      const headerMeta = (selected.group || 1) === 1
        ? (currencies.length ? `<span class="v2-rel">货币：${esc(currencies.join(" / "))}</span>` : "")
        : `<span class="v2-rel">开放：${esc(shopDate(selected.start_at))}</span><span class="v2-rel">截止：${esc(shopDate(selected.end_at))}</span>`;
      const rows = (selected.items || []).map(it => {
        let clickKind = null, clickId = null;
        if ((it.content_type || "").startsWith("Item::") && it.content_id != null && itemById.has(it.content_id)) { clickKind = "item"; clickId = it.content_id; }
        else if (it.content_type === "Equip::Equipment" && it.content_ident != null) { clickKind = "equip"; clickId = it.content_ident; }
        const stars = it.relic_rank ? '<span class="c-gold">' + "★".repeat(Math.min(it.relic_rank, 10)) + "</span>" : "";
        const qty = (it.quantity || 1) > 1 ? '<span class="sub"> ×' + esc(it.quantity) + "</span>" : "";
        const cond = it.condition ? ((D.condition_names && D.condition_names[String(it.condition)]) || String(it.condition)) : "";
        const lim = shopLimitText(it);
        return `<tr${clickKind ? ` class="linked" data-open-kind="${clickKind}" data-open-id="${esc(clickId)}"` : ""}>
          <td class="left"><div class="${clickKind ? "v2-clickable" : ""}">${esc(it.name || "—")} ${stars}${qty}</div>${shopRangeHtml(it)}</td>
          <td>${esc(it.price != null ? it.price : 0)}</td>
          <td class="nowrap">${lim ? esc(lim) : '<span class="c-gray">—</span>'}</td>
          <td class="nowrap">${cond ? esc(cond) : '<span class="c-gray">—</span>'}</td>
        </tr>`;
      }).join("") || '<tr class="noresult"><td colspan="4">该商店暂无商品</td></tr>';
      goodsHtml = `<div class="tm-shop-goods">
        <div class="tm-shop-goods-head"><div class="tm-shop-name">${esc(selected.name)}</div><div class="tm-shop-meta">${headerMeta}</div></div>
        <div class="v2-table-wrap"><table class="v2-table tm-shop-table">
          <thead><tr><th class="left">商品</th><th style="width:7em">价格</th><th style="width:8em">限购</th><th style="width:8em">出现条件</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </div>`;
    }

    const g1 = allShops.filter(sh => (sh.group || 1) === 1).length;
    const g2 = allShops.filter(sh => (sh.group || 1) === 2).length;
    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <button class="v2-btn small ${s.group === 1 ? "primary" : ""}" data-shop-group="1">常驻商店 ${g1}</button>
        <button class="v2-btn small ${s.group === 2 ? "primary" : ""}" data-shop-group="2">活动商店 ${g2}</button>
        <input id="sh-kw" class="v2-input w-search" placeholder="搜索商店 / 商品" value="${esc(s.keyword)}">
        <button id="sh-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">${filtered.length} 家店 · ${totalItems} 件商品</span>
      </div>
      <div class="tm-shop-layout">
        <div class="tm-shop-list">${listHtml}</div>
        <div class="tm-shop-right">${goodsHtml}</div>
      </div>
    </div>`;

    const rerender = () => withFocus(root, renderShop);
    root.querySelectorAll("[data-shop-group]").forEach(btn => btn.addEventListener("click", () => {
      s.group = Number(btn.dataset.shopGroup);
      s.selectedId = null;
      renderShop();
    }));
    $("#sh-kw").addEventListener("input", e => { s.keyword = e.target.value; renderShop(); rerender(); });
    $("#sh-reset").addEventListener("click", () => { P.shop = { group: 1, keyword: "", selectedId: null }; renderShop(); });
    root.querySelectorAll("[data-shop-id]").forEach(btn => btn.addEventListener("click", () => {
      s.selectedId = Number(btn.dataset.shopId);
      renderShop();
    }));
    root.querySelectorAll("tr[data-open-kind]").forEach(tr => tr.addEventListener("click", () => {
      if (tr.dataset.openKind === "item") openItemById(tr.dataset.openId);
      else openEquipById(tr.dataset.openId);
    }));
  }

  /* ================================================================
   *  地图
   * ================================================================ */
  function renderMap() {
    const root = $("#v2-panel");
    const D = window.MAP_DATA;
    const s = P.map;
    const mapOpts = (D.maps || []).map(m => [m.id, m.name + (m.town_name ? "（" + m.town_name + "）" : "")]);
    const kw = s.keyword.trim().toLowerCase();
    const isNum = /^\d+$/.test(kw);
    const filtered = (D.floors || []).filter(f => {
      if (s.enemyOnly && (((f.normal_enemies || []).length + (f.notorious_enemies || []).length) === 0)) return false;
      if (s.mapId !== "" && String(f.map_id) !== String(s.mapId)) return false;
      if (kw) {
        if (isNum) { if (!String(f.id).includes(kw)) return false; }
        else if (![f.name, f.map_name].filter(Boolean).some(v => String(v).toLowerCase().includes(kw))) return false;
      }
      return true;
    });
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(f => `<tr data-map-floor="${esc(f.id)}">
      <td class="left"><div>${esc(f.name || "（未命名）")}</div><div class="sub">${esc((f.map_name ? f.map_name + " · " : "") + "ID " + f.id)}</div></td>
      <td>${(f.normal_enemies || []).length} 种</td>
    </tr>`).join("") : '<tr class="noresult"><td colspan="2">没有符合条件的层</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <select id="map-sel">${optionsHtml(mapOpts, s.mapId, "地图分类")}</select>
        <input id="map-kw" class="v2-input w-search" placeholder="搜索层名 / 地图名 / 层 ID" value="${esc(s.keyword)}">
        <label class="v2-check"><input type="checkbox" id="map-enemy" ${s.enemyOnly ? "checked" : ""}>只看有敌人的层</label>
        <button id="map-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 层</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th class="left">地图 / 层</th><th style="width:8em">敌人种类</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderMap);
    $("#map-sel").addEventListener("change", e => { s.mapId = e.target.value; s.page = 1; renderMap(); });
    $("#map-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#map-enemy").addEventListener("change", e => { s.enemyOnly = e.target.checked; s.page = 1; renderMap(); });
    $("#map-reset").addEventListener("click", () => { P.map = { mapId: "", keyword: "", enemyOnly: false, page: 1 }; renderMap(); });
    bindPager(root, s, renderMap);
    root.querySelectorAll("tbody tr[data-map-floor]").forEach(tr => tr.addEventListener("click", () => {
      const f = (D.floors || []).find(x => String(x.id) === tr.dataset.mapFloor);
      if (f) openMapFloorModal(f);
    }));
  }

  function openMapFloorModal(floor) {
    const refTable = arr => {
      if (!(arr || []).length) return '<tr><td colspan="3" class="v2-rel">无</td></tr>';
      return arr.map(ref => {
        const idx = getEnemyVariantIndex().byVariant.get(ref.enemy_id);
        const nm = idx
          ? `<span class="v2-clickable" data-enemy-id="${esc(idx.enemy.id)}" data-variant-id="${esc(idx.variant.id)}">${esc(enemyRefName(ref.enemy_id))}</span>`
          : esc("#" + ref.enemy_id);
        const lv = ref.lv_min != null || ref.lv_max != null ? lvRangeText(ref.lv_min, ref.lv_max) : (idx && idx.variant.level_min != null ? lvRangeText(idx.variant.level_min, idx.variant.level_max) : "—");
        return `<tr><td class="left">${nm}</td><td>${esc(lv)}</td><td>${esc(ref.rows != null ? ref.rows : "—")}</td></tr>`;
      }).join("");
    };
    const normal = floor.normal_enemies || [];
    const noto = floor.notorious_enemies || [];
    const html = `<div class="v2-modal-head">
        <div><div class="v2-modal-title">${esc(floor.name || "（未命名）")}</div><div class="v2-modal-sub">${esc(floor.map_name || "")} · ID ${esc(floor.id)}</div></div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基础情报</h2>
          <table class="v2-kv">
            <tr><th>地图</th><td>${esc(floor.map_name || "—")}</td></tr>
            <tr><th>层 ID</th><td>${esc(floor.id)}</td></tr>
            <tr><th>区域</th><td>${esc(floor.area_id != null ? floor.area_id : "—")}</td></tr>
            <tr><th>场景</th><td>${esc(floor.scene_name || "—")}</td></tr>
            <tr><th>天花板</th><td>${floor.ceiling ? "是" : "否"}</td></tr>
            <tr><th>敌群编队数</th><td>${esc(floor.formation_count || 0)}</td></tr>
          </table>
        </div>
        <div class="detail-section">
          <h2>普通敌人（${normal.length}）</h2>
          <table class="v2-table"><thead><tr><th class="left">敌人</th><th style="width:6em">等级</th><th style="width:5em">行数</th></tr></thead><tbody>${refTable(normal)}</tbody></table>
        </div>
        ${noto.length ? `<div class="detail-section"><h2>定点强敌（${noto.length}）</h2><table class="v2-table"><thead><tr><th class="left">敌人</th><th style="width:6em">等级</th><th style="width:5em">行数</th></tr></thead><tbody>${refTable(noto)}</tbody></table></div>` : ""}
      </div>`;
    openV2Modal(html);
    bindEnemyLinks(document.getElementById("v2-modal-overlay"));
  }

  /* ================================================================
   *  敌群
   * ================================================================ */
  function poolFloorsText(pool) {
    if (!(pool.floors || []).length) return "—";
    const m = new Map();
    pool.floors.forEach(fl => {
      const k = fl.map_name || "";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(fl.name || ("#" + fl.id));
    });
    return [...m.entries()].map(([k, arr]) => (k ? k + " · " : "") + arr.join(" / ")).join("；");
  }
  function renderPool() {
    const root = $("#v2-panel");
    const D = window.POOL_DATA;
    const s = P.pool;
    const kw = s.keyword.trim().toLowerCase();
    const filtered = (D.pools || []).filter(p => {
      if (!kw) return true;
      if (String(p.id).includes(kw)) return true;
      return (p.floors || []).some(fl => ((fl.map_name || "") + " " + (fl.name || "")).toLowerCase().includes(kw));
    });
    s._pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (s.page > s._pages) s.page = s._pages;
    const rows = filtered.slice((s.page - 1) * PAGE_SIZE, s.page * PAGE_SIZE);
    const body = rows.length ? rows.map(p => {
      const refs = [...(p.normal_enemies || []), ...(p.notorious_enemies || [])];
      const shown = refs.slice(0, 10);
      const more = Math.max(0, refs.length - 10);
      const preview = (shown.map(r => enemyRefTag(r.enemy_id)).join("") + (more > 0 ? '<span class="sub"> +' + more + "</span>" : "")) || '<span class="c-gray"> — </span>';
      const flCls = (p.floors || []).length ? "" : " c-gray";
      return `<tr data-pool-id="${esc(p.id)}">
        <td>${esc(p.id)}</td>
        <td class="nowrap">${esc(p.category || "常规编队")}</td>
        <td>${esc(p.row_count != null ? p.row_count : "—")}</td>
        <td class="left wrap${flCls}">${esc(poolFloorsText(p))}</td>
        <td class="left"><div class="chips">${preview}</div></td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="5">没有符合条件的敌群</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="pool-kw" class="v2-input w-search" placeholder="敌群 ID / 地图名 / 层名" value="${esc(s.keyword)}">
        <button id="pool-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 个符合条件的敌群</span>
      </div>
      ${pagerHtml(s.page, s._pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th style="width:6em">敌群</th><th style="width:7em">分类</th><th style="width:4em">队伍数</th><th class="left" style="width:20em">关联地图 / 层</th><th class="left">敌人预览</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${pagerHtml(s.page, s._pages)}
    </div>`;

    const rerender = () => withFocus(root, renderPool);
    $("#pool-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#pool-reset").addEventListener("click", () => { P.pool = { keyword: "", page: 1 }; renderPool(); });
    bindPager(root, s, renderPool);
    bindEnemyLinks(root);
    root.querySelectorAll("tbody tr[data-pool-id]").forEach(tr => tr.addEventListener("click", () => {
      const p = (D.pools || []).find(x => String(x.id) === tr.dataset.poolId);
      if (p) openPoolModal(p);
    }));
  }

  function openPoolModal(pool) {
    const refRows = arr => (arr || []).length ? arr.map(ref => `<tr><td class="left">${enemyRefTag(ref.enemy_id)}</td><td>${esc(lvRangeText(ref.lv_min, ref.lv_max))}</td><td>${esc(ref.rows != null ? ref.rows : "—")}</td></tr>`).join("") : '<tr><td colspan="3" class="v2-rel">无</td></tr>';
    const forms = (pool.formations || []).map(f => `<tr>
      <td>${esc(f.id)}</td>
      <td>${esc(f.weight != null ? f.weight : "—")}</td>
      <td>${esc(lvRangeText(f.lv_min, f.lv_max))}</td>
      <td>${esc(f.exp_rate != null ? f.exp_rate : "—")}</td>
      <td class="left wrap">${(f.members || []).map(m => enemyRefTag(m.enemy_id)).join(" ") || "—"}</td>
    </tr>`).join("") || '<tr class="noresult"><td colspan="5">无编队数据</td></tr>';
    const lrText = (pool.lv_ranges || []).map(r => r[0] + "-" + r[1]).join("、") || "—";
    const html = `<div class="v2-modal-head">
        <div><div class="v2-modal-title">敌群 ${esc(pool.id)}</div><div class="v2-modal-sub">${esc(pool.category || "常规编队")} · 队伍数 ${esc(pool.row_count != null ? pool.row_count : "—")}</div></div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基本信息</h2>
          <table class="v2-kv">
            <tr><th>敌群 ID</th><td>${esc(pool.id)}</td></tr>
            <tr><th>分类</th><td>${esc(pool.category || "常规编队")}</td></tr>
            <tr><th>队伍数</th><td>${esc(pool.row_count != null ? pool.row_count : "—")}</td></tr>
            <tr><th>等级区间</th><td>${esc(lrText)}</td></tr>
            <tr><th>关联地图 / 层</th><td>${esc(poolFloorsText(pool))}</td></tr>
          </table>
        </div>
        <div class="detail-section">
          <h2>敌人</h2>
          <div class="v2-rel">普通敌人</div>
          <table class="v2-table"><thead><tr><th class="left">敌人</th><th style="width:6em">等级</th><th style="width:5em">行数</th></tr></thead><tbody>${refRows(pool.normal_enemies)}</tbody></table>
          <div class="v2-rel" style="margin-top:8px">强敌</div>
          <table class="v2-table"><thead><tr><th class="left">敌人</th><th style="width:6em">等级</th><th style="width:5em">行数</th></tr></thead><tbody>${refRows(pool.notorious_enemies)}</tbody></table>
        </div>
        <div class="detail-section">
          <h2>编队（${(pool.formations || []).length}）</h2>
          <div class="v2-table-wrap"><table class="v2-table">
            <thead><tr><th>编队 ID</th><th>权重</th><th>等级</th><th>经验‰</th><th class="left">成员</th></tr></thead>
            <tbody>${forms}</tbody>
          </table></div>
        </div>
      </div>`;
    openV2Modal(html);
    bindEnemyLinks(document.getElementById("v2-modal-overlay"));
  }

  /* ================================================================
   *  加护
   * ================================================================ */
  const BLESS_RARITY = ["白", "绿", "蓝", "紫"];
  const BLESS_RARITY_CLASS = ["c-white", "c-green", "c-blue", "c-purple"];
  function blessRarityLabel(r) { return BLESS_RARITY[Math.min(3, Math.max(0, Number(r) || 0))]; }
  function blessRarityClass(r) { return BLESS_RARITY_CLASS[Math.min(3, Math.max(0, Number(r) || 0))]; }
  function blessPoolName(p) {
    const D = window.BLESSING_DATA || {};
    return (D.pools && D.pools[String(p)]) || ("加护池 " + p);
  }
  function blessLookup(table, id, fallback) {
    const v = table ? table[String(id)] : null;
    if (v == null || v === "") return fallback + (id != null ? id : "?");
    if (typeof v === "string") return v;
    return v.name || v.name_jp || (fallback + id);
  }
  function blessKindName(e) { return e.kind_name || ("效果 #" + e.kind); }
  function blessEffectText(e, D) {
    const p = e.params || [];
    const kind = e.kind;
    if (kind === 7000) {
      const st = blessLookup(D.stats, p[0], "能力值");
      return p[1] ? st + " +" + p[1] + "%" : st;
    }
    if (kind === 150) return "对" + blessLookup(D.species, p[0], "种族") + "伤害 +" + (p[1] != null ? p[1] : 0) + "%";
    if (kind === 2340) return "受" + blessLookup(D.species, p[0], "种族") + "伤害 " + (p[1] != null ? p[1] : 0) + "%";
    if (kind === 2363) return blessLookup(D.attributes, p[1], "属性") + "属性伤害 +" + (p[0] != null ? p[0] : 0) + "%";
    const nz = p.filter(x => x !== 0);
    return nz.length ? blessKindName(e) + " " + nz.join(" / ") : blessKindName(e);
  }
  function blessEffectsText(effects, D) { return (effects || []).map(e => blessEffectText(e, D)).join("；"); }
  function blessEffectRows(e, D) {
    const p = e.params || [];
    const kind = e.kind;
    const g = blessKindName(e);
    const mk = (name, value) => ({ group: g, name, value });
    if (kind === 7000) return [mk("能力值", blessLookup(D.stats, p[0], "能力值")), mk("加成", (p[1] != null ? p[1] : 0) + "%")];
    if (kind === 150) return [mk("种族", blessLookup(D.species, p[0], "种族")), mk("伤害加成", "+" + (p[1] != null ? p[1] : 0) + "%")];
    if (kind === 2340) return [mk("种族", blessLookup(D.species, p[0], "种族")), mk("伤害减免", (p[1] != null ? p[1] : 0) + "%")];
    if (kind === 2363) return [mk("属性", blessLookup(D.attributes, p[1], "属性")), mk("伤害加成", "+" + (p[0] != null ? p[0] : 0) + "%")];
    return p.length ? p.map((v, i) => mk("参数" + (i + 1), String(v))) : [mk("—", "")];
  }
  function blessGroupLabel(g) {
    const D = window.BLESSING_DATA || {};
    const layers = (D.groups && D.groups[String(g)] && D.groups[String(g)].layers) || [];
    if (!layers.length) return "组 " + g;
    if (layers.length > 2) return layers[0] + " 等 " + layers.length + " 层";
    return layers.join(" / ");
  }
  function renderBlessing() {
    const root = $("#v2-panel");
    const D = window.BLESSING_DATA;
    const s = P.blessing;
    const items = D.items || [];
    const poolIds = [...new Set(items.map(x => x.pool))].sort((a, b) => a - b);
    const poolOpts = [[0, "全部"], ...poolIds.map(p => [p, blessPoolName(p)])];
    const groupIds = s.pool ? [...new Set(items.filter(x => x.pool === Number(s.pool)).map(x => x.group))].sort((a, b) => a - b) : [];
    if (s.pool && !groupIds.includes(Number(s.group))) s.group = 0;
    const groupOpts = [[0, "全部"], ...groupIds.map(g => [g, blessGroupLabel(g)])];
    const kw = s.keyword.trim().toLowerCase();
    const filtered = items.filter(it => {
      if (s.rarity !== "-1" && String(it.rarity) !== s.rarity) return false;
      if (s.pool && it.pool !== Number(s.pool)) return false;
      if (s.group && it.group > Number(s.group)) return false;
      if (kw) {
        if (String(it.id).includes(kw)) return true;
        const hay = [it.name, it.name_jp, it.name_en].filter(Boolean).join(" ").toLowerCase();
        if (hay.includes(kw)) return true;
        return blessEffectsText(it.effects, D).toLowerCase().includes(kw);
      }
      return true;
    });
    const totalWeight = filtered.reduce((n, it) => n + (it.weight || 0), 0);
    const byPool = !!s.pool;
    let rows = filtered, pages = 1, page = 1;
    if (!byPool) {
      pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (s.page > pages) s.page = pages;
      page = s.page;
      rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    }
    const body = rows.length ? rows.map(it => {
      const prob = byPool && totalWeight ? ((it.weight || 0) / totalWeight * 100).toFixed(2) + "%" : "—";
      return `<tr data-blessing-id="${it.id}">
        <td class="left"><span class="${blessRarityClass(it.rarity)}">${esc(it.name || ("#" + it.id))}</span></td>
        <td>${esc(byPool ? prob : (it.weight != null ? it.weight : "—"))}</td>
        <td class="left wrap">${esc(blessEffectsText(it.effects, D) || "—")}</td>
      </tr>`;
    }).join("") : '<tr class="noresult"><td colspan="3">没有符合条件的加护</td></tr>';

    root.innerHTML = `<div class="v2-panel">
      <div class="v2-toolbar">
        <input id="bl-kw" class="v2-input w-search" placeholder="加护名 / 效果 / ID" value="${esc(s.keyword)}">
        <select id="bl-rarity">${optionsHtml([["-1", "全部"], ["0", "白"], ["1", "绿"], ["2", "蓝"], ["3", "紫"]], s.rarity, null)}</select>
        <select id="bl-pool">${optionsHtml(poolOpts, s.pool, null)}</select>
        ${groupIds.length > 1 ? `<select id="bl-group">${optionsHtml(groupOpts, s.group, null)}</select>` : ""}
        <button id="bl-reset" class="v2-btn danger small">重置</button>
        <span class="v2-count" style="margin-left:auto">共有 ${filtered.length} 种符合条件的加护</span>
      </div>
      ${byPool ? "" : pagerHtml(page, pages)}
      <div class="v2-table-wrap">
        <table class="v2-table">
          <thead><tr><th class="left" style="width:16em">加护</th><th style="width:8em">${byPool ? "出现几率" : "权重"}</th><th class="left">效果</th></tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${byPool ? "" : pagerHtml(page, pages)}
    </div>`;

    const rerender = () => withFocus(root, renderBlessing);
    $("#bl-kw").addEventListener("input", e => { s.keyword = e.target.value; s.page = 1; rerender(); });
    $("#bl-rarity").addEventListener("change", e => { s.rarity = e.target.value; s.page = 1; renderBlessing(); });
    $("#bl-pool").addEventListener("change", e => { s.pool = Number(e.target.value) || 0; s.group = 0; s.page = 1; renderBlessing(); });
    const gsel = $("#bl-group");
    if (gsel) gsel.addEventListener("change", e => { s.group = Number(e.target.value) || 0; renderBlessing(); });
    $("#bl-reset").addEventListener("click", () => { P.blessing = { keyword: "", rarity: "-1", pool: 0, group: 0, page: 1 }; renderBlessing(); });
    bindPager(root, s, renderBlessing);
    root.querySelectorAll("tbody tr[data-blessing-id]").forEach(tr => tr.addEventListener("click", () => {
      const it = items.find(x => String(x.id) === tr.dataset.blessingId);
      if (it) openBlessingModal(it, byPool ? totalWeight : 0);
    }));
  }

  function openBlessingModal(b, poolTotalWeight) {
    const D = window.BLESSING_DATA;
    const layers = (D.groups && D.groups[String(b.group)] && D.groups[String(b.group)].layers) || [];
    const effectRows = (b.effects || []).map(e => blessEffectRows(e, D).map(r => `<tr><td>${esc(r.group)}</td><td>${esc(r.name)}</td><td>${esc(r.value)}</td></tr>`).join("")).join("");
    const probRow = poolTotalWeight ? `<tr><th>出现几率</th><td>${((b.weight || 0) / poolTotalWeight * 100).toFixed(2)}%</td></tr>` : "";
    const html = `<div class="v2-modal-head">
        <div><div class="v2-modal-title"><span class="${blessRarityClass(b.rarity)}">${esc(b.name || ("#" + b.id))}</span></div><div class="v2-modal-sub">${esc([b.name_jp, b.name_en].filter(Boolean).join(" / "))} · ID ${b.id}</div></div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <h2>基本信息</h2>
          <table class="v2-kv">
            <tr><th>稀有度</th><td class="${blessRarityClass(b.rarity)}">${esc(blessRarityLabel(b.rarity))}</td></tr>
            <tr><th>加护池</th><td>${esc(blessPoolName(b.pool))}</td></tr>
            <tr><th>加护组</th><td>${esc(blessGroupLabel(b.group))}（组 ${esc(b.group)}）</td></tr>
            ${layers.length ? `<tr><th>对应层</th><td>${esc(layers.join(" / "))}</td></tr>` : ""}
            <tr><th>阶</th><td>${esc(b.tier != null ? b.tier : "—")}</td></tr>
            <tr><th>权重</th><td>${esc(b.weight != null ? b.weight : "—")}</td></tr>
            ${probRow}
            ${b.description ? `<tr><th>描述</th><td>${esc(b.description)}</td></tr>` : ""}
          </table>
        </div>
        <div class="detail-section">
          <h2>效果</h2>
          ${(b.effects || []).length ? `<table class="v2-kv"><thead><tr><th>效果</th><th>项目</th><th>值</th></tr></thead><tbody>${effectRows}</tbody></table>` : '<div class="v2-rel">无</div>'}
        </div>
      </div>`;
    openV2Modal(html);
  }

  window.WIZ_V2 = {
    openSkillById, openEquipById, openItemById, openEnemyById,
    openSkillModal, openEquipModal, openItemModal, openEnemyModal, ensureData,
  };

  /* ---------- init ---------- */
  document.querySelectorAll("#v2-tabbar .v2tab").forEach(btn => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.v2tab));
  });
})();
