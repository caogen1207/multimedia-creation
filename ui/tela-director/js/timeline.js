'use strict';
/* ================= 时间轴（核心，1:1 复刻） ================= */

/* ---------- 总布局 ---------- */
function layout(){
  S.total = Math.max(50, S.clips.concat(S.clips2).reduce((m, c) => Math.max(m, c.start + c.dur), 0)); // P17：时间轴总长 = 两条视频轨最远终点
  $('tlCanvas').style.width = (S.total * S.zoom) + 'px';
  renderRuler();
  renderClips();
  drawWave();
  renderSubs(); // P6：字幕小块随布局刷新
  positionPlayhead();
  updateInfo();
}

/* ---------- 标尺 ---------- */
function renderRuler(){
  const r = $('tlRuler');
  r.innerHTML = '';
  let step = 5;
  if(S.zoom >= 40) step = 1;
  else if(S.zoom >= 20) step = 2;
  else if(S.zoom < 8) step = 10;
  for(let t = 0; t <= S.total; t += step){
    const m = document.createElement('span');
    m.className = 'tick';
    m.style.left = (t * S.zoom) + 'px';
    m.textContent = fmtClock(t);
    r.appendChild(m);
  }
}

/* ---------- 片段轨（P17：主轨 + 轨道2 双轨；轨道2 空槽接受媒体架拖拽） ---------- */
function renderClips(){
  const vMain = $('vTrack'), vSub = $('vTrack2');
  vMain.innerHTML = '';
  if(vSub) vSub.innerHTML = '';
  if(!S.clips.length){ // P18：空时间轴引导（剪映式"拖素材开始创作"）
    vMain.innerHTML = '<div class="tl-guide">&#9995; 把素材拖到这里开始创作 · 或点时间轴上的「＋」添加一段</div>';
  }
  renderTrackClips(vMain, S.clips, 0);
  if(vSub){
    if(!S.clips2.length) vSub.innerHTML = '<div class="tl-empty-slot">&#8623; 轨道 2 · 空轨槽：从媒体架把素材拖到这里自动落段</div>'; // P17：空轨常显、可接受落段
    renderTrackClips(vSub, S.clips2, S.clips.length);
  }
  updateToolStates();
}
function renderTrackClips(v, list, numBase){
  list.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'clip' + (c.sel ? ' sel' : '') + (c.gen ? ' gen' : ' empty');
    d.style.left = (c.start * S.zoom) + 'px';
    d.style.width = Math.max(c.dur * S.zoom - 2, 10) + 'px';
    if(c.tone != null && window.ClipToneFilter) d.style.filter = window.ClipToneFilter(c.tone); // P26：片段配色滤镜（色点排选中的色调）
    let inner = '';
    if(c.gen && c.versions.length) inner += '<img src="' + c.versions[c.cur] + '">';
    inner += '<span class="cnum">' + (numBase + i + 1) + '</span>'
      + '<span class="cname">' + esc(c.name || ('段' + (i + 1))) + '</span>'; // P20：左端名字徽章（剪映片段两端有名字+时长）
    inner += '<span class="clab">' + (c.gen ? 'v' + (c.cur + 1) + '/' + c.versions.length : 'v0/0') + '</span>';
    inner += '<span class="cdur">' + c.dur.toFixed(1) + 's</span>'; // P20：右端时长徽章
    if(c.gen && c.versions.length > 1) inner += '<span class="cv" title="切换版本（V）">V</span>';
    if(!c.gen) inner += '<span class="miss">缺1采</span>';
    if(c.tags && c.tags.length) inner += '<span class="ctag">' + c.tags[0] + '</span>';
    d.innerHTML = inner;
    d.dataset.id = c.id; // clipkit 右键菜单靠 DOM 反查片段
    d.onclick = () => selectClip(c.id);
    d.ondblclick = () => { if(c.gen) previewClip(c); };
    v.appendChild(d);

    // 接帧条（同一轨相邻两段都已生成且接帧数>0 时显示）
    if(i < list.length - 1){
      const nxt = list[i + 1];
      if(c.join > 0 && c.gen && nxt.gen){
        const j = document.createElement('div');
        j.className = 'join';
        j.style.left = (nxt.start * S.zoom - 5) + 'px';
        j.title = '接帧 ' + c.join + ' 帧 @ ' + fmtClock(nxt.start);
        j.innerHTML = '<span class="jlb">' + c.join + 'f</span>';
        v.appendChild(j);
      }
    }
  });
  updateToolStates();
}

