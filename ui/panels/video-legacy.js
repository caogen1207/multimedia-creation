// dur 被 recalc/vidStamp 等早期逻辑读取（首屏 applyCfg 会派发事件触发它们），
// 声明必须放在首次使用之前，否则 const 的 TDZ 抛 "Cannot access 'dur' before initialization"
$$('input[type=range]').forEach(el => { paint(el); el.addEventListener('input', () => { paint(el); recalc(); }); });

/* ========== 图像页：比例 ↔ 分辨率联动 ========== */
/* ========== 图像页：方向 + 百万像素 + 自定义尺寸 ========== */
/* 按目标像素数与方向算出 16 的倍数尺寸 */
/* 方向下拉 */
/* 自定义尺寸：比例 → 常用尺寸联动（左选比例过滤右尺寸；未选比例列全部尺寸） */
rebuildSizeSel();

syncSizeUi();

/* ========== 视频页：结构化提示词拼装器 ========== */
const VID_TASK_PREFIXES = ['keyframe completion','reference generation','video editing','video continuation','audio reuse','audio reference'];
const VID_RET_VIS = ['fully_preserved','partially_preserved','attribute_transfer','weak_reference'];
const VID_RET_AUD = ['fully_copy','partially_copy','reference','weak_reference'];
/* 每个模板模板 = 字段定义数组；key 用于草稿存取，label 用于显示，hint 默认收起 */
const VID_TPL_BASE = [
  {key:'integrated', label:'integrated_multimodal_description', rows:9, hint:'按镜头顺序写画面：构图、主体、动作、运镜、现场声音、切点。开场 [Shot 1] 不带时码，后续 [Shot N] At MM:SS.mmm。全英文。'},
  {key:'soundscape', label:'overall_soundscape', rows:3, hint:'全片环境声与物理声；对白/歌词不要写这里。'},
  {key:'music', label:'non_diegetic_music', rows:2, hint:'观众可闻、角色不可闻的配乐：配器、节奏、动态；无则留空，自动写 N/A。'}
];
const VID_TPL_REF = [
  {key:'subjects', label:'subject_definitions', rows:4, hint:'逐行定义需跟踪的引用内容及标签：<Subject N>/<Picture N>/<Video N>/<Audio N>。已按素材预填草稿，改成具体描述。'},
  {key:'summary', label:'summary', rows:3, hint:'一段英文，以方括号任务类型前缀开头（可组合），概述主体、镜头流与引用关系。'},
  {key:'retention', label:'retention_analysis', rows:0, hint:'每个引用标签一行：出现位置 + 关系标记。下拉只给官方固定值，勿自造。'},
  {key:'detailed', label:'detailed_description', rows:9, hint:'正文主体，按播放顺序逐镜描述；开头 1–2 句定风格/光线/色调再进 [Shot 1]。对白写 <d>[Language] ...</d>。全英文。'},
  {key:'soundscape', label:'overall_soundscape', rows:3, hint:'全片环境声与物理声；对白/歌词留在 detailed_description。'},
  {key:'music', label:'non_diegetic_music', rows:2, hint:'观众可闻、角色不可闻的配乐；无则留空，自动写 N/A。'}
];
/* 草稿：结构化字段值 与 自由输入文本完全分离，切模式/切模板不清空 */
const vidDraft = {struct:{}, free: ($('#vidPromptFree') ? $('#vidPromptFree').value : ''), prefixByMode:{}, retentions:{}};
/* 摘要默认任务类型前缀：按模式给合理默认，用户可点选改；每种模式各存一份，切模式不串 */
function vidDefaultPrefixes(mode){
  if (mode === 'v2v' || mode === 'swap') return ['video editing'];
  if (mode === 'r2v' || mode === 'shots') return ['reference generation'];
  return [];
}
function vidPrefixes(mode){
  const m = mode || vidMode;
  if (!(m in vidDraft.prefixByMode)) vidDraft.prefixByMode[m] = vidDefaultPrefixes(m);
  return vidDraft.prefixByMode[m];
}
let vidStructTpl = 'base'; // 'base' | 'ref'

function vidIsRefMode(mode){ return mode === 'r2v' || mode === 'shots' || mode === 'v2v' || mode === 'swap'; }
function vidCurTpl(){ return vidStructTpl; }
function vidTplDefs(){ return vidCurTpl() === 'ref' ? VID_TPL_REF : VID_TPL_BASE; }
function vidKey(mode, key){ return mode + ':' + key; }
/* 字段草稿键：三段式三模式共用 base，六字段按具体模式分开（v2v/r2v 引用标签不同） */
function vidFieldKey(key){ return vidKey(vidCurTpl()==='ref' ? vidMode : 'base', key); }
function vidStamp(s){
  const n = Math.max(1, Math.round(+dur.value || 5));
  return 'At 00:' + String(n).padStart(2,'0') + '.000';
}
function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

/* 预填 subject_definitions 草稿：按当前素材槽位数生成标签占位行 */
function vidPrefillSubjects(){
  const k = vidKey(vidMode,'subjects'); // 按模式存草稿：v2v 与 r2v 各有自己的引用标签
  if (vidDraft.struct[k] && vidDraft.struct[k].trim()) return;
  const lines = [];
  if (vidMode === 'v2v' || vidMode === 'swap') lines.push('<Video 1> — source video; describe what to keep/edit.');
  // 参考图/首帧槽位：统计已填充的 .frame-slot / 参考图槽（有 .ph 占位即未填）
  const slots = $$('#panel-video .frame-slot, #panel-video [data-show] .drop').filter(el => {
    const ph = el.querySelector('.ph');
    return !ph || ph.style.display === 'none';
  });
  const nPic = Math.max(1, Math.min(9, slots.length || 1));
  for (let i=1;i<=nPic;i++) lines.push('<Picture ' + i + '> — describe the visible content to track.');
  lines.push('<Subject 1> — describe the main subject to preserve.');
  vidDraft.struct[k] = lines.join('\n');
}

