/* tela-store.js — 导演台数据层（M1：真实素材清单加载 / URL 解析；M2 将在此基础上加参数配置持久化）
 * file:// 模式：用 <script src="data/materials.js"> 注入的 window.__TELA_MATERIALS__，媒体 URL 直接指向 file:///D:/资料/AI素材/...
 * http(s) 模式：GET <页面目录>/__materials 取动态清单，媒体经 <页面目录>/__media/<相对路径> 流式（Range）返回
 * 不复制、不搬移用户素材；清单里只有相对路径/名字/参数摘要。
 */
(function () {
  'use strict';
  const DEFAULT_ROOT = 'D:/资料/AI素材';
  const isHttp = () => location.protocol === 'http:' || location.protocol === 'https:';
  function apiUrl(relPath) {
    return new URL(relPath, new URL('./', location.href)).href;
  }
  function encodeRel(rel) {
    return String(rel || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }
  function fileUrlFor(rel, root) {
    let norm = String(root || DEFAULT_ROOT).replace(/\\/g, '/').replace(/\/+$/, '');
    let prefix;
    const m = /^([A-Za-z]):\/(.*)$/.exec(norm);
    if (m) prefix = 'file:///' + m[1] + ':/' + m[2].split('/').filter(Boolean).map(encodeURIComponent).join('/');
    else prefix = 'file://' + norm.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return prefix + '/' + encodeRel(rel);
  }
  function mediaUrl(rel, root) {
    if (isHttp()) return apiUrl('__media/' + encodeRel(rel));
    return fileUrlFor(rel, root);
  }

  let manifestPromise = null;
  let manifestCache = null;
  async function loadManifest() {
    let m = null;
    if (isHttp()) {
      try {
        const r = await fetch(apiUrl('__materials'), { cache: 'no-store' });
        if (r.ok) m = await r.json();
      } catch { /* 后端不可用 → 回退到静态清单 */ }
    }
    if (!m && window.__TELA_MATERIALS__) m = window.__TELA_MATERIALS__;
    if (!m) m = { schema: 1, materialRoot: DEFAULT_ROOT, counts: { total: 0 }, items: [] };
    manifestCache = m;
    return m;
  }
  function ready() {
    if (!manifestPromise) manifestPromise = loadManifest().catch(() => ({ schema: 1, materialRoot: DEFAULT_ROOT, counts: { total: 0 }, items: [] }));
    return manifestPromise;
  }
  function manifest() { return manifestCache; }
  function materialRoot() { return (manifestCache && manifestCache.materialRoot) || DEFAULT_ROOT; }
  function toAssets(items) {
    const root = materialRoot();
    return (items || []).map((it) => Object.assign({}, it, { url: mediaUrl(it.rel, root) }));
  }

  window.TelaStore = { ready, manifest, materialRoot, toAssets, mediaUrl, apiUrl, isHttp, DEFAULT_ROOT };
})();
