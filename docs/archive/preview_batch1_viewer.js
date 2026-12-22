/* ============================================================
 * 批次1：图片预览增强（独立模块，由主 agent 合并进 ui/studio.html）
 * 功能：
 *   1) 给 .stage-toolbar 里的 ⤢ 按钮接「全屏预览大图」
 *   2) 给 .stage-toolbar 里的 ⤓ 按钮接「下载当前图片 PNG」
 *   3) 自建全屏查看器（滚轮以光标为中心缩放、拖动平移、双击切换
 *      适应窗口/原始比例、触屏拖动+双指缩放、键盘快捷键、复制图片）
 * 形态：经典脚本 IIFE，不污染全局；只暴露 window.PreviewViewer。
 * 依赖：现有 #panel-image .stage-toolbar、#imgMock 的直接子级 img、
 *       showToast()、CSS 变量（--panel/--panel-2/--panel-3/--border/
 *       --border-2/--text/--text-2/--text-3/--accent/--accent-soft）。
 * ============================================================ */
(function(){
  'use strict';

  // 防止重复合并时初始化两次
  if (window.PreviewViewer) return;
  if (document.getElementById('pv1-overlay')) return;

  var Z_INDEX = 9000; // 高于现有 #assetViewer 的 300

  /* ---------- 小提示：优先用现有的 showToast，缺失时用自己的兜底 ---------- */
  var fallbackToastTimer = null;
  function toast(msg){
    try {
      if (typeof window.showToast === 'function') { window.showToast(msg); return; }
    } catch (_) {}
    var el = document.getElementById('pv1-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pv1-toast';
      el.className = 'pv1-toast';
      el.hidden = true;
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(fallbackToastTimer);
    fallbackToastTimer = setTimeout(function(){ el.hidden = true; }, 2200);
  }

  /* ---------- 文件名工具 ---------- */
  function pad2(n){ return n < 10 ? '0' + n : '' + n; }
  function nowStamp(){
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate())
      + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }
  function safeName(s){
    return String(s == null ? '' : s).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
  }

  /* ---------- 记录当前 job id：包装 showImage，只记录 id，不改变原行为 ---------- */
  try {
    if (window.__pvCurrentImage == null) window.__pvCurrentImage = '';
    var origShowImage = window.showImage;
    if (typeof origShowImage === 'function' && !origShowImage.__pv1Wrapped) {
      var wrappedShowImage = function(job){
        try {
          if (job && job.id != null) window.__pvCurrentImage = String(job.id);
        } catch (_) {}
        return origShowImage.apply(this, arguments);
      };
      wrappedShowImage.__pv1Wrapped = true;
      window.showImage = wrappedShowImage;
    }
  } catch (_) {}

  function idFromUrl(u){
    try {
      var m = /[?&]id=([^&#]+)/.exec(String(u || ''));
      if (m) return decodeURIComponent(m[1]);
    } catch (_) {}
    return '';
  }
  function getStageImage(){
    var mock = document.getElementById('imgMock');
    if (!mock) return null;
    var im = null;
    try { im = mock.querySelector(':scope > img'); } catch (_) {}
    if (im) return im;
    var kids = mock.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i] && String(kids[i].tagName || '').toUpperCase() === 'IMG') return kids[i];
    }
    return null;
  }
  function getCurrentImageId(){
    try {
      var c = window.__pvCurrentImage;
      if (c != null) {
        if (typeof c === 'string' || typeof c === 'number') {
          var s = String(c).trim();
          if (s) return s;
        } else if (typeof c === 'object') {
          if (c.id != null && String(c.id).trim()) return String(c.id).trim();
          if (c.job && c.job.id != null && String(c.job.id).trim()) return String(c.job.id).trim();
          if (c.src) { var si = idFromUrl(c.src); if (si) return si; }
        }
      }
    } catch (_) {}
    var im = getStageImage();
    if (!im) return '';
    var fromUrl = idFromUrl(im.getAttribute('src') || im.src || '');
    if (fromUrl) return fromUrl;
    try {
      if (im.dataset) {
        if (im.dataset.jobId) return im.dataset.jobId;
        if (im.dataset.id) return im.dataset.id;
      }
    } catch (_) {}
    return '';
  }
  function stageImageSrc(){
    var im = getStageImage();
    if (!im) return '';
    return im.getAttribute('src') || im.src || '';
  }

  /* ---------- 图片转 PNG / 下载 / 复制 ---------- */
  function toPngBlob(blob){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function(){
        try {
          var c = document.createElement('canvas');
          c.width = im.naturalWidth;
          c.height = im.naturalHeight;
          var ctx = c.getContext('2d');
          ctx.drawImage(im, 0, 0);
          c.toBlob(function(b){
            URL.revokeObjectURL(url);
            if (b) resolve(b); else reject(new Error('PNG 转换失败'));
          }, 'image/png');
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      im.onerror = function(){
        URL.revokeObjectURL(url);
        reject(new Error('图片解码失败'));
      };
      im.src = url;
    });
  }
  function triggerDownload(blob, name){
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (_) {}
    a.remove();
    setTimeout(function(){ try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
  }
  async function downloadFrom(src, preferId){
    if (!src) { toast('还没有可预览的图片'); return; }
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var blob = await r.blob();
      var ext = 'png';
      if (blob.type && blob.type !== 'image/png') {
        try {
          blob = await toPngBlob(blob);
          ext = 'png';
        } catch (_) {
          if (blob.type.indexOf('jpeg') >= 0) ext = 'jpg';
          else if (blob.type.indexOf('webp') >= 0) ext = 'webp';
          else ext = 'png';
        }
      }
      var id = getCurrentImageId() || preferId || nowStamp();
      var name = '千问图像-' + safeName(id) + '.' + ext;
      triggerDownload(blob, name);
      toast('已开始下载：' + name);
    } catch (err) {
      toast('下载失败：' + (err && err.message ? err.message : '请稍后重试'));
    }
  }
  async function copyFrom(src){
    if (!src) { toast('还没有可预览的图片'); return; }
    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function'
        || typeof window.ClipboardItem !== 'function') {
      toast('当前浏览器不支持复制图片，请点「下载」保存');
      return;
    }
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var blob = await r.blob();
      if (blob.type !== 'image/png') blob = await toPngBlob(blob);
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      toast('已复制图片，可直接粘贴到聊天或文档');
    } catch (err) {
      var m = err && err.message ? err.message : '';
      toast('复制失败：' + (m || '浏览器不允许写入剪贴板'));
    }
  }

  /* ---------- 注入自己的样式（id pv1-style） ---------- */
  var styleEl = document.getElementById('pv1-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'pv1-style';
    styleEl.textContent = [
      '.pv1-overlay{position:fixed;left:0;top:0;right:0;bottom:0;z-index:' + Z_INDEX + ';display:flex;flex-direction:column;background:#07070b;color:var(--text,#e8e8ef);font-family:inherit;outline:none}',
      '.pv1-overlay[hidden]{display:none!important}',
      '.pv1-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px;background:var(--panel,#121218);border-bottom:1px solid var(--border,#25252f);flex-shrink:0}',
      '.pv1-title{flex:1 1 140px;min-width:0;font-size:13px;font-weight:600;color:var(--text,#e8e8ef);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.pv1-pct{flex:none;font-size:12px;line-height:1;padding:5px 8px;border-radius:6px;background:var(--panel-3,#1d1d27);border:1px solid var(--border,#25252f);color:var(--text-2,#9a9aa8);font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.pv1-btn{flex:none;appearance:none;-webkit-appearance:none;border:1px solid var(--border,#25252f);background:var(--panel-3,#1d1d27);color:var(--text-2,#9a9aa8);font:inherit;font-size:12px;line-height:1;height:30px;padding:0 11px;border-radius:7px;cursor:pointer;white-space:nowrap;transition:border-color .15s,color .15s,background .15s}',
      '.pv1-btn:hover{border-color:var(--accent,#4f7cff);color:#a8bdff;background:var(--accent-soft,rgba(79,124,255,.14))}',
      '.pv1-btn:active{transform:translateY(1px)}',
      '.pv1-btn.pv1-close:hover{border-color:var(--danger,#ff6b6b);color:#ffc2c2;background:rgba(255,107,107,.14)}',
      '.pv1-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;background-color:#15151d;background-image:conic-gradient(#22222d 25%, #15151d 0 50%, #22222d 0 75%, #15151d 0);background-size:22px 22px}',
      '.pv1-stage.pv1-dragging{cursor:grabbing}',
      '.pv1-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;transform-origin:center center;user-select:none;-webkit-user-select:none;-webkit-user-drag:none;pointer-events:none;will-change:transform}',
      '.pv1-hint{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);max-width:calc(100% - 24px);padding:5px 10px;border-radius:7px;background:rgba(0,0,0,.62);border:1px solid var(--border,#25252f);color:var(--text-2,#9a9aa8);font-size:11px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}',
      '.pv1-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:' + (Z_INDEX + 10) + ';max-width:80vw;padding:9px 14px;border-radius:9px;background:var(--panel-3,#1d1d27);border:1px solid var(--border-2,#30303d);color:var(--text,#e8e8ef);font-size:12px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
      '.pv1-toast[hidden]{display:none!important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(styleEl);
  }

  /* ---------- 注入全屏查看器 DOM ---------- */
  var overlay = document.createElement('div');
  overlay.id = 'pv1-overlay';
  overlay.className = 'pv1-overlay';
  overlay.hidden = true;
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '图片全屏预览');
  overlay.innerHTML =
      '<div class="pv1-bar">'
    +   '<div class="pv1-title" id="pv1-title">图片预览</div>'
    +   '<span class="pv1-pct" id="pv1-pct" title="当前显示比例（100% = 原图实际像素）">100%</span>'
    +   '<button type="button" class="pv1-btn" id="pv1-zoom-out" title="缩小（快捷键 -）">－</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-zoom-in" title="放大（快捷键 +）">＋</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-fit" title="适应窗口：把整张图完整显示在窗口里（快捷键 0）">适应窗口</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-actual" title="原始比例：1 个图像像素对 1 个屏幕像素（快捷键 1）">原始比例</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-reset" title="复位：回到刚打开时的适应窗口视图">复位</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-download" title="把当前图片保存为 PNG 文件">下载</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-copy" title="复制图片到剪贴板，可直接粘贴">复制图片</button>'
    +   '<button type="button" class="pv1-btn pv1-close" id="pv1-close" title="关闭预览（Esc）">关闭 ✕</button>'
    + '</div>'
    + '<div class="pv1-stage" id="pv1-stage">'
    +   '<img class="pv1-img" id="pv1-img" alt="图片预览" draggable="false">'
    +   '<div class="pv1-hint">滚轮缩放 · 拖动平移 · 双击切换 适应窗口/原始比例 · Esc 关闭</div>'
    + '</div>';
  document.body.appendChild(overlay);

  function byId(id){ return document.getElementById(id); }
  var titleEl = byId('pv1-title');
  var pctEl = byId('pv1-pct');
  var stageEl = byId('pv1-stage');
  var pvImg = byId('pv1-img');

  /* ---------- 状态 ---------- */
  var isOpen = false;
  var ready = false;
  var token = 0, readyToken = 0;
  var natW = 0, natH = 0;
  var scale = 1, fitScale = 1, tx = 0, ty = 0;
  var fitMode = true;
  var currentViewerId = '';
  var savedBodyOverflow = '', savedHtmlOverflow = '', lastFocus = null;
  var pointers = new Map();
  var drag = null, pinch = null;

  function computeFit(){
    var sw = stageEl.clientWidth || 1;
    var sh = stageEl.clientHeight || 1;
    var f = Math.min(sw / natW, sh / natH);
    return (isFinite(f) && f > 0) ? f : 1;
  }
  function clampScale(s){
    // 相对适应窗口约 0.2x～10x，同时保证原始比例 100% 一定可达
    var mn = Math.min(fitScale * 0.2, 1);
    var mx = Math.max(fitScale * 10, 1);
    if (!isFinite(mn) || mn <= 0) mn = 0.05;
    if (s < mn) return mn;
    if (s > mx) return mx;
    return s;
  }
  function render(){
    if (!ready) return;
    var sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    var w = natW * scale, h = natH * scale;
    var mx = Math.max(0, (w - sw) / 2), my = Math.max(0, (h - sh) / 2);
    if (tx > mx) tx = mx;
    if (tx < -mx) tx = -mx;
    if (ty > my) ty = my;
    if (ty < -my) ty = -my;
    pvImg.style.transform = 'translate(-50%,-50%) translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    pctEl.textContent = Math.round(scale * 100) + '%';
  }
  function fit(){
    if (!ready) return;
    fitScale = computeFit();
    scale = fitScale;
    tx = 0; ty = 0;
    fitMode = true;
    render();
  }
  function actual(){
    if (!ready) return;
    fitScale = computeFit();
    scale = clampScale(1);
    tx = 0; ty = 0;
    fitMode = false;
    render();
  }
  function zoomAt(factor, cx, cy){
    if (!ready) return;
    var next = clampScale(scale * factor);
    if (Math.abs(next - scale) < 1e-6) return;
    var k = next / scale;
    tx = cx - (cx - tx) * k;
    ty = cy - (cy - ty) * k;
    scale = next;
    fitMode = false;
    render();
  }

  function onImgReady(myToken){
    if (myToken !== token || readyToken === myToken) return;
    var w = pvImg.naturalWidth, h = pvImg.naturalHeight;
    if (!w || !h) return;
    readyToken = myToken;
    natW = w; natH = h;
    ready = true;
    pvImg.style.width = w + 'px';
    pvImg.style.height = h + 'px';
    fit();
  }

  function open(){
    var src = stageImageSrc();
    if (!src) { toast('还没有可预览的图片'); return; }
    var myId = getCurrentImageId();
    currentViewerId = myId;
    titleEl.textContent = myId ? ('图片预览 · #' + myId) : '图片预览';
    if (!isOpen) {
      isOpen = true;
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      lastFocus = document.activeElement;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('resize', onResize);
      overlay.hidden = false;
    }
    try { overlay.focus({ preventScroll: true }); } catch (_) { try { overlay.focus(); } catch (__) {} }
    ready = false;
    var my = ++token;
    pvImg.onload = function(){ onImgReady(my); };
    pvImg.onerror = function(){
      if (my !== token) return;
      ready = false;
      toast('图片加载失败，请关闭后重新切换图片再试');
    };
    pvImg.src = src;
    if (pvImg.complete && pvImg.naturalWidth > 0) onImgReady(my);
  }

  function close(){
    if (!isOpen) return;
    isOpen = false;
    token++;
    ready = false;
    overlay.hidden = true;
    document.body.style.overflow = savedBodyOverflow;
    document.documentElement.style.overflow = savedHtmlOverflow;
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onResize);
    pointers.clear();
    drag = null; pinch = null;
    stageEl.classList.remove('pv1-dragging');
    pvImg.onload = null;
    pvImg.onerror = null;
    try { pvImg.removeAttribute('src'); } catch (_) {}
    try {
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    } catch (_) {}
    lastFocus = null;
  }

  function onResize(){
    if (!isOpen || !ready) return;
    fitScale = computeFit();
    if (fitMode) {
      scale = fitScale; tx = 0; ty = 0;
    } else {
      scale = clampScale(scale);
    }
    render();
  }

  function onKeyDown(e){
    if (!isOpen) return;
    var t = e.target;
    var tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
    if (e.isComposing) return;
    var key = e.key;
    if (key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === '+' || key === '=') {
      e.preventDefault(); e.stopPropagation(); zoomAt(1.25, 0, 0);
    } else if (key === '-' || key === '_') {
      e.preventDefault(); e.stopPropagation(); zoomAt(1 / 1.25, 0, 0);
    } else if (key === '0') {
      e.preventDefault(); e.stopPropagation(); fit();
    } else if (key === '1') {
      e.preventDefault(); e.stopPropagation(); actual();
    }
  }

  /* ---------- 滚轮缩放（以鼠标位置为中心） ---------- */
  stageEl.addEventListener('wheel', function(e){
    if (!ready) return;
    e.preventDefault();
    var r = stageEl.getBoundingClientRect();
    var cx = e.clientX - (r.left + r.width / 2);
    var cy = e.clientY - (r.top + r.height / 2);
    var dy = Math.max(-300, Math.min(300, e.deltaY || 0));
    var f = Math.exp(-dy * 0.0015);
    zoomAt(f, cx, cy);
  }, { passive: false });

  /* ---------- 拖动平移 + 触屏双指缩放 ---------- */
  function twoPointers(){
    var arr = [];
    pointers.forEach(function(p){ arr.push(p); });
    return arr;
  }
  stageEl.addEventListener('pointerdown', function(e){
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false };
      stageEl.classList.add('pv1-dragging');
    } else if (pointers.size === 2) {
      drag = null;
      var r = stageEl.getBoundingClientRect();
      var pts = twoPointers();
      var a = pts[0], b = pts[1];
      pinch = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        scale: scale,
        mx: (a.x + b.x) / 2 - (r.left + r.width / 2),
        my: (a.y + b.y) / 2 - (r.top + r.height / 2),
        tx: tx,
        ty: ty
      };
    }
  });
  stageEl.addEventListener('pointermove', function(e){
    if (!ready || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      var r = stageEl.getBoundingClientRect();
      var pts = twoPointers();
      var a = pts[0], b = pts[1];
      var d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      var cmx = (a.x + b.x) / 2 - (r.left + r.width / 2);
      var cmy = (a.y + b.y) / 2 - (r.top + r.height / 2);
      var ns = clampScale(pinch.scale * (d / pinch.dist));
      var k = ns / pinch.scale;
      scale = ns;
      tx = cmx - (pinch.mx - pinch.tx) * k;
      ty = cmy - (pinch.my - pinch.ty) * k;
      fitMode = false;
      render();
    } else if (drag && drag.id === e.pointerId) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      tx = drag.tx + dx;
      ty = drag.ty + dy;
      if (drag.moved && (natW * scale > stageEl.clientWidth + 1 || natH * scale > stageEl.clientHeight + 1)) {
        fitMode = false;
      }
      render();
    }
  });
  function endPointer(e){
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      var rest = twoPointers()[0];
      var restId = null;
      pointers.forEach(function(_, k){ restId = k; });
      drag = { id: restId, x: rest.x, y: rest.y, tx: tx, ty: ty, moved: false };
    } else if (pointers.size === 0) {
      drag = null;
      stageEl.classList.remove('pv1-dragging');
    }
  }
  stageEl.addEventListener('pointerup', endPointer);
  stageEl.addEventListener('pointercancel', endPointer);

  /* ---------- 双击切换 适应窗口 / 原始比例 ---------- */
  stageEl.addEventListener('dblclick', function(e){
    e.preventDefault();
    if (!ready) return;
    if (fitMode) actual(); else fit();
  });

  /* ---------- 查看器按钮 ---------- */
  byId('pv1-zoom-out').addEventListener('click', function(){ zoomAt(1 / 1.25, 0, 0); });
  byId('pv1-zoom-in').addEventListener('click', function(){ zoomAt(1.25, 0, 0); });
  byId('pv1-fit').addEventListener('click', fit);
  byId('pv1-actual').addEventListener('click', actual);
  byId('pv1-reset').addEventListener('click', fit);
  byId('pv1-download').addEventListener('click', function(){
    downloadFrom(pvImg.getAttribute('src') || stageImageSrc(), currentViewerId);
  });
  byId('pv1-copy').addEventListener('click', function(){
    copyFrom(pvImg.getAttribute('src') || stageImageSrc());
  });
  byId('pv1-close').addEventListener('click', close);

  /* ---------- 对外接口 ---------- */
  window.PreviewViewer = {
    open: open,
    close: close,
    isOpen: function(){ return isOpen; }
  };

  /* ---------- 给现有 .stage-toolbar 的 ⤢ / ⤓ 按钮接线 ---------- */
  function bindStageToolbar(){
    var tb = document.querySelector('#panel-image .stage-toolbar') || document.querySelector('.stage-toolbar');
    if (!tb) return false;
    var btns = tb.querySelectorAll('button');
    var found = false;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.dataset && b.dataset.pv1Bound === '1') continue;
      var label = (b.textContent || '').trim();
      if (label === '⤢') {
        b.title = '全屏预览大图（Esc 关闭）';
        b.setAttribute('aria-label', '全屏预览大图');
        b.addEventListener('click', function(e){
          if (e && e.preventDefault) e.preventDefault();
          open();
        });
        if (b.dataset) b.dataset.pv1Bound = '1';
        found = true;
      } else if (label === '⤓') {
        b.title = '下载当前图片（PNG）';
        b.setAttribute('aria-label', '下载当前图片');
        b.addEventListener('click', function(e){
          if (e && e.preventDefault) e.preventDefault();
          downloadFrom(stageImageSrc(), '');
        });
        if (b.dataset) b.dataset.pv1Bound = '1';
        found = true;
      }
    }
    return found;
  }
  if (!bindStageToolbar()) {
    document.addEventListener('DOMContentLoaded', function(){ bindStageToolbar(); }, { once: true });
  }
})();