/* 根据模板定义重建字段输入区 */
function renderVidStructFields(){
  const box = $('#vidStructFields');
  if (!box) return;
  if (vidCurTpl() === 'ref') vidPrefillSubjects();
  let html = '';
  vidTplDefs().forEach(def => {
    const val = vidDraft.struct[vidFieldKey(def.key)] || '';
    html += '<div class="vf">';
    html += '<div class="sf-head"><span>' + escHtml(def.label) + '</span><span class="sf-key">' + escHtml(def.key) + '</span>';
    html += '<details class="sf-hint"><summary>说明</summary><p>' + escHtml(def.hint) + '</p></details></div>';
    if (def.key === 'summary') {
      html += '<div class="pref-row">' + VID_TASK_PREFIXES.map(p =>
        '<button type="button" class="pref-chip' + (vidPrefixes().includes(p)?' on':'') + '" data-pref="' + p + '">' + p + '</button>').join('') + '</div>';
    }
    if (def.key === 'retention') {
      const tags = (vidDraft.struct[vidFieldKey('subjects')] || '').match(/<(?:Subject|Picture|Video|Audio)\s+\d+>/g) || [];
      if (!tags.length) tags.push('<Subject 1>');
      tags.forEach(tag => {
        const isAud = tag.startsWith('<Audio');
        const opts = isAud ? VID_RET_AUD : VID_RET_VIS;
        const cur = vidDraft.retentions[tag] || opts[0];
        html += '<div class="rt-row"><span class="rt-tag">' + escHtml(tag) + '</span>'
          + '<input type="text" data-rt="' + escHtml(tag) + '" value="' + escHtml(vidDraft.struct[vidFieldKey('rtloc:'+tag)] || ('appears in [Shot 1]')) + '">'
          + '<select data-rtsel="' + escHtml(tag) + '">' + opts.map(o => '<option' + (o===cur?' selected':'') + '>' + o + '</option>').join('') + '</select></div>';
      });
    } else {
      html += '<textarea data-vf="' + def.key + '" rows="' + def.rows + '" placeholder="' + escHtml(def.label) + '">' + escHtml(val) + '</textarea>';
    }
    if (def.key === 'detailed' || def.key === 'integrated') {
      html += '<button type="button" class="sf-btn" data-ins="shot">＋ [Shot 1]</button> '
        + '<button type="button" class="sf-btn" data-ins="timed">＋ [Shot N] ' + vidStamp() + '</button>';
    }
    html += '</div>';
  });
  box.innerHTML = html;

  // 字段输入 → 草稿 → 重组预览
  box.querySelectorAll('textarea[data-vf]').forEach(t => {
    t.addEventListener('input', () => {
      vidDraft.struct[vidFieldKey(t.dataset.vf)] = t.value;
      if (t.dataset.vf === 'subjects') renderVidStructFields(); // 标签变了，重建 retention 行
      updateVidPrompt();
    });
  });
  box.querySelectorAll('.pref-chip').forEach(b => b.addEventListener('click', () => {
    const p = b.dataset.pref;
    const arr = vidPrefixes();
    const i = arr.indexOf(p);
    if (i >= 0) arr.splice(i,1); else arr.push(p);
    b.classList.toggle('on');
    updateVidPrompt();
  }));
  box.querySelectorAll('input[data-rt]').forEach(inp => inp.addEventListener('input', () => {
    vidDraft.struct[vidFieldKey('rtloc:'+inp.dataset.rt)] = inp.value; updateVidPrompt();
  }));
  box.querySelectorAll('select[data-rtsel]').forEach(sel => sel.addEventListener('change', () => {
    vidDraft.retentions[sel.dataset.rtsel] = sel.value; updateVidPrompt();
  }));
  box.querySelectorAll('.sf-btn[data-ins]').forEach(b => b.addEventListener('click', () => {
    const ta = b.closest('.vf').querySelector('textarea[data-vf]');
    if (!ta) return;
    const ins = b.dataset.ins === 'shot' ? '[Shot 1] ' : '[Shot 2] ' + vidStamp() + ' ';
    ta.value = (ta.value ? ta.value.replace(/\s*$/,'') + '\n' : '') + ins;
    ta.dispatchEvent(new Event('input'));
  }));
}

/* 把结构化字段拼成最终英文提示词，写进只读的 #vidPrompt */
function updateVidPrompt(){
  if (vidPromptMode !== 'struct') return;
  const parts = [];
  vidTplDefs().forEach(def => {
    let body = '';
    if (def.key === 'summary') {
      const prefs = vidPrefixes();
      const pre = prefs.length ? '[' + prefs.join(' + ') + '] ' : '';
      body = pre + (vidDraft.struct[vidFieldKey('summary')] || '').trim();
    } else if (def.key === 'retention') {
      const tags = (vidDraft.struct[vidFieldKey('subjects')] || '').match(/<(?:Subject|Picture|Video|Audio)\s+\d+>/g) || [];
      const isAud = t => t.startsWith('<Audio');
      body = tags.map(t => t + ' (' + (vidDraft.struct[vidFieldKey('rtloc:'+t)] || 'appears in [Shot 1]') + '): '
        + (vidDraft.retentions[t] || (isAud(t)?VID_RET_AUD[0]:VID_RET_VIS[0]))).join('\n');
    } else {
      body = (vidDraft.struct[vidFieldKey(def.key)] || '').trim();
    }
    if (def.key === 'music' && !body) body = 'N/A';
    // 字段段落始终输出（字段名不可缺段），内容为空时留空行，用户一眼看到完整模板结构
    parts.push(def.label + ':\n' + body);
  });
  const p = $('#vidPrompt');
  if (p) p.value = parts.join('\n\n');
  vidSyncActiveValue();
}

/* 当前生效的提示词：结构化取拼装结果，自由输入取 textarea */
function vidActivePrompt(){
  return vidPromptMode === 'struct'
    ? ($('#vidPrompt').value || '').trim()
    : ($('#vidPromptFree').value || '').trim();
}
/* renderVideo 仍读 #vidPrompt：结构化态它是拼装预览；自由态把自由文本同步过去，无需改提交代码 */
function vidSyncActiveValue(){
  const p = $('#vidPrompt');
  if (!p) return;
  if (vidPromptMode === 'free') p.value = ($('#vidPromptFree').value || '').trim();
}

function setVidPromptMode(mode){
  vidPromptMode = mode;
  $('#vidPromptMode').querySelectorAll('.pmode-btn').forEach(b => b.classList.toggle('active', b.dataset.pm === mode));
  const structOn = mode === 'struct';
  $('#vidStructView').style.display = structOn ? '' : 'none';
  const free = $('#vidPromptFree');
  free.style.display = structOn ? 'none' : '';
  if (structOn) {
    updateVidPrompt();            // 重填拼装文本，不覆盖结构化草稿
  } else {
    vidSyncActiveValue();          // 进入自由态：恢复自由文本到 #vidPrompt 供提交读取
  }
}
$('#vidPromptMode').addEventListener('click', e => {
  const b = e.target.closest('.pmode-btn'); if (!b) return;
  setVidPromptMode(b.dataset.pm);
});

