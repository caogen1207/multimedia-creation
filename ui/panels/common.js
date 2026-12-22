/* ========== 工具 ========== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* 帧数公式：5 + 17*ceil((s*24-5)/17) */
const frameCount = s => s<=0 ? 0 : 5 + 17*Math.ceil((s*24-5)/17);

/* 进度条填充 + 数值显示 */
function paint(el, decimals){
  const min = +el.min || 0, max = +el.max || 100, v = +el.value;
  el.style.setProperty('--p', ((v-min)/(max-min)*100)+'%');
  const out = el.parentElement.querySelector('.val');
  if(!out || el.dataset.suffix) return;   // 有时长后缀的由上层自己写
  if(decimals === undefined){
    const dot = el.step && el.step.indexOf('.') > -1;
    decimals = dot ? el.step.split('.')[1].length : 0;
  }
  out.textContent = decimals ? v.toFixed(decimals) : String(v);
}
// dur 被 recalc/vidStamp 等早期逻辑读取（首屏 applyCfg 会派发事件触发它们），
// 声明必须放在首次使用之前，否则 const 的 TDZ 抛 "Cannot access 'dur' before initialization"
const dur = $('#durRange');
$$('input[type=range]').forEach(el => { paint(el); el.addEventListener('input', () => { paint(el); recalc(); }); });

/* ========== 图像页：比例 ↔ 分辨率联动 ========== */
/* ========== 图像页：方向 + 百万像素 + 自定义尺寸 ========== */
const ORIENT_RATIO = { landscape: 16/9, square: 1, portrait: 9/16, r43: 4/3, r34: 3/4, r23: 2/3, r32: 3/2 };

let imgOrient = 'square';
let imgMp = 1;
let imgCustom = false;

/* 按目标像素数与方向算出 16 的倍数尺寸 */
function calcSize(mp, orient){
  const target = mp * 1e6;
  const r = ORIENT_RATIO[orient] || 1;
  let w = Math.sqrt(target * r);
  let h = Math.sqrt(target / r);
  // 编辑/多图模式尺寸需 32 的倍数（原生编辑要求），其余模式 16 的倍数
  const seg = ($('#imgModes .seg.active')?.dataset.mode) || '';
  const stepN = (seg === 'edit' || seg === 'multi') ? 32 : 16;
  const snap = v => Math.max(256, Math.min(2048, Math.round(v / stepN) * stepN));
  return [snap(w), snap(h)];
}

function currentSize(){
  if (imgCustom) {
    const w = +$('#imgW').value, h = +$('#imgH').value;
    return [w, h];
  }
  return calcSize(imgMp, imgOrient);
}

function syncSizeUi(){
  const [w, h] = currentSize();
  const hint = $('#imgPxHint');
  if (hint) hint.textContent = (w * h / 1e6).toFixed(2) + 'MP';
  const actual = $('#imgResActual');
  if (actual) actual.textContent = w + ' × ' + h + ' · ' + (w * h / 1e6).toFixed(2) + 'MP';
  // 自定义框跟随显示当前值
  const wi = $('#imgW'), hi = $('#imgH');
  if (wi && !imgCustom) wi.value = w;
  if (hi && !imgCustom) hi.value = h;
  // 预览框跟随比例
  const mock = $('#imgMock');
  if (mock) mock.style.aspectRatio = w + '/' + h;
}

/* 方向下拉 */
const customOn = $('#imgCustomOn');
/* 自定义尺寸：比例 → 常用尺寸联动（左选比例过滤右尺寸；未选比例列全部尺寸） */
const RATIO_SIZES = {
  '1:1': ['1024×1024','1328×1328','1536×1536','1920×1920','2048×2048','1088×1088'],
  '16:9': ['1664×928','1536×864','1280×720','1024×576','1792×1008','2048×1152','1920×1088','960×544'],
  '9:16': ['928×1664','864×1536','720×1280','576×1024','1008×1792','1152×2048','1088×1920','544×960'],
  '4:3': ['1472×1104','1536×1152','1024×768','768×576','1920×1440'],
  '3:4': ['1104×1472','1152×1536','768×1024','576×768','1440×1920'],
  '3:2': ['1584×1056','1536×1024','1152×768','768×512','1728×1152','2016×1344'],
  '2:3': ['1056×1584','1024×1536','768×1152','512×768','1152×1728','1344×2016'],
  '4:5': ['1088×1360'],
  'a4': ['1424×2016','2016×1424','720×1024','1024×720'],
};
const SIZE_NOTE = {
  '1088×1088': '≈1080p 方图',
  '1920×1088': '≈1080p 横屏',
  '1088×1920': '≈1080p 竖屏壁纸',
  '1088×1360': '≈1080p 4:5 社媒竖版',
  '1424×2016': 'A4 竖版',
  '2016×1424': 'A4 横版',
  '960×544': '≈1080p 横屏半尺寸',
  '544×960': '≈1080p 竖屏半尺寸',
  '720×1024': 'A4 竖版',
  '1024×720': 'A4 横版'
};
function rebuildSizeSel(){
  const rs=$('#imgRatioSel'), ss=$('#imgSizeSel'); if(!rs||!ss) return;
  const ratio=rs.value||'';
  let items=[];
  if(ratio && RATIO_SIZES[ratio]) items=RATIO_SIZES[ratio].slice();
  else Object.keys(RATIO_SIZES).forEach(k=>{ items=items.concat(RATIO_SIZES[k]); });
  ss.innerHTML='<option value="">选择尺寸</option>'+items.map(s=>'<option value="'+s+'">'+s+(SIZE_NOTE[s]?' · '+SIZE_NOTE[s]:'')+'</option>').join('');
}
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
let vidPromptMode = 'struct';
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
const VID_MODE_META = {
  t2v : {label:'文生视频', weight:'fl2va', multi:false},
  i2v : {label:'图生视频', weight:'fl2va', multi:false},
  fl2v: {label:'首尾帧',   weight:'fl2va', multi:false},
  r2v : {label:'参考生视频', weight:'ref2va', multi:false},
  shots:{label:'多镜头',   weight:'ref2va', multi:true},
  v2v : {label:'视频改视频', weight:'ref2va', multi:false},
  swap: {label:'人物替换',   weight:'ref2va', multi:false}
};
let vidMode = 't2v';

function applyShow(root, mode){
  root.querySelectorAll('[data-show]').forEach(el => {
    el.hidden = !el.dataset.show.split(' ').includes(mode);
  });
}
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
const IMG_MODE_META = {
  t2i  : {label:'提示词', drop:null, prev:false},
  i2i  : {label:'变换描述', drop:'参考图 1 张 · 变体保留构图，变化幅度可调', prev:false},
  edit : {label:'编辑指令', drop:'原图 1 张按指令修改；多张参考用 &lt;image1&gt; 指向', prev:true},
  multi: {label:'提示词', drop:'2–10 张 · 提示词里用 &lt;image1&gt;–&lt;image10&gt; 指向，本机与远程均可', prev:true}
};
/* 透明输出只支持纯文生图：非 t2i 模式自动取消并置灰 */
function syncImgTransparent(){
  const cb = $('#imgTransparent'); if(!cb) return;
  const pure = $('#imgModes .seg.active')?.dataset.mode === 't2i';
  cb.disabled = !pure;
  if(!pure && cb.checked){
    cb.checked = false;
  }
  // 参考图支持多图（本机 ComfyUI 与远程网关均接受 source_image_ids）：
  // 参考图存在时透明与参考图互斥，提交前置灰并在提示框说明。
  const hasRef = Number($('#imgRefGrid')?.dataset.count ?? 0) > 0;
  cb.disabled = !pure || hasRef;
  if(hasRef && cb.checked){
    cb.checked = false;
  }
  const hint = $('#imgTransparentHint');
  if(hint) hint.textContent = pure
    ? (hasRef
      ? '已选参考图：透明输出与参考图互斥，请先移除参考图再勾选。'
      : '勾选后输出带 alpha 的 PNG，背景透明；不勾选则正常绘制。透明输出可能引起色偏（模型特性）。')
    : '仅纯文生图可用；切回「文生图」后可勾选。';
}
function syncChangeStrengthUi(){
  const sel = $('#imgRefMode'); if(!sel) return;
  const variation = sel.value === 'variation' && !sel.disabled;
  const csFld = $('#imgChangeStrengthField'); if(csFld) csFld.style.display = variation ? '' : 'none';
  const cnFld = $('#imgCnField'); if(cnFld) cnFld.style.display = variation ? '' : 'none';
  const cnHint = $('#imgCnHint'); if(cnHint) cnHint.style.display = variation ? '' : 'none';
  const csStr = $('#imgCnStrengthField');
  if(csStr) csStr.style.display = (variation && imgCnId) ? '' : 'none';
  // 切到编辑/多图时清掉结构控制（后端不允许与编辑、多图同用）
  if(!variation && imgCnId){ imgCnId = null; imgCnName = ''; renderCnPreview(); }
}
function syncRefModeUi(mode){
  const sel = $('#imgRefMode'); if(!sel) return;
  const fld = $('#imgRefModeField'); if(fld) fld.style.display = (mode === 'multi') ? 'none' : '';
  if(mode === 'multi'){ sel.value = 'edit'; sel.disabled = true; }
  else {
    sel.disabled = false;
    if(mode === 'i2i') sel.value = 'variation';
    else if(mode === 'edit') sel.value = 'edit';
  }
  const lbl = $('#imgRefModeLabel');
  if(lbl) lbl.textContent = sel.value === 'edit' ? '编辑 · 按指令修改' : '变体 · 保留原图构图';
  if(window.__syncRefModeWidget) window.__syncRefModeWidget();
  syncChangeStrengthUi();
}
/* 参考方式自定义下拉：选项悬停显示说明；多图固定单项、文生图隐藏整卡，均不弹下拉 */
/* 生成模式联动：Turbo 支持纯文生图和图像编辑（B站UP主实测9步编辑）；图生图/多图自动用 Quality 并置灰 Turbo */
function setFieldVal(sel, v){ if(sel){ sel.value = v; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); } }
function syncGenModeUi(mode){
  const sel = $('#imgMode'); if(!sel) return;
  const turboOk = mode === 't2i' || mode === 'edit';
  const turboOpt = Array.from(sel.options).find(o => o.value === 'turbo');
  if(turboOpt) turboOpt.disabled = !turboOk;
  if(!turboOk && sel.value === 'turbo') sel.value = 'quality';
  // 图生图/多图后端不支持 turbo 变体：权重是 turbo 时自动切到非 turbo 档
  if(!turboOk){
    const ck = $('#imgCheckpointPath');
    if(ck && /turbo/i.test(ck.value)){
      setFieldVal(ck, IMG_MODEL_PRESETS['nonturbo-edit'].ck);
      setFieldVal($('#imgSteps'), IMG_MODEL_PRESETS['nonturbo-edit'].steps);
      setFieldVal($('#imgCfg'), IMG_MODEL_PRESETS['nonturbo-edit'].cfg);
      const ps = $('#imgModelPreset'); if(ps) ps.value = 'nonturbo-edit';
    }
  }
}
function setImgMode(mode){
  $$('#imgModes .seg').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  applyShow($('#panel-image'), mode);
  if(typeof applyCanvasSrc === 'function') applyCanvasSrc();
  const meta = IMG_MODE_META[mode];
  $('#imgPromptLabel').textContent = meta.label;
  if(meta.drop) $('#imgDropSub').textContent = meta.drop.replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  const badgeEl = $('#imgMock').querySelector('.badge');
  if(badgeEl) badgeEl.style.display = meta.prev ? '' : 'none';
  syncRefModeUi(mode);
  syncGenModeUi(mode);
  syncImgTransparent();
  recalc();
  try{ localStorage.setItem('studioImgSegMode', mode); }catch(e){}
  // 切模式时清掉上一个模式的模板短标题，由该模式配置加载后重新填入
  { const tEl=$('#imgTitle'); if(tEl) tEl.value=''; }
  try{ if(window.__renderPromptCases) window.__renderPromptCases(); }catch(e){}
}
/* 模型预设：选模型自动配好 checkpoint + 步数 + CFG + 调度器 + 生成模式（不自动切模式页） */
const IMG_MODEL_PRESETS = {
  'turbo-t2i':     { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors', steps:8,  cfg:1,   sched:'linear', seg:'t2i',  gen:'turbo' },
  'turbo-edit':    { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors', steps:9,  cfg:1,   sched:'linear', seg:'edit', gen:'turbo' },
  'nonturbo-edit': { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_int8_convrot.safetensors',      steps:20, cfg:2.5, sched:'linear', seg:'edit', gen:'quality' }
};
// 参考图（多图）：每张上传到 /api/qwen-studio/assets-upload?kind=source 得到 id；
// 单张提交 source_image_id，多张提交 source_image_ids（本机 ComfyUI 与远程网关均支持）。
// 每个生图模式各自独立的参考图/结构控制变量（t2i/i2i/edit/multi 各一份，互不串扰）
const IMG_MODE_VARS = {
  t2i:{refList:[],cnId:null,cnName:''}, i2i:{refList:[],cnId:null,cnName:''},
  edit:{refList:[],cnId:null,cnName:''}, multi:{refList:[],cnId:null,cnName:''}
};
function _imgVarMode(){ return ($('#imgModes .seg.active')?.dataset.mode)||'t2i'; }
function _imgVarStore(){ const m=_imgVarMode(); if(!IMG_MODE_VARS[m]) IMG_MODE_VARS[m]={refList:[],cnId:null,cnName:''}; return IMG_MODE_VARS[m]; }
// imgRefList 是"当前模式"参考图的代理：读=当前模式的列表，写=落到当前模式，绝不跨模式共用
Object.defineProperty(window,'imgRefList',{ get(){ return _imgVarStore().refList; }, set(v){ _imgVarStore().refList = Array.isArray(v)?v:[]; }, configurable:true });
let imgRefId = null, imgRefName = ''; // 第一张（蒙版原图用）
function syncFirstRef(){ imgRefId = imgRefList.length ? imgRefList[0].id : null; imgRefName = imgRefList.length ? imgRefList[0].name : ''; }
function updateImgDropCount(){
  const el = $('#imgRefGrid');
  if(!el) return;
  el.dataset.count = String(imgRefList.length);
  syncImgTransparent();
}
function isLibRefId(id){ return typeof id === 'string' && id.indexOf('lib:') === 0; }
function refImageUrl(id){
  if (isLibRefId(id)) return API + 'studio-assets?kind=image&file=' + encodeURIComponent(id.slice(4));
  return API + 'image?id=' + encodeURIComponent(id);
}
function refTileHtml(item, idx){
  return '<div class="ref-tile" data-idx="' + idx + '">'
    + '<span class="ref-idx">image' + (idx + 1) + '</span>'
    + '<img src="' + refImageUrl(item.id) + '" alt="' + (item.name || '') + '">'
    + '<button type="button" class="ref-replace" data-act="replace" data-idx="' + idx + '" title="替换这张图片">⟳</button>'
    + '<button type="button" class="ref-del" data-act="del" data-idx="' + idx + '" title="删除这张图片">−</button>'
    + '<span class="ref-name">' + (item.name || '') + '</span>'
    + '</div>';
}
function renderImgDrop(){
  const grid = $('#imgRefGrid'); if(!grid) return;
  syncFirstRef();
  let html = imgRefList.map((it, i) => refTileHtml(it, i)).join('');
  html += '<button type="button" class="ref-add" data-act="add" title="添加图片（多图）">＋</button>';
  grid.innerHTML = html;
  updateImgDropCount();
  rebuildCanvasSrc();
}
/* 画布尺寸跟随：manual=手动；refN=跟随第 N 张参考图尺寸 */
let canvasPrevRefCount = 0;
function rebuildCanvasSrc(){
  const sel = $('#imgCanvasSrc'); if(!sel) return;
  const cur = sel.value || 'mp';
  const segMode = ($('#imgModes .seg.active')?.dataset.mode) || 't2i';
  let html = '<option value="mp">百万像素</option><option value="custom">自定义尺寸</option>';
  imgRefList.forEach((it, i) => { html += '<option value="ref' + i + '">图' + (i + 1) + ' · 跟随尺寸</option>'; });
  sel.innerHTML = html;
  const exists = Array.from(sel.options).some(o => o.value === cur);
  const added = imgRefList.length > canvasPrevRefCount;
  canvasPrevRefCount = imgRefList.length;
  const followDefault = (segMode === 'i2i' || segMode === 'edit' || segMode === 'multi') && imgRefList.length > 0;
  let next;
  if(added && followDefault) next = 'ref0';
  else if(exists) next = cur;
  else if(followDefault) next = 'ref0';
  else next = 'mp';
  sel.value = next;
  applyCanvasSrc();
}
function applyCanvasSrc(){
  const sel = $('#imgCanvasSrc'); if(!sel) return;
  const segMode = ($('#imgModes .seg.active')?.dataset.mode) || 't2i';
  let v = sel.value || 'mp';
  const customOn = $('#imgCustomOn'), wEl = $('#imgW'), hEl = $('#imgH');
  const orient = $('#imgOrientSel'), mp = $('#imgMpSel'), row = $('#imgCustomRow');
  const manualBox = $('#imgCanvasManual'), customField = $('#imgCustomField');
  const hasRefs = imgRefList.length > 0;
  if(v !== 'mp' && v !== 'custom' && (!hasRefs || segMode === 't2i')) v = 'mp';
  if(v === 'mp'){
    imgCustom = false; if(customOn){ customOn.checked = false; customOn.disabled = false; }
    if(manualBox) manualBox.style.display = '';
    if(customField) customField.style.display = 'none';
    if(orient) orient.disabled = false;
    if(mp) mp.disabled = false;
    if(wEl) wEl.readOnly = false;
    if(hEl) hEl.readOnly = false;
    if(row){ row.style.opacity = '.35'; row.style.pointerEvents = 'none'; }
  } else if(v === 'custom'){
    imgCustom = true; if(customOn){ customOn.checked = true; customOn.disabled = false; }
    if(manualBox) manualBox.style.display = 'none';
    if(customField) customField.style.display = '';
    if(orient) orient.disabled = false;
    if(mp) mp.disabled = false;
    if(wEl) wEl.readOnly = false;
    if(hEl) hEl.readOnly = false;
    if(row){ row.style.opacity = ''; row.style.pointerEvents = ''; }
  } else {
    const it = imgRefList[+v.slice(3)];
    imgCustom = true; if(customOn){ customOn.checked = true; customOn.disabled = true; }
    if(it && it.w && it.h){
      if(wEl) wEl.value = String(Math.max(256, Math.min(2048, Math.round(it.w / 32) * 32)));
      if(hEl) hEl.value = String(Math.max(256, Math.min(2048, Math.round(it.h / 32) * 32)));
    }
    if(orient) orient.disabled = true;
    if(mp) mp.disabled = true;
    if(wEl) wEl.readOnly = true;
    if(hEl) hEl.readOnly = true;
    if(row){ row.style.opacity = '1'; row.style.pointerEvents = 'none'; }
    if(manualBox) manualBox.style.display = 'none';
    if(customField) customField.style.display = 'none';
  }
  sel.value = v;
  syncSizeUi(); recalc();
}
async function uploadImgRefFile(f, replaceIdx){
  let objUrl = '';
  try { objUrl = URL.createObjectURL(f); } catch(e) {}
  const grid = $('#imgRefGrid');
  if(grid){
    const cell = document.createElement('div');
    cell.className = 'ref-tile';
    const tmpIdx = replaceIdx >= 0 ? replaceIdx : imgRefList.length;
    cell.innerHTML = '<span class="ref-idx">image' + (tmpIdx + 1) + '</span><img src="' + objUrl + '"><button type="button" class="ref-del" disabled>−</button><span class="ref-name">' + (f.name || '') + '</span>';
    const addBtn = grid.querySelector('.ref-add');
    if(replaceIdx >= 0 && grid.children[replaceIdx]) grid.replaceChild(cell, grid.children[replaceIdx]);
    else if(addBtn) grid.insertBefore(cell, addBtn);
    else grid.appendChild(cell);
  }
  try {
    const r = await fetch(API + 'assets-upload?kind=source&name=' + encodeURIComponent(f.name), { method:'POST', credentials:'same-origin', body: f });
    if(!r.ok) throw new Error('HTTP ' + r.status);
    const asset = await r.json();
    let rw = 0, rh = 0;
    try { await new Promise(res => { const u = URL.createObjectURL(f); const im = new Image(); im.onload = () => { rw = im.naturalWidth; rh = im.naturalHeight; URL.revokeObjectURL(u); res(); }; im.onerror = () => { URL.revokeObjectURL(u); res(); }; im.src = u; }); } catch(e) {}
    if(replaceIdx >= 0 && imgRefList[replaceIdx]) imgRefList[replaceIdx] = { id: asset.id, name: f.name, w: rw, h: rh };
    else imgRefList.push({ id: asset.id, name: f.name, w: rw, h: rh });
    renderImgDrop();
  } catch(err) {
    alert('参考图上传失败：' + err.message + '\n\n常见原因：Python 路径没设好或缺 Pillow。\n到「模型与组件」确认 Python 路径已填后再试。');
    renderImgDrop();
  } finally {
    if(objUrl) try { URL.revokeObjectURL(objUrl); } catch(e) {}
  }
}
let replaceTarget = -1;
function openImgRefDlg(replaceIdx){ replaceTarget = (replaceIdx === undefined ? -1 : replaceIdx); if(imgRefInput) imgRefInput.click(); }
renderImgDrop();

/* ===== 结构控制（次级入口）：选线稿/姿势图固定构图与姿势；仅变体模式可用 ===== */
// 结构控制图按模式各自独立（代理到当前模式的变量，不跨模式共用）
Object.defineProperty(window,'imgCnId',{ get(){ return _imgVarStore().cnId; }, set(v){ _imgVarStore().cnId = v||null; }, configurable:true });
Object.defineProperty(window,'imgCnName',{ get(){ return _imgVarStore().cnName; }, set(v){ _imgVarStore().cnName = v||''; }, configurable:true });
function renderCnPreview(){
  const nameEl = $('#imgCnName'), delBtn = $('#imgCnDel'), strFld = $('#imgCnStrengthField');
  const sel = $('#imgRefMode');
  const variation = sel && sel.value === 'variation' && !sel.disabled;
  if(nameEl){ nameEl.textContent = imgCnName; nameEl.hidden = !imgCnId; }
  if(delBtn) delBtn.hidden = !imgCnId;
  if(strFld) strFld.style.display = (imgCnId && variation) ? '' : 'none';
}
/* ===== 小提示（固定底部，自动消失） ===== */
let __toastTimer = null;
function showToast(msg){
  let el = document.getElementById('studioToast');
  if(!el){ el = document.createElement('div'); el.id = 'studioToast'; el.className = 'studio-toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(__toastTimer);
  __toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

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
function randomSeed(){
  return Math.floor(Math.random()*2147483647);
}
$('#vidSeed').addEventListener('input', recalc);

/* 时间线加镜 */
$('#tlAdd').onclick = () => {
  const n = $('#tlTrack').querySelectorAll('.tl-shot').length + 1;
  const el = document.createElement('div');
  el.className = 'tl-shot';
  el.innerHTML = `<span class="idx">${String(n).padStart(2,'0')}</span><span class="lbl">待生成</span><span class="dur">5s</span>`;
  $('#tlTrack').insertBefore(el, $('#tlAdd'));
  recalcTimeline();
};
function recalcTimeline(){
  const shots = [...$('#tlTrack').querySelectorAll('.tl-shot')];
  const total = shots.reduce((a,el) => a + parseInt(el.querySelector('.dur').textContent), 0);
  $('#tlTotal').textContent = `共 ${shots.length} 镜 · 总时长 ${total}s`;
}

/* ========== 实时估算 ========== */
/* 视频：实测 640×384 / 6 步 / 73 帧 ≈ 31.6s，20 步 ≈ 81s → 每帧 0.15+0.047*steps 秒 */
function estVideo(){
  const s = +dur.value;
  const f = frameCount(s);
  const steps = +$('#vidSteps').value;
  const resTxt = $('#vidRes').selectedOptions[0].textContent;
  const mp = resTxt.match(/(\d+)\s*×\s*(\d+)/);
  let scale = 1;
  if(mp) scale = (+mp[1] * +mp[2]) / (640*384);
  const segN = +$('#segN').value;
  /* 实测锚点（640×384，spark on）：
     73帧/6步 = 31.6s，124帧/6步 = 62s，73帧/20步 = 81.1s
     帧数成本近二次（注意力随帧数涨），步数按线性系数放大 */
  const perFrame = (0.269 + 0.001657 * f);       // 6 步时的每帧成本
  const stepK = 1 + 0.1241 * (steps - 6);        // 步数放大系数
  const loadOnce = 3.1;
  return loadOnce + f * perFrame * stepK * scale * segN;
}
/* 图像：1328×1328 / 20 步 ≈ 4.2s 量级 */
function estImage(){
  const steps = +$('#imgSteps').value;
  const [w, h] = currentSize();
  const mp2 = (w * h) / (1024 * 1024);   // 相对 1024² 的像素倍数
  const batch = +$('#imgBatch').value;
  return (0.6 + steps * 0.18 * mp2 + mp2 * 0.9) * batch;
}

function recalc(){
  // 图像页
  const iSteps = +$('#imgSteps').value, iCfg = +$('#imgCfg').value;
  const [iw, ih] = currentSize();
  const resClean = iw + ' × ' + ih;
  const seed = $('#imgSeed').value;
  const iT = estImage();
  $('#imgFoot').innerHTML = `预计 <b>${iT.toFixed(1)}s</b> · ${resClean} · ${iSteps} 步`;
  $('#imgInfo').innerHTML =
    `<span><b>${resClean}</b></span>` +
    `<span>步数 <b>${iSteps}</b></span>` +
    `<span>cfg <b>${iCfg.toFixed(1)}</b></span>` +
    `<span>种子 <b>${seed === '-1' ? '随机' : seed}</b></span>` +
    `<span style="margin-left:auto">中断</span>`;
  const badge = $('#imgMock').querySelector('.badge');
  if(badge && seed !== '-1') badge.textContent = `种子 ${seed}`;

  // spark 档内置步数，--steps 会被后端忽略，界面上直接禁用避免误解
  const vPresetEl = $('#vidRes');
  if (vPresetEl) {
    const isSpark = String(vPresetEl.value || '').startsWith('turbo');
    const st = $('#vidSteps');
    if (st) {
      st.disabled = isSpark;
      st.style.opacity = isSpark ? '.4' : '';
      st.title = isSpark ? '极速档内置最优步数，此项不生效' : '';
      const lbl = st.closest('.field') && st.closest('.field').querySelector('label');
      if (lbl) {
        let tip = lbl.querySelector('.spark-tip');
        if (isSpark && !tip) {
          tip = document.createElement('span');
          tip.className = 'hint spark-tip';
          tip.textContent = '极速档不生效';
          lbl.appendChild(tip);
        } else if (!isSpark && tip) {
          tip.remove();
        }
      }
    }
  }

  // 视频页
  const s = +dur.value, f = frameCount(s), vSteps = +$('#vidSteps').value;
  const vCfg = +$('#vidCfg').value;
  const vRes = $('#vidRes').selectedOptions[0].textContent.split('·')[0].trim();
  const segN = +$('#segN').value;
  const vT = estVideo();
  const mm = String(Math.floor(vT/60)).padStart(2,'0');
  const ss = String(Math.round(vT%60)).padStart(2,'0');
  $('#vidFoot').innerHTML = `预计 <b>${vT >= 60 ? mm+':'+ss : vT.toFixed(0)+'s'}</b> · ${vRes} · ${f} 帧 · ${vSteps} 步${segN>1?` · ${segN} 段`:''}`;
  $('#vidInfo').innerHTML =
    `<span><b>${vRes}</b></span>` +
    `<span>${f} 帧</span>` +
    `<span>步数 <b>${vSteps}</b></span>` +
    `<span>cfg <b>${vCfg.toFixed(1)}</b></span>` +
    `<span>音轨 <b>aac 立体声</b></span>` +
    `<span style="margin-left:auto">${VID_MODE_META[vidMode].label}</span>`;
  $('#vidBadge').textContent = `00:${String(s).padStart(2,'0')} · ${f} 帧`;
}

/* 分辨率下拉变化也重算 */
['#vidRes','#segN','#imgBatch'].forEach(sel => {
  const el = $(sel); if(el) el.addEventListener('change', recalc);
});

/* ========== 面板切换 ========== */
let studioBusy = false;  // 互斥锁：图像/视频/音频任一任务在跑时为 true
function setStudioBusy(busy, label){
  studioBusy = busy;
  ['#imgGo', '#vidGo', '#musGo'].forEach(sel => {
    const btn = $(sel);
    if(btn) btn.disabled = busy && btn.dataset.stop !== '1';
  });
  const foot = $('#vidFoot');
  if(foot && busy) foot.textContent = '⏳ 排队中：' + (label || '其他任务') + ' 正在使用 ComfyUI，本任务结束后方可提交';
  else if(foot) foot.textContent = '';
}

/* 停止按钮：生成中按钮变「停止」，点击停止 */
window.__stopFns = {};
function armStop(btn, fn, label){ if(!btn) return; btn.dataset.origLabel = label || btn.dataset.origLabel || btn.textContent; btn.dataset.stop='1'; btn.disabled=false; btn.textContent='停止'; btn.style.background='#c62828'; btn.style.color='#fff'; if(fn) window.__stopFns[btn.id]=fn; }
function disarmStop(btn){ if(!btn) return; btn.dataset.stop=''; if(btn.dataset.origLabel) btn.textContent=btn.dataset.origLabel; btn.style.background=''; btn.style.color=''; delete window.__stopFns[btn.id]; }
function stopClick(btn, fallback){ if(!btn) return; if(btn.dataset.stop==='1' && typeof window.__stopFns[btn.id]==='function'){ try{ window.__stopFns[btn.id](); }catch(e){} } else if(typeof fallback==='function') fallback(); }
async function stopVideo(){
  clearInterval(pollTimer);
  try { if(window.__curVid) await api('action', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action:'cancel', id: window.__curVid }) }); } catch {}
  const btn=$('#vidGo');
  setStudioBusy(false);
  if(btn){ btn.dataset.selfRunning=''; disarmStop(btn); btn.disabled=false; btn.textContent='生成视频'; }
}
function stopMusic(){
  clearInterval(musPoll);
  const btn=$('#musGo');
  setStudioBusy(false);
  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成音乐'; }
  const ph=$('#musPlaceholder'); if(ph) ph.textContent='已停止';
}
function stopVoice(){
  window.__voiceStopped = true;
  const btn=$('#voiceGo');
  setStudioBusy(false);
  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成语音'; }
  const ph=$('#voicePlaceholder'); if(ph) ph.textContent='已停止';
}
function switchPanel(name){
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.panel === name));
  $('#panel-image').hidden = name !== 'image';
  $('#panel-video').hidden = name !== 'video';
  $('#panel-music').hidden = name !== 'music';
  $('#panel-voice').hidden = name !== 'voice';
  try{ localStorage.setItem('qwenStudioPanel', name); }catch{}
  recalc();
}
$$('.tab').forEach(t => t.addEventListener('click', () => switchPanel(t.dataset.panel)));

