'use strict';
/* ================= 标签库 / 导航 / 监控 / 初始化 ================= */

/* ---------- 快捷标签库 ---------- */
/* v3 标签库整理（规格A+B+C）：顶行纯分类（「全部」带枚数角标）；预设区纯标签网格（分类过滤联动）；
   已用行按类别聚类、同类同色（4 类 4 色）；<> 规则从数据源头统一：实体类(角色/场景/物品 c2)必带 <>、对白(c3)用 <d>…</d>，风格/镜头/动作(c4/c5)必不带；× 悬停/键盘聚焦才现。 */
const TAG_CATS = [{ id: 'all', name: '全部' }, { id: 'c2', name: '角色/实体' }, { id: 'c3', name: '对白/台词' }, { id: 'c4', name: '画面风格' }, { id: 'c5', name: '动作/镜头' }];
const TAGS = [ // 已用标签（数据源存裸名，<> 按类别规则派生）
  ['角色A', 'c2'], ['场景A', 'c2'], ['物品A', 'c2'], ['对白内容', 'c3'],
  ['35mm胶片感', 'c4'], ['特写镜头', 'c4'], ['慢动作特写', 'c5'],
];
const PRESET_TAGS = [ // 预设标签库：只出现在预设区；点击 → 追加进提示词并进入「已用」
  ['对手A', 'c2'], ['主角B', 'c2'], ['地下酒吧', 'c2'], ['霓虹后巷', 'c2'],
  ['开场白', 'c3'], ['威胁台词', 'c3'], ['低语旁白', 'c3'],
  ['赛博朋克', 'c4'], ['黑色电影光', 'c4'], ['电影感质光', 'c4'], ['冷峻色调', 'c4'],
  ['手持镜头晃动', 'c5'], ['低角度仰拍', 'c5'], ['快切蒙太奇', 'c5'], ['推拉变焦', 'c5'],
];
let tagCat = 'all';
function tagWrap(name, cat){ return cat === 'c2' ? '<' + name + '>' : cat === 'c3' ? '<d>' + name + '</d>' : name; } // 实体类必带 <>；对白 <d></d>；风格/镜头/动作不带
function tagCatName(id){ const c = TAG_CATS.find(x => x.id === id); return c ? c.name : id; }
function tagUsedHas(name, cat){ return TAGS.some(t => t[0] === name && t[1] === cat); }
function useTag(name, cat){ // 追加进提示词 + 进入已用（tdmenu「追加标签」也走这里，闭环）
  const full = tagWrap(name, cat);
  const ta = $('scriptBox');
  if(ta) ta.value += (ta.value ? '\n' : '') + full;
  if(!tagUsedHas(name, cat)) TAGS.push([name, cat]);
  renderTagCats(); renderTagChips();
  toast('已追加标签 ' + full);
}
function sortTagsByCat(list){ // 聚类：同类相邻，类别顺序 = TAG_CATS 顺序
  const ord = c => TAG_CATS.findIndex(x => x.id === c);
  return [...list].sort((a, b) => ord(a[1]) - ord(b[1]));
}
function clearTagRow(box){ // 重渲染不得炸掉 clipkit 的 ≫ 按钮与窗把手（innerHTML='' 会把它们连坐清掉：≫ 永不再现、把手失踪——lead 返修复核发现的连坐 bug）；返回插入锚点保持 [标签…, 把手, ≫] 顺序
  for (const c of [...box.children]) if (!c.classList.contains('ovf') && !c.classList.contains('pw-bar')) c.remove();
  return box.querySelector('.pw-bar') || box.querySelector(':scope > .ovf');
}
function renderTagCats(){ // 顶行 = 只有分类；枚数 = 「全部」右上角小角标（不再单独占位）
  const box = $('tagCats');
  const anchor = clearTagRow(box);
  TAG_CATS.forEach(c => {
    const b = document.createElement('button');
    b.innerHTML = esc(c.name) + (c.id === 'all' ? ' <b class="tg-badge" id="tagCnt">' + TAGS.length + '</b>' : '');
    if(tagCat === c.id) b.classList.add('on');
    b.title = c.id === 'all' ? '看全部（角标 = 已用枚数）' : '只看「' + c.name + '」：预设与已用同步过滤 · 再点一次取消';
    b.onclick = () => { tagCat = (tagCat === c.id ? 'all' : c.id); renderTagCats(); renderTagChips(); renderTagPresets(); };
    box.insertBefore(b, anchor);
  });
}
function renderTagChips(){ // 已用行：按类别聚类 + 小节头「已用/已用·类别」；× 悬停/聚焦才现（键盘 Enter 追加 / Del 删除兜底）
  const box = $('tagUsed');
  const anchor = clearTagRow(box);
  const head = document.createElement('span');
  head.className = 'chip-head'; head.textContent = tagCat === 'all' ? '已用' : '已用·' + tagCatName(tagCat);
  box.insertBefore(head, anchor); // 小节头必须在最左（appendChild 会把它甩到 把手/≫ 之后、被收纳吃掉）
  sortTagsByCat(TAGS.filter(t => tagCat === 'all' || t[1] === tagCat)).forEach(t => {
    const s = document.createElement('span');
    s.className = 'chip ' + t[1]; s.tabIndex = 0;
    const full = tagWrap(t[0], t[1]);
    s.innerHTML = esc(full) + ' <span class="x" title="从已用移除">&#10005;</span>';
    const del = () => { const i = TAGS.findIndex(x => x[0] === t[0] && x[1] === t[1]); if(i >= 0) TAGS.splice(i, 1); renderTagCats(); renderTagChips(); };
    const add = () => { const ta = $('scriptBox'); ta.value += (ta.value ? '\n' : '') + full; toast('已追加标签 ' + full); };
    s.onclick = e => { if(e.target.classList.contains('x')){ del(); return; } add(); };
    s.onkeydown = e => { if(e.key === 'Enter') add(); else if(e.key === 'Delete' || e.key === 'Backspace'){ del(); e.preventDefault(); } };
    box.insertBefore(s, anchor);
  });
}
function renderTagPresets(){ // 预设区：纯标签固定列网格（无分类按钮混排）；单行省略号 + title 全名；点分类 → 只显示该类
  const box = $('tagPresets');
  box.innerHTML = '';
  sortTagsByCat(PRESET_TAGS.filter(t => tagCat === 'all' || t[1] === tagCat)).forEach(t => {
    const s = document.createElement('span');
    s.className = 'chip tp ' + t[1]; s.tabIndex = 0;
    const full = tagWrap(t[0], t[1]);
    s.title = full + (tagUsedHas(t[0], t[1]) ? '（已在已用）' : '') + ' — 点击追加进提示词';
    s.innerHTML = '<span class="nm">' + esc(full) + '</span>';
    const use = () => useTag(t[0], t[1]);
    s.onclick = use; s.onkeydown = e => { if(e.key === 'Enter') use(); };
    box.appendChild(s);
  });
}