/* 时长滑块变化时，刷新已插入的时码按钮文案 */
$('#durRange').addEventListener('input', () => {
  const btn = $('#vidStructFields .sf-btn[data-ins="timed"]');
  if (btn) btn.textContent = '＋ [Shot N] ' + vidStamp();
});

/* ========== 视频页：模式联动 ========== */
function setVidMode(mode){
  vidMode = mode;
  const meta = VID_MODE_META[mode];
  $$('#vidModes .seg').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  applyShow($('#panel-video'), mode);
  $('#vidTag').textContent = `MiniMax H3 · ${meta.weight}`;
  $('#vidWeightHint').textContent = meta.weight;
  $('#timeline').hidden = !meta.multi;
  // 首尾帧模式下首帧必填、尾帧可选
  if(mode === 'fl2v'){ $('#lastFrameHint').hidden = false; }
  else { $('#lastFrameHint').hidden = true; }
  // 结构化模板：i2v/fl2v 走三段式；r2v/v2v/swap/shots 走六字段。切模板不清空已填字段。
  const wantRef = vidIsRefMode(mode);
  if ((wantRef ? 'ref' : 'base') !== vidStructTpl){
    vidStructTpl = wantRef ? 'ref' : 'base';
  }
  if (vidPromptMode === 'struct' && wantRef) vidPrefillSubjects(); // 每个参考模式首次进入时按素材预填标签
  renderVidStructFields();
  vidPrefixes(mode); // 首次进入该模式时建立默认前缀
  if (vidPromptMode === 'struct') updateVidPrompt();
  recalc();
}
$('#vidModes').addEventListener('click', e => {
  const b = e.target.closest('.seg'); if(!b) return;
  setVidMode(b.dataset.mode);
});

/* 图像页模式联动 */
/* 透明输出只支持纯文生图：非 t2i 模式自动取消并置灰 */
/* 参考方式自定义下拉：选项悬停显示说明；多图固定单项、文生图隐藏整卡，均不弹下拉 */
/* 生成模式联动：Turbo 支持纯文生图和图像编辑（B站UP主实测9步编辑）；图生图/多图自动用 Quality 并置灰 Turbo */
/* 模型预设：选模型自动配好 checkpoint + 步数 + CFG + 调度器 + 生成模式（不自动切模式页） */
// 单张提交 source_image_id，多张提交 source_image_ids（本机 ComfyUI 与远程网关均支持）。
// 每个生图模式各自独立的参考图/结构控制变量（t2i/i2i/edit/multi 各一份，互不串扰）
// imgRefList 是"当前模式"参考图的代理：读=当前模式的列表，写=落到当前模式，绝不跨模式共用
/* 画布尺寸跟随：manual=手动；refN=跟随第 N 张参考图尺寸 */
/* ===== 结构控制（次级入口）：选线稿/姿势图固定构图与姿势；仅变体模式可用 ===== */
// 结构控制图按模式各自独立（代理到当前模式的变量，不跨模式共用）
/* ===== 小提示（固定底部，自动消失） ===== */
/* ===== 提示词案例（输入框右上角 ❖ 菜单，按当前生图模式切换，点击填入） ===== */
/* ===== 模型路径选择（浏览弹窗 + 保存） ===== */
(function(){
  const FIELDS = [
    { key:'comfyRoot',      img:'#imgComfyRoot',   vid:'' },
    { key:'pythonPath',     img:'#imgPythonPath',  vid:'#vidPythonPath' },
    { key:'modelPath',      img:'#imgModelPath',   vid:'#vidModelPath' },
    { key:'loraDirectory',  img:'#imgLoraDir',     vid:'#vidLoraDir' },
    { key:'checkpointPath', img:'#imgCheckpointPath', vid:'' },
    { key:'vaePath',        img:'#imgVaePath',     vid:'' },
    { key:'clipPath',       img:'#imgClipPath',    vid:'' },
  ];
  const setVal=(sel,val)=>{ if(!sel) return; const el=$(sel); if(el){ el.value=val; el.title=val; } };
  function fill(v){ for(const fd of FIELDS){ const val=v[fd.key]||''; setVal(fd.img,val); setVal(fd.vid,val); } }
  async function loadPaths(){
    try{
      const r=await api('settings'); if(!r.ok) return;
const DEFAULT_NEG = '低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲。';
      const j=await r.json();
      const eff=j.effective||{};
      // effective 里是解析后的默认值；用户显式配置的字段优先显示（与设置页一致）
      fill({ comfyRoot: eff.comfyRoot||'', pythonPath: eff.pythonPath||'', modelPath: eff.modelPath||'', loraDirectory: eff.loraDirectory||'', checkpointPath: eff.checkpointPath||'', vaePath: eff.vaePath||'', clipPath: eff.clipPath||'' });
    }catch(e){}
  }
  async function pickPath(btn){
    const key=btn.dataset.pickKey, kind=btn.dataset.pickKind||'dir';
    const names={ comfyRoot:'选择 ComfyUI 目录', pythonPath:'选择 Python 可执行文件', modelPath:'选择模型目录', loraDirectory:'选择 LoRA 目录', checkpointPath:'选择 checkpoint 文件', vaePath:'选择 VAE 文件', clipPath:'选择文本编码器文件' };
    const initial=btn.closest('div').querySelector('input').value||'';
    // 文本框已有路径时优先打开它：文件选择框打开所在目录，目录选择框直接打开该目录
    let hint=initial;
    if(kind==='file' && initial){ const i=Math.max(initial.lastIndexOf('\\'),initial.lastIndexOf('/')); if(i>0) hint=initial.slice(0,i); }
    btn.disabled=true;
    try{
      const r=await fetch(API+'studio-pick',{ method:'POST', credentials:'same-origin', headers:{'content-type':'application/json'}, body:JSON.stringify({ kind, title:names[key]||'选择路径', hint:hint }) });
      const j=await r.json();
      if(j.cancelled) return;
      if(!r.ok||j.error){ alert('选择失败：'+(j.error||('HTTP '+r.status))); return; }
      for(const fd of FIELDS){ if(fd.key!==key) continue; setVal(fd.img,j.path); setVal(fd.vid,j.path); }
      if(key==='comfyRoot'&&typeof window.bulkSyncComfyRoot==='function') window.bulkSyncComfyRoot();
      if(typeof window.studioConfigAutosave==='function') window.studioConfigAutosave();
      if(typeof window.studioRefreshPathViews==='function') window.studioRefreshPathViews();
      const hintEl=$('#pathPickHint'); if(hintEl) hintEl.textContent='已选择：'+j.path+'（已自动保存）';
    }catch(e){ alert('选择失败：'+e.message); }
    btn.disabled=false;
  }
  async function savePaths(btn){
    const hintEl=btn.parentElement.querySelector('#pathPickHint')||$('#pathPickHint');
    btn.disabled=true;
    try{
      let ok=0, fail=[];
      for(const fd of FIELDS){
        if(!fd.img) continue;
        const el=$(fd.img);
        const val=el?el.value.trim():'';
        if(!val) continue;
        const r=await fetch(API+'studio-save-path',{ method:'POST', credentials:'same-origin', headers:{'content-type':'application/json'}, body:JSON.stringify({ key:fd.key, value:val }) });
        if(r.ok) ok++; else { const j=await r.json().catch(()=>({})); fail.push(fd.key+': '+(j.error||('HTTP '+r.status))); }
      }
      if(fail.length){ alert('部分保存失败：\n'+fail.join('\n')); if(hintEl) hintEl.textContent='部分保存失败，请检查'; }
      else if(ok){ if(hintEl) hintEl.textContent='已保存 '+ok+' 项。注意：模型路径类改动重启 DSH 后生效'; }
      else { if(hintEl) hintEl.textContent='没有可保存的内容'; }
    }catch(e){ alert('保存失败：'+e.message); }
    btn.disabled=false;
  }
  document.querySelectorAll('[data-pick-key]').forEach(btn=>btn.addEventListener('click',()=>pickPath(btn)));
  const sb=$('#pathSaveBtn'); if(sb) sb.addEventListener('click',()=>savePaths(sb));
  const sv=$('#pathSaveBtnV'); if(sv) sv.addEventListener('click',()=>savePaths(sv));
  loadPaths();
})();

