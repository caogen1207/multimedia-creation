'use strict';
/* ================= 时间轴（核心，1:1 复刻） ================= */
window.TS = S; // panewins.js 内有同名局部 S（窗布局状态），时间轴数据统一从这里取全局状态

/* ================= T4：时间轴偏好（三开关/波形占比/轨道高度/显示设置） ================= */
const TL_PREF_KEY = 'qstudio.tl.prefs.v1';
const TL_PREF_DEFAULT = { magnetMain: true, autoSnap: true, linkage: true, linkSubs: true, linkMarks: true, waveRatio: 'mid', trackHeight: null, showWave: true, showInfo: true, showJoins: true, showSlots: true };
const WAVE_RATIOS = { low: 0.20, mid: 0.36, high: 0.58 };
let TLP = Object.assign({}, TL_PREF_DEFAULT);
try { const raw = localStorage.getItem(TL_PREF_KEY); if(raw) Object.assign(TLP, JSON.parse(raw) || {}); } catch { }
if(!WAVE_RATIOS[TLP.waveRatio]) TLP.waveRatio = 'mid';
window.TLPrefs = TLP;
function saveTLPrefs(){ try { localStorage.setItem(TL_PREF_KEY, JSON.stringify(TLP)); } catch { } }
function fmtTimecode(sec){
  const totalF = Math.max(0, Math.round((Number(sec) || 0) * FPS));
  const ff = totalF % FPS, totalS = Math.floor(totalF / FPS);
  const ss = totalS % 60, mm = Math.floor(totalS / 60) % 60, hh = Math.floor(totalS / 3600);
  const p = n => String(n).padStart(2, '0');
  return p(hh) + ':' + p(mm) + ':' + p(ss) + ':' + p(ff);
}
window.fmtTimecode = fmtTimecode;
/* 剪映式中间省略：保留名字头+尾+扩展名（title 仍挂全名） */
function middleEllipsisName(name, maxLen){
  const str = String(name || ''); maxLen = Math.max(4, maxLen | 0);
  if(str.length <= maxLen) return str;
  const dot = str.lastIndexOf('.');
  const ext = (dot > 0 && str.length - dot <= 6) ? str.slice(dot) : '';
  const stem = ext ? str.slice(0, dot) : str;
  const room = Math.max(2, maxLen - ext.length - 1);
  const head = Math.ceil(room * 0.58), tail = Math.max(1, room - head);
  return stem.slice(0, head) + '…' + stem.slice(stem.length - tail) + ext;
}
window.middleEllipsisName = middleEllipsisName;
function clipFileLabel(c, fallbackIdx){
  let src = c.versions && c.versions[c.cur];
  let base = '';
  if(typeof src === 'string' && src && !/^data:/i.test(src) && !/^blob:/i.test(src)){
    try { const p = new URL(src, location.href).pathname.split('/').filter(Boolean).pop() || ''; base = decodeURIComponent(p); } catch { }
  }
  if((!base || base.length > 120) && S.all){
    const a = S.all.find(x => x.id === c.srcId);
    if(a){ base = a.file || a.filename || (a.rel ? String(a.rel).split('/').pop() : '') || a.name || ''; }
  }
  if(!base){
    if(c.name) base = c.name;
    else if(/^blob:/i.test(src || '')) base = '本地素材';
    else if(c.gen) base = '占位素材·段' + (fallbackIdx || '');
    else base = '未生成素材';
  }
  const ext = /\.(mp4|webm|mov|m4v|png|jpe?g|webp|gif|bmp)$/i.test(base) ? '' : (c.mediaKind === 'vid' ? '.mp4' : c.mediaKind === 'img' ? '.png' : '');
  return ext && base.indexOf('.') < 0 ? base + ext : base;
}
window.clipFileLabel = clipFileLabel;
const VideoClipPeaks = {}, VideoPseudoPeaks = {}, VideoPeakState = {};
/* 后端 ffmpeg 真峰值缓存（按源 URL 键；real=真波形，noaudio=无音轨/提取失败，不画假波纹） */
const RealPeaks = {}, RealPeakState = {};
function telaFfmpegPath(){
  const c = selectedClip(); const ff = c && c.genParams && c.genParams.engine && c.genParams.engine.ffmpegPath;
  return ff || 'D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin\\ffmpeg.exe';
}
function telaRealPeaks(src, bins){
  if(!src || /^data:/i.test(src) || RealPeakState[src]) return RealPeaks[src] || null;
  if(location.protocol === 'file:') return null; // 无后端：由 WebAudio 解码兜底
  RealPeakState[src] = 'loading';
  fetch('/api/qwen-studio/tela-peaks', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: src, bins: bins || 96, ffmpegPath: telaFfmpegPath() }) })
    .then(r => r.json()).then(j => {
      if(j && j.ok && Array.isArray(j.peaks) && j.peaks.length){
        RealPeaks[src] = Float32Array.from(j.peaks); RealPeakState[src] = 'real';
      } else RealPeakState[src] = 'noaudio';
      drawWave(); drawClipWaves();
    }).catch(() => { RealPeakState[src] = 'failed'; });
  return null;
}
function hashStr(s){ let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function videoWavePeaks(c){
  const src = c.versions && c.versions[c.cur]; if(!src) return null;
  if(VideoClipPeaks[src]) return VideoClipPeaks[src];
  if(VideoPseudoPeaks[src]) return VideoPseudoPeaks[src];
  const rnd = mulberry32(hashStr(String(src)) || 1), N = 64, arr = new Float32Array(N);
  for(let i = 0; i < N; i++){ const env = 0.28 + 0.72 * Math.pow(Math.sin((i + 1) / (N + 1) * Math.PI), 0.55); arr[i] = Math.max(0.08, Math.min(1, env * (0.35 + rnd() * 0.65))); }
  VideoPseudoPeaks[src] = arr; return arr;
}
function requestVideoPeaks(c){
  const src = c.versions && c.versions[c.cur]; if(!src || /^data:/i.test(src) || VideoPeakState[src]) return;
  if(telaRealPeaks(src, 128)){ VideoClipPeaks[src] = RealPeaks[src]; VideoPeakState[src] = 'ok'; drawClipWaves(); return; }
  VideoPeakState[src] = 'loading';
  try {
    if(!_actx) _actx = new (window.AudioContext || window.webkitAudioContext)();
    fetch(src).then(r => r.arrayBuffer()).then(buf => _actx.decodeAudioData(buf)).then(ac => {
      const ch = ac.getChannelData(0), N = 128, step = Math.max(1, Math.floor(ch.length / N)), pk = new Float32Array(N); let mx = 0;
      for(let i = 0; i < N; i++){ let m = 0; const s0 = i * step, s1 = Math.min(ch.length, s0 + step); for(let j = s0; j < s1; j++){ const v = Math.abs(ch[j]); if(v > m) m = v; } pk[i] = m; if(m > mx) mx = m; }
      if(mx > 0) for(let i = 0; i < N; i++) pk[i] = Math.min(1, pk[i] / mx * 0.95 + 0.04);
      VideoClipPeaks[src] = pk; VideoPeakState[src] = 'ok'; drawClipWaves();
    }).catch(() => { VideoPeakState[src] = 'failed'; drawClipWaves(); });
  } catch { VideoPeakState[src] = 'failed'; }
}
/* T4：给每个视频片段信息带下方画音频波形（真峰值优先；解不出 mp4 音轨则画稳定示意波形并缓存状态供说明） */
function drawClipWaves(){
  if(typeof TLP !== 'object' || TLP.showWave === false) return;
  document.querySelectorAll('#vTrack .clip .clip-wave, #vTrack2 .clip .clip-wave').forEach(cv => {
    const clipEl = cv.closest('.clip'); if(!clipEl) return;
    const id = String(clipEl.dataset.id);
    const c = S.clips.concat(S.clips2).find(x => String(x.id) === id); if(!c) return;
    const w = Math.max(1, Math.floor(cv.clientWidth || clipEl.clientWidth)), h = Math.max(1, Math.floor(cv.clientHeight));
    if(!w || !h) return;
    if(cv.width !== w) cv.width = w; if(cv.height !== h) cv.height = h;
    const g = cv.getContext('2d'); if(!g) return; g.clearRect(0, 0, w, h);
    const isDrive = !!(c.driveAudio && c.driveAudio.url); // U3：音频驱动空占位符的波形来自 driveAudio
    const src = isDrive ? c.driveAudio.url : (c.versions && c.versions[c.cur]);
    const peakSrc = isDrive ? { versions: [c.driveAudio.url], cur: 0 } : c;
    const real = RealPeaks[src] || VideoClipPeaks[src];
    if(!real){
      if(RealPeakState[src] === 'noaudio' || RealPeakState[src] === 'failed'){ cv.dataset.peaks = 'none'; g.clearRect(0, 0, w, h); return; } // 无音轨/提取失败：不画假波纹
      if(RealPeakState[src] === 'loading' || VideoPeakState[src] === 'loading'){ cv.dataset.peaks = 'pending'; return; }
      // 修复：旧白名单只认 file:/http(s):// 开头，漏掉 DSH 桌面版 dsh-app://app/... 协议 →
      // 音频驱动空占位符的波形既不取后端 ffmpeg 真峰值、也不走 WebAudio 解码，画布一直空白。
      // 改为只要不是 data:/blob: 就去取真峰值（blob: 导入素材走 WebAudio 解码）；file:// 页面在 telaRealPeaks 内自然跳过。
      if(src && !/^data:/i.test(src)){
        if(!/^blob:/i.test(src)) telaRealPeaks(src, 128);
        requestVideoPeaks(peakSrc);
        cv.dataset.peaks = 'pending'; return;
      }
    }
    const peaks = real || videoWavePeaks(peakSrc); if(!peaks) return;
    if(!real) requestVideoPeaks(peakSrc);
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, 'rgba(24,32,38,.88)'); grad.addColorStop(1, 'rgba(8,18,16,.92)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const N = Math.min(peaks.length, Math.max(8, Math.floor(w / 3))), bw = w / N, mid = h / 2;
    g.fillStyle = real ? 'rgba(110,231,183,.85)' : 'rgba(148,197,180,.52)';
    // U3：音频驱动波形按 inPoint/dur 切片（裁剪后只画留下的区间）
    const sDur = Math.max(0.001, isDrive ? (Number(c.driveAudio.dur) || c.dur) : 0);
    const f0 = isDrive ? Math.max(0, Math.min(1, (Number(c.inPoint) || 0) / sDur)) : 0;
    const f1 = isDrive ? Math.max(f0 + 0.001, Math.min(1, f0 + c.dur / sDur)) : 1;
    for(let i = 0; i < N; i++){
      const p = peaks[Math.floor((f0 + (f1 - f0) * (i / N)) * peaks.length)] || 0;
      const amp = Math.max(1, p * (h * 0.44));
      g.fillRect(i * bw + Math.max(0, bw * 0.15), mid - amp, Math.max(1, bw * 0.7), amp * 2);
    }
    cv.dataset.peaks = real ? (RealPeaks[src] ? 'real' : 'decoded') : 'synthetic';
  });
}
let _waveRaf = 0;
function scheduleClipWaves(){ if(_waveRaf) return; _waveRaf = requestAnimationFrame(() => { _waveRaf = 0; try { drawClipWaves(); } catch { } }); }
window.redrawClipWaves = () => scheduleClipWaves();
function waveHeightPct(){ return Math.round((WAVE_RATIOS[TLP.waveRatio] || WAVE_RATIOS.mid) * 100) + '%'; }
function applyWaveRatioToDOM(){
  document.querySelectorAll('#vTrack .clip-wave, #vTrack2 .clip-wave').forEach(cv => { cv.style.height = waveHeightPct(); });
  scheduleClipWaves();
}
function applyDisplayPrefs(){
  const tl = $('panelTl'); if(!tl) return;
  tl.classList.toggle('tl-noinfo', TLP.showInfo === false);
  tl.classList.toggle('tl-nowave', TLP.showWave === false);
  tl.classList.toggle('tl-hide-slots', TLP.showSlots === false); // U4：接帧条彻底退役，改为「首/尾帧小图」显隐开关
  if(TLP.showWave !== false) scheduleClipWaves();
}

/* ================= U1：时间轴历史栈（撤销/重做） + 鼠标模式 ================= */
const TL_HISTORY_MAX = 80;
let _tlUndo = [], _tlRedo = [];
let TL_MODE = 'select'; // select | split | left_all | right_all
function tlSnapshot(){
  return JSON.stringify({
    clips: S.clips, clips2: S.clips2, auds: S.auds, subs: S.subs, marks: S.marks || [],
    selClip: S.clips.concat(S.clips2).filter(c => c.sel).map(c => c.id),
    selAud: S.auds.filter(a => a.sel).map(a => a.id), selSub: S.subs.filter(s => s.sel).map(s => s.id)
  });
}
function updateHistoryUI(){
  const u = $('btnUndo'), r = $('btnRedo');
  if(u){ u.classList.toggle('off', !_tlUndo.length); u.title = (_tlUndo.length ? '撤销（Ctrl+Z）· 上一步：' + _tlUndo[_tlUndo.length - 1].label : '撤销（Ctrl+Z）：没有可撤销的操作'); }
  if(r){ r.classList.toggle('off', !_tlRedo.length); r.title = (_tlRedo.length ? '重做/恢复（Ctrl+Y）· 下一步：' + _tlRedo[_tlRedo.length - 1].label : '重做/恢复（Ctrl+Y）：没有可重做的操作'); }
}
function pushUndo(label, snapshotBefore){
  const snap = snapshotBefore || tlSnapshot();
  _tlUndo.push({ label: label || '编辑', snap });
  if(_tlUndo.length > TL_HISTORY_MAX) _tlUndo.shift();
  _tlRedo = [];
  updateHistoryUI();
}
window.pushUndo = pushUndo;
window.tlSnapshot = tlSnapshot;
function restoreTimelineFromSnapshot(str){
  let st = null; try { st = JSON.parse(str); } catch { return false; }
  if(!st) return false;
  hideSlotHover(); closeSlotMenu(); closeTlPop(); hideTlSnapLine();
  S.clips.length = 0; (st.clips || []).forEach(c => S.clips.push(c));
  S.clips2.length = 0; (st.clips2 || []).forEach(c => S.clips2.push(c));
  S.auds.length = 0; (st.auds || []).forEach(a => S.auds.push(a));
  S.subs.length = 0; (st.subs || []).forEach(s => S.subs.push(s));
  S.marks = (st.marks || []).map(m => Object.assign({}, m));
  const sc = new Set(st.selClip || []), sa = new Set(st.selAud || []), ss = new Set(st.selSub || []);
  S.clips.concat(S.clips2).forEach(c => { c.sel = sc.has(c.id); });
  S.auds.forEach(a => { a.sel = sa.has(a.id); });
  S.subs.forEach(s => { s.sel = ss.has(s.id); });
  const maxId = Math.max(0, ...[S.clips, S.clips2, S.auds, S.subs, S.marks].map(arr => arr.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0)));
  if(window.ensureUidAbove) window.ensureUidAbove(maxId);
  syncGenModes();
  layout();
  if(window.ClipKit){
    const c = selectedClip(); const a = selectedAudioItem(); const s = selectedSubItem();
    if(c && window.ClipKit.onSelect) window.ClipKit.onSelect(c);
    else if(a && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(a.id);
    else if(s && window.ClipKit.onSubSelect) window.ClipKit.onSubSelect(s);
    else if(window.ClipKit.syncAfterTracks) window.ClipKit.syncAfterTracks();
  }
  updateHistoryUI();
  return true;
}
function undoLastTimeline(){
  if(!_tlUndo.length) return toast('没有可撤销的操作');
  const e = _tlUndo.pop();
  _tlRedo.push({ label: e.label, snap: tlSnapshot() });
  restoreTimelineFromSnapshot(e.snap);
  toast('已撤销：' + e.label);
}
function redoLastTimeline(){
  if(!_tlRedo.length) return toast('没有可重做的操作（先撤销一步才能重做/恢复）');
  const e = _tlRedo.pop();
  _tlUndo.push({ label: e.label, snap: tlSnapshot() });
  restoreTimelineFromSnapshot(e.snap);
  toast('已重做/恢复：' + e.label);
}
window.undoTimeline = undoLastTimeline; window.redoTimeline = redoLastTimeline;
window.getTimelineHistory = () => ({ undo: _tlUndo.map(x => x.label), redo: _tlRedo.map(x => x.label) });

function tlSetMode(m){
  if(['select', 'split', 'left_all', 'right_all'].indexOf(m) < 0) return;
  TL_MODE = m;
  const tl = $('panelTl');
  if(tl){ tl.classList.toggle('tl-mode-split', m === 'split'); tl.classList.toggle('tl-mode-leftall', m === 'left_all'); tl.classList.toggle('tl-mode-rightall', m === 'right_all'); }
  document.body.classList.toggle('tl-mode-split', m === 'split');
  // 按钮图标随模式（U4顶行有则更新；没有也不报错）
  const ic = $('modeIcon'); if(ic) ic.innerHTML = m === 'split' ? '&#9986;' : m === 'left_all' ? '&#8676;' : m === 'right_all' ? '&#8677;' : '&#10145;';
  if(window.ClipKit && window.ClipKit.fitRows) setTimeout(() => window.ClipKit.fitRows(), 0);
  const names = { select: '选择', split: '分割', left_all: '向左全选', right_all: '向右全选' };
  toast('时间轴鼠标模式：' + names[m] + (m === 'split' ? '（点片段/音频某处切两段 · B 回到选择）' : m === 'left_all' ? '（点空白选中播放头左侧全部片段）' : m === 'right_all' ? '（点空白选中播放头右侧全部片段）' : '（A）'));
}
window.tlSetMode = tlSetMode; window.tlGetMode = () => TL_MODE;
function selectBySide(side){
  const t = S.playT, eps = 1e-6;
  const hit = x => side === 'left' ? (x.start < t - eps) : (x.start >= t - eps);
  let n = 0;
  S.clips.forEach(c => { c.sel = hit(c); if(c.sel) n++; });
  S.clips2.forEach(c => { c.sel = hit(c); if(c.sel) n++; });
  S.auds.forEach(a => { a.sel = hit(a); if(a.sel) n++; });
  S.subs.forEach(s => { s.sel = hit(s); if(s.sel) n++; });
  renderClips(); drawWave(); renderSubs(); updateToolStates(); updateInfo();
  const sc = S.clips.find(c => c.sel) || S.clips2.find(c => c.sel);
  if(sc && window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(sc);
  toast((side === 'left' ? '已向左全选：' : '已向右全选：') + n + ' 个片段（播放头 ' + fmtDur(t) + '）');
  return n;
}
window.selectLeftAll = () => selectBySide('left');
window.selectRightAll = () => selectBySide('right');

/* T9：总时长完全由真实素材片段算出——主轨/轨道2/音频/字幕里所有实际占时的最大结束时间；
   不再有 Math.max(50,…) 固定尾巴。T10 的首尾帧占位符挂在 clip 上、没有 dur，天然不参与。空轴 → 0。 */
function computeTimelineEnd(){
  let maxEnd = 0;
  [S.clips, S.clips2, S.auds, S.subs].forEach(arr => (arr || []).forEach(x => {
    const st = Number(x.start), du = Number(x.dur);
    if(Number.isFinite(st) && Number.isFinite(du) && du > 0) maxEnd = Math.max(maxEnd, st + du);
  }));
  return maxEnd > 0 ? Math.round(maxEnd * 1000) / 1000 : 0;
}

/* ---------- T1④：主轨强制连续贴紧 00:00（剪映「主轨磁吸」不可关闭的硬规则） ----------
   任何入口改过主轨（增删/粘贴/拖动/闭合空隙/停用启用/恢复存档/初始化）后统一走这里：
   按起点排序（同起点按原顺序），首段归 0，后一段 start = 前一段 end。主轨永远无空缝。 */
function packMain(){
  const list = S.clips || (S.clips = []);
  list.sort((a, b) => (a.start - b.start) || 0);
  let cur = 0;
  list.forEach(c => {
    c.start = Math.round(cur * 1000) / 1000;
    cur += Number(c.dur) || 0;
  });
  return list;
}
window.packMain = packMain;

/* ---------- 总布局 ---------- */
function layout(){
  if(!S._skipPackMain) packMain(); // T1④：每次重排前先收拢主轨（幂等）；组内联动拖动时临时跳过，保证主轨成员与音频精确同步
  ensureAudLaneDom(); // 多音频轨：按 S.auds 的 lane 补齐/移除额外的音频轨行与轨头
  // U1：首次见到真实视频/音频时记下素材原始可用长度（裁剪上限）；已裁过的不覆盖
  S.clips.concat(S.clips2).forEach(c => { if(c && c.srcDur == null && c.gen && isClipVideoMedia(c)) c.srcDur = c.dur; });
  S.auds.forEach(a => { if(a && a.srcDur == null && a.url) a.srcDur = a.dur; });
  S.total = computeTimelineEnd(); // T9：真实片段最大结束时间（主/副轨/音频/字幕），空轴=0
  // T9：空轴给 240px 的最小画布宽度只为显示空态引导与拖动落料区（不影响 S.total=0、标尺只画 0 刻度）
  $('tlCanvas').style.width = (S.total > 0 ? Math.max(S.total * S.zoom, 10) : 240) + 'px';
  applyTrackStates(); // D1：轨道头四钮状态/轨道类名随状态刷新（折叠只改显示，不改这里的状态）
  renderRuler();
  renderClips();
  drawWave();
  renderSubs(); // P6：字幕小块随布局刷新
  positionPlayhead();
  updateInfo();
  if(window.PaneWins && typeof window.PaneWins.syncTracks === 'function') window.PaneWins.syncTracks(); // T1①：空轨隐藏/出现、轨头同步（未手动设高时只切显隐，不重算高度）
  syncExtraAudVisibility(); // 音频轨被折叠/隐藏时，新增音频轨一起收
  if(typeof schedulePreview === 'function') schedulePreview(); // T3：片段增删/移动/总长变化后当前帧预览也跟着刷新
}

/* ---------- 标尺 ---------- */
function renderRuler(){
  const r = $('tlRuler');
  r.innerHTML = '';
  let step = 5;
  if(S.zoom >= 40) step = 1;
  else if(S.zoom >= 20) step = 2;
  else if(S.zoom < 8) step = 10;
  for(let t = 0; t <= S.total + 1e-6; t += step){
    const m = document.createElement('span');
    m.className = 'tick';
    m.style.left = (t * S.zoom) + 'px';
    m.textContent = fmtClock(t);
    r.appendChild(m);
  }
  /* D2①：手动标记点（标尺上的小旗）——点击跳转播放头，右键删除 */
  (S.marks || []).forEach(mk => {
    const el = document.createElement('span');
    el.className = 'tl-mark';
    el.dataset.id = mk.id;
    el.style.left = (mk.t * S.zoom) + 'px';
    el.title = '标记 ' + fmtDur(mk.t) + '（点击跳转播放头 · 右键删除）';
    el.textContent = '\u2691';
    el.onpointerdown = e => e.stopPropagation();
    el.onclick = e => { e.stopPropagation(); setPlayT(mk.t); toast('已跳到标记 ' + fmtDur(mk.t)); };
    el.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); S.marks = S.marks.filter(x => x !== mk); renderRuler(); toast('已删除标记 ' + fmtDur(mk.t)); };
    r.appendChild(el);
  });
}

/* ---------- 片段轨（P17：主轨 + 轨道2 双轨；轨道2 空槽接受媒体架拖拽） ---------- */
function renderClips(){
  const vMain = $('vTrack'), vSub = $('vTrack2');
  if(typeof hideSlotHover === 'function') hideSlotHover(); // T10：重渲染前收起悬停气泡
  vMain.innerHTML = '';
  if(vSub) vSub.innerHTML = '';
  applyTrackStates(); // D1：隐藏/静音/锁定/独奏的类名与按钮态
  if(tkHidden('v1')){
    vMain.innerHTML = '<div class="tl-hidden-note">&#128065; 主视频轨已隐藏（数据保留）· 点轨道头眼睛恢复</div>';
  } else {
    if(!S.clips.length){ // P18：空时间轴引导（剪映式"拖素材开始创作"）
      vMain.innerHTML = '<div class="tl-guide">&#9995; 把素材拖到这里开始创作 · 或点时间轴上的「＋」添加一段</div>';
    }
    renderTrackClips(vMain, S.clips, 0, 'v1');
  }
  const hasV2 = S.clips2.length > 0 || !!S.createV2; // T1①：轨道2 没素材就不存在（点顶部「2」/右键新建时临时显示空轨槽以便投放）
  if(vSub && hasV2){
    if(tkHidden('v2')){
      vSub.innerHTML = '<div class="tl-hidden-note">&#128065; 轨道 2 已隐藏（数据保留）· 点轨道头眼睛恢复</div>';
    } else {
      if(!S.clips2.length) vSub.innerHTML = '<div class="tl-empty-slot">&#8623; 轨道 2 · 空轨槽：从媒体架把素材拖到这里自动落段</div>'; // P17：空轨常显、可接受落段
      renderTrackClips(vSub, S.clips2, S.clips.length, 'v2');
    }
  }
  updateToolStates();
}
function renderTrackClips(v, list, numBase, tkKey){
  list.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'clip' + (c.sel ? ' sel' : '') + (c.gen ? ' gen' : ' empty') + (c.ph ? ' ph' : '') + (c.disabled ? ' disabled' : '');
    d.style.left = (c.start * S.zoom) + 'px';
    d.style.width = Math.max(c.dur * S.zoom - 2, 10) + 'px';
    if(c.tone != null && window.ClipToneFilter) d.style.filter = window.ClipToneFilter(c.tone); // P26：片段配色滤镜（色点排选中的色调）
    // T4：剪映式片段卡片——顶部深色信息带（真实文件名中间省略 + 时:分:秒:帧时长）；下方内容区（缩略图/视频帧；视频底部叠加音频波形 canvas）
    const fidx = numBase + i + 1;
    const fname = clipFileLabel(c, fidx);
    const clipW = Math.max(c.dur * S.zoom - 2, 10);
    const durText = fmtDur(c.dur); // mm:ss.ms（清晰等价时长；完整 时:分:秒:帧 在 title）
    const maxChars = Math.max(4, Math.floor((clipW - 8 - durText.length * 4.8 - 4 - ((c.gen && c.versions && c.versions.length > 1) ? 24 : 0)) / 5.1));
    const shortName = middleEllipsisName(fname, maxChars);
    const isVidClip = !!(c.gen && c.versions && c.versions.length && isClipVideoMedia(c));
    let inner = '<div class="clip-info">'
      + '<span class="cfile" title="' + esc(fname) + '">' + esc(shortName) + '</span>'
      + ((c.gen && c.versions && c.versions.length > 1) ? '<span class="clab" title="已生成版本：当前 v' + (c.cur + 1) + ' / 共 ' + c.versions.length + ' 个（按 V 切换）">v' + (c.cur + 1) + '/' + c.versions.length + '</span>' : '')
      + '<span class="cdur" title="时长 ' + c.dur.toFixed(2) + ' 秒 · ' + fmtTimecode(c.dur) + '">' + durText + '</span>'
      + '</div><div class="clip-body">';
    if(c.gen && c.versions && c.versions.length){
      const vsrc = c.versions[c.cur];
      if(isVidClip){ inner += '<video src="' + esc(vsrc) + '" muted preload="metadata" playsinline></video>'; inner += '<canvas class="clip-wave" style="height:' + waveHeightPct() + '" data-peaks="synthetic"></canvas>'; }
      else inner += '<img src="' + esc(vsrc) + '">';
    } else if(c.ph){ // U3：空视频素材占位符——绑定音频驱动后在其下画波形
      inner += '<div class="ph-label">' + esc(c.driveAudio ? ('音频驱动 · ' + (c.driveAudio.name || '音频')) : '空视频素材') + '</div>';
      if(c.driveAudio) inner += '<canvas class="clip-wave" style="height:' + waveHeightPct() + '"></canvas>';
    }
    inner += '</div>';
    inner += '<span class="trim-edge left" title="拖动裁剪片段头部（前边框）"></span><span class="trim-edge right" title="拖动裁剪片段尾部（后边框）"></span>';
    inner += '<span class="cnum">' + fidx + '</span>';
    if(!c.gen && !c.ph) inner += '<span class="miss">缺1采</span>';
    if(c.tags && c.tags.length) inner += '<span class="ctag">' + c.tags[0] + '</span>';
    // U2b：倒放/镜像/升格/裁剪 状态小徽标（长在片段信息带上，随时可见）
    if(c.reversed) inner += '<span class="cflag" title="倒放（源片反向取帧）">倒</span>';
    if(c.mirrored) inner += '<span class="cflag" title="水平镜像">镜</span>';
    if(clipSpeed(c) !== 1) inner += '<span class="cflag" title="升格慢放 ' + clipSpeed(c) + '×（非真实插帧，按倍率慢放）">升' + clipSpeed(c) + '×</span>';
    if(c.crop && c.crop.ratio && c.crop.ratio !== 'free') inner += '<span class="cflag" title="已裁剪：' + esc(c.crop.ratio) + ' · 缩放 ' + (c.crop.zoom || 1) + '×">裁</span>';
    d.innerHTML = inner;
    const tbMedia = d.querySelector('.clip-body img, .clip-body video');
    if(tbMedia) applyMediaTransform(tbMedia, c); // U2b：缩略图同步镜像/裁剪视觉
    /* 返修⑤：背景填充必须在每次渲染都重建（此前只在改参数那一刻写入，片段一重渲染就被 CSS 默认 #000 盖掉——lead 实测 bodyBg 为空的真因） */
    const cBody = d.querySelector('.clip-body');
    const bgCss = picBgCss(((c.genParams || {}).pic || {}).bgFill);
    d.style.background = bgCss; if(cBody) cBody.style.background = bgCss;
    clipBgFillInto(cBody, tbMedia, ((c.genParams || {}).pic || {}).bgFill || 'blur'); // 返修③：模糊铺底真实化（每次渲染都重建；默认铺底=模糊）
    d.dataset.id = c.id; // clipkit 右键菜单靠 DOM 反查片段
    if(window.getClipGenMode){
      const gm = window.getClipGenMode(c);
      c.genMode = gm;
      d.dataset.genMode = gm;
      d.title = '生成模式：' + genModeLabel(gm) + (c.headSlot ? ' · 首帧占位：' + (c.headSlot.img ? '已有图' : '空') : '') + (c.tailSlot ? ' · 尾帧占位：' + (c.tailSlot.img ? '已有图' : '空') : ''); // T10：hover 可得知模式
    }
    d.onclick = ev => {
      if(window._tlDragMoved) return;
      if(TL_MODE === 'left_all'){ if(window.selectLeftAll) window.selectLeftAll(); return; }
      if(TL_MODE === 'right_all'){ if(window.selectRightAll) window.selectRightAll(); return; }
      if(TL_MODE === 'split'){ if(c.disabled){ toast('片段已停用，不能分割'); return; } const rc = $('tlCanvas').getBoundingClientRect(); splitClipAtTime(c, (ev.clientX - rc.left) / S.zoom); return; }
      if(c.disabled){ toast('片段已停用 · 右键可「启用片段」'); return; }
      // Ctrl/⌘ + 单击 = 多选切换（不清除其它已选）
      if(ev.ctrlKey || ev.metaKey){
        const key = trackKeyOf(c);
        if(tkLocked(key)){ toast(tkLockName(key)); return; }
        if(tkHidden(key)) return;
        tlSelectUnits([tlUnitOf(c)], 'toggle');
        return;
      }
      selectClip(c.id);
    };
    d.ondblclick = () => { if(c.gen && !c.disabled) previewClip(c); };
    attachClipDrag(d, c, tkKey || 'v1'); // D2④：Alt+拖拽复制 / 普通拖拽移动时间位置
    v.appendChild(d);
    // W2b：转场小标记（本段与前一段之间的过渡效果，时间轴上可视化）
    if(i > 0 && c.transition && c.transition.type && c.transition.type !== 'none'){
      const tr = document.createElement('span');
      const TRN = { fade: '叠化', dip: '淡入淡出', wipe_l: '向左擦除', wipe_r: '向右擦除', zoom_in: '推进', zoom_out: '拉远' };
      tr.className = 'clip-trans';
      tr.textContent = '✦';
      tr.style.left = (c.start * S.zoom - 9) + 'px';
      tr.title = '转场：' + (TRN[c.transition.type] || c.transition.type) + ' ' + (c.transition.dur || 0.5) + 's（与上一片段之间）';
      v.appendChild(tr);
    }
    if((tkKey || 'v1') === 'v1'){ // T10：首/尾帧图片占位符（只挂主轨片段；零宽小徽章，不占帧）
      if(c.headSlot) appendSlotBadge(v, c, 'head');
      if(c.tailSlot) appendSlotBadge(v, c, 'tail');
    }

    // U4：接帧条(.join) 已退役不再渲染（接帧数仍作为生成参数保留在右面板/数据里）
  });
  updateToolStates();
  scheduleClipWaves(); // T4：DOM 排好后量宽度画视频波形（真峰值异步到位后重绘）
  if(typeof updateGenChip === 'function') updateGenChip(); // W1：胶囊信息条随渲染/选中实时刷新（防御式：脚本加载中不炸）
}

