'use strict';
/* ================= 运行（真实生成 · 异步任务 + 监视器实时预览/进度倒计时/取消） ================= */
/* 收集本次 AI 生成实际引用的参考素材（首尾帧图 / 驱动音频 / 多参参考图 / 视频转视频原视频）。
   与「是否加入时间轴」无关，只记真正喂给模型的输入素材，写进同名 JSON 侧车与片段 genRefs。 */
function collectGenRefs(c, g){
  const out = [], seen = new Set();
  const put = (url, name, kind) => {
    if(!url || seen.has(url)) return;
    seen.add(url);
    const hit = (S.all || []).find(a => a.url === url || (name && a.name === name));
    out.push({ id: hit ? hit.id : (name || url), url, name: name || (hit && hit.name) || '',
      kind: kind || (hit && hit.kind) || 'img' });
  };
  if(c){
    if(c.headSlot && c.headSlot.img) put(c.headSlot.img, c.headSlot.name || '首帧图', 'img');
    if(c.tailSlot && c.tailSlot.img) put(c.tailSlot.img, c.tailSlot.name || '尾帧图', 'img');
    if(c.driveAudio && c.driveAudio.url) put(c.driveAudio.url, c.driveAudio.name, 'aud');
    (c.refs || []).forEach(r => put(r.url, r.name, r.kind || 'img'));
  }
  const rq = (g && g.request) || {};
  if(rq.firstFrame) put(rq.firstFrame, '', 'img');
  if(rq.lastFrame) put(rq.lastFrame, '', 'img');
  if(Array.isArray(rq.reference_images)) rq.reference_images.forEach(u => put(typeof u === 'string' ? u : (u && u.url), '', 'img'));
  if(rq.source_video) put(rq.source_video, '', 'vid');
  return out;
}
$('btnRun').onclick = async () => {
  if(S.running) return;
  const GI = (window.GenInfo = window.GenInfo || {});
  const c = selectedClip();
  const sb = $('scriptBox');
  // 提示词以「AI生成→提示词」页的 #scriptBox 当前值为准；空串必须被校验拦下，不回退成片段旧 prompt 掩盖问题
  const prompt = (sb && sb.value) || (typeof S !== 'undefined' && typeof S.scriptText === 'string' ? S.scriptText : '') || ((c && c.genParams && c.genParams.prompt) || '');
  if(location.protocol === 'file:'){
    toast('file:// 下无生成后端，请在 DSH 插件网页中打开导演台后运行');
    return;
  }
  const post = (obj) => fetch('/api/qwen-studio/tela-gen', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj)
  }).then(async r => {
    let j = {}; try { j = await r.json(); } catch { throw new Error('后端返回非 JSON（HTTP ' + r.status + '，可能未重载插件）'); }
    if(!r.ok || !j.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; if(j.missing) e.missing = j.missing; if(j.logFile) e.logFile = j.logFile; throw e; }
    return j;
  });
  const showMissing = (missing) => {
    alert('生成参数未配置完整，请逐项检查：\n- ' + missing.join('\n- '));
    Object.assign(GI, { status: 'error', log: '参数未配置完整：' + missing[0], updatedAt: new Date().toISOString() });
    if(window.renderGenInfo) window.renderGenInfo();
    $('runState').textContent = '参数未配置完整';
  };
  // 启用条件：必须选中空视频素材；生成帧数=选中空素材时长（钳 1..360 帧，模型最长 15 秒）
  if(!c || !c.ph){ toast('请先在时间轴选中一个空视频素材'); return; }
  const g0 = (window.ensureGenParams && c) ? window.ensureGenParams(c) : (c && c.genParams) || {};
  g0.request = g0.request || {};
  g0.request.frames = Math.max(1, Math.min(360, Math.round((Number(c.dur) || 0) * 24)));
  const payloadCheck = {
    action: 'render', prompt, title: g0.title || '', shotType: g0.shotType || 'video',
    engine: g0.engine, profile: g0.profile, request: g0.request
  };
  try {
    // action 必须放最后：payloadCheck 自带 action:'render'，放前面会被覆盖导致校验从未发出
    const v = await post(Object.assign({}, payloadCheck, { action: 'gen-validate' }));
    if(v.missing && v.missing.length){
      showMissing(v.missing);
      return;
    }
  } catch(e){ toast('参数校验失败：' + e.message); return; }
  // T10：真正开始生成之前，先给空的首/尾帧图片占位符自动截取「前面紧邻视频」的最后一帧（保留原逻辑）
  try {
    if(window.TelaSlots && typeof window.TelaSlots.fillEmptySlotsByRun === 'function'){
      const cap = await window.TelaSlots.fillEmptySlotsByRun();
      if(cap && (cap.captured || cap.blank || cap.failed)){
        const ps = [];
        if(cap.captured) ps.push('自动截取 ' + cap.captured + ' 个空占位符的末帧');
        if(cap.blank) ps.push(cap.blank + ' 个前面不是视频保持空');
        if(cap.failed) ps.push(cap.failed + ' 个截帧失败（保持空）');
        toast('首尾帧占位符：' + ps.join(' · '));
      }
    }
  } catch (e) { toast('首尾帧自动截帧出错：' + String((e && e.message) || e) + '（保持空占位继续生成）'); }
  const g = (window.ensureGenParams && c) ? window.ensureGenParams(c) : (c && c.genParams) || {};
  const genRefs = collectGenRefs(c, g);
  if(c) c.genRefs = genRefs; // 片段上同步保存，供媒体架「引用」页识别
  const payload = {
    action: 'render',
    prompt,
    title: g.title || '',
    shotType: g.shotType || 'video',
    references: genRefs,
    engine: g.engine, profile: g.profile, request: g.request
  };
  S.running = true;
  $('btnRun').disabled = true;
  const rb1 = $('runBadge'); if(rb1){ rb1.textContent = '运行中'; rb1.style.color = 'var(--amber)'; }
  $('runState').textContent = '运行中…';
  // 异步真生成：不再显示全屏遮罩，监视器大窗展示实时采样预览与小字进度
  Object.assign(GI, {
    status: 'running', prompt: '', cmd: [], request: (g.request || null),
    log: '正在调用本机 tela 引擎真实生成（一次一镜），请稍候…', out: '', sidecar: '', dur: null, wallMs: null,
    updatedAt: new Date().toISOString()
  });
  if(window.renderGenInfo) window.renderGenInfo();
  const progEl = $('genProgress'), progTxt = $('genProgressText'), cancelBtn = $('genCancelBtn');
  const pvTag = $('genPreviewTag');
  let pv = null; // 独立采样预览播放器：仅生成中动态创建，结束后移除，不干扰 #stage video 选择器
  let pollTimer = null, pvTimer = null, pvStep = '', pvUrl = '', pvDead = false, stopped = false;
  const stopUi = () => {
    stopped = true;
    clearInterval(pollTimer); clearInterval(pvTimer);
    if(progEl) progEl.hidden = true;
    if(cancelBtn) cancelBtn.hidden = true;
    if(pv){ try { pv.pause(); pv.removeAttribute('src'); } catch(e){} if(pv.parentNode) pv.parentNode.removeChild(pv); pv = null; }
    if(pvTag) pvTag.hidden = true;
    if(pvUrl){ try { URL.revokeObjectURL(pvUrl); } catch(e){} pvUrl = ''; }
    pvStep = '';
  };
  const finish = async (j) => {
    const url = (window.TelaStore && window.TelaStore.mediaUrl)
      ? window.TelaStore.mediaUrl(j.rel || ('视频/' + j.file)) : (j.url || '');
    // 原地更新当前片段（不追加 versions、不在时间轴后面新增片段）
    if(c){
      c.versions = [url]; c.cur = 0; c.gen = true;
      c.srcId = j.file; c.mediaKind = 'vid'; c.name = j.file.replace(/\.mp4$/i, '');
      if(Array.isArray(j.references)) c.genRefs = j.references;
      if(j.dur){ c.dur = Math.round(j.dur * 24) / 24; c.srcDur = j.dur; }
      if(window.packMain) window.packMain();
      if(window.renderClips) renderClips();
      if(window.updateInfo) updateInfo();
      if(window.TelaStore && typeof window.TelaStore.markDirty === 'function') window.TelaStore.markDirty();
    }
    try { if(window.ClipKit && window.ClipKit.captureCaseCover) window.ClipKit.captureCaseCover(url, c); } catch(e){ }
    try { if(window.mediaReloadAssets) await window.mediaReloadAssets(); } catch(e){ }
    try {
      if(window.previewAsset) window.previewAsset({ kind: 'vid', url, name: c ? c.name : j.file });
      else {
        const st = $('stage');
        st.querySelectorAll('img,video,audio').forEach(n => { if(n.id !== 'genPreview') n.remove(); });
        const v = document.createElement('video'); v.src = url; v.muted = true; v.playsInline = true; v.controls = false;
        st.appendChild(v);
      }
    } catch(e){ }
    Object.assign(GI, {
      status: 'done', cmd: j.cmd || [], request: (j.plan && j.plan.request) || g.request || null,
      log: [j.stdout, j.stderr].filter(Boolean).join('\n') || '生成完成',
      out: j.out || '', sidecar: j.sidecar || '', dur: j.dur, wallMs: j.wallMs,
      updatedAt: new Date().toISOString()
    });
    $('runState').textContent = '完成 · 已更新当前片段';
    toast('生成完成：' + j.file + '（已更新当前片段与媒体架）');
  };
  const fail = (e) => {
    if(e && e.missing && e.missing.length){ showMissing(e.missing); return; }
    const msg = String((e && e.message) || e) + (e && e.logFile ? ('\n运行日志：' + e.logFile) : '');
    Object.assign(GI, { status: 'error', log: msg, updatedAt: new Date().toISOString() });
    $('runState').textContent = '生成失败';
    toast('生成失败：' + String((e && e.message) || e));
  };
  try {
    const started = await post(payload);
    const jobId = started.jobId;
    if(progEl){ progEl.hidden = false; progTxt.textContent = '加载模型…'; }
    if(cancelBtn) cancelBtn.hidden = false;
    if(cancelBtn) cancelBtn.onclick = async () => {
      try { await post({ action: 'gen-cancel', jobId }); toast('已取消生成'); } catch(e){ toast('取消失败：' + e.message); }
    };
    await new Promise((resolve) => {
      const tick = async () => {
        if(stopped) return;
        let st;
        try { st = await post({ action: 'gen-status', jobId }); } catch(e){ return; }
        if(stopped) return;
        if(progTxt){
          const est = st.estimatedText ? ('预计 ' + st.estimatedText) : '首次运行，暂无预估';
          const tail = st.status === 'done' ? '完成'
            : st.status === 'error' ? (st.canceled ? '已取消' : '失败')
            : (st.slow ? '比预计的慢，还在跑' : (st.etaText ? '约剩 ' + st.etaText : '计算中…'));
          progTxt.textContent = [st.stage + (st.pct != null ? ' ' + st.pct + '%' : ''),
            '已用 ' + (st.elapsedText || '00:00') + ' · ' + est, tail].join('\n');
        }
        if(st.status === 'done' || st.status === 'error'){
          stopUi();
          if(st.status === 'done'){ try { await finish(st); } catch(e){ fail(e); } }
          else fail(st);
          resolve();
        }
      };
      const pvTick = async () => {
        if(stopped || pvDead) return;
        try {
          const r = await fetch('/api/qwen-studio/tela-gen', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'gen-preview', jobId, have: pvStep })
          });
          if(stopped) return;
          if(r.status === 404){ pvDead = true; return; } // tela 无预览能力：优雅降级
          if(r.status !== 200) return;
          const step = r.headers.get('x-step') || '', steps = r.headers.get('x-steps') || '?';
          const blob = await r.blob();
          if(stopped) return;
          pvStep = step;
          if(pvUrl){ try { URL.revokeObjectURL(pvUrl); } catch(e){} }
          pvUrl = URL.createObjectURL(blob);
          if(!pv || !pv.isConnected){
            pv = document.createElement('video');
            pv.id = 'genPreview'; pv.muted = true; pv.loop = true; pv.playsInline = true; pv.preload = 'none';
            const stEl = $('stage'); if(stEl) stEl.appendChild(pv);
          }
          pv.src = pvUrl; pv.play().catch(() => {});
          if(pvTag){ pvTag.hidden = false; pvTag.textContent = '采样预览 · 第 ' + (step || '?') + '/' + steps + ' 步'; }
        } catch(e){ }
      };
      pollTimer = setInterval(tick, 1200); tick();
      pvTimer = setInterval(pvTick, 2500); pvTick();
    });
  } catch(e){
    stopUi(); fail(e);
  } finally {
    stopUi();
    S.running = false;
    if(window.updateGenChip) window.updateGenChip(); else $('btnRun').disabled = false;
    const rb2 = $('runBadge'); if(rb2){ rb2.textContent = '空闲'; rb2.style.color = ''; }
    $('overlay').classList.remove('show');
    if(window.renderGenInfo) window.renderGenInfo();
  }
};