/* ===== 图像页配置：本机默认路径 + 本地持久化（localStorage） ===== */
/* ===== 四页参数自动写入配置文件：改任何参数（含选路径）就全量落盘 ===== */
/* 后端把每页写到 config\视频.json / 音乐.json / 语音.json（图像另走按模式文件 图像_<模式>.json），名称与值同一行 */
(function(){
  // 每页要采集的控件 id（只列有值的输入类控件，跳过按钮/展示控件）
  const FIELDS={
    image:['imgComfyRoot','imgPrompt','imgTitle','imgNeg','imgOrientSel','imgMpSel','imgW','imgH','imgSteps','imgCfg','imgSched','imgSeed','imgBatch','imgFormat',
           'imgMode','imgPythonPath','imgCheckpointPath','imgVaePath','imgClipPath'],
    video:['vidPromptMode','vidPrompt','vidPromptFree','durRange','vidRes','vidSteps','vidSeed','vidPythonPath','vidModelPath',
           'vidLoraDir','vidNeg','vidSampler','vidCfg','crf','segN','shiftVideo','shiftAudio'],
    music:['musStyle','musLyrics','musDur','musSeed'],
    voice:['voiceText','voiceVoice','voiceRate']
  };
  const CHECKS={ image:['imgCustomOn','imgTransparent'] }; // 勾选框
  function val(id){ const el=document.getElementById(id); if(!el) return undefined; return el.value; }
  function collect(tab){
    const out={};
    (FIELDS[tab]||[]).forEach(id=>{ const v=val(id); if(v!==undefined) out[id]=v; });
    (CHECKS[tab]||[]).forEach(id=>{ const el=document.getElementById(id); if(el) out[id]=!!el.checked; });
    if(tab==='video'){
      const pm=document.querySelector('#vidPromptMode .pmode-btn.active'); if(pm) out.vidPromptMode=pm.dataset.pm;
      const vb=document.getElementById('vidVramBudget'); if(vb) out.vidVramBudget=vb.value;
      const tc=document.getElementById('vidTextCache'); if(tc) out.vidTextCache=tc.value;
    }
    if(tab==='image'){
      const lora=Array.from(document.querySelectorAll('#imgLoraRows .lora-path')).map(e=>e.value.trim()).filter(Boolean);
      out.loraFiles=lora;
    }
    return out;
  }
  let saveTimer=null;
  function writeAll(){
    const tabs={};
    Object.keys(FIELDS).forEach(t=>{ if(t==='image') return; tabs[t]=collect(t); });
    fetch(API+'studio-save-config',{ method:'POST', credentials:'same-origin',
      headers:{'content-type':'application/json'}, body:JSON.stringify({tabs}) }).catch(()=>{});
  }
  function schedule(){ clearTimeout(saveTimer); saveTimer=setTimeout(writeAll, 500); }
  // 四页里任意 input/change（含下拉、滑块、勾选、文本框）都触发；路径选择后由 pickPath 手动触发
  ['panel-image','panel-video','panel-music','panel-voice'].forEach(pid=>{
    const p=document.getElementById(pid);
    if(p){ p.addEventListener('input',schedule); p.addEventListener('change',schedule); }
  });
  window.studioConfigAutosave=writeAll; // 供路径选择等手动调用
  // 不在首屏自动落盘：配置文件是唯一来源，只有用户实际改动才写回
})();

/* 视频页画幅按钮单选 */
$$('.ratio-grid').forEach(g => {
  g.addEventListener('click', e => {
    const b = e.target.closest('.ratio');
    if(!b) return;
    g.querySelectorAll('.ratio').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
  });
});

/* ========== 视频页：时长联动 ========== */
dur.addEventListener('input', () => {
  const s = +dur.value, f = frameCount(s);
  $('#durVal').textContent = s + 's';
  $('#frameHint').textContent = String(f);
  recalc();
});
/* 首屏先把时长框填对 */
$('#durVal').textContent = dur.value + 's';
$('#frameHint').textContent = String(frameCount(+dur.value));

/* 种子随机 */
$('#vidSeed').addEventListener('input', recalc);

/* 时间线加镜 */
/* ========== 实时估算 ========== */
/* 视频：实测 640×384 / 6 步 / 73 帧 ≈ 31.6s，20 步 ≈ 81s → 每帧 0.15+0.047*steps 秒 */
/* 图像：1328×1328 / 20 步 ≈ 4.2s 量级 */
/* 分辨率下拉变化也重算 */
['#vidRes','#segN','#imgBatch'].forEach(sel => {
  const el = $(sel); if(el) el.addEventListener('change', recalc);
});