/* P7/P22 + T2：工具条可用态随选中变化；顶行图标组按选中类型换脸（视频/通用 ↔ 音频 ↔ 字幕） */
function selectedAudioItem(){ return S.auds.find(a => a.sel && !tkHidden('aud')) || null; }
function selectedSubItem(){ return S.subs.find(s => s.sel && !tkHidden('sub')) || null; }
function updateToolStates(){
  const has = !!selectedClip();
  ['toolVer', 'toolDup', 'toolDel'].forEach(id => {
    const b = $(id);
    if(b) b.classList.toggle('off', !has);
  });
  const a = has ? null : selectedAudioItem();
  const s = (has || a) ? null : selectedSubItem();
  const mode = a ? 'audio' : s ? 'sub' : 'video';
  const gV = $('grpVideo'), gA = $('grpAudio'), gT = $('grpText');
  // T2：用 .grp-off（display:none!important）而不是 inline style——fitRows 的收纳探测会把 inline display 重置为空
  if(gV) gV.classList.toggle('grp-off', mode !== 'video');
  if(gA) gA.classList.toggle('grp-off', mode !== 'audio');
  if(gT) gT.classList.toggle('grp-off', mode !== 'sub');
  if(a){
    const mb = $('taMute');
    if(mb){ const muted = (a.vol == null ? 1 : a.vol) <= 0.0001; mb.classList.toggle('on', muted); mb.title = muted ? '取消静音（恢复上次音量）' : '静音选中音频：音量设 0，再点恢复'; }
  }
  if(window.ClipKit && typeof window.ClipKit.fitRows === 'function') window.ClipKit.fitRows();
}

/* ---------- 音频波形轨 ---------- */
/* P15：真波形——带 url 的音频用 WebAudio 解码一次并缓存峰值（fetch/解码异步，就绪后重画；失败保持伪波形） */
const ClipPeaks = {}; // 峰值缓存（按 aud id）
let _actx = null;
function requestPeaks(a){
  const rp = telaRealPeaks(a.url, 96);
  if(rp){ ClipPeaks[a.id] = rp; drawWave(); return; }
  if(RealPeakState[a.url] === 'noaudio' || RealPeakState[a.url] === 'failed'){ drawWave(); return; }
  try {
    if(!_actx) _actx = new (window.AudioContext || window.webkitAudioContext)();
    fetch(a.url).then(r => r.arrayBuffer())
      .then(buf => _actx.decodeAudioData(buf))
      .then(ac => {
        const ch = ac.getChannelData(0), N = 96, step = Math.max(1, Math.floor(ch.length / N)), pk = new Float32Array(N);
        for(let i = 0; i < N; i++){
          let m = 0;
          const s0 = i * step, s1 = Math.min(ch.length, s0 + step);
          for(let j = s0; j < s1; j++){ const v = Math.abs(ch[j]); if(v > m) m = v; }
          pk[i] = m;
        }
        ClipPeaks[a.id] = pk; RealPeaks[a.url] = pk; RealPeakState[a.url] = 'real';
        drawWave();
      })
      .catch(() => { }); // 解不了就留着合成伪波形，不报错打断界面
  } catch { }
}
/* 需求6：音频音量线工具（剪映式：块垂直中心=100%，顶=200%，底=0%） */
let _audVolHover = null, _audVolDrag = null;
function waveVolY(a, AH){
  const v = Math.max(0, Math.min(2, a.vol == null ? 1 : (Number(a.vol) || 0)));
  return (AH - 2) - (v / 2) * (AH - 4);
}
function waveVolFromY(y, AH){
  return Math.max(0, Math.min(2, 2 * (AH - 2 - y) / Math.max(1, AH - 4)));
}
function waveAudVolTip(a, x, y){
  const at = $('aTrack'); if(!at) return;
  let tip = $('audVolTip');
  if(!tip){ tip = document.createElement('div'); tip.id = 'audVolTip'; at.appendChild(tip); }
  tip.textContent = '音量 ' + Math.round((a.vol == null ? 1 : (Number(a.vol) || 0)) * 100) + '%';
  tip.style.left = Math.max(2, Math.min(x - 28, at.clientWidth - 76)) + 'px';
  tip.style.top = Math.max(0, y - 26) + 'px';
  tip.hidden = false;
}
/* ================= 轨道不叠加 + 多音频轨 + 拖拽落点预览 =================
   规则：同一轨内任意两段素材不得重叠（可紧邻）。主轨由 packMain 强制连续；
   v2 / 音频轨 / 新增音频轨 在移动、拖入、裁剪时用 resolveNoOverlap 顺延避让。
   多音频轨：音频段带 lane（0=原音频轨，1..=新增音频轨），轨头/画布动态生成。 */
function ensureTlAudStyle(){
  if(document.getElementById('tl-aud-multi-style')) return;
  const st = document.createElement('style'); st.id = 'tl-aud-multi-style';
  st.textContent = [
    '.tl-scroll{overflow-y:auto !important}',
    '.tk-col{overflow-y:auto !important; scrollbar-width:none}',
    '.tk-col::-webkit-scrollbar{width:0;height:0}',
    '.tl-atrack.aud-extra{height:var(--atrackH,48px)}',
    '.tl-atrack.aud-extra canvas{position:absolute;left:0;top:0;display:block}',
    '.tl-drop-ghost{position:absolute;z-index:24;pointer-events:none;box-sizing:border-box;border:1.5px dashed var(--cyan,#22d3ee);border-radius:6px;background:rgba(34,211,238,.14);color:#bdf3ff;font-size:10px;display:flex;align-items:center;padding:0 5px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
    '.tl-drop-ghost.aud{border-color:#34d399;background:rgba(52,211,153,.14);color:#bbf7d0}',
    '.tl-drop-ghost.newlane{border-style:double;border-color:#34d399;background:rgba(52,211,153,.10)}',
    '.tk-row.aud-extra-row .tk-lane-name{font-size:9px;color:#7dd3fc;flex:none;margin-left:1px;line-height:1;white-space:nowrap}',
    '.tl-marquee{position:absolute;z-index:26;pointer-events:none;box-sizing:border-box;border:1px solid var(--cyan,#22d3ee);background:rgba(34,211,238,.14);border-radius:3px}'
  ].join('\n');
  document.head.appendChild(st);
}
function audLaneOf(a){ return Math.max(0, Math.round(Number(a && a.lane) || 0)); }
function audKeyOf(lane){ return lane === 0 ? 'aud' : 'aud' + (lane + 1); }
function audLaneMax(){ let m = 0; (S.auds || []).forEach(a => { const l = audLaneOf(a); if(l > m) m = l; }); return m; }
function ensureAudLaneMeta(){
  const max = audLaneMax();
  for(let l = 1; l <= max; l++){
    const k = audKeyOf(l);
    if(!S.trackState[k]) S.trackState[k] = { locked: false, hidden: false, muted: false };
    if(!TK_LABELS[k]) TK_LABELS[k] = '音频轨 ' + (l + 1);
    if(!TK_EL[k]) TK_EL[k] = 'aTrack' + (l + 1);
    if(TK_KEYS.indexOf(k) < 0) TK_KEYS.push(k);
    if(typeof TK_ROW_IDS !== 'undefined' && !TK_ROW_IDS[k]) TK_ROW_IDS[k] = 'tkRowAud' + (l + 1);
  }
}
function audLaneEl(lane){ return lane === 0 ? $('aTrack') : $('aTrack' + (lane + 1)); }
/* 同轨不叠加：把 item 放在 start，与同轨其它项重叠则把撞上的（及后续）整体顺延 */
function resolveNoOverlap(others, item){
  const start = Math.max(0, Math.round((Number(item.start) || 0) * 1000) / 1000);
  item.start = start;
  let cur = start + Math.max(0.01, Number(item.dur) || 0);
  const list = (others || []).filter(o => o && o !== item && (Number(o.dur) || 0) > 0).sort((a, b) => a.start - b.start);
  for(const o of list){
    if(o.start + o.dur <= start + 1e-6) continue;
    if(o.start < cur - 1e-6){ o.start = Math.round(cur * 1000) / 1000; }
    cur = Math.max(cur, o.start + o.dur);
  }
}
window.resolveNoOverlap = resolveNoOverlap;
window.TLEnsureAudLanes = ensureAudLaneMeta;

function ensureAudLaneDom(){
  ensureTlAudStyle();
  /* 空音频轨自动删除 + 紧凑重编号（含主轨 lane0）：有音频的轨从第 1 条连续排，
     不让「拖音频到空白 / 分离音频」因 lane=audLaneMax()+1 而留下空的主音频轨 */
  const usedLanes = [...new Set((S.auds || []).map(a => audLaneOf(a)))].sort((a,b) => a-b);
  const remap = new Map(usedLanes.map((l, i) => [l, i]));
  (S.auds || []).forEach(a => { const l = audLaneOf(a); if(remap.has(l) && remap.get(l) !== l) a.lane = remap.get(l); });
  const max = usedLanes.length ? usedLanes.length - 1 : 0;
  document.querySelectorAll('.tl-atrack.aud-extra,.tk-row.aud-extra-row').forEach(el => {
    const l = Number(el.dataset.lane || 0);
    if(l < 1 || l > max){
      if(l > max && S.trackState) delete S.trackState[audKeyOf(l)];
      el.remove();
    }
  });
  ensureAudLaneMeta();
  const cv = $('tlCanvas'); if(!cv) return;
  cv.querySelectorAll('.tl-atrack.aud-extra').forEach(el => { if((Number(el.dataset.lane) || 0) > max) el.remove(); });
  document.querySelectorAll('.tk-row.aud-extra-row').forEach(el => { if((Number(el.dataset.lane) || 0) > max) el.remove(); });
  let anchor = $('aTrack'), hAnchor = $('tkRowAud');
  if(!anchor || !hAnchor) return;
  for(let l = 1; l <= max; l++){
    let el = $('aTrack' + (l + 1));
    if(!el){
      el = document.createElement('div'); el.className = 'tl-atrack aud-extra'; el.id = 'aTrack' + (l + 1); el.dataset.lane = String(l);
      el.title = '音频轨 ' + (l + 1) + '（可锁定/隐藏/静音/独奏）';
      el.innerHTML = '<canvas class="wave-extra"></canvas>';
      anchor.insertAdjacentElement('afterend', el);
      if(typeof wireAudioLane === 'function') wireAudioLane(el, l);
    }
    anchor = el;
    let h = $('tkRowAud' + (l + 1));
    if(!h){
      h = document.createElement('div'); h.className = 'tk-row aud-extra-row'; h.id = 'tkRowAud' + (l + 1);
      h.dataset.tk = audKeyOf(l); h.dataset.lane = String(l); h.title = '音频轨 ' + (l + 1);
      h.innerHTML = '<button type="button" class="tk-btn" data-tkact="locked" title="锁定音频轨 ' + (l + 1) + '">&#128274;</button>'
        + '<button type="button" class="tk-btn" data-tkact="hidden" title="隐藏音频轨 ' + (l + 1) + '">&#128065;</button>'
        + '<button type="button" class="tk-btn" data-tkact="muted" title="静音音频轨 ' + (l + 1) + '">&#128266;</button>'
        + '<button type="button" class="tk-btn tk-solo" data-tkact="solo" title="独奏音频轨 ' + (l + 1) + '">S</button>'
        + '<span class="tk-lane-name">音' + (l + 1) + '</span>';
      hAnchor.insertAdjacentElement('afterend', h);
    }
    hAnchor = h;
  }
  syncExtraAudVisibility();
  const sc = $('tlScroll'), tc = $('tkCol');
  if(sc && tc && !sc._audScrollSync){
    sc._audScrollSync = true; let lock = false;
    sc.addEventListener('scroll', () => { if(lock) return; lock = true; tc.scrollTop = sc.scrollTop; lock = false; });
    tc.addEventListener('scroll', () => { if(lock) return; lock = true; sc.scrollTop = tc.scrollTop; lock = false; });
  }
}
function syncExtraAudVisibility(){
  const base = $('aTrack'); const baseHidden = !base || base.style.display === 'none';
  document.querySelectorAll('.tl-atrack.aud-extra').forEach(el => {
    const l = Number(el.dataset.lane) || 0;
    const h = $('tkRowAud' + (l + 1));
    el.style.display = baseHidden ? 'none' : '';
    if(h) h.style.display = baseHidden ? 'none' : '';
  });
}

function drawWave(){
  ensureAudLaneDom();
  const AH = Math.max(24, parseInt((getComputedStyle(document.documentElement).getPropertyValue('--atrackH') || '48'), 10) || 48); // P12：波形高度跟随 tlFit 分配的轨高（行高恒定，多出的内容走横向滚动）
  const max = Math.max(0, audLaneMax());
  for(let lane = 0; lane <= max; lane++){
    const host = audLaneEl(lane); if(!host) continue;
    const cv = lane === 0 ? $('waveCv') : host.querySelector('canvas'); if(!cv) continue;
    drawWaveLane(lane, host, cv, AH);
  }
}
function drawWaveLane(lane, host, cv, AH){
  const items = (S.auds || []).filter(a => audLaneOf(a) === lane);
  const key = audKeyOf(lane);
  const w = Math.max(S.total * S.zoom, 10);
  cv.width = w; cv.height = AH;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, w, AH);
  cv.dataset.lane = String(lane);
  /* D1：音频轨隐藏 = 不画波形（数据仍在 S.auds）；静音 = 灰波形（可听状态记录在 S.trackState[...].muted） */
  cv.dataset.hidden = tkHidden(key) ? '1' : '';
  cv.dataset.muted = tkMuted(key) ? '1' : '';
  if(tkHidden(key)) return;
  const muted = tkMuted(key);
  const mid = AH / 2, half = AH * 0.42;

  /* 需求6：音频音量线（剪映式：居中=100%，向上最高 200%，向下 0%；悬停/拖动高亮蓝） */
  const volHot = _audVolHover || (_audVolDrag && _audVolDrag.a && _audVolDrag.a.id);
  // 每段音频画波形（P15：真素材走真峰值重绘，演示段保持合成伪波形）
  items.forEach(a => {
    const rnd = mulberry32(a.seedn);
    const x0 = a.start * S.zoom, x1 = (a.start + a.dur) * S.zoom;
    g.fillStyle = muted ? 'rgba(148,163,184,.30)' : 'rgba(52,211,153,.85)';
    const pk = RealPeaks[a.url] || ClipPeaks[a.id];
    if(!pk && a.url && RealPeakState[a.url] === 'loading'){ cv.dataset.peaks = 'pending'; }
    else if(!pk && a.url && (RealPeakState[a.url] === 'noaudio' || RealPeakState[a.url] === 'failed')){ cv.dataset.peaks = 'none'; }
    else cv.dataset.peaks = pk ? (RealPeaks[a.url] ? 'real' : 'synthetic') : 'synthetic';
    if(pk){
      // U1：裁剪/入点后只画 [inPoint, inPoint+dur) 的真实峰值切片（总长度取素材原始 srcDur）
      const srcDur = Math.max(Number(a.srcDur) || Number(a.dur) || 1, 0.001);
      const inP = Math.max(0, Number(a.inPoint) || 0);
      const startP = Math.min(pk.length - 1, inP / srcDur * pk.length);
      const endP = Math.max(startP + 0.01, Math.min(pk.length, (inP + a.dur) / srcDur * pk.length));
      const N = Math.max(8, Math.min(160, Math.round((x1 - x0) / 3)));
      const bw = Math.max((x1 - x0) / N - 1, 1);
      for(let i = 0; i < N; i++){
        const idx = Math.min(pk.length - 1, Math.max(0, Math.floor(startP + (endP - startP) * (i / (N - 1)))));
        const amp = Math.max(pk[idx] * half, 1);
        g.fillRect(x0 + (x1 - x0) * i / N, mid - amp, bw, amp * 2);
      }
    } else {
      if(a.url && (RealPeakState[a.url] === 'noaudio' || RealPeakState[a.url] === 'failed')) return; // 无音轨/提取失败：不画伪随机波形冒充
      for(let x = x0; x < x1; x += 3){
        const env = Math.sin((x - x0) / Math.max(x1 - x0, 1) * Math.PI);
        const amp = (0.2 + rnd() * 0.8) * env * half;
        g.fillRect(x, mid - amp, 2, amp * 2);
      }
      if(a.url) requestPeaks(a); // 真素材：触发一次异步解码
    }
    if(a.sel){ g.strokeStyle = 'rgba(34,211,238,.95)'; g.lineWidth = 1.5; } else { g.strokeStyle = 'rgba(52,211,153,.4)'; g.lineWidth = 1; } // 选中音频段青色描边（与片段选中态同色板）
    g.strokeRect(x0 + .5, 2.5, x1 - x0 - 1, AH - 5);
    const volY = waveVolY(a, AH), hot = (volHot === a.id);
    g.strokeStyle = hot ? '#38bdf8' : 'rgba(226,232,240,.75)';
    g.lineWidth = hot ? 2.2 : 1.4;
    g.beginPath(); g.moveTo(x0 + 9, volY); g.lineTo(Math.max(x0 + 9, x1 - 9), volY); g.stroke();
    const cx = (x0 + x1) / 2;
    g.fillStyle = hot ? '#38bdf8' : 'rgba(226,232,240,.85)';
    g.beginPath(); g.arc(cx, volY, hot ? 4 : 3, 0, Math.PI * 2); g.fill();
  });

  // 无音频区域画虚线框
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const gaps = [];
  let cur = 0;
  sorted.forEach(a => {
    if(a.start > cur + 0.01) gaps.push([cur, a.start]);
    cur = Math.max(cur, a.start + a.dur);
  });
  if(cur < S.total - 0.01) gaps.push([cur, S.total]);
  g.strokeStyle = 'rgba(29,74,44,.9)';
  g.lineWidth = 1;
  g.setLineDash([4, 4]);
  gaps.forEach(gp => {
    g.strokeRect(gp[0] * S.zoom + .5, 2.5, (gp[1] - gp[0]) * S.zoom - 1, AH - 5);
  });
  g.setLineDash([]);
}

/* ---------- U1：音频轨素材自由拖动 + 前后边框裁剪（canvas 命中：边框 8px 热区） ---------- */
function attachAudioInteractions(){
  wireAudioLane($('aTrack'), 0);
}
function wireAudioLane(at, lane){
  if(!at || at._uWired) return; at._uWired = true;
  const AK = audKeyOf(lane);
  const laneAuds = () => (S.auds || []).filter(a => audLaneOf(a) === lane);
  const hit = clientX => {
    const rect = $('tlCanvas').getBoundingClientRect();
    const t = (clientX - rect.left) / S.zoom;
    return { t, rect, a: laneAuds().find(x => t >= x.start - 1e-6 && t <= x.start + x.dur + 1e-6) || null };
  };
  const volHotAt = e => {
    const r = at.getBoundingClientRect(), h = hit(e.clientX);
    if(!h.a) return null;
    const dl = Math.abs(e.clientX - (h.rect.left + h.a.start * S.zoom));
    const drr = Math.abs(e.clientX - (h.rect.left + (h.a.start + h.a.dur) * S.zoom));
    if(dl <= 8 || drr <= 8) return null; // 左右边缘 8px 仍归裁剪热区
    const cx = h.rect.left + (h.a.start + (Number(h.a.dur) || 0) / 2) * S.zoom;
    if(Math.abs(e.clientX - cx) > 9) return null; // 仅中心音量圆点小热区，不吞掉块中部拖动（否则拖音频到另一块上只弹音量提示）
    const y = e.clientY - r.top;
    if(Math.abs(y - waveVolY(h.a, r.height)) <= 6) return { a: h.a, x: e.clientX - r.left, y, AH: r.height };
    return null;
  };
  at.addEventListener('pointermove', e => {
    if(at._uDragging) return;
    const vh = (!tkHidden('aud') && !tkLocked('aud')) ? volHotAt(e) : null;
    const hid = vh ? vh.a.id : null;
    if(_audVolHover !== hid){ _audVolHover = hid; drawWave(); }
    if(vh){ at.style.cursor = 'ns-resize'; return; }
    const h = hit(e.clientX); if(!h.a){ at.style.cursor = 'default'; return; }
    const dl = Math.abs(e.clientX - (h.rect.left + h.a.start * S.zoom)), drr = Math.abs(e.clientX - (h.rect.left + (h.a.start + h.a.dur) * S.zoom));
    at.style.cursor = (dl <= 8 || drr <= 8) ? 'ew-resize' : 'grab';
  });
  at.addEventListener('pointerleave', () => { if(_audVolHover){ _audVolHover = null; drawWave(); } });
  at.addEventListener('pointerdown', e => {
    if(e.button !== 0 || tkHidden(AK) || !laneAuds().length) return;
    const h = hit(e.clientX); if(!h.a) return;
    const a = h.a;
    if(TL_MODE === 'split'){ e.preventDefault(); e.stopImmediatePropagation(); splitAudioAtTime(a, h.t); return; }
    if(TL_MODE === 'left_all'){ e.preventDefault(); e.stopImmediatePropagation(); selectBySide('left'); return; }
    if(TL_MODE === 'right_all'){ e.preventDefault(); e.stopImmediatePropagation(); selectBySide('right'); return; }
    /* 需求6：音量线热区优先于块拖动/选中；左右 8px 边缘留给裁剪 */
    const vh = !tkLocked(AK) ? volHotAt(e) : null;
    if(vh){
      e.preventDefault(); e.stopImmediatePropagation();
      if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(vh.a.id);
      const va = vh.a, snapBefore = tlSnapshot();
      let moved = false;
      _audVolDrag = { a: va }; _audVolHover = va.id;
      at._uDragging = true; at.style.cursor = 'ns-resize';
      const onVolMove = ev => {
        const r = at.getBoundingClientRect(), y = ev.clientY - r.top;
        const v = Math.round(waveVolFromY(y, r.height) * 100) / 100;
        if(Math.abs(v - (va.vol == null ? 1 : (Number(va.vol) || 0))) > 0.001) moved = true;
        va.vol = v;
        const M = window._mt;
        if(M && M.audios) for(const item of M.audios) if(item.aud === va) item.el.volume = v; // 多轨播放即时生效
        drawWave(); waveAudVolTip(va, ev.clientX - r.left, y);
      };
      const finishVol = () => {
        window.removeEventListener('pointermove', onVolMove);
        window.removeEventListener('pointerup', finishVol);
        window.removeEventListener('pointercancel', finishVol);
        at._uDragging = false; _audVolDrag = null; at.style.cursor = 'default';
        const tip = $('audVolTip'); if(tip) tip.hidden = true;
        drawWave();
        if(!moved) return;
        pushUndo('调整音频音量', snapBefore);
        if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
        if(window.TelaStore && typeof window.TelaStore.markDirty === 'function') window.TelaStore.markDirty();
        toast('音频音量已调为 ' + Math.round((va.vol == null ? 1 : (Number(va.vol) || 0)) * 100) + '%');
      };
      waveAudVolTip(va, vh.x, vh.y);
      window.addEventListener('pointermove', onVolMove);
      window.addEventListener('pointerup', finishVol);
      window.addEventListener('pointercancel', finishVol);
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    if(tkLocked(AK)){ toast(tkLockName(AK)); return; }
    // Ctrl/⌘ + 单击音频块 = 多选切换（不清除其它已选）
    if(e.ctrlKey || e.metaKey){
      tlSelectUnits([tlUnitOf(a)], 'toggle');
      return;
    }
    if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(a.id);
    const dl = Math.abs(e.clientX - (h.rect.left + a.start * S.zoom)), drr = Math.abs(e.clientX - (h.rect.left + (a.start + a.dur) * S.zoom));
    const mode = dl <= 8 ? 'head' : drr <= 8 ? 'tail' : 'move';
    const snapBefore = tlSnapshot(), sx = e.clientX, oS = a.start, oD = a.dur, oI = Number(a.inPoint) || 0, oE = oS + oD;
    const oLane = audLaneOf(a);
    const minD = 2 / FPS, srcDur = Math.max(Number(a.srcDur) || (oD + oI), 0.001);
    let moved = false;
    let newLaneTarget = -1; // 拖到最下音频轨下方 → 新建音频轨并移入
    const audBottomY = () => {
      const cv = $('tlCanvas'); if(!cv) return 0;
      let b = 0;
      cv.querySelectorAll('.tl-atrack').forEach(el => { if(el.style.display !== 'none') b = Math.max(b, el.offsetTop + el.offsetHeight); });
      return b;
    };
    /* 只移动被拖的音频块：落到目标块后面（紧接其后），目标块与其它音频原地不动 */
    const placeDraggedAudioAfter = item => {
      const others = (S.auds || []).filter(x => x !== item && audLaneOf(x) === audLaneOf(item) && (Number(x.dur) || 0) > 0)
                                   .sort((x, y) => x.start - y.start);
      let s = Math.max(0, Number(item.start) || 0);
      for(let guard = 0; guard <= others.length; guard++){
        const clash = others.find(o => o.start + o.dur > s + 1e-6 && o.start < s + item.dur - 1e-6);
        if(!clash) break;
        s = Math.round((clash.start + clash.dur) * 1000) / 1000;
      }
      item.start = s;
    };
    at._uDragging = true; at.style.cursor = mode === 'move' ? 'grabbing' : 'ew-resize';
    const others = laneAuds().filter(x => x !== a);
    const nextItem = () => others.filter(x => x.start >= oS + oD - 1e-6).sort((p, q) => p.start - q.start)[0];
    const prevEnd = () => others.filter(x => x.start + x.dur <= oS + 1e-6).reduce((m, x) => Math.max(m, x.start + x.dur), 0);
    const onMove = ev => {
      const ds = (ev.clientX - sx) / S.zoom, dY = ev.clientY - e.clientY;
      if(Math.abs(ds) > 0.008 || (mode === 'move' && Math.abs(dY) > 6)) moved = true; // 垂直拖到轨下方也算拖动（新建音频轨）
      if(!moved) return;
      if(mode === 'move'){
        let ns = Math.max(0, oS + ds);
        if(window.TLPrefs && TLPrefs.autoSnap !== false){ const sn = computeSnapStart(a, ns); if(sn){ ns = sn.start; showTlSnapLine(sn.line); } else hideTlSnapLine(); } else hideTlSnapLine();
        a.start = Math.round(ns * 1000) / 1000;
        const cv = $('tlCanvas');
        const my = cv ? (ev.clientY - cv.getBoundingClientRect().top) : 0;
        const below = my > audBottomY() - 8; // 布局自适应撑满，音频轨底紧贴窗口底：拖到最下轨下缘附近即视为「拖到音频轨道下方」
        if(below){
          newLaneTarget = audLaneMax() + 1;
          showNewLaneGhost(a.start, a.dur, '＋ 新建音频轨 ' + (newLaneTarget + 1) + ' ｜ 松开把音频放这里');
        } else {
          newLaneTarget = -1;
          showTlGhostAt(audLaneEl(audLaneOf(a)), a.start, a.dur, '音频「' + (a.name || '音频') + '」', 'aud');
        }
      } else if(mode === 'tail'){
        hideTlSnapLine();
        const maxRemain = Math.max(minD, srcDur - oI);
        const next = nextItem();
        const maxAllow = next ? Math.max(minD, next.start - oS) : maxRemain; // 同轨不叠加：尾部不能压到下一段
        let nd = Math.round((oD + ds) * FPS) / FPS;
        a.dur = Math.round(Math.max(minD, Math.min(maxRemain, maxAllow, nd)) * 1000) / 1000;
      } else { // head：start 随拖动走、右端固定、inPoint 同步前移
        hideTlSnapLine();
        let d = ds;
        if(d > 0) d = Math.min(d, oD - minD);
        else { const maxLeft = Math.min(oI, srcDur - oD, Math.max(0, oS - prevEnd())); d = Math.max(d, -Math.max(0, maxLeft)); }
        let nd = Math.round((oD - d) * FPS) / FPS; nd = Math.max(minD, nd);
        const actual = oD - nd;
        a.start = Math.max(0, Math.round((oS + actual) * 1000) / 1000);
        a.dur = Math.round(nd * 1000) / 1000;
        a.inPoint = Math.round(Math.max(0, oI + actual) * 1000) / 1000;
      }
      layout(); // 实时宽度/波形/波形峰切片/总时长读数
    };
    const finish = () => {
      hideTlSnapLine(); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish);
      at._uDragging = false; at.style.cursor = 'default'; if(!moved) return;
      hideTlGhost();
      if(mode === 'move'){
        if(newLaneTarget >= 0){ a.lane = newLaneTarget; } // 拖到最下轨下方 → 新建音频轨并移入
        else { placeDraggedAudioAfter(a); }              // 同轨不叠加：只让被拖块落到目标块后面，其它块不动
        layout(); // 新轨 DOM / 轨头与最终落点即时刷新
      }
      if(a.start !== oS || a.dur !== oD || (Number(a.inPoint) || 0) !== oI || audLaneOf(a) !== oLane){
        pushUndo(mode === 'move' ? '拖动音频' : (mode === 'tail' ? '裁剪音频尾边框' : '裁剪音频前边框'), snapBefore);
        if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
        toast(newLaneTarget >= 0 ? ('音频「' + (a.name || '音频') + '」已移到新建的 音频轨 ' + (newLaneTarget + 1))
          : (mode === 'move' ? '音频段已拖到 ' + fmtDur(a.start) + '（同轨不叠加，其它音频原地不动）'
            : ('已裁剪音频' + (mode === 'tail' ? '尾部' : '头部') + '：时长 ' + a.dur.toFixed(3) + 's' + (mode === 'head' ? ' · 入点 ' + Number(a.inPoint || 0).toFixed(3) + 's' : ''))));
      }
    };
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
  });
}
attachAudioInteractions();