/* D2②：导出单真实过滤停用片段（derived from S：gen && !disabled）；
   注意导出演算仍是本地演示 toast（没有后端/文件产出），过滤逻辑真实生效在 buildExportPlan/S.lastExportPlan */
function buildExportPlan(){
  const list = S.clips.concat(S.clips2).filter(c => c.gen && !c.disabled);
  return list.map((c, i) => ({
    order: i + 1, clipId: c.id, track: S.clips.indexOf(c) >= 0 ? 'v1' : 'v2',
    start: c.start, dur: c.dur, cur: c.cur, name: c.name || null,
  }));
}
window.buildExportPlan = buildExportPlan;
const _btnExport = $('btnExport'); // 需求③：保持在 #btnPlMenu 后面，点击「保存：导出当前段」功能不变
if(_btnExport) _btnExport.onclick = () => {
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  if(c.disabled) return toast('该片段已停用，不计入导出');
  S.lastExportPlan = buildExportPlan().filter(x => x.clipId === c.id);
  toast('导出当前段（演示）：' + c.dur.toFixed(1) + 's 已列入导出单');
};
const _btnExportAll = $('btnExportAll'); // 将被移除，空值保护
if(_btnExportAll) _btnExportAll.onclick = () => {
  const plan = buildExportPlan();
  S.lastExportPlan = plan;
  if(!plan.length) return toast('没有可导出的已生成片段（停用片段不计入导出）');
  toast('合并导出：' + plan.length + ' 段 · 净 ' + fmtDur(plan.reduce((s, x) => s + x.dur, 0)) + '（演示：已停用片段已过滤）');
};