/* ---------- 左导航高亮 ---------- */
document.querySelectorAll('.rail .item[data-nav]').forEach(it => {
  it.onclick = () => {
    document.querySelectorAll('.rail .item[data-nav]').forEach(x => x.classList.remove('on'));
    it.classList.add('on');
  };
});

/* ---------- GPU/CPU 假监控 ---------- */
setInterval(() => {
  const g = S.running ? 70 + Math.random() * 25 : 3 + Math.random() * 6;
  const v = S.running ? 14 + Math.random() * 6 : 1.2 + Math.random() * 0.8;
  const c = S.running ? 30 + Math.random() * 30 : 5 + Math.random() * 8;
  $('mGpu').textContent = g.toFixed(0) + '%';
  $('mVram').textContent = v.toFixed(1) + '/22G';
  $('mCpu').textContent = c.toFixed(0) + '%';
}, 1500);

/* ---------- 预置演示数据（对齐视频 t=520 状态） ---------- */
function seed(){
  const refDefs = [['主角', '#233a5e'], ['背景2', '#3a2a4e'], ['对手A', '#4e2330']];
  refDefs.forEach((rd, i) => {
    S.refs.push({ id: uid(), url: placeholder(300, 400, rd[1], rd[0]), name: rd[0], sel: i === 0 });
  });
  const clipDefs = [
    { start: 0,  dur: 12, color: '#2a1a3e', gens: 2 },
    { start: 12, dur: 10, color: '#1a2a3e', gens: 1 },
    { start: 22, dur: 8,  color: '#3e2a1a', gens: 1 },
    { start: 30, dur: 12, color: '#1a3e2a', gens: 1 },
    { start: 42, dur: 8,  color: '',        gens: 0 },
  ];
  clipDefs.forEach((cd, i) => {
    const versions = [];
    for(let k = 0; k < cd.gens; k++) versions.push(placeholder(320, 180, cd.color, '段' + (i + 1)));
    S.clips.push({
      id: uid(), start: cd.start, dur: cd.dur,
      versions, cur: versions.length - 1, gen: cd.gens > 0,
      join: 39, tags: i === 3 ? ['二采'] : [], sel: i === 3,
    });
  });
  S.auds.push({ id: uid(), start: 0, dur: 42, seedn: 12345 });
  // P6：预置逐句字幕小块（演示文案对齐视频台词）
  [[0, 6, '主角走进地下酒吧'], [8, 6, '对手 A 举起电锯'], [18, 5, '霓虹闪烁 · 烟雾缭绕'], [30, 6, '主角开场白']].forEach(sd => {
    S.subs.push({ id: uid(), start: sd[0], dur: sd[1], text: sd[2] });
  });
}