/* ========== 后端接入 ========== */
const API = '/api/qwen-studio/';

async function api(path, options){
  const r = await fetch(API + path, Object.assign({ credentials: 'same-origin' }, options || {}));
  let data = null;
  try { data = await r.json(); } catch { /* 非 JSON 响应 */ }
  if (!r.ok) throw new Error((data && data.error) || ('HTTP ' + r.status));
  return data;
}

/* 状态灯：引擎就绪 / 显存 */
async function refreshStatus(){
  const pill = document.querySelector('.pill');
  try {
    const d = await api('studio-probe');
    if (pill) pill.innerHTML = '<i class="dot ok"></i>' + (d.engine === 'tela' ? 'tela 就绪' : d.engine);
  } catch (e) {
    if (pill) pill.innerHTML = '<i class="dot"></i>后端未连接';
  }
}

/* ---------- LoRA 列表 ---------- */
let loraList = [];

async function loadLoras(){
  const boxes = ['#imgLoraList', '#vidLoraList'].map(s => document.querySelector(s)).filter(Boolean);
  const fail = m => boxes.forEach(b => b.textContent = 'LoRA 加载失败：' + m);
  try {
    const d = await api('studio-lora');
    if (d.error) { fail(d.error); return; }
    loraList = d.items || [];
    if (!loraList.length) {
      const w = (d.warnings && d.warnings.length) ? ('：' + d.warnings.join('；')) : '';
      boxes.forEach(b => b.textContent = '没有扫描到 .safetensors' + w);
      return;
    }
    renderLora(boxes);
  } catch (e) {
    fail(e.message);
  }
}

function renderLora(boxes){
  const html = loraList.map((it, i) =>
    '<label class="lora-row" style="display:flex;align-items:center;gap:8px;padding:4px 5px;border-radius:6px;cursor:pointer" title="' + it.path + '">'
    + '<input type="checkbox" data-lora="' + i + '" style="width:auto;margin:0;flex:none">'
    + '<span style="min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + it.name + '</span>'
    + '<input type="number" data-weight="' + i + '" min="0" max="2" step="0.05" placeholder="1" '
    + 'style="width:52px;flex:none;padding:2px 4px;text-align:center" disabled>'
    + '</label>').join('');
  boxes.forEach(b => { b.innerHTML = html; });
  // 权重框随勾选启用
  boxes.forEach(box => {
    box.onchange = e => {
      const cb = e.target.closest && e.target.closest('input[data-lora]');
      if (!cb) return;
      const w = box.querySelector('input[data-weight="' + cb.dataset.lora + '"]');
      if (w) w.disabled = !cb.checked;
    };
  });
}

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
let imgPoll = null;

let jobsCache = [], revision = null;

/* 生成步骤显示：排队→加载模型→采样第n/m步→保存图片→完成 */
// 单张计时：点击生图起计时，每秒刷新主行追加「已用时 Ns」
// 图片子请求带不了鉴权 header 会碎图，统一用 fetch(带凭证)+blob 转 object URL
async function loadImgBlobUrl(url){
  try{ const r=await fetch(url,{credentials:'same-origin'}); if(!r.ok) throw new Error('HTTP '+r.status); return URL.createObjectURL(await r.blob()); }
  catch(e){ return url; }
}
function renderThumbStrip(want, done){
  const strip = $('#imgThumbStrip');
  if (!strip) return;
  strip.innerHTML = '';
  want.forEach((id, i) => {
    const job = done.get(id);
    const cell = document.createElement('div');
    cell.className = 'img-thumb' + (job && job.status !== 'complete' ? ' failed' : '');
    if (job && job.status === 'complete') {
      cell.title = '查看第 ' + (i + 1) + ' 张';
      cell.addEventListener('click', () => showImage(job));
      // fetch 带凭证加载缩略图
      loadImgBlobUrl('/api/qwen-studio/image?id=' + job.id).then(u=>{ cell.style.backgroundImage = 'url(' + u + ')'; });
    } else {
      cell.textContent = '×';
      cell.title = '第 ' + (i + 1) + ' 张失败';
    }
    strip.appendChild(cell);
  });
  strip.hidden = false;
}

async function showImage(job){
  const stage = $('#imgMock');
  if (!stage) return;
  const src = await loadImgBlobUrl('/api/qwen-studio/image?id=' + job.id);
  // 只替换 <img> 子元素，保留 .badge（否则 setImgMode/recalc 会在 null badge 上崩溃）
  const old = stage.querySelector(':scope > img');
  if (old) old.remove();
  const img = document.createElement('img');
  img.src = src;
  img.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000;user-select:none;-webkit-user-select:none;-webkit-user-drag:none';
  img.alt = '';
  img.draggable = false;
  img.title = '滚轮缩放 · 按住左键拖动平移';
  stage.appendChild(img);
  if (window.imgStageView && window.imgStageView.reset) window.imgStageView.reset();
}

/* ---------- 图像舞台：Inpaint 蒙版画布 ---------- */
(function(){
  const layer = document.getElementById('imgMaskLayer');
  const canvas = document.getElementById('imgMaskCanvas');
  const base = document.getElementById('imgMaskBase');
  const toggle = document.getElementById('imgMaskToggle');
  const loadBtn = document.getElementById('imgMaskLoad');
  const clearBtn = document.getElementById('imgMaskClear');
  if (!layer || !canvas || !base || !toggle) return;
  const ctx = canvas.getContext('2d');
  let painting = false, hasPaint = false, brush = 28;

  function sizeCanvas(){
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width));
    canvas.height = Math.max(1, Math.round(r.height));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = brush; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  }
  function open(on){
    if (!on) { layer.hidden = true; return; }
    layer.hidden = false;
    if (!canvas.width) requestAnimationFrame(sizeCanvas);
  }
  function clearPaint(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasPaint = false;
  }
  async function loadReference(){
    if (!imgRefId) { alert('请先在左侧选择一张参考图，再点「铺参考图」。'); return; }
    base.src = await loadImgBlobUrl(refImageUrl(imgRefId));
    clearPaint();
    toggle.classList.add('active');
  }
  function pos(e){
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function stroke(p){
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush / 2, 0, Math.PI * 2);
    ctx.fill();
    hasPaint = true;
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    painting = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    stroke(pos(e));
  });
  canvas.addEventListener('pointermove', e => {
    if (!painting) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush / 2, 0, Math.PI * 2);
    ctx.fill();
  });
  function stop(){ painting = false; }
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  toggle.addEventListener('click', () => open(layer.hidden));
  if (loadBtn) loadBtn.addEventListener('click', loadReference);
  if (clearBtn) clearBtn.addEventListener('click', clearPaint);

  // 导出黑白蒙版 PNG：白=重绘区，黑=保留区（后端 mask 语义）
  function exportMask(){
    if (!hasPaint || !canvas.width) return null;
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const c = off.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, off.width, off.height);
    c.drawImage(canvas, 0, 0);
    return new Promise(res => off.toBlob(res, 'image/png'));
  }
  window.imgMaskView = {
    get active(){ return !layer.hidden; },
    get hasPaint(){ return hasPaint; },
    get baseId(){ return imgRefId; },
    exportMask,
    // 参考图被删光时重置蒙版状态，避免提交时走蒙版分支报"需要原图"
    reset(){
      clearPaint();
      layer.hidden = true;
      if (toggle) toggle.classList.remove('active');
      try { base.removeAttribute('src'); } catch(e) {}
    }
  };
})();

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
const frameStore = { first: null, last: null };  // dataURL
let frameTarget = null;  // 当前选图落到哪个槽
const frameFile = $('#frameFile');

