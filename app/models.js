/* 3D 模型查看器（自由视角浏览 GLB 模型） */
(function () {
  "use strict";

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  function D() {
    return window.MODEL_DATA || { models: [], categories: [], attribution: {} };
  }

  const state = {
    initialized: false,
    view: "list", // list | detail
    cat: "all",
    query: "",
    currentId: null,
    viewer: null,
    listScrollY: 0,
  };

  const fmtSize = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(0) + " KB");
  const fmtNum = n => Number(n || 0).toLocaleString("en-US");

  function catLabel(id) {
    const c = (D().categories || []).find(x => x.id === id);
    return c ? c.label : id;
  }

  function attributionHtml() {
    const a = D().attribution || {};
    const lic = esc(a.licenseUrl || "http://creativecommons.org/licenses/by/4.0/");
    const author = esc(a.author || "fiststate");
    const ex = (a.examples && a.examples.length) ? a.examples : [
      { title: "Tessa - Wizardry Variants Daphne", url: "https://skfb.ly/pH7X7" },
    ];
    const exZh = ex.map(e => `“${esc(e.title)}”（<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.url)}</a>）`).join("、");
    const exEn = ex.map(e => `“${esc(e.title)}”`).join(", ");
    return `<section class="model-attribution" id="model-attribution">
      <div class="ma-title">模型来源与署名</div>
      <p class="ma-en">The 3D models on this page are works by Sketchfab creator <strong>${author}</strong> (e.g. ${exEn}), licensed under
        <a href="${lic}" target="_blank" rel="noopener noreferrer">Creative Commons Attribution</a>
        (<a href="${lic}" target="_blank" rel="noopener noreferrer">${lic}</a>).
      </p>
      <p class="ma-zh">本页 3D 模型来自 Sketchfab 创作者 <strong>${author}</strong> 的系列作品（例如 ${exZh} 等），依 <a href="${lic}" target="_blank" rel="noopener noreferrer">Creative Commons Attribution 4.0（CC BY 4.0）</a> 许可使用。模型版权归原作者所有，本应用仅作非官方离线图鉴展示。</p>
    </section>`;
  }

  /* ---------- 列表 ---------- */
  function filteredModels() {
    const d = D();
    const q = state.query.trim().toLowerCase();
    return (d.models || []).filter(m => {
      if (state.cat !== "all" && m.category !== state.cat) return false;
      if (!q) return true;
      const label = catLabel(m.category);
      return (m.name + " " + m.sub + " " + m.id + " " + label + " " + (m.note || "")).toLowerCase().includes(q);
    });
  }

  function cardHtml(m) {
    return `<button class="model-card" data-model-id="${esc(m.id)}" title="查看 ${esc(m.name)} 的 3D 模型">
      <div class="model-thumb"><img src="${esc(m.thumb)}" alt="${esc(m.name)}" loading="lazy" decoding="async"></div>
      <div class="model-card-body">
        <div class="model-card-name">${esc(m.name)}</div>
        <div class="model-card-sub">${esc(m.sub || "")}</div>
        <div class="model-card-meta">
          <span class="model-badge cat-${esc(m.category)}">${esc(catLabel(m.category))}</span>
          <span class="model-tris">${fmtNum(m.triangles)} 面</span>
        </div>
      </div>
    </button>`;
  }

  function renderList() {
    const root = $("#view-models");
    if (!root) return;
    const d = D();
    const models = d.models || [];
    const counts = { all: models.length };
    (d.categories || []).forEach(c => { counts[c.id] = models.filter(m => m.category === c.id).length; });
    const list = filteredModels();

    root.innerHTML = `<div class="models-header">
        <div>
          <h1>模型查看器</h1>
          <p class="muted">自由视角浏览游戏 3D 模型（任意旋转 / 缩放 / 平移）。按类别筛选：角色、NPC、敌人。</p>
        </div>
        <div class="models-total muted">共 ${models.length} 个模型</div>
      </div>
      <div class="models-toolbar">
        <div class="model-cats" id="model-cats">
          <button class="mcat${state.cat === "all" ? " active" : ""}" data-cat="all">全部 <span>${counts.all || 0}</span></button>
          ${(d.categories || []).map(c => `<button class="mcat cat-${esc(c.id)}${state.cat === c.id ? " active" : ""}" data-cat="${esc(c.id)}">${esc(c.label)} <span>${counts[c.id] || 0}</span></button>`).join("")}
        </div>
        <input id="model-search" class="filter-search models-search" placeholder="搜索模型名称（中文 / 英文）…" value="${esc(state.query)}">
      </div>
      <div id="model-grid" class="model-grid">
        ${list.length ? list.map(cardHtml).join("") : '<div class="model-empty muted">没有匹配的模型</div>'}
      </div>
      ${attributionHtml()}`;

    root.querySelectorAll(".mcat").forEach(btn => btn.addEventListener("click", () => {
      state.cat = btn.dataset.cat;
      renderList();
    }));
    const search = root.querySelector("#model-search");
    search.addEventListener("input", () => {
      state.query = search.value || "";
      renderGridOnly();
    });
    root.querySelectorAll(".model-card").forEach(btn => btn.addEventListener("click", () => openModel(btn.dataset.modelId)));
  }

  function renderGridOnly() {
    const grid = $("#model-grid");
    if (!grid) return;
    const list = filteredModels();
    grid.innerHTML = list.length ? list.map(cardHtml).join("") : '<div class="model-empty muted">没有匹配的模型</div>';
    grid.querySelectorAll(".model-card").forEach(btn => btn.addEventListener("click", () => openModel(btn.dataset.modelId)));
  }

  /* ---------- 详情查看器 ---------- */
  function disposeViewer() {
    if (state.viewer) {
      try { state.viewer.dispose(); } catch (e) { /* ignore */ }
      state.viewer = null;
    }
  }

  function openModel(id) {
    const m = (D().models || []).find(x => x.id === id);
    if (!m) return;
    state.listScrollY = window.scrollY || 0;
    state.view = "detail";
    state.currentId = id;
    renderDetail(m);
    window.scrollTo(0, 0);
  }

  function renderDetail(m) {
    const root = $("#view-models");
    if (!root) return;
    disposeViewer();

    root.innerHTML = `<div class="model-detail">
      <div class="model-detail-head">
        <button class="btn small" id="model-back">← 返回模型列表</button>
        <div class="model-detail-title">
          <div class="model-detail-name"><span class="model-badge cat-${esc(m.category)}">${esc(catLabel(m.category))}</span> <strong>${esc(m.name)}</strong> <span class="muted">${esc(m.sub || "")}</span></div>
          <div class="muted model-detail-note">${esc(m.note || "")}${m.note ? " · " : ""}来源：Sketchfab · fiststate · CC BY 4.0</div>
        </div>
      </div>
      <div class="model-stage-wrap" id="model-stage-wrap">
        <div class="model-stage" id="model-stage">
          <div class="mv-loading" id="mv-loading">
            <div class="mv-spinner"></div>
            <div class="mv-loading-text" id="mv-loading-text">正在加载模型…</div>
            <div class="mv-progress"><div class="mv-progress-bar" id="mv-progress-bar"></div></div>
          </div>
          <div class="mv-hint">左键拖动旋转 · 滚轮缩放 · 右键拖动平移 ｜ 手机：单指旋转 · 双指缩放 / 平移</div>
        </div>
        <div class="model-toolbar">
          <div class="mt-group">
            <button class="mv-btn" data-preset="iso">默认视角</button>
            <button class="mv-btn" data-preset="front">正面</button>
            <button class="mv-btn" data-preset="back">背面</button>
            <button class="mv-btn" data-preset="left">左侧</button>
            <button class="mv-btn" data-preset="right">右侧</button>
            <button class="mv-btn" data-preset="top">俯视</button>
          </div>
          <div class="mt-group">
            <button class="mv-btn" id="mv-wire">线框</button>
            <button class="mv-btn active" id="mv-grid">地面网格</button>
            <button class="mv-btn" id="mv-rotate">自动旋转</button>
            <button class="mv-btn" id="mv-reset">重置视角</button>
            <button class="mv-btn" id="mv-full">全屏</button>
            <button class="mv-btn" id="mv-shot">保存截图</button>
          </div>
        </div>
      </div>
      <div class="model-info" id="model-info">
        <div class="mi-item"><span class="mi-label">三角面</span><span>${fmtNum(m.triangles)}</span></div>
        <div class="mi-item"><span class="mi-label">网格数</span><span>${fmtNum(m.meshes)}</span></div>
        <div class="mi-item"><span class="mi-label">材质 / 贴图</span><span>${fmtNum(m.materials)} / ${fmtNum(m.textures)}</span></div>
        <div class="mi-item"><span class="mi-label">文件大小</span><span>${fmtSize(m.size)}</span></div>
        <div class="mi-item mi-file"><span class="mi-label">源文件</span><span>${esc((m.file || "").split("/").pop())}</span></div>
      </div>
      ${attributionHtml()}
    </div>`;

    root.querySelector("#model-back").addEventListener("click", () => {
      disposeViewer();
      state.view = "list";
      state.currentId = null;
      renderList();
      window.scrollTo(0, state.listScrollY || 0);
    });

    const stage = root.querySelector("#model-stage");
    const loading = root.querySelector("#mv-loading");
    const loadingText = root.querySelector("#mv-loading-text");
    const bar = root.querySelector("#mv-progress-bar");

    if (!window.WizModelViewer) {
      loading.innerHTML = '<div class="mv-error">3D 查看器组件未加载（model_bundle.js 缺失）</div>';
      return;
    }

    let viewer;
    try {
      viewer = new window.WizModelViewer.Viewer(stage, {
        isActive: () => !document.hidden && !$("#view-models").hidden && !!state.viewer,
        onProgress: evt => {
          if (evt && evt.total > 0) {
            const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
            bar.style.width = pct + "%";
            loadingText.textContent = "正在加载模型… " + pct + "%（" + fmtSize(evt.loaded) + " / " + fmtSize(evt.total) + "）";
          } else if (evt && evt.loaded) {
            bar.style.width = "60%";
            loadingText.textContent = "正在加载模型… " + fmtSize(evt.loaded);
          }
        },
      });
    } catch (e) {
      loading.innerHTML = '<div class="mv-error">当前环境不支持 WebGL 3D 渲染：' + esc(e && e.message ? e.message : String(e)) + "</div>";
      return;
    }
    state.viewer = viewer;

    // toolbar buttons
    root.querySelectorAll("[data-preset]").forEach(btn => btn.addEventListener("click", () => {
      viewer.setView(btn.dataset.preset);
    }));
    const wireBtn = root.querySelector("#mv-wire");
    wireBtn.addEventListener("click", () => {
      viewer.setWireframe(!viewer.wireframe);
      wireBtn.classList.toggle("active", viewer.wireframe);
    });
    const gridBtn = root.querySelector("#mv-grid");
    gridBtn.addEventListener("click", () => {
      viewer.setGrid(!viewer.grid);
      gridBtn.classList.toggle("active", viewer.grid);
    });
    const rotBtn = root.querySelector("#mv-rotate");
    rotBtn.addEventListener("click", () => {
      viewer.setAutoRotate(!viewer.autoRotate);
      rotBtn.classList.toggle("active", viewer.autoRotate);
    });
    root.querySelector("#mv-reset").addEventListener("click", () => viewer.resetView("iso"));

    const fullBtn = root.querySelector("#mv-full");
    const wrap = root.querySelector("#model-stage-wrap");
    if (!document.fullscreenEnabled || !wrap.requestFullscreen) {
      fullBtn.style.display = "none";
    } else {
      fullBtn.addEventListener("click", () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else wrap.requestFullscreen().catch(() => {});
      });
      document.addEventListener("fullscreenchange", function onFs() {
        if (!document.body.contains(wrap)) { document.removeEventListener("fullscreenchange", onFs); return; }
        fullBtn.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
      });
    }

    root.querySelector("#mv-shot").addEventListener("click", async () => {
      try {
        const blob = await viewer.screenshot();
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "wizmodel_" + m.id + ".png";
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      } catch (e) { /* ignore */ }
    });

    viewer.load(m.file, { size: m.size }).then(() => {
      loading.hidden = true;
      loading.style.display = "none";
    }).catch(err => {
      loading.innerHTML = '<div class="mv-error">模型加载失败：' + esc(err && err.message ? err.message : String(err)) + "</div>";
    });
  }

  /* ---------- 对外接口 ---------- */
  window.__modelsShow = function () {
    const root = $("#view-models");
    if (!root) return;
    if (!state.initialized) {
      state.initialized = true;
      renderList();
    } else if (state.view === "detail" && state.currentId) {
      const m = (D().models || []).find(x => x.id === state.currentId);
      if (m) {
        if (!state.viewer) renderDetail(m);
        else { state.viewer._resize(); state.viewer.start(); }
      } else renderList();
    } else {
      renderList();
    }
    if (state.viewer) state.viewer.start();
  };

  window.__modelsHide = function () {
    if (state.viewer) state.viewer.stop();
  };
})();