/* ========== 面板切换 ========== */
/* 停止按钮：生成中按钮变「停止」，点击停止 */
async function stopVideo(){
  clearInterval(pollTimer);
  try { if(window.__curVid) await api('action', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action:'cancel', id: window.__curVid }) }); } catch {}
  const btn=$('#vidGo');
  setStudioBusy(false);
  if(btn){ btn.dataset.selfRunning=''; disarmStop(btn); btn.disabled=false; btn.textContent='生成视频'; }
}
/* ========== 后端接入 ========== */
/* 状态灯：引擎就绪 / 显存 */
/* ---------- LoRA 列表 ---------- */
/* 收集某个容器里勾选的 LoRA，输出 tela 的 "path|scale" 形式 */
function selectedLoras(boxSel){
  const box = document.querySelector(boxSel);
  if (!box) return [];
  const out = [];
  box.querySelectorAll('input[data-lora]:checked').forEach(cb => {
    const item = loraList[+cb.dataset.lora];
    if (!item) return;
    const w = box.querySelector('input[data-weight="' + cb.dataset.lora + '"]');
    const s = w && w.value !== '' ? Number(w.value) : 1;
    out.push(item.path + '|' + (Number.isFinite(s) ? s : 1));
  });
  return out;
}

/* ---------- 视频渲染 ---------- */
let pollTimer = null;