/* ---------- 播放头与信息 ---------- */
/* ---------- P6：字幕轨（逐句小块，点小块 → 提示词窗字幕面；右键空白 → 空时间轴菜单可添加字幕） ---------- */
function renderSubs(){
  const st = $('sTrack');
  if(!st) return;
  st.innerHTML = '';
  if(tkHidden('sub')){
    st.innerHTML = '<div class="tl-hidden-note">&#128065; 字幕轨已隐藏（数据保留）· 点轨道头眼睛恢复</div>';
    return;
  }
  const locked = tkLocked('sub');
  S.subs.forEach(s => {
    const d = document.createElement('div');
    d.className = 'tl-sub-chunk' + (s.sel ? ' sel' : '') + (locked ? ' locked' : '');
    d.style.left = (s.start * S.zoom) + 'px';
    d.style.width = Math.max(s.dur * S.zoom - 2, 24) + 'px';
    d.textContent = s.text || '（空字幕）';
    if(s.fs) d.style.fontSize = Math.max(8, Math.min(48, +s.fs)) + 'px'; // T2：字幕字号真实参与时间轴小块渲染
    if(s.color) d.style.color = s.color;
    d.dataset.id = s.id;
    d.onclick = e => {
      e.stopPropagation();
      if(tkLocked('sub')){ toast(tkLockName('sub')); return; }
      tlSelectUnits([tlUnitOf(s)], 'replace');
      if(window.ClipKit) window.ClipKit.onSubSelect(s);
    };
    st.appendChild(d);
  });
  if(!S.subs.length){
    const tip = document.createElement('div');
    tip.className = 'tl-guide';
    tip.style.fontSize = '11px';
    tip.innerHTML = '&#25991; 字幕轨是空的 · 在时间轴空白处右键 →「添加字幕」';
    st.appendChild(tip);
  }
}

function positionPlayhead(){
  $('playhead').style.left = (S.playT * S.zoom) + 'px';
}

function updateInfo(){
  const all = S.clips.concat(S.clips2);
  const idx = all.findIndex(c => c.sel);
  $('segIdx').textContent = (idx >= 0 ? idx + 1 : '-') + '/' + all.length;
  const net = all.filter(c => c.gen && !c.disabled).reduce((s, c) => s + c.dur, 0); // D2②：停用片段不计入净时长/导出
  $('netDur').textContent = fmtDur(net);
  $('frameNo').textContent = Math.round(S.playT * FPS);
  $('timeSec').textContent = S.playT.toFixed(2) + 's';
  if($('totDur')) $('totDur').textContent = fmtDur(S.total);
  if($('totFrames')) $('totFrames').textContent = Math.round(S.total * FPS);
  const _inpDur = $('inpDur'), _durSec = $('durSec');
  if(_inpDur && _durSec) _durSec.textContent = ((parseInt(_inpDur.value, 10) || 0) / FPS).toFixed(3);
}

function selectClip(id){
  let target = null;
  [S.clips, S.clips2].forEach(arr => arr.forEach(c => { if(c.id === id) target = c; }));
  if(!target) return;
  const key = trackKeyOf(target);
  if(tkLocked(key)){ toast(tkLockName(key)); return; } // D1：锁定的轨片段不可选
  if(tkHidden(key)) return; // 隐藏轨不可选（眼睛恢复后可选）
  if(target.disabled){ toast('片段已停用 · 右键可「启用片段」'); return; } // D2②：停用片段不参与选择/运行
  tlSelectUnits([tlUnitOf(target)], 'replace');
  updateInfo();
  if(window.ClipKit) window.ClipKit.onSelect(target); // P21：选片段 → 提示词窗原位换脸（画面/音频面），不开新窗
}
function selectedClip(){
  return S.clips.find(c => c.sel && isClipSelectable(c)) || S.clips2.find(c => c.sel && isClipSelectable(c)) || null;
}
function isClipSelectable(c){ // 有效可操作：未停用、所在轨未锁定、未被（独奏）隐藏
  if(!c || c.disabled) return false;
  const k = trackKeyOf(c);
  return !!k && !tkLocked(k) && !tkHidden(k);
}
function trackOf(c){ return S.clips2.indexOf(c) >= 0 ? S.clips2 : S.clips; } // P17：段所在视频轨
function shiftAfter(arr, from){ // P17：双轨解耦——从 from 之后逐段顺延（主轨与轨道2 互不推挤）
  for(let j = from + 1; j < arr.length; j++){
    const need = arr[j - 1].start + arr[j - 1].dur;
    if(arr[j].start < need) arr[j].start = need;
  }
}

function previewClip(c){
  const st = $('stage');
  st.querySelectorAll('img,video,audio').forEach(n => n.remove());
  $('stagePh').style.display = 'none';
  $('stageMeta').style.display = 'block';
  $('stageSteps').style.display = 'block';
  $('stageSteps').textContent = '步数：6/6';
  const src = c.versions[c.cur];
  if(c.mediaKind === 'vid' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(src || ''))){ // M1：真实视频片段用 <video> 预览（不再把 mp4 塞进 <img>）
    const vd = document.createElement('video');
    vd.src = src; vd.controls = true; vd.playsInline = true; vd.preload = 'metadata';
    st.appendChild(vd);
  } else {
    const im = document.createElement('img');
    im.src = src;
    st.appendChild(im);
  }
}

/* ---------- 缩放 ---------- */
function setZoom(z){
  S.zoom = Math.max(4, Math.min(80, z));
  const p = $('zoomPct'); // P4：缩放百分比（18px/秒 = 100%，剪映式滑杆读数）
  if(p) p.textContent = Math.round(S.zoom / 18 * 100) + '%';
  const zs = $('zoomSlider'); if(zs) zs.value = String(Math.round(S.zoom * 10) / 10); // T4：滑轨位置跟 −/＋/滚轮同步
  layout();
}
$('zoomIn').onclick = () => setZoom(S.zoom * 1.25);
$('zoomOut').onclick = () => setZoom(S.zoom / 1.25);
$('tlScroll').addEventListener('wheel', e => {
  e.preventDefault();
  const rect = $('tlScroll').getBoundingClientRect();
  const localX = e.clientX - rect.left;
  const tAtCursor = ($('tlScroll').scrollLeft + localX) / S.zoom;
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  setZoom(S.zoom * factor);
  $('tlScroll').scrollLeft = tAtCursor * S.zoom - localX;
}, { passive: false });

/* ---------- T3：播放 / 暂停 / 拖动播放头实时预览 ---------- */
let _raf = null, _lastT = 0;
let _pvRaf = 0, _pvEl = null, _pvKind = '', _pvSrc = '', _pvTailing = false;

/* 找 S.playT 时刻的可见素材：轨道2 在最上层覆盖主轨；停用/隐藏轨跳过。返回 {c, track} 或 null。 */
function findFrameClipAt(t){
  const lists = [];
  if(S.clips2 && S.clips2.length && !tkHidden('v2')) lists.push(S.clips2);
  if(S.clips && S.clips.length && !tkHidden('v1')) lists.push(S.clips);
  for(const arr of lists){
    for(const c of arr){
      if(!c || c.disabled) continue;
      if(t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) return c;
    }
  }
  return null;
}
function isClipVideoMedia(c){
  const src = c && c.versions && c.versions[c.cur];
  return c.mediaKind === 'vid' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(src || ''));
}
function hideStageMedia(keep){
  const st = $('stage'); if(!st) return;
  [...st.querySelectorAll(':scope > img, :scope > video, :scope > audio')].forEach(n => { if(n !== keep) n.remove(); });
}
/* T3：按 S.playT 实时更新监视器——真实视频 seek 到片内时刻并暂停（播放中则让 video 跟着走），图片/占位图直接显图。
   由 rAF 节流，拖动蓝线时每个动画帧最多重绘一次；无素材→空态提示。 */
function renderPreviewAt(t){
  const st = $('stage'), ph = $('stagePh'), meta = $('stageMeta'), steps = $('stageSteps'); if(!st) return;
  // 需求①：素材预览态下不让时间轴后台预览覆盖 #stage；清态由明确时间轴操作（点时间轴/拖播放头/播放）触发
  if(window._assetPreview && window._assetPreview.active) return;
  /* 多轨引擎活跃且有内容（或正在播放）时委托给多轨渲染（需求③：所有视频轨叠层 + 音频轨同步）；
     空且未播放（清空轨道/拖到空区暂停）时拆除多轨，回退单片段/空态占位逻辑 */
  if(window._mt && window._mt.active){
    const _mtHas = window._mt.videos.length > 0 || window._mt.audios.length > 0;
    if(S.playing || _mtHas){
      if(S.playing) _mtUpdate(t);
      return;
    }
    _mtTeardown();
  }
  t = Math.max(0, Math.min(Number(S.total) || 0, t));
  const c = findFrameClipAt(t);
  if(!c){
    if(_pvEl){ try { if(_pvEl.tagName === 'VIDEO') _pvEl.pause(); } catch { } }
    hideStageMedia(null); _pvEl = null; _pvKind = ''; _pvSrc = '';
    if(ph){ ph.style.display = 'block'; ph.innerHTML = '<span style="font-size:12px">' + (S.total > 0 ? '该时刻没有可见素材 · 移动播放头到有素材的片段上' : '时间轴还是空的 · 把素材拖进时间轴即可预览对应帧') + '</span>'; }
    if(meta) meta.style.display = 'none';
    return;
  }
  const src = c.versions && c.versions[c.cur];
  const local = Math.max(0, Math.min(c.dur, t - c.start));
  if(!src || !c.gen){
    if(_pvEl){ try { if(_pvEl.tagName === 'VIDEO') _pvEl.pause(); } catch { } }
    hideStageMedia(null); _pvEl = null; _pvKind = ''; _pvSrc = '';
    if(ph){ ph.style.display = 'block'; ph.innerHTML = '<span style="font-size:12px">该片段尚未生成素材 · 当前时刻无画面可预览</span>'; }
    if(meta) meta.style.display = 'none';
    return;
  }
  const vid = isClipVideoMedia(c);
  if(ph) ph.style.display = 'none';
  if(meta){ meta.style.display = 'block'; meta.textContent = (vid ? '▶ ' : '▣ ') + (c.name || '片段') + ' · ' + fmtDur(local) + ' / ' + fmtDur(c.dur) + ' · 模式 ' + (window.getClipGenMode ? genModeLabel(window.getClipGenMode(c)) : ''); }
  if(vid){
    let v = (_pvEl && _pvEl.isConnected && _pvEl.tagName === 'VIDEO') ? _pvEl : null;
    if(!v){
      hideStageMedia(null);
      v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.controls = false;
      st.appendChild(v); _pvEl = v; _pvKind = 'video'; _pvSrc = ''; _pvTailing = false;
    }
    let srcChanged = false;
    if(_pvSrc !== src){ _pvSrc = src; srcChanged = true; _pvTailing = false; v.src = src; try { v.load(); } catch { } }
    const applySeek = () => {
      if(_pvEl !== v) return;
      const liveLocal = Math.max(0, Math.min(c.dur, S.playT - c.start)); // 用此刻播放头算（新视频元数据晚到时不追旧位置）
      const srcT = clipSourceTime(c, liveLocal); // U2b：倒放/升格 → 源片时间映射（普通片段 = 入点 + local×速度）
      if(!S.playing || c.reversed){ try { if(!v.paused) v.pause(); } catch { } if(v.readyState >= 1){ try { if(Math.abs(v.currentTime - srcT) > 0.004) v.currentTime = srcT; } catch { } } }
      else if(v.readyState >= 2){
        if(Math.abs(v.currentTime - srcT) > 0.18){ try { v.currentTime = srcT; } catch { } }
        if(v.paused){ const pr = v.play(); if(pr && pr.catch) pr.catch(() => { }); }
      }
    };
    try { v.playbackRate = clipSpeed(c); } catch { } // U2b：升格慢放倍率（0.5×/0.25×）
    applyMediaTransform(v, c); // U2b：镜像/裁剪视觉
    applyClipAudioFx(v, c, Math.max(0, Math.min(Number(c.dur) || 0, S.playT - c.start))); // 返修①：音频页「音量/淡入淡出/立体声平衡」真实作用到预览播放
    if(!srcChanged && v.readyState >= 1) applySeek();
    else if(!_pvTailing){ _pvTailing = true; const once = () => { _pvTailing = false; applySeek(); }; v.addEventListener('loadedmetadata', once, { once: true }); v.addEventListener('canplay', once, { once: true }); }
  } else {
    let im = (_pvEl && _pvEl.isConnected && _pvEl.tagName === 'IMG') ? _pvEl : null;
    if(!im){
      if(_pvEl && _pvEl.tagName === 'VIDEO'){ try { _pvEl.pause(); } catch { } }
      hideStageMedia(null);
      im = document.createElement('img'); st.appendChild(im); _pvEl = im; _pvKind = 'img'; _pvSrc = '';
    }
    if(_pvSrc !== src){ _pvSrc = src; im.src = src; }
    applyMediaTransform(im, c); // U2b：图片预览同步镜像/裁剪
  }
}
function schedulePreview(){ if(_pvRaf) return; _pvRaf = requestAnimationFrame(() => { _pvRaf = 0; try { renderPreviewAt(S.playT); } catch { } }); }
window.renderPreviewAt = renderPreviewAt;

function setPlayT(t){
  if(window._assetPreview && window._assetPreview.active && window.clearAssetPreview) window.clearAssetPreview(); // 需求①：播放头拖动/定位 → 切回时间轴
  S.playT = Math.max(0, Math.min(S.total, t));
  positionPlayhead();
  updateInfo();
  /* 多轨活跃且非播放中（seek/拖动）：重建多轨到新位置；否则走原有单片段预览 */
  if(window._mt && window._mt.active && !S.playing){
    _mtSetup(S.playT, false);
  } else {
    schedulePreview(); // T3：无论拖动/步进/播放/点击标尺，画面随当前时刻立即更新
  }
  if(typeof updateGenChip === 'function') updateGenChip(); // W1：播放头移动 → 回退显示播放头所在片段的参数摘要
}
function pausePlayback(){
  if(!S.playing) return;
  S.playing = false; cancelAnimationFrame(_raf); _raf = null;
  $('btnPlay').innerHTML = '&#9654;';
  if(window._mt && window._mt.active) _mtPause();
  schedulePreview();
}
function togglePlay(){
  const P = window._assetPreview; // 需求①：素材预览态下中间播放键/空格键控制该预览视频的暂停与恢复
  if(P && P.active && P.el){
    const b = $('btnPlay');
    if(P.playing){
      try{ P.el.pause(); }catch{}
      P.playing = false;
      if(b){ b.innerHTML = '&#9654;'; b.title = '继续素材预览'; }
    } else {
      P.playing = true;
      if(b){ b.innerHTML = '&#10074;&#10074;'; b.title = '暂停素材预览'; }
      const pr = P.el.play();
      if(pr && pr.catch) pr.catch(() => {
        P.playing = false;
        if(b) b.innerHTML = '&#9654;';
        toast('播放被浏览器阻止，请再点一次');
      });
    }
    return;
  }
  // 从图片/音频素材预览态直接点播放时，也要收起左上角「素材预览」标题并回到时间轴播放
  if(window.clearAssetPreview) window.clearAssetPreview();
  if(!S.total){ toast('时间轴还是空的，没有可播放的素材'); return; }
  S.playing = !S.playing;
  $('btnPlay').innerHTML = S.playing ? '&#10074;&#10074;' : '&#9654;';
  if(S.playing){
    /* 多轨：首次启动建立叠层+音频；暂停后恢复则同步位置继续 */
    if(window._mt && window._mt.active){
      _mtResume(S.playT);
    } else {
      _mtSetup(S.playT, true);
    }
    _lastT = performance.now();
    _raf = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(_raf); _raf = null;
    if(window._mt && window._mt.active) _mtPause();
    else if(_pvEl && _pvEl.tagName === 'VIDEO'){ try { _pvEl.pause(); } catch { } }
    schedulePreview();
  }
}
function tick(now){
  if(!S.playing) return;
  const dt = (now - _lastT) / 1000;
  _lastT = now;
  let t = S.playT + dt;
  if(t >= S.total){
    t = S.total; S.playing = false; $('btnPlay').innerHTML = '&#9654;';
    if(window._mt && window._mt.active) _mtPause();
    else if(_pvEl && _pvEl.tagName === 'VIDEO'){ try { _pvEl.pause(); } catch { } }
  }
  /* 播放中直接推进，不走 setPlayT（避免每帧重建多轨） */
  S.playT = t;
  positionPlayhead();
  updateInfo();
  if(window._mt && window._mt.active) _mtUpdate(t);
  else schedulePreview();
  if(typeof updateGenChip === 'function') updateGenChip();
  if(S.playing) _raf = requestAnimationFrame(tick);
}
$('btnPlay').onclick = togglePlay;
$('btnPlay').onclick = togglePlay;

/* ================= 多轨同时播放引擎（需求③） =================
   点播放 → 从播放头当前位置起，所有视频轨画面叠层合成 + 音频轨同步出声。
   视频元素 muted（声音来自音频轨 S.auds）；叠层 z-index：主轨在底、轨道2在上。
   暂停/继续/拖动播放头均多轨同步。到总时长自动停。 */
window._mt = { videos: [], audios: [], active: false, playing: false };
/* 多轨引擎全局权威播放态：所有异步回调（loadedmetadata/canplay/play promise/补播）在真正 play() 前
   都实时查这里，暂停后任何晚到的回调都不许再起播。 */
function _mtWantsPlay(){ const M = window._mt; return !!(M && M.active && M.playing && S.playing); }
function _mtPlayGuarded(el){
  if(!el) return;
  if(!_mtWantsPlay()){ try{ if(!el.paused) el.pause(); }catch{} return; }
  try {
    const p = el.play();
    if(p && p.then) p.then(() => { if(!_mtWantsPlay()){ try{ el.pause(); }catch{} } }).catch(() => {});
  } catch {}
}

function _mtStage(){ return $('stage'); }

function _mtFindActive(t, includeDrive){
  const videos = [], audios = [];
  if(includeDrive && S.clips && S.clips.length && !tkHidden('v1') && !tkMuted('v1'))
    for(const c of S.clips){
      if(c.disabled || !c.ph || !c.driveAudio || !c.driveAudio.url) continue;
      if(t < c.start - 1e-6 || t >= c.start + c.dur - 1e-6) continue;
      const av = c.genParams && c.genParams.audio && c.genParams.audio.vol;
      audios.push({
        id: 'drive-' + c.id, url: c.driveAudio.url, start: c.start, dur: c.dur,
        inPoint: Number(c.inPoint) || 0,
        vol: av != null ? Math.max(0, Math.min(1, Number(av) / 100)) : 1,
        drive: true
      });
    }
  if(S.clips && S.clips.length && !tkHidden('v1'))
    for(const c of S.clips)
      if(!c.disabled && c.gen && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6)
        videos.push({ clip: c, z: 1 });
  if(S.clips2 && S.clips2.length && !tkHidden('v2'))
    for(const c of S.clips2)
      if(!c.disabled && c.gen && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6)
        videos.push({ clip: c, z: 2 });
  if(S.auds && S.auds.length)
    for(const a of S.auds){
      const ak = audKeyOf(audLaneOf(a)); // 多音频轨：按各轨自己的 隐藏/静音 状态判断
      if(tkHidden(ak) || tkMuted(ak)) continue;
      if(t >= a.start - 1e-6 && t < a.start + a.dur - 1e-6) audios.push(a);
    }
  return { videos, audios };
}

function _mtTeardown(){
  const M = window._mt;
  M.playing = false; // 先落权威态，再拆元素：晚到的回调立刻失效
  for(const v of M.videos){ try{ v.el.pause(); }catch{} v.el.remove(); }
  for(const a of M.audios){ try{ a.el.pause(); }catch{} a.el.remove(); }
  M.videos = []; M.audios = []; M.active = false;
}

function _mtMakeVideo(v, t, playing){
  const st = _mtStage(); if(!st) return null;
  const src = v.clip.versions && v.clip.versions[v.clip.cur];
  if(!src) return null;
  const isVid = isClipVideoMedia(v.clip);
  let el;
  if(isVid){
    el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto';
    el.src = src;
    const local = Math.max(0, Math.min(v.clip.dur, t - v.clip.start));
    const srcT = clipSourceTime(v.clip, local);
    applyClipAudioFx(el, v.clip, local); // 返修①：音频页音量/淡入淡出/立体声平衡真实作用到多轨预览视频（不再一律静音）；播放中 audible→解除静音、音量按包络
    const seekAndPlay = () => {
      if(!_mtWantsPlay()) return; // 暂停/拆轨后不再定位也不再起播
      try{ if(el.readyState >= 1 && Math.abs(el.currentTime - srcT) > 0.05) el.currentTime = srcT; }catch{}
      _mtPlayGuarded(el);
    };
    el.addEventListener('loadedmetadata', seekAndPlay, { once: true });
    el.addEventListener('canplay', seekAndPlay, { once: true });
  } else {
    el = document.createElement('img');
    el.src = src;
  }
  el.className = 'mt-video';
  el.style.zIndex = String(10 + v.z);
  applyMediaTransform(el, v.clip); // 多轨叠层与单片段/缩略图共享同一套画面效果（美颜/蒙版/缩放/色轮/背景填充）
  st.appendChild(el);
  return { el, clip: v.clip, z: v.z };
}

function _mtMakeAudio(a, t, playing){
  const src = a.url; if(!src) return null;
  const el = document.createElement('audio');
  el.style.display = 'none'; el.src = src;
  el.volume = a.vol != null ? Math.max(0, Math.min(1, Number(a.vol))) : 1;
  const local = Math.max(0, Math.min(a.dur, t - a.start));
  const srcT = (Number(a.inPoint) || 0) + local;
  const seekAndPlay = () => {
    if(!_mtWantsPlay()) return; // 权威态：暂停(或拆轨)后 loadedmetadata/canplay 晚到也不许 play()
    try{ if(el.readyState >= 1 && Math.abs(el.currentTime - srcT) > 0.05) el.currentTime = srcT; }catch{}
    if(el.paused) _mtPlayGuarded(el);
  };
  el.addEventListener('loadedmetadata', seekAndPlay, { once: true });
  el.addEventListener('canplay', seekAndPlay, { once: true }); // 元数据未就绪时首次赋值可能被忽略：可播后再定位
  document.body.appendChild(el);
  return { el, aud: a };
}

function _mtSetup(t, playing){
  _mtTeardown();
  // 切到多轨：清掉单片段预览残留的 _pvEl（它 muted 且占据 #stage 首个 video，会干扰音频参数生效与画面合成）
  if(_pvEl){ try{ _pvEl.pause(); }catch{} _pvEl.remove(); _pvEl = null; _pvKind = ''; _pvSrc = ''; _pvTailing = false; }
  const M = window._mt;
  M.active = true;
  M.playing = !!playing; // 权威态先立：随后创建的监听器都实时查 _mtWantsPlay()
  const st = _mtStage();
  const ph = $('stagePh'); if(ph) ph.style.display = 'none';
  const meta = $('stageMeta');
  const { videos, audios } = _mtFindActive(t, playing);
  for(const v of videos){ const item = _mtMakeVideo(v, t, playing); if(item) M.videos.push(item); }
  for(const a of audios){ const item = _mtMakeAudio(a, t, playing); if(item) M.audios.push(item); }
  if(meta){
    meta.style.display = 'block';
    meta.textContent = '▶ 多轨播放 · ' + M.videos.length + ' 视频 + ' + M.audios.length + ' 音频';
  }
}

function _mtPause(){
  const M = window._mt;
  M.playing = false; // 第一件事：封死所有异步补播，再逐个 pause
  for(const v of M.videos){ if(v.el.tagName !== 'VIDEO') continue; try{ v.el.pause(); }catch{} }
  for(const a of M.audios){ try{ a.el.pause(); }catch{} }
}

function _mtResume(t){
  const M = window._mt;
  M.playing = true; // 与 S.playing 一起构成权威态（_mtWantsPlay 两者都查）
  /* 恢复前同步位置（防漂移） */
  for(const v of M.videos){
    if(v.el.tagName !== 'VIDEO') continue;
    const local = Math.max(0, Math.min(v.clip.dur, t - v.clip.start));
    const srcT = clipSourceTime(v.clip, local);
    try{ if(Math.abs(v.el.currentTime - srcT) > 0.35) v.el.currentTime = srcT; }catch{}
  }
  for(const a of M.audios){
    const local = Math.max(0, Math.min(a.aud.dur, t - a.aud.start));
    const srcT = (Number(a.aud.inPoint) || 0) + local;
    try{ if(Math.abs(a.el.currentTime - srcT) > 0.35) a.el.currentTime = srcT; }catch{}
  }
  for(const v of M.videos){ if(v.el.tagName !== 'VIDEO') continue; _mtPlayGuarded(v.el); }
  for(const a of M.audios){ _mtPlayGuarded(a.el); }
}

function _mtUpdate(t){
  const M = window._mt;
  const { videos, audios } = _mtFindActive(t, S.playing);
  const activeVids = new Set(videos.map(v => v.clip.id));
  const activeAuds = new Set(audios.map(a => a.id));
  /* 移除已结束的 */
  M.videos = M.videos.filter(v => {
    if(!activeVids.has(v.clip.id)){ if(v.el.tagName === 'VIDEO'){ try{ v.el.pause(); }catch{} } v.el.remove(); return false; }
    return true;
  });
  M.audios = M.audios.filter(a => {
    if(!activeAuds.has(a.aud.id)){ try{ a.el.pause(); }catch{} a.el.remove(); return false; }
    if(a.aud && a.aud.id != null && !String(a.aud.id).startsWith('drive-')){
      // 普通音频段：起播被瞬态策略拦时自动补播
      if(a.el.paused) _mtPlayGuarded(a.el);
      return true;
    }
    // 音频驱动占位符：按当前 playT 对齐（inPoint + 片段内偏移），漂移超 0.35s 立即校正；起播晚到则补播
    if(a.aud && a.aud.drive && _mtWantsPlay()){
      const local = Math.max(0, Math.min(a.aud.dur, t - a.aud.start));
      const want = (Number(a.aud.inPoint) || 0) + local;
      try{ if(a.el.readyState >= 1 && Math.abs(a.el.currentTime - want) > 0.35) a.el.currentTime = want; }catch{}
      if(a.el.paused && a.el.currentTime < (a.el.duration || a.aud.dur || 0) - 0.05) _mtPlayGuarded(a.el);
    }
    return true;
  });
  /* 添加新入的 */
  const existV = new Set(M.videos.map(v => v.clip.id));
  for(const v of videos){
    if(!existV.has(v.clip.id)){ const item = _mtMakeVideo(v, t, _mtWantsPlay()); if(item) M.videos.push(item); }
  }
  const existA = new Set(M.audios.map(a => a.aud.id));
  for(const a of audios){
    if(!existA.has(a.id)){ const item = _mtMakeAudio(a, t, _mtWantsPlay()); if(item) M.audios.push(item); }
  }
}

window._mtEngine = { setup: _mtSetup, teardown: _mtTeardown, pause: _mtPause, resume: _mtResume, update: _mtUpdate };

/* T3：← / → 逐帧（1/FPS 秒，FPS=24）；暂停中也立即更新蓝线/读数/预览帧 */
function stepFrame(dir){
  if(S.playing) pausePlayback();
  const cur = Math.round(S.playT * FPS);
  setPlayT(Math.max(0, Math.min(S.total, (cur + dir) / FPS)));
  renderPreviewAt(S.playT);
}
window.stepFrame = stepFrame;