function renderFrameSlot(slot){
  const el = document.querySelector('.frame-slot[data-slot="' + slot + '"]');
  if(!el) return;
  if(frameStore[slot]){
    el.innerHTML = '<img src="' + frameStore[slot] + '" style="width:100%;height:100%;object-fit:cover;border-radius:6px">';
    const cropBtn = $(slot === 'first' ? '#cropFirst' : '#cropLast');
    if(cropBtn) cropBtn.style.display = '';
  } else {
    el.innerHTML = '<b>＋</b><span class="ph">' + (slot === 'first' ? '首帧' : '尾帧') + '</span>';
    const cropBtn = $(slot === 'first' ? '#cropFirst' : '#cropLast');
    if(cropBtn) cropBtn.style.display = 'none';
  }
}
document.querySelectorAll('.frame-slot').forEach(slot => {
  slot.addEventListener('click', () => {
    frameTarget = slot.dataset.slot;
    if(frameFile) frameFile.click();
  });
});
if(frameFile) frameFile.addEventListener('change', async () => {
  const f = frameFile.files && frameFile.files[0];
  if(!f || !frameTarget) return;
  const dataUrl = await new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => res(rd.result);
    rd.onerror = rej;
    rd.readAsDataURL(f);
  });
  frameStore[frameTarget] = dataUrl;
  renderFrameSlot(frameTarget);
  frameFile.value = '';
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
function openCrop(slot){
  const src = frameStore[slot];
  if(!src){ alert('请先为' + (slot === 'first' ? '首帧' : '尾帧') + '选一张图片'); return; }
  const img = new Image();
  img.onload = () => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px';
    const cv = document.createElement('canvas');
    const maxW = Math.min(img.width, 720), scale = maxW / img.width;
    cv.width = maxW; cv.height = Math.round(img.height * scale);
    cv.style.cssText = 'max-height:70vh;border:1px solid #555;cursor:crosshair;background:#000';
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const tip = document.createElement('div');
    tip.style.cssText = 'color:#ddd;font-size:12px';
    tip.textContent = '在画面上拖动框选保留区域，然后点击「确认裁剪」';
    const bar = document.createElement('div');
    bar.innerHTML = '<button id="cropOk" style="padding:7px 18px">确认裁剪</button> <button id="cropCancel" style="padding:7px 18px">取消</button>';
    overlay.appendChild(tip); overlay.appendChild(cv); overlay.appendChild(bar);
    document.body.appendChild(overlay);
    let drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [ (e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height ]; };
    cv.addEventListener('mousedown', e => { drag = pos(e); });
    cv.addEventListener('mousemove', e => {
      if(!drag) return;
      const p = pos(e);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      ctx.strokeStyle = '#4f7cff'; ctx.lineWidth = 2;
      ctx.strokeRect(Math.min(drag[0],p[0]), Math.min(drag[1],p[1]), Math.abs(p[0]-drag[0]), Math.abs(p[1]-drag[1]));
    });
    cv.addEventListener('mouseup', e => {
      if(!drag) return;
      const p = pos(e);
      drag.end = p;
    });
    bar.querySelector('#cropCancel').onclick = () => overlay.remove();
    bar.querySelector('#cropOk').onclick = () => {
      if(drag && drag.end){
        const x = Math.min(drag[0],drag.end[0]) / scale, y = Math.min(drag[1],drag.end[1]) / scale;
        const w = Math.abs(drag.end[0]-drag[0]) / scale, h = Math.abs(drag.end[1]-drag[1]) / scale;
        if(w > 16 && h > 16){
          const oc = document.createElement('canvas');
          oc.width = Math.round(w); oc.height = Math.round(h);
          oc.getContext('2d').drawImage(img, x, y, w, h, 0, 0, oc.width, oc.height);
          frameStore[slot] = oc.toDataURL('image/png');
          renderFrameSlot(slot);
        }
      }
      overlay.remove();
    };
  };
  img.src = src;
}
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
const MUS_API = 'http://127.0.0.1:19491/';
let musPoll = null;
$('#musSeedBtn') && $('#musSeedBtn').addEventListener('click', () => {
  $('#musSeed').value = Math.floor(Math.random() * 2147483647);
});

async function renderMusic(){
  const btn = $('#musGo');
  if (!btn) return;
  if (studioBusy) { alert('已有任务正在使用引擎，请等它结束再提交。'); return; }
  const style = ($('#musStyle').value || '').trim();
  const lyrics = ($('#musLyrics').value || '').trim();
  if (!style && !lyrics) { alert('请填写风格描述或歌词'); return; }
  const duration = +$('#musDur').value;
  const seed = Math.max(0, parseInt($('#musSeed').value, 10) || 1);

  const audio = $('#musAudio');
  audio.pause();
  audio.removeAttribute('src');
  $('#musPlaceholder').textContent = '生成中…';
  $('#musInfoDetail').textContent = '提交中';
  $('#musInfoSize').textContent = '';

  btn.disabled = true;
  btn.textContent = '提交中…';
  setStudioBusy(true, '音乐生成');
  try {
    const r = await fetch(MUS_API + 'generate', {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({style, lyrics, duration, seed})
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    btn.textContent = '生成中…';
    armStop(btn, () => stopMusic(), '生成音乐');
    pollMusic(d.id);
  } catch (e) {
    setStudioBusy(false);
    btn.disabled = false; btn.textContent = '生成音乐';
    $('#musPlaceholder').textContent = '提交失败：' + e.message;
    alert('提交失败（音乐服务需先启动）：' + e.message);
  }
}

function pollMusic(id){
  clearInterval(musPoll);
  const btn = $('#musGo');
  let ticks = 0;
  musPoll = setInterval(async () => {
    ticks++;
    try {
      const r = await fetch(MUS_API + 'job?id=' + encodeURIComponent(id));
      const s = await r.json();
      if (s.status === 'complete' && s.audio_url) {
        clearInterval(musPoll);
        setStudioBusy(false);
        if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; }
        $('#musPlaceholder').textContent = '';
        const url = MUS_API + s.audio_url.replace(/^\//, '');
        $('#musAudio').src = url;
        $('#musAudio').load();
        $('#musInfoDetail').textContent = '完成 · 用时 ' + (s.elapsed_seconds || '?') + 's';
        $('#musInfoSize').textContent = s.size_bytes ? (s.size_bytes / 1048576).toFixed(1) + ' MB' : '';
        try { localStorage.setItem('studio:lastMusic', JSON.stringify({id, url})); } catch {}
      } else if (s.status === 'failed') {
        clearInterval(musPoll);
        setStudioBusy(false);
        if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; }
        $('#musPlaceholder').textContent = '生成失败：' + (s.error || '未知错误');
        $('#musInfoDetail').textContent = '失败';
      } else if (btn) {
        if (btn && btn.dataset.stop !== '1') btn.textContent = '生成中 ' + (s.elapsed_seconds || ticks) + 's';
        $('#musInfoDetail').textContent = s.phase || '生成中';
      }
      if (ticks > 1200) { clearInterval(musPoll); setStudioBusy(false); if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; } }
    } catch (e) {
      if (ticks > 30) { clearInterval(musPoll); setStudioBusy(false); if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; } $('#musInfoDetail').textContent = '连接失败'; }
    }
  }, 2000);
}
$('#musGo') && $('#musGo').addEventListener('click', () => stopClick($('#musGo'), renderMusic));

/* ========== 语音合成页：edge-tts 最小可运行 ========== */
async function renderVoice(){
  const btn = $('#voiceGo');
  if (!btn) return;
  if (studioBusy) { alert('已有任务正在使用引擎，请等它结束再提交。'); return; }
  const text = ($('#voiceText').value || '').trim();
  if (!text) { alert('请填写要朗读的文字'); return; }
  const voice = $('#voiceVoice').value || 'zh-CN-XiaoxiaoNeural';
  const rateRaw = +$('#voiceRate').value;
  const rate = (rateRaw > 0 ? '+' : '') + rateRaw + '%';

  const audio = $('#voiceAudio');
  audio.pause();
  audio.removeAttribute('src');
  $('#voicePlaceholder').textContent = '生成中…';
  $('#voiceInfoDetail').textContent = '提交中';
  $('#voiceInfoSize').textContent = '';
  $('#voiceFoot').textContent = '';

  btn.disabled = false;
  btn.textContent = '生成中…';
  setStudioBusy(true, '语音合成');
  armStop(btn, () => stopVoice(), '生成语音');
  try {
    const d = await api('studio-voice', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({ text, voice, rate })
    });
    if (window.__voiceStopped) { window.__voiceStopped = false; return; }     disarmStop(btn);
    const url = API + d.url.replace(/^\//, '');
    audio.src = url;
    audio.load();
    $('#voicePlaceholder').textContent = '';
    $('#voiceInfoDetail').textContent = '完成 · ' + (d.voice || voice);
    $('#voiceInfoSize').textContent = d.size_bytes ? (d.size_bytes / 1024).toFixed(1) + ' KB' : '';
    $('#voiceFoot').textContent = '生成成功，点播放器试听';
    try { localStorage.setItem('studio:lastVoice', JSON.stringify({id: d.id, url})); } catch {}
  } catch (e) {
    $('#voicePlaceholder').textContent = '生成失败：' + e.message;
    $('#voiceInfoDetail').textContent = '失败';
    $('#voiceFoot').textContent = e.message;
    alert('语音生成失败：' + e.message);
  } finally {
    setStudioBusy(false);
    btn.disabled = false;
    btn.textContent = '生成语音';
    disarmStop(btn);
  }
}
$('#voiceGo') && $('#voiceGo').addEventListener('click', () => stopClick($('#voiceGo'), renderVoice));
// 语速滑杆显示：paint() 会写数字，这里补上 % 号
const voiceRateEl = $('#voiceRate');
if (voiceRateEl) voiceRateEl.addEventListener('input', () => {
  const v = +voiceRateEl.value;
  const out = voiceRateEl.parentElement.querySelector('.val');
  if (out) out.textContent = (v > 0 ? '+' : '') + v + '%';
});

(function(){ let m='t2i'; try{ const s=localStorage.getItem('studioImgSegMode'); if(s && ['t2i','i2i','edit','multi'].includes(s)) m=s; }catch(e){} setImgMode(m); })();
/* 结构化拼装器初始化：默认展开结构化（B），先建字段再 setVidMode 会按 t2v 应用三段式 */
renderVidStructFields();
setVidPromptMode('struct');
setVidMode('t2v');
recalcTimeline();
recalc();
// 页面记忆：重开创作界面回到上次的页签（hash 跳转优先）
(function(){
  let saved = null; try{ saved = localStorage.getItem('qwenStudioPanel'); }catch{}
  const want = location.hash === '#video' ? 'video' : (saved && ['image','video','music','voice'].includes(saved) ? saved : 'image');
  switchPanel(want);
})();
refreshStatus();
loadLoras();