async function renderVideo(){
  const btn = $('#vidGo');
  if (!btn) return;
  if (studioBusy) { alert('已有任务正在使用 ComfyUI，请等它结束再提交。'); return; }
  const prompt = ($('#vidPrompt').value || '').trim();
  // 结构化态只填了字段名不算内容：至少有一个字段写了实际文字
  if (vidPromptMode === 'struct') {
    const hasBody = vidTplDefs().some(d => {
      if (d.key === 'summary') return vidPrefixes().length > 0 || (vidDraft.struct[vidFieldKey('summary')] || '').trim();
      if (d.key === 'music') return (vidDraft.struct[vidFieldKey('music')] || '').trim().length > 0;
      return (vidDraft.struct[vidFieldKey(d.key)] || '').trim().length > 0;
    });
    if (!hasBody) { alert('请至少填写一个结构化字段，或切到「自由输入」写提示词'); return; }
  }
  if (!prompt) { alert('请先填写提示词'); return; }

  // 下拉框的 value 就是 tela 档位名，直接透传
  const preset = $('#vidRes').value;

  // tela 只接受 0–2147483647 的整数，-1/空 = 随机（不传即可）
  const rawSeed = $('#vidSeed').value.trim();
  let seed = null;
  if (rawSeed !== '' && rawSeed !== '-1') {
    const n = Number(rawSeed);
    if (!Number.isInteger(n) || n < 0 || n > 2147483647) { alert('种子需为 0–2147483647 的整数，或留空随机'); return; }
    seed = n;
  }

  const steps = +$('#vidSteps').value;
  const payload = {
    prompt,
    negativePrompt: ($('#vidNeg') && $('#vidNeg').value) || '',
    duration: +dur.value,
    preset,
    steps: preset.startsWith('turbo') ? undefined : steps,
    seed,
    loras: selectedLoras('#vidLoraList'),
    model: ($('#vidModel') && $('#vidModel').value) || 'auto'
  };

  btn.disabled = true;
  btn.textContent = '提交中…';
  setStudioBusy(true, '视频生成');
  btn.dataset.selfRunning = '1';
  try {
    const r = await api('studio-render', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    btn.textContent = '渲染中…';
    window.__curVid = r.id;
    armStop(btn, () => stopVideo(), '生成视频');
    pollJob(r.id);
  } catch (e) {
    setStudioBusy(false);
    btn.dataset.selfRunning = '';
    btn.disabled = false;
    btn.textContent = '生成视频';
    alert('提交失败：' + e.message);
  }
}

function pollJob(id){
  clearInterval(pollTimer);
  const btn = $('#vidGo');
  pollTimer = setInterval(async () => {
    try {
      const s = await api('studio-job?id=' + id);
      if (s.status === 'complete') {
        clearInterval(pollTimer);
        setStudioBusy(false);
        if(btn) btn.dataset.selfRunning = ''; disarmStop(btn);
        if (btn) { btn.disabled = false; btn.textContent = '生成视频'; }
        showVideo(s);
      } else if (s.status === 'failed') {
        clearInterval(pollTimer);
        setStudioBusy(false);
        if(btn) btn.dataset.selfRunning = ''; disarmStop(btn);
        if (btn) { btn.disabled = false; btn.textContent = '生成视频'; }
        alert('渲染失败：' + s.error);
      } else if (btn) {
        if (btn.dataset.stop !== '1') btn.textContent = '渲染中 ' + s.elapsed_seconds + 's';
      }
    } catch (e) {
      clearInterval(pollTimer);
      setStudioBusy(false);
      if(btn) btn.dataset.selfRunning = ''; disarmStop(btn);
      if (btn) { btn.disabled = false; btn.textContent = '生成视频'; }
    }
  }, 1500);
}

const VC_BTN = 'background:#161b22;color:#c9d1d9;border:1px solid #30363d;'
  + 'border-radius:5px;padding:2px 7px;font-size:13px;line-height:1.3;cursor:pointer';

function fmtVideoTime(t){
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

// 视频自定义控件条：失败时恢复原生 controls 兜底。
function initVideoControls(stage, v){
  try {
    const play = stage.querySelector('.vc-play');
    const back = stage.querySelector('.vc-back');
    const fwd = stage.querySelector('.vc-fwd');
    const seek = stage.querySelector('.vc-seek');
    const time = stage.querySelector('.vc-time');
    const mute = stage.querySelector('.vc-mute');
    const vol = stage.querySelector('.vc-vol');
    const full = stage.querySelector('.vc-full');
    if (!play || !seek || !time) throw new Error('controls missing');

    let seeking = false; // 拖动进度条时暂停 timeupdate 回写，避免抢滑块
    const syncPlay = () => { play.textContent = v.paused ? '▶' : '⏸'; };
    play.addEventListener('click', () => {
      if (v.paused) v.play().catch(() => {}); else v.pause();
      syncPlay();
    });
    v.addEventListener('play', syncPlay);
    v.addEventListener('pause', syncPlay);

    back.addEventListener('click', () => { v.currentTime = Math.max(0, v.currentTime - 5); });
    fwd.addEventListener('click', () => {
      const end = isFinite(v.duration) ? v.duration : v.currentTime + 5;
      v.currentTime = Math.min(end, v.currentTime + 5);
    });

    const paint = () => {
      const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      if (!seeking) seek.value = d ? String(Math.round(v.currentTime / d * 1000)) : '0';
      time.textContent = fmtVideoTime(v.currentTime) + ' / ' + fmtVideoTime(d);
    };
    v.addEventListener('timeupdate', paint);
    v.addEventListener('loadedmetadata', paint);
    paint();

    seek.addEventListener('pointerdown', () => { seeking = true; });
    const doSeek = () => {
      const d = isFinite(v.duration) ? v.duration : 0;
      v.currentTime = d * (Number(seek.value) / 1000);
    };
    seek.addEventListener('input', doSeek);
    seek.addEventListener('change', () => { doSeek(); seeking = false; });
    window.addEventListener('pointerup', () => { seeking = false; });

    // 初始 muted，音量滑块从 0 起；拖音量即取消静音。
    const syncMute = () => {
      mute.textContent = (v.muted || v.volume === 0) ? '🔇' : '🔊';
      vol.value = v.muted ? '0' : String(v.volume);
    };
    mute.addEventListener('click', () => {
      v.muted = !v.muted;
      if (!v.muted && v.volume === 0) v.volume = 0.8;
      syncMute();
    });
    vol.addEventListener('input', () => {
      v.volume = Number(vol.value);
      v.muted = v.volume === 0;
      syncMute();
    });
    syncMute();

    full.addEventListener('click', () => {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (stage.requestFullscreen) stage.requestFullscreen();
        else if (v.requestFullscreen) v.requestFullscreen();
      } catch (e) { /* 全屏被拒就忽略 */ }
    });
  } catch (e) {
    v.controls = true; // 兜底：控件坏了也要能播
  }
}

function showVideo(s){
  const stage = $('#vidMock');
  if (!stage) return;
  let badge = stage.querySelector('.badge');
  if (badge) badge.textContent = '加载中…';

  // 记住这条片子：创作页每次点「创作」都是磁盘静态重新加载，
  // 不存下来切走再回来就只剩占位渐变，用户会以为生成结果丢了。
  try {
    localStorage.setItem('studio:lastVideo', JSON.stringify({
      id: s.id, playback_url: s.playback_url, frames: s.frames,
      width: s.width, height: s.height, seconds: s.seconds || s.duration_seconds
    }));
  } catch { /* 隐私模式禁用存储时忽略 */ }

  // 静音自动播放：浏览器只放行静音 autoplay，这样首帧一定能解出来。
  // 自定义控件条：播放/暂停、±5s、可拖进度条、时间、音量、全屏。
  stage.style.cssText = 'position:relative;display:flex;flex-direction:column;overflow:hidden';
  stage.innerHTML = '<video loop muted autoplay playsinline preload="auto"'
    + ' style="position:relative;inset:auto;width:100%;flex:1;min-height:0;'
    + 'object-fit:contain;background:#000" src="'
    + s.playback_url + '"></video>'
    + '<div class="vid-diag" style="position:absolute;top:6px;left:8px;z-index:4;'
    + 'font-size:11px;color:#3fb950;background:rgba(0,0,0,.55);padding:2px 7px;'
    + 'border-radius:4px;pointer-events:none"></div>'
    + '<div class="vid-ctrl" style="display:flex;align-items:center;gap:6px;flex:0 0 auto;'
    + 'padding:6px 8px;background:#0d1117;border-top:1px solid #30363d">'
    + '<button class="vc-play" title="播放/暂停" style="' + VC_BTN + '">⏸</button>'
    + '<button class="vc-back" title="后退 5 秒" style="' + VC_BTN + '">⏪</button>'
    + '<button class="vc-fwd" title="快进 5 秒" style="' + VC_BTN + '">⏩</button>'
    + '<input class="vc-seek" type="range" min="0" max="1000" value="0"'
    + ' style="flex:1;min-width:60px;accent-color:#58a6ff;cursor:pointer">'
    + '<span class="vc-time" style="font-size:11px;color:#c9d1d9;white-space:nowrap;'
    + 'font-variant-numeric:tabular-nums">00:00 / 00:00</span>'
    + '<button class="vc-mute" title="静音/取消静音" style="' + VC_BTN + '">🔇</button>'
    + '<input class="vc-vol" type="range" min="0" max="1" step="0.05" value="0"'
    + ' style="width:56px;accent-color:#58a6ff;cursor:pointer">'
    + '<button class="vc-full" title="全屏" style="' + VC_BTN + '">⛶</button>'
    + '</div>';
  const v = stage.querySelector('video');
  if (!v) return;
  initVideoControls(stage, v);
  // 旧的 .badge 已被 innerHTML 重写掉，把诊断角标重定向到新的可见元素。
  badge = stage.querySelector('.vid-diag');
  if (badge) badge.textContent = '加载中…';

  // 失败时必须让人看见原因：黑屏 + 静默是最难查的状态。
  // <video> 的 error 事件只给错误码，所以再用 HEAD 探一次拿真实 HTTP 状态。
  v.addEventListener('error', async () => {
    let detail = '无法加载视频';
    const code = v.error && v.error.code;
    if (code === 1) detail = '加载被中断';
    else if (code === 2) detail = '网络错误';
    else if (code === 3) detail = '解码失败';
    else if (code === 4) detail = '地址不可用或格式不支持';
    try {
      const r = await fetch(s.playback_url, { method: 'HEAD' });
      detail += '（HTTP ' + r.status + '）';
      if (!r.ok) {
        const t = await r.text().catch(() => '');
        if (t) detail += '：' + t.slice(0, 160);
      }
    } catch (e) { /* fetch 也失败就只报错误码 */ }
    if (badge) badge.textContent = '视频加载失败';
    stage.insertAdjacentHTML('beforeend',
      '<div style="position:absolute;inset:0;display:grid;place-items:center;'
      + 'background:rgba(0,0,0,.72);color:#ff9a9a;font-size:12.5px;line-height:1.7;'
      + 'text-align:center;padding:24px;z-index:5">'
      + '<div><div style="font-weight:600;margin-bottom:6px">视频加载失败</div>'
      + '<div style="color:#ccc;max-width:520px;word-break:break-all">'
      + detail.replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]))
      + '</div></div></div>');
  }, { once: true });

  v.addEventListener('loadeddata', () => {
    if (badge && v.duration) {
      const mm = String(Math.floor(v.duration / 60)).padStart(2, '0');
      const ss = String(Math.floor(v.duration % 60)).padStart(2, '0');
      badge.textContent = mm + ':' + ss + ' · ' + (s.frames || (s.frames === 0 ? 0 : '视频'));
    }
    // Range 自检：能不能拖进度条取决于服务端是否回 206。
    // 直接发一个字节区间请求，把结论摆在角标上，省得黑屏时靠猜。
    (async () => {
      try {
        const r = await fetch(s.playback_url, { headers: { Range: 'bytes=1000-1999' } });
        const cr = r.headers.get('content-range') || '';
        const ok = r.status === 206;
        if (badge) {
          const base = badge.textContent.replace(/\s*·\s*Range.*$/, '');
          badge.textContent = base + (ok ? ' · Range 206' : ' · Range ' + r.status);
        }
        // 把完整证据留在 title，鼠标悬停或截图都能看到。
        if (badge) badge.title = 'Range 自检: HTTP ' + r.status + '  content-range=' + (cr || '(none)');
      } catch (e) {
        if (badge) { badge.textContent = badge.textContent + ' · Range 失败'; badge.title = String(e); }
      }
    })();
  }, { once: true });
}