/* ---------- 拖动播放头（蓝线本体可抓；标尺/主轨空白也可；每帧实时换预览） ---------- */
function startScrub(e){
  if(S.playing) pausePlayback();
  const rect = $('tlCanvas').getBoundingClientRect();
  const set = ev => setPlayT((ev.clientX - rect.left) / S.zoom);
  set(e);
  const move = ev => set(ev);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    setPlayT(S.playT); renderPreviewAt(S.playT); // 松手再精确落一帧
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
function startPlayheadScrub(e){ e.preventDefault(); e.stopPropagation(); startScrub(e); }
$('tlRuler').addEventListener('pointerdown', startScrub);
$('playhead').addEventListener('pointerdown', startPlayheadScrub);
$('vTrack').addEventListener('pointerdown', e => {
  if(e.target.closest('.clip') || e.target.closest('.join') || e.target.closest('.clip-slot')) return;
  if(TL_MODE === 'left_all'){ e.preventDefault(); selectBySide('left'); return; }
  if(TL_MODE === 'right_all'){ e.preventDefault(); selectBySide('right'); return; }
  if(window.ClipKit) window.ClipKit.onEmptySelect(); // P21：点时间轴空白 → 时间轴属性面（同窗换脸）
  startScrub(e);
});

/* 旧功能保留但不占按钮：跳到上一段/下一段（可由外部调用） */
function jumpSeg(dir){
  const bounds = S.clips.concat(S.clips2).map(c => c.start).sort((a, b) => a - b); // P17：跳段合并两轨边界
  let target = null;
  if(dir > 0){ target = bounds.find(b => b > S.playT + 0.01); }
  else { const prev = bounds.filter(b => b < S.playT - 0.01); target = prev.length ? prev[prev.length - 1] : 0; }
  if(target != null) setPlayT(target);
}
/* T3：原「跳段」两只按钮改为「上一帧 ◀ / 下一帧 ▶」 */
$('btnPrevSeg').innerHTML = '&#9664;'; $('btnPrevSeg').title = '上一帧（←，1/24 秒 = 1 帧）';
$('btnNextSeg').innerHTML = '&#9654;'; $('btnNextSeg').title = '下一帧（→，1/24 秒 = 1 帧）';
$('btnPrevSeg').onclick = () => stepFrame(-1);
$('btnNextSeg').onclick = () => stepFrame(1);

/* ---------- 截帧 ---------- */
$('btnSnap').onclick = () => {
  const c = selectedClip();
  if(c && c.gen) toast('已截取当前帧到剪贴板（演示）');
  else toast('当前段尚未生成，无法截帧');
};

/* ---------- 版本切换（文件夹 / V） ---------- */
function cycleVersion(){
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  const key = trackKeyOf(c);
  if(tkLocked(key)) return toast(tkLockName(key));
  if(!c.gen || !c.versions.length) return toast('当前段无已生成版本');
  c.cur = (c.cur + 1) % c.versions.length;
  renderClips();
  toast('已切换到 v' + (c.cur + 1) + '/' + c.versions.length);
}
$('toolVer').onclick = cycleVersion;

/* ---------- 复制段 ---------- */
$('toolDup').onclick = () => {
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  const key = trackKeyOf(c);
  if(tkLocked(key)) return toast(tkLockName(key));
  pushUndo('复制片段到其后');
  const arr = trackOf(c);
  const i = arr.indexOf(c);
  const copy = {
    id: uid(), start: c.start + c.dur, dur: c.dur,
    versions: c.versions.slice(), cur: c.cur, gen: c.gen,
    join: c.join, tags: c.tags.slice(), name: c.name, sel: true
  };
  arr.forEach(x => x.sel = false);
  arr.splice(i + 1, 0, copy);
  shiftAfter(arr, i + 1);
  layout();
  toast('已复制当前段（素材+提示词）到其后');
};

/* ---------- 添加空段 ---------- */
$('toolAdd').onclick = () => {
  if(tkLocked('v1')) return toast(tkLockName('v1')); // D1：锁定轨不可新增/粘贴
  pushUndo('添加空视频素材占位符');
  const arr = S.clips; // U3：固定在主轨末尾追加 5.00s（120 帧 @24fps）空视频素材占位符
  const start = arr.length ? Math.max.apply(null, arr.map(x => x.start + x.dur)) : 0;
  arr.forEach(x => x.sel = false);
  arr.push({ id: uid(), start, dur: 5, versions: [], cur: -1, gen: false, ph: true, name: '空视频素材', join: 0, tags: [], sel: true });
  layout();
  toast('已在主轨末尾添加空视频素材占位符（5.00s / 120 帧）· 可拖入音频做驱动、可裁剪/分割/拖动');
};

/* ---------- T1②/T2：统一删除入口（主轨波纹删除；音频段、字幕句也可删） ---------- */
$('toolDel').onclick = () => {
  if(window.ClipKit && typeof window.ClipKit.deleteSelected === 'function') return window.ClipKit.deleteSelected(); // 交给 clipkit（它知道当前是 视频/音频/字幕 哪张脸）
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  const key = trackKeyOf(c);
  if(tkLocked(key)) return toast(tkLockName(key));
  const arr = trackOf(c);
  const i = arr.indexOf(c);
  if(i < 0) return;
  arr.splice(i, 1);
  if(arr === S.clips2 && !arr.length) S.createV2 = false;
  if(arr.length) arr[Math.min(i, arr.length - 1)].sel = true;
  layout(); // T1②：layout 内 packMain → 主轨后续段自动左移贴紧
  toast('已删除当前段');
};

/* ---------- 添加音频 ---------- */
$('toolAud').onclick = () => {
  if(tkLocked('aud')) return toast(tkLockName('aud')); // D1：锁定音频轨不可新增/粘贴
  pushUndo('添加音频');
  S.auds.push({ id: uid(), start: S.playT, dur: 6, seedn: uid() * 7919 });
  layout(); // T1①：音频轨空→有，自动出现
  toast('已在播放头处添加音频（音频跟素材走）');
};
$('btnAudHead').onclick = () => toast('音频轨：音频会直接跟素材走');

/* ---------- T2：选中音频 / 字幕后的顶行图标组（真实动作，不是装饰） ---------- */
function refreshClipFace(){ if(window.ClipKit && typeof window.ClipKit.refreshFace === 'function') window.ClipKit.refreshFace(); }
if($('taEdit')) $('taEdit').onclick = () => { const a = selectedAudioItem(); if(!a) return toast('未选中音频'); if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(a.id); toast('已打开音频参数面：名字 / 音量 / 淡入淡出 / 起始 / 时长'); };
if($('taMute')) $('taMute').onclick = () => {
  if(tkLocked('aud')) return toast(tkLockName('aud'));
  const a = selectedAudioItem(); if(!a) return toast('未选中音频');
  pushUndo('音频静音/取消静音');
  const cur = (a.vol == null ? 1 : a.vol);
  if(cur > 0.0001){ a._prevVol = cur; a.vol = 0; toast('已静音选中音频（音量 0%，再点「取消静音」恢复）'); }
  else { a.vol = (a._prevVol == null || a._prevVol <= 0) ? 1 : a._prevVol; toast('已取消静音（音量 ' + Math.round(a.vol * 100) + '%）'); }
  refreshClipFace(); updateToolStates();
};
if($('taDup')) $('taDup').onclick = () => {
  if(tkLocked('aud')) return toast(tkLockName('aud'));
  const a = selectedAudioItem(); if(!a) return toast('未选中音频');
  pushUndo('复制音频段到其后');
  S.auds.forEach(x => { x.sel = false; });
  const cp = Object.assign({}, a, { id: uid(), start: Math.round((a.start + a.dur) * 100) / 100, sel: true });
  S.auds.push(cp);
  if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(cp.id);
  layout();
  toast('已复制音频段到其后（' + fmtDur(cp.start) + ' 起）');
};
if($('taDel')) $('taDel').onclick = () => { if(window.ClipKit && window.ClipKit.deleteSelected) window.ClipKit.deleteSelected(); };
if($('tsEdit')) $('tsEdit').onclick = () => {
  if(tkLocked('sub')) return toast(tkLockName('sub'));
  const s = selectedSubItem(); if(!s) return toast('未选中字幕');
  if(window.ClipKit && window.ClipKit.onSubSelect) window.ClipKit.onSubSelect(s);
  const ta = document.querySelector('#paramFace [data-act="subtext"]');
  if(ta){ ta.focus(); if(ta.select) ta.select(); toast('已聚焦字幕文本，直接修改即生效'); }
};
function stepSubFont(delta){
  if(tkLocked('sub')) return toast(tkLockName('sub'));
  const s = selectedSubItem(); if(!s) return toast('未选中字幕');
  pushUndo('调整字幕字号');
  s.fs = Math.max(8, Math.min(48, (Number(s.fs) || 12) + delta));
  renderSubs(); refreshClipFace(); updateToolStates();
  toast('字幕字号：' + s.fs + 'px（时间轴小块同步）');
}
if($('tsSmaller')) $('tsSmaller').onclick = () => stepSubFont(-1);
if($('tsBigger')) $('tsBigger').onclick = () => stepSubFont(1);
if($('tsDup')) $('tsDup').onclick = () => {
  if(tkLocked('sub')) return toast(tkLockName('sub'));
  const s = selectedSubItem(); if(!s) return toast('未选中字幕');
  pushUndo('复制字幕句到其后');
  S.subs.forEach(x => { x.sel = false; });
  const cp = Object.assign({}, s, { id: uid(), start: Math.round((s.start + s.dur) * 100) / 100, sel: true });
  S.subs.push(cp);
  if(window.ClipKit && window.ClipKit.onSubSelect) window.ClipKit.onSubSelect(cp);
  layout();
  toast('已复制字幕句到其后（' + fmtDur(cp.start) + ' 起）');
};
if($('tsDel')) $('tsDel').onclick = () => { if(window.ClipKit && window.ClipKit.deleteSelected) window.ClipKit.deleteSelected(); };

/* 左上角浮层 #tlMenuPanel 已整体移除：画布/时长/种子/1采2采/起播/角色/快捷键速查均在参数面板中提供，
   下方旧控件绑定一律空转防护，避免面板 DOM 不存在时抛错。 */

/* ---------- 1采/2采 切换（无浮层时仅记录状态） ---------- */
function setPass(p){
  S.pass = p;
  ['pass1', 'pass2'].forEach(id => { const el = $(id); if(el) el.classList.toggle('on', (id === 'pass1' ? 1 : 2) === p); });
  const pb = $('passBanner'); if(pb) pb.classList.toggle('show', p === 2);
  const pr = $('paramRow'); if(pr) pr.classList.toggle('locked', p === 2);
  const rs = $('runState'); if(rs) rs.textContent = '完成 · ' + (p === 2 ? '二采' : '一采');
}
if($('pass1')) $('pass1').onclick = () => setPass(1);
if($('pass2')) $('pass2').onclick = () => setPass(2);

/* ---------- 时长微调（17n+5） ---------- */
function stepDur(dir){
  const inp = $('inpDur');
  if(!inp) return;
  let v = parseInt(inp.value, 10) || 260;
  v = Math.max(22, v + dir * 17);
  inp.value = v;
  updateInfo();
}
if($('durUp')) $('durUp').onclick = () => stepDur(1);
if($('durDn')) $('durDn').onclick = () => stepDur(-1);
if($('inpDur')) $('inpDur').oninput = updateInfo;

/* ---------- 接帧数 ---------- */
if($('selJoin')) $('selJoin').onchange = () => {
  const c = selectedClip();
  const v = parseInt($('selJoin').value, 10);
  if(c){ c.join = v; renderClips(); }
};

/* ---------- 快捷键 ---------- */
document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if(tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
  const ctrlK = e.ctrlKey || e.metaKey;
  const kLow = String(e.key || '').toLowerCase();
  if(ctrlK && kLow === 'z' && !e.shiftKey){ e.preventDefault(); undoLastTimeline(); return; }
  if((ctrlK && kLow === 'y') || (ctrlK && e.shiftKey && kLow === 'z')){ e.preventDefault(); redoLastTimeline(); return; }
  if(ctrlK && kLow === 'b'){ e.preventDefault(); splitSelectedAtPlayhead(); return; }
  if(!ctrlK && kLow === 'a'){ tlSetMode('select'); return; }
  if(!ctrlK && kLow === 'b'){ tlSetMode('split'); return; }
  if(!ctrlK && e.key === '['){ tlSetMode('left_all'); return; }
  if(!ctrlK && e.key === ']'){ tlSetMode('right_all'); return; }
  if(e.key === 'ArrowLeft'){ e.preventDefault(); stepFrame(-1); }
  else if(e.key === 'ArrowRight'){ e.preventDefault(); stepFrame(1); }
  else if(e.key === 'Escape'){ closeSlotMenu(); hideSlotHover(); }
  else if(e.code === 'Space'){ e.preventDefault(); togglePlay(); }
  else if((e.ctrlKey || e.metaKey) && (e.key === 'j' || e.key === 'J')){ e.preventDefault(); addMarkAtPlayhead(); } // D2①：手动标记点（剪映 Ctrl+J）
  else if(!e.ctrlKey && !e.metaKey && (e.key === 'v' || e.key === 'V')){ cycleVersion(); } // 带 Ctrl 的 V（粘贴）归 clipkit
  else if(e.key === 'Delete' || e.key === 'Backspace'){ $('toolDel').click(); }
});

/* ---------- D2①：手动标记点 / D2④：Alt+拖拽复制 / D2③：闭合空隙 ---------- */
function addMarkAtPlayhead(){
  const t = Math.round(S.playT * 100) / 100;
  if((S.marks || []).some(m => Math.abs(m.t - t) < 0.01)) return toast('播放头处已有标记 ' + fmtDur(t));
  pushUndo('手动标记');
  S.marks.push({ id: uid(), t });
  renderRuler();
  toast('已手动打标记 ' + fmtDur(t) + '（点小旗跳转 · 右键删除）');
}

/* D2④：片段拖拽（真实指针事件）。不按 Alt = 改时间位置；按住 Alt 拖出副本，原片段留在原位不动。
   拖拽期间只移动 DOM transform，松手才落数据 + 重新渲染；<4px 的位移不触发拖拽（保留点击选中）。 */
/* T4：自动吸附参考线 + 吸附计算 */
let _tlSnapLine = null;
function showTlSnapLine(t){
  if(!_tlSnapLine){ _tlSnapLine = document.createElement('div'); _tlSnapLine.className = 'tl-snapline'; $('tlCanvas').appendChild(_tlSnapLine); }
  _tlSnapLine.style.left = (t * S.zoom) + 'px'; _tlSnapLine.style.display = 'block';
}
function hideTlSnapLine(){ if(_tlSnapLine) _tlSnapLine.style.display = 'none'; }
function computeSnapStart(c, rawStart){
  const thr = 8 / S.zoom; // 距边 8px 内吸附（随缩放换算成秒）
  const bounds = [S.playT];
  S.clips.concat(S.clips2).forEach(x => { if(x !== c && x.id !== c.id){ bounds.push(x.start, x.start + x.dur); } });
  let best = null;
  bounds.forEach(b => {
    const d1 = b - rawStart; if(Math.abs(d1) <= thr && (!best || Math.abs(d1) < Math.abs(best.delta))) best = { start: b, delta: d1, line: b };
    const d2 = b - (rawStart + c.dur); if(Math.abs(d2) <= thr && (!best || Math.abs(d2) < Math.abs(best.delta))) best = { start: b - c.dur, delta: d2, line: b };
  });
  return best && best.start >= 0 ? best : null;
}

