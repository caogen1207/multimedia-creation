'use strict';
/* ================= 媒体架（批次B：剪映式素材系统） =================
   顶行 = 来源/语境维：全部｜片段｜收藏｜导入(动作位)；左列 = 类型维：全部/图片/视频/音乐/语音/角色/场景/道具/构图。
   两维求交 + 名字检索(S.q)。「已用」不再作筛选项，只留卡片角标(P1)。收藏 localStorage 持久 + M2 快照同步。 */
(function injectStyle(){
  const st = document.createElement('style');
  st.textContent = ''
    + '.favmark{position:absolute;top:2px;left:3px;z-index:3;font-size:12px;color:#f5b942;text-shadow:0 1px 2px #000}'
    + '.m-import-menu{position:fixed;z-index:60;background:#181d23;border:1px solid var(--line);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:4px;box-shadow:0 8px 24px rgba(0,0,0,.5)}'
    + '.m-import-menu button{border:none;background:#222831;color:#dfe9ef;font-size:12px;padding:7px 12px;border-radius:6px;cursor:pointer;text-align:left;white-space:nowrap}'
    + '.m-import-menu button:hover{background:#2b333d}'
    + '.m-import-menu .mi-head{color:#8a97a3;font-size:11px;padding:2px 4px;letter-spacing:.5px}';
  document.head.appendChild(st);
})();

/* 批次D2-6：「参考图片·本段用」常驻板块退役——参考图的展示/增删/勾选全部迁入「片段」视图（clipRefsHead/clipRefsGrid，
   选中时间轴片段自动切来时可见）；卡片右键新增「＋ 加为当前片段参考」。S.refs 数据与 Picture 引用语义不变。 */
function refCardEl(r, idx){
  const d = document.createElement('div');
  d.className = 'card' + (r.sel ? ' sel' : '');
  d.innerHTML = '<div class="thumb"><img src="' + esc(r.url) + '" alt="' + esc(r.name || '') + '"></div><span class="num">' + (idx + 1) +
    '</span>' + nameRowHtml(r.name) + '<span class="del">&#10005;</span>';
  d.onclick = e => {
    if(e.target.classList.contains('del')){
      S.refs = S.refs.filter(x => x !== r);
    } else {
      r.sel = !r.sel;
    }
    renderRefs(); if(window.TelaStore) TelaStore.markDirty();
  };
  return d;
}
function renderRefs(){
  const head = $('clipRefsHead'), g = $('clipRefsGrid');
  // 需求②：原「片段参考图·当前段用」独立板块退役，「引用」视图统一用 #allGrid 渲染
  if(head) head.hidden = true;
  if(g) g.hidden = true;
}

function isUsedAsset(a){ return S.clips.concat(S.clips2).some(c => c.srcId === a.id) || S.auds.some(x => x.srcId === a.id || x.url === a.url); } // P1：已排进时间轴的素材标"已添加"（批次B起只作角标，不再是筛选项）

/* 需求②：「引用」视图 —— 点选素材卡记入 S.refSrcId，仅显示与该素材有可解释引用关系的素材。
   关系口径（近似且如实）：① 当前片段参考图集 S.refs 内同组项；② 时间轴片段/音频段直接引用该素材时，
   同片段的其它引用素材（refs / versions / 同起止音频对应的视频片段）。无明确关系则空态，不造数据。 */
function refSourceSet(){
  const ids = new Set(), urls = new Set();
  const src = S.all.find(a => a.id === S.refSrcId) || null;
  if(!src) return { ids, urls, hasSrc:false, note:'点选任意素材卡 —— 这里显示它引用到的关联素材（同一片段的参考图 / 时间轴引用关系）' };
  const put = r => { if(!r) return; if(r.id != null && r.id !== src.id) ids.add(r.id); if(r.url && r.url !== src.url) urls.add(r.url); };
  const clips = (S.clips || []).concat(S.clips2 || []);
  if((S.refs || []).some(r => r.url === src.url || r.name === src.name)) (S.refs || []).forEach(put);
  clips.forEach(c => {
    const hit = c.srcId === src.id || (c.versions || []).indexOf(src.url) >= 0;
    if(!hit) return;
    (c.refs || []).forEach(put);
    (c.versions || []).forEach(u => { if(u && u !== src.url) urls.add(u); });
    (S.refs || []).forEach(put);
  });
  (S.auds || []).forEach(a => {
    if(a.srcId === src.id || a.url === src.url){
      clips.forEach(c => { if(Math.abs(c.start - a.start) <= 0.5 && c.srcId != null && c.srcId !== src.id) ids.add(c.srcId); });
    }
  });
  return { ids, urls, hasSrc:true, note:'该素材暂无可判定的引用关系（仅按同片段参考图 / 时间轴引用关系判定，不造数据）' };
}
window.refSourceSet = refSourceSet;