/* ---------- 图像渲染 ---------- */
let jobsCache = [], revision = null;

/* 生成步骤显示：排队→加载模型→采样第n/m步→保存图片→完成 */
// 单张计时：点击生图起计时，每秒刷新主行追加「已用时 Ns」
/* ---------- 图像舞台：Inpaint 蒙版画布 ---------- */
/* ---------- 图像舞台：草记框选（尽力而为，往提示词追加区域标注） ---------- */
(function(){
  const layer = document.getElementById('imgBoxLayer');
  const canvas = document.getElementById('imgBoxCanvas');
  const toggle = document.getElementById('imgBoxToggle');
  const clearBtn = document.getElementById('imgBoxClear');
  const prompt = document.getElementById('imgPrompt');
  if (!layer || !canvas || !toggle || !prompt) return;
  const ctx = canvas.getContext('2d');
  const COLORS = [
    { key: 'red',   css: '#ff4d4f' },
    { key: 'green', css: '#3ddc84' },
    { key: 'blue',  css: '#4f9dff' }
  ];
  let boxes = [], drag = null, marked = false;

  function sizeCanvas(){
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width));
    canvas.height = Math.max(1, Math.round(r.height));
    redraw();
  }
  function redraw(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    boxes.forEach((b, i) => {
      ctx.strokeStyle = COLORS[b.color].css;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = COLORS[b.color].css;
      ctx.font = '12px sans-serif';
      ctx.fillText(String(i + 1), b.x + 4, b.y + 14);
    });
    if (drag) {
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(drag.x, drag.y, drag.w, drag.h);
      ctx.setLineDash([]);
    }
  }
  function syncPrompt(){
    const base = (prompt.value || '').replace(/\n*\[区域标注\][\s\S]*$/, '').trimEnd();
    if (!boxes.length) { prompt.value = base; marked = false; return; }
    const lines = boxes.map((b, i) =>
      'Inside the ' + COLORS[b.color].key + ' box ' + (i + 1) + ': ' + (b.desc || 'describe this region'));
    prompt.value = (base ? base + '\n' : '') + '[区域标注]\n' + lines.join('\n');
    marked = true;
  }
  function open(on){
    layer.hidden = !on;
    toggle.classList.toggle('active', on);
    if (on) requestAnimationFrame(sizeCanvas);
  }
  function pos(e){
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  toggle.addEventListener('click', () => open(layer.hidden));
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    const p = pos(e);
    drag = { x: p.x, y: p.y, w: 0, h: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = pos(e);
    drag.w = p.x - drag.x;
    drag.h = p.y - drag.y;
    redraw();
  });
  canvas.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    const x = d.w < 0 ? d.x + d.w : d.x;
    const y = d.h < 0 ? d.y + d.h : d.y;
    const w = Math.abs(d.w), h = Math.abs(d.h);
    if (w < 10 || h < 10) { redraw(); return; }
    boxes.push({ x, y, w, h, color: boxes.length % COLORS.length, desc: '' });
    syncPrompt();
    redraw();
  });
  canvas.addEventListener('pointercancel', () => { drag = null; redraw(); });
  if (clearBtn) clearBtn.addEventListener('click', () => {
    boxes = []; drag = null;
    syncPrompt();
    redraw();
  });
  window.imgBoxView = {
    get active(){ return !layer.hidden; },
    get count(){ return boxes.length; }
  };
})();

/* ---------- 绑定 ---------- */
/* ========== #3 关键帧选图 + 裁剪 ========== */
document.querySelectorAll('.frame-slot').forEach(slot => {
  slot.addEventListener('click', () => {
    frameTarget = slot.dataset.slot;
    if(frameFile) frameFile.click();
  });
});
/* ========== 视频参考素材上传：源视频 / 参考图 / 参考音频 ==========
   三个 drop 区此前只有样式、没有点击绑定，点了没反应。
   这里补上：点 drop → 打开系统文件选择器 → 选中后显示缩略图/文件名，
   并存入 vidRefs 备用（第一步只做选择+预览，不随生成提交）。 */
