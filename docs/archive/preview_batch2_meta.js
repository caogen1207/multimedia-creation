/* ============================================================
 * 预览增强 · 批次2（图片预览）
 *   1) #imgInfo 显示当前预览图的真实信息（尺寸/步数/CFG/种子/用时/生成时间）
 *   2) #imgBadge 只在真有生成图且有真实种子时显示
 *   3) #imgMock 棋盘格底（透明 PNG 的透明区域可见棋盘格）
 *   4) 无图时显示居中的空状态提示
 *
 * 形态：单个经典脚本 IIFE（非 module），只暴露 window.PreviewMeta 供调试。
 * 插入位置：ui/studio.html 的 </script> 之前。
 * 依赖（均已存在于 studio.html 主脚本）：
 *   - window.showImage / window.renderThumbStrip / window.recalc / window.loadImgBlobUrl
 *   - window.api('studio-assets?kind=image') → { items: [{ name, meta }] }
 *   - window.currentSize()（空状态展示当前参数，可缺省）
 *   - DOM：#imgMock #imgInfo #imgBadge #imgSteps #imgCfg
 * 不下载大图，元数据只走资产库 JSON 列表接口；接口失败时自动降级。
 * ============================================================ */
(function () {
  'use strict';

  /* 防重复安装（同一页面粘贴两次也安全） */
  if (window.PreviewMeta && window.PreviewMeta.__pv2) return;

  var DOC = document;
  var STYLE_ID = 'pv2-style';
  var CHECK_CLASS = 'pv2-checker';
  var EMPTY_CLASS = 'pv2-empty';
  var MAX_ELAPSED = 6 * 3600; /* 用时合理上限（秒），超出视为异常数据不显示 */

  /* ---------------- 状态 ---------------- */
  var jobStore = new Map();        /* jobId(String) -> job 快照 */
  var durStore = new Map();        /* jobId(String) -> 用时（秒） */
  var blobJobIds = new Map();      /* blob URL / 图片 URL -> jobId */
  var resolvedMeta = new Map();    /* jobId(String) -> 资产库侧车 meta */
  var metaRetry = new Set();       /* 已有一次延迟重查的 jobId */
  var activeJob = null;

  var assetList = null;            /* 资产库图片列表缓存 */
  var assetAt = 0;                 /* 列表抓取时间（ms） */
  var assetPromise = null;         /* 并发去重 */

  var lastInfoHtml = null;
  var boundHost = null, boundStage = null, boundInfo = null;
  var hostMO = null, stageMO = null, infoMO = null;

  /* ---------------- 基础工具 ---------------- */
  function getStage() { return DOC.getElementById('imgMock'); }
  function getInfo() { return DOC.getElementById('imgInfo'); }

  function hasVal(v) {
    return v !== undefined && v !== null && String(v).trim() !== '';
  }
  function pick() {
    for (var i = 0; i < arguments.length; i++) {
      if (hasVal(arguments[i])) return arguments[i];
    }
    return undefined;
  }
  function esc(v) {
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function normalizeId(id) { return id === undefined || id === null ? '' : String(id); }

  function toNumber(v) {
    if (!hasVal(v)) return NaN;
    var n = Number(v);
    return isFinite(n) ? n : NaN;
  }
  function toMs(v) {
    var n = toNumber(v);
    if (!isFinite(n) || n <= 0) return NaN;
    return n < 1e12 ? n * 1000 : n; /* 秒级时间戳自动换算成毫秒 */
  }
  function pickNum() {
    for (var i = 0; i < arguments.length; i++) {
      var n = toNumber(arguments[i]);
      if (isFinite(n) && n > 0) return n;
    }
    return null;
  }
  function baseName(p) {
    var s = String(p === undefined || p === null ? '' : p);
    var i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    return i >= 0 ? s.slice(i + 1) : s;
  }
  function fmtCfg(v) {
    var n = toNumber(v);
    if (isFinite(n)) {
      var s = n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
      return s || '0';
    }
    return String(v);
  }
  function parseDate(v) {
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
    if (typeof v === 'number') {
      var ms = toMs(v);
      return isFinite(ms) ? new Date(ms) : null;
    }
    var s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return null;
    var m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(s);
    if (m) {
      var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0);
      return isNaN(d.getTime()) ? null : d;
    }
    var d2 = new Date(s);
    return isNaN(d2.getTime()) ? null : d2;
  }

  /* ---------------- CSS 注入 ---------------- */
  function injectStyle() {
    if (DOC.getElementById(STYLE_ID)) return;
    var style = DOC.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '/* pv2：主预览区棋盘格底（透明 PNG 透明区域可见） */',
      '#imgMock.' + CHECK_CLASS + '{',
      '  background-color:#1b1b24;',
      '  background-image:',
      '    linear-gradient(45deg,#2b2b37 25%,transparent 25%,transparent 75%,#2b2b37 75%),',
      '    linear-gradient(45deg,#2b2b37 25%,transparent 25%,transparent 75%,#2b2b37 75%);',
      '  background-size:20px 20px;',
      '  background-position:0 0,10px 10px;',
      '}',
      /* 覆盖 showImage 里写在内联样式的 background:#000，让棋盘格透出来 */
      '#imgMock.' + CHECK_CLASS + ' > img{background:transparent !important;}',
      /* 空状态：居中、不拦截鼠标（缩放/平移/双击复位不受影响） */
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + '{',
      '  position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;',
      '  align-items:center;justify-content:center;gap:8px;padding:24px;',
      '  text-align:center;pointer-events:none;user-select:none;',
      '  background:rgba(9,9,13,.18);',
      '}',
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + '[hidden]{display:none !important;}',
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + ' .pv2-empty-ico{',
      '  width:46px;height:46px;border-radius:14px;display:grid;place-items:center;',
      '  color:rgba(255,255,255,.42);background:rgba(255,255,255,.05);',
      '  border:1px solid rgba(255,255,255,.09);margin-bottom:2px;',
      '}',
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + ' .pv2-empty-ico svg{display:block;}',
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + ' .pv2-empty-title{',
      '  font-size:13px;color:var(--text-2,#9a9aa8);letter-spacing:.02em;',
      '}',
      '#imgMock.' + CHECK_CLASS + ' > .' + EMPTY_CLASS + ' .pv2-empty-sub{',
      '  font-size:11px;color:var(--text-3,#5e5e6d);',
      '}',
      '/* 信息栏等待状态 */',
      '#imgInfo .pv2-idle{color:var(--text-3,#5e5e6d);}',
      '#imgInfo .pv2-idle::before{content:"";display:inline-block;width:6px;height:6px;',
      '  border-radius:50%;margin-right:6px;background:var(--text-3,#5e5e6d);',
      '  vertical-align:1px;opacity:.8;}'
    ].join('\n');
    (DOC.head || DOC.documentElement).appendChild(style);
  }

  /* ---------------- 空状态 ---------------- */
  function ensureEmpty(stage) {
    var el = stage.querySelector(':scope > .' + EMPTY_CLASS);
    if (el) return el;
    el = DOC.createElement('div');
    el.className = EMPTY_CLASS;
    el.id = 'pv2-empty';
    el.innerHTML =
      '<span class="pv2-empty-ico" aria-hidden="true">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="3" y="4" width="18" height="16" rx="3"/>' +
          '<circle cx="8.5" cy="9.5" r="1.5"/>' +
          '<path d="M21 15l-4.3-4.3a1 1 0 0 0-1.4 0L7 19"/>' +
        '</svg>' +
      '</span>' +
      '<span class="pv2-empty-title">生成图像后，结果会显示在这里</span>' +
      '<span class="pv2-empty-sub">透明 PNG 的透明区域会显示为棋盘格</span>';
    stage.appendChild(el);
    return el;
  }

  function bindImg(img) {
    if (!img) return;
    if (img.getAttribute('data-pv2-bound') === '1') return;
    img.setAttribute('data-pv2-bound', '1');
    var onLoad = function () {
      if (img.isConnected) {
        try { renderInfo(); } catch (e) { /* 忽略 */ }
      }
    };
    img.addEventListener('load', onLoad);
    img.addEventListener('error', onLoad);
    if (img.complete) setTimeout(onLoad, 0);
  }

  /* ---------------- job / 元数据 ---------------- */
  function rememberJob(job) {
    if (!job || typeof job !== 'object' || job.id === undefined || job.id === null) return;
    var id = normalizeId(job.id);
    var prev = jobStore.get(id) || {};
    var snap = {};
    var k;
    for (k in prev) if (Object.prototype.hasOwnProperty.call(prev, k)) snap[k] = prev[k];
    for (k in job) if (Object.prototype.hasOwnProperty.call(job, k)) snap[k] = job[k];
    jobStore.set(id, snap);
    captureTiming(snap);
  }

  function computeElapsed(job) {
    if (!job) return null;
    /* 1) job 自带耗时字段（秒 / 毫秒） */
    var explicit = pickNum(job.elapsed, job.duration, job.elapsed_seconds, job.duration_seconds, job.took);
    if (explicit !== null) return explicit;
    var ms = pickNum(job.elapsed_ms, job.duration_ms);
    if (ms !== null) return ms / 1000;
    /* 2) 起止时间戳 */
    var end = toMs(pick(job.at, job.finishedAt, job.completed_at, job.completedAt));
    if (!isFinite(end)) return null;
    var start = toMs(pick(job.started_at, job.created_at, job.createdAt));
    if (isFinite(start)) {
      var d1 = (end - start) / 1000;
      if (d1 > 0 && d1 < MAX_ELAPSED) return d1;
    }
    /* 3) 界面提交时刻（生图提交时写入 window.__imgStartMs） */
    var uiStart = toNumber(window.__imgStartMs);
    if (isFinite(uiStart) && uiStart > 0) {
      var d2 = (end - uiStart) / 1000;
      if (d2 > 0 && d2 < MAX_ELAPSED) return d2;
    }
    return null;
  }

  function captureTiming(job) {
    if (!job || job.id === undefined || job.id === null) return;
    var id = normalizeId(job.id);
    var sec = computeElapsed(job);
    if (sec !== null && isFinite(sec)) durStore.set(id, sec);
  }

  function formatGenTime(job, meta) {
    var d = null;
    if (meta && hasVal(meta.generatedAt)) d = parseDate(meta.generatedAt);
    if (!d && job) {
      var ms = toMs(pick(job.at, job.finishedAt, job.completed_at, job.completedAt));
      if (isFinite(ms)) d = new Date(ms);
    }
    if (!d || isNaN(d.getTime())) return '';
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
      pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ---------------- 资产库列表缓存（只请求 JSON 列表，不下载大图） ---------------- */
  function loadAssetList() {
    if (assetPromise) return assetPromise;
    assetPromise = (async function () {
      try {
        var res;
        if (typeof window.api === 'function') {
          res = await window.api('studio-assets?kind=image');
        } else {
          var r = await fetch('/api/qwen-studio/studio-assets?kind=image', { credentials: 'same-origin' });
          res = await r.json();
        }
        if (res && Array.isArray(res.items)) {
          assetList = res.items;
          assetAt = Date.now();
        }
      } catch (e) {
        /* 后端不可用时保留旧缓存 / 降级 */
      } finally {
        assetPromise = null;
      }
    })();
    return assetPromise;
  }

  function findItem(name) {
    if (!name || !Array.isArray(assetList)) return null;
    var want = String(name).toLowerCase();
    var i, it, n;
    for (i = 0; i < assetList.length; i++) {
      it = assetList[i];
      if (!it || it.pending) continue;
      n = String(it.name || '').toLowerCase();
      if (n === want) return it;
    }
    var stem = want.replace(/\.[^./\\]+$/, '');
    if (!stem) return null;
    for (i = 0; i < assetList.length; i++) {
      it = assetList[i];
      if (!it || it.pending) continue;
      n = String(it.name || '').toLowerCase();
      if (n.replace(/\.[^./\\]+$/, '') === stem) return it;
    }
    return null;
  }

  async function ensureMeta(job) {
    if (!job || typeof job !== 'object') return null;
    var id = normalizeId(job.id);
    var dest = job.dest ? baseName(job.dest) : '';
    if (!dest) return null;

    var hit = findItem(dest);
    var endMs = toMs(job.at);
    var needFetch = !assetList || !hit || (isFinite(endMs) && assetAt < endMs - 300);
    if (needFetch) {
      await loadAssetList();
      hit = findItem(dest);
    }
    if (hit && hit.meta && typeof hit.meta === 'object') {
      resolvedMeta.set(id, hit.meta);
      return hit.meta;
    }
    resolvedMeta.delete(id);

    /* 侧车可能比任务状态晚半拍落盘：对同一个 job 只做一次延迟重查 */
    if (!metaRetry.has(id)) {
      metaRetry.add(id);
      setTimeout(function () {
        var stage = getStage();
        if (!stage) return;
        var img = stage.querySelector(':scope > img');
        var jid = img ? jobIdFromImg(img) : '';
        if (jid && jid !== id) return;
        loadAssetList().then(function () {
          var h2 = findItem(dest);
          if (h2 && h2.meta && typeof h2.meta === 'object') {
            resolvedMeta.set(id, h2.meta);
            try { renderInfo(); } catch (e) {}
          }
        });
      }, 1500);
    }
    return null;
  }

  function metaForJob(job) {
    if (!job) return {};
    var id = job.id !== undefined && job.id !== null ? normalizeId(job.id) : '';
    if (id && resolvedMeta.has(id)) return resolvedMeta.get(id) || {};
    var dest = job.dest ? baseName(job.dest) : '';
    if (dest) {
      var hit = findItem(dest);
      if (hit && hit.meta && typeof hit.meta === 'object') return hit.meta;
    }
    return {};
  }

  /* ---------------- 图片 ↔ job 关联 ---------------- */
  function jobIdFromImg(img) {
    if (!img) return '';
    var srcRaw = img.getAttribute('src') || '';
    var srcAbs = img.src || '';
    var mapped = blobJobIds.get(srcRaw) || blobJobIds.get(srcAbs);
    if (mapped) return normalizeId(mapped);
    var re = /[?&]id=([^&#]+)/;
    var m = re.exec(srcRaw) || re.exec(srcAbs);
    if (m) {
      try { return normalizeId(decodeURIComponent(m[1])); } catch (e) { return normalizeId(m[1]); }
    }
    return normalizeId(img.getAttribute('data-pv2-job-id'));
  }

  function jobForImg(img) {
    if (!img) return null;
    var jid = jobIdFromImg(img);
    if (jid) img.setAttribute('data-pv2-job-id', jid);
    var job = jid ? jobStore.get(jid) : null;
    if (!job && activeJob && (!jid || normalizeId(activeJob.id) === jid)) job = activeJob;
    if (!job && jid) job = { id: jid };
    return job;
  }

  /* ---------------- 信息栏 / 徽标渲染 ---------------- */
  function writeInfo(html) {
    var el = getInfo();
    if (!el) return;
    if (el.innerHTML === html) { lastInfoHtml = el.innerHTML; return; }
    el.innerHTML = html;
    lastInfoHtml = el.innerHTML; /* 回读序列化结果，避免观察器误判循环 */
  }

  function setBadge(seed) {
    var stage = getStage();
    if (!stage) return;
    var badge = DOC.getElementById('imgBadge') || stage.querySelector('.badge');
    if (!badge) return;
    if (hasVal(seed)) {
      var text = '种子 ' + seed;
      if (badge.textContent !== text) badge.textContent = text;
      if (badge.style.display !== '') badge.style.display = '';
    } else {
      if (badge.textContent !== '') badge.textContent = '';
      if (badge.style.display !== 'none') badge.style.display = 'none';
    }
  }

  function idleHtml() {
    var parts = ['<span class="pv2-idle">等待生成</span>'];
    var w = 0, h = 0;
    try {
      if (typeof window.currentSize === 'function') {
        var size = window.currentSize();
        if (size && size.length >= 2) {
          w = Number(size[0]) || 0;
          h = Number(size[1]) || 0;
        }
      }
    } catch (e) {}
    if (w > 0 && h > 0) parts.push('<span>当前 <b>' + w + ' × ' + h + '</b></span>');
    try {
      var se = DOC.getElementById('imgSteps');
      if (se && hasVal(se.value)) parts.push('<span>步数 <b>' + esc(se.value) + '</b></span>');
    } catch (e) {}
    try {
      var ce = DOC.getElementById('imgCfg');
      if (ce && hasVal(ce.value) && isFinite(toNumber(ce.value))) {
        parts.push('<span>CFG <b>' + esc(fmtCfg(ce.value)) + '</b></span>');
      }
    } catch (e) {}
    return parts.join('');
  }

  function renderInfo() {
    var info = getInfo();
    if (!info) return;
    var stage = getStage();
    var img = stage ? stage.querySelector(':scope > img') : null;

    if (!img) {
      writeInfo(idleHtml());
      setBadge(null);
      return;
    }

    var job = jobForImg(img) || {};
    var meta = metaForJob(job);
    var jm = (job && job.meta && typeof job.meta === 'object') ? job.meta : {};

    /* 宽高优先取实际图片的 naturalWidth / naturalHeight */
    var w = Number(img.naturalWidth) || 0;
    var h = Number(img.naturalHeight) || 0;
    if (!w) w = toNumber(pick(job.width, jm.imgW, meta.imgW)) || 0;
    if (!h) h = toNumber(pick(job.height, jm.imgH, meta.imgH)) || 0;

    var steps = pick(job.steps, job.sampling_steps, job.total_steps, jm.imgSteps, meta.imgSteps);
    var cfg = pick(job.guidance, job.cfg, jm.imgCfg, meta.imgCfg);
    var seed = pick(job.seed, jm.imgSeed, meta.imgSeed);
    var jid = job.id !== undefined && job.id !== null ? normalizeId(job.id) : '';

    var dur = jid ? durStore.get(jid) : null;
    if (dur === undefined || dur === null) {
      dur = computeElapsed(job);
      if (dur !== null && jid) durStore.set(jid, dur);
    }

    var gen = formatGenTime(job, meta);

    var parts = [];
    if (w > 0 && h > 0) parts.push('<span><b>' + Math.round(w) + ' × ' + Math.round(h) + '</b></span>');
    if (hasVal(steps)) parts.push('<span>步数 <b>' + esc(String(steps).trim()) + '</b></span>');
    if (hasVal(cfg)) parts.push('<span>CFG <b>' + esc(fmtCfg(cfg)) + '</b></span>');
    if (hasVal(seed)) parts.push('<span>种子 <b>' + esc(String(seed).trim()) + '</b></span>');
    if (dur !== null && dur !== undefined && isFinite(dur)) {
      parts.push('<span>用时 <b>' + esc(dur.toFixed(1)) + '秒</b></span>');
    }
    if (gen) parts.push('<span>生成 <b>' + esc(gen) + '</b></span>');
    if (!parts.length) parts.push('<span><b>图像已生成</b></span>');

    writeInfo(parts.join(''));
    setBadge(hasVal(seed) ? String(seed).trim() : null);
  }

  /* ---------------- 舞台同步（空状态 / 棋盘格 / 信息栏） ---------------- */
  function syncStage() {
    var stage = getStage();
    if (!stage) return;
    if (stage.classList && !stage.classList.contains(CHECK_CLASS)) stage.classList.add(CHECK_CLASS);
    var img = stage.querySelector(':scope > img');
    var empty = ensureEmpty(stage);
    if (img) {
      if (empty) empty.hidden = true;
      /* 覆盖 showImage 写入的内联背景，透明 PNG 才能露出棋盘格 */
      if (img.style.background !== 'transparent') img.style.background = 'transparent';
      bindImg(img);
    } else if (empty) {
      empty.hidden = false;
    }
    renderInfo();
  }

  /* ---------------- 事件观察 ---------------- */
  function findHost() {
    var stage = getStage();
    if (stage && stage.parentElement) return stage.parentElement;
    return DOC.querySelector('#panel-image .stage-canvas');
  }

  function bindObservers() {
    var host = findHost();
    if (host && host !== boundHost) {
      if (hostMO) hostMO.disconnect();
      hostMO = new MutationObserver(function () {
        try { bindObservers(); syncStage(); } catch (e) {}
      });
      hostMO.observe(host, { childList: true });
      boundHost = host;
    }

    var stage = getStage();
    if (stage && stage !== boundStage) {
      if (stageMO) stageMO.disconnect();
      stageMO = new MutationObserver(function () {
        try { syncStage(); } catch (e) {}
      });
      stageMO.observe(stage, { childList: true, subtree: true, characterData: true });
      boundStage = stage;
    }

    var info = getInfo();
    if (info && info !== boundInfo) {
      if (infoMO) infoMO.disconnect();
      infoMO = new MutationObserver(function () {
        try {
          var el = getInfo();
          if (el && el.innerHTML !== lastInfoHtml) renderInfo();
        } catch (e) {}
      });
      infoMO.observe(info, { childList: true, subtree: true, characterData: true });
      boundInfo = info;
    }
  }

  /* ---------------- 包装现有全局函数 ---------------- */
  function wrapLoadBlob() {
    var orig = window.loadImgBlobUrl;
    if (typeof orig !== 'function' || orig.__pv2) return;
    var wrapped = function (url) {
      var ret = orig.apply(this, arguments);
      try {
        Promise.resolve(ret).then(function (u) {
          if (!u) return;
          var m = /[?&]id=([^&#]+)/.exec(String(url || ''));
          if (m) {
            var id;
            try { id = decodeURIComponent(m[1]); } catch (e) { id = m[1]; }
            blobJobIds.set(String(u), id);
          }
        }, function () {});
      } catch (e) {}
      return ret;
    };
    wrapped.__pv2 = true;
    window.loadImgBlobUrl = wrapped;
  }

  function afterShow(job) {
    var stage = getStage();
    if (!stage) return;
    var img = stage.querySelector(':scope > img');
    if (img) {
      var sid = jobIdFromImg(img);
      var targetId = sid || (job && job.id !== undefined && job.id !== null ? normalizeId(job.id) : '');
      if (targetId && img.getAttribute('data-pv2-job-id') !== targetId) {
        img.setAttribute('data-pv2-job-id', targetId);
      }
      if (img.style.background !== 'transparent') img.style.background = 'transparent';
      bindImg(img);
    }
    syncStage();
  }

  function wrapShowImage() {
    var orig = window.showImage;
    if (typeof orig !== 'function' || orig.__pv2) return;
    var wrapped = function (job) {
      try {
        if (job && typeof job === 'object') {
          rememberJob(job);
          if (job.id !== undefined && job.id !== null) {
            activeJob = jobStore.get(normalizeId(job.id)) || job;
          }
        }
      } catch (e) {}

      var ret;
      try {
        ret = orig.apply(this, arguments);
      } catch (err) {
        throw err;
      }

      return Promise.resolve(ret).then(function (v) {
        try { afterShow(job); } catch (e) {}
        var metaP;
        try { metaP = ensureMeta(job); } catch (e) { metaP = Promise.resolve(null); }
        return Promise.resolve(metaP).then(function () {
          try { renderInfo(); } catch (e) {}
          return v;
        }, function () { return v; });
      }, function (err) {
        throw err;
      });
    };
    wrapped.__pv2 = true;
    window.showImage = wrapped;
  }

  function wrapRenderThumbStrip() {
    var orig = window.renderThumbStrip;
    if (typeof orig !== 'function' || orig.__pv2) return;
    var wrapped = function (want, done) {
      try {
        if (done && typeof done.forEach === 'function' && typeof done.get === 'function') {
          done.forEach(function (j) {
            try { rememberJob(j); } catch (e) {}
          });
        }
      } catch (e) {}
      return orig.apply(this, arguments);
    };
    wrapped.__pv2 = true;
    window.renderThumbStrip = wrapped;
  }

  function wrapRecalc() {
    var orig = window.recalc;
    if (typeof orig !== 'function' || orig.__pv2) return;
    var wrapped = function () {
      var ret = orig.apply(this, arguments);
      try { syncStage(); } catch (e) {}
      return ret;
    };
    wrapped.__pv2 = true;
    window.recalc = wrapped;
  }

  /* ---------------- 初始化 ---------------- */
  injectStyle();
  wrapLoadBlob();
  wrapShowImage();
  wrapRenderThumbStrip();
  wrapRecalc();
  bindObservers();
  try { syncStage(); } catch (e) {}

  /* 事件冒泡到 document 之后同步一次：覆盖那些提前捕获了原始 recalc 的输入监听 */
  DOC.addEventListener('input', function () {
    try { syncStage(); } catch (e) {}
  }, false);
  DOC.addEventListener('change', function () {
    try { syncStage(); } catch (e) {}
  }, false);

  if (DOC.readyState === 'loading') {
    DOC.addEventListener('DOMContentLoaded', function () {
      try { bindObservers(); syncStage(); } catch (e) {}
    });
  }

  /* 调试入口（只暴露这一个全局） */
  window.PreviewMeta = {
    __pv2: true,
    update: function () {
      try { syncStage(); } catch (e) {}
      return true;
    },
    refresh: function () {
      resolvedMeta.clear();
      return loadAssetList().then(function () {
        try { renderInfo(); } catch (e) {}
        return assetList;
      });
    },
    get currentJob() {
      var stage = getStage();
      var img = stage ? stage.querySelector(':scope > img') : null;
      return img ? jobForImg(img) : null;
    }
  };
})();