/* U1：片段前/后边框裁剪（鼠标按住边框左右拖；实时改 dur/inPoint/自由轨 start；主轨由 packMain 保持连续） */
function startClipTrim(c, tkKey, edge, e){
  if(tkLocked(tkKey)) return toast(tkLockName(tkKey));
  if(tkHidden(tkKey)) return;
  const arr = tkKey === 'v2' ? S.clips2 : S.clips, isMain = arr === S.clips;
  const snapBefore = tlSnapshot();
  const sx = e.clientX, origStart = c.start, origDur = c.dur, origIn = Number(c.inPoint) || 0;
  const isDrive = !!c.driveAudio;
  const minD = 2 / FPS, maxDur = isDrive ? Math.min(origDur, (Number(c.driveAudio.dur) || origDur) - origIn) : clipMaxTimelineDur(c);
  // B 方案：空视频素材占位符拖边时吸附到整数秒（跟手映射→取最近整秒落点，既不是固定 +1s 步进、也不会留小数秒）
  const isPh = !!c.ph;
  // 上限也向下取整到整秒（如音频驱动 5.4s → 最多吸到 5s），保证结果永远是整数秒且不越界
  const snapPhCap = maxDur >= 1 ? Math.floor(maxDur) : maxDur;
  const snapPhDur = v => Math.max(minD, Math.min(snapPhCap, Math.max(1, Math.round(v))));
  const DRIVE_TIP = '音频驱动模式不能拉长，只能缩短（缩短会同时裁切音频，作为视频生成时长）';
  let moved = false, driveWarned = false, phWarned = false;
  const warnDrive = () => { if(!driveWarned){ driveWarned = true; toast(DRIVE_TIP); } };
  const warnPhCap = () => { if(!phWarned){ phWarned = true; toast('模型最长 15 秒，已按 15 秒限制'); } };
  const isTimed = !!(c.mediaKind === 'vid' || isClipVideoMedia(c) || c.driveAudio);
  const onMove = ev => {
    const dx = (ev.clientX - sx) / S.zoom;
    if(Math.abs(dx) > 0.008) moved = true;
    if(!moved) return;
    if(edge === 'tail'){
      let nd = Math.round((origDur + dx) * FPS) / FPS;
      if(isDrive && nd > origDur + 0.005){ warnDrive(); nd = origDur; }
      if(isPh && origDur + dx > 15 + 0.005) warnPhCap();
      nd = Math.max(minD, Math.min(maxDur, nd));
      if(isPh) nd = snapPhDur(nd);
      c.dur = Math.round(nd * 1000) / 1000;
    } else {
      let d = dx;
      if(d > 0) d = Math.min(d, origDur - minD); // 向右裁前框变短
      else {
        if(isDrive) warnDrive(); // 音频驱动左边缘向外=延长，禁止
        const maxLeft = isDrive ? 0 : Math.min(isTimed ? origIn : 3600, maxDur - origDur, isMain ? 1e9 : origStart);
        d = Math.max(d, -Math.max(0, maxLeft));
      }
      let nd = Math.round((origDur - d) * FPS) / FPS;
      if(isDrive) nd = Math.min(origDur, nd);
      if(isPh && origDur + dx > 15 + 0.005) warnPhCap();
      nd = Math.max(minD, Math.min(maxDur, nd));
      if(isPh) nd = snapPhDur(nd);
      const actualDelta = origDur - nd; // 正=裁掉头部；负=向左延长
      c.dur = Math.round(nd * 1000) / 1000;
      if(isTimed) c.inPoint = Math.round(Math.max(0, origIn + actualDelta) * 1000) / 1000;
      if(!isMain) c.start = Math.max(0, Math.round((origStart + actualDelta) * 1000) / 1000);
    }
    layout(); // 实时更新宽度/信息/波形/总时长/读数
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if(!moved) return;
    if(c.dur !== origDur || c.start !== origStart || (Number(c.inPoint) || 0) !== origIn){
      pushUndo('边框裁剪（' + (edge === 'tail' ? '尾边框' : '前边框') + '）', snapBefore);
      if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
      toast('已裁剪片段' + (edge === 'tail' ? '尾部' : '头部') + '：时长 ' + c.dur.toFixed(3) + 's' + (isPh ? '（整秒吸附）' : '') + (isTimed && c.inPoint ? ' · 素材入点 ' + Number(c.inPoint).toFixed(3) + 's' : ''));
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  e.preventDefault(); e.stopPropagation();
}

/* ================= U1/U2：帧对齐分割 / 左右裁剪（预览/数据帧精度 @24fps） ================= */
function clipSpeed(c){ const s = Number(c && c.speed); return (Number.isFinite(s) && s > 0) ? s : 1; }
function clipMaxTimelineDur(c){
  if(!c) return 3600;
  if(c.ph) return 15; // 模型硬上限：空视频素材最长 15 秒（360 帧 @24fps）
  if(c.srcDur != null && isFinite(c.srcDur) && c.srcDur > 0 && (c.mediaKind === 'vid' || isClipVideoMedia(c) || c.driveAudio || c.srcDur)) return Math.max(c.dur, c.srcDur / clipSpeed(c));
  if(c.mediaKind === 'img' || !c.gen || c.mediaKind === 'aud') return 3600;
  return 3600;
}
function splitClipAtTime(c, t){
  if(!c || S.clips.indexOf(c) < 0 && S.clips2.indexOf(c) < 0) return false;
  const key = trackKeyOf(c), arr = trackOf(c);
  if(tkLocked(key)){ toast(tkLockName(key)); return false; }
  if(tkHidden(key)) return false;
  const start = c.start, dur = c.dur, minD = 2 / FPS;
  if(t <= start + 1e-4 || t >= start + dur - 1e-4) return toast('分割点不在片段内部：请把播放头/点击点放到片段中间');
  const fTot = Math.max(2, Math.round(dur * FPS));
  let fL = Math.round((t - start) * FPS);
  fL = Math.max(1, Math.min(fTot - 1, fL));
  const durL = fL / FPS, durR = (fTot - fL) / FPS;
  if(durL < minD || durR < minD) return toast('分割后片段太短（至少保留 2 帧）');
  pushUndo('分割片段');
  const oldTail = c.tailSlot || null;
  const right = Object.assign({}, c, {
    id: uid(), start: Math.round((start + durL) * 1000) / 1000, dur: durR,
    versions: (c.versions || []).slice(), tags: (c.tags || []).slice(), sel: false
  });
  right.inPoint = Math.round(((c.inPoint || 0) + durL * clipSpeed(c)) * 1000) / 1000;
  if(c.driveAudio){ // 分割后两段仍各自对应合法音频区间，不越界
    const adur = Number(c.driveAudio.dur) || 0;
    if(adur > 0){
      right.dur = Math.min(right.dur, Math.max(minD, adur - right.inPoint));
      c.dur = Math.min(c.dur, Math.max(minD, adur - (c.inPoint || 0)));
    }
  }
  right.headSlot = null; right.tailSlot = oldTail;
  c.dur = durL; c.tailSlot = null; c.dur = Math.round(durL * 1000) / 1000;
  [S.clips, S.clips2].forEach(a => a.forEach(x => { x.sel = false; }));
  S.auds.forEach(x => { x.sel = false; }); S.subs.forEach(x => { x.sel = false; });
  c.sel = true;
  arr.splice(arr.indexOf(c) + 1, 0, right);
  syncGenModes();
  layout();
  if(window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(c);
  toast('已分割为两段：左 ' + durL.toFixed(3) + 's / 右 ' + durR.toFixed(3) + 's（帧对齐 @24fps）');
  return true;
}
function splitAudioAtTime(a, t){
  if(!a || S.auds.indexOf(a) < 0) return false;
  if(tkLocked('aud')){ toast(tkLockName('aud')); return false; }
  if(tkHidden('aud')) return false;
  const start = a.start, dur = a.dur, minD = 2 / FPS;
  if(t <= start + 1e-4 || t >= start + dur - 1e-4) return toast('分割点不在音频段内部');
  const fTot = Math.max(2, Math.round(dur * FPS));
  let fL = Math.round((t - start) * FPS); fL = Math.max(1, Math.min(fTot - 1, fL));
  const durL = fL / FPS, durR = (fTot - fL) / FPS;
  if(durL < minD || durR < minD) return toast('分割后音频段太短（至少保留 2 帧）');
  pushUndo('分割音频');
  const right = Object.assign({}, a, { id: uid(), start: Math.round((start + durL) * 1000) / 1000, dur: Math.round(durR * 1000) / 1000, sel: false });
  right.inPoint = Math.round(((a.inPoint || 0) + durL) * 1000) / 1000;
  a.dur = Math.round(durL * 1000) / 1000;
  S.clips.forEach(x => { x.sel = false; }); S.clips2.forEach(x => { x.sel = false; }); S.subs.forEach(x => { x.sel = false; }); S.auds.forEach(x => { x.sel = false; });
  a.sel = true;
  S.auds.splice(S.auds.indexOf(a) + 1, 0, right);
  layout();
  if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(a.id);
  toast('已分割音频为两段：左 ' + durL.toFixed(3) + 's / 右 ' + durR.toFixed(3) + 's（帧对齐）');
  return true;
}
function splitSelectedAtPlayhead(){
  const t = S.playT;
  const c = selectedClip();
  if(c) return splitClipAtTime(c, t);
  const a = selectedAudioItem(); if(a) return splitAudioAtTime(a, t);
  const mainAt = S.clips.find(x => t > x.start + 1e-4 && t < x.start + x.dur - 1e-4);
  if(mainAt) return splitClipAtTime(mainAt, t);
  const v2 = S.clips2.find(x => t > x.start + 1e-4 && t < x.start + x.dur - 1e-4);
  if(v2) return splitClipAtTime(v2, t);
  const audAt = S.auds.find(x => t > x.start + 1e-4 && t < x.start + x.dur - 1e-4);
  if(audAt) return splitAudioAtTime(audAt, t);
  toast('播放头处没有可分割的视频/音频片段');
  return false;
}
window.splitSelectedAtPlayhead = splitSelectedAtPlayhead; window.splitClipAtTime = splitClipAtTime; window.splitAudioAtTime = splitAudioAtTime;
/* 向左裁剪=只保留播放头右侧（in 前移）；向右裁剪=只保留播放头左侧（out 前收）；帧对齐 */
function trimTargetAtPlayhead(mode){ // mode: 'keepRight' | 'keepLeft'
  const t = S.playT, minD = 2 / FPS;
  const c = selectedClip();
  if(c){
    const key = trackKeyOf(c), arr = trackOf(c);
    if(tkLocked(key)) return toast(tkLockName(key));
    const start = c.start, end = start + c.dur;
    if(t <= start + 1e-4 || t >= end - 1e-4) return toast('播放头不在选中片段内部，无法' + (mode === 'keepRight' ? '向左裁剪' : '向右裁剪'));
    pushUndo(mode === 'keepRight' ? '向左裁剪（保留右侧）' : '向右裁剪（保留左侧）');
    if(mode === 'keepRight'){
      const frames = Math.max(1, Math.round((end - t) * FPS)); const newDur = frames / FPS;
      const removed = Math.max(0, c.dur - newDur);
      if(!(tkKey === 'v1')) c.start = Math.round((t) * FPS) / FPS;
      c.inPoint = Math.round(((c.inPoint || 0) + removed * clipSpeed(c)) * 1000) / 1000;
      c.dur = Math.round(newDur * 1000) / 1000;
    } else {
      const frames = Math.max(1, Math.round((t - start) * FPS)); const newDur = frames / FPS;
      c.dur = Math.round(newDur * 1000) / 1000;
      // 尾帧占位符随裁掉的尾部一起丢弃（保留的左侧不再有尾帧语义）；首帧不动
      c.tailSlot = null;
    }
    syncGenModes(); layout();
    if(window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(c);
    toast(mode === 'keepRight' ? '向左裁剪：已保留播放头右侧，删掉左侧，时长 ' + c.dur.toFixed(3) + 's' : '向右裁剪：已保留播放头左侧，删掉右侧，时长 ' + c.dur.toFixed(3) + 's');
    return true;
  }
  const a = selectedAudioItem();
  if(a){
    if(tkLocked('aud')) return toast(tkLockName('aud'));
    const start = a.start, end = start + a.dur;
    if(t <= start + 1e-4 || t >= end - 1e-4) return toast('播放头不在选中音频段内部');
    pushUndo(mode === 'keepRight' ? '向左裁剪音频（保留右侧）' : '向右裁剪音频（保留左侧）');
    if(mode === 'keepRight'){
      const frames = Math.max(1, Math.round((end - t) * FPS)); const newDur = frames / FPS, removed = Math.max(0, a.dur - newDur);
      a.start = Math.round((start + removed) * FPS) / FPS; a.dur = Math.round(newDur * 1000) / 1000; a.inPoint = Math.round(((a.inPoint || 0) + removed) * 1000) / 1000;
    } else {
      const frames = Math.max(1, Math.round((t - start) * FPS)); a.dur = Math.round(frames / FPS * 1000) / 1000;
    }
    layout();
    if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(a.id);
    toast((mode === 'keepRight' ? '向左裁剪音频：保留右侧 ' : '向右裁剪音频：保留左侧 ') + a.dur.toFixed(3) + 's');
    return true;
  }
  toast('请先选中要裁剪的视频/音频片段');
  return false;
}
window.trimSelectedLeft = () => trimTargetAtPlayhead('keepRight'); // 向左裁剪=删左侧保留右侧
window.trimSelectedRight = () => trimTargetAtPlayhead('keepLeft');

function attachClipDrag(d, c, tkKey){
  // 片段里的缩略图默认是浏览器原生可拖图片：不关掉会触发原生 dragstart → pointercancel，拖拽只走 3px 就被取消
  d.draggable = false;
  d.querySelectorAll('img').forEach(im => { im.draggable = false; });
  d.addEventListener('dragstart', e => e.preventDefault());
  d.addEventListener('pointerdown', e => {
    if(e.button !== 0) return;
    if(tkLocked(tkKey)){ toast(tkLockName(tkKey)); return; } // 锁定轨不可拖
    if(c.disabled || tkHidden(tkKey)) return;
    const dr = d.getBoundingClientRect();
    const edge = e.clientX <= dr.left + 8 ? 'head' : e.clientX >= dr.right - 8 ? 'tail' : null; // U1 边框 6–8px 热区
    if(edge && e.clientX >= dr.left && e.clientX <= dr.right){ startClipTrim(c, tkKey, edge, e); return; }
    if(c.sel && tlSelectedRefs().length > 1){ startBatchClipDrag(c, tkKey, e); return; }
    const arr = tkKey === 'v2' ? S.clips2 : S.clips;
    const startX = e.clientX, orig = c.start;
    const snapBeforeDrag = tlSnapshot();
    let moved = false, alt = !!e.altKey, dx = 0, curNS = orig, snapLine = null;
    const onMove = ev => {
      dx = ev.clientX - startX;
      if(Math.abs(dx) > 3) moved = true;
      if(ev.altKey) alt = true;
      if(moved){
        let ns = Math.max(0, orig + dx / S.zoom);
        snapLine = null;
        if(window.TLPrefs && TLPrefs.autoSnap !== false){ const sn = computeSnapStart(c, ns); if(sn){ ns = sn.start; snapLine = sn.line; } } // T4 自动吸附：对齐片段边缘/播放头
        if(tkKey === 'v1' && window.TLPrefs && TLPrefs.magnetMain !== false) ns = Math.round(ns * 10) / 10; // T4 主轨磁吸：0.1s 磁格（松手 packMain 再收拢）
        curNS = Math.max(0, ns);
        if(snapLine != null) showTlSnapLine(snapLine); else hideTlSnapLine();
        d.style.transform = 'translateX(' + ((curNS - orig) * S.zoom) + 'px)';
        d.style.zIndex = 12; d.style.opacity = '.82'; d.style.cursor = 'grabbing';
        d.classList.toggle('drag-copy', alt);
        if(tkKey === 'v1'){ let st = 0; for(const x of arr){ if(x === c) continue; if(x.start < curNS) st += x.dur; } showTlGhostAt(d.parentElement, st, c.dur, '片段「' + (c.name || '片段') + '」'); }
        else showTlGhostAt(d.parentElement, curNS, c.dur, '片段「' + (c.name || '片段') + '」');
      }
    };
    const onUp = ev => {
      hideTlSnapLine();
      hideTlGhost();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if(ev && ev.altKey) alt = true;
      d.style.transform = ''; d.style.zIndex = ''; d.style.opacity = ''; d.style.cursor = '';
      d.classList.remove('drag-copy');
      if(!moved) return; // 没拖动 → 交给 onclick 走普通选中
      window._tlDragMoved = true;
      setTimeout(() => { window._tlDragMoved = false; }, 0);
      const ns = Math.max(0, Math.round(curNS * 10) / 10);
      if(alt){
        pushUndo('Alt+拖拽复制片段', snapBeforeDrag);
        const cp = Object.assign({}, c, { id: uid(), start: ns, versions: c.versions.slice(), tags: (c.tags || []).slice(), sel: true, disabled: false });
        arr.forEach(x => { x.sel = false; });
        arr.push(cp);
        if(arr === S.clips2) resolveNoOverlap(S.clips2.filter(x => x !== cp), cp);
        arr.sort((a, b) => a.start - b.start);
        layout();
        if(window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(cp);
        toast('Alt+拖拽：已复制一份到 ' + fmtDur(ns) + '（原片段留在原位未动）');
      } else {
        if(Math.abs(ns - orig) < 0.05) return;
        pushUndo('拖动片段', snapBeforeDrag);
        arr.forEach(x => { x.sel = false; });
        c.sel = true;
        c.start = ns;
        arr.sort((a, b) => a.start - b.start);
        const oldStart = orig, durBefore = c.dur;
        if(arr === S.clips2){ resolveNoOverlap(S.clips2.filter(x => x !== c), c); arr.sort((a, b) => a.start - b.start); } // 同轨不叠加：轨道2 撞上的顺延
        if(arr === S.clips) packMain(); // 主轨磁吸落定：先得到最终连续起点，再按实际位移联动字幕/标记
        const delta = Math.round((c.start - oldStart) * 1000) / 1000;
        let linkedNote = '';
        if(window.TLPrefs && TLPrefs.linkage !== false && Math.abs(delta) > 1e-4){ // T4 联动：段区间内的字幕/标记随视频段一起平移
          let nS = 0, nM = 0;
          if(TLPrefs.linkSubs !== false) S.subs.forEach(s => { if(s.start >= oldStart - 1e-6 && s.start < oldStart + durBefore - 1e-6){ s.start = Math.round((s.start + delta) * 1000) / 1000; nS++; } });
          if(TLPrefs.linkMarks !== false) (S.marks || []).forEach(m => { if(m.t >= oldStart - 1e-6 && m.t < oldStart + durBefore - 1e-6){ m.t = Math.round((m.t + delta) * 1000) / 1000; nM++; } });
          if(nS || nM) linkedNote = ' · 联动：字幕' + nS + '句/标记' + nM + '个跟着平移';
        }
        layout();
        if(window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(c);
        toast('片段已拖到 ' + fmtDur(c.start) + linkedNote);
      }
    };
    const onCancel = () => {
      hideTlSnapLine();
      hideTlGhost();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      d.style.transform = ''; d.style.zIndex = ''; d.style.opacity = ''; d.style.cursor = '';
      d.classList.remove('drag-copy');
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  });
}

/* D2③：闭合空隙——把该轨的片段按时间顺序逐个左移补齐前面的空缝（可单轨可批量）。有序数组按起点重排，衔接成 0 缝隙。 */
function shiftTrackGaps(key){
  const arr = key === 'v1' ? S.clips : key === 'v2' ? S.clips2 : key === 'aud' ? S.auds : key === 'sub' ? S.subs : null;
  if(!arr) return 0;
  arr.sort((a, b) => a.start - b.start);
  let cursor = 0, moved = 0;
  arr.forEach(c => {
    if(c.start > cursor + 0.001){ c.start = Math.round(cursor * 1000) / 1000; moved++; }
    cursor = Math.max(cursor, c.start + c.dur);
  });
  return moved;
}
function closeGaps(key){
  if(!key || key === 'all'){
    const locked = TK_KEYS.filter(k => tkLocked(k));
    let moved = 0;
    const snapBefore = tlSnapshot();
    TK_KEYS.forEach(k => { if(!tkLocked(k)) moved += shiftTrackGaps(k); });
    if(moved) pushUndo('闭合全部轨道空隙', snapBefore);
    layout();
    toast(moved ? ('已闭合全部轨道空隙：共左移 ' + moved + ' 段' + (locked.length ? '（锁定的轨跳过）' : '')) : '当前没有需要闭合的空隙');
    return moved;
  }
  if(tkLocked(key)){ toast(tkLockName(key)); return 0; }
  const snapBefore = tlSnapshot();
  const n = shiftTrackGaps(key);
  if(n) pushUndo('闭合空隙（' + TK_LABELS[key] + '）', snapBefore);
  layout();
  toast(n ? ('已闭合「' + TK_LABELS[key] + '」的空隙：' + n + ' 段左移补齐') : ('「' + TK_LABELS[key] + '」没有需要闭合的空隙'));
  return n;
}

/* ---------- 轨道拖放：落点预览幽灵块 + 同轨不叠加 + 视频插入 + 音频新轨 ---------- */
let _tlDragAsset = null;
function tlGhostEl(){
  let g = $('tlDropGhost');
  if(!g){ g = document.createElement('div'); g.id = 'tlDropGhost'; g.className = 'tl-drop-ghost'; const cv = $('tlCanvas'); if(cv) cv.appendChild(g); }
  return g;
}
function hideTlGhost(){ const g = $('tlDropGhost'); if(g) g.remove(); }
function clearTlRipplePreview(){ document.querySelectorAll('#vTrack .clip[data-id]').forEach(d => { d.style.transform = ''; d.style.zIndex = ''; }); }
function showTlRipplePreview(t, dur){
  clearTlRipplePreview();
  let idx = S.clips.length;
  for(let i = 0; i < S.clips.length; i++){ if(S.clips[i].start + S.clips[i].dur / 2 > t){ idx = i; break; } }
  const shift = dur * S.zoom;
  for(let i = idx; i < S.clips.length; i++){
    const d = document.querySelector('#vTrack .clip[data-id="' + S.clips[i].id + '"]');
    if(d) d.style.transform = 'translateX(' + shift + 'px)';
  }
}
function showTlGhostAt(laneEl, start, dur, label, cls){
  const cv = $('tlCanvas'); if(!cv) return;
  const g = tlGhostEl(); g.className = 'tl-drop-ghost' + (cls ? ' ' + cls : '');
  g.style.left = Math.max(0, Math.round(start * S.zoom)) + 'px';
  g.style.width = Math.max(22, Math.round(dur * S.zoom - 2)) + 'px';
  g.style.top = Math.round(laneEl ? laneEl.offsetTop : 0) + 'px';
  g.style.height = Math.max(18, Math.round((laneEl ? laneEl.offsetHeight : 32) - 2)) + 'px';
  g.textContent = label || '';
}
function tlTrackBottom(){
  const cv = $('tlCanvas'); let b = 0;
  if(!cv) return 0;
  for(const el of cv.children){
    if(!el || !el.className || typeof el.className !== 'string') continue;
    if(/tl-(ruler|vtrack|vtrack2|atrack|strack)/.test(el.className) && el.style.display !== 'none') b = Math.max(b, el.offsetTop + el.offsetHeight);
  }
  return b;
}
function showNewLaneGhost(start, dur, label){
  const cv = $('tlCanvas'); if(!cv) return;
  const g = tlGhostEl(); g.className = 'tl-drop-ghost aud newlane';
  const AH = Math.max(24, parseInt((getComputedStyle(document.documentElement).getPropertyValue('--atrackH') || '48'), 10) || 48);
  g.style.left = Math.max(0, Math.round(start * S.zoom)) + 'px';
  g.style.width = Math.max(22, Math.round(dur * S.zoom - 2)) + 'px';
  g.style.top = Math.round(tlTrackBottom()) + 'px';
  g.style.height = (AH - 2) + 'px';
  g.textContent = label || '';
}
function assetDurForDrop(a){
  if(a.kind === 'aud') return (Number.isFinite(a.dur) && a.dur > 0) ? Math.round(a.dur * 100) / 100 : 6;
  if(a.kind === 'vid') return (Number.isFinite(a.dur) && a.dur > 0) ? Math.round(a.dur * 100) / 100 : 10;
  return a.kind === 'img' ? 2 : 10;
}
function mainInsertStart(t){
  let s = 0;
  for(const c of S.clips){ if(c.start + c.dur / 2 < t) s += c.dur; else break; }
  return Math.round(s * 1000) / 1000;
}
function dropAssetAt(a, lane, t){
  const kind = a.kind || 'vid';
  if(kind === 'aud'){
    let laneNo, key;
    if(lane && lane.kind === 'aud'){ laneNo = lane.lane; key = audKeyOf(laneNo); if(tkLocked(key)) return toast(tkLockName(key)); if(tkHidden(key)) return; }
    else if(!lane){ laneNo = audLaneMax() + 1; key = audKeyOf(laneNo); }
    else { laneNo = 0; key = 'aud'; if(tkLocked(key)) return toast(tkLockName(key)); if(tkHidden(key)) return; } // 非音频轨/视频轨上拖音频→音频轨1
    pushUndo('拖入音频素材：' + a.name);
    [S.clips, S.clips2].forEach(x => x.forEach(c => c.sel = false));
    S.auds.forEach(x => x.sel = false);
    const dur = assetDurForDrop(a);
    const item = { id: uid(), start: Math.max(0, t), dur, seedn: uid() * 7919, name: a.name, url: a.url, srcId: a.id, sel: true, lane: laneNo };
    resolveNoOverlap(S.auds.filter(x => audLaneOf(x) === laneNo), item);
    S.auds.push(item);
    if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(item.id);
    layout();
    toast(laneNo > 0 ? ('音频素材「' + a.name + '」已落到 音频轨 ' + (laneNo + 1) + '（后面的音频自动顺延，不重叠）') : ('音频素材「' + a.name + '」已落音频轨（同轨不叠加，撞上的自动顺延）'));
    return;
  }
  // 视频/图片
  const arr = (lane && lane.kind === 'v2') ? S.clips2 : S.clips;
  const key = arr === S.clips2 ? 'v2' : 'v1';
  if(tkLocked(key)) return toast(tkLockName(key));
  if(tkHidden(key)) return;
  pushUndo('落轨素材：' + a.name);
  [S.clips, S.clips2].forEach(x => x.forEach(c => c.sel = false));
  const dur = assetDurForDrop(a);
  const item = { id: uid(), start: Math.max(0, t), dur, versions: [a.url], cur: 0, gen: true, join: 39, tags: [], name: a.name, srcId: a.id, mediaKind: a.kind, sel: true };
  if(arr === S.clips){
    // 视频/图片落主轨：按落点插入 —— 后面的片段整体右移让位（不覆盖、不重叠），落末尾=追加
    let idx = S.clips.length;
    for(let i = 0; i < S.clips.length; i++){ const c = S.clips[i]; if(c.start + c.dur / 2 > t){ idx = i; break; } }
    S.clips.splice(idx, 0, item);
    let cur = 0; S.clips.forEach(c => { c.start = Math.round(cur * 1000) / 1000; cur += c.dur; });
    layout();
    toast('素材「' + a.name + '」已插入主轨第 ' + (S.clips.indexOf(item) + 1) + ' 段（后面的片段自动顺延）');
  } else {
    // 轨道2：插入并把撞上的片段顺延
    resolveNoOverlap(S.clips2, item);
    S.clips2.push(item);
    S.createV2 = false;
    layout();
    toast('素材「' + a.name + '」已落轨道 2（同轨不叠加，撞上的自动顺延）');
  }
}
function tlDropHandlers(){
  const cv = $('tlCanvas'); if(!cv || cv._dropWired) return; cv._dropWired = true;
  document.addEventListener('dragstart', e => {
    try{ const raw = e.dataTransfer && e.dataTransfer.getData('application/x-tela-asset'); _tlDragAsset = raw ? JSON.parse(raw) : null; }catch{ _tlDragAsset = null; }
  });
  document.addEventListener('dragend', () => { _tlDragAsset = null; hideTlGhost(); });
  const laneAt = target => {
    if(!target || !target.closest) return null;
    const at = target.closest('.tl-atrack'); if(at) return { kind: 'aud', el: at, lane: Number(at.dataset.lane || 0) };
    const vt = target.closest('.tl-vtrack'); if(vt) return { kind: 'v1', el: vt };
    const vt2 = target.closest('.tl-vtrack2'); if(vt2) return { kind: 'v2', el: vt2 };
    return null;
  };
  const timeAt = e => { const rc = cv.getBoundingClientRect(); return Math.max(0, (e.clientX - rc.left) / S.zoom); };
  const preview = e => {
    const a = _tlDragAsset; if(!a) return;
    clearTlRipplePreview();
    const kind = a.kind || 'vid';
    const lane = laneAt(e.target);
    const t = timeAt(e);
    if(kind === 'aud'){
      const dur = assetDurForDrop(a);
      if(lane && lane.kind === 'aud'){
        showTlGhostAt(lane.el, t, dur, '音频「' + (a.name || '') + '」', 'aud');
      } else if(lane){
        const tgtEl = e.target.closest && e.target.closest('.clip');
        if(tgtEl){ hideTlGhost(); return; } // 拖到片段上（占位符=音频驱动）不显示轨道幽灵
        showTlGhostAt($('aTrack'), t, dur, '音频「' + (a.name || '') + '」', 'aud');
      } else {
        showNewLaneGhost(t, dur, '＋ 新建音频轨 ' + (audLaneMax() + 2) + ' ｜ 松开把音频放这里');
      }
    } else if(lane && (lane.kind === 'v1' || lane.kind === 'v2')){
      const dur = assetDurForDrop(a);
      // 拖到空视频占位符上：视频素材按「占位符之后插入」预览（占位符本身当作一段真实视频）
      const tgtEl = e.target.closest && e.target.closest('.clip');
      const tgtClip = tgtEl ? S.clips.concat(S.clips2).find(x => String(x.id) === tgtEl.dataset.id) : null;
      const effT = (lane.kind === 'v1' && tgtClip && tgtClip.ph) ? (tgtClip.start + tgtClip.dur - 0.001) : t;
      const start = lane.kind === 'v1' ? mainInsertStart(effT) : effT;
      showTlGhostAt(lane.el, start, dur, (kind === 'img' ? '图片' : '视频') + '「' + (a.name || '') + '」');
      if(lane.kind === 'v1') showTlRipplePreview(effT, dur); // 后面的片段实时右移让位，所见即所得
    } else {
      hideTlGhost();
      clearTlRipplePreview();
    }
  };
  cv.addEventListener('dragover', e => {
    const types = [...((e.dataTransfer && e.dataTransfer.types) || [])];
    if(types.indexOf('application/x-tela-asset') < 0) return;
    e.preventDefault();
    if(e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    preview(e);
  });
  cv.addEventListener('dragleave', e => { if(!cv.contains(e.relatedTarget)){ hideTlGhost(); clearTlRipplePreview(); } });
  cv.addEventListener('drop', e => {
    let raw = ''; try{ raw = e.dataTransfer.getData('application/x-tela-asset'); }catch{ }
    let a = null; try{ a = raw ? JSON.parse(raw) : _tlDragAsset; }catch{ a = _tlDragAsset; }
    _tlDragAsset = null; hideTlGhost();
    clearTlRipplePreview();
    if(!a) return;
    e.preventDefault(); e.stopPropagation();
    const lane = laneAt(e.target);
    const t = timeAt(e);
    const tgtEl = e.target.closest && e.target.closest('.clip');
    const tgt = tgtEl ? S.clips.concat(S.clips2).find(x => String(x.id) === tgtEl.dataset.id) : null;
    // U3：只有「音频素材 → 空视频占位符」才走驱动绑定；视频/图片落到占位符上按视频段插入其后
    if(tgt && tgt.ph && a.kind === 'aud'){ return bindDriveAudio(tgt, a); }
    if(tgt && tgt.ph && a.kind !== 'aud'){ return dropAssetAt(a, lane, tgt.start + tgt.dur - 0.001); }
    if(tgt && a.kind === 'aud') return toast('请拖到空视频素材占位符上');
    // 兼容无坐标的合成 drop（旧测试 / 程序化投放）：按老逻辑追加到该轨末尾，不做落点插入
    if(!e.clientX && !e.clientY){
      if(lane && lane.kind === 'aud') addFromAsset(a, a.kind === 'aud' ? S.auds : S.clips);
      else addFromAsset(a, lane && lane.kind === 'v2' ? S.clips2 : (a.kind === 'aud' ? S.auds : S.clips));
      return;
    }
    dropAssetAt(a, lane, t);
  });
}
function addFromAsset(a, arr){
  if(arr === S.clips && tkLocked('v1')) return toast(tkLockName('v1'));
  if(arr === S.clips2 && tkLocked('v2')) return toast(tkLockName('v2'));
  if(a.kind === 'aud'){
    if(tkLocked('aud')) return toast(tkLockName('aud'));
    pushUndo('拖入音频素材：' + a.name);
    [S.clips, S.clips2].forEach(x => x.forEach(c => c.sel = false));
    S.auds.forEach(x => x.sel = false);
    const adur = (Number.isFinite(a.dur) && a.dur > 0) ? Math.round(a.dur * 100) / 100 : 6; // M1：真实音频用真实时长（没有才退回 6s）
    S.auds.push({ id: uid(), start: S.playT, dur: adur, seedn: uid() * 7919, name: a.name, url: a.url, srcId: a.id, sel: true });
    if(window.ClipKit && window.ClipKit.onAudSelect) window.ClipKit.onAudSelect(S.auds[S.auds.length - 1].id); // 选中+切音频参数面（T2）
    layout(); // T1①：音频轨空→有自动出现；T2 同步右面板
    toast('音频素材「' + a.name + '」已落音频轨（跟素材走）');
    return;
  }
  pushUndo('落轨素材：' + a.name);
  [S.clips, S.clips2].forEach(x => x.forEach(c => c.sel = false));
  const start = arr.length ? Math.max.apply(null, arr.map(c => c.start + c.dur)) : 0;
  // T8：视频落段用素材真实时长；图片放主轨/轨道2 一律固定 2 秒（24fps = 48 帧）；未知/占位符不算真实素材仍退回 10s
  const vdur = (a.kind === 'vid' && Number.isFinite(a.dur) && a.dur > 0) ? Math.round(a.dur * 100) / 100 : (a.kind === 'img' ? 2 : 10);
  arr.push({ id: uid(), start, dur: vdur, versions: [a.url], cur: 0, gen: true, join: 39, tags: [], name: a.name, srcId: a.id, mediaKind: a.kind, sel: true });
  if(arr === S.clips2) S.createV2 = false; // 已落段，临时“新建轨道2”标记交还给数据本身（清空后自动消失）
  layout();
  toast('素材「' + a.name + '」已落' + (arr === S.clips ? '主轨' : '轨道 2'));
}
/* ================= U3：空视频素材占位符 + 音频驱动素材 =================
   占位符：主轨上 5.00s（120帧）虚线块（c.ph），可选中/拖动/裁剪/分割/删除/做首尾帧宿主，不绑定真实媒体。
   音频驱动：把音频素材绑定到占位符（拖音频卡到占位符 或 顶行按钮选音频）→ 占位符下画真实/示意波形、
   时长按音频帧对齐重算（后续段 packMain 顺延）；之后支持任何方式裁剪/分割/撤销/保存。 */
function bindDriveAudio(c, a){
  if(!c) return toast('请拖到空视频素材占位符上');
  if(!c.ph) return toast('请拖到空视频素材占位符上'); // 音频驱动只对空占位符，真视频段/图片段不接
  if(a && a.kind && a.kind !== 'aud') return toast('请拖到空视频素材占位符上'); // 非音频不能当驱动（提示语按用户指定）
  const key = trackKeyOf(c); if(tkLocked(key)) return toast(tkLockName(key));
  if(tkHidden(key)) return;
  pushUndo(c.driveAudio ? '更换音频驱动素材' : '绑定音频驱动素材');
  const adur = (Number.isFinite(a.dur) && a.dur > 0) ? a.dur : 6;
  c.driveAudio = { url: a.url, name: a.name, dur: adur, srcId: a.id, subtype: a.subtype || null };
  c.dur = Math.max(2 / FPS, Math.round(adur * FPS) / FPS); // 空素材时间按音频站位帧数
  c.name = c.name || '空视频素材';
  [S.clips, S.clips2].forEach(x => x.forEach(z => { z.sel = (z === c); }));
  S.auds.forEach(x => x.sel = false); S.subs.forEach(x => x.sel = false);
  layout();
  toast('已绑定音频驱动素材「' + a.name + '」· 占位时长按音频取整 ' + c.dur.toFixed(2) + 's（' + Math.round(c.dur * FPS) + ' 帧），波形显示在占位符下，可继续裁剪/分割');
}
window.bindDriveAudio = bindDriveAudio;
/* 顶行「添加音频驱动素材」按钮：JS 动态插入（不改共享 index.html）；未选中空占位符 → 按用户原话提示 */
function onDriveAudBtn(e){
  if(e && e.stopPropagation) e.stopPropagation();
  const c = selectedClip();
  if(!c || !c.ph){ toast('请点击 + 号添加空视频占位符并选中'); return; }
  const items = S.all.filter(x => x.kind === 'aud');
  if(!items.length) return toast('素材库里还没有音频素材（音乐/语音）');
  closeSlotMenu(); closeTlPop();
  const anchor = $('btnDriveAud') || $('btnSlotAdd');
  const r = anchor.getBoundingClientRect();
  const m = document.createElement('div');
  m.className = 'slot-menu';
  m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 280)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  m.innerHTML = '<div class="slot-menu-hd">选择音频驱动素材（绑定到选中的空视频占位符）</div>';
  items.slice(0, 14).forEach(a => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.name + (Number.isFinite(a.dur) ? ' · ' + Number(a.dur).toFixed(1) + 's' : '') + (c.driveAudio && c.driveAudio.srcId === a.id ? '（当前）' : '');
    b.onclick = ev => { ev.stopPropagation(); closeSlotMenu(); bindDriveAudio(c, a); };
    m.appendChild(b);
  });
  document.body.appendChild(m); _slotMenuEl = m;
}
function ensureDriveAudBtn(){
  if($('btnDriveAud')) return $('btnDriveAud');
  const anchor = $('btnSlotAdd'); if(!anchor || !anchor.parentElement) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'tb-ic'; b.id = 'btnDriveAud';
  b.title = '添加音频驱动素材：给选中的空视频素材占位符绑定音频（波形画在占位符下、时长按音频帧对齐）。未选中占位符时先点「＋」添加并选中';
  b.innerHTML = '🎵↓'; // ♫↓
  b.onclick = onDriveAudBtn;
  anchor.insertAdjacentElement('afterend', b);
  return b;
}
ensureDriveAudBtn();
if($('toolAdd')) $('toolAdd').title = '添加空视频素材占位符（5 秒）：在主轨末尾追加一段 5.00s（120 帧）虚线占位段';
tlDropHandlers();

/* T1①：轨道2 的明确创建入口——顶部「2」按钮 / 时间轴空白右键「新建轨道2」。空轨消失后靠它再现空轨槽投放素材。 */
function openTrack2(){
  if(tkLocked('v2')) return toast(tkLockName('v2'));
  if(S.clips2.length){ toast('轨道 2 已有素材 · 直接把媒体架素材拖到轨道 2 的空轨槽落段'); return; }
  S.createV2 = true;
  layout();
  toast('已新建轨道 2：把媒体架的视频 / 图片拖到主轨下方的空轨槽落段（拖入后即保留）');
}
window.openTrack2 = openTrack2;
if($('tk2')) $('tk2').onclick = () => {
  if(S.clips2.length){ toast('轨道 2：把媒体架素材拖到轨道 2 空轨槽即可落段'); return; }
  openTrack2();
};

/* ================= T10：主轨首/尾帧图片占位符（不占帧、不计时长；挂主轨 clip.headSlot/tailSlot） ================= */
const GEN_MODE_LABEL = { first_frame: '首帧图生视频', last_frame: '尾帧图生视频', first_last_frame: '首尾帧生视频', text2video: '文生视频 / 多参生视频（由片段库决定）' };
function genModeLabel(m){ return GEN_MODE_LABEL[m] || String(m || '文生视频 / 多参生视频'); }
/* 模式派生：占位符存在与否决定 首帧/尾帧/首尾帧；都没有时读片段库给出的 c.libMode / c.sourceMode，缺省 text2video。
   占位符存在但图片还没放也成立（先有模式，图片运行时可截帧或手动拖入）。 */
function getClipGenMode(c){
  if(!c) return 'text2video';
  const h = !!c.headSlot, t = !!c.tailSlot;
  if(h && t) return 'first_last_frame';
  if(h) return 'first_frame';
  if(t) return 'last_frame';
  return c.libMode || c.sourceMode || 'text2video'; // 扩展点：片段库以后塞 libMode/sourceMode 即自动生效
}
window.getClipGenMode = getClipGenMode;
function isVideoClip(c){
  if(!c || !c.gen || !c.versions || !c.versions.length) return false;
  return c.mediaKind === 'vid' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(c.versions[c.cur] || ''));
}
let _slotMenuEl = null, _slotHoverEl = null, _slotHoverXY = { x: 0, y: 0 };
function closeSlotMenu(){ if(_slotMenuEl){ _slotMenuEl.remove(); _slotMenuEl = null; } }
function hideSlotHover(){ if(_slotHoverEl){ _slotHoverEl.style.display = 'none'; _slotHoverEl.innerHTML = ''; } }
function ensureSlotHover(){
  if(_slotHoverEl) return _slotHoverEl;
  _slotHoverEl = document.createElement('div');
  _slotHoverEl.id = 'slotHover'; _slotHoverEl.className = 'slot-hover'; _slotHoverEl.style.display = 'none';
  document.body.appendChild(_slotHoverEl);
  return _slotHoverEl;
}
function moveSlotHover(x, y){
  _slotHoverXY = { x, y };
  if(!_slotHoverEl || _slotHoverEl.style.display === 'none') return;
  const w = _slotHoverEl.offsetWidth, h = _slotHoverEl.offsetHeight;
  const left = Math.max(4, Math.min(x + 12, window.innerWidth - w - 6));
  const top = Math.max(4, y - h - 16); // T10：总是在鼠标上方（不遮住指针/占位符）
  _slotHoverEl.style.left = left + 'px'; _slotHoverEl.style.top = top + 'px';
}
function showSlotHover(slot, c, side, x, y){
  const b = ensureSlotHover();
  const which = side === 'head' ? '首帧' : '尾帧';
  if(slot.img){
    b.innerHTML = '<img src="' + esc(slot.img) + '" alt=""><div class="slot-hover-tip">' + which + '占位符 · ' + (slot.source === 'captured' ? '自动截取的前段末帧' : '手动拖入的图片') + ' · ' + genModeLabel(getClipGenMode(c)) + '</div>';
    const im = b.querySelector('img');
    if(im) im.addEventListener('load', () => moveSlotHover(_slotHoverXY.x, _slotHoverXY.y)); // 等图片解码完按真实高度重新上移，保证气泡在鼠标上方
  } else {
    b.innerHTML = '<div class="slot-hover-empty"><b>' + which + '图片占位符 · 空</b><br><span>拖入图片素材到这里，或点「运行」自动截取前段视频末帧</span><br><span>当前模式：' + genModeLabel(getClipGenMode(c)) + '</span></div>';
  }
  b.style.display = 'block';
  moveSlotHover(x, y);
}
function syncGenModes(){ (S.clips || []).forEach(c => { c.genMode = getClipGenMode(c); }); }
function setSlotImage(c, side, url, source){
  const key = side === 'head' ? 'headSlot' : 'tailSlot';
  const slot = c[key]; if(!slot) return false;
  slot.img = url; slot.source = source || 'manual'; slot.updatedAt = Date.now();
  c.genMode = getClipGenMode(c);
  if(c.genParams && c.genParams.request) c.genParams.request[side === 'head' ? 'firstFrame' : 'lastFrame'] = url || '';
  renderClips(); updateInfo();
  if(window.updateGenChip) window.updateGenChip();
  return true;
}
function addSlotToSelected(side){
  const c = selectedClip();
  if(!c || S.clips.indexOf(c) < 0){ toast('请先选中主轨上的一段视频片段，再添加首/尾帧图片占位符'); return false; }
  const key = side === 'head' ? 'headSlot' : 'tailSlot';
  if(c[key]){ toast('该片段' + (side === 'head' ? '前面' : '后面') + '已经有一个' + (side === 'head' ? '首帧' : '尾帧') + '占位符，不重复叠加'); return false; }
  c[key] = { img: null, source: null };
  c.genMode = getClipGenMode(c);
  renderClips(); updateInfo();
  toast('已添加' + (side === 'head' ? '首帧' : '尾帧') + '图片占位符（不占帧）· 拖图片素材到徽章上，或点「运行」自动截取前段末帧');
  return true;
}
function openSlotMenu(){
  closeSlotMenu(); if(typeof closeMenu === 'function') closeMenu(); // closeMenu 在 clipkit IIFE 内，有则关
  const anchor = $('btnSlotAdd'); if(!anchor) return;
  const r = anchor.getBoundingClientRect();
  const c = selectedClip(); const hasMain = !!(c && S.clips.indexOf(c) >= 0);
  const m = document.createElement('div');
  m.className = 'slot-menu';
  m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 250)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  m.innerHTML = '<div class="slot-menu-hd">首/尾帧图片占位符 · 给当前主轨片段添加</div>'
    + '<button type="button" data-side="head" title="在片段前面加 首帧图片占位符（不占帧；视频取前一段末帧）">⬅ 在片段前加 首帧占位符' + (hasMain && c.headSlot ? '（已有）' : '') + '</button>'
    + '<button type="button" data-side="tail" title="在片段后面加 尾帧图片占位符（不占帧；视频取本段末帧）">➡ 在片段后加 尾帧占位符' + (hasMain && c.tailSlot ? '（已有）' : '') + '</button>'
    + '<div class="slot-menu-note">' + (hasMain ? '占位符不占帧、不计总时长；仅有占位存在就改变生成模式' : '先在时间轴主轨上点选一个片段') + '</div>';
  m.querySelectorAll('button').forEach(b => {
    b.onclick = ev => { ev.stopPropagation(); const side = b.dataset.side; closeSlotMenu(); addSlotToSelected(side); };
  });
  document.body.appendChild(m); _slotMenuEl = m;
}
function appendSlotBadge(v, c, side){
  const slot = side === 'head' ? c.headSlot : c.tailSlot; if(!slot) return;
  const el = document.createElement('span');
  el.className = 'clip-slot ' + side + (slot.img ? ' has-img' : ' is-empty');
  el.dataset.slotSide = side; el.dataset.clipId = c.id;
  el.title = (side === 'head' ? '首帧' : '尾帧') + '图片占位符 · ' + (slot.img ? (slot.source === 'captured' ? '自动截取（前段视频末帧）' : '手动图片') : '空占位符（拖入图片素材或点运行自动截取前段末帧）') + ' · 占用 0 帧 · 模式：' + genModeLabel(getClipGenMode(c));
  el.innerHTML = slot.img ? '<img src="' + esc(slot.img) + '" alt="">' : (side === 'head' ? '首' : '尾');
  const baseX = side === 'head' ? c.start * S.zoom - 8 : (c.start + c.dur) * S.zoom - 9;
  const maxL = Math.max(0, ((S.total * S.zoom) || 0) - 17);
  el.style.left = Math.max(0, Math.min(maxL, baseX)) + 'px';
  el.addEventListener('pointerenter', e => showSlotHover(slot, c, side, e.clientX, e.clientY));
  el.addEventListener('pointermove', e => moveSlotHover(e.clientX, e.clientY));
  el.addEventListener('pointerleave', hideSlotHover);
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('click', e => e.stopPropagation());
  el.addEventListener('dragstart', e => e.preventDefault());
  el.addEventListener('dragover', e => {
    if(e.dataTransfer && [...(e.dataTransfer.types || [])].indexOf('application/x-tela-asset') >= 0){ e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; el.classList.add('drop-hot'); }
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop-hot'));
  el.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); el.classList.remove('drop-hot');
    let raw = ''; try { raw = e.dataTransfer.getData('application/x-tela-asset'); } catch { }
    if(!raw) return;
    let a = null; try { a = JSON.parse(raw); } catch { return; }
    if(a.kind !== 'img'){ toast('首/尾帧占位符只能放图片素材（视频、音频不能当首尾帧）'); return; }
    setSlotImage(c, side, a.url, 'manual');
    hideSlotHover();
    toast((side === 'head' ? '首帧' : '尾帧') + '占位符已设为「' + a.name + '」· 模式：' + genModeLabel(getClipGenMode(c)));
  });
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); delete c[side === 'head' ? 'headSlot' : 'tailSlot']; delete c.genMode; if(c.genParams && c.genParams.request) c.genParams.request[side === 'head' ? 'firstFrame' : 'lastFrame'] = ''; renderClips(); updateInfo(); if(window.updateGenChip) window.updateGenChip(); hideSlotHover(); toast('已移除' + (side === 'head' ? '首帧' : '尾帧') + '图片占位符（不再影响生成模式）'); });
  v.appendChild(el);
}
if($('btnSlotAdd')) $('btnSlotAdd').onclick = e => { e.stopPropagation(); if(_slotMenuEl) closeSlotMenu(); else openSlotMenu(); };
document.addEventListener('click', e => { if(_slotMenuEl && !_slotMenuEl.contains(e.target) && e.target !== $('btnSlotAdd')) closeSlotMenu(); });

