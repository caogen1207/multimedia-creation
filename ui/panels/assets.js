// 参考图（多图）：每张上传到 /api/qwen-studio/assets-upload?kind=source 得到 id；
$('#tlAdd').onclick = () => {
  const n = $('#tlTrack').querySelectorAll('.tl-shot').length + 1;
  const el = document.createElement('div');
  el.className = 'tl-shot';
  el.innerHTML = `<span class="idx">${String(n).padStart(2,'0')}</span><span class="lbl">待生成</span><span class="dur">5s</span>`;
  $('#tlTrack').insertBefore(el, $('#tlAdd'));
  recalcTimeline();
};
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
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) e.preventDefault();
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
  stageEl.addEventListener('contextmenu', function(e){ if (ready) e.preventDefault(); });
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


/* ============================================================================
 * preview_batch3_actions.js  （批次3：预览区结果操作条）
 * ----------------------------------------------------------------------------
 * 功能：
 *   1. 预览区结果操作条（#pv3-actions）：复制提示词 / 复制图片 / 复用参数 /
 *      作为参考图（切到图生图）/ 编辑此图（切到图像编辑）
 *   2. 批量缩略图点击切换大图 + 当前缩略图高亮（.pv3-thumb-active）
 *   3. 当前 job 与侧车 meta 跟踪（window.__pv3CurrentJob）
 * 形态：单个经典脚本 IIFE，不新增全局变量；仅暴露 window.PreviewActions（可选）。
 * 集成：把本文件整段粘贴到 ui/studio.html 的 <\/script> 之前。
 * 约定：不改原函数实现，只链式包装 window.showImage / window.renderThumbStrip；
 *       批次1/2 若也包装这两个函数，各自保存并调用上一个版本即可正常串联。
 * ========================================================================== */