/* ===== 资产库：全屏文件管理 + 页内方形网格 ===== */
(function(){
  const LABELS={image:'图像',video:'视频',music:'音乐',voice:'语音'};
  const ICONS={image:'🖼',video:'🎬',music:'🎵',voice:'🔊'};
  // 动态建全屏面板
  const ov=document.createElement('div'); ov.className='asset-overlay'; ov.id='assetOverlay'; ov.hidden=true;
  ov.innerHTML='<div class="asset-head"><h2>📁 资产库</h2><div class="spacer"></div>'
    +'<button type="button" class="icon-btn path-btn" id="outputPathBtn" title="输出路径">📂 输出路径</button>'
    +'<button type="button" class="icon-btn" id="batchManageBtn" title="批量管理：勾选预览图后可批量删除或后台生成">☑ 批量管理</button>'
    +'<span class="asset-menu-slot" id="assetHeadMenuSlot"></span>'
    +'<button type="button" class="lib-close-x" id="assetCloseBtn" aria-label="关闭">✕</button></div>'
    +'<div class="asset-tabs" id="assetTabs"></div><div class="asset-grid" id="assetGrid"></div>';
  document.body.appendChild(ov);
  // 全屏预览容器
  const viewer=document.createElement('div'); viewer.className='viewer-overlay'; viewer.id='assetViewer'; viewer.hidden=true;
  viewer.innerHTML='<div class="viewer-head"><h2 id="viewerTitle">预览</h2>'
    +'<button type="button" class="icon-btn" id="viewerZoomReset" title="复位缩放">⟲</button>'
    +'<button type="button" class="icon-btn" id="viewerDelete" title="删除这张">🗑</button>'
    +'<button type="button" class="icon-btn" id="viewerClose" title="关闭预览">✕</button></div>'
    +'<div class="viewer-body"><div class="viewer-stage" id="viewerStage"></div>'
    +'<div class="viewer-info" id="viewerInfo"></div></div>';
  document.body.appendChild(viewer);
  const tabs=$('#assetTabs'), grid=$('#assetGrid');
  let curKind=(()=>{ try{ const s=localStorage.getItem('qwenStudioAssetKind'); return ['image','video','music','voice'].includes(s)?s:'image'; }catch{ return 'image'; } })();
  // ===== 批量管理：勾选框替换右上角×，右键已选卡出批量删除/批量后台生成 =====
  let batchMode=false;
  const batchSel=new Set();
  let itemsCache=[];
  function refreshBatchBtn(){ const b=$('#batchManageBtn'); if(b) b.classList.toggle('on',batchMode); }
  function rerenderAssets(){ loadAssets(curKind,grid); const lib=document.querySelector('.stage-canvas.lib-mode'); if(lib) loadAssets(curKind,lib); }
  const bmb=$('#batchManageBtn');
  if(bmb) bmb.addEventListener('click',()=>{ batchMode=!batchMode; batchSel.clear(); refreshBatchBtn(); rerenderAssets(); });
  // ===== 批量后台生成：底部悬浮实时步骤（与生图步骤框同款） =====
  let batchRunning=false, batchStopping=false, batchStopFired=false, batchSingle=false, batchStepsEl=null, batchTimer=null, batchStartMs=0, batchCurrentName='', batchActiveJobId=null;
  function getBatchStepsEl(){
    if(batchStepsEl) return batchStepsEl;
    const el=document.createElement('div'); el.id='assetBatchSteps'; el.className='asset-batch-steps'; el.hidden=true;
    el.innerHTML='<div class="abs-head"><span class="abs-title">⚡ 批量后台生成</span>'
      +'<span class="abs-progress"></span><span class="abs-file"></span>'
      +'<span class="abs-actions"><button type="button" class="abs-btn abs-stop" title="立即停止：中断当前这张、不再继续，并卸载模型释放显存">⏹ 停止</button><button type="button" class="abs-btn abs-close" title="关闭步骤框" hidden>关闭</button></span></div>'
      +'<div class="abs-main" data-main data-base=""></div><div class="abs-track"></div><div class="abs-summary" hidden></div>';
    document.body.appendChild(el);
    el.querySelector('.abs-stop').addEventListener('click',()=>{
      if(!batchRunning) return;
      // 用户要求：点停止就立即中断当前生成、不再继续，并卸载模型释放显存
      batchStopping=true; void fireBatchStop();
    });
    el.querySelector('.abs-close').addEventListener('click',()=>{ el.hidden=true; });
    batchStepsEl=el;
    batchTimer=setInterval(batchTick,1000);
    return el;
  }
  // 立即停止：取消当前任务 + 卸载模型（本机模式直接结束 ComfyUI 进程，显存释放）
  async function fireBatchStop(){
    if(batchStopFired) return; batchStopFired=true;
    const el=batchStepsEl; if(!el) return;
    const b=el.querySelector('.abs-stop'); if(b){ b.disabled=true; b.textContent='停止中…'; }
    const f=el.querySelector('.abs-file'); if(f) f.textContent='正在中断当前生成并卸载模型…';
    const id=batchActiveJobId;
    if(id){ try{ await api('action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'cancel',id})}); }catch(_){} }
    try{ await api('action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'unload'})}); }catch(_){}
    if(b){ b.textContent='已停止'; }
    if(f) f.textContent='已停止：当前生成已中断，模型已卸载（显存已释放）';
  }
  function batchTick(){
    if(!batchStepsEl || batchStepsEl.hidden) return;
    const m=batchStepsEl.querySelector('.abs-main'); if(!m) return;
    const base=m.getAttribute('data-base')||'';
    if(batchRunning && batchStartMs && !/^[✓✗⏹]/.test(base)) m.textContent=base+' · 已用时'+Math.max(0,Math.round((Date.now()-batchStartMs)/1000))+'s';
  }
  function batchStepModel(act){
    const stages=[{k:'check',n:'检查参数'},{k:'post',n:'POST提交'}];
    if(act.cold_start) stages.push({k:'boot',n:'ComfyUI启动'});
    if(act.needs_ref) stages.push({k:'ref',n:'参考图准备'});
    if(act.needs_lora) stages.push({k:'lora',n:'LoRA准备'},{k:'lorald',n:'LoRA加载'});
    stages.push({k:'te',n:'加载文本编码模型'},{k:'enc',n:'文本编码'},{k:'cm',n:'加载生图模型'},{k:'sample',n:'采样'},{k:'vae',n:'VAE编码'},{k:'save',n:'保存图片'},{k:'asset',n:'资产入库'});
    const PH2K={'ComfyUI启动':'boot','参考图准备':'ref','LoRA准备':'lora','LoRA加载':'lorald','加载文本编码模型':'te','文本编码':'enc','加载生图模型':'cm','采样':'sample','VAE编码':'vae','保存图片':'save','资产入库':'asset'};
    const norm=s=>String(s||'').replace(/\s+/g,'');
    const ph=norm(act.phase);
    const failed=(act.status==='failed'||act.status==='cancelled');
    let cur;
    if(failed){ const fk=PH2K[norm(act.failed_stage||'')]; cur=(fk!==undefined)?stages.findIndex(s=>s.k===fk):stages.length-1; if(cur<0) cur=stages.length-1; }
    else if(act.status==='complete') cur=stages.length;
    else {
      const k=PH2K[ph];
      let idx=(k!==undefined)?stages.findIndex(s=>s.k===k):-1;
      if(idx<0 && k==='boot') idx=stages.findIndex(s=>s.k==='te');
      if(idx<0 && k==='lorald') idx=stages.findIndex(s=>s.k==='lora');
      if(idx>=0) cur=idx;
      else if(act.status==='queued') cur=1;
      else if(act.status==='running') cur=stages.findIndex(s=>s.k==='te');
      else cur=stages.length;
      if(cur<0) cur=1;
    }
    let main;
    if(failed){ main='✗ 卡在：'+(act.failed_stage||act.phase||'未知')+' — '+(act.error||act.status); }
    else if(cur>=stages.length){ main='✓ 全部完成'; }
    else {
      const s=stages[cur]; let det='';
      if(s.k==='sample'){ if(act.step||act.sampling_steps) det=' '+(act.step||0)+'/'+(act.sampling_steps||'?')+'步'; else if(act.steps) det=' 共'+act.steps+'步'; }
      if(s.k==='boot') det=' · '+(act.boot_detail||'冷启动中，等端口就绪');
      if(act.status==='queued'&&act.queue_pos) det+=' 排队第'+act.queue_pos+'位';
      if(act.cache_hit) det+=' [模型缓存命中]';
      main='▶ '+s.n+det;
    }
    let track='';
    for(let i=0;i<stages.length;i++){
      let bg='#c8c8c8';
      if(failed) bg=(i<=cur)?'#c62828':'#c8c8c8';
      else if(i<cur) bg='#2e7d32';
      else if(i===cur) bg='#1976d2';
      track+='<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:'+bg+'" title="'+stages[i].n+'"></span>';
    }
    return {main,track};
  }
  function renderBatchStep(act, overrideMain){
    const el=getBatchStepsEl();
    const p=batchStepModel(act||{status:'queued',phase:'POST提交'});
    const m=el.querySelector('.abs-main'), t=el.querySelector('.abs-track');
    const text=overrideMain!==undefined?overrideMain:p.main;
    if(m){ m.setAttribute('data-base', text); m.textContent=text; }
    if(t) t.innerHTML=p.track;
    batchTick();
  }
  function setBatchHead(total, idx, ok, fail){
    const el=getBatchStepsEl();
    const q=el.querySelector('.abs-progress'); if(q) q.textContent=(batchSingle?'单张':'第 '+idx+'/'+total+' 张')+' · 成功 '+ok+' · 失败 '+fail;
    const f=el.querySelector('.abs-file'); if(f) f.textContent=batchCurrentName?('当前：'+batchCurrentName):'';
  }
  async function runBatchPending(names, opts){
    if(batchRunning || !Array.isArray(names) || !names.length) return;
    const single=!!(opts&&opts.single);
    batchRunning=true; batchStopping=false; batchStopFired=false; batchSingle=single;
    const el=getBatchStepsEl();
    el.hidden=false;
    const titleEl=el.querySelector('.abs-title'); if(titleEl) titleEl.textContent=single?'⚡ 后台生成 · 单张':'⚡ 批量后台生成';
    el.querySelector('.abs-summary').hidden=true;
    el.querySelector('.abs-close').hidden=true;
    const stopBtn=el.querySelector('.abs-stop'); stopBtn.hidden=false; stopBtn.disabled=false; stopBtn.textContent='⏹ 停止'; stopBtn.title='立即停止：中断当前这张、不再继续，并卸载模型释放显存';
    const total=names.length;
    let ok=0, fail=0, stopped=false; const failures=[];
    const promptMap=new Map();
    for(const n of names){ const it=itemsCache.find(x=>x&&x.name===n); promptMap.set(n, String((it&&(it.prompt||(it.meta&&it.meta.imgPrompt)))||'')); }
    const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    try{
      for(let i=0;i<total;i++){
        if(batchStopping){ stopped=true; break; }
        const name=names[i]; batchCurrentName=name; batchStartMs=Date.now(); batchActiveJobId=null;
        setBatchHead(total,i+1,ok,fail);
        renderBatchStep({status:'queued',phase:'POST提交'});
        const known=new Set();
        try{ const st=await api('state'); for(const j of ((st&&st.jobs)||[])) if(j&&['queued','uploading','loading','running','saving'].includes(j.status)) known.add(j.id); }catch(_){}
        if(batchStopping){ stopped=true; break; }
        let finished=false, reqErr=null;
        const req=fetch(API+'studio-pending-generate',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'image',file:name})})
          .then(async r=>{ let j=null; try{ j=await r.json(); }catch(_){}; if(!r.ok) throw new Error((j&&j.error)||('HTTP '+r.status)); })
          .catch(e=>{ reqErr=e||new Error('生成失败'); })
          .finally(()=>{ finished=true; });
        let activeJob=null;
        while(!finished){
          await new Promise(r=>setTimeout(r, 800));
          if(finished) break;
          let st=null; try{ st=await api('state'); }catch(_){ st=null; }
          const act=(st&&st.jobs)||[];
          const active=act.filter(j=>j&&['queued','uploading','loading','running','saving'].includes(j.status));
          const prompt=promptMap.get(name)||'';
          let hit=active.find(j=>!known.has(j.id)&&prompt&&j.prompt===prompt);
          if(!hit) hit=active.find(j=>!known.has(j.id));
          if(hit && (!activeJob || activeJob.id!==hit.id || activeJob.phase!==hit.phase || activeJob.step!==hit.step || activeJob.status!==hit.status)){
            activeJob=hit; batchActiveJobId=hit.id; renderBatchStep(hit);
          }
          if(batchStopping) break;
        }
        if(batchStopping){ await Promise.race([req, new Promise(r=>setTimeout(r, 20000))]); await fireBatchStop(); }
        else await req;
        const secs=Math.max(0,Math.round((Date.now()-batchStartMs)/1000));
        if(batchStopping){
          stopped=true;
          renderBatchStep(Object.assign({},activeJob||{},{status:'cancelled'}), '⏹ 已停止：当前生成已中断，模型已卸载（显存已释放）');
        } else if(reqErr){
          fail++; const msg=String(reqErr.message||reqErr); failures.push({name,error:msg});
        // 轮询到的 phase 可能停在采样，但真正失败常发生在资产入库/落盘阶段；只有明确失败阶段才显示「卡在」
        const fst=(activeJob&&activeJob.failed_stage)||'';
        renderBatchStep(Object.assign({},activeJob||{},{status:'failed',error:msg,failed_stage:fst}), fst?('✗ 卡在：'+fst+' — '+msg):('✗ 生成失败：'+msg));
        } else {
          ok++;
          renderBatchStep({status:'complete'}, '✓ 全部完成 · 用时'+secs+'s');
        }
        setBatchHead(total,i+1,ok,fail);
        rerenderAssets();
        if(batchStopping){ stopped=true; break; }
      }
    } finally {
      batchRunning=false; batchStopping=false; batchSingle=false;
      const summary=el.querySelector('.abs-summary');
      if(summary){
        summary.hidden=false;
        summary.innerHTML='<b>'+(single?'后台生成':'批量后台生成')+(stopped?'已停止（当前生成已中断，模型已卸载）':((single&&fail)?'失败':'完成'))+'：</b>成功 '+ok+' 张'+(stopped?' · 当前这张已中断':(' · 失败 '+fail+' 张'))
          +(failures.length?'<br>失败清单：<br>'+failures.map(f=>'· '+esc(f.name)+'：'+esc(f.error)).join('<br>'):'');
      }
      const q=el.querySelector('.abs-progress'); if(q) q.textContent=(single?'单张':'批次')+(stopped?'已停止（模型已卸载）':'完成')+' · 成功 '+ok+' · 失败 '+fail;
      const f=el.querySelector('.abs-file'); if(f) f.textContent='';
      stopBtn.hidden=true;
      el.querySelector('.abs-close').hidden=false;
      rerenderAssets();
    }
  }
  // 预览图缩放：资产库与页内库共用同一缩放比例（−/＋ 按钮）
  let tileZoom=1;
  function applyTileZoom(){
    grid.style.setProperty('--tile-min',Math.round(160*tileZoom)+'px');
    grid.style.setProperty('--tile-row',Math.round(180*tileZoom)+'px');
    const lib=document.querySelector('.stage-canvas.lib-mode');
    if(lib){ lib.style.setProperty('--tile-min',Math.round(140*tileZoom)+'px'); lib.style.setProperty('--tile-row',Math.round(140*tileZoom)+'px'); }
  }
  function zoomBy(f){ tileZoom=Math.min(2.5,Math.max(0.5,tileZoom*f)); applyTileZoom(); }
  // ===== 资产库 ☰ 菜单：缩略图大小（−/＋）＋ 图片对比 =====
  const assetMenuPop=document.createElement('div');
  assetMenuPop.className='asset-menu-pop'; assetMenuPop.hidden=true; document.body.appendChild(assetMenuPop);
  let cmpPicking=false, cmpPicks=[], cmpOverlay=null, cmpHint=null;
  function closeAssetMenuPop(){ assetMenuPop.hidden=true; assetMenuPop._owner=null; }
  function getCmpHint(){
    if(cmpHint) return cmpHint;
    cmpHint=document.createElement('div'); cmpHint.className='cmp-hint'; cmpHint.hidden=true;
    cmpHint.innerHTML='<span class="cmp-hint-text"></span><button type="button" class="icon-btn cmp-hint-cancel" title="取消图片对比">取消</button>';
    document.body.appendChild(cmpHint);
    cmpHint.querySelector('.cmp-hint-cancel').addEventListener('click',e=>{ e.preventDefault(); e.stopPropagation(); cancelComparePick(); });
    return cmpHint;
  }
  function clearCompareMarks(){
    document.querySelectorAll('.asset-card[data-cmp]').forEach(c=>{ c.removeAttribute('data-cmp'); c.classList.remove('cmp-a','cmp-b'); });
  }
  function cancelComparePick(){
    cmpPicking=false; cmpPicks=[]; clearCompareMarks(); document.body.classList.remove('cmp-picking');
    if(cmpHint) cmpHint.hidden=true;
  }
  function getCmpOverlay(){
    if(cmpOverlay) return cmpOverlay;
    const o=document.createElement('div'); o.id='assetCompare'; o.className='cmp-overlay'; o.hidden=true;
    o.innerHTML='<div class="cmp-head"><h2>图片对比</h2>'
      +'<div class="cmp-mode-btns"><button type="button" class="cmp-mode-btn active" data-cmp-mode="slider">拉帘对比</button><button type="button" class="cmp-mode-btn" data-cmp-mode="side">左右并排</button></div>'
      +'<div class="spacer" style="flex:1"></div>'
      +'<button type="button" class="icon-btn" id="cmpCloseBtn" title="关闭对比（Esc）">✕ 关闭</button></div>'
      +'<div class="cmp-stage" id="cmpStage">'
      +'<div class="cmp-slider-view" id="cmpSliderView">'
      +'<img class="cmp-slider-img" id="cmpSliderA" alt="A图" draggable="false"><img class="cmp-slider-img" id="cmpSliderB" alt="B图" draggable="false">'
      +'<div class="cmp-divider" id="cmpDivider"><span>⇔</span></div>'
      +'<span class="cmp-badge cmp-badge-a">A</span><span class="cmp-badge cmp-badge-b">B</span>'
      +'</div>'
      +'<div class="cmp-side-view" id="cmpSideView" hidden>'
      +'<div class="cmp-side-pane"><img id="cmpSideA" alt="A图" draggable="false"><span class="cmp-badge cmp-badge-a">A</span></div>'
      +'<div class="cmp-side-pane"><img id="cmpSideB" alt="B图" draggable="false"><span class="cmp-badge cmp-badge-b">B</span></div>'
      +'</div></div>'
      +'<div class="cmp-info" id="cmpInfo"></div>';
    document.body.appendChild(o);
    o.querySelector('#cmpCloseBtn').addEventListener('click', closeCompare);
    o.querySelectorAll('[data-cmp-mode]').forEach(b=>b.addEventListener('click',()=>setCompareMode(b.dataset.cmpMode)));
    const stage=o.querySelector('#cmpStage');
    let dragging=false;
    const setPos=(ev)=>{
      const r=stage.getBoundingClientRect(); if(!r.width) return;
      const pct=Math.max(0, Math.min(100, (ev.clientX-r.left)/r.width*100));
      o.style.setProperty('--cmp-pos', pct.toFixed(2)+'%');
    };
    stage.addEventListener('pointerdown', ev=>{
      if(ev.button!==0) return;
      const view=o.querySelector('#cmpSliderView'); if(!view || view.hidden) return;
      dragging=true; try{ stage.setPointerCapture(ev.pointerId); }catch(_){}
      setPos(ev); ev.preventDefault();
    });
    stage.addEventListener('pointermove', ev=>{ if(dragging) setPos(ev); });
    const end=ev=>{ if(!dragging) return; dragging=false; try{ stage.releasePointerCapture(ev.pointerId); }catch(_){} };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    cmpOverlay=o; return o;
  }
  function setCompareMode(mode){
    if(!cmpOverlay) return;
    cmpOverlay.querySelectorAll('[data-cmp-mode]').forEach(b=>b.classList.toggle('active', b.dataset.cmpMode===mode));
    const sv=cmpOverlay.querySelector('#cmpSliderView'), side=cmpOverlay.querySelector('#cmpSideView');
    if(sv) sv.hidden=mode!=='slider';
    if(side) side.hidden=mode!=='side';
  }
  function closeCompare(){
    if(cmpOverlay){ cmpOverlay.hidden=true; cmpOverlay.querySelectorAll('img').forEach(im=>im.removeAttribute('src')); }
    cancelComparePick();
  }
  function openCompare(a,b){
    const o=getCmpOverlay(); setCompareMode('slider'); o.style.setProperty('--cmp-pos','50%');
    const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const col=(label,item)=>{
      const meta=(item&&item.meta)||{};
      const prompt=meta.imgPrompt||meta.prompt||'';
      return '<div class="cmp-info-col"><b>'+label+'：</b>'+esc(item&&item.name)+'<span data-cmp-meta="'+label+'"></span>'
        +'<div class="cmp-info-prompt">'+(prompt?('提示词：'+esc(prompt)):'（无提示词记录）')+'</div></div>';
    };
    o.querySelector('#cmpInfo').innerHTML=col('A',a)+col('B',b);
    o.hidden=false;
    (async()=>{
      let ua=(a&&a.url)||'', ub=(b&&b.url)||'';
      try{ ua=await loadImgBlobUrl(a.url); }catch(_){}
      try{ ub=await loadImgBlobUrl(b.url); }catch(_){}
      ['#cmpSliderA','#cmpSideA'].forEach(sel=>{ const im=o.querySelector(sel); if(im) im.src=ua; });
      ['#cmpSliderB','#cmpSideB'].forEach(sel=>{ const im=o.querySelector(sel); if(im) im.src=ub; });
      const setDim=(imgSel,label,item)=>{
        const im=o.querySelector(imgSel); const span=o.querySelector('[data-cmp-meta="'+label+'"]'); if(!span) return;
        const show=()=>{ const meta=(item&&item.meta)||{}; let w=Number(meta.imgW)||0, h=Number(meta.imgH)||0; if(im&&im.naturalWidth){ w=im.naturalWidth; h=im.naturalHeight; } span.textContent=(w&&h)?(' · '+w+' × '+h):''; };
        if(im){ if(im.complete&&im.naturalWidth) show(); else im.addEventListener('load', show, {once:true}); } else show();
      };
      setDim('#cmpSliderA','A',a); setDim('#cmpSliderB','B',b);
    })();
  }
  function startComparePick(kind, container){
    if(kind!=='image') return;
    cancelComparePick();
    if(batchMode){ batchMode=false; batchSel.clear(); refreshBatchBtn(); if(container) loadAssets(kind, container); }
    cmpPicking=true; cmpPicks=[]; document.body.classList.add('cmp-picking');
    const h=getCmpHint(); const t=h.querySelector('.cmp-hint-text'); if(t) t.textContent='图片对比：请点击一张图片作为 A，再点击另一张图片作为 B';
    h.hidden=false;
  }
  function makeAssetMenuButton(getKind, getContainer){
    const b=document.createElement('button'); b.type='button'; b.className='icon-btn asset-menu-btn'; b.title='菜单'; b.setAttribute('aria-label','菜单'); b.textContent='☰';
    const openMenu=()=>{
      if(!assetMenuPop.hidden && assetMenuPop._owner===b){ closeAssetMenuPop(); return; }
      const kind=(typeof getKind==='function'?getKind():getKind)||curKind;
      assetMenuPop._owner=b;
      assetMenuPop.innerHTML='<div class="asset-menu-row"><span>缩略图大小</span><span class="asset-menu-zoom"><button type="button" class="icon-btn" data-am="out" title="缩小预览图">−</button><button type="button" class="icon-btn" data-am="in" title="放大预览图">＋</button></span></div>'
        +(kind==='image'?'<button type="button" class="asset-menu-item" data-am="compare">图片对比</button>':'');
      const zo=assetMenuPop.querySelector('[data-am="out"]'), zi=assetMenuPop.querySelector('[data-am="in"]'), cm=assetMenuPop.querySelector('[data-am="compare"]');
      if(zo) zo.addEventListener('click',ev=>{ ev.stopPropagation(); zoomBy(1/1.2); });
      if(zi) zi.addEventListener('click',ev=>{ ev.stopPropagation(); zoomBy(1.2); });
      if(cm) cm.addEventListener('click',ev=>{ ev.stopPropagation(); closeAssetMenuPop(); startComparePick(kind, typeof getContainer==='function'?getContainer():getContainer); });
      assetMenuPop.hidden=false;
      const r=b.getBoundingClientRect(), pr=assetMenuPop.getBoundingClientRect();
      let left=Math.min(innerWidth-pr.width-8, Math.max(8, r.right-pr.width));
      let top=r.bottom+6; if(top+pr.height>innerHeight-8) top=Math.max(8, r.top-pr.height-6);
      assetMenuPop.style.left=left+'px'; assetMenuPop.style.top=top+'px';
    };
    b.addEventListener('click', ev=>{ ev.preventDefault(); ev.stopPropagation(); openMenu(); });
    return b;
  }
  document.addEventListener('click', e=>{
    if(!assetMenuPop.hidden && !assetMenuPop.contains(e.target) && !(e.target.closest && e.target.closest('.asset-menu-btn'))) closeAssetMenuPop();
  });
  document.addEventListener('keydown', e=>{
    if(e.key!=='Escape') return;
    if(cmpOverlay && !cmpOverlay.hidden) closeCompare();
    else if(cmpPicking) cancelComparePick();
    else if(!assetMenuPop.hidden) closeAssetMenuPop();
  });
  document.addEventListener('click', e=>{
    if(!cmpPicking) return;
    const card=e.target && e.target.closest ? e.target.closest('.asset-card') : null;
    if(!card) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const name=card.dataset.name||'';
    if(!/\.(png|jpe?g|webp)$/i.test(name)) return;
    if(card.dataset.cmp) return;
    const label=cmpPicks.length===0?'A':'B';
    card.dataset.cmp=label; card.classList.add(label==='A'?'cmp-a':'cmp-b');
    const it=itemsCache.find(x=>x&&x.name===name)||{};
    cmpPicks.push({ name:name, url:card.dataset.url||it.url||'', meta:it.meta||{}, card:card });
    const h=getCmpHint(); const t=h.querySelector('.cmp-hint-text');
    if(cmpPicks.length===1){ if(t) t.textContent='已选 A：'+name+'。请再点击另一张图片作为 B'; return; }
    const a=cmpPicks[0], b=cmpPicks[1];
    cmpPicking=false; document.body.classList.remove('cmp-picking'); h.hidden=true;
    openCompare(a,b);
  }, true);
  // 页内库（图像/视频/音乐/语音）右上角 ☰ 菜单按钮
  function ensureZoomCtrl(container, kind){
    if(!container.classList.contains('lib-mode')) return;
    if(container.querySelector('.asset-menu-wrap')) return;
    container.dataset.assetKind=kind||container.dataset.assetKind||'image';
    const wrap=document.createElement('div'); wrap.className='asset-menu-wrap';
    wrap.appendChild(makeAssetMenuButton(()=>container.dataset.assetKind||kind||'image', ()=>container));
    container.appendChild(wrap);
  }
  const headMenuSlot=$('#assetHeadMenuSlot');
  if(headMenuSlot) headMenuSlot.appendChild(makeAssetMenuButton(()=>curKind, ()=>grid));
  // ===== 输出路径按钮：选择路径后迁移素材到 图片/视频/音乐/语音 四文件夹 =====
  const opb=$('#outputPathBtn');
  async function refreshOutputPath(){
    if(!opb) return;
    try{
      const r=await fetch(API+'studio-output-get',{credentials:'same-origin'});
      const j=await r.json();
      opb.title = j.configured ? ('输出路径：'+j.outputRoot) : ('输出路径未设置（默认：系统图片文件夹 '+j.defaultRoot+'）');
    }catch{}
  }
  if(opb) opb.addEventListener('click', async()=>{
    try{
      const r=await fetch(API+'studio-pick',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'dir',title:'选择输出路径',hint:'素材将按 图片/视频/音乐/语音 四个文件夹存放'})});
      const j=await r.json(); if(!j.path) return;
      const s=await fetch(API+'studio-output-set',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({path:j.path})});
      const sj=await s.json(); if(!s.ok) throw new Error(sj.error||('HTTP '+s.status));
      if(sj.needConfirm){
        if(confirm('输出路径改为：'+sj.path+'\n是否迁移已有的素材？（'+sj.count+' 个）')){
          const m=await fetch(API+'studio-migrate',{method:'POST',credentials:'same-origin'});
          const mj=await m.json();
          alert('已迁移 '+(mj.moved||0)+' 个素材');
        }
      } else if(sj.moved){ alert('已迁移 '+sj.moved+' 个素材到输出路径'); }
      else { alert('输出路径已保存。当前没有需要迁移的素材。'); }
      refreshOutputPath();
      loadAssets(curKind,grid);
      const lib=document.querySelector('.stage-canvas.lib-mode'); if(lib) loadAssets(curKind,lib);
    }catch(e){ alert('输出路径操作失败：'+e.message); }
  });
  refreshOutputPath();
  // 右键素材菜单：第一项「打开文件夹」定位本地文件
  const ctx=document.createElement('div'); ctx.className='ctx-menu'; ctx.hidden=true; document.body.appendChild(ctx);
  document.addEventListener('click',e=>{ if(e.button===0) ctx.hidden=true; });
  ctx.addEventListener('click',e=>e.stopPropagation());
  // 悬停悬浮窗：展示素材提示词（跟随鼠标，完整不裁切）
  const tip=document.createElement('div'); tip.className='hover-tip'; tip.hidden=true; document.body.appendChild(tip);
  function fmtTime(ms){ if(!ms) return ''; const d=new Date(ms); const p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes()); }
  document.addEventListener('mouseover',e=>{
    const c=e.target.closest('.asset-card');
    if(!c){ tip.hidden=true; return; }
    const p=c.dataset.prompt||'';
    tip.innerHTML=(p?p:'（该素材没有提示词记录）')+(c.dataset.mtime?('<div style="margin-top:8px;color:#8b949e;font-size:11px">生成时间：'+fmtTime(+c.dataset.mtime)+' · '+escapeHtml(c.dataset.name)+'</div>'):'');
    tip.hidden=false;
  });
  document.addEventListener('mousemove',e=>{
    if(tip.hidden) return;
    const r=tip.getBoundingClientRect();
    let x=e.clientX+16, y=e.clientY+16;
    if(x+r.width>innerWidth-8) x=e.clientX-r.width-12;
    if(y+r.height>innerHeight-8) y=e.clientY-r.height-12;
    tip.style.left=Math.max(4,x)+'px'; tip.style.top=Math.max(4,y)+'px';
  });
  document.addEventListener('mouseout',e=>{
    const c=e.target.closest('.asset-card');
    if(c && !c.contains(e.relatedTarget)) tip.hidden=true;
  });
  function showAssetCtxMenu(x,y,kind,name,it){
    tip.hidden=true;
    // 追加多张资产库图片到目标模式参考素材并跳转（不清空、不改提示词、只追加）
    const appendRefsAndJump=async (mode,refs,leaveBatch)=>{
      try{
        if(typeof window.__switchImgMode!=='function') throw new Error('无法切换图像模式');
        await window.__switchImgMode(mode);
        switchPanel('image');
        ov.hidden=true; try{ localStorage.setItem('qwenStudioLibOpen','0'); }catch{}
        let full=false;
        for(const r of (refs||[])){
          const token='lib:'+(r&&r.name);
          if(!r||!r.name||imgRefList.some(x=>x&&x.id===token)) continue;
          if(imgRefList.length>=10){ full=true; continue; }
          const meta=(r.meta)||{};
          imgRefList.push({ id:token, name:r.name, w:Number(meta.imgW)||0, h:Number(meta.imgH)||0 });
        }
        if(leaveBatch){ batchSel.clear(); batchMode=false; if(typeof refreshBatchBtn==='function') refreshBatchBtn(); }
        renderImgDrop();
        const pnl=document.getElementById('panel-image');
        if(pnl) pnl.dispatchEvent(new Event('input',{bubbles:true}));
        if(typeof syncSizeUi==='function') syncSizeUi();
        if(typeof window.studioRefreshPathViews==='function') window.studioRefreshPathViews();
        if(full) alert('参考素材最多 10 张，多余的已跳过');
      }catch(err){ alert('跳转失败：'+((err&&err.message)||err)); }
    };
    if(batchMode&&it&&batchSel.has(name)){
      const selItems=Array.from(batchSel).map(n=>itemsCache.find(x=>x&&x.name===n)).filter(Boolean);
      const pendItems=selItems.filter(x=>x.pending);
      const realImgs=kind==='image'?selItems.filter(x=>!x.pending&&/\.(png|jpe?g|webp)$/i.test(String(x.name||''))):[];
      ctx.innerHTML='<button type="button" data-act="bdel">🗑 批量删除（已选 '+batchSel.size+' 个）</button>'
        +(realImgs.length?'<button type="button" data-act="brefmulti">🧩 去多图参考（'+realImgs.length+' 张）</button>':'')
        +(kind==='image' && pendItems.length && !batchRunning?'<button type="button" data-act="bgen">⚡ 批量后台生成</button>':'');
      ctx.hidden=false;
      const cr=ctx.getBoundingClientRect();
      ctx.style.left=Math.max(4,Math.min(x,innerWidth-cr.width-8))+'px';
      ctx.style.top=Math.max(4,Math.min(y,innerHeight-cr.height-8))+'px';
      ctx.querySelector('[data-act="bdel"]').addEventListener('click',async()=>{
        ctx.hidden=true;
        if(!confirm('确定删除选中的 '+batchSel.size+' 个资产？')) return;
        let ok=0,fail=0;
        for(const n of Array.from(batchSel)){
          try{ const r=await fetch(API+'studio-assets-delete',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind,file:n})}); const j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status)); ok++; }catch{ fail++; }
        }
        batchSel.clear(); batchMode=false; refreshBatchBtn(); rerenderAssets();
        alert('批量删除完成：成功 '+ok+' 个'+(fail?'，失败 '+fail+' 个':''));
      });
      const bgenBtn=ctx.querySelector('[data-act="bgen"]');
      if(bgenBtn) bgenBtn.addEventListener('click',async()=>{
        ctx.hidden=true;
        if(batchRunning){ alert('后台生成正在进行中，请等当前任务结束'); return; }
        const pend=Array.from(batchSel).filter(n=>{ const m=itemsCache.find(x=>x.name===n); return m&&m.pending; });
        if(!pend.length){ alert('选中的资产里没有待生成项（只有"有 JSON 没图片"的卡能后台生成）'); return; }
        batchSel.clear(); batchMode=false; refreshBatchBtn();
        runBatchPending(pend).catch(e => { alert('批量后台生成出错：'+((e&&e.message)||e)); });
        rerenderAssets();
      });
      const brefBtn=ctx.querySelector('[data-act="brefmulti"]');
      if(brefBtn) brefBtn.addEventListener('click',()=>{ ctx.hidden=true; appendRefsAndJump('multi',realImgs,true); });
      return;
    }
    const canRef = kind === 'image' && it && !it.pending && /\.(png|jpe?g|webp)$/i.test(String(name || ''));
    ctx.innerHTML='<button type="button" data-act="reveal">📂 打开文件夹并选中此文件</button>'
      +(it&&it.pending?'<button type="button" data-act="regen">⚙ 用这些参数去生成</button>':'')
      +(kind==='image'&&it&&it.pending&&!batchRunning?'<button type="button" data-act="directgen">⚡ 直接生成（后台）</button>':'')
      +(canRef?'<button type="button" data-act="ref-i2i">🖼 去图生图</button><button type="button" data-act="ref-edit">✏️ 去图像编辑</button><button type="button" data-act="ref-multi">🧩 去多图参考</button>':'');
    ctx.hidden=false;
    const r=ctx.getBoundingClientRect();
    ctx.style.left=Math.max(4,Math.min(x,innerWidth-r.width-8))+'px';
    ctx.style.top=Math.max(4,Math.min(y,innerHeight-r.height-8))+'px';
    // 资产库图片直接作为参考图（引用资产库文件，不重新上传）：只追加，不清空；不改提示词
    const goRef=async (mode)=>{
      ctx.hidden=true;
      try{
        const token='lib:'+name;
        const meta=(it&&it.meta)||{};
        if(typeof window.__switchImgMode!=='function') throw new Error('无法切换图像模式');
        await window.__switchImgMode(mode);
        switchPanel('image');
        ov.hidden=true; try{ localStorage.setItem('qwenStudioLibOpen','0'); }catch{}
        const has=imgRefList.some(r=>r&&r.id===token);
        if(!has && imgRefList.length>=10){ alert('参考素材最多 10 张'); return; }
        if(!has) imgRefList.push({ id:token, name:name, w:Number(meta.imgW)||0, h:Number(meta.imgH)||0 });
        renderImgDrop();
        const pnl=document.getElementById('panel-image');
        if(pnl) pnl.dispatchEvent(new Event('input',{bubbles:true}));
        if(typeof syncSizeUi==='function') syncSizeUi();
        if(typeof window.studioRefreshPathViews==='function') window.studioRefreshPathViews();
      }catch(err){ alert('跳转失败：'+((err&&err.message)||err)); }
    };
    [['ref-i2i','i2i'],['ref-edit','edit'],['ref-multi','multi']].forEach(([act,mode])=>{
      const b=ctx.querySelector('[data-act="'+act+'"]');
      if(b) b.addEventListener('click',()=>goRef(mode));
    });
    ctx.querySelector('[data-act="reveal"]').addEventListener('click',async()=>{
      ctx.hidden=true;
      try{
        const r=await fetch(API+'studio-reveal',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind,file:name})});
        const j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status));
      }catch(err){ alert('打开文件夹失败：'+err.message); }
    });
    const rb=ctx.querySelector('[data-act="regen"]');
    if(rb) rb.addEventListener('click',()=>{ ctx.hidden=true; loadIntoImagePanel(it); });
    const db=ctx.querySelector('[data-act="directgen"]');
    if(db) db.addEventListener('click',()=>{
      ctx.hidden=true;
      if(batchRunning){ alert('后台生成正在进行中，请等当前任务结束'); return; }
      runBatchPending([name],{single:true}).catch(e => { alert('后台生成出错：'+((e&&e.message)||e)); });
    });
  }
  // 待生成卡右键跳转：把该素材 JSON 的参数回填到图像生成界面，并记住回写目标
  async function loadIntoImagePanel(it){
    const m=(it&&it.meta)||{};
    // 先切到该素材所属的模式段，再回填素材参数，避免把参数写进错误的模式配置
    try{
      const curMode=($('#imgModes .seg.active')?.dataset.mode)||'t2i';
      const wantMode='t2i'; // 资产库跳转统一进文生图界面
      if(wantMode && ['t2i','i2i','edit','multi'].includes(wantMode) && wantMode!==curMode && typeof window.__switchImgMode==='function'){
        await window.__switchImgMode(wantMode);
      }
    }catch(e){}
    const set=(id,v)=>{ const el=document.getElementById(id); if(el&&v!==undefined&&v!==null&&v!=='') el.value=String(v); };
    const setChk=(id,v)=>{ const el=document.getElementById(id); if(el) el.checked=(v===true||v==='true'||v===1); };
    set('imgPrompt',m.imgPrompt); set('imgNeg',m.imgNeg); set('imgOrientSel',m.imgOrientSel); set('imgMpSel',m.imgMpSel);
    setChk('imgCustomOn',m.imgCustomOn); set('imgW',m.imgW); set('imgH',m.imgH);
    set('imgRatioSel',m.imgRatioSel); rebuildSizeSel(); set('imgSizeSel',m.imgSizeSel);
    // 同步自定义尺寸状态（imgCustom 变量），否则尺寸分支会沿用上一模式
    imgCustom = (m.imgCustomOn===true||m.imgCustomOn==='true'||m.imgCustomOn===1);
    { const cb=document.getElementById('imgCustomOn'); if(cb) cb.checked=imgCustom; const crow=document.getElementById('imgCustomRow'); if(crow){ crow.style.opacity=imgCustom?'':'.35'; crow.style.pointerEvents=imgCustom?'':'none'; } }
    set('imgSteps',m.imgSteps); set('imgCfg',m.imgCfg); set('imgSched',m.imgSched); set('imgSeed',m.imgSeed); set('imgMode',m.imgMode);
    set('imgBatch',m.imgBatch); set('imgFormat',m.imgFormat); setChk('imgTransparent',m.imgTransparent);
    set('imgRefMode',m.imgRefMode); set('imgChangeStrength',m.imgChangeStrength); set('imgModelPreset',m.imgModelPreset);
    set('imgComfyRoot',m.imgComfyRoot);
    set('imgPythonPath',m.imgPythonPath); set('imgCheckpointPath',m.imgCheckpointPath); set('imgVaePath',m.imgVaePath); set('imgClipPath',m.imgClipPath);
    if(typeof m.loraFiles==='string'&&m.loraFiles.trim()){
      const rows=document.getElementById('imgLoraRows');
      if(rows){ rows.innerHTML=''; for(const p of m.loraFiles.split(',').map(s=>s.trim()).filter(Boolean)){ const row=document.createElement('div'); row.className='row'; row.innerHTML='<label>lora</label><button type="button" class="icon-btn lora-add" title="添加一个 LoRA">➕</button><button type="button" class="icon-btn lora-del" title="删除这个 LoRA">−</button><input class="lora-path" value="'+escapeHtml(p)+'"><button type="button" class="icon-btn lora-pick" title="浏览选择 LoRA 文件">📁</button>'; rows.appendChild(row); } }
    }
    window.pendingSyncFile=it.name;
    // 转界面模式：不自动生图，等用户手动点生成按钮（原地覆盖）
    window.transferChanged=false;
    const goBtn=document.getElementById('imgGo');
    if(goBtn){ goBtn.disabled=false; goBtn.title=''; }
    switchPanel('image');
    ov.hidden=true; try{ localStorage.setItem('qwenStudioLibOpen','0'); }catch{} // 关掉资产库覆盖层，直接落在生成界面
    if(typeof syncSizeUi==='function') syncSizeUi();
    window.transferLoading=true;
    document.querySelectorAll('#panel-image input[type=range][data-p]').forEach(r=>r.dispatchEvent(new Event('input',{bubbles:true})));
    window.transferLoading=false;
    if(window.studioRefreshPathViews) window.studioRefreshPathViews();
    if(window.studioConfigAutosave) window.studioConfigAutosave();
  }
  Object.keys(LABELS).forEach(k=>{
    const b=document.createElement('button'); b.className='atab'+(k===curKind?' active':''); b.dataset.kind=k; b.textContent=LABELS[k];
    b.addEventListener('click',()=>{ if(batchMode){ batchMode=false; batchSel.clear(); refreshBatchBtn(); } curKind=k; try{ localStorage.setItem('qwenStudioAssetKind',k); }catch{} $$('.atab',tabs).forEach(x=>x.classList.toggle('active',x.dataset.kind===k)); loadAssets(k,grid); });
    tabs.appendChild(b);
  });
  function fmtSize(n){ return n>=1048576?(n/1048576).toFixed(1)+'MB':(n/1024).toFixed(0)+'KB'; }
  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function cardHtml(it){
    const isImg=/\.(png|jpe?g|webp)$/i.test(it.name), isVid=/\.(mp4|webm)$/i.test(it.name);
    // 缩略图不直接用 <img src>：DSH 接口需要鉴权，img 标签带不了 header 会碎图。
    // 用 data-src 占位，随后由 fetch(带凭证) 取 blob 转 object URL 真正加载。
    const thumb=it.pending?'<div class="pending-ph">'+escapeHtml((it.meta&&it.meta.title)||'待生成')+'</div>'
      :isImg?'<img data-src="'+it.url+'" alt="">'
      :isVid?'<video data-src="'+it.url+'" muted preload="metadata"></video>'
      :'<div class="ficon">'+ICONS[curKind]+'</div>';
    const prompt=it.prompt||'';
    const sel=batchSel.has(it.name);
    const corner=batchMode?'<span class="batch-check'+(sel?' on':'')+'" data-chk="1">'+(sel?'✓':'')+'</span>'
      :'<button type="button" class="asset-del" title="删除这张" data-del="1">×</button>';
    return '<div class="asset-card'+(it.pending?' pending':'')+(sel?' selected':'')+'" data-url="'+it.url+'" data-name="'+it.name+'" data-kind="'+curKind+'" data-prompt="'+escapeHtml(prompt)+'" data-mtime="'+(it.mtime||0)+'">'
      +'<div class="thumb">'+thumb+'</div>'
      +corner
      +'</div>';
  }
  // 用 fetch 加载缩略图（带 same-origin 凭证），绕开 img 标签无法携带鉴权导致碎图
  async function hydrateThumbs(container){
    const nodes=Array.from(container.querySelectorAll('[data-src]'));
    let idx=0;
    async function worker(){
      while(idx<nodes.length){
        const el=nodes[idx++]; const url=el.dataset.src; if(!url) continue;
        try{
          const r=await fetch(url,{credentials:'same-origin'});
          if(!r.ok) throw new Error('HTTP '+r.status);
          const blob=await r.blob();
          el.src=URL.createObjectURL(blob);
        }catch(e){
          const th=el.parentElement;
          if(th) th.innerHTML='<div class="ficon" title="缩略图加载失败，点卡片仍可打开">🖼</div>';
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(6,nodes.length)},()=>worker()));
  }
  // ===== 全屏预览：滚轮缩放 + 左键拖动 + 右侧参数面板 =====
  let vScale=1, vTx=0, vTy=0, vDrag=null, vCurrent=null;
  const vStage=viewer.querySelector('#viewerStage');
  function vApply(){
    const im=vStage.querySelector('img,video'); if(!im) return;
    im.style.transform='translate('+vTx+'px,'+vTy+'px) scale('+vScale+')';
    vStage.classList.toggle('zoomable', vScale>1);
  }
  function vReset(){ vScale=1; vTx=vTy=0; vDrag=null; vApply(); }
  vStage.addEventListener('wheel', e=>{
    if(!vStage.querySelector('img,video')) return;
    e.preventDefault();
    const r=vStage.getBoundingClientRect(), cx=e.clientX-r.left, cy=e.clientY-r.top;
    const next=Math.min(6,Math.max(0.5, vScale*(e.deltaY<0?1.12:1/1.12)));
    const k=next/vScale; vTx=cx-(cx-vTx)*k; vTy=cy-(cy-vTy)*k; vScale=next; vApply();
  },{passive:false});
  vStage.addEventListener('pointerdown', e=>{
    if(!vStage.querySelector('img,video')||e.button!==0) return;
    vDrag={x:e.clientX,y:e.clientY,tx:vTx,ty:vTy};
    try{ vStage.setPointerCapture(e.pointerId); }catch(_){}
  });
  vStage.addEventListener('pointermove', e=>{ if(!vDrag) return; vTx=vDrag.tx+(e.clientX-vDrag.x); vTy=vDrag.ty+(e.clientY-vDrag.y); vApply(); });
  const vEnd=()=>{ vDrag=null; }; vStage.addEventListener('pointerup',vEnd); vStage.addEventListener('pointercancel',vEnd);
  viewer.querySelector('#viewerZoomReset').addEventListener('click',vReset);
  viewer.querySelector('#viewerClose').addEventListener('click',()=>{ viewer.hidden=true; vStage.innerHTML=''; vReset(); });
  viewer.querySelector('#viewerDelete').addEventListener('click',async()=>{
    if(!vCurrent) return;
    if(!confirm('确定删除这张资产？')) return;
    try{
      const r=await fetch(API+'studio-assets-delete',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind:vCurrent.kind,file:vCurrent.name})});
      const j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status));
      viewer.hidden=true; vStage.innerHTML=''; vReset();
      // 刷新仍在显示的列表：页内 lib-mode 优先，否则全屏资产库
      const libCanvas=document.querySelector('.stage-canvas.lib-mode');
      loadAssets(curKind, libCanvas||grid);
    }catch(err){ alert('删除失败：'+err.message); }
  });
  // 键名中文对照表：预览右栏按中文显示
  const LBL={
    imgPrompt:'提示词',imgNeg:'负向提示词',imgOrientSel:'方向',imgMpSel:'百万像素',imgW:'宽',imgH:'高',
    imgSteps:'步数',imgCfg:'CFG 强度',imgSched:'调度器',imgSeed:'种子',imgBatch:'批量数',imgFormat:'格式',
    imgComfyRoot:'ComfyUI 路径',
    imgPythonPath:'Python 路径',imgCheckpointPath:'模型路径',imgVaePath:'VAE 路径',imgClipPath:'文本编码器路径',
    imgCustomOn:'自定义尺寸',imgRatioSel:'比例',imgSizeSel:'常用尺寸',imgTransparent:'透明背景',loraFiles:'lora',
    vidPrompt:'提示词',vidPromptFree:'自由描述',vidPromptMode:'提示词模式',durRange:'时长',vidRes:'分辨率',
    vidSteps:'步数',vidSeed:'种子',vidPythonPath:'Python 路径',vidModelPath:'模型路径',vidLoraDir:'LoRA 目录',
    vidNeg:'负向提示词',vidSampler:'采样器',vidCfg:'CFG 强度',crf:'CRF 质量',segN:'分段数',
    shiftVideo:'视频偏移',shiftAudio:'音频偏移',vidVramBudget:'显存预算',vidTextCache:'文本编码缓存',
    musStyle:'风格',musLyrics:'歌词',musDur:'时长',musSeed:'种子',
    voiceText:'合成文本',voiceVoice:'音色',voiceRate:'语速',
    generatedAt:'生成时间',title:'短标题'
  };
  function renderInfo(it, kind){
    const box=viewer.querySelector('#viewerInfo');
    const meta=(it&&it.meta)||null;
    const rows=[];
    if(meta&&typeof meta==='object'){
      for(const [k,v] of Object.entries(meta)){
        if(v&&typeof v==='object'&&!Array.isArray(v)){
          for(const [k2,v2] of Object.entries(v)) rows.push([k+'.'+k2,v2]);
        }else rows.push([k,v]);
      }
    }else if(it&&it.params){
      for(const [k,v] of Object.entries(it.params)) rows.push([k,v]);
    }
    box.innerHTML='<h3>素材 JSON 全部条目</h3>'+rows.map(r=>'<div class="kv"><span class="k">'+escapeHtml(LBL[r[0]]||r[0])+'</span><span class="v">'+escapeHtml(r[1]===null||r[1]===undefined||r[1]===''?'—':String(r[1]))+'</span></div>').join('');
  }
  async function openViewer(url, name, kind, it){
    vCurrent={url,name,kind,it}; vReset();
    viewer.hidden=false;
    viewer.querySelector('#viewerTitle').textContent=name;
    renderInfo(it,kind);
    if(it&&it.pending){ vStage.innerHTML='<div class="pending-ph-big">'+escapeHtml((it.meta&&it.meta.title)||'待生成')+'</div>'; return; }
    vStage.innerHTML='<div style="color:var(--text-3)">加载中…</div>';
    let mediaUrl=url;
    try{ const r=await fetch(url,{credentials:'same-origin'}); if(r.ok) mediaUrl=URL.createObjectURL(await r.blob()); }catch(e){}
    const isVid=/\.(mp4|webm)$/i.test(name);
    vStage.innerHTML=isVid?'<video src="'+mediaUrl+'" controls autoplay style="max-width:100%;max-height:100%"></video>'
      :'<img src="'+mediaUrl+'" alt="">';
  }
  async function loadAssets(kind, container){
    container.innerHTML='<div class="asset-empty">加载中…</div>';
    try{
      const r=await fetch(API+'studio-assets?kind='+kind,{credentials:'same-origin'});
      const j=await r.json();
      if(!r.ok) throw new Error(j.error||('HTTP '+r.status));
      itemsCache=j.items;
      if(!j.items||!j.items.length){ container.innerHTML='<div class="asset-empty">还没有'+LABELS[kind]+'资产。先生成一张吧。</div>'; return; }
      container.innerHTML=j.items.map(cardHtml).join('');
      hydrateThumbs(container); // fetch 带凭证加载真实缩略图，避免碎图
      ensureZoomCtrl(container, kind);
      container.querySelectorAll('.asset-card').forEach(c=>c.addEventListener('click',async(e)=>{
        // 删除按钮：阻止冒泡，调用后端删除后刷新
        if(e.target.closest('[data-del]')){
          e.stopPropagation();
          const name=c.dataset.name, kind=c.dataset.kind;
          if(!confirm('确定删除这张'+(LABELS[kind]||'')+'资产？')) return;
          try{
            const r=await fetch(API+'studio-assets-delete',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({kind,file:name})});
            const j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status));
            c.remove();
          }catch(err){ alert('删除失败：'+err.message); }
          return;
        }
        if(batchMode){
          const name=c.dataset.name;
          if(batchSel.has(name)) batchSel.delete(name); else batchSel.add(name);
          const on=batchSel.has(name);
          c.classList.toggle('selected',on);
          const ck=c.querySelector('.batch-check'); if(ck){ ck.classList.toggle('on',on); ck.textContent=on?'✓':''; }
          return;
        }
        // 音频：直接播放；图片/视频：打开全屏预览
        const url=c.dataset.url, name=c.dataset.name, kind=c.dataset.kind;
        if(/\.(mp3|wav|flac|m4a)$/i.test(name)){
          let mediaUrl=url; try{ const r=await fetch(url,{credentials:'same-origin'}); if(r.ok) mediaUrl=URL.createObjectURL(await r.blob()); }catch(e){}
          try{ await new Audio(mediaUrl).play(); }catch(e){ window.open(mediaUrl,'_blank'); }
          return;
        }
        openViewer(url, name, kind, j.items.find(x=>x.name===name));
      }));
      container.querySelectorAll('.asset-card').forEach(c=>c.addEventListener('contextmenu',e=>{ e.preventDefault(); showAssetCtxMenu(e.clientX,e.clientY,c.dataset.kind,c.dataset.name,j.items.find(x=>x.name===c.dataset.name)); }));
    }catch(e){ container.innerHTML='<div class="asset-empty">加载失败：'+e.message+'</div>'; }
  }
  // 全屏资产库按钮
  const alb=$('#assetLibBtn'); if(alb) alb.addEventListener('click',()=>{ ov.hidden=false; try{ localStorage.setItem('qwenStudioLibOpen','1'); }catch{} loadAssets(curKind,grid); });
  const acb=$('#assetCloseBtn'); if(acb) acb.addEventListener('click',()=>{ ov.hidden=true; try{ localStorage.setItem('qwenStudioLibOpen','0'); }catch{} });
  // 页面记忆：退出时资产库开着，重进自动弹开；关着则保持生成界面
  try{ if(localStorage.getItem('qwenStudioLibOpen')==='1'){ ov.hidden=false; loadAssets(curKind,grid); } }catch{}
  // 卸载模型
  const ub=$('#unloadModelBtn'); if(ub) ub.addEventListener('click',async()=>{
    const old=ub.textContent; ub.textContent='卸载中…'; ub.disabled=true;
    // 不弹确认框、不弹结果框：点一下直接卸载，结果用页面底部小提示显示，2 秒自动消失
    try{ const r=await fetch(API+'studio-unload',{method:'POST',credentials:'same-origin'}); const j=await r.json(); if(!r.ok) throw new Error(j.error||('HTTP '+r.status)); showToast('模型已卸载'); }
    catch(e){ showToast('卸载失败：'+e.message); }
    ub.textContent=old; ub.disabled=false;
  });
  // 页内库按钮：把对应 stage-canvas 切成网格，再点还原
  const pageMap={imgLibBtn:'image',vidLibBtn:'video',musLibBtn:'music',voiceLibBtn:'voice'};
  const panelMap={image:'panel-image',video:'panel-video',music:'panel-music',voice:'panel-voice'};
  Object.keys(pageMap).forEach(id=>{
    const btn=$('#'+id); if(!btn) return;
    btn._libOn=false;
    btn.addEventListener('click',async()=>{
      const kind=pageMap[id], panel=$('#'+panelMap[kind]); const canvas=panel&&panel.querySelector('.stage-canvas');
      if(!canvas) return;
      if(btn._libOn){ canvas.classList.remove('lib-mode'); canvas.innerHTML=canvas._libBackup||''; btn._libOn=false; btn.title=btn._libLabel||btn.title; return; }
      canvas._libBackup=canvas.innerHTML; btn._libLabel=btn.title;
      canvas.classList.add('lib-mode'); btn.title='返回预览'; btn._libOn=true;
      await loadAssets(kind,canvas);
    });
  });
})();