/* 从视频片段截取「最后一帧」→ JPEG dataURL。HTTP 同源可直接 toDataURL；file:// 若 canvas 被污染会抛错，如实记录失败不伪造。
   仅运行前调用，只填写空占位符；已有手动图片绝不覆盖。 */
function captureClipLastFrame(c){
  return new Promise((resolve, reject) => {
    if(!isVideoClip(c)) return reject(new Error('不是视频素材'));
    const src = c.versions[c.cur];
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    let done = false;
    const cleanup = () => { clearTimeout(timer); try { v.pause(); } catch { } try { v.removeAttribute('src'); v.load(); } catch { } try { v.remove(); } catch { } };
    const fail = err => { if(done) return; done = true; cleanup(); reject(err instanceof Error ? err : new Error(String(err))); };
    const timer = setTimeout(() => fail(new Error('截帧超时')), 9000);
    v.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : (Number(c.dur) || 0.1);
      const target = Math.max(0, Math.min(dur - 1 / FPS, Math.max(0, dur - 0.04)));
      try { v.currentTime = target; } catch (e) { fail(e); }
    });
    v.addEventListener('seeked', () => {
      if(done) return;
      try {
        const w = v.videoWidth || 512, h = v.videoHeight || 320;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(v, 0, 0, w, h);
        const data = cv.toDataURL('image/jpeg', 0.82); // 被污染时这里抛 SecurityError → 交给 fail
        done = true; cleanup(); resolve(data);
      } catch (e) { fail(e); }
    });
    v.addEventListener('error', () => fail(new Error('视频加载失败')));
    v.src = src;
    document.body.appendChild(v);
    try { v.load(); } catch { }
  });
}
async function fillEmptySlotsByRun(){
  const res = { captured: 0, blank: 0, failed: 0, details: [] };
  if(!S.clips || !S.clips.length) return res;
  packMain();
  const sorted = [...S.clips].sort((a, b) => a.start - b.start);
  for(let i = 0; i < sorted.length; i++){
    const c = sorted[i];
    for(const side of ['head', 'tail']){
      const key = side === 'head' ? 'headSlot' : 'tailSlot';
      const slot = c[key]; if(!slot || slot.img) continue; // 无占位符/已有图（手动或已截）一律不碰
      const ref = side === 'tail' ? c : (i > 0 ? sorted[i - 1] : null); // 尾帧取本段；首帧取主轨紧挨着的前一段
      if(!ref || !isVideoClip(ref)){ res.blank++; res.details.push({ clipId: c.id, side, reason: side === 'head' && !ref ? '首片段前没有前一段视频' : '前面不是视频素材' }); continue; }
      try {
        const data = await captureClipLastFrame(ref);
        slot.img = data; slot.source = 'captured'; slot.capturedFrom = ref.id; slot.updatedAt = Date.now();
        res.captured++; res.details.push({ clipId: c.id, side, from: ref.id, ok: true });
      } catch (e) {
        res.failed++; res.details.push({ clipId: c.id, side, reason: String((e && e.message) || e) });
      }
    }
  }
  if(res.captured){ syncGenModes(); renderClips(); updateInfo(); }
  return res;
}
/* ================= U2b：定格 / 倒放 / 镜像 / 裁剪弹层 / 升格（慢动作倍率） =================
   边界如实：全部在「时间轴数据 + 预览层」真实生效；导出成片链路仍是演示（run.js 本地假进度），未接 AI 后端。
   倒放预览=逐帧反向取帧（HTML5 视频不支持负 playbackRate，播放中按帧 seek）；升格=倍率慢放（非真实插帧）。 */
function clipSourceTime(c, local){
  const sp = clipSpeed(c), inP = Number(c && c.inPoint) || 0;
  const l = Math.max(0, Math.min(Number(c && c.dur) || 0, local));
  return c && c.reversed ? inP + (c.dur - l) * sp : inP + l * sp;
}
/* ===== W2b 返修①：音频页参数真实作用到预览播放 =====
   音量 = media.volume；淡入/淡出 = 按播放头在本段内的位置做增益包络；立体声平衡 = WebAudio StereoPanner（懒接线，
   仅当已点 ▶ 播放解除静音且平衡≠0 时才接；接不上如实退回：音量/淡入淡出仍生效，平衡只存参数）。
   边界如实：响度统一 / 声道分离 / 人声美化 / 变调 需后端音频重算，这里只存片段参数。 */
const _pvAudio = new WeakMap();
let _pvAudioCtx = null, _pvAudioFailed = false;
function clipAudioGainAt(c, local){
  const a = ((c && c.genParams) || {}).audio || {};
  let g = a.vol != null ? Math.max(0, Math.min(2, Number(a.vol) / 100)) : 1;
  const fi = Math.max(0, Number(a.fi) || 0), fo = Math.max(0, Number(a.fo) || 0), dur = Number(c && c.dur) || 0;
  if(fi > 0 && local < fi) g *= local / fi;
  if(fo > 0 && dur - local < fo) g *= Math.max(0, (dur - local) / fo);
  return Math.max(0, Math.min(2, g));
}
function applyClipAudioFx(el, c, local){
  if(!el || !c || el.tagName !== 'VIDEO') return;
  const g = c.genParams || {}, a = g.audio || {};
  const noSound = g.sound === false;
  const vol = a.vol != null ? Number(a.vol) : 100;
  /* 浏览器自动播放策略：无用户手势时预览保持静音；点过 ▶ 播放（S.playing 为真）后才真正出声 */
  const audible = !noSound && vol > 0 && !!S.playing;
  try { el.muted = !audible; } catch { }
  try { el.volume = Math.max(0, Math.min(1, clipAudioGainAt(c, local))); } catch { }
  const pan = audible ? Math.max(-1, Math.min(1, (Number(a.pan) || 0) / 100)) : 0;
  if(!audible || _pvAudioFailed) return;
  try {
    let node = _pvAudio.get(el);
    if(!node && pan !== 0){
      if(!_pvAudioCtx) _pvAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if(_pvAudioCtx.state === 'suspended' && _pvAudioCtx.resume) _pvAudioCtx.resume();
      const src = _pvAudioCtx.createMediaElementSource(el);
      const panner = _pvAudioCtx.createStereoPanner();
      src.connect(panner); panner.connect(_pvAudioCtx.destination);
      node = { src: src, pan: panner };
      _pvAudio.set(el, node);
    }
    if(node && node.pan) node.pan.pan.value = pan;
  } catch (e) { _pvAudioFailed = true; }
}
window.applyClipAudioFx = applyClipAudioFx; window.clipAudioGainAt = clipAudioGainAt;
function applyMediaTransform(el, c){
  if(!el || !c) return;
  const mir = c.mirrored ? ' scaleX(-1)' : '';
  const crop = c.crop;
  const g = c.genParams || {};
  const pic = g.pic || {}, ad = g.adjust || {};
  const scalePct = Math.max(20, Math.min(300, Number(pic.scale) || 100)) / 100;
  const keepRatio = pic.keepRatio !== false; // 返修②：等比缩放真起作用——勾选=等比，取消=只横向拉伸（不再锁定宽高比）
  const bodyK = 1 + Math.max(0, Math.min(100, Number(pic.body) || 0)) / 100 * 0.05; // 返修⑦：美体=纵向轻微比例近似（AI 重绘级需后端，界面已如实标注）
  const scaleTxt = (s) => (keepRatio ? 'scale(' + s + ')' : 'scale(' + s + ', 1)') + (bodyK !== 1 ? ' scaleY(' + bodyK.toFixed(3) + ')' : '');
  const zoomTxt = (s) => (s !== 1 || bodyK !== 1) ? ' ' + scaleTxt(s) : '';
  const transOverlay = transitionStyleAt(c);
  if(!crop || !crop.ratio || crop.ratio === 'free'){
    el.style.transform = (c.mirrored ? 'scaleX(-1)' : '') + zoomTxt(scalePct) + (transOverlay ? ' ' + transOverlay.transform : '');
    el.style.clipPath = transOverlay ? transOverlay.clipPath : maskClipPath(pic.mask, ad.mask, ad.feather || 0);
    el.style.opacity = transOverlay ? transOverlay.opacity : '';
    el.style.filter = visualFilter(c);
    return;
  }
  // 比例裁剪：按源画面宽高比裁掉多余部分（1:1 / 16:9 / 9:16 / 4:3）；zoom>1 用 scale 真放大（容器 overflow:hidden 裁边）
  const nat = el.videoWidth ? [el.videoWidth, el.videoHeight] : (el.naturalWidth ? [el.naturalWidth, el.naturalHeight] : [16, 9]);
  const a = (nat[0] || 16) / (nat[1] || 9);
  const RZ = { '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:3': 4 / 3 };
  const rz = RZ[crop.ratio];
  if(!rz){ el.style.transform = (c.mirrored ? 'scaleX(-1)' : '') + zoomTxt(scalePct); el.style.clipPath = ''; el.style.filter = visualFilter(c); return; }
  const fr = a > rz ? (rz / a) : (a / rz);
  let iv = 0, ih = 0;
  if(a > rz) ih = (1 - fr) * 50; else iv = (1 - fr) * 50;
  const z = Math.max(1, Math.min(3, Number(crop.zoom) || 1));
  el.style.clipPath = transOverlay ? transOverlay.clipPath : 'inset(' + iv.toFixed(2) + '% ' + ih.toFixed(2) + '% ' + iv.toFixed(2) + '% ' + ih.toFixed(2) + '%)';
  el.style.transform = (c.mirrored ? 'scaleX(-1)' : '') + ' ' + scaleTxt(z * scalePct) + (transOverlay ? ' ' + transOverlay.transform : ''); // 裁剪态下缩放始终生效，zoomTxt 不适用
  el.style.opacity = transOverlay ? transOverlay.opacity : '';
  el.style.filter = visualFilter(c);
}
/* W2b：把片段画面参数（基础调色/HSL/曲线/色轮/美颜/温度）合成 CSS filter，缩略图与监视器共享 */
function visualFilter(c){
  const g = (c && c.genParams) || {}, ad = g.adjust || {}, pic = g.pic || {};
  const f = [];
  const b = ad.brightness != null ? ad.brightness : 100;
  const ct = ad.contrast != null ? ad.contrast : 100;
  const s = ad.saturation != null ? ad.saturation : 100;
  const h = ad.hue || 0;
  const t = ad.temperature || 0;
  if(b !== 100) f.push('brightness(' + b + '%)');
  if(ct !== 100) f.push('contrast(' + ct + '%)');
  if(s !== 100) f.push('saturate(' + s + '%)');
  if(h) f.push('hue-rotate(' + h + 'deg)');
  if(t !== 0) f.push('sepia(' + Math.min(1, Math.abs(t) / 100 * .6).toFixed(2) + ')' + (t < 0 ? ' hue-rotate(-25deg)' : ''));
  // 曲线：按曲线中点相对线性中点的偏移近似整体明暗
  if(ad.curve && ad.curve.length === 5){
    const mid = ad.curve[2] - 0.5;
    if(Math.abs(mid) > 0.01) f.push('brightness(' + Math.round(100 + mid * 60) + '%)');
  }
  // HSL 分通道：取最大偏移通道做可观察的色相/饱和度映射（精确逐色相需 Canvas/SVG 后端）
  if(ad.hsl){
    let hh = 0, ss = 0, ll = 0;
    Object.keys(ad.hsl).forEach(k => { const o = ad.hsl[k] || {}; hh += (o.h || 0) / 8; ss += (o.s || 0) / 8; ll += (o.l || 0) / 8; });
    if(Math.abs(hh) > 0.5) f.push('hue-rotate(' + hh.toFixed(1) + 'deg)');
    if(Math.abs(ss) > 0.5) f.push('saturate(' + Math.max(0, 100 + ss).toFixed(1) + '%)');
    if(Math.abs(ll) > 0.5) f.push('brightness(' + Math.max(0, 100 + ll).toFixed(1) + '%)');
  }
  // 色轮：阴影/中间调/高光偏色（取平均色相对亮度做近似叠色）
  if(ad.wheels){
    let dr = 0, dg = 0, db = 0, n = 0;
    Object.keys(ad.wheels).forEach(k => {
      const hex = ad.wheels[k]; if(!hex || hex === '#808080') return;
      const m = /^#(..)(..)(..)$/.exec(hex); if(!m) return;
      dr += parseInt(m[1],16) - 128; dg += parseInt(m[2],16) - 128; db += parseInt(m[3],16) - 128; n++;
    });
    if(n){
      const mx = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)) / n;
      if(mx > 8){
        const hue = (Math.atan2(Math.sqrt(3)*(dg - db), 2*dr - dg - db) * 180 / Math.PI + 360) % 360;
        f.push('sepia(' + Math.min(.5, mx / 200).toFixed(2) + ') hue-rotate(' + hue.toFixed(0) + 'deg)');
      }
    }
  }
  // 美颜：轻微柔化 + 提亮（美体属 AI 重绘，仅存参数）
  if(pic.beauty) f.push('blur(' + (pic.beauty / 100 * 1.2).toFixed(2) + 'px) brightness(' + (100 + pic.beauty / 100 * 6).toFixed(1) + '%)');
  return f.join(' ');
}
/* W2b：蒙版形状生成 clip-path（含羽化近似） */
function maskClipPath(picMask, adMask, feather){
  const m = (adMask && adMask !== 'none') ? adMask : ((picMask && picMask !== 'none') ? picMask : null);
  if(!m) return '';
  const f = Math.min(30, Number(feather) || 0) / 4;
  if(m === 'rect') return 'inset(' + f.toFixed(1) + '% ' + f.toFixed(1) + '%)';
  if(m === 'round') return 'inset(' + f.toFixed(1) + '% ' + f.toFixed(1) + '% round 14%)';
  if(m === 'ellipse') return 'ellipse(' + Math.max(10, 50 - f).toFixed(1) + '% ' + Math.max(10, 50 - f).toFixed(1) + '% at 50% 50%)';
  if(m === 'fade') return 'inset(' + Math.max(4, 8 - f).toFixed(1) + '% ' + Math.max(4, 6 - f).toFixed(1) + '%)';
  return '';
}
/* W2b：转场预览——播放头处于本段开头 transition.dur 内时真实呈现叠化/擦除/推拉 */
function transitionStyleAt(c){
  if(!c || !c.transition || !c.transition.type || c.transition.type === 'none') return null;
  const dur = Math.max(0.05, Number(c.transition.dur) || 0.5);
  const local = S.playT - c.start;
  if(local < 0 || local > dur) return null;
  const p = Math.max(0, Math.min(1, local / dur));
  const t = c.transition.type;
  if(t === 'fade' || t === 'dip') return { opacity: p.toFixed(3), transform: '', clipPath: '' };
  if(t === 'wipe_l') return { opacity: '1', transform: '', clipPath: 'inset(0 ' + ((1-p)*100).toFixed(1) + '% 0 0)' };
  if(t === 'wipe_r') return { opacity: '1', transform: '', clipPath: 'inset(0 0 0 ' + ((1-p)*100).toFixed(1) + '%)' };
  if(t === 'zoom_in') return { opacity: '1', transform: 'scale(' + (1.25 - 0.25*p).toFixed(3) + ')', clipPath: '' };
  if(t === 'zoom_out') return { opacity: '1', transform: 'scale(' + (0.8 + 0.2*p).toFixed(3) + ')', clipPath: '' };
  return null;
}
/* W2b：参数面板改完重新渲染该片段缩略图与监视器预览 */
/* ===== W2b 返修③：「模糊铺底」真实化 =====
   图片素材片段：用片段自身画面做模糊底（真实模糊，缩略图 letterbox 区可见）。
   视频素材片段：仅带 poster 时能做静帧模糊底，否则退回暗色渐变底——界面如实标注，不假称真模糊。 */
function clipBgFillInto(body, media, bg){
  if(!body) return false;
  let fillSrc = '';
  if(media){
    if(media.tagName === 'IMG' && media.getAttribute('src')) fillSrc = media.getAttribute('src');
    else if(media.tagName === 'VIDEO'){ const po = media.getAttribute('poster') || ''; if(po) fillSrc = po; }
  }
  let fill = null;
  body.querySelectorAll(':scope > div.clip-bgfill').forEach(x => { fill = x; });
  if(bg === 'blur' && fillSrc){
    if(!fill){
      fill = document.createElement('div');
      fill.className = 'clip-bgfill';
      fill.setAttribute('aria-hidden', 'true');
      body.insertBefore(fill, body.firstChild);
    }
    if(fill.dataset.src !== fillSrc){ fill.dataset.src = fillSrc; fill.style.backgroundImage = 'url("' + fillSrc + '")'; }
    return true;
  }
  if(fill) fill.remove();
  return false;
}
window.clipBgFillInto = clipBgFillInto;
/* 返修⑤：背景填充取色统一入口（渲染与改参数两条路都用它，避免只有一条路生效） */
function picBgCss(bg){
  return bg === 'white' ? '#f2f4f8' : bg === 'dark' ? '#0d0d12' : bg === 'stretch' ? '#101018' : 'linear-gradient(135deg,#1a1a24,#242434)';
}
window.picBgCss = picBgCss;
function applyClipVisual(c){
  if(!c) return;
  const g = c.genParams || {}, pic = g.pic || {};
  const bg = pic.bgFill || 'blur';
  const bgCss = picBgCss(bg);
  document.querySelectorAll('#vTrack .clip[data-id="' + c.id + '"], #vTrack2 .clip[data-id="' + c.id + '"]').forEach(d => {
    const body = d.querySelector('.clip-body'); if(body) body.style.background = bgCss;
    d.style.background = bgCss;
    const m = d.querySelector('.clip-body img, .clip-body video'); if(m) applyMediaTransform(m, c);
    clipBgFillInto(body, m, bg);
  });
  /* 返修⑥：改完参数必须看得见——播放头不在本段内时，把播放头移到本段起点，监视器立刻体现本次参数效果
     （纯选中不移动蓝线，规则不变；用户手动拖蓝线也不受影响） */
  const local = S.playT - c.start;
  if(local < 0 || local > (Number(c.dur) || 0)){ try { setPlayT(c.start + 0.5 / FPS); } catch (e) { } }
  const p = document.getElementById('stage');
  if(p){
    p.style.background = bgCss;
    if(_pvEl && findFrameClipAt(S.playT) === c){
      applyMediaTransform(_pvEl, c);
      applyClipAudioFx(_pvEl, c, Math.max(0, Math.min(Number(c.dur) || 0, S.playT - c.start)));
      if(getComputedStyle(p).position !== 'static') clipBgFillInto(p, _pvEl, bg);
    }
    // 多轨叠层同步：改画面/调色参数后，#stage 里的 .mt-video 必须立刻刷新同一套效果
    if(window._mt && window._mt.active){
      for(const item of window._mt.videos){
        if(item.clip && item.clip.id === c.id){
          applyMediaTransform(item.el, c);
          if(item.el.tagName === 'VIDEO') applyClipAudioFx(item.el, c, Math.max(0, Math.min(Number(c.dur) || 0, S.playT - c.start)));
        }
      }
    }
  }
}
window.applyClipVisual = applyClipVisual;
/* 从视频片段截取指定片内时刻的一帧 → JPEG dataURL（倒放片段按反向映射取源帧）。
   file:// 下 canvas 可能被污染抛 SecurityError，调用方如实降级（定格用静态占位图），不伪造成功。 */
function captureClipFrameAt(c, localTime){
  return new Promise((resolve, reject) => {
    if(!isVideoClip(c)) return reject(new Error('不是视频素材'));
    const src = c.versions[c.cur];
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    let done = false;
    const cleanup = () => { clearTimeout(timer); try { v.pause(); } catch { } try { v.removeAttribute('src'); v.load(); } catch { } try { v.remove(); } catch { } };
    const fail = err => { if(done) return; done = true; cleanup(); reject(err instanceof Error ? err : new Error(String(err))); };
    const timer = setTimeout(() => fail(new Error('截帧超时')), 9000);
    v.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : (Number(c.dur) || 0.1);
      const target = Math.max(0, Math.min(dur - 1 / FPS, clipSourceTime(c, localTime)));
      try { v.currentTime = target; } catch (e) { fail(e); }
    });
    v.addEventListener('seeked', () => {
      if(done) return;
      try {
        const w = v.videoWidth || 512, h = v.videoHeight || 320;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(v, 0, 0, w, h);
        const data = cv.toDataURL('image/jpeg', 0.82);
        done = true; cleanup(); resolve(data);
      } catch (e) { fail(e); }
    });
    v.addEventListener('error', () => fail(new Error('视频加载失败')));
    v.src = src;
    document.body.appendChild(v);
    try { v.load(); } catch { }
  });
}
/* 定格：在播放头处把选中主轨/轨道2 视频片段切开，中间插入 3s（72帧）静帧段 */
async function freezeFrameAtPlayhead(){
  const c = selectedClip();
  if(!c || (S.clips.indexOf(c) < 0 && S.clips2.indexOf(c) < 0)) return toast('请先选中主轨/轨道2上的视频片段');
  const key = trackKeyOf(c);
  if(tkLocked(key)) return toast(tkLockName(key));
  if(c.disabled) return toast('片段已停用，启用后才能定格');
  const t = S.playT;
  if(t <= c.start + 1e-4 || t >= c.start + c.dur - 1e-4) return toast('把播放头放到该片段内部再点「定格」');
  let img = '';
  try { img = await captureClipFrameAt(c, t - c.start); }
  catch (e) { img = placeholder(640, 360, '#233a5e', '定格帧'); toast('定格截帧失败（' + String((e && e.message) || e) + '）· 已用静态占位图代替（HTTP 同源页面可真实截帧）'); }
  pushUndo('定格');
  const arr = trackOf(c), isMain = arr === S.clips;
  const fTot = Math.max(2, Math.round(c.dur * FPS));
  let fL = Math.round((t - c.start) * FPS); fL = Math.max(1, Math.min(fTot - 1, fL));
  const durL = fL / FPS;
  const oldTail = c.tailSlot || null;
  const right = Object.assign({}, c, {
    id: uid(), start: isMain ? 0 : Math.round((c.start + durL + 3) * 1000) / 1000,
    dur: Math.round((fTot - fL) / FPS * 1000) / 1000,
    versions: (c.versions || []).slice(), tags: (c.tags || []).slice(), sel: false, frozen: false
  });
  right.inPoint = Math.round(((c.inPoint || 0) + durL * clipSpeed(c)) * 1000) / 1000;
  right.headSlot = null; right.tailSlot = oldTail;
  const frz = {
    id: uid(), start: isMain ? 0 : Math.round((c.start + durL) * 1000) / 1000,
    dur: 3, versions: [img], cur: 0, gen: true, join: 0, tags: [], sel: true,
    frozen: true, mediaKind: 'img', name: (c.name || '段') + '·定格', inPoint: 0
  };
  c.dur = Math.round(durL * 1000) / 1000; c.tailSlot = null;
  arr.splice(arr.indexOf(c) + 1, 0, frz, right);
  [S.clips, S.clips2].forEach(x => x.forEach(z => { z.sel = (z === frz); }));
  S.auds.forEach(x => x.sel = false); S.subs.forEach(x => x.sel = false);
  syncGenModes(); layout();
  if(window.ClipKit && window.ClipKit.onSelect) window.ClipKit.onSelect(frz);
  toast('已定格 3.00s（72 帧）· 前/后两段自动接好，可继续裁剪/拖动/撤销');
  return true;
}
function toggleClipReverse(c){
  const key = trackKeyOf(c); if(!c || tkLocked(key)) return toast(tkLockName(key));
  if(!(c.gen && c.versions && c.versions.length)) return toast('只有已生成素材的片段才能倒放');
  pushUndo(c.reversed ? '取消倒放' : '倒放');
  c.reversed = !c.reversed;
  layout();
  if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
  toast(c.reversed ? '已倒放：预览按源片反向取帧（片段带「倒」标 · 再点取消）' : '已取消倒放');
}
function toggleClipMirror(c){
  const key = trackKeyOf(c); if(!c || tkLocked(key)) return toast(tkLockName(key));
  if(!(c.gen && c.versions && c.versions.length)) return toast('只有已生成素材的片段才能镜像');
  pushUndo(c.mirrored ? '取消镜像' : '镜像');
  c.mirrored = !c.mirrored;
  layout();
  if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
  toast(c.mirrored ? '已水平镜像（缩略图/预览同步翻转 · 再点取消）' : '已取消镜像');
}
function setClipSpeedStep(c){
  const key = trackKeyOf(c); if(!c || tkLocked(key)) return toast(tkLockName(key));
  if(!isClipVideoMedia(c)) return toast('只有视频片段支持升格（慢放）');
  if(c.disabled) return toast('片段已停用，启用后才能升格');
  const next = { '1': 0.5, '0.5': 0.25, '0.25': 1 }[String(clipSpeed(c))] || 1;
  pushUndo('升格倍率 → ' + next + '×');
  const consume = c.dur * clipSpeed(c); // 保留已裁出的源片区间
  c.speed = next === 1 ? null : next;
  c.dur = Math.round((consume / next) * FPS) / FPS;
  syncGenModes(); layout();
  if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
  toast(next === 1 ? '已恢复 1× 常速' : '升格慢放 ' + next + '× · 时长/帧数 ×' + Math.round(1 / next) + '（预览按慢速映射，非真实插帧）');
}
/* 裁剪弹层（仿剪映「调整大小」）：比例 + 缩放滑杆 + 实时预览；旋转按用户要求不做、AI扩展不做 */
let _cropDlg = null;
function closeCropDialog(){ if(_cropDlg){ _cropDlg.remove(); _cropDlg = null; } }
function openCropDialog(c){
  if(!c) return toast('请先选中要裁剪的片段');
  const key = trackKeyOf(c); if(tkLocked(key)) return toast(tkLockName(key));
  const src = c.versions && c.versions[c.cur];
  if(!src) return toast('该片段还没有素材画面，无法裁剪');
  closeCropDialog();
  const isV = isClipVideoMedia(c);
  const dlg = document.createElement('div');
  dlg.className = 'crop-dlg';
  const mediaTag = isV ? 'video class="crop-src" muted playsinline' : 'img class="crop-src"';
  dlg.innerHTML = '<div class="crop-box">'
    + '<div class="crop-hd"><b>调整大小 / 裁剪</b><span class="crop-x" title="关闭（Esc）">✕</span></div>'
    + '<div class="crop-tabs"><span class="on">裁剪</span><span class="dis" title="暂未提供">AI 扩展</span></div>'
    + '<div class="crop-pv">' + (isV ? '<video class="crop-src" muted playsinline src="' + esc(src) + '"></video>' : '<img class="crop-src" src="' + esc(src) + '">') + '</div>'
    + '<div class="crop-row"><label>比例</label><div class="crop-ratios"></div></div>'
    + '<div class="crop-row"><label>缩放</label><input type="range" class="crop-zoom" min="100" max="300" step="1" value="100"><span class="crop-zv">100%</span></div>'
    + '<div class="crop-ft"><button type="button" class="btn crop-clear">移除裁剪</button><span style="flex:1"></span>'
    + '<button type="button" class="btn crop-cancel">取消</button><button type="button" class="btn primary crop-ok">确定</button></div></div>';
  document.body.appendChild(dlg); _cropDlg = dlg;
  const pv = dlg.querySelector('.crop-src');
  const state = { ratio: (c.crop && c.crop.ratio) || 'free', zoom: (c.crop && c.crop.zoom) || 1 };
  const ratios = [['free', '自由'], ['1:1', '1:1'], ['16:9', '16:9'], ['9:16', '9:16'], ['4:3', '4:3']];
  const rbox = dlg.querySelector('.crop-ratios');
  ratios.forEach(([v, lb]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'crop-rb' + (state.ratio === v ? ' on' : ''); b.textContent = lb;
    b.onclick = () => {
      state.ratio = v;
      rbox.querySelectorAll('.crop-rb').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      applyMediaTransform(pv, { mirrored: c.mirrored, crop: state });
    };
    rbox.appendChild(b);
  });
  const zs = dlg.querySelector('.crop-zoom'), zv = dlg.querySelector('.crop-zv');
  zs.value = Math.round((state.zoom || 1) * 100); zv.textContent = zs.value + '%';
  const applyPv = () => applyMediaTransform(pv, { mirrored: c.mirrored, crop: state });
  zs.oninput = () => { state.zoom = parseInt(zs.value, 10) / 100; zv.textContent = zs.value + '%'; applyPv(); };
  applyPv();
  dlg.querySelector('.crop-x').onclick = closeCropDialog;
  dlg.querySelector('.crop-cancel').onclick = closeCropDialog;
  dlg.querySelector('.crop-ok').onclick = () => {
    pushUndo('裁剪');
    if(state.ratio === 'free' && (!state.zoom || Math.abs(state.zoom - 1) < 0.005)) delete c.crop;
    else c.crop = { ratio: state.ratio, zoom: Math.round((state.zoom || 1) * 100) / 100 };
    closeCropDialog(); layout();
    toast(c.crop ? ('已应用裁剪：' + c.crop.ratio + ' · 缩放 ' + c.crop.zoom + '×（可撤销）') : '裁剪已清空');
  };
  dlg.querySelector('.crop-clear').onclick = () => {
    pushUndo('移除裁剪');
    delete c.crop;
    closeCropDialog(); layout();
    toast('已移除裁剪，恢复原始画面');
  };
}
window.TelaSlots = { getClipGenMode, genModeLabel, addSlotToSelected, setSlotImage, fillEmptySlotsByRun, captureClipLastFrame, isVideoClip };
window.TelaFx = { clipSourceTime, applyMediaTransform, captureClipFrameAt, freezeFrameAtPlayhead, toggleClipReverse, toggleClipMirror, setClipSpeedStep, openCropDialog, closeCropDialog, clipSpeed };