/* P7/P22：工具条可用态随选中变化——不适用的按钮置灰留位、不消失（剪映式），tooltip 已有 title 悬停即显 */
function updateToolStates(){
  const has = !!selectedClip();
  ['toolVer', 'toolDup', 'toolDel'].forEach(id => {
    const b = $(id);
    if(b) b.classList.toggle('off', !has);
  });
}

/* ---------- 音频波形轨 ---------- */
/* P15：真波形——带 url 的音频用 WebAudio 解码一次并缓存峰值（fetch/解码异步，就绪后重画；失败保持伪波形） */
const ClipPeaks = {}; // 峰值缓存（按 aud id）
let _actx = null;
function requestPeaks(a){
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
        ClipPeaks[a.id] = pk;
        drawWave();
      })
      .catch(() => { }); // 解不了就留着合成伪波形，不报错打断界面
  } catch { }
}
function drawWave(){
  const cv = $('waveCv');
  const AH = Math.max(24, parseInt((getComputedStyle(document.documentElement).getPropertyValue('--atrackH') || '48'), 10) || 48); // P12：波形高度跟随 tlFit 分配的轨高（行高恒定，多出的内容走横向滚动）
  const w = Math.max(S.total * S.zoom, 10);
  cv.width = w; cv.height = AH;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, w, AH);
  const mid = AH / 2, half = AH * 0.42;

  // 每段音频画波形（P15：真素材走真峰值重绘，演示段保持合成伪波形）
  S.auds.forEach(a => {
    const rnd = mulberry32(a.seedn);
    const x0 = a.start * S.zoom, x1 = (a.start + a.dur) * S.zoom;
    g.fillStyle = 'rgba(52,211,153,.85)';
    const pk = ClipPeaks[a.id];
    if(pk){
      const bw = Math.max((x1 - x0) / pk.length - 1, 1);
      for(let i = 0; i < pk.length; i++){
        const amp = Math.max(pk[i] * half, 1);
        g.fillRect(x0 + (x1 - x0) * i / pk.length, mid - amp, bw, amp * 2);
      }
    } else {
      for(let x = x0; x < x1; x += 3){
        const env = Math.sin((x - x0) / Math.max(x1 - x0, 1) * Math.PI);
        const amp = (0.2 + rnd() * 0.8) * env * half;
        g.fillRect(x, mid - amp, 2, amp * 2);
      }
      if(a.url) requestPeaks(a); // 真素材：触发一次异步解码
    }
    if(a.sel){ g.strokeStyle = 'rgba(34,211,238,.95)'; g.lineWidth = 1.5; } else { g.strokeStyle = 'rgba(52,211,153,.4)'; g.lineWidth = 1; } // 选中音频段青色描边（与片段选中态同色板）
    g.strokeRect(x0 + .5, 2.5, x1 - x0 - 1, AH - 5);
  });

  // 无音频区域画虚线框
  const sorted = [...S.auds].sort((a, b) => a.start - b.start);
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