/* ===== PREVIEW_MERGE_BEGIN ===== */
/* ===== preview_batch1_viewer.js ===== */
(function(){
  'use strict';

  // 防止重复合并时初始化两次
  if (window.PreviewViewer) return;
  if (document.getElementById('pv1-overlay')) return;

  var Z_INDEX = 9000; // 高于现有 #assetViewer 的 300

  /* ---------- 小提示：优先用现有的 showToast，缺失时用自己的兜底 ---------- */
  var fallbackToastTimer = null;
  function toast(msg){
    try {
      if (typeof window.showToast === 'function') { window.showToast(msg); return; }
    } catch (_) {}
    var el = document.getElementById('pv1-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pv1-toast';
      el.className = 'pv1-toast';
      el.hidden = true;
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(fallbackToastTimer);
    fallbackToastTimer = setTimeout(function(){ el.hidden = true; }, 2200);
  }

  /* ---------- 文件名工具 ---------- */
  function pad2(n){ return n < 10 ? '0' + n : '' + n; }
  function nowStamp(){
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate())
      + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }
  function safeName(s){
    return String(s == null ? '' : s).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
  }

  /* ---------- 记录当前 job id：包装 showImage，只记录 id，不改变原行为 ---------- */
  try {
    if (window.__pvCurrentImage == null) window.__pvCurrentImage = '';
    var origShowImage = window.showImage;
    if (typeof origShowImage === 'function' && !origShowImage.__pv1Wrapped) {
      var wrappedShowImage = function(job){
        try {
          if (job && job.id != null) window.__pvCurrentImage = String(job.id);
        } catch (_) {}
        return origShowImage.apply(this, arguments);
      };
      wrappedShowImage.__pv1Wrapped = true;
      window.showImage = wrappedShowImage;
    }
  } catch (_) {}

  function idFromUrl(u){
    try {
      var m = /[?&]id=([^&#]+)/.exec(String(u || ''));
      if (m) return decodeURIComponent(m[1]);
    } catch (_) {}
    return '';
  }
  function getStageImage(){
    var mock = document.getElementById('imgMock');
    if (!mock) return null;
    var im = null;
    try { im = mock.querySelector(':scope > img'); } catch (_) {}
    if (im) return im;
    var kids = mock.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i] && String(kids[i].tagName || '').toUpperCase() === 'IMG') return kids[i];
    }
    return null;
  }
  function getCurrentImageId(){
    try {
      var c = window.__pvCurrentImage;
      if (c != null) {
        if (typeof c === 'string' || typeof c === 'number') {
          var s = String(c).trim();
          if (s) return s;
        } else if (typeof c === 'object') {
          if (c.id != null && String(c.id).trim()) return String(c.id).trim();
          if (c.job && c.job.id != null && String(c.job.id).trim()) return String(c.job.id).trim();
          if (c.src) { var si = idFromUrl(c.src); if (si) return si; }
        }
      }
    } catch (_) {}
    var im = getStageImage();
    if (!im) return '';
    var fromUrl = idFromUrl(im.getAttribute('src') || im.src || '');
    if (fromUrl) return fromUrl;
    try {
      if (im.dataset) {
        if (im.dataset.jobId) return im.dataset.jobId;
        if (im.dataset.id) return im.dataset.id;
      }
    } catch (_) {}
    return '';
  }
  function stageImageSrc(){
    var im = getStageImage();
    if (!im) return '';
    return im.getAttribute('src') || im.src || '';
  }

  /* ---------- 图片转 PNG / 下载 / 复制 ---------- */
  function toPngBlob(blob){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function(){
        try {
          var c = document.createElement('canvas');
          c.width = im.naturalWidth;
          c.height = im.naturalHeight;
          var ctx = c.getContext('2d');
          ctx.drawImage(im, 0, 0);
          c.toBlob(function(b){
            URL.revokeObjectURL(url);
            if (b) resolve(b); else reject(new Error('PNG 转换失败'));
          }, 'image/png');
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      im.onerror = function(){
        URL.revokeObjectURL(url);
        reject(new Error('图片解码失败'));
      };
      im.src = url;
    });
  }
  function triggerDownload(blob, name){
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (_) {}
    a.remove();
    setTimeout(function(){ try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
  }
  async function downloadFrom(src, preferId){
    if (!src) { toast('还没有可预览的图片'); return; }
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var blob = await r.blob();
      var ext = 'png';
      if (blob.type && blob.type !== 'image/png') {
        try {
          blob = await toPngBlob(blob);
          ext = 'png';
        } catch (_) {
          if (blob.type.indexOf('jpeg') >= 0) ext = 'jpg';
          else if (blob.type.indexOf('webp') >= 0) ext = 'webp';
          else ext = 'png';
        }
      }
      var id = getCurrentImageId() || preferId || nowStamp();
      var name = '千问图像-' + safeName(id) + '.' + ext;
      triggerDownload(blob, name);
      toast('已开始下载：' + name);
    } catch (err) {
      toast('下载失败：' + (err && err.message ? err.message : '请稍后重试'));
    }
  }
  async function copyFrom(src){
    if (!src) { toast('还没有可预览的图片'); return; }
    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function'
        || typeof window.ClipboardItem !== 'function') {
      toast('当前浏览器不支持复制图片，请点「下载」保存');
      return;
    }
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var blob = await r.blob();
      if (blob.type !== 'image/png') blob = await toPngBlob(blob);
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      toast('已复制图片，可直接粘贴到聊天或文档');
    } catch (err) {
      var m = err && err.message ? err.message : '';
      toast('复制失败：' + (m || '浏览器不允许写入剪贴板'));
    }
  }

  /* ---------- 注入自己的样式（id pv1-style） ---------- */
  var styleEl = document.getElementById('pv1-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'pv1-style';
    styleEl.textContent = [
      '.pv1-overlay{position:fixed;left:0;top:0;right:0;bottom:0;z-index:' + Z_INDEX + ';display:flex;flex-direction:column;background:#07070b;color:var(--text,#e8e8ef);font-family:inherit;outline:none}',
      '.pv1-overlay[hidden]{display:none!important}',
      '.pv1-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px;background:var(--panel,#121218);border-bottom:1px solid var(--border,#25252f);flex-shrink:0}',
      '.pv1-title{flex:1 1 140px;min-width:0;font-size:13px;font-weight:600;color:var(--text,#e8e8ef);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.pv1-pct{flex:none;font-size:12px;line-height:1;padding:5px 8px;border-radius:6px;background:var(--panel-3,#1d1d27);border:1px solid var(--border,#25252f);color:var(--text-2,#9a9aa8);font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.pv1-btn{flex:none;appearance:none;-webkit-appearance:none;border:1px solid var(--border,#25252f);background:var(--panel-3,#1d1d27);color:var(--text-2,#9a9aa8);font:inherit;font-size:12px;line-height:1;height:30px;padding:0 11px;border-radius:7px;cursor:pointer;white-space:nowrap;transition:border-color .15s,color .15s,background .15s}',
      '.pv1-btn:hover{border-color:var(--accent,#4f7cff);color:#a8bdff;background:var(--accent-soft,rgba(79,124,255,.14))}',
      '.pv1-btn:active{transform:translateY(1px)}',
      '.pv1-btn.pv1-close:hover{border-color:var(--danger,#ff6b6b);color:#ffc2c2;background:rgba(255,107,107,.14)}',
      '.pv1-stage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;background-color:#15151d;background-image:conic-gradient(#22222d 25%, #15151d 0 50%, #22222d 0 75%, #15151d 0);background-size:22px 22px}',
      '.pv1-stage.pv1-dragging{cursor:grabbing}',
      '.pv1-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;transform-origin:center center;user-select:none;-webkit-user-select:none;-webkit-user-drag:none;pointer-events:none;will-change:transform}',
      '.pv1-hint{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);max-width:calc(100% - 24px);padding:5px 10px;border-radius:7px;background:rgba(0,0,0,.62);border:1px solid var(--border,#25252f);color:var(--text-2,#9a9aa8);font-size:11px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}',
      '.pv1-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:' + (Z_INDEX + 10) + ';max-width:80vw;padding:9px 14px;border-radius:9px;background:var(--panel-3,#1d1d27);border:1px solid var(--border-2,#30303d);color:var(--text,#e8e8ef);font-size:12px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
      '.pv1-toast[hidden]{display:none!important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(styleEl);
  }

  /* ---------- 注入全屏查看器 DOM ---------- */
  var overlay = document.createElement('div');
  overlay.id = 'pv1-overlay';
  overlay.className = 'pv1-overlay';
  overlay.hidden = true;
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '图片全屏预览');
  overlay.innerHTML =
      '<div class="pv1-bar">'
    +   '<div class="pv1-title" id="pv1-title">图片预览</div>'
    +   '<span class="pv1-pct" id="pv1-pct" title="当前显示比例（100% = 原图实际像素）">100%</span>'
    +   '<button type="button" class="pv1-btn" id="pv1-zoom-out" title="缩小（快捷键 -）">－</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-zoom-in" title="放大（快捷键 +）">＋</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-fit" title="适应窗口：把整张图完整显示在窗口里（快捷键 0）">适应窗口</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-actual" title="原始比例：1 个图像像素对 1 个屏幕像素（快捷键 1）">原始比例</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-reset" title="复位：回到刚打开时的适应窗口视图">复位</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-download" title="把当前图片保存为 PNG 文件">下载</button>'
    +   '<button type="button" class="pv1-btn" id="pv1-copy" title="复制图片到剪贴板，可直接粘贴">复制图片</button>'
    +   '<button type="button" class="pv1-btn pv1-close" id="pv1-close" title="关闭预览（Esc）">关闭 ✕</button>'
    + '</div>'
    + '<div class="pv1-stage" id="pv1-stage">'
    +   '<img class="pv1-img" id="pv1-img" alt="图片预览" draggable="false">'
    +   '<div class="pv1-hint">滚轮缩放 · 拖动平移 · 双击切换 适应窗口/原始比例 · Esc 关闭</div>'
    + '</div>';
  document.body.appendChild(overlay);

  function byId(id){ return document.getElementById(id); }
  var titleEl = byId('pv1-title');
  var pctEl = byId('pv1-pct');
  var stageEl = byId('pv1-stage');
  var pvImg = byId('pv1-img');

  /* ---------- 状态 ---------- */
  var isOpen = false;
  var ready = false;
  var token = 0, readyToken = 0;
  var natW = 0, natH = 0;
  var scale = 1, fitScale = 1, tx = 0, ty = 0;
  var fitMode = true;
  var currentViewerId = '';
  var savedBodyOverflow = '', savedHtmlOverflow = '', lastFocus = null;
  var pointers = new Map();
  var drag = null, pinch = null;

  function computeFit(){
    var sw = stageEl.clientWidth || 1;
    var sh = stageEl.clientHeight || 1;
    var f = Math.min(sw / natW, sh / natH);
    return (isFinite(f) && f > 0) ? f : 1;
  }
  function clampScale(s){
    // 相对适应窗口约 0.2x～10x，同时保证原始比例 100% 一定可达
    var mn = Math.min(fitScale * 0.2, 1);
    var mx = Math.max(fitScale * 10, 1);
    if (!isFinite(mn) || mn <= 0) mn = 0.05;
    if (s < mn) return mn;
    if (s > mx) return mx;
    return s;
  }
  function render(){
    if (!ready) return;
    var sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    var w = natW * scale, h = natH * scale;
    var mx = Math.max(0, (w - sw) / 2), my = Math.max(0, (h - sh) / 2);
    if (tx > mx) tx = mx;
    if (tx < -mx) tx = -mx;
    if (ty > my) ty = my;
    if (ty < -my) ty = -my;
    pvImg.style.transform = 'translate(-50%,-50%) translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    pctEl.textContent = Math.round(scale * 100) + '%';
  }
  function fit(){
    if (!ready) return;
    fitScale = computeFit();
    scale = fitScale;
    tx = 0; ty = 0;
    fitMode = true;
    render();
  }
  function actual(){
    if (!ready) return;
    fitScale = computeFit();
    scale = clampScale(1);
    tx = 0; ty = 0;
    fitMode = false;
    render();
  }
  function zoomAt(factor, cx, cy){
    if (!ready) return;
    var next = clampScale(scale * factor);
    if (Math.abs(next - scale) < 1e-6) return;
    var k = next / scale;
    tx = cx - (cx - tx) * k;
    ty = cy - (cy - ty) * k;
    scale = next;
    fitMode = false;
    render();
  }

  function onImgReady(myToken){
    if (myToken !== token || readyToken === myToken) return;
    var w = pvImg.naturalWidth, h = pvImg.naturalHeight;
    if (!w || !h) return;
    readyToken = myToken;
    natW = w; natH = h;
    ready = true;
    pvImg.style.width = w + 'px';
    pvImg.style.height = h + 'px';
    fit();
  }

  function open(){
    var src = stageImageSrc();
    if (!src) { toast('还没有可预览的图片'); return; }
    var myId = getCurrentImageId();
    currentViewerId = myId;
    titleEl.textContent = myId ? ('图片预览 · #' + myId) : '图片预览';
    if (!isOpen) {
      isOpen = true;
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      lastFocus = document.activeElement;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('resize', onResize);
      overlay.hidden = false;
    }
    try { overlay.focus({ preventScroll: true }); } catch (_) { try { overlay.focus(); } catch (__) {} }
    ready = false;
    var my = ++token;
    pvImg.onload = function(){ onImgReady(my); };
    pvImg.onerror = function(){
      if (my !== token) return;
      ready = false;
      toast('图片加载失败，请关闭后重新切换图片再试');
    };
    pvImg.src = src;
    if (pvImg.complete && pvImg.naturalWidth > 0) onImgReady(my);
  }

  function close(){
    if (!isOpen) return;
    isOpen = false;
    token++;
    ready = false;
    overlay.hidden = true;
    document.body.style.overflow = savedBodyOverflow;
    document.documentElement.style.overflow = savedHtmlOverflow;
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onResize);
    pointers.clear();
    drag = null; pinch = null;
    stageEl.classList.remove('pv1-dragging');
    pvImg.onload = null;
    pvImg.onerror = null;
    try { pvImg.removeAttribute('src'); } catch (_) {}
    try {
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    } catch (_) {}
    lastFocus = null;
  }

  function onResize(){
    if (!isOpen || !ready) return;
    fitScale = computeFit();
    if (fitMode) {
      scale = fitScale; tx = 0; ty = 0;
    } else {
      scale = clampScale(scale);
    }
    render();
  }

  function onKeyDown(e){
    if (!isOpen) return;
    var t = e.target;
    var tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
    if (e.isComposing) return;
    var key = e.key;
    if (key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === '+' || key === '=') {
      e.preventDefault(); e.stopPropagation(); zoomAt(1.25, 0, 0);
    } else if (key === '-' || key === '_') {
      e.preventDefault(); e.stopPropagation(); zoomAt(1 / 1.25, 0, 0);
    } else if (key === '0') {
      e.preventDefault(); e.stopPropagation(); fit();
    } else if (key === '1') {
      e.preventDefault(); e.stopPropagation(); actual();
    }
  }

  /* ---------- 滚轮缩放（以鼠标位置为中心） ---------- */
  stageEl.addEventListener('wheel', function(e){
    if (!ready) return;
    e.preventDefault();
    var r = stageEl.getBoundingClientRect();
    var cx = e.clientX - (r.left + r.width / 2);
    var cy = e.clientY - (r.top + r.height / 2);
    var dy = Math.max(-300, Math.min(300, e.deltaY || 0));
    var f = Math.exp(-dy * 0.0015);
    zoomAt(f, cx, cy);
  }, { passive: false });

  /* ---------- 拖动平移 + 触屏双指缩放 ---------- */
  function twoPointers(){
    var arr = [];
    pointers.forEach(function(p){ arr.push(p); });
    return arr;
  }
  stageEl.addEventListener('pointerdown', function(e){
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) e.preventDefault();
    try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false };
      stageEl.classList.add('pv1-dragging');
    } else if (pointers.size === 2) {
      drag = null;
      var r = stageEl.getBoundingClientRect();
      var pts = twoPointers();
      var a = pts[0], b = pts[1];
      pinch = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        scale: scale,
        mx: (a.x + b.x) / 2 - (r.left + r.width / 2),
        my: (a.y + b.y) / 2 - (r.top + r.height / 2),
        tx: tx,
        ty: ty
      };
    }
  });
  stageEl.addEventListener('pointermove', function(e){
    if (!ready || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      var r = stageEl.getBoundingClientRect();
      var pts = twoPointers();
      var a = pts[0], b = pts[1];
      var d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      var cmx = (a.x + b.x) / 2 - (r.left + r.width / 2);
      var cmy = (a.y + b.y) / 2 - (r.top + r.height / 2);
      var ns = clampScale(pinch.scale * (d / pinch.dist));
      var k = ns / pinch.scale;
      scale = ns;
      tx = cmx - (pinch.mx - pinch.tx) * k;
      ty = cmy - (pinch.my - pinch.ty) * k;
      fitMode = false;
      render();
    } else if (drag && drag.id === e.pointerId) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      tx = drag.tx + dx;
      ty = drag.ty + dy;
      if (drag.moved && (natW * scale > stageEl.clientWidth + 1 || natH * scale > stageEl.clientHeight + 1)) {
        fitMode = false;
      }
      render();
    }
  });
  function endPointer(e){
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      var rest = twoPointers()[0];
      var restId = null;
      pointers.forEach(function(_, k){ restId = k; });
      drag = { id: restId, x: rest.x, y: rest.y, tx: tx, ty: ty, moved: false };
    } else if (pointers.size === 0) {
      drag = null;
      stageEl.classList.remove('pv1-dragging');
    }
  }
  stageEl.addEventListener('pointerup', endPointer);
  stageEl.addEventListener('pointercancel', endPointer);

  /* ---------- 双击切换 适应窗口 / 原始比例 ---------- */
  stageEl.addEventListener('contextmenu', function(e){ if (ready) e.preventDefault(); });
  stageEl.addEventListener('dblclick', function(e){
    e.preventDefault();
    if (!ready) return;
    if (fitMode) actual(); else fit();
  });

  /* ---------- 查看器按钮 ---------- */
  byId('pv1-zoom-out').addEventListener('click', function(){ zoomAt(1 / 1.25, 0, 0); });
  byId('pv1-zoom-in').addEventListener('click', function(){ zoomAt(1.25, 0, 0); });
  byId('pv1-fit').addEventListener('click', fit);
  byId('pv1-actual').addEventListener('click', actual);
  byId('pv1-reset').addEventListener('click', fit);
  byId('pv1-download').addEventListener('click', function(){
    downloadFrom(pvImg.getAttribute('src') || stageImageSrc(), currentViewerId);
  });
  byId('pv1-copy').addEventListener('click', function(){
    copyFrom(pvImg.getAttribute('src') || stageImageSrc());
  });
  byId('pv1-close').addEventListener('click', close);

  /* ---------- 对外接口 ---------- */
  window.PreviewViewer = {
    open: open,
    close: close,
    isOpen: function(){ return isOpen; }
  };

  /* ---------- 给现有 .stage-toolbar 的 ⤢ / ⤓ 按钮接线 ---------- */
  function bindStageToolbar(){
    var tb = document.querySelector('#panel-image .stage-toolbar') || document.querySelector('.stage-toolbar');
    if (!tb) return false;
    var btns = tb.querySelectorAll('button');
    var found = false;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.dataset && b.dataset.pv1Bound === '1') continue;
      var label = (b.textContent || '').trim();
      if (label === '⤢') {
        b.title = '全屏预览大图（Esc 关闭）';
        b.setAttribute('aria-label', '全屏预览大图');
        b.addEventListener('click', function(e){
          if (e && e.preventDefault) e.preventDefault();
          open();
        });
        if (b.dataset) b.dataset.pv1Bound = '1';
        found = true;
      } else if (label === '⤓') {
        b.title = '下载当前图片（PNG）';
        b.setAttribute('aria-label', '下载当前图片');
        b.addEventListener('click', function(e){
          if (e && e.preventDefault) e.preventDefault();
          downloadFrom(stageImageSrc(), '');
        });
        if (b.dataset) b.dataset.pv1Bound = '1';
        found = true;
      }
    }
    return found;
  }
  if (!bindStageToolbar()) {
    document.addEventListener('DOMContentLoaded', function(){ bindStageToolbar(); }, { once: true });
  }
})();


