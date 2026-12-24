/* tela-store.js — 导演台数据层
 * M1：真实素材清单加载 / URL 解析
 *   file:// 模式：用 <script src="data/materials.js"> 注入的 window.__TELA_MATERIALS__，媒体 URL 直接指向 file:///D:/资料/AI素材/...
 *   http(s) 模式：GET <页面目录>/__materials 取动态清单，媒体经 <页面目录>/__media/<相对路径> 流式（Range）返回
 * M2：参数配置持久化
 *   http(s)：GET/POST <页面目录>/__state（真实落盘 config/tela-director-state.json，原子写）
 *   file://：localStorage 镜像 qstudio.tela.state.v1（验收兜底；没有磁盘后端）
 *   自动保存：450ms 轮询快照签名变化 → 650ms 防抖 saveNow；beforeunload 尽力刷新；顶部「保存状态 / 导出参数文件 / 导入参数文件」手动入口
 * 不复制、不搬移用户素材；清单里只有相对路径/名字/参数摘要。
 */
(function () {
  'use strict';
  const DEFAULT_ROOT = 'D:/资料/AI素材';
  const STATE_LS = 'qstudio.tela.state.v1';
  const PANEL_LS = 'qstudio.pw.tela.v1';
  const TL_NAME_KEY = 'qstudio.tl.name';
  // 有后端模式：除了 file://（浏览器直接打开本地文件）以外都算——包括 DSH 桌面版的 Electron 自定义协议
  // dsh-app://app/...（它由 DSH 内部协议代理到插件后端；旧判断只认 http/https，把 dsh-app 误当 file://，
  // 于是生成 file:///D:/... 直链被 Electron 拦截 →「Not allowed to load local resource」素材全碎图/黑卡）。
  const isHttp = () => location.protocol !== 'file:';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { } };
  const toast = (m) => { try { if (typeof window.toast === 'function') window.toast(m); } catch { } };

  function apiUrl(relPath) { return new URL(relPath, new URL('./', location.href)).href; }
  function encodeRel(rel) { return String(rel || '').split('/').filter(Boolean).map(encodeURIComponent).join('/'); }
  function fileUrlFor(rel, root) {
    let norm = String(root || DEFAULT_ROOT).replace(/\\/g, '/').replace(/\/+$/, '');
    let prefix;
    const m = /^([A-Za-z]):\/(.*)$/.exec(norm);
    if (m) prefix = 'file:///' + m[1] + ':/' + m[2].split('/').filter(Boolean).map(encodeURIComponent).join('/');
    else prefix = 'file://' + norm.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return prefix + '/' + encodeRel(rel);
  }
  function mediaUrl(rel, rootOrItem) {
    const item = rootOrItem && typeof rootOrItem === 'object' ? rootOrItem : null;
    if (item && item.rootKey) { // 产出库(gen)项：rel 带 alias 前缀，取裸文件名解析到各自根
      const bare = String(item.file || rel.split('/').pop());
      return isHttp() ? apiUrl('__media/' + item.rootKey + '/' + encodeRel(bare)) : fileUrlFor(bare, item.genRoot || '');
    }
    return isHttp() ? apiUrl('__media/' + encodeRel(rel)) : fileUrlFor(rel, (!item && typeof rootOrItem === "string" && rootOrItem) ? rootOrItem : materialRoot());
  }

  let manifestPromise = null;
  let manifestCache = null;
  /* 清单缓存：刷新页面先用 sessionStorage 短 TTL 清单立即渲染，后台再静默拉最新，
     消除「打开后约 1 秒才出图」；生成/导入后 reloadManifest 强制清缓存重扫。 */
  const MF_TTL = 20000;
  const mfKey = () => 'qstudio.tela.manifest.v1|' + (typeof DEFAULT_ROOT !== 'undefined' ? DEFAULT_ROOT : '');
  function readMfCache(){
    try { const raw = sessionStorage.getItem(mfKey()); if(!raw) return null;
      const o = JSON.parse(raw); if(!o || !o.m || !Array.isArray(o.m.items) || Date.now() - o.t > MF_TTL) return null;
      return o.m;
    } catch { return null; }
  }
  function writeMfCache(m){ try { sessionStorage.setItem(mfKey(), JSON.stringify({ t: Date.now(), m })); } catch { } }
  function clearMfCache(){ try { sessionStorage.removeItem(mfKey()); } catch { } }
  async function loadManifest() {
    let m = null;
    if (isHttp()) {
      try { const r = await fetch(apiUrl('__materials'), { cache: 'no-store' }); if (r.ok) m = await r.json(); } catch { /* 回退静态清单 */ }
    }
    if (!m && window.__TELA_MATERIALS__) m = window.__TELA_MATERIALS__;
    if (!m) m = { schema: 1, materialRoot: DEFAULT_ROOT, counts: { total: 0 }, items: [] };
    manifestCache = m;
    if (isHttp() && m && (!m.__fromCache)) writeMfCache(m);
    return m;
  }
  function ready() {
    if (!manifestPromise) {
      const cached = readMfCache();
      if (cached) {
        manifestCache = cached;
        manifestPromise = Promise.resolve(cached); // 立即出图，不等后端全量扫描
        loadManifest().then(fresh => { if (fresh && JSON.stringify(fresh.items) !== JSON.stringify(cached.items)) {
          manifestCache = fresh; window.dispatchEvent(new CustomEvent('tela-manifest-updated', { detail: fresh }));
        } }).catch(() => { });
      } else {
        manifestPromise = loadManifest().catch(() => ({ schema: 1, materialRoot: DEFAULT_ROOT, counts: { total: 0 }, items: [] }));
      }
    }
    return manifestPromise;
  }
  async function reloadManifest() {
    manifestPromise = null; manifestCache = null;
    clearMfCache();
    return ready(); // 生成完重新拉 __materials，新视频/同名 JSON 立即入架
  }
  function manifest() { return manifestCache; }
  function materialRoot() { return (manifestCache && manifestCache.materialRoot) || DEFAULT_ROOT; }
  function toAssets(items) {
    return (items || []).map((it) => Object.assign({}, it, { url: mediaUrl(it.rel, it) }));
  }

  /* ================= M2：参数配置快照 ================= */
  function buildSnapshot() {
    const assets = S.all || [];
    const urlToId = new Map(assets.map((a) => [a.url, a.id]));
    const tok = (u) => { if (typeof u !== 'string') return u; const id = urlToId.get(u); return id ? 'tela-asset://' + id : u; };
    const clipSave = (c) => { const o = Object.assign({}, c); o.versions = (c.versions || []).map(tok); return o; };
    const manifestItems = (manifestCache && manifestCache.items) || [];
    const have = new Set(assets.map((a) => a.id));
    const removed = manifestItems.filter((it) => !have.has(it.id)).map((it) => it.id);
    const scriptEl = document.getElementById('scriptBox');
    const tags = (typeof TAGS !== 'undefined') ? TAGS.map((t) => [t[0], t[1]]) : [];
    const st = {
      clips: (S.clips || []).map(clipSave),
      clips2: (S.clips2 || []).map(clipSave),
      auds: (S.auds || []).map((a) => Object.assign({}, a, { url: tok(a.url) })),
      subs: (S.subs || []).map((s) => ({ id: s.id, start: s.start, dur: s.dur, text: s.text, sel: !!s.sel })),
      marks: (S.marks || []).map((m) => ({ id: m.id, t: m.t })),
      refs: (S.refs || []).map((r) => ({ id: r.id, name: r.name, url: tok(r.url), sel: !!r.sel })),
      zoom: S.zoom, playT: S.playT, pass: S.pass, seed: S.seed,
      trackState: JSON.parse(JSON.stringify(S.trackState || {})), trackSolo: S.trackSolo || null,
      scriptText: scriptEl ? scriptEl.value : (typeof S !== 'undefined' && typeof S.scriptText === 'string' ? S.scriptText : ''), // 非提示词页时 #scriptBox 不在 DOM，回落 S.scriptText，避免自动保存把提示词写空
      caseCovers: S.caseCovers || {}, // 视频提示词案例的生成预览图（短标题→PNG dataURL）
      tags: { used: tags, cat: (typeof tagCat !== 'undefined' ? tagCat : 'all') },
      removedMaterialIds: removed,
      favs: (S.favs && Array.from(S.favs)) || [],
      imported: ((S.all || []).filter((a) => a.importedAt).map((a) => ({ id: a.id, name: a.name, kind: a.kind, subtype: a.subtype, size: a.size || 0, importedAt: a.importedAt }))),
      ui: { panelLayout: lsGet(PANEL_LS), tlName: lsGet(TL_NAME_KEY), gcell: lsGet('qstudio.tela.gcell'), sort: lsGet('qstudio.tela.sort'), sortDir: lsGet('qstudio.tela.sortDir'), layout: lsGet('qstudio.tela.layout') }, // 批次D1：缩略图布局三选持久
    };
    return { schema: 1, materialRoot: materialRoot(), state: st };
  }
  function buildEnvelope() { return Object.assign({}, buildSnapshot(), { savedAt: new Date().toISOString() }); }

  /* ================= M2：还原 ================= */
  function applyStateToMemory(st) {
    if (!st || typeof st !== 'object') return false;
    const items = (manifestCache && manifestCache.items) || [];
    const removed = new Set(Array.isArray(st.removedMaterialIds) ? st.removedMaterialIds : []);
    const allAssets = toAssets(items);
    const assets = allAssets.filter((a) => !removed.has(a.id));
    S.all = assets;
    // token 解析用全量清单：即使用户把某素材从媒体架删掉，已有片段/音频仍能解析回真实 URL（与删除前会话内行为一致）
    const map = new Map(allAssets.map((a) => [a.id, a.url]));
    const detok = (u) => { if (typeof u === 'string' && u.indexOf('tela-asset://') === 0) { const id = u.slice('tela-asset://'.length); return map.get(id) || u; } return u; };
    const clipIn = (c) => { const o = Object.assign({}, c); o.versions = (c.versions || []).map(detok); return o; };
    S.clips.length = 0; (st.clips || []).forEach((c) => S.clips.push(clipIn(c)));
    S.clips2.length = 0; (st.clips2 || []).forEach((c) => S.clips2.push(clipIn(c)));
    S.auds.length = 0; (st.auds || []).forEach((a) => { const o = Object.assign({}, a); o.url = detok(a.url); S.auds.push(o); });
    try { if(window.TLEnsureAudLanes) window.TLEnsureAudLanes(); } catch { } // 多音频轨：先登记动态轨 key，再还原 trackState
    S.subs.length = 0; (st.subs || []).forEach((s) => S.subs.push(Object.assign({}, s)));
    S.marks = (st.marks || []).map((m) => Object.assign({}, m));
    S.refs.length = 0; (st.refs || []).forEach((r) => { const o = Object.assign({}, r); o.url = detok(r.url); S.refs.push(o); });
    S.zoom = Number.isFinite(st.zoom) ? Math.max(4, Math.min(80, st.zoom)) : 18;
    S.playT = Number.isFinite(st.playT) ? Math.max(0, st.playT) : 0;
    S.pass = st.pass === 1 ? 1 : 2;
    if (Number.isFinite(st.seed)) S.seed = st.seed;
    TK_KEYS.forEach((k) => {
      const base = { locked: false, hidden: false, muted: false };
      const src = (st.trackState && st.trackState[k]) || {};
      S.trackState[k] = Object.assign(base, { locked: !!src.locked, hidden: !!src.hidden, muted: !!src.muted });
    });
    S.trackSolo = TK_KEYS.includes(st.trackSolo) ? st.trackSolo : null;
    if (typeof TAGS !== 'undefined' && st.tags && Array.isArray(st.tags.used)) {
      TAGS.length = 0;
      st.tags.used.forEach((t) => { if (Array.isArray(t) && t.length >= 2) TAGS.push([t[0], t[1]]); });
    }
    if (typeof tagCat !== 'undefined') { try { tagCat = (st.tags && typeof st.tags.cat === 'string') ? st.tags.cat : 'all'; } catch { } }
    S.scriptText = typeof st.scriptText === 'string' ? st.scriptText : '';
    S.caseCovers = (st.caseCovers && typeof st.caseCovers === 'object') ? st.caseCovers : {};
    S.favs = new Set(Array.isArray(st.favs) ? st.favs : []);
    S.importedMeta = Array.isArray(st.imported) ? st.imported : [];
    S._copy = null;
    // 旧 id 之上抬高 uid 计数，防新片段/字幕/标记撞 id
    let maxId = 0;
    const scanId = (arr) => (arr || []).forEach((x) => { if (typeof x.id === 'number' && Number.isFinite(x.id)) maxId = Math.max(maxId, x.id); });
    [S.clips, S.clips2, S.auds, S.subs, S.marks, S.refs].forEach(scanId);
    if (window.ensureUidAbove) window.ensureUidAbove(maxId);
    // 面板布局 / 时间轴名：localStorage + 若与运行中的面板状态不同则用 PaneWins.applyState 应用
    if (st.ui && typeof st.ui === 'object') {
      const before = lsGet(PANEL_LS);
      if (typeof st.ui.panelLayout === 'string') lsSet(PANEL_LS, st.ui.panelLayout);
      if (typeof st.ui.tlName === 'string') lsSet(TL_NAME_KEY, st.ui.tlName);
      if (typeof st.ui.gcell === 'string') lsSet('qstudio.tela.gcell', st.ui.gcell);
      if (typeof st.ui.sort === 'string') lsSet('qstudio.tela.sort', st.ui.sort);
      if (typeof st.ui.sortDir === 'string') lsSet('qstudio.tela.sortDir', st.ui.sortDir);
      if (typeof st.ui.layout === 'string') lsSet('qstudio.tela.layout', st.ui.layout); // 批次D1：media.js 在脚本期读该键应用 --cardAR
      if (typeof st.ui.panelLayout === 'string' && st.ui.panelLayout !== before && window.PaneWins && typeof window.PaneWins.applyState === 'function') {
        try { window.PaneWins.applyState(JSON.parse(st.ui.panelLayout)); } catch { }
      }
    }
    return true;
  }

  let restoredFrom = null;
  let lastSavedAt = null;
  let initialized = false;
  let suppress = true;
  let autosaveTimer = null;
  let pollTimer = null;
  let lastSig = '';
  let saving = false;
  let pendingSave = false;
  let badgeEl = null;
  let saveWrap = null;
  let dirty = false;
  let explicitDirty = false; // 批次C 返修②根治：区分「用户操作显式脏」与「签名漂移脏」（外部清 localStorage/IDB、跨页清档引起的签名变化）——后者在存档已被清除时不得自动回写新存档（尊重清档，杜绝跨页复活）
  let started = false;
  let badgeMode = 'ready';
  let badgeTs = null;
  /* 批次C 返修②：还原链「落定」信号——restoreIntoState 无论命中/落空都会 resolve；
     media.js 的 IDB 复活等它之后再决策（importedMeta 白名单与 S.all 都已就位），
     杜绝「白名单未就位=全放行」与「库开得太早给外部清库挂 blocked 连接」两个竞态 */
  let _restoreSettledFn = null;
  const restoreSettledP = new Promise((r) => { _restoreSettledFn = r; });
  setTimeout(() => { if (_restoreSettledFn) { _restoreSettledFn(); _restoreSettledFn = null; } }, 9000); // 兜底 9 秒强制落定（永不悬挂）
  function settleRestoreGate() { if (_restoreSettledFn) { _restoreSettledFn(); _restoreSettledFn = null; } }

  async function restoreIntoState() {
    let env = null, source = null;
    if (isHttp()) {
      try {
        const r = await fetch(apiUrl('__state'), { cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (j && j.ok && j.exists && j.state && typeof j.state === 'object') { env = j; source = 'disk'; }
          else if (j && j.corrupt) console.warn('[tela] state file corrupt — fallback to default/mirror');
        }
      } catch { /* 无后端 → 尝试本地镜像 */ }
    }
    if (!env) {
      const raw = lsGet(STATE_LS);
      if (raw) { try { const j = JSON.parse(raw); if (j && j.state && typeof j.state === 'object') { env = j; source = 'mirror'; } } catch { } }
    }
    if (!env) { settleRestoreGate(); return false; } // 无存档路径同样落定（showcase 场景）
    await ready(); // 批次C 加固：还原依赖 manifestCache——无论哪个调用方/脚本链提前触发还原，先保证清单就绪（否则 S.all 会被赋成空清单）
    try {
      applyStateToMemory(env.state);
      restoredFrom = source;
      lastSavedAt = env.savedAt || null;
      try { lastSig = JSON.stringify(buildSnapshot()); } catch { } // 批次C 修复：还原即基线复位——防止「还原改变 S → 签名轮询判脏 → 把刚还原的现场再写回存档」的回写循环（clear 后复活毒档的根源）
      settleRestoreGate();
      return true;
    } catch (e) { console.warn('[tela] restore failed', e); settleRestoreGate(); return false; }
  }

  /* ================= M2：保存 ================= */
  function formatClock(ts) {
    if (!ts) return '';
    try { const d = new Date(ts); return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('zh-CN', { hour12: false }); } catch { return ''; }
  }
  function setBadge(mode, ts) {
    badgeMode = mode; badgeTs = ts || null;
    if (!badgeEl) return;
    badgeEl.dataset.state = mode;
    const hhmm = formatClock(ts);
    const map = {
      pending: '● 有改动待保存', saving: '… 保存中', saved: '✓ 已保存 ' + hhmm,
      mirror: '✓ 本地镜像 ' + hhmm, restored: '✓ 已还原 · 自动保存开', ready: '● 自动保存开',
      mirrorOnly: '● 本地镜像保存开（file://)',
    };
    badgeEl.textContent = map[mode] || mode;
    badgeEl.title = (restoredFrom === 'disk' ? '存档来源：磁盘 config/tela-director-state.json' : restoredFrom === 'mirror' ? '存档来源：浏览器本地镜像（file:// 或后端不可用）' : '自动保存：操作后约 0.65 秒写入；点「保存状态」立即写');
  }
  function isSeedFallback() {
    // main.js 的 init() 失败会走 seed() 演示兜底（主角/背景2/对手A 三张假参考 + S.all 空）——兜底演示数据绝不能进用户存档（批次C 实测它正是「removed 全量假档」的来源之一）
    try { return S.refs && S.refs.length === 3 && S.refs[0] && S.refs[0].name === '主角' && S.refs[1] && S.refs[1].name === '背景2' && (!S.all || !S.all.some(a => a && (a.file || /^file:/.test(String(a.url || ''))))); } catch { return false; }
  }
  function isUnapplied() {
    // init 竞态半空窗（await 清单未完、seed 未跑/跑半）：清单里明明有真实素材，媒体架却没有任何真实 file:/blob: 资产，
    // 或三张参考全是 seed 占位签名（假名+data: 占位图）——此窗口的自动保存只会写「removed 全量」假档，一律拦截（手动「保存状态」不受限）
    try {
      const items = (manifestCache && manifestCache.items) || [];
      if (items.length < 4) return false;
      const realAssets = (S.all || []).some(a => a && (a.file || /^file:/.test(String(a.url || '')) || /^blob:/.test(String(a.url || ''))));
      const seedNames = ['主角', '背景2', '对手A'];
      const fakeRefs = S.refs && S.refs.length === 3 && S.refs.every(r => r && seedNames.indexOf(r.name) >= 0 && /^data:/.test(String(r.url || '')));
      return !realAssets || !!fakeRefs;
    } catch { return false; }
  }
  async function saveNow(manual) {
    if (!initialized && !manual) return { ok: false, skipped: true };
    if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null; } // 手动保存也吃掉待触发的防抖定时器，免得重复写/清完又回写
    if (!manual && !explicitDirty && !lsGet(STATE_LS)) { dirty = false; return { ok: true, skipped: true, reason: 'drift-only + archive cleared' } } // 漂移型自动保存：外部已清存档 → 不新建
    if (!manual && (isSeedFallback() || isUnapplied())) { dirty = false; explicitDirty = false; return { ok: true, skipped: true, reason: 'seed/unapplied window (demo & half-built state never persisted)' } }
    const env = buildEnvelope();
    try { lsSet(STATE_LS, JSON.stringify(env)); } catch { }
    try { lastSig = JSON.stringify(buildSnapshot()); } catch { }
    setBadge('saving');
    if (!isHttp()) {
      lastSavedAt = env.savedAt;
      dirty = false;
      explicitDirty = false;
      setBadge('mirror', env.savedAt);
      if (manual) toast('参数配置已保存到本地镜像（file:// 模式；刷新/重开可恢复）');
      return { ok: true, mode: 'mirror', savedAt: env.savedAt };
    }
    if (saving) { pendingSave = true; return { ok: true, mode: 'pending' }; }
    saving = true;
    let result;
    try {
      const r = await fetch(apiUrl('__state'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(env), cache: 'no-store' });
      let j = {}; try { j = await r.json(); } catch { }
      if (!r.ok || !j.ok) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
      lastSavedAt = j.savedAt || env.savedAt;
      dirty = false;
      explicitDirty = false;
      setBadge('saved', lastSavedAt);
      if (manual) toast('参数配置已保存 → 磁盘文件（' + formatClock(lastSavedAt) + '）');
      result = j;
    } catch (e) {
      lastSavedAt = env.savedAt;
      setBadge('mirror', lastSavedAt);
      if (manual) toast('后端不可用 → 已保存到本地镜像（刷新仍可恢复）');
      result = { ok: false, mode: 'mirror', savedAt: lastSavedAt, error: String(e && e.message || e) };
    } finally {
      saving = false;
      dirty = false;
      explicitDirty = false;
      if (pendingSave) { pendingSave = false; setTimeout(() => { saveNow(false); }, 0); }
    }
    return result;
  }
  function markDirty(explicit) {
    if (!initialized || suppress) return;
    dirty = true;
    if (explicit !== false) explicitDirty = true; // 外部真实操作默认显式；poll 漂移传 false
    if (autosaveTimer) clearTimeout(autosaveTimer);
    setBadge('pending');
    autosaveTimer = setTimeout(() => { autosaveTimer = null; saveNow(false); }, 650);
  }
  function pollChanges() {
    if (!initialized || suppress || saving) return;
    try {
      const sig = JSON.stringify(buildSnapshot());
      if (sig !== lastSig) {
        lastSig = sig;
        if (!explicitDirty && !lsGet(STATE_LS)) return; // 仅漂移且存档已被外部清掉：不排保存——测试/用户清档后复活毒档的总根
        markDirty(false); // 签名漂移 ≠ 用户操作：不许把显式位带上去
      }
    } catch { }
  }
  function flushBeforeUnload() {
    if (!initialized) return;
    try {
      // 不止看 dirty：输入框刚改完还没轮到 450ms 轮询时也能在关闭前保存（比较当前快照签名）
      const sig = JSON.stringify(buildSnapshot());
      if (!dirty && sig === lastSig) return;
      if (!explicitDirty && !lsGet(STATE_LS)) { dirty = false; return; } // 漂移型且存档已清：卸载时同样不复活
      if (isSeedFallback() || isUnapplied()) { dirty = false; return; } // 卸载兜底也不写演示/半空数据
      const env = buildEnvelope();
      lastSig = sig;
      lsSet(STATE_LS, JSON.stringify(env));
      if (isHttp()) fetch(apiUrl('__state'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(env), keepalive: true, cache: 'no-store' }).catch(() => { });
      lastSavedAt = env.savedAt;
      dirty = false;
    } catch { }
  }

  /* ================= M2：手动入口（右上角 保存状态 / 导出参数文件 / 导入参数文件） ================= */
  let importInput = null;
  function exportStateFile() {
    const env = buildEnvelope();
    const blob = new Blob([JSON.stringify(env, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    const fname = 'tela-director-state-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch { } a.remove(); }, 1200);
    toast('已导出参数文件：' + fname);
    return fname;
  }
  async function importEnvelope(env, opts) {
    if (!env || typeof env !== 'object' || env.schema !== 1 || !env.state || typeof env.state !== 'object') throw new Error('不是有效的导演台参数文件（需要 schema:1 + state）');
    try { await saveNow(true); } catch { } // 先尽量存一份当前现场到镜像/后端（失败不阻塞导入）
    const record = Object.assign({}, buildSnapshot(), { savedAt: new Date().toISOString(), state: env.state });
    try { lsSet(STATE_LS, JSON.stringify(record)); } catch { }
    if (isHttp()) {
      try { await fetch(apiUrl('__state'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record), cache: 'no-store' }); } catch { }
    }
    if (!opts || opts.reload !== false) location.reload();
    return true;
  }
  function injectControls() {
    if (saveWrap) return;
    const bar = document.querySelector('.tdm-status');
    if (!bar) { setTimeout(injectControls, 60); return; } // init 可能早于 TdMenu.buildBar：等顶栏出现再挂
    const css = document.createElement('style');
    css.textContent = [
      '.tela-save{display:inline-flex;align-items:center;gap:4px;flex:none}',
      '.tela-sbtn{border:1px solid var(--line,#2a2a33);background:#1c1c22;color:#c7cfdd;font-size:11px;padding:3px 7px;border-radius:6px;cursor:pointer;white-space:nowrap}',
      '.tela-sbtn:hover{color:#fff;border-color:var(--cyan,#22d3ee)}',
      '.tela-sbadge{font-size:10.5px;color:#8a93a6;white-space:nowrap}',
      '.tela-sbadge[data-state="saved"],.tela-sbadge[data-state="restored"]{color:#34d399}',
      '.tela-sbadge[data-state="pending"],.tela-sbadge[data-state="saving"]{color:#f5b942}',
      '.tela-sbadge[data-state="mirror"]{color:#a5b4fc}',
      '@media(max-width:820px){.tela-save{display:none!important}}', // 窄窗顶栏放不下：手动保存区收起（自动保存仍在），不让顶栏撑出横向滚动
    ].join('');
    document.head.appendChild(css);
    saveWrap = document.createElement('span');
    saveWrap.className = 'tela-save';
    saveWrap.innerHTML = '<button type="button" class="tela-sbtn" id="btnSaveState" title="立即把当前操作现场写入参数配置文件">保存状态</button>'
      + '<button type="button" class="tela-sbtn" id="btnExportState" title="导出参数文件（.json）">导出参数文件</button>'
      + '<button type="button" class="tela-sbtn" id="btnImportState" title="导入之前导出的参数文件并恢复现场">导入参数文件</button>'
      + '<span class="tela-sbadge" id="telaSaveBadge"></span>';
    bar.insertBefore(saveWrap, bar.firstChild);
    badgeEl = saveWrap.querySelector('#telaSaveBadge');
    setBadge(badgeMode, badgeTs); // 把挂载前就绪的状态（已还原/自动保存开）显示出来
    saveWrap.querySelector('#btnSaveState').onclick = () => { saveNow(true); };
    saveWrap.querySelector('#btnExportState').onclick = () => { exportStateFile(); };
    saveWrap.querySelector('#btnImportState').onclick = () => {
      if (!importInput) {
        importInput = document.createElement('input'); importInput.type = 'file'; importInput.accept = '.json,application/json'; importInput.style.display = 'none'; importInput.id = 'telaImportFile';
        importInput.onchange = async () => {
          try { const f = importInput.files && importInput.files[0]; if (!f) return; const env = JSON.parse(await f.text()); await importEnvelope(env, { reload: true }); }
          catch (e) { toast('导入失败：' + (e && e.message || e)); }
          importInput.value = '';
        };
        document.body.appendChild(importInput);
      }
      importInput.click();
    };
  }
  function afterInit() {
    const start = () => {
      if (started) return;
      started = true;
      initialized = true; suppress = false; dirty = false;
      injectControls();
      try { lastSig = JSON.stringify(buildSnapshot()); } catch { } // 基线在 PaneWins/TdMenu 启动之后取：刚打开不算改动，不会凭空写存档
      if (!pollTimer) pollTimer = setInterval(pollChanges, 450);
      window.addEventListener('beforeunload', flushBeforeUnload);
      window.addEventListener('pagehide', flushBeforeUnload);
      if (restoredFrom) setBadge('restored');
      else if (!isHttp()) setBadge('mirrorOnly');
      else setBadge('ready');
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0), { once: true });
    else setTimeout(start, 0);
  }

  window.TelaStore = {
    ready, reloadManifest, manifest, materialRoot, toAssets, mediaUrl, apiUrl, isHttp, DEFAULT_ROOT,
    mediaBlobUrl, // 供 media.js 预览前先取鉴权 blob（避免 __media 直链 401 / src 被异步换掉导致 play() 被 abort）
    restoreIntoState, afterInit, applyStateToMemory, buildSnapshot, buildEnvelope, saveNow, markDirty, exportStateFile, importEnvelope,
    whenRestoreSettled: () => restoreSettledP, // 批次C 返修②：还原链落定信号——media.js 的 IDB 复活时序闸门
    STATE_LS_KEY: STATE_LS, PANEL_LS_KEY: PANEL_LS,
    info: () => ({ restoredFrom, lastSavedAt, initialized, mode: isHttp() ? 'http' : 'file' }),
  };

  /* ================= 预览显示修复（DSH 插件内鉴权碎图） =================
   * 现象：浏览器直接 file:// 打开导演台时图片/素材预览正常；在 DSH 插件 iframe 内碎图。
   * 根因（见 ui/panels/common.js:1193）：DSH 接口需要鉴权，<img>/<video> 的 src 子资源
   * 请求带不了鉴权头 → __media 返回 401 → 碎图；同源 fetch 可带鉴权，故走 fetch→Blob→blob: URL。
   * 环境自动判断：file://（浏览器打开）= 原 fileUrlFor 直链零改动；http(s)（DSH 插件打开）= 启用本修补器。
   * 只替换指向 __media/ 的预览加载，不改任何数据层的 url 字符串/快照/持久化，失败回退原地址，绝不删功能。
   */
  const blobUrlCache = new Map();
  function mediaBlobUrl(url) {
    if (!isHttp() || typeof url !== 'string' || !url.includes('__media/')) return Promise.resolve(url);
    if (url.startsWith('blob:') || url.startsWith('data:')) return Promise.resolve(url);
    if (!blobUrlCache.has(url)) {
      const p = fetch(url, { credentials: 'same-origin' })
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
        .then(b => URL.createObjectURL(b))
        .catch(() => url); // 失败保留原地址，不删预览入口
      blobUrlCache.set(url, p);
    }
    return blobUrlCache.get(url);
  }
  function patchPreviewEl(el) {
    if (!el || (el.tagName !== 'IMG' && el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO')) return;
    const attr = el.hasAttribute('data-src') ? 'data-src' : (el.hasAttribute('src') ? 'src' : null);
    if (!attr) return;
    const raw = el.getAttribute(attr);
    if (!raw || raw.startsWith('blob:') || raw.startsWith('data:') || !raw.includes('__media/')) return;
    // 同一元素 data-src → src 会先后出现同一个原地址（media.js 先读 data-src 再赋 src），
    // 防重入必须按「属性名|原地址」判定，不能只按原地址（否则 src 那步被上一次 data-src 的标记挡掉 → 视频仍走 401 直链碎掉）
    const stamp = attr + '|' + raw;
    if (el.dataset.mPreviewPatched === stamp) return;
    el.dataset.mPreviewPatched = stamp;
    if (attr === 'src') el.removeAttribute('src'); // 先撤掉会 401 直链，避免碎图闪烁
    mediaBlobUrl(raw).then(blobUrl => {
      if (!el.isConnected) return;
      if (blobUrl === raw) { // fetch 失败：回退原地址，不删预览
        if (attr === 'src' && el.getAttribute('src') !== raw) el.setAttribute('src', raw);
        return;
      }
      const setSrc = () => {
        if (el.getAttribute('src') === blobUrl) return;
        el.setAttribute('src', blobUrl);
        if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') {
          try { el.load(); } catch { }
          // 监视器素材预览/卡片悬停试播：原先因 401 失败而没播起来的，blob 就位后补一次自动播放
          if (el.tagName === 'VIDEO' && el.preload === 'auto' && typeof el.play === 'function') {
            try { const pr = el.play(); if (pr && pr.catch) pr.catch(() => { }); } catch { }
          }
        }
      };
      if (attr === 'data-src') {
        if (el.hasAttribute('data-src')) el.setAttribute('data-src', blobUrl); // 改 data-src：media.js 之后再读即 blob，免二次请求
        // media.js 可能已抢先读走原地址写进 src 并移除了 data-src：把 src 也换成 blob
        if (el.getAttribute('src') === raw) setSrc();
        return;
      }
      setSrc();
    });
  }
  function patchPreviewTree(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('img,video,audio').forEach(patchPreviewEl);
  }
  if (isHttp()) {
    const install = () => {
      patchPreviewTree(document);
      let scheduled = false;
      const queue = () => { if (scheduled) return; scheduled = true; setTimeout(() => { scheduled = false; patchPreviewTree(document); }, 0); };
      const mo = new MutationObserver(muts => {
        for (const m of muts) {
          if (m.type === 'attributes') patchPreviewEl(m.target);
          else if (m.addedNodes) m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches('img,video,audio')) patchPreviewEl(n); patchPreviewTree(n); } });
        }
        queue();
      });
      mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'data-src'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
    else install();
  }
  window.TelaStore.mediaBlobUrl = mediaBlobUrl;
})();