/* v3：监视器顶行「覆写」图标钮——点击循环 覆盖→续接→首尾帧（原运行条上的「运行方式」下拉收进这里） */
const RUN_MODES = ['覆盖', '续接', '首尾帧'];
if(!S.runMode) S.runMode = 0;
const _btnMode = $('btnMode'); // 将被移除，空值保护
if(_btnMode) _btnMode.onclick = () => {
  S.runMode = (S.runMode + 1) % RUN_MODES.length;
  _btnMode.title = '覆写（点击切换：' + RUN_MODES.join(' → ') + '）当前：' + RUN_MODES[S.runMode];
  _btnMode.classList.toggle('on', S.runMode !== 0);
  toast('运行方式：' + RUN_MODES[S.runMode]);
};

/* ================= V 播放器改造（剪映式） =================
   V1 标题（左上）：选中时间轴对象 →「播放器-时间线0n」；点素材库素材 →「正在预览-视频/图片/音频」。
   V3 底部条：左下 时间码 时:分:秒:帧 / 总时长 · 正中 ▶播放（从时间轴顶行搬来）· 右下 缩放(适应/50/100/200)+全屏。 */
function tlNumber(){
  /* G2 返修：n 必须是「当前时间线在所有时间线中的序号」——优先取序号体系 S.tlIndex（timeline.js 维护、含当前活动条，
     并镜像 localStorage qstudio.tl.ord 以便刷新后仍是同一序号）；没有序号体系时才退回从名字里抠数字。 */
  try {
    if(window.Timelines && typeof window.Timelines.index === 'function'){
      const ord = Number(window.Timelines.index());
      if(Number.isFinite(ord) && ord >= 1) return String(Math.round(ord)).padStart(2, '0');
    }
  } catch (e) { }
  let ord = NaN; try { ord = Number(localStorage.getItem('qstudio.tl.ord')); } catch (e) { }
  if(Number.isFinite(ord) && ord >= 1) return String(Math.round(ord)).padStart(2, '0');
  const cur = (window.tlNameKey ? window.tlNameKey() : 'qstudio.tl.name');
  let nm = '';
  try { nm = localStorage.getItem(cur) || ''; } catch (e) { }
  const m = /(\d+)/.exec(nm);
  return m ? String(parseInt(m[1], 10)).padStart(2, '0') : '01';
}
function setPlayerTitle(kind, a){
  const el = $('plTitle');
  if(!el) return;
  if(kind === 'asset' && a){
    // 需求①：左上角显示「素材预览 + 文件名」
    el.textContent = '素材预览 ' + (a.name || '');
    el.dataset.mode = 'asset';
    el.style.display = '';
  } else {
    // 时间轴播放态不显示标题文案（保持播放区干净）；素材预览时才在左上角出现
    el.textContent = '';
    el.dataset.mode = 'timeline';
    el.style.display = 'none';
  }
}
window.setPlayerTitle = setPlayerTitle; // G2：timeline.js 新建/切换时间线后即时刷标题
// 需求③：播放器左下角时间码 = 分:秒:帧（mm:ss:ff @24fps，不显示小时）
function fmtTimecodeMSF(sec){
  const fps = (typeof FPS === 'number' && FPS > 0) ? FPS : 24;
  const totalF = Math.max(0, Math.round((Number(sec) || 0) * fps));
  const ff = totalF % fps, totalS = Math.floor(totalF / fps);
  const ss = totalS % 60, mm = Math.floor(totalS / 60);
  const p = n => String(n).padStart(2, '0');
  return p(mm) + ':' + p(ss) + ':' + p(ff);
}
window.fmtTimecodeMSF = fmtTimecodeMSF;
function buildPlayerBar(){
  const run = $('panelRun'); if(!run || run._vBuilt) return; run._vBuilt = true;
  const cbar = run.querySelector('.cbar');
  // 素材预览左上角标题：只在点击素材预览时显示「素材预览 文件名」；时间轴状态隐藏
  const t = document.createElement('span');
  t.id = 'plTitle'; t.className = 'pl-title'; t.dataset.mode = 'timeline'; t.style.display = 'none';
  if(cbar) cbar.insertBefore(t, cbar.firstChild);
  // V2 ≡ 菜单按钮：cbar 右端（保留原有 ≡ 菜单）
  const eq = document.createElement('button');
  eq.type = 'button'; eq.className = 'tb-ic pl-eq'; eq.id = 'btnPlMenu';
  eq.title = '播放器菜单：调色示波器（开启/关闭）· 导出静帧画面';
  eq.innerHTML = '≡';
  if(cbar) cbar.appendChild(eq);
  // V3 底部条
  const bar = document.createElement('div');
  bar.className = 'pl-bar'; bar.id = 'plBar';
  bar.innerHTML = '<span class="pl-time" id="plTime" title="播放头位置 / 时间轴总长（分:秒:帧 @24fps）">00:00:00 / 00:00:00</span>'
    + '<span class="pl-center"></span>'
    + '<span class="pl-right">'
    + '<button type="button" class="tb-ic" id="plZoomBtn" title="预览缩放：下拉选择 适应 / 50% / 100% / 200%">适应</button>'
    + '<button type="button" class="tb-ic" id="plFsBtn" title="全屏预览（再点或 Esc 退出）">⛶</button>'
    + '</span>';
  run.appendChild(bar);
  // ▶ 播放按钮从时间轴顶行搬到播放器正中（节点原样搬、原事件绑定保留）
  const play = $('btnPlay');
  if(play){ play.classList.add('pl-play'); bar.querySelector('.pl-center').appendChild(play); play.title = '播放 / 暂停（空格）：从当前帧开始'; }
  // 时间码实时刷新（250ms 轮询 + 拖动/步进由 setPlayT 触发的同周期内自然跟上）
  const tick = () => {
    const el = $('plTime'); if(!el) return;
    try {
      const cur = fmtTimecodeMSF(Math.max(0, Number(S.playT) || 0));
      const tot = fmtTimecodeMSF(Math.max(0, Number(S.total) || 0));
      el.textContent = cur + ' / ' + tot;
    } catch { }
    const z = $('plZoomBtn'); if(z && z._label) z.textContent = z._label;
  };
  setInterval(tick, 250); tick();
  // 需求⑤：预览缩放由「自动循环」改为下拉选择（适应 / 50% / 100% / 200%）
  const zb = $('plZoomBtn');
  if(zb) zb.onclick = ev => { ev.stopPropagation(); if($('plZoomPop')) closePlZoomPop(); else openPlZoomPop(); };
  const fs = $('plFsBtn');
  if(fs) fs.onclick = () => {
    const el = $('panelRun');
    try {
      if(document.fullscreenElement) document.exitFullscreen();
      else if(el && el.requestFullscreen) el.requestFullscreen();
      else toast('当前环境不支持全屏');
    } catch (e) { toast('全屏失败：' + String((e && e.message) || e)); }
  };
}
function closePlZoomPop(){ const m = $('plZoomPop'); if(m) m.remove(); }
function openPlZoomPop(){
  closePlZoomPop();
  const z = $('plZoomBtn'); if(!z) return;
  const r = z.getBoundingClientRect();
  const m = document.createElement('div');
  m.id = 'plZoomPop'; m.className = 'slot-menu';
  const opts = [['适应', 0], ['50%', 0.5], ['100%', 1], ['200%', 2]];
  m.innerHTML = '<div class="slot-menu-hd">预览缩放</div>' + opts.map(([lb]) =>
    '<button type="button" data-pz="' + lb + '">' + (z.textContent.trim() === lb ? '✓ ' : '　') + lb + '</button>').join('');
  m.addEventListener('click', e => e.stopPropagation());
  m.querySelectorAll('button').forEach(b => b.onclick = ev => {
    ev.stopPropagation();
    const lb = b.dataset.pz, hit = opts.find(x => x[0] === lb);
    closePlZoomPop();
    if(!hit || !z.isConnected) return;
    z._label = lb; z.textContent = lb;
    applyPreviewZoom(hit[1]);
    toast('预览缩放：' + lb + (hit[1] === 0 ? '（画面自适应窗口）' : ''));
  });
  document.body.appendChild(m);
  m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 140)) + 'px';
  m.style.top = Math.max(4, r.top - m.offsetHeight - 4) + 'px';
}
document.addEventListener('click', e => {
  const m = $('plZoomPop');
  if(m && !m.contains(e.target) && !(e.target && e.target.id === 'plZoomBtn')) closePlZoomPop();
});
document.addEventListener('keydown', e => { if(e.key === 'Escape') closePlZoomPop(); });
function applyPreviewZoom(scale){
  const st = $('stage'); if(!st) return;
  st.classList.toggle('pl-fit', !scale);
  [...st.querySelectorAll('img, video')].forEach(el => {
    el.style.transform = scale && scale !== 1 ? 'scale(' + scale + ')' : '';
  });
}
buildPlayerBar();
// V1：素材预览 → 标题换「正在预览-…」（包装 media.js 的 previewAsset，不动他人文件）
(function wrapPreviewAsset(){
  const _pa = window.previewAsset;
  if(typeof _pa === 'function' && !_pa._vWrapped){
    const w = function(a){ _pa(a); setPlayerTitle('asset', a); };
    w._vWrapped = true;
    window.previewAsset = w;
  }
})();
// W2a：视频「提示词」页激活时，标签库点标签直接追加进片段 genParams.prompt（其它情况仍走原 scriptBox）
(function wrapUseTag(){
  setTimeout(() => {
    const _ut = window.useTag;
    if(typeof _ut === 'function' && !_ut._gpWrapped){
      const w = function(name, cat){
        const ta = (document.querySelector('#paramFace [data-prompt-wrap] #scriptBox') || document.querySelector('[data-act="gprompt"]'));
        const pf = document.getElementById('paramFace');
        if(ta && pf && !pf.hidden && pf.contains(ta)){
          const c = (typeof selectedClip === 'function' && selectedClip());
          if(c && window.ensureGenParams){
            const g = window.ensureGenParams(c);
            const full = (typeof tagWrap === 'function') ? tagWrap(name, cat) : name;
            g.prompt = (g.prompt ? g.prompt + '\n' : '') + full;
            ta.value = g.prompt;
            // 同步进「已用」标签库（保持原 useTag 的标签库闭环，不重复写 scriptBox）
            if(typeof tagUsedHas === 'function' && !tagUsedHas(name, cat) && typeof TAGS !== 'undefined') TAGS.push([name, cat]);
            if(typeof renderTagCats === 'function') renderTagCats();
            if(typeof renderTagChips === 'function') renderTagChips();
            toast('已追加标签 ' + full + '（进片段提示词）');
            return;
          }
        }
        _ut(name, cat);
      };
      w._gpWrapped = true;
      window.useTag = w;
    }
  }, 0);
})();
// V1：时间轴上的任何操作 → 标题回「播放器-时间线0n」
document.addEventListener('pointerdown', e => {
  const tl = $('panelTl');
  if(tl && e.target && tl.contains(e.target)) setPlayerTitle('timeline');
  if(tl && e.target && tl.contains(e.target) && window.clearAssetPreview) window.clearAssetPreview(); // 需求①：点时间轴任意处 → 切回时间轴预览
}, true);

