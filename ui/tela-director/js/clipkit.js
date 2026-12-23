/* clipkit.js — 导演台「选择联动 + 右键菜单 + 溢出收纳」工具包（剪映 2026-12-23 借鉴：P21/P23/P24/P25/P26/P16/P10/P5）
 * 铁律：绝不新增第五面板窗——参数面在提示词窗内【原位换脸】（片段·画面 / 片段·音频 / 时间轴属性），四窗保持同级互不遮挡。
 * 三面换脸：选中视频片段→画面面；选中音频片段→音频面；点时间轴空白→属性面；点「提示词」页签回到文本面。
 * 右键菜单：共同骨架（重命名/删除 + 尾部通用组）+ 类型中部专属；菜单行右端标快捷键（兼新手教学）；▸ 是统一「子页入口」图标（面板头与菜单共用）。
 * 快捷键 Ctrl+C/V/D/A；标签行溢出时出现「≫」收纳按钮（被挤下的标签收进下拉）；混合配色用预设色点排（色点+自定义取色器）。
 * 形态：经典脚本 IIFE，仅暴露 window.ClipKit；须在 timeline.js 之后加载。
 */
(function () {
  'use strict';
  if (window.ClipKit) return;
  const $id = (id) => document.getElementById(id);
  const TL_NAME_KEY = "qstudio.tl.name";

  /* ---------- 样式（自注入，与 panewins/tdmenu 同形态；注入晚于 base/timeline.css，后写优先） ---------- */
  const css = document.createElement('style');
  css.textContent = [
    // P10：标签行改单行裁切（溢出由 ≫ 收纳按钮兜住），窄窗时先截标签、不截窗体
    '.filters{flex-wrap:nowrap; overflow:hidden; position:relative}',
    '.tagcats{flex-wrap:nowrap; overflow:hidden; position:relative}',
    '.script .tabs{overflow:hidden; position:relative}',
    '.ovf{position:absolute; right:2px; top:5px; z-index:8; background:#202027; border:1px solid var(--line); color:#aab3c5; border-radius:6px; padding:2px 8px; font-size:11px; cursor:pointer; display:none}',
    '.ovf:hover{border-color:var(--cyan); color:var(--cyan)}',
    '.ovf::before{content:""; position:absolute; left:-24px; top:-1px; bottom:-1px; width:24px; background:linear-gradient(90deg, transparent, #17171d)}',
    '.ovf-dd{position:fixed; z-index:72; background:#14151b; border:1px solid #303647; border-radius:9px; padding:6px; min-width:180px; display:flex; flex-direction:column; gap:1px; box-shadow:0 10px 26px rgba(0,0,0,.5)}',
    '.ovf-dd button{display:block; text-align:left; border:none; background:transparent; color:#ccd4e2; font-size:12px; padding:6px 9px; border-radius:6px; cursor:pointer}',
    '.ovf-dd button:hover{background:rgba(108,140,255,.16); color:#fff}',
    // P21：提示词窗内参数面
    '.pface{flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; gap:9px; padding:10px 12px}',
    '.pface[hidden]{display:none}',
    '.pf-group{border:1px solid var(--line); border-radius:9px; background:#101014; flex:none}',
    '.pf-hd{display:flex; align-items:center; gap:7px; padding:7px 11px; font-size:12px; font-weight:600; color:#c6cfdc; cursor:pointer; user-select:none}',
    '.pf-hd:hover{background:#16161c}',
    '.pf-hd .ck-arw{margin-left:auto; color:var(--dim2); font-size:11px; transition:transform .15s}',
    '.pf-group.closed .pf-body{display:none}',
    '.pf-group.closed .ck-arw{transform:rotate(-90deg)}',
    '.pf-row{display:flex; align-items:center; gap:8px; padding:6px 11px; border-top:1px dashed #23232a}',
    '.pf-row label{color:var(--dim); font-size:12px; min-width:74px; white-space:nowrap}',
    '.pf-row input[type=range]{flex:1; accent-color:var(--cyan); min-width:60px}',
    '.pf-row input[type=number]{width:68px}',
    '.pf-row input[type=text]{flex:1; min-width:0}',
    '.pf-row .rst{border:none; background:transparent; color:var(--dim2); cursor:pointer; font-size:13px; padding:2px 5px; border-radius:5px}',
    '.pf-row .rst:hover{color:var(--cyan); background:#1c1c22}',
    '.pf-row .val-txt{font-size:12px; color:var(--txt); font-family:Consolas,monospace}',
    '.pf-note{padding:6px 11px; color:var(--dim2); font-size:11px; border-top:1px dashed #23232a}',
    // P26：色点排
    '.toneDots{display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:2px 0}',
    '.toneDots i{width:18px; height:18px; border-radius:5px; cursor:pointer; border:1px solid #3a3a44; display:inline-block}',
    '.toneDots i.on{outline:2px solid var(--cyan); outline-offset:1px}',
    '.toneDots input[type=color]{width:26px; height:22px; padding:0; border:1px solid var(--line); border-radius:5px; background:#1c1c22; cursor:pointer}',
    '.tab-clip{color:var(--cyan) !important}',
    // P23-P25：右键菜单（共同骨架 + 快捷键列 + ▸ 子页入口）
    '.ctxm{position:fixed; z-index:72; min-width:248px; background:#14151b; border:1px solid #303647; border-radius:10px; padding:6px; box-shadow:0 12px 32px rgba(0,0,0,.55); display:flex; flex-direction:column; gap:1px}',
    '.ctxm[hidden]{display:none}',
    '.ctxm .hd{padding:3px 9px 6px; color:#8a93a6; font-size:11px}',
    '.ctxm button{display:flex; align-items:center; gap:8px; border:none; background:transparent; color:#ccd4e2; font-size:12.5px; padding:7px 9px; border-radius:7px; cursor:pointer; text-align:left; width:100%}',
    '.ctxm button:hover{background:rgba(108,140,255,.16); color:#fff}',
    '.ctxm button.dis{opacity:.38; cursor:not-allowed}',
    '.ctxm .ic{width:16px; text-align:center; opacity:.85}',
    '.ctxm .k{margin-left:auto; color:#7b8496; font-size:11px; padding-left:14px; white-space:nowrap}',
    '.ctxm .sep{height:1px; background:#2a2f3d; margin:5px 4px}',
    '.clip.drag-copy{outline:2px dashed var(--cyan); outline-offset:-2px; opacity:.9 !important}',
    // D2⑤：快捷键速查 overlay（fixed 浮层，不挤压布局）
    '.kbdov{position:fixed; inset:0; z-index:95; background:rgba(4,6,12,.62); display:flex; align-items:center; justify-content:center}',
    '.kbdov[hidden]{display:none}',
    '.kbd-card{width:min(720px,92vw); max-height:82vh; overflow:auto; background:#14151b; border:1px solid #303647; border-radius:14px; box-shadow:0 18px 50px rgba(0,0,0,.6); padding:16px 18px}',
    '.kbd-hd{display:flex; align-items:center; gap:10px; margin-bottom:10px}',
    '.kbd-hd b{font-size:15px; color:#eaf0ff}',
    '.kbd-hd span{font-size:11px; color:var(--dim)}',
    '.kbd-hd .kbd-x{margin-left:auto; border:1px solid var(--line); background:#1c1c22; color:#aab3c5; border-radius:7px; width:26px; height:24px; cursor:pointer}',
    '.kbd-hd .kbd-x:hover{color:#fff; border-color:var(--cyan)}',
    '.kbd-grid{display:grid; grid-template-columns:1fr 1fr; gap:4px 18px}',
    '@media(max-width:700px){.kbd-grid{grid-template-columns:1fr}}',
    '.kbd-row{display:flex; align-items:center; gap:8px; padding:6px 4px; border-bottom:1px dashed #23232a; font-size:12px; color:#c6cfdc}',
    '.kbd-row span{flex:1; min-width:0}',
    '.kbd-row kbd{flex:none; font:11px Consolas,monospace; color:var(--cyan); background:#1b1b24; border:1px solid #2f3345; border-radius:5px; padding:2px 7px; white-space:nowrap}',
  ].join('');
  document.head.appendChild(css);

  /* ================= P21：提示词窗三面换脸（窗内原位切换，不开新窗） ================= */
  let face = 'script', curClip = null, curAud = null, curSub = null, tabClip = null;

  function tabsInit(){
    const tabs = $id('scriptTabs'); if(!tabs) return;
    const bs = [...tabs.querySelectorAll('button')];
    bs.forEach((b, i) => { b.onclick = () => { if(i === 0) showFace('script'); else { if(window.PaneWins) PaneWins.tagsVisible(false); toast('「' + b.textContent + '」页签即将上线（演示占位）'); } }; });
    tabClip = document.createElement('button');
    tabClip.className = 'tab-clip'; tabClip.textContent = '▣ 片段'; tabClip.style.display = 'none';
    tabClip.onclick = () => showFace(face === 'audio' ? 'audio' : 'video');
    tabs.insertBefore(tabClip, bs[1] || null);
  }
  function markTabs(){
    const tabs = $id('scriptTabs'); if(!tabs) return;
    const bs = [...tabs.querySelectorAll('button')];
    const clipFace = face === 'video' || face === 'audio' || face === 'props' || face === 'subs';
    if(tabClip) tabClip.style.display = clipFace ? '' : 'none';
    bs.forEach(b => b.classList.remove('on'));
    if(!clipFace) bs[0] && bs[0].classList.add('on'); else tabClip && tabClip.classList.add('on');
  }
  function showFace(f){
    if(window.PaneWins) PaneWins.tagsVisible(f === 'script'); // v3批次B：标签库只在「提示词」页存在——切到片段/其它面即消失、空间归还提示词窗；回提示词页自动回来
    if(f === 'script'){ face = 'script'; $id('scriptBox').style.display = ''; $id('paramFace').hidden = true; markTabs(); return; }
    curClip = f === 'video' ? (curClip || selectedClip()) : curClip;
    face = f; renderFace();
    $id('scriptBox').style.display = 'none'; $id('paramFace').hidden = false; markTabs();
  }

  function group(title, bodyHtml, opts){ // opts.sub=true → 整组是 ▸ 子页入口（P25 统一符号）
    const sub = opts && opts.sub;
    return '<div class="pf-group' + (sub ? ' closed' : '') + '" data-group="' + title + '">'
      + '<div class="pf-hd"><span>' + title + '</span><span class="ck-arw">▸</span></div>'
      + (sub ? '' : '<div class="pf-body">' + bodyHtml + '</div>') + '</div>';
  }
  function row(label, ctrlHtml, resetAct){
    return '<div class="pf-row"><label>' + label + '</label>' + ctrlHtml
      + (resetAct ? '<button type="button" class="rst" data-reset="' + resetAct + '" title="恢复默认">↺</button>' : '') + '</div>';
  }
  function sliderPair(name, val, min, max, step, unit){ // P5：滑杆+数值框双向联动
    return '<input type="range" data-slider="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">'
      + '<input type="number" data-num="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span style="color:var(--dim);font-size:11px">' + (unit || '') + '</span>';
  }

  function videoFace(c){
    if(!c) return group('片段 · 画面', '<div class="pf-note">先在时间轴上点选一个片段。</div>');
    let html = row('名字', '<input type="text" data-act="clipname" value="' + esc(c.name || ('段' + (S.clips.indexOf(c) + 1))) + '">');
    html += row('时长', '<input type="number" data-act="clipdur" min="1" max="600" step="0.5" value="' + c.dur + '"><span style="color:var(--dim);font-size:11px">秒</span>');
    html += row('接帧', '<select data-act="clipjoin"><option value="39">◆ 39 帧</option><option value="24">◆ 24 帧</option><option value="0">◆ 0 帧</option></select>', 'join');
    html += row('种子', '<span class="val-txt">' + S.seed + '（全局 · 二采锁定）</span>');
    html += row('画布', '<select data-act="clipcanvas"><option>0.5 MP · 16:9 (960 x 544)</option><option>1 MP · 16:9 (1280 x 720)</option><option>2 MP · 16:9 (1920 x 1088)</option></select>');
    const body = html;
    let toneHtml = '<div class="toneDots">';
    TONES.forEach((t, i) => { toneHtml += '<i data-tone="' + i + '" style="background:' + t + '" title="色点 ' + (i + 1) + '"></i>'; });
    toneHtml += '<input type="color" data-act="clipcolor" title="自定义色" value="#4ec9b0"></div>';
    toneHtml += '<div class="pf-row"><label>已选色</label><span class="val-txt" data-act="tone-label">' + (c.tone != null ? String(c.tone) : '无') + '</span><button type="button" class="rst" data-reset="tone" title="去掉配色">↺</button></div>';
    const out = group('基础', body)
      + group('画面与色彩', toneHtml)
      + group('动画 ▸ 子页', '', { sub: true })
      + group('输出', row('导出本段', '<button type="button" class="btn" data-act="export">⤓ 导出</button>'));
    return out;
  }
  function audioFace(a){
    if(!a) return group('片段 · 音频', '<div class="pf-note">先在音频轨上点选一段音频。</div>');
    const volPct = Math.round((a.vol == null ? 1 : a.vol) * 100);
    // T2：音频段的真实可编辑项——名字 / 起始 / 时长 / 音量 / 淡入淡出全部落 S.auds 并回显
    let html = row('起点', '<input type="number" data-act="audstart" min="0" max="3600" step="0.1" value="' + a.start + '"><span style="color:var(--dim);font-size:11px">秒</span>');
    html += row('时长', '<input type="number" data-act="auddur" min="0.2" max="3600" step="0.1" value="' + a.dur + '"><span style="color:var(--dim);font-size:11px">秒</span>');
    html += row('音量', sliderPair('vol', volPct, 0, 200, 5, '%'), 'vol');
    html += row('淡入', sliderPair('fi', (a.fi == null ? 0.5 : a.fi), 0, 3, 0.1, '秒'), 'fi');
    html += row('淡出', sliderPair('fo', (a.fo == null ? 0.5 : a.fo), 0, 3, 0.1, '秒'), 'fo');
    html += row('响度归一', '<input type="checkbox" data-act="norm"' + (a.norm == null || a.norm ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">统一两段之间音量</span>');
    const body = '<div class="pf-row"><label>名字</label><input type="text" data-act="audname" value="' + esc(a.name || '配乐 ' + (S.auds.indexOf(a) + 1)) + '"></div>' + html;
    return group('基础', body)
      + group('编辑 ▸ 子页', '', { sub: true })
      + group('高级 ▸ 子页', '', { sub: true });
  }
  function propsFace(){
    const net = S.clips.filter(c => c.gen).reduce((s, c) => s + c.dur, 0);
    const name = localStorage.getItem(TL_NAME_KEY) || '时间轴 1';
    let html = row('时间轴名字', '<input type="text" data-act="tlname" value="' + esc(name) + '">');
    html += '<div class="pf-row"><label>总时长</label><span class="val-txt">' + fmtDur(net) + '</span></div>';
    html += '<div class="pf-row"><label>片段数</label><span class="val-txt">' + S.clips.length + ' 段</span></div>';
    html += '<div class="pf-row"><label>音频数</label><span class="val-txt">' + S.auds.length + ' 段</span></div>';
    html += '<div class="pf-row"><label>帧率</label><span class="val-txt">' + FPS + ' fps</span></div>';
    return group('时间轴 · 基础属性', html)
      + group('存储', '<div class="pf-note">本地自动保存 · 浏览器存储 qstudio.pw.tela.v1 / ' + TL_NAME_KEY + '（「工作区 → 保存布局」可命名多套）</div>');
  }

  /* P6：字幕面（点字幕小块 → 文本 + 起终编辑 + 增删；仍在提示词窗内，不开新窗） */
  function addSub(){
    if(tkLocked('sub')){ toast(tkLockName('sub')); return null; } // D1：锁定字幕轨不可新增
    if(window.pushUndo) window.pushUndo('添加字幕');
    const s = { id: uid(), start: S.playT, dur: 4, text: '新字幕', sel: true };
    S.clips.concat(S.clips2).forEach(c => { c.sel = false; });
    S.auds.forEach(a => { a.sel = false; });
    S.subs.forEach(x => x.sel = false);
    S.subs.push(s);
    curClip = null; curAud = null;
    curSub = s;
    if(typeof layout === 'function') layout(); else renderSubs(); // T1①：字幕轨空→有，自动出现
    toast('已在播放头处添加字幕');
    return s;
  }
  function subsFace(s){
    if(!s) return group('字幕 · 编辑', '<div class="pf-note">点字幕轨上的字幕小块，或时间轴空白右键 →「添加字幕」。</div>');
    let html = '<div class="pf-row"><label>文本</label><textarea data-act="subtext" rows="3" style="flex:1;min-height:56px;font-size:12px">' + esc(s.text) + '</textarea></div>';
    html += row('起点', '<input type="number" data-act="substart" min="0" max="600" step="0.5" value="' + s.start + '"><span style="color:var(--dim);font-size:11px">秒</span>');
    html += row('长度', '<input type="number" data-act="subdur" min="0.5" max="120" step="0.5" value="' + s.dur + '"><span style="color:var(--dim);font-size:11px">秒</span>');
    html += row('字号', '<input type="number" data-act="subfs" min="8" max="48" step="1" value="' + (Number(s.fs) || 12) + '"><span style="color:var(--dim);font-size:11px">px（时间轴小块同步）</span>');
    html += row('颜色', '<input type="color" data-act="subcolor" value="' + esc(s.color || '#bcd6e4') + '"><span style="color:var(--dim);font-size:11px">字幕文字颜色</span>');
    html += row('动作', '<button type="button" class="btn" data-act="subadd">＋ 加字幕</button><button type="button" class="btn" data-act="subdel">🗑 删这条</button>');
    return group('字幕 · 第 ' + (S.subs.indexOf(s) + 1) + ' 句', html);
  }

  function renderFace(){
    const pf = $id('paramFace'); if(!pf) return;
    // U4：原「⋮」参数面板 #tlMenuPanel（画布/时长/种子/1采2采/起播/角色…）挂进「时间轴属性」面原位显示，
    // 节点原样搬移保事件绑定；其它面先救出节点再清 innerHTML，避免被连坐清掉。
    const panel = $id('tlMenuPanel');
    if(panel && panel.parentElement === pf) pf.removeChild(panel);
    pf.innerHTML = face === 'video' ? videoFace(selectedClip()) : face === 'audio' ? audioFace(curAud) : face === 'subs' ? subsFace(curSub) : propsFace();
    if(panel){
      if(face === 'props'){ pf.appendChild(panel); panel.hidden = false; panel.classList.add('pf-params'); }
      else { panel.hidden = true; if(!panel.parentElement) document.body.appendChild(panel); }
    }
    bindFace(pf);
  }

  /* ---------- 参数面事件绑定（滑杆↔数值双向、组折叠、编辑落数据） ---------- */
  function bindFace(pf){
    pf.querySelectorAll('.pf-hd').forEach(hd => {
      hd.onclick = () => {
        const g = hd.parentElement;
        if(g.classList.contains('closed') && hd.parentElement.getAttribute('data-group').indexOf('▸') >= 0){ toast('「' + hd.textContent.replace('▸', '').trim() + '」子页即将上线（演示占位）'); return; }
        g.classList.toggle('closed');
      };
    });
    pf.querySelectorAll('[data-slider]').forEach(r => {
      const n = pf.querySelector('[data-num="' + r.dataset.slider + '"]');
      r.oninput = () => { if(n) n.value = r.value; commitSlider(r.dataset.slider, +r.value); };
      if(n) n.oninput = () => { r.value = n.value; commitSlider(r.dataset.slider, +n.value); };
    });
    pf.querySelectorAll('[data-reset]').forEach(b => {
      b.onclick = () => { const a = b.dataset.reset; if(a === 'tone' && curClip){ curClip.tone = null; renderClips(); renderFace(); toast('已去掉配色'); } else if(curAud){ curAud.vol = 1; curAud.fi = 0.5; curAud.fo = 0.5; renderFace(); if(typeof updateToolStates === 'function') updateToolStates(); toast('已恢复默认'); } };
    });
    pf.querySelectorAll('[data-act]').forEach(el => {
      const act = el.dataset.act;
      if(act === 'clipname'){ el.onchange = () => { const c = selectedClip(); if(!c) return; c.name = el.value.trim() || null; renderClips(); toast('片段已改名'); }; return; }
      if(act === 'clipdur'){ el.onchange = () => { const c = selectedClip(); if(!c) return; applyDur(c, parseFloat(el.value) || c.dur); toast('时长已改，后续段自动顺延'); }; return; }
      if(act === 'clipjoin'){ el.value = String((selectedClip() || { join: 39 }).join); el.onchange = () => { const c = selectedClip(); if(!c) return; c.join = parseInt(el.value, 10); renderClips(); $('selJoin').value = el.value; toast('接帧已设 ' + c.join + ' 帧'); }; return; }
      if(act === 'clipcanvas'){ const g = $('selCanvas'); el.value = g.value; el.onchange = () => { g.value = el.value; toast('画布已同步到参数条'); }; return; }
      if(act === 'clipcolor'){ el.oninput = () => { const c = selectedClip(); if(!c) return; c.tone = hexHue(el.value); renderClips(); const lb = pf.querySelector('[data-act="tone-label"]'); if(lb) lb.textContent = el.value; }; return; }
      if(act === 'export'){ el.onclick = () => $('btnExport').click(); return; }
      if(act === 'audname'){ el.onchange = () => { if(!curAud) return; curAud.name = el.value.trim() || null; toast('音频已改名'); }; return; }
      if(act === 'audstart'){ el.onchange = () => { if(!curAud) return; const v = Math.max(0, parseFloat(el.value) || 0); curAud.start = Math.round(v * 100) / 100; layout(); toast('音频起点已改：' + fmtDur(curAud.start)); }; return; }
      if(act === 'auddur'){ el.onchange = () => { if(!curAud) return; const v = Math.max(0.2, parseFloat(el.value) || curAud.dur); curAud.dur = Math.round(v * 100) / 100; layout(); toast('音频时长已改：' + curAud.dur.toFixed(2) + ' 秒'); }; return; }
      if(act === 'norm'){ el.onchange = () => { if(curAud) curAud.norm = el.checked; toast('响度归一（演示）：' + (el.checked ? '开' : '关')); }; return; }
      if(act === 'tlname'){ el.onchange = () => { const v = el.value.trim() || '时间轴 1'; try { localStorage.setItem(TL_NAME_KEY, v); } catch { } const chip = $('tlNameChip'); if(chip) chip.textContent = v; toast('时间轴名字已保存'); }; return; }
      if(act === 'subtext'){ el.oninput = () => { if(curSub){ curSub.text = el.value; renderSubs(); } }; return; }
      if(act === 'substart'){ el.onchange = () => { if(curSub){ curSub.start = Math.max(0, parseFloat(el.value) || 0); renderSubs(); } }; return; }
      if(act === 'subdur'){ el.onchange = () => { if(curSub){ curSub.dur = Math.max(0.5, parseFloat(el.value) || 0.5); renderSubs(); } }; return; }
      if(act === 'subfs'){ el.onchange = () => { if(curSub){ curSub.fs = Math.max(8, Math.min(48, parseInt(el.value, 10) || 12)); el.value = curSub.fs; renderSubs(); toast('字幕字号：' + curSub.fs + 'px'); } }; return; }
      if(act === 'subcolor'){ el.oninput = () => { if(curSub){ curSub.color = el.value; renderSubs(); } }; return; }
      if(act === 'subadd'){ el.onclick = () => { if(addSub()) renderFace(); }; return; }
      if(act === 'subdel'){ el.onclick = () => { if(tkLocked('sub')) return toast(tkLockName('sub')); if(!curSub) return; if(window.pushUndo) window.pushUndo('删除字幕'); S.subs = S.subs.filter(x => x !== curSub); curSub = null; layout(); if(face === 'subs') showFace(S.subs.some(x => x.sel) ? 'subs' : 'props'); toast('已删除该字幕' + (S.subs.length ? '' : ' · 字幕轨已空，自动隐藏')); }; return; }
    });
    pf.querySelectorAll('[data-tone]').forEach(dot => {
      const c = selectedClip();
      if(c && String(c.tone) === dot.dataset.tone) dot.classList.add('on');
      dot.onclick = () => { const cl = selectedClip(); if(!cl) return toast('未选中片段'); cl.tone = +dot.dataset.tone; renderClips(); renderFace(); };
    });
  }
  function commitSlider(name, v){
    if(!curAud) return;
    if(name === 'vol') curAud.vol = v / 100;
    if(name === 'fi') curAud.fi = v;
    if(name === 'fo') curAud.fo = v;
    if(typeof updateToolStates === 'function') updateToolStates(); // T2：音量拖到0时顶行静音钮同步点亮
  }
  function applyDur(c, nd){
    nd = Math.max(1, Math.min(600, nd));
    c.dur = nd;
    const arr = trackOf(c);
    shiftAfter(arr, arr.indexOf(c)); // P17：双轨解耦——按所在轨顺延
    layout(); renderFace();
  }

  /* ================= P26：预设色点 + hue 换算（片段滤镜演示落点） ================= */
  const TONES = ['#e2554f', '#f08c3a', '#f4c94a', '#5fb85f', '#38c6c9', '#4a8df0', '#8a6cf0', '#e46fb0', '#a4713d'];
  function hexHue(hex){
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); if(!m) return 0;
    const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if(d){ if(mx === r) h = 60 * (((g - b) / d) % 6); else if(mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); }
    return Math.round((h + 360) % 360);
  }
  function toneFilter(t){
    if(t == null) return '';
    const deg = typeof t === 'number' && t < TONES.length ? t * 40 : t; // 预设 0..8 → 每档 40°；自定义色 → 直接 hue 度数
    return 'hue-rotate(' + deg + 'deg) saturate(1.18)';
  }
  window.ClipToneFilter = toneFilter; // timeline.js 的 renderClips 读取（片段滤镜）

  /* ================= P23-P25：右键上下文菜单（共同骨架 + 类型中部 + 快捷键列 + ▸） ================= */
  const menu = document.createElement('div');
  menu.className = 'ctxm'; menu.hidden = true; document.body.appendChild(menu);
  function closeMenu(){ menu.hidden = true; }
  function itemHtml(it){
    if(it.sep) return '<div class="sep"></div>';
    const arw = it.sub ? '<span class="ck-arw">▸</span>' : '';
    return '<button type="button" class="' + (it.dis ? 'dis' : '') + '"><span class="ic">' + (it.ic || '·') + '</span><span>' + it.t + ' ' + arw + '</span>' + (it.k ? '<span class="k">' + it.k + '</span>' : '') + '</button>';
  }
  function openMenu(title, items, x, y){
    menu.innerHTML = '<div class="hd">' + title + '</div>' + items.map(itemHtml).join('');
    menu.hidden = false;
    menu.style.left = '0px'; menu.style.top = '0px';
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 6)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - h - 6)) + 'px';
    let bi = 0;
    items.forEach(it => { if(it.sep) return; const b = menu.querySelectorAll('button')[bi++]; if(b && it.f) b.onclick = () => { closeMenu(); try { it.f(); } catch { toast('菜单项执行失败'); } }; });
  }
  const tailItems = [
    { sep: true },
    { t: '全选片段', k: 'Ctrl+A', f: selectAllClips },
    { t: '时间轴属性', f: () => showFace('props') },
  ];
  function toggleClipDisabled(c){
    const key = trackKeyOf(c);
    if(tkLocked(key)) return toast(tkLockName(key));
    if(window.pushUndo) window.pushUndo(c.disabled ? '启用片段' : '停用片段');
    c.disabled = !c.disabled;
    if(c.sel) c.sel = false;
    renderClips(); updateInfo();
    if(face === 'video'){
      if(selectedClip()) renderFace(); else showFace('props');
    }
    toast(c.disabled ? '已停用片段：灰化斜纹 · 不可选/不参与运行 · 不计入净时长/导出（右键可启用）' : '已启用片段：恢复可选 · 计入净时长/导出');
  }
  function deleteClipDirect(c){
    const key = trackKeyOf(c);
    if(tkLocked(key)) return toast(tkLockName(key));
    const arr = trackOf(c), i = arr.indexOf(c);
    if(i < 0) return;
    if(window.pushUndo) window.pushUndo('删除片段');
    arr.splice(i, 1);
    if(arr === S.clips2 && !arr.length) S.createV2 = false; // T1①：轨道2 清空即消失
    layout();
    if(face === 'video'){ if(selectedClip()) renderFace(); else showFace('props'); }
    toast(arr === S.clips ? '已删除片段（主轨后续段自动贴紧）' : '已删除片段');
  }
  /* T1②+T2：统一删除选中对象——视频/音频/字幕都能被 Del、工具条垃圾桶删掉。
     主轨走波纹删除：layout()→packMain() 后面段自动左移贴紧；删完空轨由 layout()→tlFit 自动隐藏。 */
  function deleteSelected(){
    const c = selectedClip();
    if(c){
      const key = trackKeyOf(c);
      if(tkLocked(key)) return toast(tkLockName(key));
      const arr = trackOf(c), i = arr.indexOf(c);
      if(i < 0) return false;
      if(window.pushUndo) window.pushUndo('删除视频段');
      arr.splice(i, 1);
      if(arr === S.clips2 && !arr.length) S.createV2 = false;
      if(arr.length) arr[Math.min(i, arr.length - 1)].sel = true;
      curClip = null;
      layout();
      if(face === 'video'){ if(selectedClip()) { curClip = selectedClip(); renderFace(); } else showFace('props'); }
      toast(arr === S.clips ? '已删除视频段（主轨后续段自动贴紧）' : '已删除视频段');
      return true;
    }
    const a = S.auds.find(x => x.sel && !tkHidden('aud'));
    if(a){
      if(tkLocked('aud')) return toast(tkLockName('aud'));
      if(window.pushUndo) window.pushUndo('删除音频段');
      S.auds = S.auds.filter(x => x !== a);
      if(curAud === a) curAud = null;
      layout(); // 音频轨空了自动消失
      if(face === 'audio') showFace(curAud ? 'audio' : 'props');
      toast('已删除音频段' + (S.auds.length ? '' : ' · 音频轨已空，自动隐藏'));
      return true;
    }
    const s = S.subs.find(x => x.sel && !tkHidden('sub'));
    if(s){
      if(tkLocked('sub')) return toast(tkLockName('sub'));
      if(window.pushUndo) window.pushUndo('删除字幕句');
      S.subs = S.subs.filter(x => x !== s);
      if(curSub === s) curSub = null;
      layout(); // 字幕轨空了自动消失
      if(face === 'subs') showFace(curSub ? 'subs' : 'props');
      toast('已删除字幕句' + (S.subs.length ? '' : ' · 字幕轨已空，自动隐藏'));
      return true;
    }
    toast('未选中片段');
    return false;
  }
  function clipMenuItems(c){
    const key = trackKeyOf(c);
    return [
      { ic: '✏', t: '重命名', k: 'Enter', f: () => renameClip(c) },
      { ic: '⧉', t: '复制到剪贴板', k: 'Ctrl+C', f: () => copyClip(c) },
      { ic: '⧉', t: '复制此段到其后', k: 'Ctrl+D', f: () => { if(tkLocked(key)) return toast(tkLockName(key)); if(c.disabled) return toast('片段已停用，启用后才能复制'); selectClip(c.id); $('toolDup').click(); } },
      { ic: 'V', t: '切换版本', k: 'V', dis: !(c.gen && c.versions.length > 1) || !!c.disabled, f: () => { if(tkLocked(key)) return toast(tkLockName(key)); if(c.disabled) return toast('片段已停用，启用后才能切换版本'); selectClip(c.id); if(selectedClip() === c) cycleVersion(); } },
      { ic: '◆', t: '接帧设置', sub: true, f: () => { if(tkLocked(key)) return toast(tkLockName(key)); if(c.disabled) return toast('片段已停用，启用后才能设置接帧'); selectClip(c.id); if(selectedClip() === c) toast('接帧条已退役：接帧数在右侧「片段」参数面可看可改'); } },
      // U2b：定格 / 倒放 / 镜像 / 裁剪 / 升格（右键入口；顶行按钮见 U4）
      { ic: '❚❚', t: '定格（播放头处插入 3s 静帧）', f: () => { if(tkLocked(key)) return toast(tkLockName(key)); selectClip(c.id); if(window.TelaFx) window.TelaFx.freezeFrameAtPlayhead(); } },
      { ic: '⟲', t: c.reversed ? '取消倒放' : '倒放', f: () => { if(window.TelaFx) window.TelaFx.toggleClipReverse(c); } },
      { ic: '⇋', t: c.mirrored ? '取消镜像' : '镜像', f: () => { if(window.TelaFx) window.TelaFx.toggleClipMirror(c); } },
      { ic: '⛶', t: '裁剪（比例 / 缩放）', f: () => { if(tkLocked(key)) return toast(tkLockName(key)); selectClip(c.id); if(window.TelaFx) window.TelaFx.openCropDialog(c); } },
      { ic: '▶½', t: '升格（当前 ' + clipSpeed(c) + '× · 点击切换 1×/0.5×/0.25×）', f: () => { if(window.TelaFx) window.TelaFx.setClipSpeedStep(c); } },
      { ic: '⤓', t: '导出当前段', f: () => { if(tkLocked(key)) return toast(tkLockName(key)); if(c.disabled) return toast('片段已停用，不计入导出'); selectClip(c.id); if(selectedClip() === c) $('btnExport').click(); } },
      { ic: c.disabled ? '▶' : '⏸', t: c.disabled ? '启用片段' : '停用片段', f: () => toggleClipDisabled(c) }, // D2②
      { ic: '⇤', t: '闭合本轨空隙', f: () => closeGaps(key) }, // D2③
      { sep: true },
      { ic: '🗑', t: '删除此段', k: 'Del', f: () => deleteClipDirect(c) },
    ].concat(tailItems);
  }
  function audioMenuItems(a){
    return [
      { ic: '✏', t: '重命名', k: 'Enter', f: () => { const v = prompt('音频名字', a.name || '配乐 ' + (S.auds.indexOf(a) + 1)); if(v != null){ a.name = v.trim() || null; toast('音频已改名'); } } },
      { ic: '🎚', t: '音量 / 淡入淡出', f: () => selectAudById(a.id) },
      { ic: '✂', t: '编辑音频', sub: true, f: () => toast('编辑音频子页即将上线（演示）') },
      { ic: '♫', t: '音频分离', sub: true, f: () => toast('音频分离即将上线（演示）') },
      { ic: '⇤', t: '闭合音频轨空隙', f: () => closeGaps('aud') },
      { sep: true },
      { ic: '🗑', t: '删除', k: 'Del', f: () => { if(tkLocked('aud')) return toast(tkLockName('aud')); if(window.pushUndo) window.pushUndo('删除音频段'); S.auds = S.auds.filter(x => x !== a); if(curAud === a) curAud = null; layout(); if(face === 'audio') showFace(curAud ? 'audio' : 'props'); toast('已删除音频段' + (S.auds.length ? '' : ' · 音频轨已空，自动隐藏')); } },
    ].concat(tailItems);
  }
  function emptyMenuItems(trackKey){
    const items = [
      { ic: '＋', t: '添加一段', k: '＋', f: () => $('toolAdd').click() },
      { ic: '♪', t: '在播放头添加音频', f: () => $('toolAud').click() },
      { ic: '文', t: '添加字幕', f: () => { addSub(); showFace('subs'); } }, // P6：空轨/空白处直达字幕
      { ic: '2', t: '新建轨道 2（投放素材）', f: () => { if(typeof openTrack2 === 'function') openTrack2(); } }, // T1①：轨道2 空轨自动消失后的明确创建入口
      { ic: '▤', t: '时间轴属性', sub: true, f: () => showFace('props') },
    ];
    if(trackKey && TK_LABELS[trackKey]) items.push({ ic: '⇤', t: '闭合「' + TK_LABELS[trackKey] + '」空隙', f: () => closeGaps(trackKey) });
    items.push({ ic: '⇤', t: '闭合全部轨道空隙', f: () => closeGaps('all') });
    items.push({ ic: '⌨', t: '快捷键速查', k: '?', f: () => openKbdHelp() });
    return items.concat(tailItems);
  }
  function renameClip(c){
    const v = prompt('片段名字', c.name || ('段' + (S.clips.indexOf(c) + 1)));
    if(v == null) return;
    c.name = v.trim() || null; renderClips(); if(face === 'video') renderFace();
  }
  function selectAudById(id){
    if(id !== -1){
      const a0 = S.auds.find(x => x.id === id);
      if(a0){
        if(tkLocked('aud')){ toast(tkLockName('aud')); return; } // D1：锁定音频轨不可选
        if(tkHidden('aud')) return;
      }
    }
    S.auds.forEach(x => x.sel = (x.id === id)); drawWave();
    const a = S.auds.find(x => x.id === id) || null; curAud = a;
    if(a){ // T2：选音频与视频/字幕互斥；清掉它们的选中高亮并切音频参数面
      S.clips.concat(S.clips2).forEach(c => { c.sel = false; });
      S.subs.forEach(s => { s.sel = false; });
      curClip = null; curSub = null;
    }
    if(typeof renderClips === 'function') renderClips();
    if(typeof renderSubs === 'function') renderSubs();
    if(typeof updateToolStates === 'function') updateToolStates();
    if(a) showFace('audio');
  }

  /* ================= 剪贴板 + 快捷键 ================= */
  function copyClip(c){
    if(!c) return;
    if(tkLocked(trackKeyOf(c))) return toast(tkLockName(trackKeyOf(c)));
    if(c.disabled) return toast('片段已停用，启用后才能复制');
    S._copy = { kind: 'clip', dur: c.dur, join: c.join, versions: c.versions.slice(), cur: c.cur, gen: c.gen, tags: c.tags.slice(), name: c.name };
    toast('已复制片段（Ctrl+V 粘贴到选中段之后）');
  }
  function pasteClip(){
    if(tkLocked('v1')) return toast(tkLockName('v1')); // D1：锁定主轨不可粘贴进来
    const cp = S._copy; if(!cp || cp.kind !== 'clip') return toast('剪贴板里没有片段（先 Ctrl+C）');
    if(window.pushUndo) window.pushUndo('粘贴片段');
    const sel = selectedClip();
    const anchor = sel && S.clips.indexOf(sel) >= 0 ? sel : null; // Ctrl+V 粘贴到主轨（选中段若在轨道2，则追加到主轨末尾）
    const i = anchor ? S.clips.indexOf(anchor) : S.clips.length - 1;
    const start = anchor ? anchor.start + anchor.dur : S.total;
    S.clips.forEach(x => x.sel = false);
    S.clips.splice(i + 1, 0, { id: uid(), start, dur: cp.dur, versions: cp.versions.slice(), cur: cp.cur, gen: cp.gen, join: cp.join, tags: cp.tags.slice(), name: cp.name, sel: true });
    shiftAfter(S.clips, i + 1); // P17：统一顺延（主轨）
    layout(); toast('已粘贴片段到其后');
  }
  function selectAllClips(){
    if(!S.clips.length) return;
    S.clips.forEach(c => { c.sel = isClipSelectable(c); }); renderClips(); updateInfo();
    const n = S.clips.filter(c => c.sel).length;
    toast(n ? ('已全选 ' + n + ' 段（单击某段 = 只选它）') : '主轨已锁定 / 片段已停用，没有可选的段');
  }

  /* ================= P10：标签行溢出「≫」收纳 ================= */
  /* 单行裁切行（CSS 已 nowrap+overflow hidden）：各窗顶行菜单 + 分类行 / 标签条 / 提示词窗页签行。
     之前 .tagcats/.chips 是 flex-wrap 换行 —— 横向溢出永不发生，≫ 永远不挂载（lead 复核发现的失效根因）。
     v3：把手/折叠钮常驻菜单行尾部，菜单行必须纳入 ≫ 收纳，否则窄窗时把手被裁掉、窗没法折叠。 */
  const ROWS = ['.tagcats', '.chips', '.script .tabs', '.m-tabs', '.tl-a', '.cbar']; // 批次C：撤除死行 .filters——媒体窗 v2 重构后 DOM 里已无此行（fitRows 永远 continue）
  let _fitTimer = null;
  function fitSoon(){ clearTimeout(_fitTimer); _fitTimer = setTimeout(fitRows, 90); }
  function fitRows(){
    closeOvf();
    for(const sel of ROWS){
      const row = document.querySelector(sel); if(!row) continue;
      let ov = row.querySelector(':scope > .ovf');
      if(!ov){
        ov = document.createElement('button'); ov.type = 'button'; ov.className = 'ovf'; ov.textContent = '≫';
        ov.title = '被挤下的标签收在这里';
      ov.onclick = (e) => { e.stopPropagation(); openOvf(row, ov); };
        row.appendChild(ov);
      }
      // v3 返修二轮（lead 二次打回）：收纳预算预留行尾固定元素（窗把手+≫）。旧版收纳只探测溢出、从不收纳——
      // 溢出项/把手/≫ 全被 overflow:hidden 裁成半截且 ≫ 自己掉出可视区（tagcats「动作/镜头」实拍即此）。
      // 新算法：恢复全部并藏 ≫ 探测 → 溢出则 prio 项先让位（批次B 设计）→ ≫ 先占位 → 再从右往左收纳内容项，
      // 直到 row.scrollWidth（天然含把手与 ≫ 宽度）≤ row.clientWidth：把手/≫ 永远完整可见，行内零半截字。
      const bar = row.querySelector(':scope > .pw-bar');
      const items = [...row.children].filter(c => !c.classList.contains('ovf') && !c.classList.contains('pw-bar'));
      items.forEach(c => { c.style.display = ''; });
      if(bar) bar.style.display = '';
      ov.style.display = 'none';
      const fits = () => row.scrollWidth - row.clientWidth <= 8;
      const prios = items.filter(c => c.classList.contains('tl-prio'));
      if(!fits()){
        prios.forEach(c => { c.style.display = 'none'; }); // 低优先项（信息文本/胶囊）先让位
        ov.style.display = 'block'; // ≫ 先占位再收纳：防止最后一个内容项把 ≫ 自己顶出可视区
        if(!fits()) items.filter(c => c.classList.contains('tl-opt')).forEach(c => { c.style.display = 'none'; }); // T4 第二档：开关/显示/轨道设置先折叠
        if(!fits()) for(let i = items.length - 1; i >= 0 && !fits(); i--){ if(items[i].classList.contains('tl-keep')) continue; if(items[i].style.display !== 'none') items[i].style.display = 'none'; } // 核心按钮 tl-keep 永不收
      }
    }
  }
  let ovfDd = null;
  function closeOvf(){ if(ovfDd){ ovfDd.remove(); ovfDd = null; } }
  function openOvf(row, ov){
    closeOvf(); closeMenu();
    const hiddenItems = [...row.children].filter(c => !c.classList.contains('ovf') && !c.classList.contains('pw-bar') && getComputedStyle(c).display === 'none'); // 收纳项=fitRows 收起来的（display:none），不再依赖 offset 裁切判定
    if(!hiddenItems.length) return toast('当前没有溢出的标签');
    ovfDd = document.createElement('div'); ovfDd.className = 'ovf-dd';
    hiddenItems.forEach(it => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = it.textContent.replace('✕', '').trim() || it.title || '（无名项）';
      b.onclick = () => { closeOvf(); const target = (it.classList.contains('pw-bar') && it.querySelector('.pw-c')) || it; target.click && target.click(); fitRows(); }; // 收纳项不再滚动定位（display:none 无位置），直接触发该项动作
      ovfDd.appendChild(b);
    });
    document.body.appendChild(ovfDd);
    const r = ov.getBoundingClientRect();
    ovfDd.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 190)) + 'px';
    ovfDd.style.top = (r.bottom + 4) + 'px';
  }

  /* ================= D2⑤：快捷键速查 overlay（⋮ 参数面板入口按钮 + ? 键；Esc / 点外部关闭；fixed 不挤压布局） ================= */
  const KBD_ROWS = [
    ['播放 / 暂停', '空格'],
    ['删除选中片段', 'Delete / Backspace'],
    ['切换当前片段版本', 'V'],
    ['复制选中片段（剪贴板）', 'Ctrl+C'],
    ['粘贴片段到选中段之后', 'Ctrl+V'],
    ['复制当前段到其后（Ctrl+D）', 'Ctrl+D'],
    ['全选可编辑片段（跳过锁定/停用）', 'Ctrl+A'],
    ['在播放头处打手动标记点', 'Ctrl+J'],
    ['打开 / 关闭本快捷键速查', '?'],
    ['关闭菜单 / 速查面板', 'Esc'],
    ['按住 Alt 拖动片段 = 拖出副本（原段不动）', 'Alt+拖拽'],
    ['鼠标在时间轴上滚动 = 缩放时间轴', '滚轮'],
    ['双击已生成的片段 = 在监视器预览该段', '双击'],
    ['右键片段 / 轨道空白 = 上下文菜单', '右键'],
  ];
  let kbdOv = null;
  function ensureKbd(){
    if(kbdOv) return kbdOv;
    kbdOv = document.createElement('div');
    kbdOv.className = 'kbdov'; kbdOv.hidden = true;
    kbdOv.innerHTML = '<div class="kbd-card" role="dialog" aria-label="快捷键速查"><div class="kbd-hd"><b>⌨ 快捷键速查</b><span>导演台当前可用 · 按 Esc 或点外部关闭</span><button type="button" class="kbd-x" title="关闭（Esc）">✕</button></div><div class="kbd-grid">'
      + KBD_ROWS.map(r => '<div class="kbd-row"><span>' + r[0] + '</span><kbd>' + r[1] + '</kbd></div>').join('') + '</div></div>';
    kbdOv.addEventListener('click', e => { if(e.target === kbdOv) closeKbdHelp(); });
    kbdOv.querySelector('.kbd-x').onclick = () => closeKbdHelp();
    document.body.appendChild(kbdOv);
    return kbdOv;
  }
  function openKbdHelp(){
    closeMenu(); closeOvf();
    ensureKbd().hidden = false;
    const mp = $id('tlMenuPanel'); if(mp) mp.hidden = true;
  }
  function closeKbdHelp(){ if(kbdOv) kbdOv.hidden = true; }
  function toggleKbdHelp(){ if(!kbdOv || kbdOv.hidden) openKbdHelp(); else closeKbdHelp(); }

  /* ================= 事件挂载 ================= */
  function boot(){
    tabsInit();
    try { const nm = localStorage.getItem(TL_NAME_KEY); if(nm){ const chip = $('tlNameChip'); if(chip) chip.textContent = nm; } } catch { }
    const bShort = $id('btnShortcuts'); if(bShort) bShort.onclick = () => openKbdHelp();

    function wireClipContext(host, key){
      if(!host) return;
      host.addEventListener('contextmenu', e => {
        e.preventDefault();
        const el = e.target.closest('.clip');
        if(el && el.dataset.id){
          const arr = key === 'v2' ? S.clips2 : S.clips;
          const c = arr.find(x => String(x.id) === el.dataset.id);
          if(c) return openMenu('片段 · ' + (c.name || ('段' + (arr.indexOf(c) + 1))) + (c.disabled ? '（已停用）' : ''), clipMenuItems(c), e.clientX, e.clientY);
        }
        openMenu('时间轴 · ' + TK_LABELS[key], emptyMenuItems(key), e.clientX, e.clientY);
      });
    }
    wireClipContext($('vTrack'), 'v1');
    wireClipContext($('vTrack2'), 'v2'); // D2：轨道2 片段也能右键（停用/闭合空隙/启用等）
    wireClipContext($('sTrack'), 'sub');
    const at = $('aTrack');
    if(at){
      at.addEventListener('contextmenu', e => {
        e.preventDefault();
        const a = audAt(e.clientX);
        if(a) return openMenu('音频 · ' + (a.name || '配乐'), audioMenuItems(a), e.clientX, e.clientY);
        openMenu('时间轴 · 音频轨', emptyMenuItems('aud'), e.clientX, e.clientY);
      });
      at.addEventListener('pointerdown', e => {
        const a = audAt(e.clientX);
        selectAudById(a ? a.id : -1);
        if(!a && face !== 'script') showFace('props');
      });
    }
    document.addEventListener('click', e => {
      if(!menu.hidden && !menu.contains(e.target)) closeMenu();
      if(ovfDd && !ovfDd.contains(e.target) && !e.target.closest('.ovf')) closeOvf();
    });
    document.addEventListener('keydown', e => {
      const tag = e.target.tagName;
      if(tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if(e.key === 'Escape'){ closeMenu(); closeOvf(); closeKbdHelp(); if(window.TelaFx && window.TelaFx.closeCropDialog) window.TelaFx.closeCropDialog(); return; }
      if(e.key === '?'){ e.preventDefault(); toggleKbdHelp(); return; }
      const ctrl = e.ctrlKey || e.metaKey;
      if(ctrl && (e.key === 'c' || e.key === 'C')){ const c = selectedClip(); if(c && S.clips.filter(x => x.sel).length === 1) copyClip(c); return; }
      if(ctrl && (e.key === 'v' || e.key === 'V')){ if(S._copy){ pasteClip(); e.preventDefault(); } return; }
      if(ctrl && (e.key === 'd' || e.key === 'D')){ if(selectedClip()){ e.preventDefault(); $('toolDup').click(); } return; }
      if(ctrl && (e.key === 'a' || e.key === 'A')){ e.preventDefault(); selectAllClips(); return; }
    });
    window.addEventListener('resize', fitRows);
    for(const sel of ROWS){
      const row = document.querySelector(sel);
      if(row && window.MutationObserver) new MutationObserver(fitSoon).observe(row, { childList: true });
    }
    fitRows();
  }
  function audAt(clientX){
    if(tkHidden('aud')) return null;
    const rect = $('tlCanvas').getBoundingClientRect();
    const t = (clientX - rect.left) / S.zoom;
    return S.auds.find(x => t >= x.start && t <= x.start + x.dur) || null;
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ================= 对外钩子（timeline.js 调用） ================= */
  window.ClipKit = {
    onSelect: (c) => { if(!c) return; curClip = c; showFace('video'); },
    onEmptySelect: () => showFace('props'),
    onAudSelect: selectAudById,
    onSubSelect: (s) => { curSub = s; showFace('subs'); }, // P6：点字幕小块 → 提示词窗字幕面
    showFace: showFace,
    refreshFace: () => { if(face !== 'script') renderFace(); }, // T2：音频静音/字幕字号等顶行图标改完数据后刷新右面板回显
    fitRows: fitRows,
    deleteSelected: deleteSelected, // T1②/T2：统一删除入口（主轨波纹 / 音频 / 字幕）
    // D1：轨道头状态变化后，若当前面依赖的选中对象已被清掉，则退回时间轴属性面
    syncAfterTracks: () => {
      if(face === 'video' && !selectedClip()) showFace('props');
      else if(face === 'audio' && !S.auds.some(a => a.sel)) showFace('props');
      else if(face === 'subs' && !S.subs.some(s => s.sel)) showFace('props');
    },
  };
})();
