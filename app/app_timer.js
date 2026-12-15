/* 奖励计时器（仿 wiki DropRecorder / 奖励计时器） */
(function () {
  "use strict";

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const HOUR = 3600 * 1000;
  const DAY = 24 * HOUR;
  const LS_RECORDS = "wiz_drop_records";
  const LS_CUSTOM = "wiz_drop_custom_configs";
  const LS_SETTINGS = "wiz_drop_settings";

  let store = { records: [], customs: [], settings: {} };
  let storeLoaded = false;
  const State = { tab: "Near", nearFilter: "all", allTab: "fixed", hideHidden: false };
  let currentItems = {};

  function loadStore() {
    if (storeLoaded) return;
    storeLoaded = true;
    try {
      const r = JSON.parse(localStorage.getItem(LS_RECORDS) || "[]");
      if (Array.isArray(r)) store.records = r.filter(x => x && typeof x.id === "string").map(x => ({ ...x, c: x.c !== false }));
    } catch (e) { /* ignore */ }
    try {
      const c = JSON.parse(localStorage.getItem(LS_CUSTOM) || "[]");
      if (Array.isArray(c)) store.customs = c.filter(x => x && typeof x.id === "string" && typeof x.title === "string");
    } catch (e) { /* ignore */ }
    try {
      const s = JSON.parse(localStorage.getItem(LS_SETTINGS) || "{}");
      if (s && typeof s === "object") {
        store.settings = s;
        if (s.activeAllTab) State.allTab = s.activeAllTab;
        State.hideHidden = !!s.hideHiddenItems;
      }
    } catch (e) { /* ignore */ }
  }
  function saveRecords() { try { localStorage.setItem(LS_RECORDS, JSON.stringify(store.records)); } catch (e) { /* ignore */ } }
  function saveCustoms() { try { localStorage.setItem(LS_CUSTOM, JSON.stringify(store.customs)); } catch (e) { /* ignore */ } }
  function saveSettings() { try { localStorage.setItem(LS_SETTINGS, JSON.stringify(store.settings)); } catch (e) { /* ignore */ } }

  /* ---------- records ---------- */
  function getRec(id) { return store.records.find(r => r.id === id); }
  function getHistory(id) { const r = getRec(id); return r && Array.isArray(r.r) ? r.r : []; }
  function getLastRecord(id) { const h = getHistory(id); return h.length ? h[h.length - 1] : 0; }
  function getLastCheck(id) { const r = getRec(id); return (r && r.lt) || 0; }
  function isHidden(id) { const r = getRec(id); return !!(r && r.h); }
  function addNewRecordTime(id) {
    const now = Date.now();
    let r = getRec(id);
    if (r) {
      if (!Array.isArray(r.r)) r.r = [];
      r.r.push(now);
      if (r.r.length > 100) r.r.splice(0, r.r.length - 100);
      delete r.lt; delete r.h; r.c = true;
    } else {
      store.records.push({ id, r: [now], c: true });
    }
    saveRecords();
  }
  function updateLastRecord(id, ts) {
    let r = getRec(id);
    if (r) {
      if (!Array.isArray(r.r)) r.r = [];
      if (r.r.length) r.r[r.r.length - 1] = ts; else r.r.push(ts);
      r.c = true;
    } else store.records.push({ id, r: [ts], c: true });
    saveRecords();
  }
  function updateLastCheck(id, ts) {
    let r = getRec(id);
    if (r) { r.lt = ts; r.c = true; } else store.records.push({ id, r: [], lt: ts, c: true });
    saveRecords();
  }
  function clearRecord(id) {
    store.records = store.records.filter(r => r.id !== id);
    saveRecords();
  }
  function removeRecordAt(id, idx) {
    const r = getRec(id);
    if (!r || !Array.isArray(r.r)) return;
    r.r.splice(idx, 1);
    if (r.r.length === 0 && !r.lt && !r.h) store.records = store.records.filter(x => x !== r);
    saveRecords();
  }
  function toggleHidden(id) {
    let r = getRec(id);
    if (r) { if (r.h) delete r.h; else r.h = true; r.c = true; }
    else store.records.push({ id, r: [], h: true, c: true });
    saveRecords();
  }

  /* ---------- time utils ---------- */
  function pad2(n) { return String(n).padStart(2, "0"); }
  function fmtDur(ms) {
    if (ms < 0) ms = 0;
    const d = Math.floor(ms / DAY);
    const h = Math.floor((ms % DAY) / HOUR);
    const m = Math.floor((ms % HOUR) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    if (d > 0) return d + "天 " + pad2(h) + ":" + pad2(m) + ":" + pad2(s);
    if (h > 0) return pad2(h) + ":" + pad2(m) + ":" + pad2(s);
    return pad2(m) + ":" + pad2(s);
  }
  function fmtTs(ts) {
    if (!ts) return "-";
    const d = new Date(ts);
    return d.toLocaleString("zh-CN", { hour12: false });
  }
  function fmtHours(h) {
    if (!h || h <= 0) return "未知";
    if (h <= 96) return h + "小时";
    const d = Math.floor(h / 24), r = h % 24;
    return r === 0 ? d + "天" : d + "天" + r + "小时";
  }
  function tsToInput(ts) {
    const d = new Date(ts);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function inputToTs(v) {
    if (!v) return null;
    const t = new Date(v).getTime();
    return isNaN(t) ? null : t;
  }

  /* 固定周期：23:00 UTC+8 */
  function nextWeekday23UTC8(t, dow) {
    const OFFSET = 8 * HOUR;
    const d = new Date(t + OFFSET);
    const curDow = d.getUTCDay();
    const add = (dow - curDow + 7) % 7;
    let cand = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, 15, 0, 0, 0);
    if (cand <= t) cand += 7 * DAY;
    return cand;
  }
  const ANCHOR_SAT = Date.UTC(2025, 3, 5, 15, 0, 0, 0); // 2025-04-05 23:00 +08:00
  const ANCHOR_SUN = Date.UTC(2025, 3, 6, 15, 0, 0, 0); // 2025-04-06 23:00 +08:00
  function nextBiWeek23UTC8(t, dow, anchor) {
    let cand = nextWeekday23UTC8(t, dow);
    const days = Math.round((cand - anchor) / DAY);
    if (((days % 14) + 14) % 14 !== 0) cand += 7 * DAY;
    return cand;
  }
  function nextMonthEnd23UTC8(t) {
    const OFFSET = 8 * HOUR;
    const d = new Date(t + OFFSET);
    const y = d.getUTCFullYear(), m = d.getUTCMonth();
    let cand = Date.UTC(y, m + 1, 0, 15, 0, 0, 0);
    if (cand <= t) cand = Date.UTC(y, m + 2, 0, 15, 0, 0, 0);
    return cand;
  }
  function fixedTypeTarget(type, base) {
    switch (type) {
      case "每周六": return nextWeekday23UTC8(base, 6);
      case "每周日": return nextWeekday23UTC8(base, 0);
      case "双周六": return nextBiWeek23UTC8(base, 6, ANCHOR_SAT);
      case "双周日": return nextBiWeek23UTC8(base, 0, ANCHOR_SUN);
      case "每月": return nextMonthEnd23UTC8(base);
      default: return 0;
    }
  }

  /* ---------- items ---------- */
  function fixedItems() { return ((window.TIMER_DATA || {}).fixed || []).map(d => ({ kind: "fixed", id: d.id, data: d })); }
  function presetItems() { return ((window.TIMER_DATA || {}).drops || []).map(d => ({ kind: "preset", id: d.id, data: d })); }
  function customItem(d) { return { kind: "custom", id: d.id, data: d }; }
  function allItems() { return [...presetItems(), ...fixedItems(), ...store.customs.map(customItem)]; }
  function collectItems() {
    currentItems = {};
    allItems().forEach(it => { currentItems[it.id] = it; });
  }
  function itemTitle(it) { return it.data.title || ""; }
  function itemCategory(it) { return it.kind === "preset" ? it.data.category : -1; }
  function itemIsJunk(it) {
    if (it.kind === "preset") return !!it.data.is_junk;
    if (it.kind === "custom") return !!it.data.isJunk;
    return false;
  }
  function typeText(it) {
    if (it.kind === "fixed") return "固定周期";
    if (it.kind === "custom") return "自定义";
    const D = window.TIMER_DATA || {};
    const cat = (D.categories || []).find(c => c.i === it.data.category);
    return cat ? cat.name : "";
  }
  function refreshMsOf(it) {
    if (it.kind === "preset") return (it.data.min_interval || 0) * HOUR;
    if (it.kind === "custom" && it.data.refreshType === "自定义") return (it.data.refreshHours || 0) * HOUR;
    return 0;
  }
  function isCountdown(it) {
    if (it.kind === "fixed") return true;
    if (it.kind === "preset") return refreshMsOf(it) > 0;
    if (it.kind === "custom") return it.data.refreshType === "自定义" && refreshMsOf(it) > 0;
    return false;
  }
  function refreshText(it, mode) {
    if (it.kind === "fixed") return it.data.refreshText || it.data.refreshType || "—";
    if (it.kind === "custom") {
      if (it.data.refreshType !== "自定义") return it.data.refreshType;
      return fmtHours(it.data.refreshHours || 0);
    }
    const mn = it.data.min_interval || 0, mx = it.data.max_interval || 0;
    if (mn <= 0) return "未知";
    if (!mx) return fmtHours(mn);
    if (mode === "plus") return fmtHours(mn) + "+" + fmtHours(mx - mn);
    return fmtHours(mn) + "～" + fmtHours(mx);
  }
  function hasMaxInterval(it) { return it.kind === "preset" && (it.data.max_interval || 0) > 0; }

  function nextTargetTime(it, now) {
    const last = getLastRecord(it.id);
    if (it.kind === "preset") {
      const ms = refreshMsOf(it);
      return (ms > 0 && last) ? last + ms : 0;
    }
    if (it.kind === "custom" && it.data.refreshType === "自定义") {
      const ms = refreshMsOf(it);
      return (last && ms > 0) ? last + ms : 0;
    }
    const base = last || now;
    return fixedTypeTarget(it.data.refreshType, base);
  }
  function remainText(it, now) {
    const last = getLastRecord(it.id);
    if (it.kind === "preset" && refreshMsOf(it) <= 0) {
      return last ? "已过 " + fmtDur(now - last) : "-";
    }
    const target = nextTargetTime(it, now);
    if (!target) return "-";
    const diff = target - now;
    if (it.kind === "preset" || (it.kind === "custom" && it.data.refreshType === "自定义")) {
      if (!last) return "-";
      return diff <= 0 ? "已过 " + fmtDur(-diff) : fmtDur(diff);
    }
    return diff > 0 ? fmtDur(diff) : "已过 " + fmtDur(-diff);
  }
  function checkText(it, now) {
    const lt = getLastCheck(it.id);
    if (!lt) return "";
    const target = nextTargetTime(it, now);
    const n = target ? (target - lt) : (now - lt);
    if (isCountdown(it) && n <= 0) return "已过 " + fmtDur(-n);
    return fmtDur(n);
  }
  function isNear(it, now) {
    if (it.kind === "preset") {
      const ms = refreshMsOf(it);
      if (ms <= 0) return false;
      const last = getLastRecord(it.id);
      if (!last) return false;
      const diff = last + ms - now;
      const th = ms >= 336 * HOUR ? 72 * HOUR : 24 * HOUR;
      return diff < th;
    }
    if (it.kind === "custom") {
      if (it.data.refreshType === "自定义" && !(refreshMsOf(it) > 0)) return false;
      const target = nextTargetTime(it, now);
      if (!target) return false;
      const diff = target - now;
      if (it.data.refreshType === "自定义") return refreshMsOf(it) >= 336 * HOUR ? diff < 72 * HOUR : diff < 24 * HOUR;
      if ((it.data.refreshType || "").startsWith("双")) return diff < 72 * HOUR;
      return diff < 24 * HOUR;
    }
    if (it.kind === "fixed") {
      const last = getLastRecord(it.id);
      if (!last) return false;
      const target = nextTargetTime(it, now);
      return target ? (target - now) < 24 * HOUR : false;
    }
    return false;
  }
  function nearClass(it, now) {
    if (isHidden(it.id)) return "tm-near-hidden";
    if (it.kind === "preset" || it.kind === "custom") {
      if (!getLastRecord(it.id)) return "";
      const target = nextTargetTime(it, now);
      if (!target) return "";
      return (target - now) > 0 ? "tm-near-future" : "tm-near-past";
    }
    if (it.kind === "fixed") {
      const target = nextTargetTime(it, now);
      return target && (target - now) > 0 ? "tm-near-future" : "tm-near-past";
    }
    return "";
  }
  function checkSuffix(it, now) { const c = checkText(it, now); return c ? esc(c) + " 检查" : ""; }
  function remainCell(it, now) {
    return '<div class="tm-remain" data-tid="' + esc(it.id) + '">' + esc(remainText(it, now)) + '</div>' +
      '<div class="tm-lastcheck tm-check" data-tid="' + esc(it.id) + '">' + checkSuffix(it, now) + "</div>";
  }

  /* ---------- modal ---------- */
  let tmEsc = null;
  function closeModal() {
    const el = document.getElementById("tm-modal-overlay");
    if (el) el.remove();
    if (tmEsc) { document.removeEventListener("keydown", tmEsc); tmEsc = null; }
  }
  function openModal(html) {
    closeModal();
    const div = document.createElement("div");
    div.className = "modal-overlay";
    div.id = "tm-modal-overlay";
    div.innerHTML = '<div class="v2-modal">' + html + "</div>";
    div.addEventListener("mousedown", e => { if (e.target === div) closeModal(); });
    document.body.appendChild(div);
    const b = div.querySelector(".v2-modal-close");
    if (b) b.addEventListener("click", closeModal);
    tmEsc = e => { if (e.key === "Escape") closeModal(); };
    document.addEventListener("keydown", tmEsc);
    return div;
  }
  function renderDesc(s) {
    let t = String(s || "");
    t = t.replace(/<br\s*\/?>/gi, "\n");
    t = t.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1").replace(/\[\[([^\]]+)\]\]/g, "$1");
    return esc(t).replace(/\n/g, "<br>");
  }

  /* ---------- render ---------- */
  function shell(inner) {
    return `<div class="tm-wrap">
      <div class="tm-head">
        <div>
          <h1>奖励计时器</h1>
          <p class="muted">记录宝箱、骨头等可刷新奖励的时间并倒计时；记录保存在本机浏览器中。</p>
        </div>
        <div class="tm-head-right">
          <div class="tm-tabs">
            <button class="v2-btn ${State.tab === "Near" ? "primary" : ""}" data-tm-tab="Near">临期</button>
            <button class="v2-btn ${State.tab === "All" ? "primary" : ""}" data-tm-tab="All">预设</button>
            <button class="v2-btn ${State.tab === "Custom" ? "primary" : ""}" data-tm-tab="Custom">自定义</button>
          </div>
          <div class="tm-io">
            <button class="v2-btn" id="tm-export">导出</button>
            <button class="v2-btn" id="tm-import">导入</button>
          </div>
        </div>
      </div>
      ${inner}
      <div class="tm-note">
        <div>刷新时间根据网络收集和实际测试总结，未必与官方设置相同，仅供参考</div>
        <div>有比列表所示时间提前刷新的情况，如果有时间可以提前去看</div>
        <div>只有一个时间的也不表示到时肯定刷新，只是目前数据不足，实际应该也是一定时间范围内随机刷新</div>
        <div class="tm-note-red">刷新迷宫的方法请参考「可刷新奖励」条目获取更多信息</div>
      </div>
    </div>`;
  }

  function nearRow(it, now) {
    const hidden = isHidden(it.id);
    const cls = nearClass(it, now);
    const attr = hasMaxInterval(it) ? ' title="' + esc(refreshText(it, "plus")) + '"' : "";
    return `<tr data-tm-open="${esc(it.id)}">
      <td class="tm-type">${esc(typeText(it))}</td>
      <td class="left"><div class="tm-title-cell"><div class="${cls}">${esc((hidden ? "【隐藏】" : "") + itemTitle(it))}</div>
        <div class="tm-row-btns"><button class="v2-btn small tm-quick" data-tm-quick="${esc(it.id)}">快速记录</button></div></div></td>
      <td${attr}>${esc(refreshText(it))}</td>
      <td>${remainCell(it, now)}</td>
    </tr>`;
  }
  function presetRow(it, now, allowHiddenMark) {
    const hidden = isHidden(it.id);
    const cls = hidden ? "tm-near-hidden" : nearClass(it, now);
    const pre = allowHiddenMark && hidden ? "【隐藏】" : "";
    const attr = hasMaxInterval(it) ? ' title="' + esc(refreshText(it, "plus")) + '"' : "";
    return `<tr data-tm-open="${esc(it.id)}">
      <td class="left"><div class="tm-title-cell"><div class="${cls}">${esc(pre + itemTitle(it))}</div>
        <div class="tm-row-btns"><button class="v2-btn small tm-quick" data-tm-quick="${esc(it.id)}">快速记录</button></div></div></td>
      <td${attr}>${esc(refreshText(it))}</td>
      <td>${remainCell(it, now)}</td>
    </tr>`;
  }

  function nearInner(now) {
    const D = window.TIMER_DATA || {};
    const presets = presetItems(), fixed = fixedItems(), customs = store.customs.map(customItem);
    const nearMain = [
      ...presets.filter(it => isNear(it, now) && !isHidden(it.id) && !itemIsJunk(it)),
      ...fixed.filter(it => isNear(it, now)),
      ...customs.filter(it => isNear(it, now) && !isHidden(it.id) && !itemIsJunk(it)),
    ].sort((a, b) => nextTargetTime(a, now) - nextTargetTime(b, now));
    const nearJunk = [
      ...presets.filter(it => isNear(it, now) && !isHidden(it.id) && itemIsJunk(it)),
      ...customs.filter(it => isNear(it, now) && !isHidden(it.id) && itemIsJunk(it)),
    ].sort((a, b) => nextTargetTime(a, now) - nextTargetTime(b, now));

    const hasFixed = nearMain.some(it => it.kind === "fixed");
    const hasCustom = nearMain.some(it => it.kind === "custom");
    const cats = (D.categories || []).filter(c => nearMain.some(it => it.kind === "preset" && it.data.category === c.i));
    let filter = State.nearFilter;
    const valid = filter === "all" || (filter === "fixed" && hasFixed) || (filter === "custom" && hasCustom) ||
      (filter.startsWith("cat:") && cats.some(c => "cat:" + c.i === filter));
    if (!valid) { filter = "all"; State.nearFilter = "all"; }

    let btns = '<button class="v2-btn small ' + (filter === "all" ? "primary" : "") + '" data-tm-nearfilter="all">全部</button>';
    if (hasFixed) btns += '<button class="v2-btn small ' + (filter === "fixed" ? "primary" : "") + '" data-tm-nearfilter="fixed">固定周期</button>';
    cats.forEach(c => {
      btns += '<button class="v2-btn small ' + (filter === "cat:" + c.i ? "primary" : "") + '" data-tm-nearfilter="cat:' + c.i + '">' + esc(c.name) + "</button>";
    });
    if (hasCustom) btns += '<button class="v2-btn small ' + (filter === "custom" ? "primary" : "") + '" data-tm-nearfilter="custom">自定义</button>';

    let mainList = nearMain, junkList = nearJunk;
    if (filter === "fixed") { mainList = nearMain.filter(it => it.kind === "fixed"); junkList = []; }
    else if (filter === "custom") { mainList = nearMain.filter(it => it.kind === "custom"); junkList = nearJunk.filter(it => it.kind === "custom"); }
    else if (filter.startsWith("cat:")) {
      const ci = Number(filter.slice(4));
      mainList = nearMain.filter(it => it.kind === "preset" && it.data.category === ci);
      junkList = nearJunk.filter(it => it.kind === "preset" && it.data.category === ci);
    }

    const tableHead = '<thead><tr><th colspan="4">%T%</th></tr><tr><th style="width:7em">类型</th><th class="left">项目</th><th style="width:11em">刷新时间</th><th style="width:11em">计时</th></tr></thead>';
    const mainTable = mainList.length ? '<div class="v2-table-wrap"><table class="v2-table tm-table">' + tableHead.replace("%T%", "重要物品计时") +
      "<tbody>" + mainList.map(it => nearRow(it, now)).join("") + "</tbody></table></div>" : "";
    const junkTable = junkList.length ? '<div class="v2-table-wrap"><table class="v2-table tm-table">' + tableHead.replace("%T%", "杂物类计时") +
      "<tbody>" + junkList.map(it => nearRow(it, now)).join("") + "</tbody></table></div>" : "";
    const body = (mainList.length || junkList.length)
      ? mainTable + junkTable
      : '<div class="tm-empty">暂无一天内会刷新的项目</div>';
    return '<div class="tm-panel"><div class="tm-subtabs">' + btns + "</div>" + body + "</div>";
  }

  function allInner(now) {
    const D = window.TIMER_DATA || {};
    const presets = presetItems();
    const fixed = fixedItems();
    let allTab = State.allTab;
    if (allTab !== "fixed" && !(D.categories || []).some(c => String(c.i) === String(allTab))) allTab = "fixed";
    State.allTab = allTab;
    const tabsHtml = '<button class="v2-btn small ' + (allTab === "fixed" ? "primary" : "") + '" data-tm-alltab="fixed">固定周期</button>' +
      (D.categories || []).map(c => '<button class="v2-btn small ' + (String(allTab) === String(c.i) ? "primary" : "") + '" data-tm-alltab="' + c.i + '">' + esc(c.name) + "</button>").join("");
    let tableHtml;
    if (allTab === "fixed") {
      tableHtml = '<div class="v2-table-wrap"><table class="v2-table tm-table"><thead>' +
        '<tr><th colspan="3">固定周期</th></tr>' +
        '<tr><th class="left">项目</th><th style="width:11em">刷新时间</th><th style="width:11em">计时</th></tr></thead>' +
        "<tbody>" + fixed.map(it => presetRow(it, now, false)).join("") + "</tbody></table></div>";
    } else {
      const ci = Number(allTab);
      const cat = (D.categories || []).find(c => c.i === ci) || { name: "" };
      let list = presets.filter(it => it.data.category === ci);
      if (State.hideHidden) list = list.filter(it => !isHidden(it.id));
      tableHtml = '<div class="v2-table-wrap"><table class="v2-table tm-table"><thead>' +
        '<tr><th colspan="3">' + esc(cat.name) + "</th></tr>" +
        '<tr><th class="left">项目</th><th style="width:11em">刷新时间</th><th style="width:11em">计时</th></tr></thead>' +
        "<tbody>" + (list.length ? list.map(it => presetRow(it, now, true)).join("") : '<tr class="noresult"><td colspan="3">没有项目</td></tr>') + "</tbody></table></div>";
    }
    return '<div class="tm-panel"><div class="tm-subtabs" style="justify-content:space-between"><div class="tm-subtabs">' + tabsHtml +
      '</div><label class="v2-check"><input type="checkbox" id="tm-hidehidden" ' + (State.hideHidden ? "checked" : "") + ">不显示隐藏</label></div>" + tableHtml + "</div>";
  }

  function customInner(now) {
    let list = store.customs.map(customItem);
    if (State.hideHidden) list = list.filter(it => !isHidden(it.id));
    const rows = list.map(it => {
      const hidden = isHidden(it.id);
      return `<tr data-tm-open="${esc(it.id)}" data-custom-id="${esc(it.id)}" draggable="true">
        <td class="tm-drag-handle" title="拖动排序">⋮⋮</td>
        <td class="left"><div class="tm-title-cell"><div class="${hidden ? "tm-near-hidden" : ""}">${esc((hidden ? "【隐藏】" : "") + itemTitle(it))}</div>
          <div class="tm-row-btns">
            <button class="v2-btn small tm-quick" data-tm-quick="${esc(it.id)}">快速记录</button>
            <button class="v2-btn small" data-tm-edit="${esc(it.id)}">编辑</button>
            <button class="v2-btn small" data-tm-copy="${esc(it.id)}">复制</button>
            <button class="v2-btn small danger" data-tm-del="${esc(it.id)}">删除</button>
          </div></div></td>
        <td>${esc(refreshText(it))}</td>
        <td>${remainCell(it, now)}</td>
      </tr>`;
    }).join("");
    return '<div class="tm-panel"><div class="tm-subtabs" style="justify-content:space-between">' +
      '<button class="v2-btn primary" id="tm-add">+ 新增自定义项</button>' +
      '<label class="v2-check"><input type="checkbox" id="tm-hidehidden" ' + (State.hideHidden ? "checked" : "") + ">不显示隐藏</label></div>" +
      (list.length
        ? '<div class="v2-table-wrap"><table class="v2-table tm-table" id="tm-custom-table"><thead><tr><th colspan="4">自定义项目</th></tr>' +
          '<tr><th style="width:2.4em">#</th><th class="left">项目</th><th style="width:11em">刷新时间</th><th style="width:11em">计时</th></tr></thead><tbody>' + rows + "</tbody></table></div>"
        : '<div class="tm-empty">暂无自定义项，点击上方按钮添加</div>') +
      "</div>";
  }

  function renderTimer() {
    const root = document.getElementById("view-timer");
    if (!root) return;
    loadStore();
    if (!window.TIMER_DATA) { root.innerHTML = '<div class="v2-loading">计时器数据未加载</div>'; return; }
    collectItems();
    const now = Date.now();
    let inner = "";
    if (State.tab === "Near") inner = nearInner(now);
    else if (State.tab === "All") inner = allInner(now);
    else inner = customInner(now);
    root.innerHTML = shell(inner);
    bindTimer(root);
  }

  /* ---------- 绑定事件 ---------- */
  function bindTimer(root) {
    // 顶部 tab
    root.querySelectorAll("[data-tm-tab]").forEach(btn => btn.addEventListener("click", () => {
      State.tab = btn.dataset.tmTab;
      renderTimer();
    }));
    const exp = root.querySelector("#tm-export"); if (exp) exp.addEventListener("click", openExportModal);
    const imp = root.querySelector("#tm-import"); if (imp) imp.addEventListener("click", openImportModal);

    // 行内快速记录
    root.querySelectorAll("[data-tm-quick]").forEach(btn => btn.addEventListener("click", e => {
      e.stopPropagation();
      addNewRecordTime(btn.dataset.tmQuick);
      renderTimer();
    }));
    // 打开详情
    root.querySelectorAll("tr[data-tm-open]").forEach(tr => tr.addEventListener("click", () => {
      const it = currentItems[tr.dataset.tmOpen];
      if (it) openItemModal(it);
    }));

    // 临期分类筛选
    root.querySelectorAll("[data-tm-nearfilter]").forEach(btn => btn.addEventListener("click", () => {
      State.nearFilter = btn.dataset.tmNearfilter;
      renderTimer();
    }));
    // 预设切换
    root.querySelectorAll("[data-tm-alltab]").forEach(btn => btn.addEventListener("click", () => {
      State.allTab = btn.dataset.tmAlltab;
      store.settings.activeAllTab = State.allTab;
      saveSettings();
      renderTimer();
    }));
    const hh = root.querySelector("#tm-hidehidden");
    if (hh) hh.addEventListener("change", () => {
      State.hideHidden = hh.checked;
      store.settings.hideHiddenItems = State.hideHidden;
      saveSettings();
      renderTimer();
    });
    const add = root.querySelector("#tm-add"); if (add) add.addEventListener("click", () => openCustomEditor(null));
    root.querySelectorAll("[data-tm-edit]").forEach(btn => btn.addEventListener("click", e => {
      e.stopPropagation();
      const c = store.customs.find(x => x.id === btn.dataset.tmEdit);
      if (c) openCustomEditor(c);
    }));
    root.querySelectorAll("[data-tm-copy]").forEach(btn => btn.addEventListener("click", e => {
      e.stopPropagation();
      const c = store.customs.find(x => x.id === btn.dataset.tmCopy);
      if (!c) return;
      const copy = { ...c, id: c.id + "_copy_" + Date.now(), title: c.title + " (复制)" };
      store.customs.push(copy);
      saveCustoms();
      renderTimer();
    }));
    root.querySelectorAll("[data-tm-del]").forEach(btn => btn.addEventListener("click", e => {
      e.stopPropagation();
      const c = store.customs.find(x => x.id === btn.dataset.tmDel);
      if (!c) return;
      if (!window.confirm('确定要删除 "' + c.title + '" 吗？')) return;
      store.customs = store.customs.filter(x => x.id !== c.id);
      saveCustoms();
      renderTimer();
    }));
    // 自定义拖动排序
    let dragId = null;
    root.querySelectorAll("#tm-custom-table tbody tr").forEach(tr => {
      tr.addEventListener("dragstart", e => {
        dragId = tr.dataset.customId;
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); }
        tr.classList.add("dragging");
      });
      tr.addEventListener("dragend", () => { dragId = null; tr.classList.remove("dragging"); root.querySelectorAll("#tm-custom-table tr.drop-hover").forEach(x => x.classList.remove("drop-hover")); });
      tr.addEventListener("dragover", e => { e.preventDefault(); tr.classList.add("drop-hover"); });
      tr.addEventListener("dragleave", () => tr.classList.remove("drop-hover"));
      tr.addEventListener("drop", e => {
        e.preventDefault();
        tr.classList.remove("drop-hover");
        const targetId = tr.dataset.customId;
        if (!dragId || dragId === targetId) return;
        const from = store.customs.findIndex(c => c.id === dragId);
        const to = store.customs.findIndex(c => c.id === targetId);
        if (from === -1 || to === -1) return;
        const [moved] = store.customs.splice(from, 1);
        store.customs.splice(to, 0, moved);
        saveCustoms();
        renderTimer();
      });
    });
  }

  /* ---------- 自定义项编辑 ---------- */
  function openCustomEditor(existing) {
    const isEdit = !!existing;
    const v = existing ? { ...existing } : { id: "", title: "", description: "", refreshType: "自定义", refreshHours: 24, isJunk: false };
    const opts = ["自定义", "每周六", "每周日", "双周六", "双周日", "每月"];
    const html = `<div class="v2-modal-head"><div><div class="v2-modal-title">${isEdit ? "编辑自定义项" : "新增自定义项"}</div></div><button class="v2-modal-close">关闭</button></div>
      <div class="v2-modal-body">
        <div class="tm-form-row"><label>ID</label><input class="tm-input w-full" id="tm-cf-id" placeholder="唯一标识" value="${esc(v.id)}" ${isEdit ? "disabled" : ""}></div>
        <div class="tm-form-row"><label>标题</label><input class="tm-input w-full" id="tm-cf-title" placeholder="显示名称" value="${esc(v.title)}"></div>
        <div class="tm-form-row"><label>描述</label><textarea class="tm-input w-full" id="tm-cf-desc" rows="3" placeholder="可选描述">${esc(v.description)}</textarea></div>
        <div class="tm-form-row"><label>刷新类型</label><select class="tm-select w-full" id="tm-cf-type">${opts.map(o => `<option value="${o}"${o === v.refreshType ? " selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="tm-form-row" id="tm-cf-hours-row"${v.refreshType === "自定义" ? "" : " hidden"}><label>刷新小时数</label>
          <input class="tm-input w-full" id="tm-cf-hours" type="number" min="1" placeholder="如 72 表示72小时" value="${esc(v.refreshHours)}">
          <div class="tm-subtabs" style="margin-top:6px"><button class="v2-btn small" data-hours="24">24小时</button><button class="v2-btn small" data-hours="168">7天</button><button class="v2-btn small" data-hours="600">25天</button></div>
        </div>
        <div class="tm-form-row"><label class="v2-check"><input type="checkbox" id="tm-cf-junk" ${v.isJunk ? "checked" : ""}>标记为杂物</label></div>
        <div class="tm-msg" id="tm-cf-msg"></div>
        <div class="tm-io-btns"><button class="v2-btn" id="tm-cf-cancel">取消</button><button class="v2-btn primary" id="tm-cf-save">保存</button></div>
      </div>`;
    openModal(html);
    const modal = document.getElementById("tm-modal-overlay");
    const q = s => modal.querySelector(s);
    const typeSel = q("#tm-cf-type");
    typeSel.addEventListener("change", () => { q("#tm-cf-hours-row").hidden = typeSel.value !== "自定义"; });
    modal.querySelectorAll("[data-hours]").forEach(b => b.addEventListener("click", () => { q("#tm-cf-hours").value = b.dataset.hours; }));
    q("#tm-cf-cancel").addEventListener("click", closeModal);
    q("#tm-cf-save").addEventListener("click", () => {
      const id = q("#tm-cf-id").value.trim();
      const title = q("#tm-cf-title").value.trim();
      const description = q("#tm-cf-desc").value.trim();
      const refreshType = typeSel.value;
      const refreshHours = Number(q("#tm-cf-hours").value) || 0;
      const isJunk = q("#tm-cf-junk").checked;
      const msg = q("#tm-cf-msg");
      if (!id) { msg.textContent = "ID 不能为空"; return; }
      if (!title) { msg.textContent = "标题不能为空"; return; }
      if (refreshType === "自定义" && !(refreshHours > 0)) { msg.textContent = "刷新小时数必须大于0"; return; }
      if (!isEdit && store.customs.some(c => c.id === id)) { msg.textContent = "ID 已存在"; return; }
      const obj = { id, title, description, refreshType, refreshHours: refreshType === "自定义" ? refreshHours : 0, isJunk };
      if (isEdit) {
        const ix = store.customs.findIndex(c => c.id === existing.id);
        if (ix >= 0) store.customs[ix] = obj;
      } else store.customs.push(obj);
      saveCustoms();
      closeModal();
      State.tab = "Custom";
      renderTimer();
    });
  }

  /* ---------- 详情弹窗 ---------- */
  function openItemModal(it) {
    if (!it) return;
    const now = Date.now();
    const recs = getHistory(it.id);
    const last = recs.length ? recs[recs.length - 1] : 0;
    const lt = getLastCheck(it.id);
    const canCheck = it.kind !== "fixed";
    const canHide = it.kind !== "fixed";
    const desc = renderDesc(it.data.description || "");
    const links = (it.data.links || []).map(l => '<div><a href="' + esc(l.url) + '" target="_blank" rel="noreferrer">' + esc(l.text || l.url) + "</a></div>").join("");
    const img = (it.kind === "preset" && it.data.image)
      ? '<div class="detail-section"><h2>位置图</h2><div class="tm-modal-img"><img src="img/drop/' + esc(it.data.image) + '" alt="' + esc(itemTitle(it)) + '"></div></div>'
      : "";
    const html = `<div class="v2-modal-head">
        <div><div class="v2-modal-title">${esc(itemTitle(it))}</div><div class="v2-modal-sub">${esc(typeText(it))}${it.data.id ? " · " + esc(it.data.id) : ""}</div></div>
        <button class="v2-modal-close">关闭</button>
      </div>
      <div class="v2-modal-body">
        <div class="detail-section">
          <table class="v2-kv">
            <tr><th>刷新时间</th><td><div class="tm-title-cell"><div>${esc(refreshText(it))}</div>${recs.length ? '<button class="v2-btn small" id="tm-btn-history">历史</button>' : ""}</div></td></tr>
            <tr><th>最新记录</th><td><div class="tm-title-cell"><div>${last ? esc(fmtTs(last)) : "-"}</div><button class="v2-btn small" id="tm-btn-rec">记录</button></div>
              <div class="tm-inline-rec" id="tm-rec-box" hidden>
                <input type="datetime-local" class="tm-input" id="tm-rec-time" value="${tsToInput(last || now)}">
                <button class="v2-btn small primary" id="tm-rec-set">修改</button>
                <button class="v2-btn small" id="tm-rec-now">以当前时间记录</button>
              </div>
            </td></tr>
            <tr><th>计时</th><td><div class="tm-title-cell"><div class="tm-remain" data-tid="${esc(it.id)}">${esc(remainText(it, now))}</div>${canHide ? '<button class="v2-btn small" id="tm-btn-hide">' + (isHidden(it.id) ? "显示" : "隐藏") + "</button>" : ""}</div></td></tr>
            ${canCheck ? '<tr><th>最后检查于</th><td><div class="tm-title-cell"><div>' + (lt ? esc(fmtTs(lt)) : "-") + '</div>' + (last ? '<button class="v2-btn small" id="tm-btn-check">更新</button>' : "") + "</div></td></tr>" : ""}
          </table>
        </div>
        <div class="detail-section">
          <h2>说明</h2>
          <div class="tm-desc">${desc || "—"}</div>
          ${links ? '<div class="tm-links">' + links + "</div>" : ""}
        </div>
        ${img}
      </div>`;
    openModal(html);
    const modal = document.getElementById("tm-modal-overlay");
    if (!modal) return;
    const q = s => modal.querySelector(s);
    const histBtn = q("#tm-btn-history");
    if (histBtn) histBtn.addEventListener("click", () => openHistoryModal(it));
    q("#tm-btn-rec").addEventListener("click", () => { const box = q("#tm-rec-box"); box.hidden = !box.hidden; });
    q("#tm-rec-set").addEventListener("click", () => {
      const ts = inputToTs(q("#tm-rec-time").value);
      if (ts == null) { window.alert("时间格式不正确"); return; }
      updateLastRecord(it.id, ts);
      renderTimer();
      openItemModal(it);
    });
    q("#tm-rec-now").addEventListener("click", () => { addNewRecordTime(it.id); renderTimer(); openItemModal(it); });
    const hideBtn = q("#tm-btn-hide");
    if (hideBtn) hideBtn.addEventListener("click", () => { toggleHidden(it.id); renderTimer(); openItemModal(it); });
    const checkBtn = q("#tm-btn-check");
    if (checkBtn) checkBtn.addEventListener("click", () => { updateLastCheck(it.id, Date.now()); openItemModal(it); });
  }

  function openHistoryModal(it) {
    const recs = getHistory(it.id);
    const rows = [];
    for (let i = recs.length - 1; i >= 0; i--) {
      const ts = recs[i];
      const prev = i > 0 ? recs[i - 1] : 0;
      const interval = prev ? fmtDur(ts - prev) : "-";
      const num = recs.length - i;
      rows.push('<tr><td class="tm-center"><span class="v2-clickable" data-hist-idx="' + i + '" title="点击删除该条记录">' + num + "</span></td><td>" + esc(fmtTs(ts)) + "</td><td>" + esc(interval) + "</td></tr>");
    }
    const html = `<div class="v2-modal-head"><div><div class="v2-modal-title">${esc(itemTitle(it))} · 历史记录</div><div class="v2-modal-sub">共 ${recs.length} 条</div></div><button class="v2-modal-close">关闭</button></div>
      <div class="v2-modal-body">
        <div class="detail-section">
          ${recs.length ? '<table class="v2-table tm-table"><thead><tr><th style="width:3em">#</th><th>时间</th><th>间隔</th></tr></thead><tbody>' + rows.join("") + "</tbody></table>" : '<div class="tm-empty">暂无记录</div>'}
        </div>
        <div class="tm-hist-row">
          <button class="v2-btn small" id="tm-hist-back">返回</button>
          ${recs.length ? '<button class="v2-btn small danger" id="tm-hist-clear">清除所有记录</button>' : ""}
        </div>
        <div class="tm-hint">最多存储 100 条记录，点击序号可以删除</div>
      </div>`;
    openModal(html);
    const modal = document.getElementById("tm-modal-overlay");
    if (!modal) return;
    modal.querySelector("#tm-hist-back").addEventListener("click", () => openItemModal(it));
    modal.querySelectorAll("[data-hist-idx]").forEach(el => el.addEventListener("click", () => {
      const idx = Number(el.dataset.histIdx);
      if (!window.confirm("确定要删除 " + fmtTs(recs[idx]) + " 的记录吗？")) return;
      removeRecordAt(it.id, idx);
      renderTimer();
      openHistoryModal(it);
    }));
    const clr = modal.querySelector("#tm-hist-clear");
    if (clr) clr.addEventListener("click", () => {
      if (!window.confirm("确定要清除所有记录吗？")) return;
      clearRecord(it.id);
      renderTimer();
      openHistoryModal(it);
    });
  }

  /* ---------- 导出 / 导入 ---------- */
  function openExportModal() {
    const data = JSON.stringify({ dropRecords: store.records, customConfigs: store.customs }, null, 2);
    const html = `<div class="v2-modal-head"><div><div class="v2-modal-title">导出数据</div><div class="v2-modal-sub">包含计时记录与自定义项目</div></div><button class="v2-modal-close">关闭</button></div>
      <div class="v2-modal-body">
        <textarea class="tm-textarea" id="tm-io-text" readonly>${esc(data)}</textarea>
        <div class="tm-msg" id="tm-io-msg"></div>
        <div class="tm-io-btns"><button class="v2-btn primary" id="tm-io-copy">复制</button></div>
      </div>`;
    openModal(html);
    const modal = document.getElementById("tm-modal-overlay");
    if (!modal) return;
    const msg = modal.querySelector("#tm-io-msg");
    modal.querySelector("#tm-io-copy").addEventListener("click", async () => {
      const ta = modal.querySelector("#tm-io-text");
      try {
        await navigator.clipboard.writeText(ta.value);
        msg.style.color = "#4ade80"; msg.textContent = "复制成功";
      } catch (e) {
        ta.select();
        try { document.execCommand("copy"); msg.style.color = "#4ade80"; msg.textContent = "复制成功"; }
        catch (e2) { msg.style.color = "#f87171"; msg.textContent = "复制失败，请手动复制"; }
      }
    });
  }

  function openImportModal() {
    const html = `<div class="v2-modal-head"><div><div class="v2-modal-title">导入数据</div><div class="v2-modal-sub">粘贴导出的 JSON 文本</div></div><button class="v2-modal-close">关闭</button></div>
      <div class="v2-modal-body">
        <textarea class="tm-textarea" id="tm-io-text" placeholder="请输入导入的文本"></textarea>
        <div class="tm-msg" id="tm-io-msg"></div>
        <div class="tm-io-btns">
          <button class="v2-btn primary" data-mode="cover" title="使用新数据完全覆盖旧数据，会使旧数据丢失">覆盖</button>
          <button class="v2-btn primary" data-mode="old" title="合并新数据和旧数据，同时存在的数据会保留旧数据">旧数据优先</button>
          <button class="v2-btn primary" data-mode="new" title="合并新数据和旧数据，同时存在的数据会保留新数据">新数据优先</button>
        </div>
      </div>`;
    openModal(html);
    const modal = document.getElementById("tm-modal-overlay");
    if (!modal) return;
    const msg = modal.querySelector("#tm-io-msg");
    modal.querySelectorAll("[data-mode]").forEach(btn => btn.addEventListener("click", () => {
      msg.textContent = "";
      let parsed;
      try { parsed = JSON.parse(modal.querySelector("#tm-io-text").value); } catch (e) { msg.textContent = "导入数据格式错误"; return; }
      const isObj = parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.dropRecords !== undefined && parsed.customConfigs !== undefined;
      const isArr = Array.isArray(parsed);
      if (!isObj && !isArr) { msg.textContent = "导入数据格式错误"; return; }
      const rawRecs = isObj ? parsed.dropRecords : parsed;
      const rawCustoms = isObj ? parsed.customConfigs : [];
      if (!Array.isArray(rawRecs) || !Array.isArray(rawCustoms)) { msg.textContent = "导入数据格式错误"; return; }
      const newRecs = [];
      for (const r of rawRecs) {
        if (!r || typeof r.id !== "string" || !Array.isArray(r.r)) { msg.textContent = "导入数据格式错误"; return; }
        if (r.r.some(t => typeof t !== "number")) { msg.textContent = "导入数据格式错误"; return; }
        const nr = { id: r.id, r: r.r.slice(), c: true };
        if (r.h) nr.h = true;
        if (typeof r.lt === "number") nr.lt = r.lt;
        newRecs.push(nr);
      }
      const newCustoms = [];
      for (const c of rawCustoms) {
        if (!c || typeof c.id !== "string" || typeof c.title !== "string" || !c.refreshType) { msg.textContent = "导入数据格式错误"; return; }
        newCustoms.push({ id: c.id, title: c.title, description: c.description || "", refreshType: c.refreshType, refreshHours: c.refreshHours || 0, isJunk: !!c.isJunk });
      }
      if (!newRecs.length && !newCustoms.length) { msg.textContent = "没有有效数据"; return; }
      const mode = btn.dataset.mode;
      if (newRecs.length) {
        if (mode === "cover") store.records = newRecs;
        else {
          for (const nr of newRecs) {
            const existing = store.records.find(x => x.id === nr.id);
            if (mode === "old") { if (!existing) store.records.push(nr); }
            else if (existing) { existing.r = nr.r; if (nr.h) existing.h = true; else delete existing.h; if (nr.lt !== undefined) existing.lt = nr.lt; else delete existing.lt; }
            else store.records.push(nr);
          }
        }
      }
      if (newCustoms.length) {
        if (mode === "cover") store.customs = newCustoms;
        else {
          for (const nc of newCustoms) {
            const ix = store.customs.findIndex(x => x.id === nc.id);
            if (mode === "old") { if (ix === -1) store.customs.push(nc); }
            else if (ix !== -1) store.customs[ix] = nc; else store.customs.push(nc);
          }
        }
      }
      saveRecords(); saveCustoms();
      closeModal();
      renderTimer();
      window.alert("导入成功");
    }));
  }

  /* ---------- 每秒更新倒计时 ---------- */
  setInterval(() => {
    const view = document.getElementById("view-timer");
    if (!view || view.hidden) return;
    const now = Date.now();
    const upd = container => {
      container.querySelectorAll(".tm-remain[data-tid]").forEach(el => {
        const it = currentItems[el.dataset.tid];
        if (it) el.textContent = remainText(it, now);
      });
      container.querySelectorAll(".tm-check[data-tid]").forEach(el => {
        const it = currentItems[el.dataset.tid];
        if (it) el.innerHTML = checkSuffix(it, now);
      });
    };
    upd(view);
    const m = document.getElementById("tm-modal-overlay");
    if (m) upd(m);
  }, 1000);

  window.__timerShow = function () { renderTimer(); };
})();