/* ================= V2：播放器「≡」菜单（调色示波器 / 导出静帧画面） ================= */
function closePlMenu(){ const m = $('plMenuPop'); if(m) m.remove(); }
function openPlMenu(){
  closePlMenu();
  const anchor = $('btnPlMenu'); if(!anchor) return;
  const r = anchor.getBoundingClientRect();
  const m = document.createElement('div');
  m.id = 'plMenuPop'; m.className = 'slot-menu';
  m.style.left = Math.max(4, Math.min(r.right - 220, window.innerWidth - 230)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  const scopeOn = !!$('plScopes');
  m.innerHTML = '<div class="slot-menu-hd">播放器菜单</div>'
    + '<button type="button" data-pm="scope-on">' + (scopeOn ? '　' : '✓ ') + '调色示波器 · 开启</button>'
    + '<button type="button" data-pm="scope-off">' + (scopeOn ? '✓ ' : '　') + '调色示波器 · 关闭</button>'
    + '<button type="button" data-pm="frame">导出静帧画面（保存到素材库「静帧」文件夹）</button>'
 + '<div class="slot-menu-note">示波器：波形图 Waveform + 矢量示波器 Vectorscope + RGB 分量/直方图，随当前预览帧实时绘制。</div>';
  m.addEventListener('click', e => e.stopPropagation());
  m.querySelectorAll('button').forEach(b => b.onclick = ev => {
    ev.stopPropagation(); closePlMenu();
    const a = b.dataset.pm;
    if(a === 'scope-on') setScopes(true);
    else if(a === 'scope-off') setScopes(false);
    else if(a === 'frame') exportStillFrame();
  });
  document.body.appendChild(m);
}
if($('btnPlMenu')) $('btnPlMenu').onclick = ev => { ev.stopPropagation(); if($('plMenuPop')) closePlMenu(); else openPlMenu(); };
document.addEventListener('click', e => { const m = $('plMenuPop'); if(m && !m.contains(e.target) && !(e.target && e.target.id === 'btnPlMenu')) closePlMenu(); });

/* 调色示波器：波形图 + 矢量示波器（当前预览帧像素实时绘制；file:// 画布污染时如实显示限制） */
let _scopeTimer = null;
function setScopes(on){
  const run = $('panelRun'); if(!run) return;
  if(!on){ const w = $('plScopes'); if(w) w.remove(); if(_scopeTimer){ clearInterval(_scopeTimer); _scopeTimer = null; } toast('调色示波器已关闭'); return; }
  if($('plScopes')) return;
  const w = document.createElement('div');
  w.id = 'plScopes'; w.className = 'pl-scopes';
  w.innerHTML = '<div class="pl-sc-hd">调色示波器</div>'
    + '<div class="pl-sc-box"><span>Waveform</span><canvas class="pl-sc-wave" width="180" height="86"></canvas></div>'
    + '<div class="pl-sc-box"><span>Vectorscope</span><canvas class="pl-sc-vec" width="86" height="86"></canvas></div>'
    + '<div class="pl-sc-box"><span>RGB 分量</span><canvas class="pl-sc-rgb" width="86" height="86"></canvas></div>'
    + '<div class="pl-sc-note"></div>';
  run.appendChild(w);
  drawScopes();
  _scopeTimer = setInterval(drawScopes, 220);
  toast('调色示波器已开启（随预览帧实时刷新）');
}
function drawScopes(){
  const w = $('plScopes'); if(!w) return;
  const note = w.querySelector('.pl-sc-note');
  const st = $('stage');
  const el = st && st.querySelector('video, img');
  const SW = 180, SH = 86, VW = 86;
  const wave = w.querySelector('.pl-sc-wave'), vec = w.querySelector('.pl-sc-vec'), rgb = w.querySelector('.pl-sc-rgb');
  const gw = wave.getContext('2d'), gv = vec.getContext('2d'), gr = rgb && rgb.getContext('2d');
  gw.fillStyle = '#0c0c11'; gw.fillRect(0, 0, SW, SH);
  gv.fillStyle = '#0c0c11'; gv.fillRect(0, 0, VW, VW);
  if(gr){ gr.fillStyle = '#0c0c11'; gr.fillRect(0, 0, VW, VW); }
  if(!el){ note.textContent = '当前没有可分析的画面'; return; }
  const off = document.createElement('canvas'); off.width = 96; off.height = 54;
  const go = off.getContext('2d', { willReadFrequently: true });
  let d = null;
  try { go.drawImage(el, 0, 0, 96, 54); d = go.getImageData(0, 0, 96, 54).data; }
  catch (e){ note.textContent = '同源限制：file:// 打开时浏览器禁止读取画面像素（通过插件网页打开可实时绘制）'; return; }
  note.textContent = '';
  gw.fillStyle = 'rgba(110,231,183,.5)';
  const histR = new Uint32Array(64), histG = new Uint32Array(64), histB = new Uint32Array(64);
  for(let x = 0; x < 96; x++){
    for(let y = 0; y < 54; y++){
      const i = (y * 96 + x) * 4;
      const Y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      gw.fillRect(x / 96 * SW, SH - 1 - (Y / 255) * (SH - 2), 1.6, 1.6);
      histR[Math.min(63, d[i] >> 2)]++; histG[Math.min(63, d[i + 1] >> 2)]++; histB[Math.min(63, d[i + 2] >> 2)]++;
    }
  }
  gv.strokeStyle = 'rgba(148,163,184,.35)';
  gv.beginPath(); gv.arc(VW / 2, VW / 2, VW / 2 - 4, 0, Math.PI * 2); gv.stroke();
  gv.beginPath(); gv.moveTo(VW / 2, 4); gv.lineTo(VW / 2, VW - 4); gv.moveTo(4, VW / 2); gv.lineTo(VW - 4, VW / 2); gv.stroke();
  gv.fillStyle = 'rgba(108,140,255,.55)';
  for(let p = 0; p < 96 * 54; p += 3){
    const i = p * 4;
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const Y = 0.299 * R + 0.587 * G + 0.114 * B;
    const U = 0.492 * (B - Y), V = 0.877 * (R - Y);
    gv.fillRect(VW / 2 + U / 128 * (VW / 2 - 6) - 0.8, VW / 2 + V / 128 * (VW / 2 - 6) - 0.8, 1.6, 1.6);
  }
  if(gr){
    // RGB 分量直方图（横轴 0–255 亮度分 64 桶，纵轴像素数归一化）
    const maxH = Math.max(1, ...histR, ...histG, ...histB);
    [['rgba(248,113,113,.7)', histR], ['rgba(110,231,183,.7)', histG], ['rgba(96,165,250,.7)', histB]].forEach(([col, arr]) => {
      gr.fillStyle = col;
      for(let k = 0; k < 64; k++){ const h = arr[k] / maxH * (VW - 10); gr.fillRect(5 + k * (VW - 10) / 64, VW - 4 - h, (VW - 10) / 64, h); }
    });
    gr.strokeStyle = 'rgba(148,163,184,.25)'; gr.beginPath(); gr.moveTo(5, VW - 4); gr.lineTo(VW - 5, VW - 4); gr.stroke();
  }
}

/* 导出静帧画面：当前预览帧 → PNG → 素材库根/静帧/<素材名>_第N帧.png（HTTP 同源走后端落盘；file:// 如实提示限制） */
async function exportStillFrame(){
  const st = $('stage');
  const el = st && st.querySelector('video, img');
  if(!el) return toast('当前没有可导出的画面（先选中/预览一个素材）');
  const frame = Math.max(0, Math.round((Number(S.playT) || 0) * FPS));
  const c = (typeof selectedClip === 'function' && selectedClip()) || (typeof findFrameClipAt === 'function' ? findFrameClipAt(S.playT) : null);
  const srcAttr = el.getAttribute('src') || '';
  let name = /^data:/i.test(srcAttr) ? ((c && c.name) || '画面') : (srcAttr.split('/').pop() || (c && c.name) || '画面');
  try { name = decodeURIComponent(name); } catch { }
  name = name.replace(/\.[a-z0-9]+$/i, '');
  const cv = document.createElement('canvas');
  cv.width = el.videoWidth || el.naturalWidth || 1280;
  cv.height = el.videoHeight || el.naturalHeight || 720;
  let dataUrl = '';
  try { cv.getContext('2d').drawImage(el, 0, 0, cv.width, cv.height); dataUrl = cv.toDataURL('image/png'); }
  catch (e){
    toast('导出静帧失败：file:// 打开时浏览器禁止读取画面像素，请通过插件网页使用');
    return;
  }
  const payload = { name, frame, dataUrl };
  try {
    const base = (window.TelaStore && window.TelaStore.apiUrl) ? window.TelaStore.apiUrl('x').replace(/x$/, '') : '/api/qwen-studio/tela-director/';
    const url = base.replace(/tela-director\/$/, 'tela-frame-export');
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if(!r.ok) throw new Error('HTTP ' + r.status);
    const out = await r.json();
    toast('静帧已保存：' + (out.path || out.name || '素材库「静帧」文件夹'));
  } catch (e) {
    const a = document.createElement('a');
    a.href = dataUrl; a.download = name + '_第' + frame + '帧.png';
    a.click();
    toast('后端接口不可用（' + String((e && e.message) || e) + '）· 已改为浏览器下载 PNG');
  }
}

/* —— P-perf 预热优化 · P3：播放/示波器状态不得随页面加载自动恢复 ——
   快照 buildSnapshot 只含 zoom/playT/pass/seed/trackState/trackSolo/scriptText，不含 playing/scopes；
   示波器仅由 ≡ 菜单 setScopes 启动（setInterval 220ms），播放 rAF 仅在 S.playing 为真时运行（timeline.js）。
   此处为双保险：load 完成后若 S.playing 仍为真则复位为 false 并恢复 ▶ 图标。 */
window.addEventListener('load', () => {
  try {
    if(typeof S !== 'undefined' && S.playing){
      S.playing = false;
      const b = document.getElementById('btnPlay');
      if(b) b.innerHTML = '&#9654;';
    }
  } catch(e){ /* S 未就绪则忽略 */ }
});
