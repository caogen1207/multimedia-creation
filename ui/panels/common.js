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
const dur = $('#durRange');
const ORIENT_RATIO = { landscape: 16/9, square: 1, portrait: 9/16, r43: 4/3, r34: 3/4, r23: 2/3, r32: 3/2 };

let imgOrient = 'square';
let imgMp = 1;
let imgCustom = false;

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

const customOn = $('#imgCustomOn');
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
let vidPromptMode = 'struct';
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
const IMG_MODE_META = {
  t2i  : {label:'提示词', drop:null, prev:false},
  i2i  : {label:'变换描述', drop:'参考图 1 张 · 变体保留构图，变化幅度可调', prev:false},
  edit : {label:'编辑指令', drop:'原图 1 张按指令修改；多张参考用 &lt;image1&gt; 指向', prev:true},
  multi: {label:'提示词', drop:'2–10 张 · 提示词里用 &lt;image1&gt;–&lt;image10&gt; 指向，本机与远程均可', prev:true}
};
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
const IMG_MODEL_PRESETS = {
  'turbo-t2i':     { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors', steps:8,  cfg:1,   sched:'linear', seg:'t2i',  gen:'turbo' },
  'turbo-edit':    { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors', steps:9,  cfg:1,   sched:'linear', seg:'edit', gen:'turbo' },
  'nonturbo-edit': { ck:'D:/AI/ComfyUI-aki-v3/ComfyUI/models/diffusion_models/qwen_image_2.1_int8_convrot.safetensors',      steps:20, cfg:2.5, sched:'linear', seg:'edit', gen:'quality' }
};
const IMG_MODE_VARS = {
  t2i:{refList:[],cnId:null,cnName:''}, i2i:{refList:[],cnId:null,cnName:''},
  edit:{refList:[],cnId:null,cnName:''}, multi:{refList:[],cnId:null,cnName:''}
};
function _imgVarMode(){ return ($('#imgModes .seg.active')?.dataset.mode)||'t2i'; }
function _imgVarStore(){ const m=_imgVarMode(); if(!IMG_MODE_VARS[m]) IMG_MODE_VARS[m]={refList:[],cnId:null,cnName:''}; return IMG_MODE_VARS[m]; }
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
let __toastTimer = null;
function showToast(msg){
  let el = document.getElementById('studioToast');
  if(!el){ el = document.createElement('div'); el.id = 'studioToast'; el.className = 'studio-toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(__toastTimer);
  __toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

function randomSeed(){
  return Math.floor(Math.random()*2147483647);
}
function recalcTimeline(){
  const shots = [...$('#tlTrack').querySelectorAll('.tl-shot')];
  const total = shots.reduce((a,el) => a + parseInt(el.querySelector('.dur').textContent), 0);
  $('#tlTotal').textContent = `共 ${shots.length} 镜 · 总时长 ${total}s`;
}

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

window.__stopFns = {};
function armStop(btn, fn, label){ if(!btn) return; btn.dataset.origLabel = label || btn.dataset.origLabel || btn.textContent; btn.dataset.stop='1'; btn.disabled=false; btn.textContent='停止'; btn.style.background='#c62828'; btn.style.color='#fff'; if(fn) window.__stopFns[btn.id]=fn; }
function disarmStop(btn){ if(!btn) return; btn.dataset.stop=''; if(btn.dataset.origLabel) btn.textContent=btn.dataset.origLabel; btn.style.background=''; btn.style.color=''; delete window.__stopFns[btn.id]; }
function stopClick(btn, fallback){ if(!btn) return; if(btn.dataset.stop==='1' && typeof window.__stopFns[btn.id]==='function'){ try{ window.__stopFns[btn.id](); }catch(e){} } else if(typeof fallback==='function') fallback(); }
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

const API = '/api/qwen-studio/';

async function api(path, options){
  const r = await fetch(API + path, Object.assign({ credentials: 'same-origin' }, options || {}));
  let data = null;
  try { data = await r.json(); } catch { /* 非 JSON 响应 */ }
  if (!r.ok) throw new Error((data && data.error) || ('HTTP ' + r.status));
  return data;
}

async function refreshStatus(){
  const pill = document.querySelector('.pill');
  try {
    const d = await api('studio-probe');
    if (pill) pill.innerHTML = '<i class="dot ok"></i>' + (d.engine === 'tela' ? 'tela 就绪' : d.engine);
  } catch (e) {
    if (pill) pill.innerHTML = '<i class="dot"></i>后端未连接';
  }
}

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

let imgPoll = null;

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

const MUS_API = 'http://127.0.0.1:19491/';
let musPoll = null;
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
/* ===== preview_batch2_meta.js ===== */
/* ===== preview_batch3_actions.js ===== */
/* ===== PREVIEW_MERGE_END ===== */