/* ---------- 播放头与信息 ---------- */
/* ---------- P6：字幕轨（逐句小块，点小块 → 文案台字幕面；右键空白 → 空时间轴菜单可添加字幕） ---------- */
function renderSubs(){
  const st = $('sTrack');
  if(!st) return;
  st.innerHTML = '';
  S.subs.forEach(s => {
    const d = document.createElement('div');
    d.className = 'tl-sub-chunk' + (s.sel ? ' sel' : '');
    d.style.left = (s.start * S.zoom) + 'px';
    d.style.width = Math.max(s.dur * S.zoom - 2, 24) + 'px';
    d.textContent = s.text || '（空字幕）';
    d.dataset.id = s.id;
    d.onclick = e => {
      e.stopPropagation();
      S.subs.forEach(x => x.sel = (x === s));
      renderSubs();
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
  const net = all.filter(c => c.gen).reduce((s, c) => s + c.dur, 0);
  $('netDur').textContent = fmtDur(net);
  $('frameNo').textContent = Math.round(S.playT * FPS);
  $('timeSec').textContent = S.playT.toFixed(2) + 's';
  const fr = parseInt($('inpDur').value, 10) || 0;
  $('durSec').textContent = (fr / FPS).toFixed(3);
}

function selectClip(id){
  let found = false;
  [S.clips, S.clips2].forEach(arr => arr.forEach(c => { c.sel = (c.id === id); if(c.sel) found = true; }));
  renderClips();
  updateInfo();
  if(window.ClipKit) window.ClipKit.onSelect(found ? selectedClip() : null); // P21：选片段 → 文案台原位换脸（画面/音频面），不开新窗
}
function selectedClip(){
  return S.clips.find(c => c.sel) || S.clips2.find(c => c.sel) || null;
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
  st.querySelectorAll('img,video').forEach(n => n.remove());
  $('stagePh').style.display = 'none';
  $('stageMeta').style.display = 'block';
  $('stageSteps').style.display = 'block';
  $('stageSteps').textContent = '步数：6/6';
  const im = document.createElement('img');
  im.src = c.versions[c.cur];
  st.appendChild(im);
}

/* ---------- 缩放 ---------- */
function setZoom(z){
  S.zoom = Math.max(4, Math.min(80, z));
  const p = $('zoomPct'); // P4：缩放百分比（18px/秒 = 100%，剪映式滑杆读数）
  if(p) p.textContent = Math.round(S.zoom / 18 * 100) + '%';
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

/* ---------- 播放 / 暂停 ---------- */
let _raf = null, _lastT = 0;
function setPlayT(t){
  S.playT = Math.max(0, Math.min(S.total, t));
  positionPlayhead();
  updateInfo();
}
function togglePlay(){
  S.playing = !S.playing;
  $('btnPlay').innerHTML = S.playing ? '&#10074;&#10074;' : '&#9654;';
  if(S.playing){
    _lastT = performance.now();
    _raf = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(_raf);
  }
}
function tick(now){
  if(!S.playing) return;
  const dt = (now - _lastT) / 1000;
  _lastT = now;
  let t = S.playT + dt;
  if(t >= S.total){ t = S.total; S.playing = false; $('btnPlay').innerHTML = '&#9654;'; }
  setPlayT(t);
  if(S.playing) _raf = requestAnimationFrame(tick);
}
$('btnPlay').onclick = togglePlay;

/* ---------- 拖动播放头 ---------- */
function startScrub(e){
  const rect = $('tlCanvas').getBoundingClientRect();
  const set = ev => setPlayT((ev.clientX - rect.left) / S.zoom);
  set(e);
  const move = ev => set(ev);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
$('tlRuler').addEventListener('pointerdown', startScrub);
$('vTrack').addEventListener('pointerdown', e => {
  if(e.target.closest('.clip') || e.target.closest('.join')) return;
  if(window.ClipKit) window.ClipKit.onEmptySelect(); // P21：点时间轴空白 → 时间轴属性面（同窗换脸）
  startScrub(e);
});

/* ---------- 上/下一段 ---------- */
function jumpSeg(dir){
  const bounds = S.clips.concat(S.clips2).map(c => c.start).sort((a, b) => a - b); // P17：跳段合并两轨边界
  let target = null;
  if(dir > 0){
    target = bounds.find(b => b > S.playT + 0.01);
  } else {
    const prev = bounds.filter(b => b < S.playT - 0.01);
    target = prev.length ? prev[prev.length - 1] : 0;
  }
  if(target != null) setPlayT(target);
}
$('btnPrevSeg').onclick = () => jumpSeg(-1);
$('btnNextSeg').onclick = () => jumpSeg(1);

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
  const arr = S.clips; // 新段加在主轨（轨道2 由拖拽落素材生成）
  const c = selectedClip();
  const inMain = c && trackOf(c) === arr ? c : null;
  const i = inMain ? arr.indexOf(inMain) : arr.length - 1;
  const start = inMain ? inMain.start + inMain.dur : (arr.length ? Math.max.apply(null, arr.map(x => x.start + x.dur)) : 0);
  arr.forEach(x => x.sel = false);
  arr.splice(i + 1, 0, { id: uid(), start, dur: 10, versions: [], cur: -1, gen: false, join: 39, tags: [], sel: true });
  shiftAfter(arr, i + 1);
  layout();
  toast('已在当前段后添加一段');
};

/* ---------- 删除段 ---------- */
$('toolDel').onclick = () => {
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  const arr = trackOf(c);
  const i = arr.indexOf(c);
  arr.splice(i, 1);
  if(arr.length) arr[Math.min(i, arr.length - 1)].sel = true;
  layout();
  toast('已删除当前段');
};

/* ---------- 添加音频 ---------- */
$('toolAud').onclick = () => {
  S.auds.push({ id: uid(), start: S.playT, dur: 6, seedn: uid() * 7919 });
  drawWave();
  toast('已在播放头处添加音频（音频跟素材走）');
};
$('btnAudHead').onclick = () => toast('音频轨：音频会直接跟素材走');

/* v3：顶行「⋮」参数面板开合（原参数条 + 1采2采 + 起播/角色收进面板；点面板外自动关） */
$('tlMenuBtn').onclick = (e) => { e.stopPropagation(); const m = $('tlMenuPanel'); m.hidden = !m.hidden; };
document.addEventListener('click', (e) => {
  const m = $('tlMenuPanel');
  if(!m.hidden && !m.contains(e.target) && e.target !== $('tlMenuBtn')) m.hidden = true;
});

/* ---------- 1采/2采 切换 ---------- */
function setPass(p){
  S.pass = p;
  $('pass1').classList.toggle('on', p === 1);
  $('pass2').classList.toggle('on', p === 2);
  $('passBanner').classList.toggle('show', p === 2);
  $('paramRow').classList.toggle('locked', p === 2);
  $('runState').textContent = '已完成 · 当前：' + (p === 2 ? '二采' : '一采');
}
$('pass1').onclick = () => setPass(1);
$('pass2').onclick = () => setPass(2);

/* ---------- 时长微调（17n+5） ---------- */
function stepDur(dir){
  const inp = $('inpDur');
  let v = parseInt(inp.value, 10) || 260;
  v = Math.max(22, v + dir * 17);
  inp.value = v;
  updateInfo();
}
$('durUp').onclick = () => stepDur(1);
$('durDn').onclick = () => stepDur(-1);
$('inpDur').oninput = updateInfo;

/* ---------- 接帧数 ---------- */
$('selJoin').onchange = () => {
  const c = selectedClip();
  const v = parseInt($('selJoin').value, 10);
  if(c){ c.join = v; renderClips(); }
};

/* ---------- 快捷键 ---------- */
document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if(tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
  if(e.code === 'Space'){ e.preventDefault(); togglePlay(); }
  else if(!e.ctrlKey && !e.metaKey && (e.key === 'v' || e.key === 'V')){ cycleVersion(); } // 带 Ctrl 的 V（粘贴）归 clipkit
  else if(e.key === 'Delete' || e.key === 'Backspace'){ $('toolDel').click(); }
});

/* ---------- P17：媒体架卡片拖到时间轴 → 自动建段落段（剪映：拖入空轨槽自动新建轨道落段） ---------- */
function tlDropHandlers(){
  [{ el: $('vTrack'), arr: S.clips }, { el: $('vTrack2'), arr: S.clips2 }].forEach(z => {
    if(!z.el) return;
    z.el.addEventListener('dragover', e => {
      if(!e.dataTransfer || [...(e.dataTransfer.types || [])].indexOf('application/x-tela-asset') < 0) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      z.el.classList.add('tl-drop-hot');
    });
    z.el.addEventListener('dragleave', () => z.el.classList.remove('tl-drop-hot'));
    z.el.addEventListener('drop', e => {
      z.el.classList.remove('tl-drop-hot');
      let raw = '';
      try { raw = e.dataTransfer.getData('application/x-tela-asset'); } catch { }
      if(!raw) return;
      e.preventDefault(); e.stopPropagation();
      let a = null;
      try { a = JSON.parse(raw); } catch { return; }
      addFromAsset(a, z.arr);
    });
  });
}
function addFromAsset(a, arr){
  [S.clips, S.clips2].forEach(x => x.forEach(c => c.sel = false));
  if(a.kind === 'aud'){
    S.auds.forEach(x => x.sel = false);
    S.auds.push({ id: uid(), start: S.playT, dur: 6, seedn: uid() * 7919, name: a.name, url: a.url, sel: true });
    drawWave(); updateInfo();
    toast('音频素材「' + a.name + '」已落音频轨（跟素材走）');
    return;
  }
  const start = arr.length ? Math.max.apply(null, arr.map(c => c.start + c.dur)) : 0;
  arr.push({ id: uid(), start, dur: 10, versions: [a.url], cur: 0, gen: true, join: 39, tags: [], name: a.name, srcId: a.id, sel: true });
  layout();
  toast('素材「' + a.name + '」已落' + (arr === S.clips ? '主轨' : '轨道 2'));
}
tlDropHandlers();