/* ================= T4：顶行右侧控件（三开关 / 显示设置▾ / 尺子齿轮浮层 / 缩放滑轨） ================= */
let _tlPop = null;
function closeTlPop(){ if(_tlPop){ _tlPop.remove(); _tlPop = null; } }
function openTlPop(anchor, html, wire){
  closeTlPop(); closeSlotMenu();
  if(!anchor) return null;
  const r = anchor.getBoundingClientRect();
  const m = document.createElement('div'); m.className = 'slot-menu tl-pop';
  m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 274)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  m.innerHTML = html;
  m.addEventListener('click', e => e.stopPropagation());
  document.body.appendChild(m); _tlPop = m;
  if(typeof wire === 'function') wire(m);
  return m;
}
function syncPrefsUI(){
  const map = { tgMagnet: 'magnetMain', tgSnap: 'autoSnap', tgLink: 'linkage' };
  Object.keys(map).forEach(id => { const b = $(id); if(b){ const on = !!TLP[map[id]]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } });
  applyDisplayPrefs();
  const zs = $('zoomSlider'); if(zs) zs.value = String(Math.round(S.zoom * 10) / 10);
}
if($('tgMagnet')) $('tgMagnet').onclick = () => { TLP.magnetMain = !TLP.magnetMain; saveTLPrefs(); syncPrefsUI(); toast('主轨磁吸：' + (TLP.magnetMain ? '开 · 主轨拖动/落段贴紧相邻' : '关 · 拖动过程自由；松手仍按主轨硬规则收拢连续（需求2/4）')); };
if($('tgSnap')) $('tgSnap').onclick = () => { TLP.autoSnap = !TLP.autoSnap; saveTLPrefs(); syncPrefsUI(); if(!TLP.autoSnap) hideTlSnapLine(); toast('自动吸附：' + (TLP.autoSnap ? '开 · 拖片段靠近其它片段边缘/播放头会显示对齐线并吸附' : '关 · 不吸附不显示对齐线')); };
if($('tgLink')) $('tgLink').onclick = () => { TLP.linkage = !TLP.linkage; saveTLPrefs(); syncPrefsUI(); toast('联动：' + (TLP.linkage ? '开 · 移动视频段时，段内字幕/标记跟着平移' : '关 · 移动视频段时字幕/标记留在原地')); };
function openLinkPop(anchor){
  openTlPop(anchor,
    '<div class="slot-menu-hd">联动设置</div>'
    + '<button type="button" data-ll="master">联动总开关：' + (TLP.linkage ? '开' : '关') + '</button>'
    + '<button type="button" data-ll="subs">带着字幕一起动：' + (TLP.linkSubs !== false ? '开' : '关') + '</button>'
    + '<button type="button" data-ll="marks">带着标记一起动：' + (TLP.linkMarks !== false ? '开' : '关') + '</button>'
    + '<div class="slot-menu-note">开启后拖动视频片段（落在旧起点~终点内的字幕/标记会随片段平移相同的 Δt）。点片段外的空白不移动。</div>',
    m => {
      m.querySelectorAll('[data-ll]').forEach(b => b.onclick = ev => {
        ev.stopPropagation();
        const k = b.dataset.ll;
        if(k === 'master') TLP.linkage = !TLP.linkage;
        else if(k === 'subs') TLP.linkSubs = (TLP.linkSubs === false);
        else if(k === 'marks') TLP.linkMarks = (TLP.linkMarks === false);
        saveTLPrefs(); syncPrefsUI(); closeTlPop(); toast('联动设置已更新（总开关 ' + (TLP.linkage ? '开' : '关') + ' · 字幕 ' + (TLP.linkSubs !== false ? '跟' : '不跟') + ' · 标记 ' + (TLP.linkMarks !== false ? '跟' : '不跟') + '）');
      });
    });
}
if($('tgLinkCaret')) $('tgLinkCaret').onclick = ev => { ev.stopPropagation(); if(_tlPop) closeTlPop(); else openLinkPop($('tgLinkCaret')); };
function openDisplayPop(anchor){
  const opt = (k, label, desc) => '<button type="button" data-dp="' + k + '">' + (TLP[k] !== false ? '✓ ' : '　') + label + '<span class="tl-pop-sub">' + desc + '</span></button>';
  openTlPop(anchor, '<div class="slot-menu-hd">轨道 / 片段显示设置</div>'
    + opt('showWave', '显示视频片段波形', '信息带下方按「波形占比」叠画的音频波形')
    + opt('showInfo', '显示片段信息带', '顶部文件名（中间省略）+ 时长 时:分:秒:帧')
    + opt('showSlots', '显示首/尾帧小图', '片段头/尾的首尾帧图片占位小图（接帧条已退役）')
    + '<div class="slot-menu-note">点一下切换即时生效；偏好属于本机时间轴偏好（localStorage），不影响素材/片段数据。</div>',
    m => m.querySelectorAll('[data-dp]').forEach(b => b.onclick = ev => {
      ev.stopPropagation(); const k = b.dataset.dp; TLP[k] = (TLP[k] === false); saveTLPrefs(); applyDisplayPrefs(); closeTlPop(); toast((b.textContent.trim().indexOf('✓') === 0 ? '已关闭：' : '已开启：') + b.textContent.replace('✓', '').split('——')[0].split('显示')[0].trim() + '显示');
    }));
}
if($('btnClipDisplay')) $('btnClipDisplay').onclick = ev => { ev.stopPropagation(); if(_tlPop) closeTlPop(); else openDisplayPop($('btnClipDisplay')); };
if($('btnClipDisplayCaret')) $('btnClipDisplayCaret').onclick = ev => { ev.stopPropagation(); if(_tlPop) closeTlPop(); else openDisplayPop($('btnClipDisplayCaret')); };
function openTrackSettingsPop(){
  const curH = Number.isFinite(TLP.trackHeight) ? TLP.trackHeight : 96;
  const waveIcon = k => k === 'low' ? '▁' : k === 'mid' ? '▄' : '█';
  openTlPop($('btnTrackSettings'), '<div class="slot-menu-hd">轨道设置（剪映式 尺子+齿轮）</div>'
    + '<div class="tl-pop-row"><label>轨道高度</label><input type="range" id="trkHeightSlider" min="48" max="140" step="1" value="' + curH + '" title="拖动即时改轨道行高（主视频轨像素高）"><span id="trkHeightVal">' + curH + 'px</span></div>'
    + '<div class="tl-pop-row"><label>波形占比</label><div class="wave-btns">'
    + ['low', 'mid', 'high'].map(k => '<button type="button" data-wave="' + k + '" title="波形占片段内容区高度：' + k + '（' + Math.round(WAVE_RATIOS[k] * 100) + '%）" class="' + (TLP.waveRatio === k ? 'on' : '') + '">' + waveIcon(k) + '</button>').join('')
    + '</div><span class="tl-pop-val">' + Math.round(WAVE_RATIOS[TLP.waveRatio] * 100) + '%</span></div>'
    + '<div class="slot-menu-note">轨道高度：主视频轨行高实时变化（48~140px），轨道头/轨道区同步。波形占比：三档真实改视频片段里波形的高度。</div>',
    m => {
      const sl = m.querySelector('#trkHeightSlider'), vv = m.querySelector('#trkHeightVal');
      sl.addEventListener('input', () => { const v = Math.max(48, Math.min(140, parseInt(sl.value, 10) || 96)); TLP.trackHeight = v; vv.textContent = v + 'px'; saveTLPrefs(); if(window.PaneWins && typeof window.PaneWins.syncTracks === 'function') window.PaneWins.syncTracks(); scheduleClipWaves(); });
      m.querySelectorAll('[data-wave]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const k = b.dataset.wave; if(!WAVE_RATIOS[k]) return; TLP.waveRatio = k; saveTLPrefs(); m.querySelectorAll('[data-wave]').forEach(x => x.classList.toggle('on', x === b)); const lab = m.querySelector('.tl-pop-val'); if(lab) lab.textContent = Math.round(WAVE_RATIOS[k] * 100) + '%'; applyWaveRatioToDOM(); toast('波形占比：' + k + '（' + Math.round(WAVE_RATIOS[k] * 100) + '%）'); });
    });
}
if($('btnTrackSettings')) $('btnTrackSettings').onclick = ev => { ev.stopPropagation(); if(_tlPop && _tlPop.classList.contains('tl-pop-track')) closeTlPop(); else { openTrackSettingsPop(); if(_tlPop) _tlPop.classList.add('tl-pop-track'); } };
document.addEventListener('click', e => {
  if(_tlPop && !_tlPop.contains(e.target) && !(e.target.closest && e.target.closest('.tb-ic,.tb-caret,.proj-chip'))) closeTlPop(); // .proj-chip=名字胶囊（时间线列表入口）也要豁免，否则弹层被同一次点击立即关掉
});
document.addEventListener('keydown', e => { if(e.key === 'Escape'){ closeTlPop(); closeSlotMenu(); hideSlotHover(); } });
if($('zoomSlider')){
  $('zoomSlider').value = String(S.zoom);
  $('zoomSlider').oninput = () => setZoom(+$('zoomSlider').value);
}
syncPrefsUI();

/* ================= D1：轨道头四钮（锁定 / 隐藏 / 静音 / 独奏） ================= */
const TK_ROW_IDS = { v1: 'tkRowV1', v2: 'tkRowV2', aud: 'tkRowAud', sub: 'tkRowSub' };
function applyTrackStates(){
  TK_KEYS.forEach(key => {
    const el = $(TK_EL[key]), st = tkS(key);
    if(el){
      el.classList.toggle('tk-hidden', tkHidden(key)); // 有效隐藏（含独奏时其它轨）
      el.classList.toggle('tk-muted', tkMuted(key));   // 有效静音（含独奏时其它轨）
      el.classList.toggle('tk-locked', !!st.locked);
      el.classList.toggle('tk-solo', S.trackSolo === key);
    }
    const row = $(TK_ROW_IDS[key]);
    if(!row) return;
    row.classList.toggle('tk-solo-other', !!S.trackSolo && S.trackSolo !== key);
    row.classList.toggle('tk-solo-on', S.trackSolo === key);
    row.querySelectorAll('[data-tkact]').forEach(b => {
      const act = b.dataset.tkact;
      // 钮的 .on 反映各自的手动状态（独奏时被压制的轨道仍保留自己的钮态，取消独奏后原样回来）
      const on = act === 'locked' ? !!st.locked : act === 'hidden' ? !!st.hidden : act === 'muted' ? !!st.muted : S.trackSolo === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });
}
function clearSelectionOnTrack(key){
  const arr = key === 'v1' ? S.clips : key === 'v2' ? S.clips2 : key === 'aud' ? S.auds : key === 'sub' ? S.subs : null;
  if(arr) arr.forEach(x => { x.sel = false; });
}
function afterTrackStateChange(){
  TK_KEYS.forEach(key => { if(tkLocked(key) || tkHidden(key)) clearSelectionOnTrack(key); });
  layout(); // -> applyTrackStates + renderClips + renderRuler + drawWave + renderSubs
  if(window.ClipKit && window.ClipKit.syncAfterTracks) window.ClipKit.syncAfterTracks();
  if(window.ClipKit) window.ClipKit.fitRows();
}
function initTrackHeads(){
  const col = $('tkCol');
  if(!col || col._wired) return;
  col._wired = true;
  col.addEventListener('click', e => { // 事件委托：动态新增的音频轨头也能用
      const btn = e.target && e.target.closest ? e.target.closest('.tk-btn') : null;
      if(!btn || !col.contains(btn)) return;
      e.stopPropagation();
      const row = btn.closest('.tk-row');
      if(!row || !row.dataset.tk) return;
      const key = row.dataset.tk, act = btn.dataset.tkact, st = tkS(key);
      if(act === 'solo'){
        S.trackSolo = (S.trackSolo === key) ? null : key;
        toast(S.trackSolo ? '独奏：只看 / 只听「' + TK_LABELS[key] + '」· 再点取消，各轨恢复原状态' : '已取消独奏 · 各轨恢复原有的隐藏 / 静音状态');
      } else {
        st[act] = !st[act];
        const on = st[act];
        const msg = act === 'locked' ? (on ? '已锁定（不可选 / 不可拖 / 不可删 / 不可粘贴进来）' : '已解锁，可以编辑')
          : act === 'hidden' ? (on ? '已隐藏（数据保留，点眼睛恢复）' : '已恢复显示')
          : (on ? '已静音' : '已恢复声音');
        toast('「' + TK_LABELS[key] + '」' + msg);
      }
      afterTrackStateChange();
  });
  applyTrackStates();
}
initTrackHeads();

/* ================= U4：顶行菜单总重排（按用户指定顺序；按钮由 JS 组装，不动共享 index.html） =================
   左组：新建｜切换鼠标▾｜撤销｜重置(重做)｜分割｜向左裁剪｜向右裁剪｜删除｜添加标记｜定格｜倒放｜镜像｜裁剪｜升格
        ｜播放｜上一帧｜下一帧｜复制｜添加(5s空占位)｜添加音频驱动素材｜添加首/尾帧占位符
   中：  选中态信息/胶囊 + 选中类型换组（grpVideo/grpAudio/grpText）
   右组：主轨磁吸｜自动吸附｜联动▾｜显示设置｜轨道设置｜缩放(−滑轨+) ｜ ▶运行(最末尾)
   撤下：📷截帧、1/2/♪/文轨道钮、📁版本文件夹、🎵旧添加音频、⋮参数面板钮（参数并入右面板）。
   播放钮此处在「升格」之后；V3 将把它搬到播放器底部居中。 */
function mkTlBtn(id, title, html, cls){
  let b = $(id);
  if(!b){ b = document.createElement('button'); b.type = 'button'; b.id = id; }
  b.className = 'tb-ic' + (cls ? ' ' + cls : '');
  b.title = title;
  if(html != null) b.innerHTML = html;
  return b;
}
function openModePop(anchor){
  closeTlPop(); closeSlotMenu();
  const items = [['select', '选择（A）'], ['split', '分割（B）'], ['left_all', '向左全选（[）'], ['right_all', '向右全选（]）']];
  openTlPop(anchor, '<div class="slot-menu-hd">切换鼠标</div>'
    + items.map(([k, lb]) => '<button type="button" data-md="' + k + '">' + (window.tlGetMode && window.tlGetMode() === k ? '✓ ' : '　') + lb + '</button>').join('')
    + '<div class="slot-menu-note">选择=点选/拖动；分割=点片段某处分成两段；左右全选=以播放头为界选一侧。</div>',
    m => m.querySelectorAll('[data-md]').forEach(b => b.onclick = ev => { ev.stopPropagation(); closeTlPop(); tlSetMode(b.dataset.md); }));
}
function tlNameKey(){ return (typeof TL_NAME_KEY !== 'undefined' && TL_NAME_KEY) ? TL_NAME_KEY : 'qstudio.tl.name'; } // clipkit 内的 TL_NAME_KEY 不是全局量，这里兜底同名键
/* ===== G2 返修：时间线序号体系（标题「播放器-时间线0n」的 n 必须跟随当前时间线） =====
   规则：每条时间线（含当前活动条）都有稳定序号 ord（1 基），当前活动条序号存 S.tlIndex 并镜像到 localStorage qstudio.tl.ord
   （S.timelines 只存"非当前"的其它条，所以活动条以前不在序号体系里——lead 实测「列表里只有时间轴1、标题还显示01」的真因）。
   新建 = 旧活动条带自己序号进列表、新条取「已用最大序号+1」；切换 = 两条序号互换。不改动 S.clips 现场机制。 */
const TL_ORD_KEY = 'qstudio.tl.ord';
function tlPad(n){ return String(Math.max(1, Math.round(Number(n) || 1))).padStart(2, '0'); }
function tlCurOrd(){
  const inMem = Number(S.tlIndex);
  if(Number.isFinite(inMem) && inMem >= 1) return inMem;
  let ls = 0; try { ls = Number(localStorage.getItem(TL_ORD_KEY)); } catch (e) { }
  if(Number.isFinite(ls) && ls >= 1) return ls;
  const m = /(\d+)/.exec(localStorage.getItem(tlNameKey()) || '');
  return m ? Math.max(1, parseInt(m[1], 10)) : 1;
}
function tlSetOrd(n){ S.tlIndex = Math.max(1, Math.round(Number(n) || 1)); try { localStorage.setItem(TL_ORD_KEY, String(S.tlIndex)); } catch (e) { } if(window.setPlayerTitle) try { window.setPlayerTitle('timeline'); } catch (e) { } return S.tlIndex; }
function tlMaxOrd(list){ return (list || []).reduce((mx, t) => Math.max(mx, Number(t && t.ord) || 0), 0); }
/* 需求5：时间轴第一个按钮纯图标「▤」，多条时间线时在图标后附当前操作序号；保留 ▾ 下拉箭头 */
function updateTlNameBtn(el){
  const b = el || $('btnNewTl'); if(!b) return;
  const multi = (S.timelines || []).length > 0;
  const ord = multi ? tlCurOrd() : 0;
  b.innerHTML = '<span class="tl-name-ic">▤</span>'
    + (ord ? '<span class="tl-name-num">' + ord + '</span>' : '')
    + '<span class="tb-caret">&#9662;</span>';
  b.title = '时间线列表：点击切换 / 新建多条时间线' + (multi ? '（当前第 ' + ord + ' 条）' : '');
}
function createNewTimeline(){
  S.timelines = S.timelines || [];
  const prev = (localStorage.getItem(tlNameKey()) || '时间轴 1');
  S.timelines.push({ name: prev, ord: tlCurOrd(), clips: JSON.parse(JSON.stringify(S.clips)), clips2: JSON.parse(JSON.stringify(S.clips2)), auds: JSON.parse(JSON.stringify(S.auds)), subs: JSON.parse(JSON.stringify(S.subs)), marks: JSON.parse(JSON.stringify(S.marks || [])), zoom: S.zoom, playT: S.playT });
  const n = Math.max(tlMaxOrd(S.timelines) + 1, S.timelines.length + 1); // G2：序号=已用最大序号+1（切换过也不会重复编号）
  const nm = '时间线' + tlPad(n);
  S.clips.length = 0; S.clips2.length = 0; S.auds.length = 0; S.subs.length = 0; S.marks = []; S.playT = 0;
  try { localStorage.setItem(tlNameKey(), nm); } catch { }
  tlSetOrd(n); // G2：即时把标题刷成「播放器-时间线0n」
  updateTlNameBtn();
  const chip = $('tlNameChip'); if(chip) chip.textContent = nm;
  _tlUndo = []; _tlRedo = []; updateHistoryUI();
  layout();
  toast('已新建空「' + nm + '」· 之前的「' + prev + '」已存进时间线列表（点名字胶囊可切换）');
}
function switchTimeline(idx){
  S.timelines = S.timelines || [];
  if(idx < 0 || idx >= S.timelines.length) return;
  const cur = localStorage.getItem(tlNameKey()) || '时间轴 1';
  const mine = { name: cur, clips: JSON.parse(JSON.stringify(S.clips)), clips2: JSON.parse(JSON.stringify(S.clips2)), auds: JSON.parse(JSON.stringify(S.auds)), subs: JSON.parse(JSON.stringify(S.subs)), marks: JSON.parse(JSON.stringify(S.marks || [])), zoom: S.zoom, playT: S.playT };
  const t = S.timelines[idx];
  const myOrd = tlCurOrd();
  const tOrd = (Number(t.ord) >= 1) ? Number(t.ord) : (idx + 1);
  mine.ord = myOrd; t.ord = tOrd; // G2：序号互换——切过去就用那条的序号，被换走的带原序号进列表
  S.timelines[idx] = mine;
  const put = (arr, src) => { arr.length = 0; (src || []).forEach(x => arr.push(JSON.parse(JSON.stringify(x)))); };
  put(S.clips, t.clips); put(S.clips2, t.clips2); put(S.auds, t.auds); put(S.subs, t.subs);
  S.marks = JSON.parse(JSON.stringify(t.marks || []));
  S.zoom = t.zoom || 18; S.playT = t.playT || 0;
  try { localStorage.setItem(tlNameKey(), t.name); } catch { }
  tlSetOrd(tOrd); // G2：切回第一条 → 标题即时回「播放器-时间线01」
  updateTlNameBtn();
  const chip = $('tlNameChip'); if(chip) chip.textContent = t.name;
  _tlUndo = []; _tlRedo = []; updateHistoryUI();
  layout();
  toast('已切换到「' + t.name + '」（原时间线已存回列表）');
}
window.Timelines = { create: createNewTimeline, switch: switchTimeline, list: () => (S.timelines || []), index: tlCurOrd, pad: tlPad, ordKey: TL_ORD_KEY };
function openTimelinePop(anchor){
  closeTlPop(); closeSlotMenu();
  const cur = localStorage.getItem(tlNameKey()) || '时间轴 1';
  const list = (S.timelines || []);
  openTlPop(anchor, '<div class="slot-menu-hd">时间线列表（当前：' + tlPad(tlCurOrd()) + ' ' + esc(cur) + '）</div>'
    + list.map((t, i) => '<button type="button" data-tl="' + i + '">' + tlPad(t && t.ord ? t.ord : (i + 1)) + ' ' + esc((t && t.name) || ('时间线' + (i + 1))) + ' · ' + ((t.clips || []).length) + ' 段</button>').join('')
    + '<button type="button" data-tl="new">＋ 新建空时间线</button>'
    + '<div class="slot-menu-note">多条时间线各自独立（当前条内容随 M2 存档保存；列表本机内存保留，刷新后从列表里切换过的条目需重新新建）。</div>',
    m => m.querySelectorAll('[data-tl]').forEach(b => b.onclick = ev => {
      ev.stopPropagation(); closeTlPop();
      if(b.dataset.tl === 'new') createNewTimeline(); else switchTimeline(parseInt(b.dataset.tl, 10));
    }));
}
function buildTlToolbar(){
  const bar = document.querySelector('.tl-a'); if(!bar || bar._u4built) return;
  bar._u4built = true;
  // --- 新增按钮（全部真实动作） ---
  const btnNew = mkTlBtn('btnNewTl', '时间线列表：点击切换 / 新建多条时间线', '');
  btnNew.onclick = ev => { ev.stopPropagation(); if(_tlPop) closeTlPop(); else openTimelinePop(btnNew); };
  btnNew.classList.add('tl-name-btn');
  updateTlNameBtn(btnNew);
  const btnMode = mkTlBtn('btnTlMode', '切换鼠标：选择 A / 分割 B / 向左全选 [ / 向右全选 ]', '<span id="modeIcon">➡</span>▾');
  btnMode.onclick = ev => { ev.stopPropagation(); if(_tlPop) closeTlPop(); else openModePop(btnMode); };
  const btnUndo = mkTlBtn('btnUndo', '撤销（Ctrl+Z）', '↶', 'tl-undo');
  btnUndo.onclick = undoLastTimeline;
  const btnRedo = mkTlBtn('btnRedo', '重置 = 重做/恢复（Ctrl+Y）：撤销后再点反做回去', '↷', 'tl-undo');
  btnRedo.onclick = redoLastTimeline;
  const btnSplit = mkTlBtn('btnSplit', '分割：在播放头处把选中片段切成两段（Ctrl+B）', '✂');
  btnSplit.onclick = () => splitSelectedAtPlayhead();
  const btnTrimL = mkTlBtn('btnTrimLeft', '向左裁剪：删掉播放头左侧、保留右侧', '⇤');
  btnTrimL.onclick = () => trimSelectedLeft();
  const btnTrimR = mkTlBtn('btnTrimRight', '向右裁剪：保留播放头左侧、删掉右侧', '⇥');
  btnTrimR.onclick = () => trimSelectedRight();
  const btnMark = mkTlBtn('btnMark', '添加标记（手动）：在播放头处打标记', '⚑');
  btnMark.onclick = () => addMarkAtPlayhead();
  const btnFreeze = mkTlBtn('btnFreeze', '定格：在播放头处插入 3 秒静帧片段', '❚❚');
  btnFreeze.onclick = () => { const c = selectedClip(); if(!c) return toast('先选中一个视频片段'); if(window.TelaFx) window.TelaFx.freezeFrameAtPlayhead(); };
  const btnRev = mkTlBtn('btnRev', '倒放：选中片段反向取帧（再点取消）', '↺');
  btnRev.onclick = () => { const c = selectedClip(); if(!c) return toast('先选中一个片段'); if(window.TelaFx) window.TelaFx.toggleClipReverse(c); };
  const btnMir = mkTlBtn('btnMir', '镜像：选中片段水平翻转（再点取消）', '⇆');
  btnMir.onclick = () => { const c = selectedClip(); if(!c) return toast('先选中一个片段'); if(window.TelaFx) window.TelaFx.toggleClipMirror(c); };
  const btnCrop = mkTlBtn('btnCrop', '裁剪：调整大小（比例/缩放）', '⛶');
  btnCrop.onclick = () => { const c = selectedClip(); if(!c) return toast('先选中一个片段'); if(window.TelaFx) window.TelaFx.openCropDialog(c); };
  const btnSpeed = mkTlBtn('btnSpeed', '升格：慢动作倍率 1× / 0.5× / 0.25×（时长帧数按倍率重算，非真实插帧）', '▶½');
  btnSpeed.onclick = () => {
    const c = selectedClip(); if(!c) return toast('先选中一个片段');
    if(window.ClipKit && window.ClipKit.openVideoTab) window.ClipKit.openVideoTab('speed', c); // W2b：点升格直接打开右侧参数面板「变速」页
    toast('已打开「变速」参数页（升格倍率在此调整）');
  };
  // --- 复用既有按钮并改含义 ---
  const prev = $('btnPrevSeg'), next = $('btnNextSeg');
  if(prev){ prev.innerHTML = '‹'; prev.title = '上一帧（←）：播放头左移 1 帧（1/24 秒）'; prev.onclick = () => stepFrame(-1); }
  if(next){ next.innerHTML = '›'; next.title = '下一帧（→）：播放头右移 1 帧（1/24 秒）'; next.onclick = () => stepFrame(1); }
  const dup = $('toolDup'); if(dup){ dup.title = '复制：把选中片段的素材和提示词复制一份到其后（Ctrl+D）'; }
  const add = $('toolAdd'); if(add){ add.title = '添加空视频素材占位符（5 秒）：在主轨末尾追加一段 5.00s（120 帧）虚线占位段'; }
  // --- 撤下旧按钮（能力保留：截帧/版本/旧添加音频入口在右键与参数面板）；先抓住要保留的元素再清 bar ---
  const runBtn = $('btnRun'), gv = $('grpVideo'), ga = $('grpAudio'), gt = $('grpText');
  ['btnSnap', 'tkMain', 'tk2', 'btnAudHead', 'tkSub', 'toolVer', 'toolAud', 'tlMenuBtn'].forEach(id => { const b = $(id); if(b) b.remove(); });
  // --- 按用户顺序重排 ---
  const g1 = document.createElement('span'); g1.className = 'tb-group';
  [btnNew, btnMode, btnUndo, btnRedo, btnSplit, btnTrimL, btnTrimR, $('toolDel'), btnMark, btnFreeze, btnRev, btnMir, btnCrop, btnSpeed].forEach(b => b && g1.appendChild(b));
  const g2 = document.createElement('span'); g2.className = 'tb-group';
  [$('btnPlay'), prev, next, dup, add, $('btnDriveAud'), $('btnSlotAdd')].forEach(b => b && g2.appendChild(b));
  const spacer = document.createElement('span'); spacer.style.flex = '1';
  const chip = $('tlNameChip');
  const prio = document.createElement('span'); prio.className = 'tb-group tl-prio'; prio.style.display = 'none';
  [$('projChip'), $('segIdx') && $('segIdx').closest('.tl-info'), $('frameNo') && $('frameNo').closest('.tl-info'), $('totFrames') && $('totFrames').closest('.tl-info'), $('runState')].forEach(el => el && prio.appendChild(el));
  const g3 = document.createElement('span'); g3.className = 'tb-group tl-opt'; g3.id = 'tlToggles';
  [$('tgMagnet'), $('tgSnap'), $('tgLink'), $('tgLinkCaret')].forEach(b => b && g3.appendChild(b));
  const g4 = document.createElement('span'); g4.className = 'tb-group tl-opt';
  const zoomPctEl = $('zoomPct') && $('zoomPct').closest('.tl-info'); // U4 清 bar 前抓住缩放百分比读数（P4），避免被连坐删掉
  [$('btnClipDisplay'), $('btnClipDisplayCaret'), $('btnTrackSettings'), $('tlZoomCtl'), zoomPctEl].forEach(b => b && g4.appendChild(b));
  [...bar.children].forEach(c => { if(c.classList && (c.classList.contains('pw-bar') || c.classList.contains('ovf') || c.classList.contains('ovf-btn'))) return; if(c.id === 'tlNameChip'){ c.style.display = 'none'; return; } c.remove(); });
  [g1, g2, spacer, prio, gv, ga, gt, g3, g4, runBtn].forEach(el => el && bar.appendChild(el));
  if(window.OverflowBar && window.OverflowBar.insts){ const oi = window.OverflowBar.insts.find(x => x.bar === bar); if(oi){ bar.appendChild(oi.btn); setTimeout(oi.adjust, 0); } }
  // 选中换组（T2）重新接线后置灰刷新
  if(window.ClipKit && window.ClipKit.fitRows) setTimeout(() => window.ClipKit.fitRows(), 0);
  if(typeof updateToolStates === 'function') updateToolStates();
  if(typeof updateHistoryUI === 'function') updateHistoryUI();
}
buildTlToolbar();

/* ================= W1 恢复：胶囊信息条（▶运行左侧 · 只显示不设置 · 去时长） =================
   内容 = 比例 · 宽×高 · 声音三态（🔊生成声音 / 🔇无声 / 🎵原声；未选中灰「未选中」）；
   单一数据源 = genParams.request.audio / size 与 genParams.ratio/width/height/sound 由 syncGenParams 统一同步；
   窄窗按 OverflowBar 既有 ▾ 让位口径（genChip 参与预算，不得半截字）。 */
function ensureGenParams(c){
  if(!c) return null;
  if(!c.genParams || typeof c.genParams !== 'object') c.genParams = {};
  const g = c.genParams;
  g.request = g.request || {};
  const r = g.request;
  // 旧存档兼容迁移：优先 request.size，其次旧 width/height，最后默认 1280x720
  let size = String(r.size || '');
  if(!/^\d+x\d+$/i.test(size)) size = (g.width && g.height) ? (g.width + 'x' + g.height) : '1280x720';
  const m = /^(\d+)x(\d+)$/i.exec(size);
  const w = m ? +m[1] : 1280, h = m ? +m[2] : 720;
  r.size = w + 'x' + h;
  g.width = w; g.height = h;
  // 比例由宽高自动推导：优先归到常用比例（如 480x832 → 9:16），避免 gcd 化成 15:26 导致画幅下拉失配
  const COMMON = [[16,9],[9,16],[1,1],[4,3],[3,4],[21,9]];
  const hit = COMMON.find(([a, b]) => Math.abs(w / h - a / b) < 0.025);
  const gcd = (a, b) => b ? gcd(b, a % b) : a, d = gcd(w, h) || 1;
  g.ratio = hit ? (hit[0] + ':' + hit[1]) : ((w / d) + ':' + (h / d));
  // 声音三态：forced=原声 / none=无声 / generate=生成声音；音频驱动固定无声
  let audio = r.audio;
  if(audio == null || audio === '') audio = (g.sound === false || c.driveAudio) ? 'none' : 'generate';
  if(c.driveAudio) audio = 'none'; // 音频驱动素材：画面不生成 AI 声音，声音来自驱动音频轨
  if(!['generate', 'none', 'forced'].includes(audio)) audio = 'generate';
  r.audio = audio;
  g.sound = audio !== 'none';
  if(!g.ratio) g.ratio = (c.crop && c.crop.ratio && c.crop.ratio !== 'free') ? c.crop.ratio : '16:9';
  return g;
}
window.syncGenParams = ensureGenParams;
function updateGenChip(){
  let el = $('genChip');
  const runBtn = $('btnRun');
  // 运行按钮启用条件：仅当前选中「空视频素材」(c.ph) 时可用；其它情况灰态禁用
  if(runBtn && !S.running){
    const okPh = !!(selectedClip() && selectedClip().ph);
    runBtn.disabled = !okPh;
    runBtn.title = okPh ? '运行生成：按当前空视频素材时长与 AI生成页参数真生成' : '请先在时间轴选中一个空视频素材';
    runBtn.style.opacity = okPh ? '' : '.45';
    runBtn.style.filter = okPh ? '' : 'grayscale(.6)';
  }
  if(!el){
    el = document.createElement('span');
    el.id = 'genChip'; el.className = 'gen-chip tl-prio';
    el.title = '点击快捷设置：比例 · 短边 · 时长 · 声音（与采样页同步）';
    const host = (runBtn && runBtn.parentElement) || document.querySelector('.tl-a');
    if(host){ if(runBtn && runBtn.parentElement === host) host.insertBefore(el, runBtn); else host.appendChild(el); }
    el.addEventListener('click', e => { e.stopPropagation(); toggleGenPop(); });
  }
  const c = selectedClip() || (typeof findFrameClipAt === 'function' ? findFrameClipAt(S.playT) : null);
  if(!c){ el.classList.add('off'); el.innerHTML = '<span class="gc-none">未选中</span>'; closeGenPop(); return; }
  el.classList.remove('off');
  const g = ensureGenParams(c);
  const SND = { generate: ['🔊', '生成声音'], none: ['🔇', c.driveAudio ? '无声（音频驱动）' : '无声'], forced: ['🎵', '原声（沿用参考视频原片声音）'] };
  const [ic, tip] = SND[g.request.audio] || SND.generate;
  const shortSide = Math.min(g.width, g.height);
  el.innerHTML = '<b>' + esc(g.ratio) + '</b> · ' + shortSide + ' · ' + Number(c.dur).toFixed(1) + 's'
    + ' <span class="spk' + (g.request.audio === 'none' ? ' mute' : '') + '" title="声音：' + esc(tip) + '">' + ic + '</span>';
  if(window.ClipKit && window.ClipKit.syncSampleFromClip) window.ClipKit.syncSampleFromClip(c);
  if(window.updateGenPop) window.updateGenPop(c);
}
window.ensureGenParams = ensureGenParams;
window.updateGenChip = updateGenChip;

/* ================= 胶囊快捷设置浮窗（深色主题 · 胶囊正上方 · 不挤压布局 · 三者联动） ================= */
const GEN_RATIOS = ['9:16', '3:4', '1:1', '4:3', '16:9', '21:9'];
const GEN_BASE = {
  '9:16': ['480x832', '720x1280'], '3:4': ['480x640', '960x1280'], '1:1': ['640x640', '960x960'],
  '4:3': ['640x480', '1280x960'], '16:9': ['864x480', '1280x720', '1920x1080'], '21:9': ['1280x548', '1920x822']
};
window.TELA_GEN_BASE = GEN_BASE;
const GEN_SHORT_TIERS = [480, 544, 640, 720, 736, 864, 1080, 1088];
const GEN_TICKS = [5, 10, 15, 20, 30, 45, 60];
function genShortOptions(ratio){
  const [a, b] = String(ratio || '16:9').split(':').map(Number);
  const map = new Map();
  (GEN_BASE[ratio] || []).forEach(s => { const [w, h] = s.split('x').map(Number); map.set(Math.min(w, h), s); });
  if(a && b) GEN_SHORT_TIERS.forEach(short => {
    if(map.has(short)) return;
    const long = Math.round((short * Math.max(a, b) / Math.min(a, b)) / 32) * 32;
    map.set(short, a >= b ? (long + 'x' + short) : (short + 'x' + long));
  });
  return [...map.entries()].sort((x, y) => x[0] - y[0]); // [[short, 'WxH'], ...]
}
function genFramesForSec(sec){
  const s = Math.max(1, Math.min(15, Number(sec) || 5)); // 模型硬上限 15 秒（360 帧）
  return Math.min(360, 5 + 17 * Math.ceil((s * 24 - 5) / 17));
}
function genCanForced(c){
  if(!c || c.driveAudio || c.ph) return false;
  const f = c.file || c.cfile || (c.versions && c.versions[c.cur]) || '';
  return c.mediaKind === 'vid' || /\.(mp4|mov|webm|m4v)$/i.test(String(f));
}
function genPopHtml(c){
  const g = ensureGenParams(c), r = g.request;
  const short = Math.min(g.width, g.height), opts = genShortOptions(g.ratio);
  const ratioBtns = GEN_RATIOS.map(k => '<button type="button" class="gp-btn' + (k === g.ratio ? ' on' : '') + '" data-gp="ratio" data-v="' + k + '">' + k + '</button>').join('')
    + '<button type="button" class="gp-btn' + (GEN_RATIOS.indexOf(g.ratio) < 0 ? ' on' : '') + '" data-gp="custom">自定义</button>';
  const shortBtns = opts.map(([sh, sz]) => '<button type="button" class="gp-btn' + (sh === short ? ' on' : '') + '" data-gp="short" data-v="' + sz + '" title="' + sz + '">' + sh + '</button>').join('');
  const sec = +c.dur || 5, frames = Math.round(sec * 24);
  const snd = [
    ['generate', '生成声音'], ['none', c.driveAudio ? '无声（音频驱动）' : '无声'], ['forced', genCanForced(c) ? '原声' : '原声（无带声参考）']
  ].map(([k, lb]) => '<button type="button" class="gp-btn' + (r.audio === k ? ' on' : '') + '" data-gp="audio" data-v="' + k + '"' + (k === 'forced' && !genCanForced(c) ? ' disabled' : '') + (c.driveAudio && k !== 'none' ? ' disabled' : '') + '>' + lb + '</button>').join('');
  return '<div class="gen-pop-hd"><span>快捷生成设置</span><span class="gp-sub">' + esc(g.ratio) + ' · ' + short + '</span>'
    + '<button type="button" class="gp-rst" data-gp="reset" title="恢复该片段默认参数">重置</button><button type="button" class="gp-x" data-gp="close" title="关闭">✕</button></div>'
    + '<div class="gp-sec">比例</div><div class="gp-grid cols4">' + ratioBtns + '</div>'
    + '<div class="gp-custom" data-gp-custom hidden><input type="text" data-gp="cratio" placeholder="如 16:9" value="' + esc(g.ratio) + '"><button type="button" class="gp-btn" data-gp="apply-ratio">应用</button></div>'
    + '<div class="gp-sec">分辨率<span class="gp-val">短边 ' + short + '</span></div><div class="gp-grid cols4">' + shortBtns + '</div>'
    + '<div class="gp-sec">时长<span class="gp-val">' + (c.driveAudio ? '音频驱动·只能缩短' : '秒') + '</span></div>'
    + '<div class="gp-dur"><input type="range" data-gp="secRange" min="1" max="' + (c.driveAudio ? sec.toFixed(2) : 15) + '" step="0.1" value="' + sec + '"><input type="number" data-gp="secNum" min="1" max="' + (c.driveAudio ? sec.toFixed(2) : 60) + '" step="0.1" value="' + sec + '"></div>'
    + '<div class="gp-ticks">' + GEN_TICKS.map(t => '<button type="button" data-gp="tick" data-v="' + t + '"' + (c.driveAudio && t > sec + 0.05 ? ' disabled' : '') + '>' + t + 's</button>').join('') + '</div>'
    + '<div class="gp-frames">生成 <b>' + frames + '</b> 帧（按 5+17k 规律取整，' + (frames / 24).toFixed(2) + 's）</div>'
    + '<div class="gp-sec">声音</div><div class="gp-grid">' + snd + '</div>';
}
function closeGenPop(){
  const pop = $('genPop'), chip = $('genChip');
  if(pop) pop.hidden = true;
  if(chip) chip.classList.remove('open');
}
function positionGenPop(){
  const pop = $('genPop'), chip = $('genChip'); if(!pop || !chip || pop.hidden) return;
  const cr = chip.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  const top = cr.top - pr.height - 6 >= 8 ? cr.top - pr.height - 6 : Math.min(window.innerHeight - pr.height - 8, cr.bottom + 6);
  const left = Math.max(8, Math.min(cr.left, window.innerWidth - pr.width - 8));
  pop.style.top = Math.round(top) + 'px'; pop.style.left = Math.round(left) + 'px';
}
function openGenPop(){
  const c = selectedClip() || (typeof findFrameClipAt === 'function' ? findFrameClipAt(S.playT) : null);
  if(!c) return;
  let pop = $('genPop');
  if(!pop){ pop = document.createElement('div'); pop.id = 'genPop'; pop.className = 'gen-pop'; document.body.appendChild(pop); }
  pop.innerHTML = genPopHtml(c);
  pop.hidden = false;
  const chip = $('genChip'); if(chip) chip.classList.add('open');
  positionGenPop();
  const range = pop.querySelector('[data-gp="secRange"]'), num = pop.querySelector('[data-gp="secNum"]');
  const setSec = v => {
    const sec = Math.max(1, Math.min(15, parseFloat(v) || 5));
    if(range) range.value = sec; if(num) num.value = sec;
    const fr = pop.querySelector('.gp-frames'); if(fr) fr.innerHTML = '生成 <b>' + genFramesForSec(sec) + '</b> 帧（按 5+17k 规律取整，' + (genFramesForSec(sec) / 24).toFixed(2) + 's）';
  };
  if(range) range.oninput = () => setSec(range.value);
  if(num) num.oninput = () => setSec(num.value);
  pop.onclick = e => {
    const b = e.target.closest('[data-gp]'); if(!b) return;
    e.stopPropagation();
    const act = b.dataset.gp, val = b.dataset.v;
    if(act === 'close'){ closeGenPop(); return; }
    if(act === 'custom'){ const box = pop.querySelector('[data-gp-custom]'); if(box) box.hidden = !box.hidden; return; }
    if(act === 'apply-ratio'){
      const inp = pop.querySelector('[data-gp="cratio"]');
      const m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(inp ? inp.value : '');
      if(!m){ toast('比例格式应为 宽:高，如 16:9'); return; }
      applyGenPop({ ratio: m[1] + ':' + m[2] }); return;
    }
    if(act === 'tick'){ setSec(val); applyGenPop({ seconds: +val }); return; }
    if(act === 'ratio') applyGenPop({ ratio: val });
    else if(act === 'short') applyGenPop({ size: val });
    else if(act === 'audio') applyGenPop({ audio: val });
    else if(act === 'reset') applyGenPop({ reset: true });
  };
  pop.addEventListener('change', e => {
    if(e.target.matches('[data-gp="secRange"],[data-gp="secNum"]')) applyGenPop({ seconds: parseFloat(e.target.value) });
  });
}
function toggleGenPop(){
  const pop = $('genPop');
  if(pop && !pop.hidden) closeGenPop(); else openGenPop();
}
function applyGenPop(patch){
  const c = selectedClip() || (typeof findFrameClipAt === 'function' ? findFrameClipAt(S.playT) : null);
  if(!c) return;
  if(window.ClipKit && window.ClipKit.applyGenPatch) window.ClipKit.applyGenPatch(patch, c);
  else { // clipkit 尚未就绪时的兜底（不依赖采样页）
    const g = ensureGenParams(c), r = g.request;
    if(patch.ratio){ const opts = genShortOptions(patch.ratio); r.size = opts[0] ? opts[0][1] : r.size; }
    if(patch.size) r.size = patch.size;
    if(patch.seconds) c.dur = Math.round((genFramesForSec(patch.seconds) / 24) * 1000) / 1000;
    if(patch.audio !== undefined) r.audio = patch.audio;
    if(window.layout) window.layout();
    updateGenChip();
  }
}
window.updateGenPop = function(c){
  const pop = $('genPop'); if(!pop || pop.hidden) return;
  if(!c) { closeGenPop(); return; }
  const active = document.activeElement;
  if(active && pop.contains(active) && (active.dataset.gp === 'secRange' || active.dataset.gp === 'secNum')) return; // 拖滑块中不重建 DOM
  pop.innerHTML = genPopHtml(c);
  positionGenPop();
};
window.closeGenPop = closeGenPop;
document.addEventListener('click', e => {
  if(!$('genPop') || $('genPop').hidden) return;
  const chip = $('genChip');
  if(!$('genPop').contains(e.target) && !(chip && chip.contains(e.target))) closeGenPop();
});
document.addEventListener('keydown', e => { if(e.key === 'Escape') closeGenPop(); });
window.addEventListener('resize', positionGenPop);
updateGenChip();
/* W2b/R4：时间轴与参数面的真实用户交互统一显式标脏给 M2 自动保存（不碰 tela-store.js）。
   仅监听真实 DOM 事件，还原/初始化不触发，故不会形成回写循环；650ms 防抖合并。 */
['click', 'input', 'change', 'keydown'].forEach(ev => {
  document.addEventListener(ev, () => {
    if(window.TelaStore && typeof window.TelaStore.markDirty === 'function') window.TelaStore.markDirty();
  }, true);
});

/* ================= 自由框选 / 跨轨多选（视频 + 音频 + 字幕） =================
   空白按住拖动 ≥5px 拉出青色选框 → 与矩形有交集/被包含的「个体」全部选中（打组合的整组算一个体）；
   普通框选 = 替换；Ctrl 框选 = 叠加；Shift 框选 = 减去；点击空白 = 清空所有选中。 */
function tlSelCandidates(m){
  const hitSet = new Set(), cr = $('tlCanvas').getBoundingClientRect();
  const hit = r => r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom;
  // 视频块（DOM 真实矩形）
  document.querySelectorAll('#tlCanvas .clip[data-id]').forEach(d => {
    const id = d.dataset.id;
    const c = S.clips.concat(S.clips2).find(x => String(x.id) === String(id));
    if(!c || c.disabled) return;
    const key = trackKeyOf(c); if(tkLocked(key) || tkHidden(key)) return;
    if(hit(d.getBoundingClientRect())) hitSet.add(c);
  });
  // 音频块（canvas 绘制，按数据算矩形）
  (S.auds || []).forEach(a => {
    const lane = audLaneOf(a), key = audKeyOf(lane);
    if(tkLocked(key) || tkHidden(key)) return;
    const host = lane === 0 ? $('aTrack') : $('aTrack' + (lane + 1));
    if(!host) return;
    const hr = host.getBoundingClientRect();
    const r = { left: cr.left + a.start * S.zoom, right: cr.left + (a.start + a.dur) * S.zoom, top: hr.top + 4, bottom: hr.top + hr.height - 4 };
    if(hit(r)) hitSet.add(a);
  });
  // 字幕块
  document.querySelectorAll('#tlCanvas .tl-sub-chunk[data-id]').forEach(d => {
    const s = (S.subs || []).find(x => String(x.id) === String(d.dataset.id));
    if(!s || tkLocked('sub') || tkHidden('sub')) return;
    if(hit(d.getBoundingClientRect())) hitSet.add(s);
  });
  // 命中成员映射到「个体」：未打组块各自一个体，打组合的整组合并为一个体
  const seen = new Set(), units = [];
  hitSet.forEach(x => { const u = tlUnitOf(x); if(u && !seen.has(u.key)){ seen.add(u.key); units.push(u); } });
  return units;
}
function applyTlSelection(hits, mode){
  const total = tlSelectUnits(hits, mode);
  const selClip = S.clips.concat(S.clips2).filter(x => x.sel).length;
  const selAud = S.auds.filter(x => x.sel).length;
  const selSub = S.subs.filter(x => x.sel).length;
  const unitN = tlUnits().filter(u => u.members.some(m => m.sel)).length;
  if(mode === 'replace' && unitN > 1) toast('已框选 ' + unitN + ' 个个体（视频 ' + selClip + ' · 音频 ' + selAud + (selSub ? ' · 字幕 ' + selSub : '') + '）· 可整组拖动 / Ctrl+C / Delete');
  else if(mode === 'add') toast('已叠加框选 ' + hits.length + ' 个个体，当前共 ' + unitN + ' 个');
  else if(mode === 'subtract') toast('已从选中移除 ' + hits.length + ' 个个体，剩余 ' + unitN + ' 个');
  return total;
}
window.applyTlSelection = applyTlSelection;
window.tlMarqueeHits = tlSelCandidates;
(function wireTlMarquee(){
  const cv = $('tlCanvas'), host = $('tlScroll') || cv; if(!cv || !host) return;
  host.addEventListener('pointerdown', e => {
    if(e.button !== 0 || TL_MODE !== 'select') return;
    // 块/标尺/播放头交给各自原有处理器（拖动/裁剪/单选/播放头），不抢事件
    if(e.target.closest && e.target.closest('.clip,.join,.clip-slot,.tl-sub-chunk,.tl-mark,.tl-drop-ghost,#playhead,.tl-ruler')) return;
    // 音频轨：命中音频块时交给 wireAudioLane（选中/拖动/裁剪），轨道空白才进入框选
    const atEl = e.target.closest && e.target.closest('.tl-atrack');
    if(atEl){
      const cr = cv.getBoundingClientRect(), lane = Number(atEl.dataset.lane || 0), x = e.clientX - cr.left;
      if((S.auds || []).some(a => audLaneOf(a) === lane && x >= a.start * S.zoom && x <= (a.start + a.dur) * S.zoom)) return;
    }
    // 屏蔽 tl-group.js 旧框选，统一由本模块接管
    e.stopImmediatePropagation();
    // 时间轴右侧完全空白、最底部轨道下方空白同样允许拉框；单击(<5px)只清选中、不拉框
    const inTrack = e.target.closest && e.target.closest('.tl-vtrack,.tl-vtrack2,.tl-atrack,.tl-strack');
    if(inTrack && inTrack.closest('.tl-vtrack,.tl-vtrack2') && window.ClipKit) window.ClipKit.onEmptySelect();
    const x0 = e.clientX, y0 = e.clientY;
    const mode = (e.ctrlKey || e.metaKey) ? 'add' : e.shiftKey ? 'subtract' : 'replace';
    let active = false, box = null;
    const mv = ev => {
      if(!active && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if(!active){
        active = true;
        ensureTlAudStyle();
        box = document.createElement('div'); box.className = 'tl-marquee';
        box.style.position = 'fixed'; document.body.appendChild(box);
      }
      const l = Math.min(x0, ev.clientX), t = Math.min(y0, ev.clientY), r = Math.max(x0, ev.clientX), b = Math.max(y0, ev.clientY);
      box.style.left = l + 'px'; box.style.top = t + 'px';
      box.style.width = (r - l) + 'px'; box.style.height = (b - t) + 'px';
    };
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if(box) box.remove();
      if(!active){
        if(mode !== 'replace') return;
        tlClearSelection();
        if(inTrack && inTrack.closest('.tl-vtrack,.tl-vtrack2')) startScrub(ev);
        return;
      }
      const hits = tlSelCandidates({ left: Math.min(x0, ev.clientX), right: Math.max(x0, ev.clientX), top: Math.min(y0, ev.clientY), bottom: Math.max(y0, ev.clientY) });
      applyTlSelection(hits, mode);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }, true);
  window.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ const b = document.querySelector('.tl-marquee'); if(b) b.remove(); }
  });
})();

/* 多选成员（视频/音频/字幕）收集：自动跳过锁定/隐藏轨与停用片段 */
function tlSelectedRefs(){
  const out = [];
  S.clips.concat(S.clips2).forEach(c => { const k = trackKeyOf(c); if(c.sel && !c.disabled && !tkLocked(k) && !tkHidden(k)) out.push({ kind: 'clip', ref: c, orig: Number(c.start) || 0 }); });
  S.auds.forEach(a => { const k = audKeyOf(audLaneOf(a)); if(a.sel && !tkLocked(k) && !tkHidden(k)) out.push({ kind: 'aud', ref: a, orig: Number(a.start) || 0 }); });
  S.subs.forEach(s => { if(s.sel && !tkLocked('sub') && !tkHidden('sub')) out.push({ kind: 'sub', ref: s, orig: Number(s.start) || 0 }); });
  return out;
}
window.tlSelectedRefs = tlSelectedRefs;

/* 批量拖动：拖任意一个已选成员 → 整组按相同位移平移，保留吸附/防重叠/一次撤销 */
function startBatchClipDrag(c, tkKey, e){
  const group = tlSelectedRefs();
  if(group.length < 2) return;
  e.preventDefault(); e.stopPropagation();
  const startX = e.clientX, orig = c.start, snapBefore = tlSnapshot();
  let moved = false, delta = 0;
  const onMove = ev => {
    const dx = ev.clientX - startX;
    if(Math.abs(dx) > 3) moved = true;
    if(!moved) return;
    let ns = Math.max(0, orig + dx / S.zoom);
    if(window.TLPrefs && TLPrefs.autoSnap !== false){ const sn = computeSnapStart(c, ns); if(sn){ ns = sn.start; showTlSnapLine(sn.line); } else hideTlSnapLine(); }
    if(tkKey === 'v1' && window.TLPrefs && TLPrefs.magnetMain !== false) ns = Math.round(ns * 10) / 10;
    let d = ns - orig;
    const minOrig = Math.min.apply(null, group.map(g => g.orig));
    if(minOrig + d < 0) d = -minOrig;
    delta = Math.round(d * 1000) / 1000;
    S._skipPackMain = true; // 实时平移阶段不让 packMain 把主轨拽回去
    group.forEach(g => { g.ref.start = Math.round((g.orig + delta) * 1000) / 1000; });
    layout();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    S._skipPackMain = false; hideTlSnapLine();
    // 没真拖动就不重建 DOM（否则 click 事件丢失，Ctrl+单击无法切换多选）
    if(!moved){ return; }
    if(Math.abs(delta) < 0.05){ layout(); return; }
    pushUndo('批量拖动 ' + group.length + ' 项', snapBefore);
    S.clips2.slice().sort((a, b) => a.start - b.start).forEach(c2 => resolveNoOverlap(S.clips2.filter(x => x !== c2), c2));
    (S.auds || []).slice().sort((a, b) => a.start - b.start).forEach(a => { const l = audLaneOf(a); resolveNoOverlap(S.auds.filter(x => x !== a && audLaneOf(x) === l), a); });
    layout();
    toast('已整组拖动 ' + group.length + ' 项，位移 ' + (delta > 0 ? '+' : '') + delta.toFixed(1) + 's');
  };
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
}

/* ================= 统一「个体」选中模型（视频/图片/占位/音频/字幕/组合） =================
   个体 = 未打组的单个素材块，或同一 groupId 的全部成员（整体算一个个体）。
   普通单击 = 只选一个个体；Ctrl+单击 = 逐个体切换；框选 = 与矩形有交集/被包含的个体全选；
   普通框选替换 / Ctrl 框选叠加 / Shift 框选减去；点击空白处 = 清空所有选中。 */
function tlAllItems(){ return (S.clips || []).concat(S.clips2 || [], S.auds || [], S.subs || []); }
function tlKindOf(x){ return (S.auds || []).indexOf(x) >= 0 ? 'aud' : (S.subs || []).indexOf(x) >= 0 ? 'sub' : 'clip'; }
function tlUnitOf(item){
  if(!item) return null;
  const gid = item.groupId ? String(item.groupId) : null;
  const members = gid ? tlAllItems().filter(x => x.groupId && String(x.groupId) === gid) : [item];
  return { key: gid ? 'g:' + gid : tlKindOf(item) + ':' + item.id, members, group: !!gid };
}
function tlUnits(){ const seen = new Set(), out = []; tlAllItems().forEach(x => { const u = tlUnitOf(x); if(u && !seen.has(u.key)){ seen.add(u.key); out.push(u); } }); return out; }
function tlClearSelection(){ tlAllItems().forEach(x => { x.sel = false; }); layout(); if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace(); return 0; }
function tlSelectUnits(units, mode){
  mode = mode || 'replace';
  if(mode === 'replace') tlAllItems().forEach(x => { x.sel = false; });
  (units || []).forEach(u => {
    if(!u) return;
    const isSel = u.members.some(m => m.sel);
    const on = mode === 'subtract' ? false : mode === 'toggle' ? !isSel : true;
    u.members.forEach(m => { m.sel = on; });
  });
  layout();
  if(window.ClipKit && window.ClipKit.refreshFace) window.ClipKit.refreshFace();
  return tlAllItems().filter(x => x.sel).length;
}
window.tlAllItems = tlAllItems; window.tlUnitOf = tlUnitOf; window.tlUnits = tlUnits;
window.tlClearSelection = tlClearSelection; window.tlSelectUnits = tlSelectUnits;