(function () {
  'use strict';

  if (window.PreviewActions && window.PreviewActions.__pv3Batch3 === true) return;

  var hasOwn = Object.prototype.hasOwnProperty;
  var currentJob = null;
  var currentMeta = null;
  var running = false;

  /* ---------------- 基础工具 ---------------- */
  function toast(msg) {
    if (typeof window.showToast === 'function') {
      try { window.showToast(String(msg)); return; } catch (e) {}
    }
    try {
      var el = document.getElementById('studioToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'studioToast';
        el.className = 'studio-toast';
        document.body.appendChild(el);
      }
      el.textContent = String(msg);
      el.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
    } catch (e) {}
  }

  function baseName(p) {
    p = String(p || '');
    var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
    return i >= 0 ? p.slice(i + 1) : p;
  }

  function stemOf(name) {
    return String(name || '').replace(/\.[^./\\]+$/, '');
  }

  function sanitizeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || ('preview-' + Date.now());
  }

  function getPreviewImg() {
    var mock = document.getElementById('imgMock');
    if (!mock) return null;
    var img = null;
    try { img = mock.querySelector(':scope > img'); } catch (e) { img = null; }
    if (!img) {
      for (var i = 0; i < mock.children.length; i++) {
        if (mock.children[i].tagName === 'IMG') { img = mock.children[i]; break; }
      }
    }
    if (!img) return null;
    var src = img.getAttribute('src') || img.currentSrc || '';
    return src ? img : null;
  }

  function refCount() {
    try {
      if (window.imgRefList && typeof window.imgRefList.length === 'number') return window.imgRefList.length;
    } catch (e) {}
    var grid = document.getElementById('imgRefGrid');
    return grid ? grid.querySelectorAll('.ref-tile').length : 0;
  }

  function fire(el, types) {
    for (var i = 0; i < types.length; i++) {
      el.dispatchEvent(new Event(types[i], { bubbles: true }));
    }
  }

  /* ---------------- 侧车 meta 读取（带短缓存，生成完成后自动刷新） ---------------- */
  var assetCache = null;
  var assetCacheAt = 0;
  var assetPromise = null;
  var ASSET_CACHE_TTL = 15000;

  function fetchAssetItems() {
    if (typeof window.api === 'function') {
      return Promise.resolve(window.api('studio-assets?kind=image')).then(function (data) {
        return (data && Array.isArray(data.items)) ? data.items : [];
      });
    }
    return fetch('/api/qwen-studio/studio-assets?kind=image', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      return (data && Array.isArray(data.items)) ? data.items : [];
    });
  }

  function loadAssetItems(force) {
    var now = Date.now();
    if (!force && assetCache && (now - assetCacheAt) < ASSET_CACHE_TTL) return Promise.resolve(assetCache);
    if (!assetPromise) {
      assetPromise = fetchAssetItems().then(function (items) {
        assetCache = items;
        assetCacheAt = Date.now();
        assetPromise = null;
        return items;
      }, function (err) {
        assetPromise = null;
        throw err;
      });
    }
    return assetPromise;
  }

  function findAssetItem(items, dest) {
    var d = baseName(dest);
    if (!d) return null;
    var ds = stemOf(d);
    var i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it && it.name === d) return it;
    }
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it && it.name && stemOf(it.name) === ds) return it;
    }
    if (ds === d) {
      for (i = 0; i < items.length; i++) {
        it = items[i];
        if (it && it.name === d + '.png') return it;
      }
    }
    return null;
  }

  // job 字段兜底（没有 dest / 侧车还没入库时，也能复制提示词与回填可用字段）
  function metaFromJob(job) {
    if (!job || typeof job !== 'object') return null;
    var m = {};
    function put(k, v) {
      if (v === undefined || v === null || v === '') return;
      if (typeof v === 'boolean') m[k] = v ? 'true' : 'false';
      else m[k] = String(v);
    }
    put('imgPrompt', job.prompt);
    put('imgNeg', job.negative_prompt);
    put('imgW', job.width);
    put('imgH', job.height);
    put('imgSteps', job.steps);
    put('imgCfg', job.guidance);
    put('imgSched', job.scheduler);
    put('imgSeed', job.seed);
    if (job.transparent !== undefined && job.transparent !== null) {
      put('imgTransparent', job.transparent === true || job.transparent === 'true' || job.transparent === 1);
    }
    put('imgMode', job.image_mode);
    return Object.keys(m).length ? m : null;
  }

  function resolveMeta(job) {
    var fromJob = metaFromJob(job);
    if (!job || !job.dest) return Promise.resolve(fromJob); // 没有 dest：不猜侧车，仅用 job 字段
    return loadAssetItems(false).then(function (items) {
      var item = findAssetItem(items, job.dest);
      if (item) return item;
      // 缓存里没有（刚生成完/被顶出）：强制刷新一次
      return loadAssetItems(true).then(function (fresh) { return findAssetItem(fresh, job.dest); });
    }).then(function (item) {
      if (item && item.meta && typeof item.meta === 'object') {
        var merged = {};
        var k;
        if (fromJob) for (k in fromJob) if (hasOwn.call(fromJob, k)) merged[k] = fromJob[k];
        for (k in item.meta) {
          if (!hasOwn.call(item.meta, k)) continue;
          var v = item.meta[k];
          if (v === undefined || v === null) continue;
          if (v === '' && merged[k] !== undefined && merged[k] !== '') continue; // 侧车空值不覆盖 job 实值
          merged[k] = v;
        }
        return merged;
      }
      return fromJob;
    }).catch(function () { return fromJob; });
  }

  function resolveMetaForCurrent() {
    var job = currentJob;
    if (!job) return Promise.resolve(currentMeta || null);
    return resolveMeta(job).then(function (meta) {
      if (job === currentJob) {
        currentMeta = meta || metaFromJob(job) || null;
        refreshBar();
      }
      return (job === currentJob) ? currentMeta : (meta || null);
    });
  }

  /* ---------------- 操作条 DOM / 样式 ---------------- */
  var CSS_TEXT = [
    '#pv3-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 16px;border-top:1px solid var(--border);background:var(--panel-2);flex-shrink:0;min-width:0}',
    '#pv3-actions[hidden]{display:none!important}',
    '#pv3-actions .pv3-cur{flex:0 1 auto;min-width:0;max-width:230px;font-size:11px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#pv3-actions .pv3-btns{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1 1 auto;min-width:0}',
    '#pv3-actions .pv3-btn{flex:0 0 auto;max-width:100%;padding:4px 9px;border:1px solid var(--border-2);border-radius:6px;background:var(--panel-3);color:var(--text-2);font:inherit;font-size:11.5px;line-height:1.45;white-space:nowrap;cursor:pointer;transition:border-color .15s,color .15s,background .15s}',
    '#pv3-actions .pv3-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}',
    '#pv3-actions .pv3-btn:active:not(:disabled){transform:translateY(1px)}',
    '#pv3-actions .pv3-btn:disabled{opacity:.45;cursor:not-allowed}',
    '#pv3-actions .pv3-btn.busy{opacity:.62;cursor:progress}',
    '#pv3-actions .pv3-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '#imgThumbStrip .img-thumb.pv3-thumb-active{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 0 0 3px var(--accent-soft)}',
    '@media (max-width:720px){#pv3-actions{padding:6px 10px;gap:5px}#pv3-actions .pv3-cur{flex-basis:100%;max-width:100%}}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('pv3-style')) return;
    var st = document.createElement('style');
    st.id = 'pv3-style';
    st.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(st);
  }

  var BTN_DEFS = [
    { act: 'copy-prompt', label: '📋 复制提示词', title: '复制这张预览图的提示词（优先读图片参数记录；找不到时复制左侧提示词框内容）' },
    { act: 'copy-image', label: '🖼️ 复制图片', title: '把当前预览图转成 PNG 复制到剪贴板，可直接粘贴到聊天或文档' },
    { act: 'reuse-params', label: '♻️ 复用参数', title: '把这张图的侧车参数填回左侧表单，方便微调后重生成；不会切换当前模式' },
    { act: 'use-ref', label: '🧷 作为参考图', title: '切到「图生图」模式，并把当前图加入参考素材' },
    { act: 'use-edit', label: '✏️ 编辑此图', title: '切到「图像编辑」模式，并把当前图加入参考素材' }
  ];

  function buildBar() {
    var existing = document.getElementById('pv3-actions');
    if (existing) return existing;
    var bar = document.createElement('div');
    bar.id = 'pv3-actions';
    bar.className = 'pv3-actions';
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '预览图快捷操作');

    var cur = document.createElement('span');
    cur.className = 'pv3-cur';
    cur.id = 'pv3Cur';
    cur.textContent = '当前：预览图';
    bar.appendChild(cur);

    var btns = document.createElement('div');
    btns.className = 'pv3-btns';
    for (var i = 0; i < BTN_DEFS.length; i++) {
      var d = BTN_DEFS[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pv3-btn';
      b.setAttribute('data-pv3', d.act);
      b.title = d.title;
      b.textContent = d.label;
      btns.appendChild(b);
    }
    bar.appendChild(btns);
    return bar;
  }

  function mountBar() {
    var bar = buildBar();
    if (bar.parentElement) return;
    // 放在 #imgInfo 下方、#imgThumbStrip 上方（预览区 .stage 内）
    var strip = document.getElementById('imgThumbStrip');
    var info = document.getElementById('imgInfo');
    var anchor = (strip && strip.parentElement) ? strip : null;
    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(bar, anchor);
      return;
    }
    if (info && info.parentElement) {
      info.parentElement.insertBefore(bar, info.nextSibling || null);
      return;
    }
    var stage = document.querySelector('#panel-image .stage');
    if (stage) { stage.appendChild(bar); return; }
    (document.body || document.documentElement).appendChild(bar);
  }

  function updateCurrentLabel() {
    var el = document.getElementById('pv3Cur');
    if (!el) return;
    if (!currentJob) { el.textContent = '当前：预览图'; el.title = ''; return; }
    var strip = document.getElementById('imgThumbStrip');
    var idx = -1;
    if (strip) {
      var cells = strip.querySelectorAll('.img-thumb');
      for (var i = 0; i < cells.length; i++) {
        var j = cells[i].__pv3Job;
        if (j && j.id === currentJob.id) { idx = i; break; }
      }
    }
    var dest = currentJob.dest ? baseName(currentJob.dest) : '';
    var text = '当前：';
    if (idx >= 0) text += '第 ' + (idx + 1) + ' 张' + (dest ? ' · ' + dest : '');
    else if (dest) text += dest;
    else text += '预览图';
    el.textContent = text;
    el.title = dest || (currentJob.id ? ('任务 ' + currentJob.id) : '');
  }

  function refreshBar() {
    var bar = document.getElementById('pv3-actions');
    if (!bar) return;
    var hasImg = !!getPreviewImg();
    bar.hidden = !hasImg;
    var btns = bar.querySelectorAll('button[data-pv3]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = !hasImg || running;
    }
    updateCurrentLabel();
  }

  function updateActiveThumb() {
    var strip = document.getElementById('imgThumbStrip');
    if (strip) {
      var cells = strip.querySelectorAll('.img-thumb');
      var activeId = currentJob && currentJob.id;
      for (var i = 0; i < cells.length; i++) {
        var j = cells[i].__pv3Job;
        var on = !!(activeId && j && j.id === activeId);
        cells[i].classList.toggle('pv3-thumb-active', on);
      }
    }
    updateCurrentLabel();
  }

  /* ---------------- 批量缩略图增强 ---------------- */
  function enhanceStrip(want, done) {
    var strip = document.getElementById('imgThumbStrip');
    if (!strip) return;
    var ids = Array.isArray(want) ? want : (want ? [want] : []);
    var cells = strip.querySelectorAll('.img-thumb');
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var id = ids[i];
      var job = (done && typeof done.get === 'function' && id !== undefined) ? done.get(id) : null;
      if (job && job.status === 'complete') {
        cell.__pv3Job = job;
        if (job.id) cell.setAttribute('data-pv3-job', String(job.id));
      } else {
        cell.__pv3Job = null;
      }
    }
    updateActiveThumb();
    refreshBar();
  }

  function rememberJob(job) {
    if (!job || !job.id) return;
    currentJob = job;
    window.__pv3CurrentJob = job;
    currentMeta = metaFromJob(job);
    refreshBar();
    updateActiveThumb();
    resolveMeta(job).then(function (meta) {
      if (currentJob === job || (currentJob && currentJob.id === job.id)) {
        currentMeta = meta || metaFromJob(job) || null;
        refreshBar();
      }
    }).catch(function () {});
  }

  function bindStrip() {
    var strip = document.getElementById('imgThumbStrip');
    if (!strip || strip.__pv3Bound) return;
    strip.__pv3Bound = true;
    // 捕获阶段统一接管：只调用一次 window.showImage(current wrapper)，
    // 并阻止原函数绑在缩略图上的 click 监听再次触发（避免重复绑定/重复请求）。
    strip.addEventListener('click', function (e) {
      var cell = e.target && e.target.closest ? e.target.closest('.img-thumb') : null;
      if (!cell || !strip.contains(cell)) return;
      var job = cell.__pv3Job;
      if (!job) return; // 失败缩略图不切换
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      // 先同步当前图片状态与高亮，避免网络稍慢时视觉反馈滞后
      rememberJob(job);
      if (typeof window.showImage === 'function') {
        try {
          var p = window.showImage(job);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (err) {}
      }
    }, true);
  }

  /* ---------------- 当前 job 跟踪：包装 showImage ---------------- */
  var origShowImage = window.showImage;
  var showSeq = 0;
  if (typeof origShowImage === 'function' && !origShowImage.__pv3Wrapped) {
    var wrappedShowImage = async function (job) {
      var seq = ++showSeq;
      var result = await origShowImage.apply(this, arguments);
      try {
        if (job && job.id && seq === showSeq) rememberJob(job);
      } catch (e) {}
      return result;
    };
    wrappedShowImage.__pv3Wrapped = true;
    wrappedShowImage.__pv3Orig = origShowImage;
    window.showImage = wrappedShowImage;
  }

  /* ---------------- 包装 renderThumbStrip ---------------- */
  var origRenderThumbStrip = window.renderThumbStrip;
  if (typeof origRenderThumbStrip === 'function' && !origRenderThumbStrip.__pv3Wrapped) {
    var wrappedRenderThumbStrip = function (want, done) {
      var ret = origRenderThumbStrip.apply(this, arguments);
      try { enhanceStrip(want, done); } catch (e) {}
      return ret;
    };
    wrappedRenderThumbStrip.__pv3Wrapped = true;
    wrappedRenderThumbStrip.__pv3Orig = origRenderThumbStrip;
    window.renderThumbStrip = wrappedRenderThumbStrip;
  }

  /* ---------------- 各按钮动作 ---------------- */
  async function runBusy(btn, fn) {
    if (running || (btn && btn.dataset && btn.dataset.pv3Busy === '1')) return;
    running = true;
    if (btn) {
      btn.dataset.pv3Busy = '1';
      btn.classList.add('busy');
      btn.setAttribute('aria-busy', 'true');
    }
    refreshBar();
    try {
      await fn();
    } catch (err) {
      var msg = (err && err.message) ? err.message : String(err || '操作失败');
      toast(msg);
    } finally {
      running = false;
      if (btn) {
        btn.dataset.pv3Busy = '';
        btn.classList.remove('busy');
        btn.removeAttribute('aria-busy');
      }
      refreshBar();
    }
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(text); return; } catch (e) {}
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    var ok = false;
    try { ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    try { ta.remove(); } catch (e) {}
    if (!ok) throw new Error('复制失败，请手动选中提示词复制');
  }

  function waitImgReady(img) {
    return new Promise(function (resolve) {
      if (img && img.complete && img.naturalWidth > 0) return resolve();
      var settled = false;
      function fin() {
        if (settled) return;
        settled = true;
        resolve();
      }
      if (img && typeof img.addEventListener === 'function') {
        img.addEventListener('load', fin, { once: true });
        img.addEventListener('error', fin, { once: true });
      }
      setTimeout(fin, 4000);
    });
  }

  async function imageToPngBlob(img) {
    try {
      await waitImgReady(img);
      var w = img.naturalWidth, h = img.naturalHeight;
      if (w && h) {
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          var blob = await new Promise(function (resolve) {
            try { canvas.toBlob(resolve, 'image/png'); } catch (e) { resolve(null); }
          });
          if (blob) return blob;
        }
      }
    } catch (e) {}
    // 兜底：原图本身就是 PNG 时直接使用原文件
    try {
      var src = img.currentSrc || img.getAttribute('src') || '';
      var r = await fetch(src, { credentials: 'same-origin' });
      if (r.ok) {
        var b = await r.blob();
        if (b && b.type === 'image/png') return b;
      }
    } catch (e) {}
    return null;
  }

  async function copyPromptAction() {
    var meta = currentMeta || (currentJob ? metaFromJob(currentJob) : null);
    if (!meta || !meta.imgPrompt) {
      try { meta = await resolveMetaForCurrent(); } catch (e) {}
    }
    var text = '';
    if (meta && typeof meta.imgPrompt === 'string' && meta.imgPrompt.trim()) text = meta.imgPrompt;
    else if (currentJob && typeof currentJob.prompt === 'string' && currentJob.prompt.trim()) text = currentJob.prompt;
    else {
      var el = document.getElementById('imgPrompt');
      text = el ? String(el.value || '') : '';
    }
    if (!String(text || '').trim()) throw new Error('当前没有可复制的提示词');
    await copyText(String(text));
    toast('已复制提示词');
  }

  async function copyImageAction() {
    var img = getPreviewImg();
    if (!img) throw new Error('当前没有可复制的预览图');
    var clip = navigator.clipboard;
    var CI = window.ClipboardItem || (typeof ClipboardItem !== 'undefined' ? ClipboardItem : null);
    if (!clip || typeof clip.write !== 'function' || !CI) {
      throw new Error('当前浏览器不支持复制图片到剪贴板，请右键图片另存为');
    }
    var blob = await imageToPngBlob(img);
    if (!blob) throw new Error('图片转换 PNG 失败，请右键图片另存为');
    try {
      await clip.write([new CI({ 'image/png': blob })]);
    } catch (err) {
      throw new Error('复制图片失败：' + ((err && err.message) || '浏览器不允许写入剪贴板') + '（可右键图片另存为）');
    }
    toast('已复制图片（PNG）');
  }

  function applyMetaToForm(meta) {
    if (!meta || typeof meta !== 'object') return 0;
    var changed = 0;
    function has(k) { return hasOwn.call(meta, k) && meta[k] !== undefined && meta[k] !== null; }
    function setField(id, val, opts) {
      var el = document.getElementById(id);
      if (!el || val === undefined || val === null) return false;
      var v = String(val);
      opts = opts || {};
      if (opts.nonEmpty && v.trim() === '') return false;
      if (el.tagName === 'SELECT') {
        var exists = false;
        for (var i = 0; i < el.options.length; i++) {
          if (el.options[i].value === v) { exists = true; break; }
        }
        if (!exists) return false;
      }
      el.value = v;
      // 宽高只在 quietInput 时派发 change：避免 #imgW/#imgH 的 input 监听抢先强行打开“自定义尺寸”
      fire(el, opts.quietInput ? ['change'] : ['input', 'change']);
      return true;
    }
    function setCheck(id, val) {
      var el = document.getElementById(id);
      if (!el || val === undefined || val === null || val === '') return false;
      el.checked = (val === true || val === 'true' || val === 1 || val === '1' || val === 'on' || val === 'checked');
      fire(el, ['input', 'change']);
      return true;
    }

    // 1) 提示词 / 负向提示词
    if (setField('imgPrompt', meta.imgPrompt, { nonEmpty: true })) changed++;
    if (has('imgNeg') && setField('imgNeg', meta.imgNeg)) changed++;

    // 2) 模型路径（侧车带的活动 checkpoint，避免复用时模型错位）
    if (setField('imgCheckpointPath', meta.imgCheckpointPath, { nonEmpty: true })) {
      changed++;
      try { if (typeof window.studioRefreshPathViews === 'function') window.studioRefreshPathViews(); } catch (e) {}
    }

    // 3) 方向 / 百万像素（先设，change 监听会同步 imgOrient / imgMp 变量）
    if (has('imgOrientSel') && setField('imgOrientSel', meta.imgOrientSel)) changed++;
    if (has('imgMpSel') && setField('imgMpSel', meta.imgMpSel)) changed++;

    // 4) 自定义宽高（quietInput → 只派发 change 自动保存）
    var wOk = has('imgW') && setField('imgW', meta.imgW, { nonEmpty: true, quietInput: true });
    if (wOk) changed++;
    var hOk = has('imgH') && setField('imgH', meta.imgH, { nonEmpty: true, quietInput: true });
    if (hOk) changed++;

    // 5) 采样参数
    if (has('imgSteps') && setField('imgSteps', meta.imgSteps, { nonEmpty: true })) changed++;
    if (has('imgCfg') && setField('imgCfg', meta.imgCfg, { nonEmpty: true })) changed++;
    if (has('imgSched') && setField('imgSched', meta.imgSched, { nonEmpty: true })) changed++;
    if (has('imgSeed') && setField('imgSeed', meta.imgSeed, { nonEmpty: true })) changed++;

    // 6) 生成模式 / 透明开关
    if (has('imgMode') && setField('imgMode', meta.imgMode, { nonEmpty: true })) changed++;
    if (has('imgTransparent') && setCheck('imgTransparent', meta.imgTransparent)) changed++;

    // 7) 自定义尺寸开关放最后：保证 imgCustom 与宽高联动结果与侧车一致
    var customOk = has('imgCustomOn') && String(meta.imgCustomOn) !== '' && setCheck('imgCustomOn', meta.imgCustomOn);
    if (customOk) changed++;
    else if (wOk || hOk) {
      // 侧车缺 imgCustomOn：用现有 input 监听按宽高自动打开自定义尺寸，避免“填了宽高但没生效”
      var wEl = document.getElementById('imgW');
      if (wEl) fire(wEl, ['input']);
    }

    try { if (typeof window.syncSizeUi === 'function') window.syncSizeUi(); } catch (e) {}
    try { if (typeof window.recalc === 'function') window.recalc(); } catch (e) {}
    try { if (typeof window.studioRefreshPathViews === 'function') window.studioRefreshPathViews(); } catch (e) {}
    return changed;
  }

  async function reuseParamsAction() {
    if (!currentJob && !currentMeta) throw new Error('还没有可复用的预览图');
    var meta = await resolveMetaForCurrent();
    if (!meta || typeof meta !== 'object') throw new Error('没找到这张图的参数记录（侧车 JSON），无法复用');
    var n = applyMetaToForm(meta);
    if (!n) throw new Error('这张图的参数记录里没有可回填的字段');
    toast('已复用参数（未切模式）');
  }

  async function useAsReferenceAction(mode, modeLabel) {
    var img = getPreviewImg();
    if (!img) throw new Error('当前没有可用的预览图');
    if (typeof window.__switchImgMode !== 'function') throw new Error('无法切换模式（缺少 __switchImgMode）');
    if (typeof window.uploadImgRefFile !== 'function') throw new Error('无法添加参考图（缺少 uploadImgRefFile）');

    // 始终走 __switchImgMode（同模式时它自身会立即 resolve），切完后等配置加载/网格刷新落定
    await window.__switchImgMode(mode);
    await new Promise(function (r) { setTimeout(r, 0); });
    if (refCount() >= 10) throw new Error('参考图已满 10 张，请先删掉一张再试');

    var src = img.currentSrc || img.getAttribute('src') || '';
    if (!src) throw new Error('当前预览图加载失败，无法加入参考图');
    var blob;
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      blob = await r.blob();
    } catch (e) {
      throw new Error('读取当前图片失败：' + ((e && e.message) || '无法获取图片'));
    }
    if (!blob || !blob.size) throw new Error('当前图片为空，无法加入参考图');

    var type = blob.type || 'image/png';
    var ext = 'png';
    if (/jpe?g/i.test(type)) ext = 'jpg';
    else if (/webp/i.test(type)) ext = 'webp';
    var stem = (currentJob && currentJob.dest) ? sanitizeName(stemOf(baseName(currentJob.dest))) : sanitizeName('preview-' + Date.now());
    var name = stem + '.' + ext;
    var file;
    try {
      file = new File([blob], name, { type: type });
    } catch (e) {
      file = blob;
      try { Object.defineProperty(file, 'name', { value: name, configurable: true }); } catch (e2) {}
    }

    var before = refCount();
    await window.uploadImgRefFile(file, -1);
    if (refCount() > before) toast('已把当前图加入「' + modeLabel + '」参考素材');
  }

  var HANDLERS = {
    'copy-prompt': function (btn) { return runBusy(btn, copyPromptAction); },
    'copy-image': function (btn) { return runBusy(btn, copyImageAction); },
    'reuse-params': function (btn) { return runBusy(btn, reuseParamsAction); },
    'use-ref': function (btn) { return runBusy(btn, function () { return useAsReferenceAction('i2i', '图生图'); }); },
    'use-edit': function (btn) { return runBusy(btn, function () { return useAsReferenceAction('edit', '图像编辑'); }); }
  };

  function bindBar() {
    var bar = document.getElementById('pv3-actions');
    if (!bar || bar.__pv3Bound) return;
    bar.__pv3Bound = true;
    bar.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-pv3]') : null;
      if (!btn || !bar.contains(btn) || btn.disabled) return;
      e.preventDefault();
      var act = btn.getAttribute('data-pv3');
      var fn = HANDLERS[act];
      if (typeof fn === 'function') fn(btn);
    });
  }

  function observeMock() {
    var mock = document.getElementById('imgMock');
    if (!mock || typeof MutationObserver !== 'function' || mock.__pv3Observed) return;
    mock.__pv3Observed = true;
    var mo = new MutationObserver(function () {
      refreshBar();
      updateActiveThumb();
    });
    mo.observe(mock, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  }

  /* ---------------- 初始化 ---------------- */
  function initDom() {
    try { injectStyle(); } catch (e) {}
    try { mountBar(); } catch (e) {}
    try { bindBar(); } catch (e) {}
    try { bindStrip(); } catch (e) {}
    try { observeMock(); } catch (e) {}
    refreshBar();
    updateActiveThumb();
  }

  window.__pv3CurrentJob = window.__pv3CurrentJob || null;

  if (!document.getElementById('imgMock') && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDom, { once: true });
  } else {
    initDom();
  }

  var apiOut = (window.PreviewActions && typeof window.PreviewActions === 'object') ? window.PreviewActions : {};
  apiOut.__pv3Batch3 = true;
  apiOut.refresh = refreshBar;
  apiOut.updateActiveThumb = updateActiveThumb;
  apiOut.getCurrentJob = function () { return currentJob; };
  apiOut.getCurrentMeta = function () { return currentMeta; };
  apiOut.resolveMeta = resolveMeta;
  window.PreviewActions = apiOut;
})();
