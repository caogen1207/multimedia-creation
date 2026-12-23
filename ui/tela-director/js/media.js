'use strict';
/* ================= 媒体架（批次B：剪映式素材系统） =================
   顶行 = 来源/语境维：全部｜片段｜收藏｜导入(动作位)；左列 = 类型维：全部/图片/视频/音乐/语音/角色/场景/道具/构图。
   两维求交 + 名字检索(S.q)。「已用」不再作筛选项，只留卡片角标(P1)。收藏 localStorage 持久 + M2 快照同步。 */
(function injectStyle(){
  const st = document.createElement('style');
  st.textContent = '.m-funnel{overflow-y:auto;min-height:0}'
    + '.favmark{position:absolute;top:2px;left:3px;z-index:3;font-size:12px;color:#f5b942;text-shadow:0 1px 2px #000}'
    + '.m-import-menu{position:fixed;z-index:60;background:#181d23;border:1px solid var(--line);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:4px;box-shadow:0 8px 24px rgba(0,0,0,.5)}'
    + '.m-import-menu button{border:none;background:#222831;color:#dfe9ef;font-size:12px;padding:7px 12px;border-radius:6px;cursor:pointer;text-align:left;white-space:nowrap}'
    + '.m-import-menu button:hover{background:#2b333d}';
  document.head.appendChild(st);
})();

function renderRefs(){
  const g = $('refGrid');
  g.innerHTML = '';
  S.refs.forEach((r, idx) => {
    const d = document.createElement('div');
    d.className = 'card' + (r.sel ? ' sel' : '');
    d.innerHTML = '<img src="' + r.url + '"><span class="num">' + (idx + 1) +
      '</span><span class="tag">' + esc(r.name) + '</span><span class="del">&#10005;</span>';
    d.onclick = e => {
      if(e.target.classList.contains('del')){
        S.refs = S.refs.filter(x => x !== r);
      } else {
        r.sel = !r.sel;
      }
      renderRefs();
    };
    g.appendChild(d);
  });
  const add = document.createElement('div');
  add.className = 'addcard';
  add.innerHTML = '<span style="font-size:20px">＋</span><span>添加参考图</span>';
  add.onclick = () => pickFiles('ref');
  g.appendChild(add);
  $('refUse').textContent = S.refs.filter(r => r.sel).length;
}

function isUsedAsset(a){ return S.clips.concat(S.clips2).some(c => c.srcId === a.id) || S.auds.some(x => x.srcId === a.id || x.url === a.url); } // P1：已排进时间轴的素材标"已添加"（批次B起只作角标，不再是筛选项）