/* ---------- 初始化 ---------- */
const DEMO_SCRIPT_TEXT =
  '<主角>：来自 <Picture 1>，身着深色战术夹克与黑色战术背心，黑色衬衫冷峻，右臂与拳头包裹着半透明蓝色能量光。\n\n' +
  '<背景 2>：来自 <Picture 2>，赛博朋克风格地下酒吧内部，木质吧台、酒柜、红蓝霓虹灯牌、烟雾缭绕。\n\n' +
  '<Picture 3> 包含3个角色，分别为：\n' +
  '<对手 A>：穿黑色皮衣，手持电锯，姿态充满威胁；\n' +
  '<对手 B>：穿红色机械义肢，手持电锯，姿态充满威胁；\n' +
  '<对手 C>：穿战术背心，肌肉发达，右臂有机械义肢。\n\n' +
  'summary:\n' +
  '[reference generation] 电影感质光，24fps，手持镜头晃动，蓝红霓虹光与酒吧暖光交织，高动态范围。';

/* M1：真实素材默认展示（没有存档时走这里）——全真实 URL；参考图=前3张真图，主轨=前5个真视频按真实时长铺，音频轨=真音乐(或第一条语音)，字幕清空（演示文案保留在提示词框） */
function applyRealShowcase(assets){
  S.all = assets;
  const imgs = assets.filter(a => a.kind === 'img');
  const vids = assets.filter(a => a.kind === 'vid').slice().sort((a, b) => ((a.rootKey ? 1 : 0) - (b.rootKey ? 1 : 0)) || String(a.file || a.rel || '').localeCompare(String(b.file || b.rel || ''), 'en')); // 演示铺轨优先素材库视频（「视频·」可读名），插件输出库(gen)项进媒体架浏览池
  const auds = assets.filter(a => a.kind === 'aud');
  S.refs.length = 0; S.clips.length = 0; S.clips2.length = 0; S.auds.length = 0; S.subs.length = 0; S.marks.length = 0;
  S.trackSolo = null;
  TK_KEYS.forEach(k => { S.trackState[k].locked = false; S.trackState[k].hidden = false; S.trackState[k].muted = false; });
  imgs.slice(0, 3).forEach((a, i) => S.refs.push({ id: uid(), url: a.url, name: a.name, sel: i === 0 }));
  let t = 0;
  vids.slice(0, 5).forEach((a, i) => {
    const d = (Number.isFinite(a.dur) && a.dur > 0) ? Math.round(a.dur * 100) / 100 : 5;
    S.clips.push({ id: uid(), start: Math.round(t * 100) / 100, dur: d, versions: [a.url], cur: 0, gen: true, join: 39, tags: [], name: a.name, srcId: a.id, mediaKind: 'vid', sel: i === 0 });
    t = Math.round((t + d) * 100) / 100;
  });
  const aud = auds.find(a => a.subtype === 'music') || auds[0];
  if(aud){
    const d = Math.max(0.5, Math.round((Number.isFinite(aud.dur) && aud.dur > 0 ? aud.dur : 6) * 100) / 100);
    S.auds.push({ id: uid(), start: 0, dur: d, seedn: uid() * 7919, name: aud.name, url: aud.url, srcId: aud.id, sel: false });
  }
  S.playT = 0; S.zoom = 18; S.pass = 2;
}

async function init(){
  let manifest = null;
  try { if(window.TelaStore) manifest = await window.TelaStore.ready(); } catch { }
  let restored = false;
  // M2 预留：有参数配置存档时先还原现场（TelaStore.restoreIntoState）。M1 阶段 always false。
  if(window.TelaStore && typeof window.TelaStore.restoreIntoState === 'function') restored = await window.TelaStore.restoreIntoState(S);
  const realAssets = (!restored && manifest && manifest.items && manifest.items.length && window.TelaStore) ? window.TelaStore.toAssets(manifest.items) : [];
  if(!restored){
    if(realAssets.length) applyRealShowcase(realAssets);
    else seed(); // 离线兜底：真实清单也拿不到时才用彩色占位演示
    $('scriptBox').value = DEMO_SCRIPT_TEXT;
  } else {
    $('scriptBox').value = (typeof S.scriptText === 'string') ? S.scriptText : ''; // M2：还原存档里的提示词文本
  }
  S.scriptText = $('scriptBox').value; // 参数面板「AI生成→提示词」页复用 #scriptBox：与 M2 快照 scriptText 同源（在填写默认值之后同步，防重渲染重建时读到空串）
  renderTagCats();
  renderTagChips();
  renderTagPresets();
  renderRefs();
  renderAll();
  layout();
  setPass(restored && S.pass ? S.pass : 2);
  setPlayT(restored ? S.playT : (realAssets.length ? 0 : 707 / 24));
  if(window.TelaStore && typeof window.TelaStore.afterInit === 'function') window.TelaStore.afterInit(S);
}
init().catch(e => { try { console.error('[tela] init failed', e); seed(); renderTagCats(); renderTagChips(); renderTagPresets(); renderRefs(); renderAll(); layout(); setPass(2); } catch { } });