/* ===== preview_batch2_meta.js ===== */
/* ===== preview_batch3_actions.js ===== */
/* ============================================================================
 * preview_batch3_actions.js  （批次3：预览区结果操作条）
 * ----------------------------------------------------------------------------
 * 功能：
 *   1. 预览区结果操作条（#pv3-actions）：复制提示词 / 复制图片 / 复用参数 /
 *      作为参考图（切到图生图）/ 编辑此图（切到图像编辑）
 *   2. 批量缩略图点击切换大图 + 当前缩略图高亮（.pv3-thumb-active）
 *   3. 当前 job 与侧车 meta 跟踪（window.__pv3CurrentJob）
 * 形态：单个经典脚本 IIFE，不新增全局变量；仅暴露 window.PreviewActions（可选）。
 * 集成：把本文件整段粘贴到 ui/studio.html 的 <\/script> 之前。
 * 约定：不改原函数实现，只链式包装 window.showImage / window.renderThumbStrip；
 *       批次1/2 若也包装这两个函数，各自保存并调用上一个版本即可正常串联。
 * ========================================================================== */
(function () {
  'use strict';

  if (window.PreviewActions && window.PreviewActions.__pv3Batch3 === true) return;

  var hasOwn = Object.prototype.hasOwnProperty;
  var currentJob = null;
  var currentMeta = null;
  var running = false;

  /* ---------------- 基础工具 ---------------- */
  function toast(msg) {
    if (typeof window.showToast === 'function') {
      try { window.showToast(String(msg)); return; } catch (e) {}
    }
    try {
      var el = document.getElementById('studioToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'studioToast';
        el.className = 'studio-toast';
        document.body.appendChild(el);
      }
      el.textContent = String(msg);
      el.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
    } catch (e) {}
  }

  function baseName(p) {
    p = String(p || '');
    var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
    return i >= 0 ? p.slice(i + 1) : p;
  }

  function stemOf(name) {
    return String(name || '').replace(/\.[^./\\]+$/, '');
  }

  function sanitizeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || ('preview-' + Date.now());
  }

  function getPreviewImg() {
    var mock = document.getElementById('imgMock');
    if (!mock) return null;
    var img = null;
    try { img = mock.querySelector(':scope > img'); } catch (e) { img = null; }
    if (!img) {
      for (var i = 0; i < mock.children.length; i++) {
        if (mock.children[i].tagName === 'IMG') { img = mock.children[i]; break; }
      }
    }
    if (!img) return null;
    var src = img.getAttribute('src') || img.currentSrc || '';
    return src ? img : null;
  }

  function refCount() {
    try {
      if (window.imgRefList && typeof window.imgRefList.length === 'number') return window.imgRefList.length;
    } catch (e) {}
    var grid = document.getElementById('imgRefGrid');
    return grid ? grid.querySelectorAll('.ref-tile').length : 0;
  }

  function fire(el, types) {
    for (var i = 0; i < types.length; i++) {
      el.dispatchEvent(new Event(types[i], { bubbles: true }));
    }
  }

  /* ---------------- 侧车 meta 读取（带短缓存，生成完成后自动刷新） ---------------- */
  var assetCache = null;
  var assetCacheAt = 0;
  var assetPromise = null;
  var ASSET_CACHE_TTL = 15000;

  function fetchAssetItems() {
    if (typeof window.api === 'function') {
      return Promise.resolve(window.api('studio-assets?kind=image')).then(function (data) {
        return (data && Array.isArray(data.items)) ? data.items : [];
      });
    }
    return fetch('/api/qwen-studio/studio-assets?kind=image', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      return (data && Array.isArray(data.items)) ? data.items : [];
    });
  }

  function loadAssetItems(force) {
    var now = Date.now();
    if (!force && assetCache && (now - assetCacheAt) < ASSET_CACHE_TTL) return Promise.resolve(assetCache);
    if (!assetPromise) {
      assetPromise = fetchAssetItems().then(function (items) {
        assetCache = items;
        assetCacheAt = Date.now();
        assetPromise = null;
        return items;
      }, function (err) {
        assetPromise = null;
        throw err;
      });
    }
    return assetPromise;
  }

  function findAssetItem(items, dest) {
    var d = baseName(dest);
    if (!d) return null;
    var ds = stemOf(d);
    var i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it && it.name === d) return it;
    }
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it && it.name && stemOf(it.name) === ds) return it;
    }
    if (ds === d) {
      for (i = 0; i < items.length; i++) {
        it = items[i];
        if (it && it.name === d + '.png') return it;
      }
    }
    return null;
  }

  // job 字段兜底（没有 dest / 侧车还没入库时，也能复制提示词与回填可用字段）
  function metaFromJob(job) {
    if (!job || typeof job !== 'object') return null;
    var m = {};
    function put(k, v) {
      if (v === undefined || v === null || v === '') return;
      if (typeof v === 'boolean') m[k] = v ? 'true' : 'false';
      else m[k] = String(v);
    }
    put('imgPrompt', job.prompt);
    put('imgNeg', job.negative_prompt);
    put('imgW', job.width);
    put('imgH', job.height);
    put('imgSteps', job.steps);
    put('imgCfg', job.guidance);
    put('imgSched', job.scheduler);
    put('imgSeed', job.seed);
    if (job.transparent !== undefined && job.transparent !== null) {
      put('imgTransparent', job.transparent === true || job.transparent === 'true' || job.transparent === 1);
    }
    put('imgMode', job.image_mode);
    return Object.keys(m).length ? m : null;
  }

  function resolveMeta(job) {
    var fromJob = metaFromJob(job);
    if (!job || !job.dest) return Promise.resolve(fromJob); // 没有 dest：不猜侧车，仅用 job 字段
    return loadAssetItems(false).then(function (items) {
      var item = findAssetItem(items, job.dest);
      if (item) return item;
      // 缓存里没有（刚生成完/被顶出）：强制刷新一次
      return loadAssetItems(true).then(function (fresh) { return findAssetItem(fresh, job.dest); });
    }).then(function (item) {
      if (item && item.meta && typeof item.meta === 'object') {
        var merged = {};
        var k;
        if (fromJob) for (k in fromJob) if (hasOwn.call(fromJob, k)) merged[k] = fromJob[k];
        for (k in item.meta) {
          if (!hasOwn.call(item.meta, k)) continue;
          var v = item.meta[k];
          if (v === undefined || v === null) continue;
          if (v === '' && merged[k] !== undefined && merged[k] !== '') continue; // 侧车空值不覆盖 job 实值
          merged[k] = v;
        }
        return merged;
      }
      return fromJob;
    }).catch(function () { return fromJob; });
  }

  function resolveMetaForCurrent() {
    var job = currentJob;
    if (!job) return Promise.resolve(currentMeta || null);
    return resolveMeta(job).then(function (meta) {
      if (job === currentJob) {
        currentMeta = meta || metaFromJob(job) || null;
        refreshBar();
      }
      return (job === currentJob) ? currentMeta : (meta || null);
    });
  }

  /* ---------------- 操作条 DOM / 样式 ---------------- */
  var CSS_TEXT = [
    '#pv3-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 16px;border-top:1px solid var(--border);background:var(--panel-2);flex-shrink:0;min-width:0}',
    '#pv3-actions[hidden]{display:none!important}',
    '#pv3-actions .pv3-cur{flex:0 1 auto;min-width:0;max-width:230px;font-size:11px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#pv3-actions .pv3-btns{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1 1 auto;min-width:0}',
    '#pv3-actions .pv3-btn{flex:0 0 auto;max-width:100%;padding:4px 9px;border:1px solid var(--border-2);border-radius:6px;background:var(--panel-3);color:var(--text-2);font:inherit;font-size:11.5px;line-height:1.45;white-space:nowrap;cursor:pointer;transition:border-color .15s,color .15s,background .15s}',
    '#pv3-actions .pv3-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}',
    '#pv3-actions .pv3-btn:active:not(:disabled){transform:translateY(1px)}',
    '#pv3-actions .pv3-btn:disabled{opacity:.45;cursor:not-allowed}',
    '#pv3-actions .pv3-btn.busy{opacity:.62;cursor:progress}',
    '#pv3-actions .pv3-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '#imgThumbStrip .img-thumb.pv3-thumb-active{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 0 0 3px var(--accent-soft)}',
    '@media (max-width:720px){#pv3-actions{padding:6px 10px;gap:5px}#pv3-actions .pv3-cur{flex-basis:100%;max-width:100%}}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('pv3-style')) return;
    var st = document.createElement('style');
    st.id = 'pv3-style';
    st.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(st);
  }

  var BTN_DEFS = [
    { act: 'copy-prompt', label: '📋 复制提示词', title: '复制这张预览图的提示词（优先读图片参数记录；找不到时复制左侧提示词框内容）' },
    { act: 'copy-image', label: '🖼️ 复制图片', title: '把当前预览图转成 PNG 复制到剪贴板，可直接粘贴到聊天或文档' },
    { act: 'reuse-params', label: '♻️ 复用参数', title: '把这张图的侧车参数填回左侧表单，方便微调后重生成；不会切换当前模式' },
    { act: 'use-ref', label: '🧷 作为参考图', title: '切到「图生图」模式，并把当前图加入参考素材' },
    { act: 'use-edit', label: '✏️ 编辑此图', title: '切到「图像编辑」模式，并把当前图加入参考素材' }
  ];

  function buildBar() {
    var existing = document.getElementById('pv3-actions');
    if (existing) return existing;
    var bar = document.createElement('div');
    bar.id = 'pv3-actions';
    bar.className = 'pv3-actions';
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '预览图快捷操作');

    var cur = document.createElement('span');
    cur.className = 'pv3-cur';
    cur.id = 'pv3Cur';
    cur.textContent = '当前：预览图';
    bar.appendChild(cur);

    var btns = document.createElement('div');
    btns.className = 'pv3-btns';
    for (var i = 0; i < BTN_DEFS.length; i++) {
      var d = BTN_DEFS[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pv3-btn';
      b.setAttribute('data-pv3', d.act);
      b.title = d.title;
      b.textContent = d.label;
      btns.appendChild(b);
    }
    bar.appendChild(btns);
    return bar;
  }

  function mountBar() {
    var bar = buildBar();
    if (bar.parentElement) return;
    // 放在 #imgInfo 下方、#imgThumbStrip 上方（预览区 .stage 内）
    var strip = document.getElementById('imgThumbStrip');
    var info = document.getElementById('imgInfo');
    var anchor = (strip && strip.parentElement) ? strip : null;
    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(bar, anchor);
      return;
    }
    if (info && info.parentElement) {
      info.parentElement.insertBefore(bar, info.nextSibling || null);
      return;
    }
    var stage = document.querySelector('#panel-image .stage');
    if (stage) { stage.appendChild(bar); return; }
    (document.body || document.documentElement).appendChild(bar);
  }

  function updateCurrentLabel() {
    var el = document.getElementById('pv3Cur');
    if (!el) return;
    if (!currentJob) { el.textContent = '当前：预览图'; el.title = ''; return; }
    var strip = document.getElementById('imgThumbStrip');
    var idx = -1;
    if (strip) {
      var cells = strip.querySelectorAll('.img-thumb');
      for (var i = 0; i < cells.length; i++) {
        var j = cells[i].__pv3Job;
        if (j && j.id === currentJob.id) { idx = i; break; }
      }
    }
    var dest = currentJob.dest ? baseName(currentJob.dest) : '';
    var text = '当前：';
    if (idx >= 0) text += '第 ' + (idx + 1) + ' 张' + (dest ? ' · ' + dest : '');
    else if (dest) text += dest;
    else text += '预览图';
    el.textContent = text;
    el.title = dest || (currentJob.id ? ('任务 ' + currentJob.id) : '');
  }

  function refreshBar() {
    var bar = document.getElementById('pv3-actions');
    if (!bar) return;
    var hasImg = !!getPreviewImg();
    bar.hidden = !hasImg;
    var btns = bar.querySelectorAll('button[data-pv3]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = !hasImg || running;
    }
    updateCurrentLabel();
  }

  function updateActiveThumb() {
    var strip = document.getElementById('imgThumbStrip');
    if (strip) {
      var cells = strip.querySelectorAll('.img-thumb');
      var activeId = currentJob && currentJob.id;
      for (var i = 0; i < cells.length; i++) {
        var j = cells[i].__pv3Job;
        var on = !!(activeId && j && j.id === activeId);
        cells[i].classList.toggle('pv3-thumb-active', on);
      }
    }
    updateCurrentLabel();
  }

  /* ---------------- 批量缩略图增强 ---------------- */
  function enhanceStrip(want, done) {
    var strip = document.getElementById('imgThumbStrip');
    if (!strip) return;
    var ids = Array.isArray(want) ? want : (want ? [want] : []);
    var cells = strip.querySelectorAll('.img-thumb');
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var id = ids[i];
      var job = (done && typeof done.get === 'function' && id !== undefined) ? done.get(id) : null;
      if (job && job.status === 'complete') {
        cell.__pv3Job = job;
        if (job.id) cell.setAttribute('data-pv3-job', String(job.id));
      } else {
        cell.__pv3Job = null;
      }
    }
    updateActiveThumb();
    refreshBar();
  }

  function rememberJob(job) {
    if (!job || !job.id) return;
    currentJob = job;
    window.__pv3CurrentJob = job;
    currentMeta = metaFromJob(job);
    refreshBar();
    updateActiveThumb();
    resolveMeta(job).then(function (meta) {
      if (currentJob === job || (currentJob && currentJob.id === job.id)) {
        currentMeta = meta || metaFromJob(job) || null;
        refreshBar();
      }
    }).catch(function () {});
  }

  function bindStrip() {
    var strip = document.getElementById('imgThumbStrip');
    if (!strip || strip.__pv3Bound) return;
    strip.__pv3Bound = true;
    // 捕获阶段统一接管：只调用一次 window.showImage(current wrapper)，
    // 并阻止原函数绑在缩略图上的 click 监听再次触发（避免重复绑定/重复请求）。
    strip.addEventListener('click', function (e) {
      var cell = e.target && e.target.closest ? e.target.closest('.img-thumb') : null;
      if (!cell || !strip.contains(cell)) return;
      var job = cell.__pv3Job;
      if (!job) return; // 失败缩略图不切换
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      // 先同步当前图片状态与高亮，避免网络稍慢时视觉反馈滞后
      rememberJob(job);
      if (typeof window.showImage === 'function') {
        try {
          var p = window.showImage(job);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (err) {}
      }
    }, true);
  }

  /* ---------------- 当前 job 跟踪：包装 showImage ---------------- */
  var origShowImage = window.showImage;
  var showSeq = 0;
  if (typeof origShowImage === 'function' && !origShowImage.__pv3Wrapped) {
    var wrappedShowImage = async function (job) {
      var seq = ++showSeq;
      var result = await origShowImage.apply(this, arguments);
      try {
        if (job && job.id && seq === showSeq) rememberJob(job);
      } catch (e) {}
      return result;
    };
    wrappedShowImage.__pv3Wrapped = true;
    wrappedShowImage.__pv3Orig = origShowImage;
    window.showImage = wrappedShowImage;
  }

  /* ---------------- 包装 renderThumbStrip ---------------- */
  var origRenderThumbStrip = window.renderThumbStrip;
  if (typeof origRenderThumbStrip === 'function' && !origRenderThumbStrip.__pv3Wrapped) {
    var wrappedRenderThumbStrip = function (want, done) {
      var ret = origRenderThumbStrip.apply(this, arguments);
      try { enhanceStrip(want, done); } catch (e) {}
      return ret;
    };
    wrappedRenderThumbStrip.__pv3Wrapped = true;
    wrappedRenderThumbStrip.__pv3Orig = origRenderThumbStrip;
    window.renderThumbStrip = wrappedRenderThumbStrip;
  }

  /* ---------------- 各按钮动作 ---------------- */
  async function runBusy(btn, fn) {
    if (running || (btn && btn.dataset && btn.dataset.pv3Busy === '1')) return;
    running = true;
    if (btn) {
      btn.dataset.pv3Busy = '1';
      btn.classList.add('busy');
      btn.setAttribute('aria-busy', 'true');
    }
    refreshBar();
    try {
      await fn();
    } catch (err) {
      var msg = (err && err.message) ? err.message : String(err || '操作失败');
      toast(msg);
    } finally {
      running = false;
      if (btn) {
        btn.dataset.pv3Busy = '';
        btn.classList.remove('busy');
        btn.removeAttribute('aria-busy');
      }
      refreshBar();
    }
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(text); return; } catch (e) {}
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    var ok = false;
    try { ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    try { ta.remove(); } catch (e) {}
    if (!ok) throw new Error('复制失败，请手动选中提示词复制');
  }

  function waitImgReady(img) {
    return new Promise(function (resolve) {
      if (img && img.complete && img.naturalWidth > 0) return resolve();
      var settled = false;
      function fin() {
        if (settled) return;
        settled = true;
        resolve();
      }
      if (img && typeof img.addEventListener === 'function') {
        img.addEventListener('load', fin, { once: true });
        img.addEventListener('error', fin, { once: true });
      }
      setTimeout(fin, 4000);
    });
  }

  async function imageToPngBlob(img) {
    try {
      await waitImgReady(img);
      var w = img.naturalWidth, h = img.naturalHeight;
      if (w && h) {
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          var blob = await new Promise(function (resolve) {
            try { canvas.toBlob(resolve, 'image/png'); } catch (e) { resolve(null); }
          });
          if (blob) return blob;
        }
      }
    } catch (e) {}
    // 兜底：原图本身就是 PNG 时直接使用原文件
    try {
      var src = img.currentSrc || img.getAttribute('src') || '';
      var r = await fetch(src, { credentials: 'same-origin' });
      if (r.ok) {
        var b = await r.blob();
        if (b && b.type === 'image/png') return b;
      }
    } catch (e) {}
    return null;
  }

  async function copyPromptAction() {
    var meta = currentMeta || (currentJob ? metaFromJob(currentJob) : null);
    if (!meta || !meta.imgPrompt) {
      try { meta = await resolveMetaForCurrent(); } catch (e) {}
    }
    var text = '';
    if (meta && typeof meta.imgPrompt === 'string' && meta.imgPrompt.trim()) text = meta.imgPrompt;
    else if (currentJob && typeof currentJob.prompt === 'string' && currentJob.prompt.trim()) text = currentJob.prompt;
    else {
      var el = document.getElementById('imgPrompt');
      text = el ? String(el.value || '') : '';
    }
    if (!String(text || '').trim()) throw new Error('当前没有可复制的提示词');
    await copyText(String(text));
    toast('已复制提示词');
  }

  async function copyImageAction() {
    var img = getPreviewImg();
    if (!img) throw new Error('当前没有可复制的预览图');
    var clip = navigator.clipboard;
    var CI = window.ClipboardItem || (typeof ClipboardItem !== 'undefined' ? ClipboardItem : null);
    if (!clip || typeof clip.write !== 'function' || !CI) {
      throw new Error('当前浏览器不支持复制图片到剪贴板，请右键图片另存为');
    }
    var blob = await imageToPngBlob(img);
    if (!blob) throw new Error('图片转换 PNG 失败，请右键图片另存为');
    try {
      await clip.write([new CI({ 'image/png': blob })]);
    } catch (err) {
      throw new Error('复制图片失败：' + ((err && err.message) || '浏览器不允许写入剪贴板') + '（可右键图片另存为）');
    }
    toast('已复制图片（PNG）');
  }

  function applyMetaToForm(meta) {
    if (!meta || typeof meta !== 'object') return 0;
    var changed = 0;
    function has(k) { return hasOwn.call(meta, k) && meta[k] !== undefined && meta[k] !== null; }
    function setField(id, val, opts) {
      var el = document.getElementById(id);
      if (!el || val === undefined || val === null) return false;
      var v = String(val);
      opts = opts || {};
      if (opts.nonEmpty && v.trim() === '') return false;
      if (el.tagName === 'SELECT') {
        var exists = false;
        for (var i = 0; i < el.options.length; i++) {
          if (el.options[i].value === v) { exists = true; break; }
        }
        if (!exists) return false;
      }
      el.value = v;
      // 宽高只在 quietInput 时派发 change：避免 #imgW/#imgH 的 input 监听抢先强行打开“自定义尺寸”
      fire(el, opts.quietInput ? ['change'] : ['input', 'change']);
      return true;
    }
    function setCheck(id, val) {
      var el = document.getElementById(id);
      if (!el || val === undefined || val === null || val === '') return false;
      el.checked = (val === true || val === 'true' || val === 1 || val === '1' || val === 'on' || val === 'checked');
      fire(el, ['input', 'change']);
      return true;
    }

    // 1) 提示词 / 负向提示词
    if (setField('imgPrompt', meta.imgPrompt, { nonEmpty: true })) changed++;
    if (has('imgNeg') && setField('imgNeg', meta.imgNeg)) changed++;

    // 2) 模型路径（侧车带的活动 checkpoint，避免复用时模型错位）
    if (setField('imgCheckpointPath', meta.imgCheckpointPath, { nonEmpty: true })) {
      changed++;
      try { if (typeof window.studioRefreshPathViews === 'function') window.studioRefreshPathViews(); } catch (e) {}
    }

    // 3) 方向 / 百万像素（先设，change 监听会同步 imgOrient / imgMp 变量）
    if (has('imgOrientSel') && setField('imgOrientSel', meta.imgOrientSel)) changed++;
    if (has('imgMpSel') && setField('imgMpSel', meta.imgMpSel)) changed++;

    // 4) 自定义宽高（quietInput → 只派发 change 自动保存）
    var wOk = has('imgW') && setField('imgW', meta.imgW, { nonEmpty: true, quietInput: true });
    if (wOk) changed++;
    var hOk = has('imgH') && setField('imgH', meta.imgH, { nonEmpty: true, quietInput: true });
    if (hOk) changed++;

    // 5) 采样参数
    if (has('imgSteps') && setField('imgSteps', meta.imgSteps, { nonEmpty: true })) changed++;
    if (has('imgCfg') && setField('imgCfg', meta.imgCfg, { nonEmpty: true })) changed++;
    if (has('imgSched') && setField('imgSched', meta.imgSched, { nonEmpty: true })) changed++;
    if (has('imgSeed') && setField('imgSeed', meta.imgSeed, { nonEmpty: true })) changed++;

    // 6) 生成模式 / 透明开关
    if (has('imgMode') && setField('imgMode', meta.imgMode, { nonEmpty: true })) changed++;
    if (has('imgTransparent') && setCheck('imgTransparent', meta.imgTransparent)) changed++;

    // 7) 自定义尺寸开关放最后：保证 imgCustom 与宽高联动结果与侧车一致
    var customOk = has('imgCustomOn') && String(meta.imgCustomOn) !== '' && setCheck('imgCustomOn', meta.imgCustomOn);
    if (customOk) changed++;
    else if (wOk || hOk) {
      // 侧车缺 imgCustomOn：用现有 input 监听按宽高自动打开自定义尺寸，避免“填了宽高但没生效”
      var wEl = document.getElementById('imgW');
      if (wEl) fire(wEl, ['input']);
    }

    try { if (typeof window.syncSizeUi === 'function') window.syncSizeUi(); } catch (e) {}
    try { if (typeof window.recalc === 'function') window.recalc(); } catch (e) {}
    try { if (typeof window.studioRefreshPathViews === 'function') window.studioRefreshPathViews(); } catch (e) {}
    return changed;
  }

  async function reuseParamsAction() {
    if (!currentJob && !currentMeta) throw new Error('还没有可复用的预览图');
    var meta = await resolveMetaForCurrent();
    if (!meta || typeof meta !== 'object') throw new Error('没找到这张图的参数记录（侧车 JSON），无法复用');
    var n = applyMetaToForm(meta);
    if (!n) throw new Error('这张图的参数记录里没有可回填的字段');
    toast('已复用参数（未切模式）');
  }

  async function useAsReferenceAction(mode, modeLabel) {
    var img = getPreviewImg();
    if (!img) throw new Error('当前没有可用的预览图');
    if (typeof window.__switchImgMode !== 'function') throw new Error('无法切换模式（缺少 __switchImgMode）');
    if (typeof window.uploadImgRefFile !== 'function') throw new Error('无法添加参考图（缺少 uploadImgRefFile）');

    // 始终走 __switchImgMode（同模式时它自身会立即 resolve），切完后等配置加载/网格刷新落定
    await window.__switchImgMode(mode);
    await new Promise(function (r) { setTimeout(r, 0); });
    if (refCount() >= 10) throw new Error('参考图已满 10 张，请先删掉一张再试');

    var src = img.currentSrc || img.getAttribute('src') || '';
    if (!src) throw new Error('当前预览图加载失败，无法加入参考图');
    var blob;
    try {
      var r = await fetch(src, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      blob = await r.blob();
    } catch (e) {
      throw new Error('读取当前图片失败：' + ((e && e.message) || '无法获取图片'));
    }
    if (!blob || !blob.size) throw new Error('当前图片为空，无法加入参考图');

    var type = blob.type || 'image/png';
    var ext = 'png';
    if (/jpe?g/i.test(type)) ext = 'jpg';
    else if (/webp/i.test(type)) ext = 'webp';
    var stem = (currentJob && currentJob.dest) ? sanitizeName(stemOf(baseName(currentJob.dest))) : sanitizeName('preview-' + Date.now());
    var name = stem + '.' + ext;
    var file;
    try {
      file = new File([blob], name, { type: type });
    } catch (e) {
      file = blob;
      try { Object.defineProperty(file, 'name', { value: name, configurable: true }); } catch (e2) {}
    }

    var before = refCount();
    await window.uploadImgRefFile(file, -1);
    if (refCount() > before) toast('已把当前图加入「' + modeLabel + '」参考素材');
  }

  var HANDLERS = {
    'copy-prompt': function (btn) { return runBusy(btn, copyPromptAction); },
    'copy-image': function (btn) { return runBusy(btn, copyImageAction); },
    'reuse-params': function (btn) { return runBusy(btn, reuseParamsAction); },
    'use-ref': function (btn) { return runBusy(btn, function () { return useAsReferenceAction('i2i', '图生图'); }); },
    'use-edit': function (btn) { return runBusy(btn, function () { return useAsReferenceAction('edit', '图像编辑'); }); }
  };

  function bindBar() {
    var bar = document.getElementById('pv3-actions');
    if (!bar || bar.__pv3Bound) return;
    bar.__pv3Bound = true;
    bar.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-pv3]') : null;
      if (!btn || !bar.contains(btn) || btn.disabled) return;
      e.preventDefault();
      var act = btn.getAttribute('data-pv3');
      var fn = HANDLERS[act];
      if (typeof fn === 'function') fn(btn);
    });
  }

  function observeMock() {
    var mock = document.getElementById('imgMock');
    if (!mock || typeof MutationObserver !== 'function' || mock.__pv3Observed) return;
    mock.__pv3Observed = true;
    var mo = new MutationObserver(function () {
      refreshBar();
      updateActiveThumb();
    });
    mo.observe(mock, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  }

  /* ---------------- 初始化 ---------------- */
  function initDom() {
    try { injectStyle(); } catch (e) {}
    try { mountBar(); } catch (e) {}
    try { bindBar(); } catch (e) {}
    try { bindStrip(); } catch (e) {}
    try { observeMock(); } catch (e) {}
    refreshBar();
    updateActiveThumb();
  }

  window.__pv3CurrentJob = window.__pv3CurrentJob || null;

  if (!document.getElementById('imgMock') && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDom, { once: true });
  } else {
    initDom();
  }

  var apiOut = (window.PreviewActions && typeof window.PreviewActions === 'object') ? window.PreviewActions : {};
  apiOut.__pv3Batch3 = true;
  apiOut.refresh = refreshBar;
  apiOut.updateActiveThumb = updateActiveThumb;
  apiOut.getCurrentJob = function () { return currentJob; };
  apiOut.getCurrentMeta = function () { return currentMeta; };
  apiOut.resolveMeta = resolveMeta;
  window.PreviewActions = apiOut;
})();

/* ===== PREVIEW_MERGE_END ===== */