/* —— 收藏（localStorage 持久；M2 快照里有 favs 数组，还原时覆盖 —— 见 tela-store） —— */
const FAV_LS = 'qstudio.tela.favs';
function loadFavs(){ try { const v = JSON.parse(localStorage.getItem(FAV_LS) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } }
function saveFavs(){ try { localStorage.setItem(FAV_LS, JSON.stringify(Array.from(S.favs || []))); } catch { } if(window.TelaStore) TelaStore.markDirty(); }
function isFav(a){ return !!S.favs && S.favs.has(a.id); }
function toggleFav(a){
  if(!S.favs) S.favs = loadFavs();
  if(!S.impFavs) S.impFavs = loadImpFavs();
  const on = !S.favs.has(a.id);
  if(on) S.favs.add(a.id); else S.favs.delete(a.id);
  if(a && a.impAbs){
    if(on){
      S.impFavs.set(a.id, { id: a.id, rel: a.impRel || '', name: a.name || '', kind: a.kind || 'img',
        dur: Number.isFinite(a.dur) ? a.dur : undefined, abs: a.impAbs, dir: a.impDir || '' });
    } else S.impFavs.delete(a.id);
    saveImpFavs();
  }
  saveFavs();
  if(S.src === 'import'){ if(window.renderImportView) renderImportView(); }
  else renderAll();
  toast(on ? '已收藏 ★（「收藏」视图可见）' : '已取消收藏');
}
window.toggleFav = toggleFav; // 批次C 右键菜单将调用
S.favs = loadFavs();

/* 导入文件夹视图里收藏的素材：不在 S.all 里，单独持久化完整元数据，
   供「收藏」页用同款卡片（makeImpCard）展示，跨刷新保留。 */
const IMP_FAV_LS = 'qstudio.tela.favImp';
function loadImpFavs(){
  const m = new Map();
  try { const a = JSON.parse(localStorage.getItem(IMP_FAV_LS) || '[]');
    if(Array.isArray(a)) a.forEach(r => { if(r && r.id && r.abs) m.set(r.id, r); });
  } catch { }
  return m;
}
function saveImpFavs(){
  try { localStorage.setItem(IMP_FAV_LS, JSON.stringify(Array.from((S.impFavs || new Map()).values()))); } catch { }
  if(window.TelaStore) TelaStore.markDirty();
}
S.impFavs = loadImpFavs();

/* —— 批次C：排序（5键×升降）+ 卡片缩放档位 + 时长徽章格式化 + 智能名称截断（保 头+…+尾+后缀） —— */
const SORT_LS = 'qstudio.tela.sort', SORTD_LS = 'qstudio.tela.sortDir', GCELL_LS = 'qstudio.tela.gcell';
function lsGetK(k){ try { return localStorage.getItem(k); } catch { return null; } }
function lsSetK(k, v){ try { localStorage.setItem(k, v); } catch { } }
function assetTs(a){ if(a._tsCached !== undefined) return a._tsCached; const raw = a.mtime || a.generatedAt || a.importedAt || null; let t = raw ? Date.parse(String(raw)) : NaN; if(!Number.isFinite(t)) t = 0; a._tsCached = t; return t; }
function extOf(n){ const m = String(n || '').match(/[^.]+$/); return m ? m[0].toLowerCase() : ''; }
const SORTERS = {
  created: (a, b) => assetTs(a) - assetTs(b),
  imported: (a, b) => ((a.importedAt ? Date.parse(a.importedAt) || 0 : 0) - (b.importedAt ? Date.parse(b.importedAt) || 0 : 0)) || (assetTs(a) - assetTs(b)),
  name: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh'),
  type: (a, b) => String(a.kind).localeCompare(String(b.kind)) || extOf(a.name).localeCompare(extOf(b.name)) || String(a.name || '').localeCompare(String(b.name || ''), 'zh'),
  dur: (a, b) => (Number.isFinite(a.dur) ? a.dur : 0) - (Number.isFinite(b.dur) ? b.dur : 0),
};
function sortAssets(arr){
  const f = SORTERS[S.sort] || SORTERS.created;
  const dir = S.sortDir === 'asc' ? 1 : -1;
  arr.sort((a, b) => dir * (f(a, b) || String(a.id).localeCompare(String(b.id))));
}
const GCELL_STEPS = [34, 45, 57, 71, 85, 90, 120, 160, 210]; // 批次D1-4：− 向下扩 5 档（34/45/57/71/85），34 为真正下限才禁用
function applyGridZoom(){ const g = $('allGrid'); if(g) g.style.setProperty('--gcell', (S.gcell || 90) + 'px'); const iv = $('importView'); if(iv) iv.style.setProperty('--gcell', (S.gcell || 90) + 'px'); }
function setGridZoom(v){ S.gcell = v; lsSetK(GCELL_LS, String(v)); applyGridZoom(); scheduleFit(); if(window.TelaStore) TelaStore.markDirty(); } // 卡宽一变 → 名称行可用宽一变：缩放后重算一轮中间省略（120ms 去抖）
function smartCutName(name, max){
  name = String(name || ''); const m = name.match(/\.[^.]{1,6}$/); const ext = m ? m[0] : ''; const stem = name.slice(0, name.length - ext.length);
  if(name.length <= max) return name;
  const budget = Math.max(8, max - ext.length - 1);
  const tailN = Math.min(5, Math.max(2, Math.floor(budget * 0.35))); const headN = budget - tailN;
  return stem.slice(0, headN) + '…' + stem.slice(stem.length - tailN) + ext;
}
function fmtDur(v){ if(!Number.isFinite(v) || v <= 0) return ''; const s = Math.round(v); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

/* —— 素材卡名称行（一行显示 + 省略「中间」）——
   名称行在缩略图【正下方】，white-space:nowrap 不换行；装不下时不是砍尾巴，而是「头部 + … + 尾部」，
   尾部优先保住有用信息（扩展名 .mp4/.png、时长串 00:05 / 22:35:49、末尾序号）。
   截断长度不写死字符数：用 canvas.measureText 按该卡名称行的实际可用宽二分求最大可容纳的头尾组合
   （字体度量走字号缓存，同一宽度的一组卡只取一次度量）。渲染后统一 fit；
   窗口缩放 / 侧栏折叠 / 网格 −＋ 缩放 后由 ResizeObserver + scheduleFit 重算一次。
   只改显示层：完整名称留在 data-full / title / aria-label，媒体架数据与拖拽数据一概不碰。 */
const NAME_ELL = '…';
const NAME_HEAD_MIN = 4;
let _nameCv = null;
const _nameW = new Map();
function nameCtx(font){ if(!_nameCv) _nameCv = document.createElement('canvas'); const c = _nameCv.getContext('2d'); if(c && c.font !== font) c.font = font; return c; }
function nameFontStr(el){ const cs = getComputedStyle(el); return [cs.fontStyle || '', cs.fontWeight || '', cs.fontSize || '10px', cs.fontFamily || 'sans-serif'].join(' ').trim(); }
function nameW(s, font){ const k = font + '\u0001' + s; const hit = _nameW.get(k); if(hit !== undefined) return hit; const c = nameCtx(font); const w = c ? c.measureText(s).width : s.length * 6; if(_nameW.size > 4000) _nameW.clear(); _nameW.set(k, w); return w; }
function nameTailKeep(stem, ext){ // 尾部优先保住的「有用信息」：时长串 → 末尾序号 → 只剩扩展名
  const t = stem.match(/\d{1,2}:\d{2}(?::\d{2})?$/); if(t) return t[0].length;
  const n = stem.match(/(#[0-9]{1,6}|[0-9]{2,6})$/); if(n) return n[0].length;
  return 0;
}
function fitMiddleName(name, room, font){
  name = String(name || ''); if(!name) return name;
  const wFull = nameW(name, font);
  if(wFull <= room) return name;                                  // 放得下就完整显示
  const extM = name.match(/\.[^.]{1,6}$/), ext = extM ? extM[0] : '';
  const stem = name.slice(0, name.length - ext.length);
  const ellW = nameW(NAME_ELL, font);
  const maxTail = Math.max(0, stem.length - NAME_HEAD_MIN);
  const avgW = Math.max(1, wFull / name.length);
  const budget = Math.max(NAME_HEAD_MIN + 2, Math.floor((room - ellW) / avgW));
  let tailN = Math.min(maxTail, Math.max(nameTailKeep(stem, ext), Math.floor(budget * 0.4))); // 尾 ≈ 预算 40%，且不少于时长串/序号
  while(tailN > 0){ // 收缩尾部直到「头(≥4) + … + 尾」确实装得下
    if(nameW(stem.slice(stem.length - tailN) + ext, font) + ellW + nameW(stem.slice(0, NAME_HEAD_MIN), font) <= room) break;
    tailN = Math.max(0, tailN - Math.max(1, Math.ceil(tailN / 4)));
  }
  const tailStr = tailN > 0 ? stem.slice(stem.length - tailN) + ext : ext;
  const left = room - ellW - nameW(tailStr, font);
  let lo = 0, hi = stem.length - tailN, headN = 0;                 // 二分头部
  while(lo <= hi){ const mid = (lo + hi) >> 1; if(nameW(stem.slice(0, mid), font) <= left){ headN = mid; lo = mid + 1; } else hi = mid - 1; }
  if(headN <= 0){ // 极窄卡（网格 − 到 34px 档）连「头(≥1) + … + 扩展名」都装不下：退守「头部 + …」，宁可少保尾也不空无一物
    const left2 = room - ellW;
    let lo2 = 0, hi2 = stem.length, h2 = 0;
    while(lo2 <= hi2){ const mid = (lo2 + hi2) >> 1; if(nameW(stem.slice(0, mid), font) <= left2){ h2 = mid; lo2 = mid + 1; } else hi2 = mid - 1; }
    if(h2 > 0) return stem.slice(0, h2) + NAME_ELL;
    return NAME_ELL;
  }
  return stem.slice(0, headN) + NAME_ELL + tailStr;
}
function fitCardNames(grid){
  if(!grid) return 0;
  const rows = grid.querySelectorAll('.card > .tag[data-full]');
  if(!rows.length) return 0;
  const byW = new Map(); let n = 0;
  rows.forEach(el => {
    const cw = el.clientWidth; if(!(cw > 0)) return;
    let g = byW.get(cw);
    if(!g){ const cs = getComputedStyle(el); g = { font: nameFontStr(el), room: cw - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) }; byW.set(cw, g); }
    const cut = fitMiddleName(el.dataset.full || el.getAttribute('title') || '', g.room, g.font);
    if(el.textContent !== cut){ el.textContent = cut; }
    n++;
  });
  return n;
}
let _fitTimer = null;
function scheduleFit(){ if(_fitTimer) clearTimeout(_fitTimer); _fitTimer = setTimeout(() => { _fitTimer = null; fitCardNames($('allGrid')); fitCardNames($('clipRefsGrid')); }, 120); }
const _gridWatched = new WeakMap();
function watchGridFit(grid){ if(!grid || _gridWatched.has(grid)) return; _gridWatched.set(grid, 1); if(typeof ResizeObserver === 'undefined') return; new ResizeObserver(scheduleFit).observe(grid); } // 窗口/侧栏/网格宽变 → 重算一轮
function nameRowHtml(full){ const f = String(full == null ? '' : full); return '<span class="tag" data-full="' + esc(f) + '" title="' + esc(f) + '" aria-label="' + esc(f) + '">' + esc(smartCutName(f, 26)) + '</span>'; } // 初值用旧字符预算，渲染后 fitCardNames 按真实宽度精修
window.fitCardNames = fitCardNames; window.scheduleNameFit = scheduleFit;

/* —— 片段视图：当前选中片段在「AI 生成时实际引用的参考素材」集合（首尾帧图/驱动音频/多参参考图/视频转视频原视频）。
   与「是否加到时间轴」无关；从生成时写入的 c.genRefs 读取，旧素材无该字段则不误判。 —— */
function selectedRefIds(){
  const ids = new Set(), urls = new Set();
  S.clips.concat(S.clips2).forEach(c => {
    if(!c.sel || !Array.isArray(c.genRefs)) return;
    c.genRefs.forEach(r => { if(!r) return; if(r.id != null) ids.add(r.id); if(r.url) urls.add(r.url); });
  });
  const nSel = S.clips.concat(S.clips2).filter(c => c.sel).length + S.auds.filter(a => a.sel).length;
  return { ids, urls, nSel };
}
window.selectedRefIds = selectedRefIds;
/* 选中的时间轴素材是否真的有「AI 生成输入引用」且命中媒体架：有才自动切引用页 */
function hasSelectedRefs(){
  const r = selectedRefIds();
  if(!r.nSel || (!r.ids.size && !r.urls.size)) return false;
  return (S.all || []).some(a => (a.id != null && r.ids.has(a.id)) || (a.url && r.urls.has(a.url)));
}
window.hasSelectedRefs = hasSelectedRefs;

/* —— 类型维（左列）匹配：图片/视频按媒体类型；音乐/语音按 subtype；角色/场景/道具/构图 = 分镜类型（跨图与视频） —— */
function matchType(a, m){
  if(!m || m === 'all') return true;
  if(m === 'img') return a.kind === 'img';
  if(m === 'vid') return a.kind === 'vid';
  if(m === 'mus') return a.subtype === 'music';
  if(m === 'voi') return a.subtype === 'voice';
  if(m === 'char') return a.subtype === 'character';
  if(m === 'scene') return a.subtype === 'scene';
  if(m === 'prop') return a.subtype === 'prop';
  if(m === 'comp') return a.subtype === 'composition';
  return true;
}

/* —— P-perf 预热优化：屏外视频缩略图首屏不抢 src ——
   IntersectionObserver 在卡片进入视口 ±300px 时补加载（preload=metadata + src）；
   并在卡片入视时触发一轮名称行精修（屏外卡被 content-visibility 跳过渲染，clientWidth 为 0，fitCardNames 量不到）。
   重渲染（筛选/搜索）前先 unobserve 旧卡，避免 detached 节点累积。 */
let _lazyIO = null;
const _lazySeen = new Set();
function observeLazyMedia(grid){
  if(!grid || typeof IntersectionObserver === 'undefined') return;
  if(!_lazyIO){
    _lazyIO = new IntersectionObserver(entries => {
      let needFit = false;
      for(const en of entries){
        if(!en.isIntersecting) continue;
        const card = en.target;
        _lazySeen.delete(card); _lazyIO.unobserve(card);
        const v = card.querySelector('video[data-src]');
        if(v && !v.src){ v.preload = 'metadata'; v.src = v.dataset.src; v.removeAttribute('data-src'); }
        needFit = true;
      }
      if(needFit) scheduleFit();
    }, { root: null, rootMargin: '300px 0px' });
  }
  for(const c of _lazySeen){ _lazyIO.unobserve(c); }
  _lazySeen.clear();
  grid.querySelectorAll('.card').forEach(c => { _lazyIO.observe(c); _lazySeen.add(c); });
}

let _moreState = null; // 素材首屏限量渲染的滚动追加状态（必须在 renderAll 首次调用前声明）
function renderAll(){
  const g = $('allGrid');
  g.innerHTML = '';
  /* 导入页也共用这一条筛选栏：类型/搜索/排序变化都从这里转发到导入视图 */
  if(S.src === 'import'){ if(window.renderImportView) window.renderImportView(); return; }
  const q = (S.q || '').trim().toLowerCase();
  const src = S.src || 'all', m = S.mtype || 'all';
  /* 「引用」页：优先显示当前选中片段的 AI 生成输入引用（genRefs）；无时间轴选中时回退点选素材卡的引用关系 */
  const selRef0 = (src === 'clip') ? selectedRefIds() : null;
  const ref = (src === 'clip') ? ((selRef0 && selRef0.nSel && (selRef0.ids.size || selRef0.urls.size))
    ? { ids: selRef0.ids, urls: selRef0.urls, note: '选中片段没有可显示的 AI 生成引用素材（首尾帧/驱动音频/多参参考图/原视频）' }
    : refSourceSet()) : null;
  const list = S.all.filter(a => {
    if(!matchType(a, m)) return false;
    // 需求②：「引用」视图默认清空，只在点选某素材后显示与它有可解释引用关系的素材
    if(src === 'clip' && !((a.id && ref.ids.has(a.id)) || (a.url && ref.urls.has(a.url)))) return false;
    if(src === 'fav' && !isFav(a)) return false;
    if(q && String(a.name || '').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  /* 收藏页：把导入文件夹页里收藏的素材也并入（不在 S.all 内，仍用同款 makeImpCard 渲染） */
  if(src === 'fav' && S.impFavs && S.impFavs.size){
    S.impFavs.forEach(rec => {
      if(!S.favs || !S.favs.has(rec.id) || !rec.abs) return;
      const pseudo = { id: rec.id, name: rec.name || '', kind: rec.kind || 'img', dur: rec.dur,
        dir: rec.dir || '', rel: rec.rel || '', url: (window.impExtUrl ? window.impExtUrl(rec.abs) : ''), __impRec: rec };
      if(!matchType(pseudo, m)) return;
      if(q && String(pseudo.name).toLowerCase().indexOf(q) < 0) return;
      list.push(pseudo);
    });
  }
  sortAssets(list); // 批次C：5 键 × 升降序
  /* 首屏限量渲染：只建前 PAGE 张卡片 DOM，滚动到底再分批追加；统计与数据仍按全量 list */
  const PAGE = window.__TELA_NO_CARD_LIMIT ? list.length : 40; // 测试全量卡片质量断言时可显式关闭限量；默认首屏 40 张
  let _shown = 0;
  if(!list.length){
    const tip = document.createElement('div');
    tip.style.cssText = 'grid-column:1/-1;color:var(--dim2);font-size:12px;padding:8px 2px';
    if(src === 'clip') tip.textContent = ref.note;
    else if(src === 'fav') tip.textContent = '还没有收藏 —— 右键素材卡选「☆ 收藏」；已收藏的素材带 ★ 角标';
    else tip.textContent = S.all.length ? '没有符合当前「来源 × 类型 × 检索」组合的素材' : '媒体架还空着 —— 用顶行「导入」引入本地目录或单/多个文件';
    g.appendChild(tip);
  }
  const _append = arr => arr.forEach(a => {
    if(a && a.__impRec && window.makeImpCard){
      const icard = window.makeImpCard(Object.assign({}, a.__impRec, { sel: a.sel }), a.__impRec.abs, a.url);
      if(icard) g.appendChild(icard);
      return;
    }
    const d = document.createElement('div');
    d.className = 'card' + (isUsedAsset(a) ? ' used' : '') + (a.sel ? ' sel' : '');
    let inner;
    if(a.kind === 'vid') inner = '<video muted preload="none" playsinline data-src="' + esc(a.url) + '"></video>';
    else if(a.kind === 'aud') inner = '<div class="aud-art">&#127925;</div>';
    else inner = '<img src="' + esc(a.url) + '" loading="lazy" decoding="async" alt="' + esc(a.name || '') + '">';
    // 缩略图区(.thumb) + 其下的名称行(.tag)：名称行完整名存 data-full/title/aria-label，可见文本只是显示层
    d.innerHTML = '<div class="thumb">' + inner + '</div>' + (isFav(a) ? '<span class="favmark">★</span>' : '') + nameRowHtml(a.name) + (a.kind !== 'img' && Number.isFinite(a.dur) ? '<span class="mdur">' + fmtDur(a.dur) + '</span>' : '') + '<span class="added">已添加</span><span class="del">&#10005;</span>';
    d.draggable = true;
    d.ondragstart = e => {
      e.dataTransfer.setData('application/x-tela-asset', JSON.stringify({ id: a.id, kind: a.kind, name: a.name, url: a.url, dur: a.dur, rel: a.rel, subtype: a.subtype }));
      e.dataTransfer.effectAllowed = 'copy';
    };
    if(a.kind === 'vid'){
      const vd = d.querySelector('video');
      if(vd) vd.addEventListener('loadedmetadata', () => {
        if(!Number.isFinite(a.dur) && Number.isFinite(vd.duration) && vd.duration > 0){
          a.dur = Math.round(vd.duration * 1000) / 1000;
          const bd = d.querySelector('.mdur'); const dt = fmtDur(a.dur);
          if(!bd && dt){ const sp = document.createElement('span'); sp.className = 'mdur'; sp.textContent = dt; d.appendChild(sp); } else if(bd) bd.textContent = dt;
        }
      }, { once: true });
    }
    d.onclick = e => {
      if(e.target.classList.contains('del')){
        window.mediaDeleteAsset(a);
        if(S.src === 'import' && window.renderImportView) renderImportView();
      } else {
        if(e.ctrlKey || e.metaKey || e.shiftKey){
          a.sel = !a.sel; // 多选：Ctrl/Shift 点选切换选中
          d.classList.toggle('sel', !!a.sel);
        } else {
          (S.all || []).forEach(x => { x.sel = false; });
          const cards0 = document.querySelectorAll('#allGrid .card,#impBody .card');
          cards0.forEach(c => c.classList.remove('sel'));
          a.sel = true; d.classList.add('sel');
          S.refSrcId = a.id; // 需求②：点选素材卡记录引用源，供「引用」视图计算关联素材
          previewAsset(a);
        }
      }
      if(!(e.ctrlKey || e.metaKey || e.shiftKey) && S.src !== 'import') renderAll(); // Ctrl/Shift 多选只切 class，不重建全网格
    };
    d.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); openCardMenu(a, e.clientX, e.clientY); };
    // 悬停：不弹悬浮窗；在本卡片预览框内完整显示（CSS :hover object-fit:contain）。视频悬停静音试播，离开暂停复位
    d.onmouseenter = () => {
      if(hoverTimer){ clearTimeout(hoverTimer); hoverTimer = null; }
      if(a.kind === 'vid'){
        const v = d.querySelector('.thumb video'); if(!v) return;
        if(v.dataset.src && !v.src){ v.preload = 'auto'; v.src = v.dataset.src; v.removeAttribute('data-src'); }
        v.muted = true; v.loop = true; v.playsInline = true;
        try{ const pr = v.play(); if(pr && pr.catch) pr.catch(() => {}); }catch(e){ }
      }
    };
    d.onmouseleave = () => {
      if(a.kind === 'vid'){
        const v = d.querySelector('.thumb video');
        if(v){ try{ v.pause(); v.currentTime = 0; }catch(e){ } }
      }
      closeCardHover();
    };
    g.appendChild(d);
  });
  _append(list.slice(0, PAGE)); _shown = Math.min(PAGE, list.length);
  let _more = g.querySelector('#allGridMore'); if(_more) _more.remove();
  if(_shown < list.length){
    _more = document.createElement('div'); _more.id = 'allGridMore';
    _more.style.cssText = 'grid-column:1/-1;text-align:center;color:var(--dim2);font-size:11px;padding:10px';
    _more.textContent = '下滑加载更多（已显示 ' + _shown + ' / ' + list.length + '）';
    g.appendChild(_more);
    _more.dataset.more = JSON.stringify({ shown: _shown, total: list.length });
  }
  _moreState = { list, shown: _shown, append: arr => { _append(arr); fitCardNames(g); watchGridFit(g); observeLazyMedia(g); }, grid: g };
  fitCardNames(g); watchGridFit(g); observeLazyMedia(g); // 本轮渲染完 → 按每张卡真实可用宽精修名称行（筛选/搜索/收藏/导入后都走到这里）
  updateStat(list); // 批次D2-7：把 renderAll 的交集合交给两维文案
  renderRefs(); // 批次D2-6：片段视图的参考图网格随每次重渲染同步（非片段视图时内部直接隐藏返回）
}

const _scrollBox = () => document.querySelector('.mediascroll');
if(_scrollBox()){
  _scrollBox().addEventListener('scroll', () => {
    const st = _moreState, box = _scrollBox(); if(!st || !box) return;
    if(st.shown >= st.list.length) return;
    if(box.scrollTop + box.clientHeight < box.scrollHeight - 260) return;
    const prev = st.shown;
    st.append(st.list.slice(st.shown, st.shown + 40));
    st.shown = Math.min(st.shown + 40, st.list.length);
    const tip = st.grid.querySelector('#allGridMore');
    if(tip){ if(st.shown >= st.list.length) tip.remove(); else tip.textContent = '下滑加载更多（已显示 ' + st.shown + ' / ' + st.list.length + '）'; }
  }, { passive: true });
}

function updateStat(){
  const list = Array.isArray(arguments[0]) ? arguments[0] : S.all;
  const srcL = (typeof SRC_LABEL !== 'undefined' && SRC_LABEL[S.src]) || '全部';
  const typeL = (typeof TYPE_LABEL !== 'undefined' && TYPE_LABEL[S.mtype || 'all']) || '全部';
  const n = list.length;
  const cnt = $('mediaCnt'); if(cnt) cnt.textContent = srcL + '×' + typeL + ' · ' + n + ' 项';
  const sh = $('allSubhead'); if(sh) sh.textContent = srcL + '素材 · ' + typeL;
  const fs = $('filterStat');
  if(!fs) return; // 需求②：提示行已删除，空值保护
  if(S.mtype && S.mtype !== 'all'){ fs.textContent = n + ' 项'; return; } // 选定具体类型维：显示该维计数
  const i = list.filter(a => a.kind === 'img').length;
  const v = list.filter(a => a.kind === 'vid').length;
  const u = list.filter(a => a.kind === 'aud').length;
  const used = list.filter(isUsedAsset).length;
  fs.textContent = '图 ' + i + ' · 视频 ' + v + ' · 音频 ' + u + ' · 已用 ' + used;
}
const SRC_LABEL = { all: '全部', clip: '引用', fav: '收藏' };
const TYPE_LABEL = { all: '全部', img: '图片', vid: '视频', mus: '音乐', voi: '语音', char: '角色', scene: '场景', prop: '道具', comp: '构图' };

/* —— 顶行：来源/语境维（全部/引用/收藏 是筛选位，再点已选 = 回到全部；导入是独立文件夹浏览视图） —— */
document.querySelectorAll('#mTabs .mt[data-src]').forEach(b => {
  b.onclick = () => {
    const s = b.dataset.src;
    if(s === 'import'){ S.src = 'import'; closeImportMenu(); syncImportView(); return; }
    S.src = (S.src === s) ? 'all' : s;
    document.querySelectorAll('#mTabs .mt[data-src]').forEach(x => x.classList.toggle('on', x.dataset.src === S.src));
    closeImportMenu();
    syncImportView();
    renderAll();
  };
});
/* —— 需求①：类型维下拉（与顶行来源维求交，两维筛选/搜索/排序全部照常生效） —— */
(function initFunnelSel(){
  const sel = $('mFunnelSel'); if(!sel) return;
  sel.value = S.mtype || 'all';
  sel.onchange = () => { S.mtype = sel.value || 'all'; renderAll(); if(window.TelaStore) TelaStore.markDirty(); };
})();
$('mediaSearch').oninput = e => { S.q = e.target.value; renderAll(); };

/* —— 批次C：排序下拉 + 升降钮 + 卡片缩放 −/＋（localStorage + M2 快照 ui 持久） —— */
(function initSortZoom(){
  const sel = $('matSort'), dirBtn = $('matSortDir');
  S.sort = lsGetK(SORT_LS) || 'created'; S.sortDir = lsGetK(SORTD_LS) || 'desc'; S.gcell = parseInt(lsGetK(GCELL_LS), 10) || 90;
  if(!GCELL_STEPS.includes(S.gcell)) S.gcell = 90;
  if(sel){ sel.value = S.sort; sel.onchange = () => { S.sort = sel.value; lsSetK(SORT_LS, S.sort); renderAll(); if(window.TelaStore) TelaStore.markDirty(); }; }
  const paintDir = () => { if(dirBtn){ dirBtn.innerHTML = S.sortDir === 'asc' ? '&#8593;' : '&#8595;'; dirBtn.title = S.sortDir === 'asc' ? '当前升序 · 点击变降序' : '当前降序 · 点击变升序'; } };
  if(dirBtn){ dirBtn.onclick = () => { S.sortDir = S.sortDir === 'asc' ? 'desc' : 'asc'; lsSetK(SORTD_LS, S.sortDir); paintDir(); renderAll(); if(window.TelaStore) TelaStore.markDirty(); }; }
  paintDir();
  const zo = $('gridZoomOut'), zi = $('gridZoomIn');
  const paintZoom = () => { if(zo) zo.classList.toggle('off', S.gcell <= GCELL_STEPS[0]); if(zi) zi.classList.toggle('off', S.gcell >= GCELL_STEPS[GCELL_STEPS.length - 1]); };
  if(zo) zo.onclick = () => { const i = GCELL_STEPS.indexOf(S.gcell); if(i > 0) setGridZoom(GCELL_STEPS[i - 1]); paintZoom(); };
  if(zi) zi.onclick = () => { const i = GCELL_STEPS.indexOf(S.gcell); setGridZoom(GCELL_STEPS[i < 0 ? 1 : Math.min(i + 1, GCELL_STEPS.length - 1)]); paintZoom(); };
  applyGridZoom(); paintZoom();
})();

/* —— 批次D1-5：布局三选（竖向 3:4 · 横向 16:9 · 方图 1:1）——localStorage qstudio.tela.layout + M2 快照 ui.layout 持久（同缩放待遇） —— */
const LAYOUT_LS = 'qstudio.tela.layout';
const LAYOUT_AR = { tall: '3/4', wide: '16/9', square: '1/1' };
const LAYOUT_LABEL = { tall: '竖向 3:4', wide: '横向 16:9', square: '方图 1:1' };
function applyGridLayout(k){
  if(!LAYOUT_AR[k]) k = 'tall';
  S.layout = k;
  ['allGrid', 'clipRefsGrid', 'importView'].forEach(id => { const g = $(id); if(g) g.style.setProperty('--cardAR', LAYOUT_AR[k]); });
}
let layoutMenu = null;
function closeLayoutMenu(){ if(layoutMenu){ layoutMenu.remove(); layoutMenu = null; } }
function openLayoutMenu(btn){
  if(layoutMenu){ closeLayoutMenu(); return; }
  closeCardMenu(); closeImportMenu();
  const r = btn.getBoundingClientRect();
  layoutMenu = document.createElement('div');
  layoutMenu.className = 'm-import-menu';
  layoutMenu.style.left = Math.max(8, Math.min(r.left - 40, window.innerWidth - 190)) + 'px';
  layoutMenu.style.top = (r.bottom + 6) + 'px';
  layoutMenu.innerHTML = '<div class="mi-head">缩略图布局</div>' + ['tall', 'wide', 'square'].map(k =>
    '<button type="button" data-lay="' + k + '"' + (S.layout === k ? ' class="on"' : '') + '>' + LAYOUT_LABEL[k] + (S.layout === k ? ' ✓' : '') + '</button>').join('');
  layoutMenu.querySelectorAll('[data-lay]').forEach(b => { b.onclick = () => { closeLayoutMenu(); applyGridLayout(b.dataset.lay); lsSetK(LAYOUT_LS, S.layout); if(window.TelaStore) TelaStore.markDirty(); toast('缩略图布局：' + LAYOUT_LABEL[S.layout]); }; });
  document.body.appendChild(layoutMenu);
  setTimeout(() => { document.addEventListener('click', onDocCloseLayout, { once: true }); }, 0);
}
function onDocCloseLayout(e){ if(layoutMenu && layoutMenu.contains(e.target)) return; closeLayoutMenu(); }
(function initLayout(){ S.layout = lsGetK(LAYOUT_LS) || 'tall'; applyGridLayout(S.layout); const b = $('gridLayout'); if(b) b.onclick = () => openLayoutMenu(b); })();

/* —— 批次D3：卡片悬停完整预览浮层 —— ~220×160·position:fixed（绝不占据网格位/不挤卡片）；
   图片真放大解码；视频默认「首帧静图」(preload=metadata 不自动播)，悬停驻留 800ms 后才起播；音频卡显示信息卡（名字/时长/推导类） */
let hoverTimer = null, hoverPlayTimer = null;
let hoverEl = null;
function closeCardHover(){
  if(hoverTimer){ clearTimeout(hoverTimer); hoverTimer = null; }
  if(hoverPlayTimer){ clearTimeout(hoverPlayTimer); hoverPlayTimer = null; }
  if(hoverEl){ const v = hoverEl.querySelector('video'); if(v){ try { v.pause(); } catch(e){ } } hoverEl.style.display = 'none'; hoverEl.innerHTML = ''; }
}
function openCardHover(a, card){
  // 悬浮窗已退役：不再创建/定位 #cardHover；预览改在当前卡片 .thumb 预览框内完整显示（CSS :hover object-fit:contain）
  if(hoverEl){ hoverEl.style.display = 'none'; hoverEl.innerHTML = ''; }
}

/* —— 批次C：素材卡右键菜单（收藏/取消收藏 · 预览 · 移除）—— 样式复用 .m-import-menu —— */
let cardMenu = null;
function closeCardMenu(){ if(cardMenu){ cardMenu.remove(); cardMenu = null; } }
function openCardMenu(a, x, y){
  closeCardMenu(); closeImportMenu();
  const fav = isFav(a);
  cardMenu = document.createElement('div');
  cardMenu.className = 'm-import-menu';
  cardMenu.innerHTML = '<div class="mi-head">素材</div><button type="button" data-cm="fav"><span class="ci">' + (fav ? '★' : '☆') + '</span><span class="ct">' + (fav ? '取消收藏' : '收藏') + '</span></button>'
    + '<button type="button" data-cm="ref"><span class="ci">＋</span><span class="ct">加为当前片段参考</span></button>'
    + '<button type="button" data-cm="preview"><span class="ci">▶</span><span class="ct">预览到大监视器</span></button>'
    + '<button type="button" data-cm="del"><span class="ci">✕</span><span class="ct">移除（仅列表）</span></button>'
    + '<button type="button" data-cm="delfile"><span class="ci">🗑</span><span class="ct">本地删除</span></button>';
  cardMenu.querySelector('[data-cm="fav"]').onclick = () => { closeCardMenu(); toggleFav(a); };
  cardMenu.querySelector('[data-cm="ref"]').onclick = () => {
    closeCardMenu();
    if(S.refs.length >= 9){ toast('参考图已达 9 张上限'); return; }
    if(S.refs.some(r => r.url === a.url)){ toast('该素材已在参考图组'); return; }
    S.refs.push({ id: uid(), url: a.url, name: a.name, sel: true });
    if(window.TelaStore) TelaStore.markDirty();
    renderRefs();
    toast('已加入片段参考：第 ' + S.refs.length + ' 张（切「片段」视图可管理，参与 Picture 引用组）');
  };
  cardMenu.querySelector('[data-cm="preview"]').onclick = () => { closeCardMenu(); previewAsset(a); };
  cardMenu.querySelector('[data-cm="del"]').onclick = () => {
    closeCardMenu();
    if(S.src === 'import' && a.impAbs){
      _impFiles = _impFiles.filter(f => impJoin(_impDir, f.rel) !== a.impAbs);
      renderImportView();
    } else { window.mediaDeleteAsset(a); renderAll(); }
    toast('已从列表移除：' + a.name);
  };
  cardMenu.querySelector('[data-cm="delfile"]').onclick = async () => {
    closeCardMenu();
    if(!window.TelaStore || !window.TelaStore.isHttp()) return toast('本地删除需要在 DSH 插件内操作（file:// 无后端文件权限）');
    if(!a.url) return toast('该素材没有本地文件路径');
    if(!confirm('确定从本机永久删除「' + (a.name || '该素材') + '」及其同名 JSON 吗？此操作不可恢复。')) return;
    try {
      const r = await fetch('/api/qwen-studio/tela-fs', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'delete', source: a.impAbs || a.url })
      });
      const j = await r.json();
      if(!r.ok || !j.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
      if(S.src === 'import' && a.impAbs){ _impFiles = _impFiles.filter(f => impJoin(_impDir, f.rel) !== a.impAbs); renderImportView(); }
      else { window.mediaDeleteAsset(a); renderAll(); }
      toast('已从本机删除并移出列表：' + (a.name || '素材') + (j.deleted && j.deleted.length > 1 ? '（含同名 JSON）' : ''));
    } catch(e){ toast('本地删除失败：' + e.message); }
  };
  document.body.appendChild(cardMenu);
  const r = cardMenu.getBoundingClientRect();
  cardMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
  cardMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
  setTimeout(() => { document.addEventListener('click', onDocCloseCard, { once: true }); }, 0);
}
function onDocCloseCard(e){ if(cardMenu && cardMenu.contains(e.target)) return; closeCardMenu(); }

/* —— 片段视图联动：选中态指纹轮询（不碰 clipkit 在途代码），选中变 → 重渲染 —— */
let lastSelFp = '';
setInterval(() => {
  const selArr = S.clips.concat(S.clips2, S.auds).filter(x => x.sel);
  const fp = selArr.map(x => x.id).join(',') + '|' + S.clips.length + '/' + S.clips2.length + '/' + S.auds.length;
  if(lastSelFp === ''){ lastSelFp = fp; renderAll(); return; } // 首轮只记录基线：showcase 自动选中首片段不算「用户选片段」，开页仍落「全部」视图（M1 语义）
  if(fp !== lastSelFp){
    lastSelFp = fp;
    // 仅当选中片段有 AI 生成输入引用（genRefs）时才自动切「引用」页；无引用不切，全取消回「全部」
    if(S.src !== 'import' && selArr.length && hasSelectedRefs() && S.src !== 'clip') S.src = 'clip';
    else if(!selArr.length && S.src === 'clip') S.src = 'all';
    document.querySelectorAll('#mTabs .mt[data-src]').forEach(x => { if(x.dataset.src !== 'import') x.classList.toggle('on', x.dataset.src === S.src); });
    renderAll();
  }
}, 600);

/* —— 批次D 打回①修复：真实点选片段直接触发自动进「片段」视图 ——
   指纹轮询只能观察「选中态变化」，看不见「再点已选中片段」（开页 showcase 已默认选中首片段，用户真实点击不改变状态 → 轮询永不触发，lead 67 号截图实证）。
   全局点击捕获：点在时间轴片段本体(类名含 clip/seg)→ 等 clipkit 选中链同步完成(150ms) → 有选中片段即进片段视图。
   与手动的「全部/收藏」页签不冲突（页签不是片段元素）；轮询保留兜底程序化选择(Ctrl+A 等)。 */
document.addEventListener('click', (e) => {
  try {
    const cel = e.target && e.target.closest ? e.target.closest('[class*="clip"],[class*="seg"]') : null;
    if(!cel || !cel.closest('.timeline')) return; // 时间轴窗(class .timeline——面板无 id="timeline"，e 脚本实证)；提示词窗 tab-clip 不在时间轴窗内，天然排除
    setTimeout(() => {
      const hasSel = hasSelectedRefs();
      if(S.src !== 'import' && hasSel && S.src !== 'clip'){
        S.src = 'clip';
        lastSelFp = S.clips.concat(S.clips2, S.auds).filter(x => x.sel).map(x => x.id).join(',') + '|' + S.clips.length + '/' + S.clips2.length + '/' + S.auds.length;
        document.querySelectorAll('#mTabs .mt[data-src]').forEach(x => { if(x.dataset.src !== 'import') x.classList.toggle('on', x.dataset.src === S.src); });
        renderAll();
      }
    }, 150);
  } catch (err) { }
}, true);

/* —— 导入（顶行动作位）：导入文件（单/多个）或导入整目录 —— */
let importMenu = null;
function closeImportMenu(){ if(importMenu){ importMenu.remove(); importMenu = null; } }
function openImportMenu(btn){
  if(importMenu){ closeImportMenu(); return; }
  const r = btn.getBoundingClientRect();
  importMenu = document.createElement('div');
  importMenu.className = 'm-import-menu';
  importMenu.style.left = Math.max(8, r.left) + 'px';
  importMenu.style.top = (r.bottom + 6) + 'px';
  importMenu.innerHTML = '<div class="mi-head">导入到媒体架</div><button type="button" data-imp="file">导入文件（单/多个）</button><button type="button" data-imp="dir">导入整个目录</button>';
  importMenu.querySelector('[data-imp="file"]').onclick = () => { closeImportMenu(); pickFiles('all'); };
  importMenu.querySelector('[data-imp="dir"]').onclick = () => { closeImportMenu(); pickFolder(); };
  document.body.appendChild(importMenu);
  setTimeout(() => { document.addEventListener('click', onDocCloseImport, { once: true }); }, 0);
}
function onDocCloseImport(e){ if(importMenu && importMenu.contains(e.target)) return; closeImportMenu(); }

/* 批次C 返修①（lead 实拍打回）：菜单点击后【页内真实出现】一个 input[type=file] 并程序化 click 拉起系统选择框——真人链路完整；1×1 近隐形但非 display:none（自动化/读屏可等待到它） */
function makePickInput(){ const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.style.cssText = 'position:fixed;right:8px;bottom:8px;width:1px;height:1px;opacity:.01;border:none;padding:0;z-index:5'; document.body.appendChild(inp); return inp; }
function pickFiles(target){
  const inp = makePickInput();
  if(target === 'ref') inp.accept = 'image/*';
  inp.dataset.target = target;
  inp.onchange = () => onPickFiles(inp);
  /* 不在 cancel 时立刻摘除：headless/无用户激活时 chooser 被拦截也会触发 cancel——立刻摘除会让 input 一闪而过（自动化等待窗口归零、真人「取消后重开」也更方便）；统一 30s 回收 */
  setTimeout(() => { if(inp.parentNode) inp.remove(); }, 30000);
  inp.click();
}
function pickFolder(){
  const inp = makePickInput();
  inp.webkitdirectory = true;
  inp.onchange = () => {
    const files = [...inp.files];
    let n = 0, skipped = 0;
    files.forEach(f => { if(addImportedFile(f)) n++; else skipped++; });
    renderAll();
    if(n && window.TelaStore) TelaStore.markDirty();
    toast('目录导入 ' + n + ' 个素材' + (skipped ? '（滤除 ' + skipped + ' 个非媒体文件）' : ''));
    inp.remove();
  };
  setTimeout(() => { if(inp.parentNode) inp.remove(); }, 30000);
  inp.click();
}
/* 导入素材：跨会话稳定 id（名字+大小+修改时间哈希）+ 扩展名定类型（音频按命名启发式分 音乐/语音，规则见 changelog） */
function stableImportId(f){
  let h = 5381; const key = f.name + '|' + f.size + '|' + (f.lastModified || 0);
  for(let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
  return 'imp-' + h.toString(36) + '-' + f.size.toString(36);
}
function importKindFromName(name){
  const ext = (String(name).match(/\.[^.]+$/) || [''])[0].toLowerCase();
  if(['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) return { kind: 'img', subtype: 'image' };
  if(['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return { kind: 'vid', subtype: 'video' };
  if(['.mp3', '.wav', '.m4a', '.ogg', '.flac'].includes(ext)) return { kind: 'aud', subtype: /voice|tts|speech|narrat|dub|朗读|旁白|配音|语音/i.test(name) ? 'voice' : 'music' };
  return null;
}
function addImportedFile(f){
  const type = importKindFromName(f.name);
  if(!type) return false;
  const id = stableImportId(f);
  if(S.all.some(x => x.id === id)) return false; // 同一文件重复导入去重（稳定 id）
  S.all.push({ id, url: URL.createObjectURL(f), name: f.name, kind: type.kind, subtype: type.subtype, dur: null, size: f.size, importedAt: new Date().toISOString(), file: f.name });
  impPut(id, f, { name: f.name, kind: type.kind, subtype: type.subtype, size: f.size, importedAt: new Date().toISOString() }); // IndexedDB 持久 blob（跨会话复活；meta 随 M2 快照 imported 字段）
  return true;
}
function onPickFiles(inp){
  const target = inp.dataset.target;
  const files = [...inp.files];
  let n = 0, skipped = 0;
  files.forEach(f => {
    if(target === 'ref'){
      if(S.refs.length >= 9){ skipped++; return; }
      S.refs.push({ id: uid(), url: URL.createObjectURL(f), name: f.name, sel: true }); n++;
    } else if(addImportedFile(f)) n++;
    else skipped++;
  });
  renderRefs(); renderAll();
  if(target !== 'ref' && window.TelaStore) TelaStore.markDirty();
  toast('已导入 ' + n + ' 个素材' + (skipped ? '（' + skipped + ' 个类型不支持/超出上限）' : ''));
  inp.remove();
}

/* —— 批次C：导入素材 IndexedDB 持久化（blob 存浏览器本地，跨会话复活；快照 imported 数组是复活白名单——被移除的导入项不会还魂） —— */
const IMP_DB = 'qstudio.tela.imports';
let _impdb = null;
function _impDiag(t){ try { (window.__impDiag = window.__impDiag || []).push(t + '@' + (Date.now() % 1000000)); } catch (e) { } } // 批次C返修诊断埋点：open/写/读/退避全记录，复活异常可溯源(轻量常驻)
function impDb(){ if(_impdb !== null) return Promise.resolve(_impdb); return new Promise(res => { try { const rq = indexedDB.open(IMP_DB, 1); rq.onupgradeneeded = () => { if(!rq.result.objectStoreNames.contains('blobs')) rq.result.createObjectStore('blobs'); }; rq.onsuccess = () => { _impdb = rq.result; res(_impdb); }; rq.onerror = () => { res(false); }; rq.onblocked = () => { res(false); }; } catch { res(false); } }); } // 批次D 返修：open 瞬时失败/blocked 不再永久缓存 false（一次抖动毁掉本页全部读写→复活恒空），下轮调用可重开
/* 批次D 返修：卸载页立即释放 IDB 连接——旧页连接 lingering 会让重开页的 open/读排到其后，复活晚于可见窗口(实测重开页 n=177 假象) */
window.addEventListener('pagehide', () => { try { if(_impdb && _impdb.close){ _impdb.close(); } } catch(e){ } _impdb = null; });
function impPut(id, blob, meta){ impDb().then(db => { if(!db){ _impDiag('put-nodb'); return; } try { const tx = db.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put({ blob, meta }, id); tx.oncomplete = () => { _impDiag('put-ok'); }; tx.onerror = () => { _impDiag('put-err'); }; tx.onabort = () => { _impDiag('put-abort'); _impdb = null; impDb().then(db2 => { if(db2){ try { db2.transaction('blobs', 'readwrite').objectStore('blobs').put({ blob, meta }, id); } catch { } } }); }; } catch { _impDiag('put-throw'); } }); } // 写 tx 被 abort(连接竞争)时换连接重试一次
function impDel(id){ impDb().then(db => { if(!db) return; try { db.transaction('blobs', 'readwrite').objectStore('blobs').delete(id); } catch { } }); }
async function impGetAll(){ const db = await Promise.race([impDb(), new Promise(r => setTimeout(() => { _impDiag('open-wait4s'); r(null); }, 4000))]); if(!db){ _impDiag('get-nodb'); return []; } return await Promise.race([new Promise(res => { try { const tx = db.transaction('blobs', 'readonly'); const store = tx.objectStore('blobs'); const vk = store.getAllKeys(); const vv = store.getAll(); let k = null, v = null, settled = false; const fin = () => { if(settled || k === null || v === null) return; settled = true; res(k.map((kk, i) => ({ id: kk, val: v[i] }))); }; vk.onsuccess = () => { k = vk.result; fin(); }; vv.onsuccess = () => { v = vv.result; fin(); }; tx.onerror = () => { settled = true; _impDiag('get-txerr'); res([]); }; tx.onabort = () => { settled = true; _impDiag('get-txabort'); res([]); }; } catch { res([]); } }), new Promise(res => setTimeout(() => { _impDiag('get-timeout6s'); res([]); }, 6000))]); } // 读超时 6s 兜底 + open 等待 4s 上限：open/读排在旧页连接之后时不无限悬挂（本轮拿不到就走退避重试）
async function restoreImported(){
  if(!navigator.storage || !navigator.storage.estimate) return 0; // file:// 下 IndexedDB 不可用
  try { if(window.TelaStore && TelaStore.whenRestoreSettled) await TelaStore.whenRestoreSettled(); } catch(e){ } // 复活必须晚于还原链落定（applyStateToMemory 的 S.all 重建会覆盖先 push 的复活项——上轮实测乱序即丢）；白名单三级取源兜底 manifest 慢加载
  /* 白名单三级取源：本页已还原的内存值 → 直读持久存档 imported 字段 → 都没有则维持「老语义全放行」 */
  const wl = (() => {
    if(Array.isArray(S.importedMeta)) return new Set(S.importedMeta.map(m => m && m.id));
    try { const raw = localStorage.getItem('qstudio.tela.state.v1'); if(raw){ const j = JSON.parse(raw); if(j && j.state && Array.isArray(j.state.imported)) return new Set(j.state.imported.map(m => m && m.id)); } } catch(e){ }
    return null;
  })();
  try { const est = await navigator.storage.estimate(); if(est && est.indexedDB < 1024 && !(wl && wl.size)) return 0; } catch { if(!(wl && wl.size)) return 0; } // 库里无字节且白名单为空 → 没有要复活的东西，不去开库（避免给外部 deleteDatabase 挂上 blocked 连接；白名单非空时必须开——配额统计可能滞后于刚写入的导入）
  let list = await impGetAll();
  for(let att = 1; att <= 4 && !list.length && wl && wl.size; att++){ _impDiag('empty-retry' + att); await new Promise(r => setTimeout(r, 2000)); list = await impGetAll(); } // 白名单非空却没读到：open 可能排在同源残留连接释放之后(origin 级阻塞可跨页，探针实证 delete-blocked)——退避 2s×至多4 再读，复活不缺席
  if(wl && wl.size) _impDiag('read-' + list.length);
  if(!list.length) return 0;
  const whitelist = wl; // null(无存档老档)=全放行；有集合(哪怕空)=按白名单
  let n = 0;
  list.forEach(({ id, val }) => {
    if(!val || !val.blob) return;
    if(S.all.some(x => x.id === id)) return;
    if(whitelist && !whitelist.has(id)) { impDel(id); return; }
    const meta = val.meta || {};
    S.all.push({ id, name: meta.name || String(id), kind: meta.kind || 'img', subtype: meta.subtype || null, dur: null, size: meta.size || 0, importedAt: meta.importedAt || null, file: meta.name || null, url: URL.createObjectURL(val.blob), persisted: true });
    n++;
  });
  if(n) renderAll();
  return n;
}
window.mediaDeleteAsset = (a) => { S.all = S.all.filter(x => x !== a); if(a.importedAt) impDel(a.id); if(window.TelaStore) TelaStore.markDirty(); }; // 批次C：移除导入项时连 IDB blob 一起删（白名单同步，防复活）
setTimeout(() => { restoreImported().catch(() => { }); }, 600); // 晚于 init/快照还原(S.all 已就位)、又留出完整的 轮询+防抖 回写窗口——测试卫生友好

let _previewSeq = 0; // 素材预览序号：切卡/清场后，在途的异步 blob 取回/起播一律作废
async function previewAsset(a){
  const st = $('stage'); if(!st) return;
  if(window.clearAssetPreview) window.clearAssetPreview();
  const seq = ++_previewSeq;
  st.querySelectorAll('img,video,audio').forEach(n => n.remove());
  const ph = $('stagePh'), meta = $('stageMeta');
  if(ph) ph.style.display = 'none';
  if(meta){ meta.style.display = 'block'; meta.textContent = '素材预览 ' + (a.name || ''); }
  if(a.kind === 'img'){
    const im = document.createElement('img');
    im.src = a.url;
    st.appendChild(im);
    return; // 图片不是播放预览态（不设 _assetPreview）
  }
  /* HTTP/DSH 插件模式：__media 需要鉴权且会被 tela-store 预览修补器异步换 blob；
     先把源解析成 blob 再建元素并同步 play()，避免「play 抢在 src 被换走时 abort」被误判成浏览器限制而静音。
     file:// 模式 mediaBlobUrl 原样返回；点击后的用户激活（sticky activation）仍覆盖这段异步。 */
  let src = a.url;
  try {
    const mb = window.TelaStore && window.TelaStore.mediaBlobUrl;
    if(mb && /__media\//.test(String(src))) src = await mb(src);
  } catch { /* 取不到 blob 就退回原地址，交给原修补器兜底 */ }
  if(seq !== _previewSeq || !st.isConnected) return; // 已被切卡/清场作废
  if(a.kind === 'vid'){
    const v = document.createElement('video');
    // 需求①：去掉视频自带控件（播放/时间/静音/全屏/更多），统一由播放器底栏控制；自动有声播放
    v.src = src; v.muted = false; v.controls = false; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    st.appendChild(v);
    const P = { active: true, el: v, a, playing: true };
    window._assetPreview = P;
    const b = $('btnPlay');
    if(b){ b.innerHTML = '&#10074;&#10074;'; b.title = '暂停素材预览'; }
    const onReject = err => {
      if(window._assetPreview !== P) return;
      const nm = (err && err.name) || '';
      if(nm === 'NotAllowedError'){
        // 真的被自动播放策略拦（旧嵌入/无 allow）：静音兜底并明确指引点播放键即可开声
        v.muted = true;
        const p2 = v.play();
        if(p2 && p2.catch) p2.catch(() => { P.playing = false; if(b) b.innerHTML = '&#9654;'; toast('浏览器阻止了自动播放，请点中间播放键'); });
        toast('浏览器拦了自动有声播放：已静音播放，点中间播放键即可开声音');
      } else {
        // 源切换/加载中断类错误：不要静音，等可播后再试一次（保留发声）
        const retry = () => { if(window._assetPreview !== P || !v.paused) return; const p = v.play(); if(p && p.catch) p.catch(() => {}); };
        if(v.readyState >= 2) retry(); else v.addEventListener('canplay', retry, { once: true });
      }
    };
    const pr = v.play();
    if(pr && pr.catch) pr.catch(onReject);
    v.addEventListener('ended', () => { if(window._assetPreview === P && window.clearAssetPreview) window.clearAssetPreview(); });
  } else {
    const au = document.createElement('audio');
    // 点素材库音频卡 → 播放区自动有声播放（与视频预览同款 _assetPreview + 底栏播放键；不显原生 controls）
    au.src = src; au.controls = false; au.preload = 'auto'; au.muted = false;
    au.style.maxWidth = '86%'; au.style.display = 'none';
    st.appendChild(au);
    const P = { active: true, el: au, a, kind: 'aud', playing: true };
    window._assetPreview = P;
    const b = $('btnPlay');
    if(b){ b.innerHTML = '&#10074;&#10074;'; b.title = '暂停音频预览'; }
    const pr = au.play();
    if(pr && pr.catch) pr.catch(err => {
      if(window._assetPreview !== P) return;
      const nm = (err && err.name) || '';
      if(nm === 'NotAllowedError'){
        P.playing = false; if(b) b.innerHTML = '&#9654;';
        toast('浏览器阻止了自动播放，请点中间播放键');
      } else {
        // 源切换/中断：保留原状等可播后再试，不显示「浏览器限制」误导
        const retry = () => { if(window._assetPreview !== P || !au.paused) return; const p = au.play(); if(p && p.catch) p.catch(() => {}); };
        if(au.readyState >= 2) retry(); else au.addEventListener('canplay', retry, { once: true });
      }
    });
    au.addEventListener('ended', () => { if(window._assetPreview === P && window.clearAssetPreview) window.clearAssetPreview(); });
  }
}

/* 生成完成后刷新媒体架：重拉后端 __materials（新视频 + 同名 JSON 已落盘），保留移除/导入/收藏，重渲染 */
window.mediaReloadAssets = async function(){
  if(!window.TelaStore || typeof window.TelaStore.reloadManifest !== 'function') return 0;
  const m = await window.TelaStore.reloadManifest();
  const allAssets = (window.TelaStore.toAssets ? window.TelaStore.toAssets((m && m.items) || []) : []);
  const removed = new Set(S.removedMaterialIds || []);
  const imported = (S.all || []).filter(a => a.importedAt);
  const favs = S.favs || new Set();
  S.all = allAssets.filter(a => !removed.has(a.id)).concat(imported);
  S.all.forEach(a => { if(favs.has(a.id)) a.fav = true; });
  renderAll();
  return S.all.length;
};
window.previewAsset = previewAsset;
/* 需求①：清掉素材预览态并恢复中间播放键为时间轴 ▶；点时间轴素材/拖播放头/时间轴操作时调用 */
window.clearAssetPreview = function(){
  _previewSeq++; // 在途的异步预览（等 blob/起播）一律作废
  const P = window._assetPreview;
  if(P && P.el){ try{ P.el.pause(); }catch{} }
  window._assetPreview = null;
  const b = $('btnPlay');
  if(b){ b.innerHTML = '&#9654;'; b.title = '播放 / 暂停（空格）：从当前帧开始'; }
  // 离开素材预览：左上角「素材预览 + 文件名」标题收起（回到时间轴时保持播放区干净）
  const t = $('plTitle');
  if(t){ t.textContent = ''; t.dataset.mode = 'timeline'; t.style.display = 'none'; }
};

/* ================= 通用工具栏溢出收纳（需求①④） =================
   ResizeObserver 监听菜单栏宽度；放不下时最右侧出现 ▾ 按钮（占位不悬浮、不遮挡），
   点击下拉展示溢出的按钮（保留原事件）；宽度恢复后按钮回归、▾ 消失。
   支持 shrinkSelector：溢出时先收缩指定元素（如搜索框），仍不够再收纳。 */
  window.OverflowBar = (function(){
    const insts = [];
    function setup(bar, opts){
      if(!bar) return null;
      const old = insts.find(x => x.bar === bar);
      if(old){ old.adjust(); return old; } // 同节点幂等复用：避免重复挂 ▾ 与 ResizeObserver
      bar._ovf = true;
    opts = opts || {};
    const shrinkSel = opts.shrinkSelector || null;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ovf-btn'; btn.innerHTML = '&#9662;'; btn.title = '更多';
    btn.style.display = 'none';
    // 清理旧版悬浮 ≫ 按钮（会遮住右侧按钮），统一由 in-flow ▾ 接管
    bar.querySelectorAll(':scope > .ovf').forEach(old => old.remove());
    bar.querySelectorAll(':scope > .ovf-dd').forEach(old => old.remove());
    bar.appendChild(btn);
    const drop = document.createElement('div');
    drop.className = 'ovf-drop'; drop.hidden = true;
    document.body.appendChild(drop);
    let pool = [], timer = null, baseSnaps = new Map();
    const origin = new Map(); // el -> { parent, order } 记录原始位置，恢复时严格按原序归位
    const SHRINK_W = 92;      // 收缩态搜索框宽度：完整露出放大镜 +「搜索」二字
    const EXPAND_SEL = '.m-tools'; // 需求④：工具组内按钮作为独立项逐个收纳
    function visible(el){
      /* 胶囊 #genChip 与 ▶运行 #btnRun 始终固定在时间轴顶行右侧，绝不参与 ▾ 收纳；
         空间不足时优先收起吸附/联动/缩放/显示设置等按钮。 */
      if(el === btn || el.id === 'genChip' || el.id === 'btnRun' || (el.classList && (el.classList.contains('tl-prio') || el.classList.contains('ovf')
        || el.classList.contains('pw-bar') || el.classList.contains('ovf-btn')
        || el.classList.contains('tl-keep')))) return false;
      if(shrinkSel && el.matches && el.matches(shrinkSel)) return false;
      if(el.style.display === 'none') return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && parseFloat(cs.flexGrow) <= 0;
    }
    function keptWidth(){
      let w = 0, n = 0;
      const gap = parseFloat(getComputedStyle(bar).columnGap || getComputedStyle(bar).gap) || 0;
      for(const c of [...bar.children]){
        if(c === btn) continue;
        if(c.id !== 'genChip' && c.id !== 'btnRun' && (!c.classList || !c.classList.contains('tl-keep'))) continue;
        if(getComputedStyle(c).display === 'none') continue;
        w += naturalWidth(c) + (n ? gap : 0); n++;
      }
      return w + (n ? gap : 0);
    }
    function items(){
      const out = [];
      for(const c of [...bar.children]){
        if(!visible(c)) continue;
        if(c.matches && c.matches(EXPAND_SEL)){
          for(const sub of [...c.children]) if(visible(sub)) out.push(sub);
        } else out.push(c);
      }
      return out;
    }
    function setShrink(on){
      if(!shrinkSel) return;
      const s = bar.querySelector(shrinkSel); if(!s) return;
      s.classList.toggle('ovf-shrink', !!on);
      const inp = s.querySelector('input');
      if(inp){
        if(on){ if(!inp.dataset._ovfPh) inp.dataset._ovfPh = inp.placeholder; inp.placeholder = '搜索'; }
        else if(inp.dataset._ovfPh){ inp.placeholder = inp.dataset._ovfPh; delete inp.dataset._ovfPh; }
      }
    }
    function restore(){
      if(!pool.length && !origin.size){ setShrink(false); return; }
      // 按原快照顺序升序插回：先取每条栏当前的原始子元素序列，逐个把收纳项插到其后第一个仍在原父节点的元素之前
      const snaps = new Map();
      const snapOf = parent => {
        if(!snaps.has(parent)) snaps.set(parent, baseSnaps.get(parent) || [...parent.children]);
        return snaps.get(parent);
      };
      const sorted = [...pool].sort((a, b) => (origin.get(a)?.order ?? 0) - (origin.get(b)?.order ?? 0));
      for(const el of sorted){
        const rec = origin.get(el); if(!rec) continue;
        const snap = snapOf(rec.parent);
        const idx = snap.indexOf(el);
        let anchor = null;
        for(let i = idx + 1; i < snap.length; i++){
          if(snap[i].parentElement === rec.parent){ anchor = snap[i]; break; }
        }
        if(!anchor && rec.parent === bar) anchor = btn;
        rec.parent.insertBefore(el, anchor);
      }
      pool = []; origin.clear();
      setShrink(false);
    }
    function posDrop(){
      const r = btn.getBoundingClientRect();
      drop.style.left = Math.max(4, Math.min(r.right - 110, window.innerWidth - 230)) + 'px';
      drop.style.top = (r.bottom + 4) + 'px';
    }
    function naturalWidth(el){
      const prev = el.style.flexShrink;
      el.style.flexShrink = '0';
      const w = el.getBoundingClientRect().width;
      el.style.flexShrink = prev;
      return w;
    }
    function snapshot(){
      const m = new Map();
      const put = parent => { if(!m.has(parent)) m.set(parent, [...parent.children]); };
      put(bar);
      for(const c of [...bar.children]) if(c.matches && c.matches(EXPAND_SEL)) put(c);
      return m;
    }
    function widthOf(list, snaps, barGap){
      let total = 0, prevParent = null;
      for(const el of list){
        const parent = el.parentElement;
        const g = parent === bar ? barGap : (parseFloat(getComputedStyle(parent).columnGap || getComputedStyle(parent).gap) || 0);
        total += naturalWidth(el) + (prevParent === parent ? g : (prevParent ? barGap : 0));
        prevParent = parent;
      }
      return total;
    }
    function adjust(){
      restore();
      const barR = bar.getBoundingClientRect();
      if(barR.width < 8) return;
      const cs = getComputedStyle(bar);
      const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
      const gap = parseFloat(cs.columnGap || cs.gap) || 0;
      const avail = barR.width - padL - padR;
      const all = items();
      const growEl = shrinkSel ? bar.querySelector(shrinkSel) : null;
      const snaps = snapshot(); baseSnaps = snaps;
      const fixedW = keptWidth();
      const done = showBtn => {
        if(showBtn){
          const fixed = bar.querySelector('#genChip');
          if(fixed && btn.nextElementSibling !== fixed) bar.insertBefore(btn, fixed);
          else if(!fixed && bar.lastElementChild !== btn) bar.appendChild(btn);
        }
        btn.style.display = showBtn ? '' : 'none';
        btn.style.marginLeft = '';
        if(!showBtn) drop.hidden = true;
        else if(!drop.hidden) posDrop();
      };
      // 宽度预算模型：按自然宽判定，不依赖当前按钮显隐，杜绝循环误判/抖动
      if(widthOf(all, snaps, gap) + fixedW + (growEl ? 110 + gap : 0) <= avail + 1){ done(false); return; }
      // 先收缩搜索框到只显示「搜索」（92px），仍不够才出 ▾ 收纳挤出的按钮
      setShrink(true);
      const shrunkTotal = widthOf(all, snaps, gap) + fixedW + (growEl ? SHRINK_W + gap : 0);
      if(shrunkTotal <= avail + 1){ done(false); return; }
      done(true);
      const btnW = btn.getBoundingClientRect().width || 24;
      const budget = avail - btnW - gap - fixedW - (growEl ? SHRINK_W + gap : 0);
      let used = 0, kept = 0;
      let overflow = false;
      for(const el of all){
        const w = naturalWidth(el);
        const need = used + (kept ? gap : 0) + w;
        if(!overflow && need <= budget + 1){ used = need; kept++; }
        else {
          overflow = true; // 一旦装不下，其右侧所有项依次收进下拉（保持原顺序，不跳跃保留）
          const parent = el.parentElement;
          origin.set(el, { parent, order: (snaps.get(parent) || [...parent.children]).indexOf(el) });
          pool.push(el); drop.appendChild(el);
        }
      }
      if(!pool.length) btn.style.display = 'none';
      else {
        // 极窄栏按钮宽于可用宽时，用负左边距把 ▾ 拉回右缘，保证始终与栏右侧对齐
        const over = Math.round(btn.getBoundingClientRect().right - bar.getBoundingClientRect().right);
        if(over > 0){
          const auto = parseFloat(getComputedStyle(btn).marginLeft) || 0;
          btn.style.marginLeft = (auto - over) + 'px';
          posDrop();
        }
      }
    }
    function schedule(){ if(timer) clearTimeout(timer); timer = setTimeout(adjust, 80); }
    btn.onclick = ev => {
      ev.stopPropagation();
      adjust(); // 点击前先自洽重算，避免过渡态出现「按钮在、下拉空」
      if(!pool.length){ btn.style.display = 'none'; drop.hidden = true; return; }
      if(drop.hidden){ posDrop(); drop.hidden = false; } else drop.hidden = true;
    };
    drop.addEventListener('click', () => { setTimeout(() => { drop.hidden = true; }, 60); });
    document.addEventListener('click', ev => { if(!drop.hidden && !drop.contains(ev.target) && ev.target !== btn) drop.hidden = true; });
    const ro = new ResizeObserver(schedule);
    ro.observe(bar);
    window.addEventListener('resize', schedule);
    setTimeout(adjust, 600);
    setTimeout(adjust, 2000);
    window.addEventListener('load', () => setTimeout(adjust, 300));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(adjust, 200));
    const inst = { bar, btn, drop, adjust, ro };
    insts.push(inst);
    return inst;
  }
  return { setup, insts };
})();
document.addEventListener('DOMContentLoaded', function(){
  // 需求③：#btnExport 固定排在 #btnPlMenu(≡) 后；run.js 在同步阶段插入 ≡，此处重排一次
  const cbar = document.querySelector('.cbar'), exp = $('btnExport'), eq = $('btnPlMenu');
  if(cbar && exp && eq && eq.nextElementSibling !== exp) cbar.insertBefore(exp, eq.nextSibling);
  // 需求③：.cbar 按钮固定不参与溢出收纳（贴在播放器四周），故不再 OB.setup('.cbar')
  const OB = window.OverflowBar;
  if(!OB) return;
  OB.setup(document.getElementById('mTabs'));
  OB.setup(document.querySelector('.m-search'), { shrinkSelector: '.sbox' });
  OB.setup(document.querySelector('.tl-a'));
  OB.setup(document.querySelector('.tdm-menus'));
});

/* ================= 导入视图（文件夹浏览）+ 素材库多选（Ctrl/Shift + 框选） ================= */
let _impDir = '', _impFiles = [], _impCollapsed = {}, _impScanDir = '';
const IMP_LS = 'qstudio.tela.importDir';
try { _impDir = localStorage.getItem(IMP_LS) || ''; } catch {}

function syncImportView(){
  const on = S.src === 'import';
  const searchEl = document.querySelector('.m-search'), lib = $('libraryView'), imp = $('importView');
  if(searchEl) searchEl.style.display = '';
  if(lib) lib.style.display = on ? 'none' : '';
  if(imp) imp.hidden = !on;
  document.querySelectorAll('#mTabs .mt[data-src]').forEach(x => x.classList.toggle('on', x.dataset.src === S.src));
  if(on) renderImportView(true);
}
window.syncImportView = syncImportView;

/* 路径拼接：兼容 / 与 \，以及盘符根（D:\ 或 D:/） */
function impJoin(dir, rel){
  const d = String(dir || ''), r = String(rel || '');
  if(!d) return r;
  const sep = d.indexOf('\\') >= 0 ? '\\' : '/';
  const base = d.replace(/[\\/]+$/, '');
  return base + sep + r.replace(/[\\/]+/g, sep);
}
window.impJoin = impJoin;
/* 本地任意文件的媒体 URL（导入文件夹视图 + 收藏页的导入收藏共用） */
function impExtUrl(abs){
  return '/api/qwen-studio/tela-director/__ext/' + btoa(unescape(encodeURIComponent(String(abs || '')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
window.impExtUrl = impExtUrl;
/* 「📁 选择文件夹」打开自绘目录选择窗（见 js/impview.js，后端列盘符/目录；不再用浏览器上传框） */
function pickImportFolder(){ if(window.__openImpDirPicker) window.__openImpDirPicker(); }

async function renderImportView(forceScan){
  const row = $('impRootRow'), body = $('impBody');
  if(!row || !body) return;
  row.innerHTML = ''; body.innerHTML = '';
  const has = !!_impDir, open = !_impCollapsed['__root'];
  const tri = document.createElement('button');
  tri.type = 'button'; tri.textContent = open ? '▾' : '▸';
  tri.style.cssText = 'border:none;background:transparent;color:#9fb3c8;font-size:10px;width:14px;padding:0;cursor:pointer;line-height:16px';
  tri.disabled = !has;
  tri.onclick = () => { _impCollapsed['__root'] = !_impCollapsed['__root']; renderImportView(); };
  /* 路径输入框：占满整行按窗口宽度显示完整路径（不省略号、可横向看全，回车/失焦确认扫描） */
  const pathSpan = document.createElement('input');
  pathSpan.type = 'text'; pathSpan.id = 'impPathInput';
  pathSpan.value = _impDir || '';
  pathSpan.placeholder = '点右侧 📁 选择本地文件夹，或在此输入完整路径后回车';
  pathSpan.title = _impDir || '完整文件夹路径';
  pathSpan.style.cssText = 'flex:1;min-width:0;width:100%;height:16px;line-height:16px;font-size:11px;color:#dfe9ef;background:transparent;border:none;outline:none;padding:0;font-family:inherit';
  const commitImpPath = () => {
    let v = String(pathSpan.value || '').trim().replace(/^["']|["']$/g, '');
    if(!v){ _impDir = ''; _impScanDir = ''; try { localStorage.removeItem(IMP_LS); } catch {} renderImportView(); return; }
    if(/^[a-zA-Z]:$/.test(v)) v += '\\';
    if(v === _impDir && _impFiles.length) return;
    _impDir = v; try { localStorage.setItem(IMP_LS, _impDir); } catch {}
    _impScanDir = '';
    renderImportView(true);
  };
  pathSpan.onkeydown = e => { if(e.key === 'Enter'){ e.preventDefault(); commitImpPath(); } else if(e.key === 'Escape'){ pathSpan.value = _impDir; pathSpan.blur(); } };
  pathSpan.onblur = () => { if(String(pathSpan.value || '').trim() !== _impDir) commitImpPath(); };
  pathSpan.onclick = () => { try { pathSpan.setSelectionRange(0, 0); pathSpan.scrollLeft = 0; } catch {} };
  const folderBtn = document.createElement('button');
  folderBtn.type = 'button'; folderBtn.textContent = '📁'; folderBtn.title = '选择本地文件夹';
  folderBtn.style.cssText = 'border:none;background:transparent;font-size:12px;padding:0 2px;cursor:pointer;line-height:16px';
  folderBtn.onclick = pickImportFolder;
  row.style.cssText = 'display:flex;align-items:center;gap:3px;height:18px;padding:1px 6px;border-bottom:1px solid var(--line,#2a2f3d)';
  row.append(tri, pathSpan, folderBtn);
  if(!has || !open) return;
  if(!window.TelaStore || !TelaStore.isHttp()) return;
  if(forceScan || _impScanDir !== _impDir){
    try {
      const r = await fetch('/api/qwen-studio/tela-fs', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'scan', dir: _impDir })
      });
      const j = await r.json();
      if(!r.ok || !j.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
      _impFiles = j.files || [];
      _impScanDir = _impDir;
    } catch(e){ _impScanDir = ''; body.textContent = '扫描失败：' + e.message; return; }
  }
  if(!_impFiles.length){ body.textContent = '该文件夹下没有视频/音频/图片'; return; }
  /* 与「全部」页同一套筛选栏：类型下拉 + 搜索 + 排序 + 缩放/布局（只在缓存扫描结果上过滤，不重复读盘） */
  const m = S.mtype || 'all', q = String(S.q || '').trim().toLowerCase();
  const isVoicePath = f => /(^|\/)(语音|配音|voice|voices|tts|旁白|朗读)(\/|$)/i.test(String(f.rel || ''));
  const impMatch = f => {
    if(m === 'img' && f.kind !== 'img') return false;
    if(m === 'vid' && f.kind !== 'vid') return false;
    if(m === 'mus' && !(f.kind === 'aud' && !isVoicePath(f))) return false;
    if(m === 'voi' && !(f.kind === 'aud' && isVoicePath(f))) return false;
    if(m === 'char' || m === 'scene' || m === 'prop' || m === 'comp') return false;
    if(q && String(f.name || '').toLowerCase().indexOf(q) < 0) return false;
    return true;
  };
  const cmpStr = (x, y) => String(x || '').localeCompare(String(y || ''), 'zh-CN');
  const dirMul = S.sortDir === 'asc' ? 1 : -1;
  const impCmp = (a, b) => {
    let r = 0;
    if(S.sort === 'name') r = cmpStr(a.name, b.name);
    else if(S.sort === 'type') r = cmpStr(a.ext || a.kind, b.ext || b.kind) || cmpStr(a.name, b.name);
    else if(S.sort === 'dur') r = (Number(a.dur) || 0) - (Number(b.dur) || 0) || cmpStr(a.name, b.name);
    else r = cmpStr(a.rel, b.rel);
    return r * dirMul;
  };
  const shownFiles = _impFiles.filter(impMatch).slice().sort(impCmp);
  if(!shownFiles.length){ body.textContent = '没有符合当前「类型 × 检索」条件的素材'; return; }
  const groups = new Map();
  shownFiles.forEach(f => { if(!groups.has(f.dir)) groups.set(f.dir, []); groups.get(f.dir).push(f); });
  const extUrl = abs => '/api/qwen-studio/tela-director/__ext/' + btoa(unescape(encodeURIComponent(abs))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  for(const [dir, files] of groups){
    const dep = dir ? dir.split('/').length : 0;
    if(dir){
      const hr = document.createElement('div');
      hr.className = 'imp-folder-row';
      hr.style.cssText = 'display:flex;align-items:center;gap:3px;height:16px;padding-left:' + (6 + dep * 12) + 'px;font-size:10px;color:#8fb3d9;line-height:16px;cursor:pointer';
      const key = 'd:' + dir, c = _impCollapsed[key];
      hr.innerHTML = '<span style="width:12px">' + (c ? '▸' : '▾') + '</span><span>📁 ' + dir.split('/').pop() + '</span>';
      hr.onclick = () => { _impCollapsed[key] = !c; renderImportView(); };
      body.appendChild(hr);
      if(c) continue;
    }
    const grid = document.createElement('div');
    grid.className = 'grid imp-grid';
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--gcell,90px),1fr));gap:4px;padding:2px 6px';
    for(const f of files){
      const abs = impJoin(_impDir, f.rel);
      const url = extUrl(abs);
      const card = window.makeImpCard ? window.makeImpCard(f, abs, url) : null;
      if(card) grid.appendChild(card);
    }
    fitCardNames(grid); watchGridFit(grid); observeLazyMedia(grid);
    body.appendChild(grid);
  }
}
window.renderImportView = renderImportView;

/* 素材库框选多选：.mediascroll 空白左键拖矩形，框到的卡片全部选中（Ctrl 叠加） */
(function mediaMarquee(){
  const box = () => $('libraryView');
  let el = null, sx = 0, sy = 0, active = false;
  document.addEventListener('pointerdown', e => {
    if(e.button !== 0 || S.src === 'import') return;
    const b = box(); if(!b || !b.contains(e.target) || e.target.closest('.card')) return;
    active = true; sx = e.clientX; sy = e.clientY;
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;z-index:80;border:1px solid #38bdf8;background:rgba(56,189,248,.14);pointer-events:none';
    document.body.appendChild(el);
  }, true);
  document.addEventListener('pointermove', e => {
    if(!active || !el) return;
    el.style.left = Math.min(sx, e.clientX) + 'px'; el.style.top = Math.min(sy, e.clientY) + 'px';
    el.style.width = Math.abs(e.clientX - sx) + 'px'; el.style.height = Math.abs(e.clientY - sy) + 'px';
  }, true);
  document.addEventListener('pointerup', e => {
    if(!active || !el) return;
    active = false;
    const x1 = Math.min(sx, e.clientX), x2 = Math.max(sx, e.clientX), y1 = Math.min(sy, e.clientY), y2 = Math.max(sy, e.clientY);
    el.remove(); el = null;
    if(x2 - x1 < 6 && y2 - y1 < 6) return;
    const add = e.ctrlKey || e.metaKey;
    const cards = document.querySelectorAll('#allGrid .card');
    let n = 0;
    cards.forEach(c => {
      const r = c.getBoundingClientRect();
      const hit = r.left < x2 && r.right > x1 && r.top < y2 && r.bottom > y1;
      if(!hit){ if(!add) c.classList.remove('sel'); return; }
      c.classList.add('sel'); n++;
    });
    if(n) toast('已框选 ' + n + ' 个素材');
  }, true);
})();