/* —— 收藏（localStorage 持久；M2 快照里有 favs 数组，还原时覆盖 —— 见 tela-store） —— */
const FAV_LS = 'qstudio.tela.favs';
function loadFavs(){ try { const v = JSON.parse(localStorage.getItem(FAV_LS) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } }
function saveFavs(){ try { localStorage.setItem(FAV_LS, JSON.stringify(Array.from(S.favs || []))); } catch { } if(window.TelaStore) TelaStore.markDirty(); }
function isFav(a){ return !!S.favs && S.favs.has(a.id); }
function toggleFav(a){
  if(!S.favs) S.favs = loadFavs();
  const on = !S.favs.has(a.id);
  if(on) S.favs.add(a.id); else S.favs.delete(a.id);
  saveFavs(); renderAll();
  toast(on ? '已收藏 ★（「收藏」视图可见）' : '已取消收藏');
}
window.toggleFav = toggleFav; // 批次C 右键菜单将调用
S.favs = loadFavs();

/* —— 片段视图：当前选中片段（轨道段/音频段）引用的素材集合 —— */
function selectedRefIds(){
  const ids = new Set(), urls = new Set();
  S.clips.concat(S.clips2).forEach(c => { if(c.sel){ if(c.srcId) ids.add(c.srcId); (c.versions || []).forEach(u => urls.add(u)); } });
  S.auds.forEach(a => { if(a.sel){ if(a.srcId) ids.add(a.srcId); if(a.url) urls.add(a.url); } });
  const nSel = S.clips.concat(S.clips2).filter(c => c.sel).length + S.auds.filter(a => a.sel).length;
  return { ids, urls, nSel };
}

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

function renderAll(){
  const g = $('allGrid');
  g.innerHTML = '';
  const q = (S.q || '').trim().toLowerCase();
  const src = S.src || 'all', m = S.mtype || 'all';
  const ref = (src === 'clip') ? selectedRefIds() : null;
  const list = S.all.filter(a => {
    if(!matchType(a, m)) return false;
    if(src === 'clip' && !((a.id && ref.ids.has(a.id)) || ref.urls.has(a.url))) return false;
    if(src === 'fav' && !isFav(a)) return false;
    if(q && String(a.name || '').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  if(!list.length){
    const tip = document.createElement('div');
    tip.style.cssText = 'grid-column:1/-1;color:var(--dim2);font-size:12px;padding:8px 2px';
    if(src === 'clip') tip.textContent = ref.nSel ? '选中的片段没有引用媒体架里的素材' : '点选时间轴上的片段 —— 它引用的素材会全部显示在这里';
    else if(src === 'fav') tip.textContent = '还没有收藏 —— 右键素材卡「收藏」（右键菜单批次C 上线）；已收藏的素材带 ★ 角标';
    else tip.textContent = S.all.length ? '没有符合当前「来源 × 类型 × 检索」组合的素材' : '媒体架还空着 —— 用顶行「导入」引入本地目录或单/多个文件';
    g.appendChild(tip);
  }
  list.forEach(a => {
    const d = document.createElement('div');
    d.className = 'card' + (isUsedAsset(a) ? ' used' : '');
    let inner;
    if(a.kind === 'vid') inner = '<video src="' + esc(a.url) + '" muted preload="metadata" playsinline></video>';
    else if(a.kind === 'aud') inner = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--dim)">&#127925;</div>';
    else inner = '<img src="' + esc(a.url) + '" loading="lazy" decoding="async" alt="' + esc(a.name || '') + '">';
    d.innerHTML = inner + (isFav(a) ? '<span class="favmark">★</span>' : '') + '<span class="tag">' + esc(a.name) + '</span><span class="added">已添加</span><span class="del">&#10005;</span>';
    d.draggable = true;
    d.ondragstart = e => {
      e.dataTransfer.setData('application/x-tela-asset', JSON.stringify({ id: a.id, kind: a.kind, name: a.name, url: a.url, dur: a.dur, rel: a.rel, subtype: a.subtype }));
      e.dataTransfer.effectAllowed = 'copy';
    };
    if(a.kind === 'vid'){
      const vd = d.querySelector('video');
      if(vd) vd.addEventListener('loadedmetadata', () => {
        if(!Number.isFinite(a.dur) && Number.isFinite(vd.duration) && vd.duration > 0){ a.dur = Math.round(vd.duration * 1000) / 1000; }
      }, { once: true });
    }
    d.onclick = e => {
      if(e.target.classList.contains('del')){
        S.all = S.all.filter(x => x !== a);
      } else {
        previewAsset(a);
      }
      renderAll();
    };
    g.appendChild(d);
  });
  updateStat();
}

function updateStat(){
  const i = S.all.filter(a => a.kind === 'img').length;
  const v = S.all.filter(a => a.kind === 'vid').length;
  const u = S.all.filter(a => a.kind === 'aud').length;
  const used = S.all.filter(isUsedAsset).length;
  $('filterStat').textContent = '图 ' + i + ' · 视频 ' + v + ' · 音频 ' + u + ' · 已用 ' + used;
  $('mediaCnt').textContent = '段 ' + (S.clips.length + S.clips2.length);
}

/* —— 顶行：来源/语境维（全部/片段/收藏 是筛选位，再点已选 = 回到全部；导入是动作位不落筛选态） —— */
document.querySelectorAll('#mTabs .mt[data-src]').forEach(b => {
  b.onclick = () => {
    const s = b.dataset.src;
    if(s === 'import'){ openImportMenu(b); return; }
    S.src = (S.src === s) ? 'all' : s;
    document.querySelectorAll('#mTabs .mt[data-src]').forEach(x => { if(x.dataset.src !== 'import') x.classList.toggle('on', x.dataset.src === S.src); });
    closeImportMenu();
    renderAll();
  };
});
/* —— 左列：类型维（再点已选 = 回到全部） —— */
document.querySelectorAll('#mFunnel button[data-m]').forEach(b => {
  b.onclick = () => {
    S.mtype = (S.mtype === b.dataset.m) ? 'all' : b.dataset.m;
    document.querySelectorAll('#mFunnel button[data-m]').forEach(x => x.classList.toggle('on', x.dataset.m === S.mtype));
    renderAll();
  };
});
$('mediaSearch').oninput = e => { S.q = e.target.value; renderAll(); };

/* —— 片段视图联动：选中态指纹轮询（不碰 clipkit 在途代码），选中变 → 重渲染 —— */
let lastSelFp = '';
setInterval(() => {
  const fp = S.clips.concat(S.clips2, S.auds).filter(x => x.sel).map(x => x.id).join(',') + '|' + S.clips.length + '/' + S.clips2.length + '/' + S.auds.length;
  if(fp !== lastSelFp){ lastSelFp = fp; renderAll(); }
}, 600);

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
  importMenu.innerHTML = '<button type="button" data-imp="file">导入文件（单/多个）</button><button type="button" data-imp="dir">导入整个目录</button>';
  importMenu.querySelector('[data-imp="file"]').onclick = () => { closeImportMenu(); pickFiles('all'); };
  importMenu.querySelector('[data-imp="dir"]').onclick = () => { closeImportMenu(); const fp = $('folderPick'); if(fp){ fp.value = ''; fp.click(); } };
  document.body.appendChild(importMenu);
  setTimeout(() => { document.addEventListener('click', onDocCloseImport, { once: true }); }, 0);
}
function onDocCloseImport(e){ if(importMenu && importMenu.contains(e.target)) return; closeImportMenu(); }

function pickFiles(target){
  const inp = $('filePick');
  inp.value = '';
  inp.dataset.target = target;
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
  S.all.push({ id: stableImportId(f), url: URL.createObjectURL(f), name: f.name, kind: type.kind, subtype: type.subtype, dur: null, importedAt: new Date().toISOString(), file: f.name });
  return true;
}
$('filePick').onchange = e => {
  const target = e.target.dataset.target;
  const files = [...e.target.files];
  let n = 0, skipped = 0;
  files.forEach(f => {
    if(target === 'ref'){
      if(S.refs.length >= 9){ skipped++; return; }
      S.refs.push({ id: uid(), url: URL.createObjectURL(f), name: f.name, sel: true }); n++;
    } else if(addImportedFile(f)) n++;
    else skipped++;
  });
  renderRefs(); renderAll();
  toast('已导入 ' + n + ' 个素材' + (skipped ? '（' + skipped + ' 个类型不支持/超出上限）' : ''));
};
$('folderPick').onchange = e => {
  const files = [...e.target.files];
  let n = 0, skipped = 0;
  files.forEach(f => { if(addImportedFile(f)) n++; else skipped++; });
  renderAll();
  toast('目录导入 ' + n + ' 个素材' + (skipped ? '（滤除 ' + skipped + ' 个非媒体文件）' : ''));
};

function previewAsset(a){
  const st = $('stage');
  st.querySelectorAll('img,video,audio').forEach(n => n.remove());
  $('stagePh').style.display = 'none';
  $('stageMeta').style.display = 'block';
  if(a.kind === 'vid'){
    const v = document.createElement('video');
    v.src = a.url; v.muted = true; v.controls = true;
    st.appendChild(v);
  } else if(a.kind === 'img'){
    const im = document.createElement('img');
    im.src = a.url;
    st.appendChild(im);
  } else {
    const au = document.createElement('audio');
    au.src = a.url; au.controls = true; au.preload = 'metadata'; au.style.maxWidth = '86%';
    st.appendChild(au);
    toast('音频素材：' + a.name);
  }
}