const vidRefs = { srcVideo: [], refImage: [], refAudio: [] };
const VID_PICK = {
  srcVideo: { drop:'#vidSrcDrop', input:'#vidSrcFile', multiple:false, kind:'video' },
  refImage: { drop:'#vidRefDrop', input:'#vidRefFile', multiple:true,  kind:'image' },
  refAudio: { drop:'#vidAudioDrop', input:'#vidAudioFile', multiple:true, kind:'audio' }
};
function renderVidPick(key){
  const cfg = VID_PICK[key];
  const drop = $(cfg.drop);
  if(!drop) return;
  const files = vidRefs[key];
  if(!files.length){
    drop.innerHTML = key === 'srcVideo'
      ? '<b>＋</b>拖入源视频<span class="sub">每段自动绑定 &lt;Video 1&gt;</span>'
      : key === 'refImage'
        ? '<b>＋</b>拖入参考图<span class="sub">最多 9 张 · 提示词内用 &lt;Picture N&gt; 引用</span>'
        : '<b>＋</b>音频<span class="sub">最多 3 条 · &lt;Audio J&gt;</span>';
    return;
  }
  drop.innerHTML = files.map(f => {
    const name = String(f.name).replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
    if(cfg.kind === 'image'){
      return '<div style="display:inline-flex;align-items:center;gap:6px;margin:3px;'
        + 'padding:3px 6px;background:rgba(88,166,255,.12);border:1px solid #30363d;'
        + 'border-radius:6px;max-width:100%">'
        + '<img src="' + f.url + '" style="width:34px;height:34px;object-fit:cover;border-radius:4px">'
        + '<span style="font-size:11px;color:#c9d1d9;overflow:hidden;text-overflow:ellipsis;'
        + 'white-space:nowrap;max-width:220px">' + name + '</span></div>';
    }
    return '<div style="display:block;margin:3px;padding:4px 6px;background:rgba(88,166,255,.12);'
      + 'border:1px solid #30363d;border-radius:6px;font-size:11px;color:#c9d1d9;'
      + 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
      + (cfg.kind === 'video' ? '🎬 ' : '🎵 ') + name + '</div>';
  }).join('');
}
Object.keys(VID_PICK).forEach(key => {
  const cfg = VID_PICK[key];
  const drop = $(cfg.drop), input = $(cfg.input);
  if(drop) drop.addEventListener('click', () => { if(input) input.click(); });
  if(input) input.addEventListener('change', async () => {
    const picked = Array.from(input.files || []);
    if(key !== 'srcVideo') vidRefs[key] = [];
    for(const f of picked){
      let url = '';
      if(cfg.kind === 'image'){
        url = await new Promise(res => {
          const rd = new FileReader();
          rd.onload = () => res(rd.result); rd.onerror = () => res(''); rd.readAsDataURL(f);
        });
      }
      vidRefs[key].push({ name:f.name, size:f.size, type:f.type, file:f, url });
    }
    renderVidPick(key);
    input.value = '';
  });
});

/* 裁剪编辑器：canvas 拖动框选，确认后写回槽位 */
const cropFirstBtn = $('#cropFirst'), cropLastBtn = $('#cropLast');
if(cropFirstBtn) cropFirstBtn.addEventListener('click', () => openCrop('first'));
if(cropLastBtn) cropLastBtn.addEventListener('click', () => openCrop('last'));

/* ---------- 绑定 ---------- */
const goVideo = $('#vidGo');
if (goVideo) goVideo.addEventListener('click', () => stopClick(goVideo, renderVideo));
/* ========== 历史视频 ========== */
// 直接把磁盘上已经渲染好的片子列出来，点一下就加载 —— 不必为了看一眼而重新渲染，
// 那既费 GPU 又费时间。
async function loadHistory(){
  const sel = document.getElementById('vidHistory');
  if (!sel) return;
  try {
    const r = await api('studio-clips');
    const items = (r && r.items) || [];
    const badge = document.getElementById('vidCount');
    if (badge) badge.textContent = items.length + ' 条';
    sel.innerHTML = '<option value="">已有视频…</option>';
    if (!items.length) {
      sel.innerHTML += '<option value="" disabled>（空列表）</option>';
      // 空列表时把服务端原始回应摆在角标上，一眼看出是路径不对还是没匹配到文件。
      const badge = document.getElementById('vidBadge');
      if (badge) {
        badge.textContent = JSON.stringify(r).slice(0, 240);
        badge.style.fontSize = '10px';
      }
      return;
    }
    for (const it of items) {
      const d = new Date(it.at);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const when = hh + ':' + mm;
      const size = Math.round(it.bytes / 1024) + 'KB';
      const label = when + ' · ' + size + (it.prompt ? ' · ' + it.prompt : '');
      const o = document.createElement('option');
      o.value = it.id;
      o.textContent = label.length > 58 ? label.slice(0, 58) + '…' : label;
      sel.appendChild(o);
    }
  } catch (e) {
    // 把真正的失败原因留在下拉里，别只写一句「失败」就完事。
    sel.innerHTML = '<option value="">加载失败：' + String(e && e.message || e) + '</option>';
    sel.title = String(e && e.stack || e);
    const badge2 = document.getElementById('vidCount');
    if (badge2) { badge2.textContent = 'ERR'; badge2.style.color = '#f85149'; badge2.title = String(e && e.message || e); }
  }
}

(function wireHistory(){
  const sel = document.getElementById('vidHistory');
  if (!sel) return;
  // 不用 alert：原生弹窗会把后续操作全挡住，这里改成原地提示。
  const note = (txt, color) => {
    const b = document.getElementById('vidCount');
    if (b) { b.textContent = txt; b.style.color = color || '#8b949e'; b.title = txt; }
  };
  const loadClip = async (id) => {
    if (!id) { note(''); return; }
    note('...', '#d29922');
    try {
      const job = await api('studio-job?id=' + encodeURIComponent(id));
      if (job && job.status === 'complete') {
        showVideo(job);
        note('已加载', '#3fb950');
      } else {
        note('状态 ' + (job && job.status), '#f85149');
      }
    } catch (e) {
      note('ERR ' + String(e && e.message || e).slice(0, 40), '#f85149');
    }
  };
  sel.addEventListener('change', () => loadClip(sel.value));
  loadHistory().then(() => {
    // 打开页面就自动加载最新一条成片：创作页是静态重载，
    // 不自动恢复的话每次回来都是占位渐变，等于白渲染一遍。
    const opts = Array.from(sel.options);
    const first = opts.find(o => o.value);
    note('n=' + opts.length + ' v=' + (first ? first.value.slice(0, 6) : 'null'), '#d29922');
    if (first) {
      sel.value = first.value;
      loadClip(first.value);
    }
  });
})();

/* ========== 初始化 ========== */
// 恢复上一次渲染的视频：创作页是静态重载，不恢复就等于每次都清空。
(function restoreLastVideo(){
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('studio:lastVideo') || 'null'); } catch { return; }
  if (!saved || !saved.playback_url) return;
  // 异步确认任务还在，避免恢复出一个 404 的播放器。
  api('studio-job?id=' + encodeURIComponent(saved.id)).then(s => {
    if (s && s.status === 'complete' && s.playback_url) showVideo(s);
  }).catch(() => {
    // 片子已被清理，就别再让占位控件假装有内容。
    try { localStorage.removeItem('studio:lastVideo'); } catch {}
  });
})();

/* ========== 音乐页：YuE2 文生音乐 ========== */
/* ========== 语音合成页：edge-tts 最小可运行 ========== */
(function(){ let m='t2i'; try{ const s=localStorage.getItem('studioImgSegMode'); if(s && ['t2i','i2i','edit','multi'].includes(s)) m=s; }catch(e){} setImgMode(m); })();
/* 结构化拼装器初始化：默认展开结构化（B），先建字段再 setVidMode 会按 t2v 应用三段式 */
renderVidStructFields();
setVidPromptMode('struct');
setVidMode('t2v');