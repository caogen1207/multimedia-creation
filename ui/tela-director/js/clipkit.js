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
    '.pf-tabs .ovf-btn{flex:none}',
    // 5 大分类按钮默认宽度全部可见零收纳（预算紧凑：内边距/间距收紧，窄窗仍由 OverflowBar ▾ 收纳）
    '.pf-tabs{gap:2px;padding:3px 4px}',
    '.pf-tab{padding:1px 4px 2px;gap:2px}',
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

  /* ================= 右上角参数面板：视频素材默认 = 5 大分类 + 左侧竖向子菜单 =================
     旧 #scriptTabs 五页签已删除；视频片段（含空视频占位符）直接进此两级结构；
     音频/字幕/时间轴属性旧面保留兼容；标签库只在「AI生成→提示词」页显示。 */
  let face = '', curClip = null, curAud = null, curSub = null;

  function showFace(f){
    if(window.PaneWins) PaneWins.tagsVisible(f === 'video' && videoGroup === 'gen' && videoTab === 'prompt'); // 标签库仅「AI生成→提示词」页存在，切走即收起（#panelTags 同级窗保留）
    if(f === 'script') f = 'video'; // 兼容旧调用：旧「脚本面」语义归并到默认视频菜单
    curClip = f === 'video' ? (selectedClip() || curClip) : curClip;
    face = f; renderFace();
    const pf = $id('paramFace'); if(pf) pf.hidden = false;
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

  /* ================= 参数面板两级结构：顶 5 大按钮 + 左竖子菜单 + 内容区 =================
     内容渲染函数尽量原样复用（genParams 落盘、滑杆↔数字联动、标签库仅提示词页存在、⏎/复位等）。 */
  const VIDEO_GROUPS = [
    ['gen', 'AI生成', '✦', [['prompt', '提示词', '✎'], ['sample', '采样', '⚙'], ['engine', '引擎', '▣'], ['model', '模型', '◈']]],
    ['edit', '视频编辑', '✂', [['pic', '画面', '▤'], ['audio', '音频', '♪'], ['speed', '变速', '⏩'], ['anim', '动画', '✨'], ['adjust', '调整', '◐']]],
    ['replace', '人物替换', '👤', []],
    ['upscale', '超分', '⬆', []],
['ai', 'AI导演', '✧', []], // 需求⑥：图标与「AI导演」文字不重复（原 'AI' 拼出「AIAI导演」）
  ];
  const VIDEO_TABS = [['prompt', '提示词'], ['sample', '采样'], ['engine', '引擎'], ['model', '模型'], ['ai', 'AI导演'], ['pic', '画面'], ['audio', '音频'], ['speed', '变速'], ['anim', '动画'], ['adjust', '调整']];
  let videoGroup = 'gen', videoTab = 'prompt';
  function groupOfTab(k){ return VIDEO_GROUPS.find(g => g[3].some(t => t[0] === k)); }
  function openVideoGroup(gk){
    const grp = VIDEO_GROUPS.find(g => g[0] === gk) || VIDEO_GROUPS[0];
    videoGroup = grp[0];
    videoTab = grp[3].length ? grp[3][0][0] : (grp[0] === 'ai' ? 'ai' : '');
    if(window.PaneWins) PaneWins.tagsVisible(face === 'video' && videoGroup === 'gen' && videoTab === 'prompt');
    renderFace();
  }
  function videoFace(c){
    // 视频素材（含空视频占位符/未生成内容）都进这套默认菜单；无 c 时仍显示五按钮+空内容区
    const grp = VIDEO_GROUPS.find(g => g[0] === videoGroup) || VIDEO_GROUPS[0];
    let head = '<div class="pf-tabs" id="pfGroups">';
    VIDEO_GROUPS.forEach(([k, lb, ic]) => { head += '<button type="button" class="pf-tab' + (videoGroup === k ? ' on' : '') + '" data-pgroup="' + k + '"><span class="gi">' + ic + '</span>' + lb + '</button>'; });
    head += '</div><div class="pf-tabbody">';
    if(grp[3].length){
      head += '<div class="pf-side" data-pgroup-side="' + grp[0] + '">';
      grp[3].forEach(([k, lb, ic]) => { head += '<button type="button" class="pf-sub' + (videoTab === k ? ' on' : '') + '" data-vtab="' + k + '"><span class="si">' + ic + '</span>' + lb + '</button>'; });
      head += '</div>';
    }
    head += '<div class="pf-main">';
    // 无选中片段时仍保持提示词页的 #scriptBox 大文本框与标签库联动（#scriptBox 不因换面/清选丢失）
    if(!c){
      if(videoTab === 'prompt') head += '<div class="pf-prompt-wrap" data-prompt-wrap="1"></div>';
      else head += '<div class="pf-note">先在时间轴上点选一个视频片段。</div>';
      head += '</div></div>'; return head;
    }
    const g = (window.ensureGenParams ? window.ensureGenParams(c) : (c.genParams = c.genParams || {}));
    let out = head;
    if(videoTab === 'prompt'){
      // 「提示词」页 = 原「提示词」窗界面搬进来：占位由 bindFace 同步把 #scriptBox 节点搬入/重建并接好片段 genParams.prompt
      out += '<div class="pf-prompt-wrap" data-prompt-wrap="1"></div>';
      out += '<div class="pf-note">下方「标签库」点标签直接追加进本提示词；切到其它菜单标签库自动收起。</div>';
    } else if(videoTab === 'sample'){
      const ver = (g.engine && g.engine.version) || 'tela 0.7';
      const is07 = ver.indexOf('0.7') >= 0;
      const res = g.res || 'turbo480';
      const isQuality = /quality/i.test(res) || /quality/i.test((g.model && g.model.modelPath) || '');
      const samplers = is07 ? ['lcm', 'euler', 'euler_a', 'ddim', 'dpm++'] : ['lcm', 'euler', 'ddim'];
      out += row('引擎版本', '<span class="val-txt">' + esc(ver) + '</span><button type="button" class="btn" data-act="goto-engine">去引擎页切换</button>');
      out += row('采样器', '<select data-act="gsampler">' + samplers.map(s => '<option' + ((g.sampler || 'lcm') === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>');
      out += row('步数', '<input type="number" data-act="gsteps" min="1" max="100" step="1" value="' + (g.steps != null ? g.steps : (is07 ? 6 : 20)) + '">');
      out += row('CFG', '<input type="number" data-act="gcfg" min="0" max="30" step="0.5" value="' + (g.cfg != null ? g.cfg : 1) + '">');
      out += row('分辨率档', '<select data-act="gres">' + (is07 ? ['turbo480', 'turbo768', 'quality480', 'quality768'] : ['turbo480', 'quality480']).map(s => '<option' + (res === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>');
      out += row('时长档', '<input type="number" data-act="gdur" min="1" max="15" step="1" value="' + (g.durRange != null ? g.durRange : 5) + '"><span style="color:var(--dim);font-size:11px">秒</span>');
      if(is07){
        out += row('shiftVideo', '<input type="number" data-act="gshv" min="0" max="30" step="0.5" value="' + (g.shiftVideo != null ? g.shiftVideo : 12) + '">');
        out += row('shiftAudio', '<input type="number" data-act="gsha" min="0" max="30" step="0.5" value="' + (g.shiftAudio != null ? g.shiftAudio : 3) + '">');
        if(isQuality) out += row('二采加速 LoRA', '<input type="checkbox" data-act="gq2"' + (g.quality2 !== false ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">quality 档专用</span>');
      } else {
        out += row('CRF', '<input type="number" data-act="gcrf" min="0" max="51" step="1" value="' + (g.crf != null ? g.crf : 16) + '">');
        out += row('文本缓存', '<select data-act="gtcache"><option>开 · 复用缓存（快）</option><option>关</option></select>');
      }
      out += '<div class="pf-row" style="flex-direction:column;align-items:stretch"><label>负面词</label><textarea data-act="gneg" rows="3" style="width:100%;font-size:12px">' + esc(g.neg || '') + '</textarea></div>'
        + '<div class="pf-note">字段随「引擎」页的版本与「模型」档位自动切换：' + esc(ver) + ' · ' + esc(res) + '（' + (isQuality ? 'quality 高质量档' : 'turbo 快速档') + '）；默认值对齐 config/视频.json。字段真实写入片段 genParams。</div>';
    } else if(videoTab === 'engine'){
      const e = g.engine || (g.engine = {});
      out += row('引擎 exe', '<input type="text" data-act="gexe" value="' + esc(e.exePath || '') + '" placeholder="tela 引擎可执行文件路径"><button type="button" class="btn" data-act="browse-exe">浏览…</button>');
      out += row('引擎版本', '<select data-act="gver">' + ['tela 0.7', 'tela 0.6（旧）'].map(v => '<option' + ((e.version || 'tela 0.7') === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>');
      out += '<div class="pf-note">引擎详细配置后续扩展；「浏览…」走插件后端列目录（file:// 打开时请手动粘贴路径）。</div>';
    } else if(videoTab === 'model'){
      const m = g.model || (g.model = {});
      out += row('模型文件', '<input type="text" data-act="gmodel" value="' + esc(m.modelPath || '') + '" placeholder="*.safetensors / *.gguf"><button type="button" class="btn" data-act="browse-model">浏览…</button>');
      out += row('python', '<input type="text" data-act="gpython" value="' + esc(m.pythonPath || '') + '"><button type="button" class="btn" data-act="browse-python">浏览…</button>');
      out += row('VAE', '<input type="text" data-act="gvae" value="' + esc(m.vaePath || '') + '"><button type="button" class="btn" data-act="browse-vae">浏览…</button>');
      out += '<div class="pf-row" style="flex-direction:column;align-items:stretch"><label>Lora（多行）</label><div id="lobeList"></div>'
        + '<button type="button" class="btn" data-act="lobe-add">＋ 添加 Lora</button>'
        + '<div class="pf-note lobe-note">每行 Lora = 路径框 · 「…」浏览 · 强度(0~2) · 启用开关 · ✕删除，按片段存进 genParams.lobes（改名/切段/重开页都在）；真正加载 Lora 出片需模型后端读取这些参数。</div></div>'
        + '<div class="pf-note">每行 Lora = 路径 + 强度 + 开关，真实存片段 genParams.lobes[]，随快照保存。</div>';
    } else if(videoTab === 'ai'){
      out += '<div class="ai-dir-wrap">'
        + '<div class="ai-dir-hd"><b>AI 导演 · harness agent</b><span class="ai-dir-state" id="aiDirState">通道未接通</span></div>'
        + '<div class="ai-dir-log" id="aiDirLog"><div class="ai-dir-sys">harness 会话通道尚未对导演台网页开放：当前不做假回复。后续接通后，可在下方直接与 agent 对话，并让 AI 修改整个参数面板设置（受控接口 window.TelaAIDirector.applyParams 已预留）。</div></div>'
        + '<div class="ai-dir-bar"><input type="text" id="aiDirInput" placeholder="输入消息（通道接通后发送）…"><button type="button" class="btn" id="aiDirSend" disabled>发送</button></div>'
        + '<div class="pf-note">通道说明：DSH 网页需要鉴权会话，导演台 iframe 内未拿到 agent 对话入口；本页仅保留完整 UI 与受控参数接口，不做假 AI 回复。</div>'
        + '</div>';
    } else if(videoTab === 'pic'){
      const p = g.pic || (g.pic = {});
      const rng = (act, label, key, min, max, step, unit) => row(label,
        '<input type="range" data-act="' + act + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (p[key] != null ? p[key] : (key === 'scale' ? 100 : 0)) + '">'
        + '<span class="val-txt" data-val="' + act + '">' + (p[key] != null ? p[key] : (key === 'scale' ? 100 : 0)) + (unit || '') + '</span>');
      out += row('文件名', '<input type="text" data-act="clipname" value="' + esc(c.name || ('段' + (S.clips.indexOf(c) + 1))) + '">');
      out += row('时长', '<input type="number" data-act="clipdur" min="1" max="600" step="0.5" value="' + c.dur + '"><span style="color:var(--dim);font-size:11px">秒</span>');
      out += row('画布', '<select data-act="clipcanvas"><option>0.5 MP · 16:9 (960 x 544)</option><option>1 MP · 16:9 (1280 x 720)</option><option>2 MP · 16:9 (1920 x 1088)</option></select>');
      out += row('接帧', '<select data-act="clipjoin"><option value="39">◆ 39 帧</option><option value="24">◆ 24 帧</option><option value="0">◆ 0 帧</option></select>', 'join');
      out += row('种子', '<span class="val-txt">' + S.seed + '（全局 · 二采锁定）</span>');
      out += rng('gpscale', '缩放', 'scale', 20, 300, 1, '%');
      out += row('等比缩放', '<input type="checkbox" data-act="gpratio"' + (p.keepRatio !== false ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">勾选 = 等比（宽高一起放大不变形）；取消 = 只横向拉伸填满</span>');
      out += row('背景填充', '<select data-act="gpbg"><option value="blur"' + ((p.bgFill || 'blur') === 'blur' ? ' selected' : '') + '>模糊铺底（图片真实模糊）</option><option value="dark"' + (p.bgFill === 'dark' ? ' selected' : '') + '>深色留边</option><option value="white"' + (p.bgFill === 'white' ? ' selected' : '') + '>白色留边</option><option value="stretch"' + (p.bgFill === 'stretch' ? ' selected' : '') + '>拉伸铺满</option></select>');
      out += row('蒙版', '<select data-act="gpmask"><option value="none"' + ((p.mask || 'none') === 'none' ? ' selected' : '') + '>无</option><option value="rect"' + (p.mask === 'rect' ? ' selected' : '') + '>矩形</option><option value="round"' + (p.mask === 'round' ? ' selected' : '') + '>圆角</option><option value="ellipse"' + (p.mask === 'ellipse' ? ' selected' : '') + '>椭圆</option><option value="fade"' + (p.mask === 'fade' ? ' selected' : '') + '>柔和渐隐</option></select>');
      out += rng('gpbeauty', '美颜', 'beauty', 0, 100, 1, '%');
      out += rng('gpbody', '美体', 'body', 0, 100, 1, '%');
      out += row('导出本段', '<button type="button" class="btn" data-act="export">⤓ 导出</button>');
      out += '<div class="pf-note">画面参数按片段存 genParams.pic（随快照保存）。缩放/等比/蒙版/美颜/背景色在缩略图与监视器预览实时生效（改完参数若蓝线不在本段，蓝线会自动移到本段起点，监视器立刻可见效果）。「模糊铺底」对图片素材用自身画面做真模糊，视频片段暂无静帧底时退回暗色渐变底（如实说明）。美颜≈柔化+提亮近似；美体为纵向轻微比例近似，AI 重绘级需后端。</div>';
    } else if(videoTab === 'audio'){
      const a = g.audio || (g.audio = {});
      const rng = (act, label, key, min, max, step, unit) => row(label,
        '<input type="range" data-act="' + act + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (a[key] != null ? a[key] : 0) + '">'
        + '<span class="val-txt" data-val="' + act + '">' + (a[key] != null ? a[key] : 0) + (unit || '') + '</span>');
      out += row('音量', '<input type="number" data-act="gavol" min="0" max="200" step="5" value="' + (a.vol != null ? a.vol : 100) + '"><span style="color:var(--dim);font-size:11px">%</span>');
      out += row('淡入时长', '<input type="number" data-act="gafi" min="0" max="10" step="0.1" value="' + (a.fi != null ? a.fi : 0) + '"><span style="color:var(--dim);font-size:11px">秒</span>');
      out += row('淡出时长', '<input type="number" data-act="gafo" min="0" max="10" step="0.1" value="' + (a.fo != null ? a.fo : 0) + '"><span style="color:var(--dim);font-size:11px">秒</span>');
      out += row('响度统一', '<input type="checkbox" data-act="galoud"' + (a.loudness ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">统一到目标响度（需后端）</span>');
      out += row('声道配置', '<select data-act="gach"><option' + ((a.channels || '立体声') === '立体声' ? ' selected' : '') + '>立体声</option><option' + (a.channels === '单声道' ? ' selected' : '') + '>单声道</option></select>');
      out += row('声道分离', '<input type="checkbox" data-act="gasep"' + (a.sep ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">人声/伴奏分离（需后端）</span>');
      out += row('人声美化', '<input type="checkbox" data-act="gavb"' + (a.voiceBeauty ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">需后端音频处理</span>');
      out += rng('gapitch', '变调', 'pitch', -12, 12, 1, ' 半音');
      out += rng('gapan', '立体声平衡', 'pan', -100, 100, 5, '%');
      out += row('生成声音', '<input type="checkbox" data-act="gasound"' + (g.sound !== false ? ' checked' : '') + '><span style="color:var(--dim);font-size:11px">不勾选 = 不生成声音（胶囊显示🔇）</span>');
      out += '<div class="pf-note">音量 = 预览音量；淡入/淡出 = 播放头在本段内位置做增益包络；立体声平衡走 WebAudio 声道 pan（第一次设平衡且已点 ▶ 播放后接入，浏览器自动播放策略要求先有点击手势，故未点播放前预览保持静音）。响度统一/声道分离/人声美化/变调只存片段参数，真正音频重算需后端。</div>';
    } else if(videoTab === 'speed'){
      const sp = window.TelaFx ? window.TelaFx.clipSpeed(c) : (c.speed || 1);
      out += '<div class="pf-row"><label>升格倍率</label>' + ['1', '0.5', '0.25'].map(v => '<button type="button" class="btn' + (String(sp) === v ? ' primary' : '') + '" data-act="gspeed" data-v="' + v + '">' + v + '×</button>').join('') + '</div>';
      out += row('自定义倍率', '<input type="number" data-act="gspeedval" min="0.1" max="4" step="0.05" value="' + sp + '"><span style="color:var(--dim);font-size:11px">×（慢放&lt;1 / 快放&gt;1）</span>');
      out += '<div class="pf-note">= 时间轴「升格」的参数面：点顶行升格图标直接打开本页；改倍率即时重算时长/帧数并顺延后续段（非真实插帧）。</div>';
    } else if(videoTab === 'anim'){
      const t = c.transition || (c.transition = { type: 'none', dur: 0.5 });
      const TRS = [['none','无'],['fade','叠化'],['dip','淡入淡出'],['wipe_l','向左擦除'],['wipe_r','向右擦除'],['zoom_in','推进'],['zoom_out','拉远']];
      out += '<div class="pf-row"><label>过渡预设</label><div class="tr-presets">' + TRS.map(([k, lb]) => '<button type="button" class="btn' + (t.type === k ? ' primary' : '') + '" data-act="gtr" data-v="' + k + '">' + lb + '</button>').join('') + '</div></div>';
      out += row('时长', '<input type="number" data-act="gtrdur" min="0" max="5" step="0.1" value="' + (t.dur != null ? t.dur : 0.5) + '"><span style="color:var(--dim);font-size:11px">秒</span>');
      out += '<div class="pf-note">过渡作用于本段与前一段之间：时间轴上显示转场小标记，预览层真实呈现叠化/淡入淡出/擦除/推拉效果。</div>';
    } else if(videoTab === 'adjust'){
      const ad = g.adjust || (g.adjust = {});
      const rng = (act, label, key, min, max, step, unit) => row(label,
        '<input type="range" data-act="' + act + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (ad[key] != null ? ad[key] : (key.includes('hue') ? 0 : key === 'saturation' || key === 'brightness' || key === 'contrast' ? 100 : 0)) + '">'
        + '<span class="val-txt" data-val="' + act + '">' + (ad[key] != null ? ad[key] : (key.includes('hue') ? 0 : key === 'saturation' || key === 'brightness' || key === 'contrast' ? 100 : 0)) + (unit || '') + '</span>');
      out += '<div class="pf-hd" data-group="基础调色"><span>基础调色</span><span class="ck-arw">▸</span></div><div class="pf-body">';
      out += rng('gabright', '亮度', 'brightness', 0, 200, 1, '%') + rng('gacontrast', '对比度', 'contrast', 0, 200, 1, '%')
        + rng('gasat', '饱和度', 'saturation', 0, 200, 1, '%') + rng('gahue', '色相', 'hue', -180, 180, 1, '°')
        + rng('gatemp', '色温', 'temperature', -100, 100, 1, '');
      out += '</div>';
      out += '<div class="pf-hd" data-group="HSL"><span>HSL（分色相通道）</span><span class="ck-arw">▸</span></div><div class="pf-body">';
      const HUES = [['r','红'],['o','橙'],['y','黄'],['g','绿'],['c','青'],['b','蓝'],['p','紫'],['m','品红']];
      const hsl = ad.hsl || (ad.hsl = {});
      HUES.forEach(([k, lb]) => {
        const o = hsl[k] || (hsl[k] = { h: 0, s: 0, l: 0 });
        out += '<div class="pf-row"><label>' + lb + '</label>'
          + '<input type="number" data-hsl="' + k + ':h" min="-180" max="180" value="' + (o.h || 0) + '" title="色相偏移°" style="width:52px">'
          + '<input type="number" data-hsl="' + k + ':s" min="-100" max="100" value="' + (o.s || 0) + '" title="饱和度%" style="width:52px">'
          + '<input type="number" data-hsl="' + k + ':l" min="-100" max="100" value="' + (o.l || 0) + '" title="亮度%" style="width:52px">'
          + '<span style="color:var(--dim);font-size:10px">H/S/L</span></div>';
      });
      out += '</div>';
      out += '<div class="pf-hd" data-group="曲线"><span>亮度曲线</span><span class="ck-arw">▸</span></div><div class="pf-body">';
      out += '<canvas id="adCurveCv" width="240" height="110" style="width:100%;max-width:240px;background:#14141a;border:1px solid #2c2c36;border-radius:6px;cursor:crosshair" title="拖动曲线控制点调整亮度映射"></canvas>'
        + '<button type="button" class="btn" data-act="adcurve-reset">曲线重置</button>';
      out += '</div>';
      out += '<div class="pf-hd" data-group="色轮"><span>色轮（阴影 / 中间调 / 高光）</span><span class="ck-arw">▸</span></div><div class="pf-body">';
      [['shadows','阴影'],['mids','中间调'],['highlights','高光']].forEach(([k, lb]) => {
        /* G4 返修：色轮三色此前只有 data-wheel 属性、没有 data-act 也没有 wheel 类名（自动化按 [data-act]/[class*=wheel] 扫 = 0 命中，
           看起来像"不存在"）；同时补当前色值读数，用户能肉眼确认写回。 */
        const wv = (ad.wheels && ad.wheels[k]) ? ad.wheels[k] : '#808080';
        out += row(lb, '<input type="color" class="wheel-inp wheel-' + k + '" data-act="wheel-' + k + '" data-wheel="' + k + '" value="' + wv + '" title="' + lb + '色（灰 #808080 = 不动）">'
          + '<span class="val-txt wheel-val" data-act="wheel-val-' + k + '">' + wv + '</span>'
          + '<button type="button" class="rst wheel-reset" data-act="wheel-reset-' + k + '" data-wheel-reset="' + k + '" title="复位这色轮">↺</button>');
      });
      out += '</div>';
      out += '<div class="pf-hd" data-group="蒙版"><span>蒙版</span><span class="ck-arw">▸</span></div><div class="pf-body">';
      out += row('蒙版形状', '<select data-act="gamask"><option value="none"' + ((ad.mask || 'none') === 'none' ? ' selected' : '') + '>无</option><option value="rect"' + (ad.mask === 'rect' ? ' selected' : '') + '>矩形</option><option value="ellipse"' + (ad.mask === 'ellipse' ? ' selected' : '') + '>椭圆</option><option value="fade"' + (ad.mask === 'fade' ? ' selected' : '') + '>柔和渐隐</option></select>');
      out += rng('gafeather', '羽化', 'feather', 0, 100, 1, '%');
      out += '</div>';
      out += '<div class="pf-row"><label>预设色点</label></div><div class="toneDots">';
      TONES.forEach((t, i) => { out += '<i data-tone="' + i + '" style="background:' + t + '" title="色点 ' + (i + 1) + '"></i>'; });
      out += '<input type="color" data-act="clipcolor" title="自定义色" value="#4ec9b0"></div>';
      out += '<div class="pf-row"><label>已选色</label><span class="val-txt" data-act="tone-label">' + (c.tone != null ? String(c.tone) : '无') + '</span><button type="button" class="rst" data-reset="tone" title="去掉配色">↺</button></div>';
      out += '<div class="pf-note">调色/HSL/曲线/色轮/蒙版按片段存 genParams.adjust，缩略图与监视器预览用 CSS/Canvas 实时生效——其中色轮三色是"整体色调近似"（三色相对中性灰 #808080 的偏差合成 sepia+hue-rotate），真正的阴影/中间调/高光分频段影视级调色需后端渲染。</div>';
    }
    // 人物替换 / 超分：完全空白界面（连"即将上线"提示都不要）；AI导演：左竖菜单空但保留 harness 界面
    out += '</div></div>';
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
    const oldBar = pf.querySelector('#pfGroups');
    // 清 innerHTML 前先救出大文本框节点：必须按 id 从全文档取（若已先从 pf 摘出，pf.contains 为假会漏救，导致节点被 innerHTML 连坐销毁）
    const sb = $id('scriptBox');
    if(sb && sb.parentElement) sb.parentElement.removeChild(sb);
    const html = face === 'video' ? videoFace(selectedClip()) : face === 'audio' ? audioFace(curAud) : face === 'subs' ? subsFace(curSub) : propsFace();
    pf.innerHTML = html;
    bindFace(pf);
    if(window.OverflowBar){
      const bar = pf.querySelector('#pfGroups');
      if(bar){
        // clipkit 自洽管理 pfGroups 的 OverflowBar：每次 renderFace 重建 bar，需先拆旧 RO/drop 再挂新（不依赖 media.js 内部 API）
        const OB = window.OverflowBar;
        const i = OB.insts.findIndex(x => x.bar === oldBar);
        if(i >= 0){ const o = OB.insts[i]; try { o.ro.disconnect(); } catch(e){} try { o.drop.remove(); } catch(e){} OB.insts.splice(i, 1); }
        const inst = OB.setup(bar);
        if(inst && inst.adjust) inst.adjust(); // 新 bar 立即按预算收纳，不等 600ms 定时器（避免重渲染后瞬间溢出）
      }
    }
  }

  /* ---------- 参数面事件绑定（滑杆↔数值双向、组折叠、编辑落数据） ---------- */
  function bindFace(pf){
    // 同步搬入「提示词」页大文本框（#scriptBox 节点，保留 M2 快照 scriptText 与标签库联动）
    const promptText = (typeof S !== 'undefined' && typeof S.scriptText === 'string') ? S.scriptText : '';
    const wrap = pf.querySelector('[data-prompt-wrap]');
    let sb = $id('scriptBox');
    if(wrap && !sb){
      // 非提示词页渲染时 #scriptBox 已随 pf.innerHTML 销毁：重建并回填最新文案，保住原「提示词」窗界面与数据不丢
      sb = document.createElement('textarea');
      sb.id = 'scriptBox'; sb.className = 'script-box'; sb.spellcheck = false;
      sb.hidden = false; sb.style.display = '';
      wrap.appendChild(sb);
    }
    if(wrap && sb){
      if(sb.parentElement !== wrap) wrap.appendChild(sb);
      sb.hidden = false; sb.style.display = ''; // [hidden] 真隐藏曾压过内联 display:''，必须显式清属性
      if(!sb.value && promptText) sb.value = promptText; // 回填当前提示词（含 M2 镜像还原/用户编辑），不因切页丢失
      // 用户编辑实时同步 S.scriptText，供 M2 快照 buildSnapshot 落盘（视频提示词页 = 原提示词窗界面，不丢）
      sb.oninput = () => { S.scriptText = sb.value; };
      const cc = selectedClip();
      if(cc){
        const g = window.ensureGenParams ? window.ensureGenParams(cc) : (cc.genParams = cc.genParams || {});
        // 双向接好不丢：片段已有独立 prompt 时优先回填，并同步到 #scriptBox；否则沿用当前提示词文本落回片段
        if(g.prompt) sb.value = g.prompt;
        else if(sb.value) g.prompt = sb.value;
        S.scriptText = sb.value;
        const sync = () => { g.prompt = sb.value; S.scriptText = sb.value; };
        sb.oninput = sync; sb.onchange = sync;
      }
    }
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
      if(act === 'clipjoin'){ el.value = String((selectedClip() || { join: 39 }).join); el.onchange = () => { const c = selectedClip(); if(!c) return; c.join = parseInt(el.value, 10); renderClips(); const sj = $('selJoin'); if(sj) sj.value = el.value; toast('接帧已设 ' + c.join + ' 帧'); }; return; }
      if(act === 'clipcanvas'){ el.onchange = () => toast('画布已设为 ' + el.value + '（出片尺寸以渲染后端为准）'); return; }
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
      /* ---- W2a：视频片段 genParams 参数控件（全部真实落 c.genParams，随 S 快照持久化） ---- */
      if(act === 'gprompt'){ el.oninput = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).prompt = el.value; }; return; }
      if(act === 'gsampler'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).sampler = el.value; toast('采样器：' + el.value); }; return; }
      if(act === 'gsteps'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).steps = Math.max(1, Math.min(100, parseInt(el.value, 10) || 6)); toast('步数：' + window.ensureGenParams(c).steps); }; return; }
      if(act === 'gcfg'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).cfg = Math.max(0, Math.min(30, parseFloat(el.value) || 1)); toast('CFG：' + window.ensureGenParams(c).cfg); }; return; }
      if(act === 'gres'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).res = el.value; renderFace(); toast('分辨率档：' + el.value + '（采样字段已联动）'); }; return; }
      if(act === 'gdur'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).durRange = Math.max(1, Math.min(15, parseInt(el.value, 10) || 5)); toast('时长档：' + window.ensureGenParams(c).durRange + ' 秒'); }; return; }
      if(act === 'gneg'){ el.oninput = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).neg = el.value; }; return; }
      if(act === 'gexe'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).engine = Object.assign(window.ensureGenParams(c).engine || {}, { exePath: el.value.trim() }); toast('引擎 exe 已记录'); }; return; }
      if(act === 'gver'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).engine = Object.assign(window.ensureGenParams(c).engine || {}, { version: el.value }); videoGroup = 'gen'; videoTab = 'sample'; renderFace(); toast('引擎版本：' + el.value + ' · 采样字段已切换'); }; return; }
      if(act === 'goto-engine'){ el.onclick = () => { videoGroup = 'gen'; videoTab = 'engine'; renderFace(); }; return; }
      if(act === 'gshv' || act === 'gsha' || act === 'gcrf'){
        const key = act === 'gshv' ? 'shiftVideo' : act === 'gsha' ? 'shiftAudio' : 'crf';
        el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c)[key] = parseFloat(el.value) || 0; };
        return;
      }
      if(act === 'gq2'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).quality2 = el.checked; }; return; }
      if(act === 'gtcache'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).textCache = el.value; }; return; }
      if(act === 'gmodel'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).model = Object.assign(window.ensureGenParams(c).model || {}, { modelPath: el.value.trim() }); toast('模型文件已记录'); }; return; }
      if(act === 'gpython'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).model = Object.assign(window.ensureGenParams(c).model || {}, { pythonPath: el.value.trim() }); }; return; }
      if(act === 'gvae'){ el.onchange = () => { const c = selectedClip(); if(c) window.ensureGenParams(c).model = Object.assign(window.ensureGenParams(c).model || {}, { vaePath: el.value.trim() }); }; return; }
      if(act === 'browse-exe' || act === 'browse-model' || act === 'browse-python' || act === 'browse-vae'){
        el.onclick = () => {
          const kind = act.replace('browse-', '');
          const input = kind === 'exe' ? 'gexe' : kind === 'model' ? 'gmodel' : kind === 'python' ? 'gpython' : 'gvae';
          browseFsPath(kind, p => { const t = pf.querySelector('[data-act="' + input + '"]'); if(t){ t.value = p; t.onchange && t.onchange(); } });
        };
        return;
      }
      if(act === 'lobe-add'){ el.onclick = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g.lobes = g.lobes || []; g.lobes.push({ path: '', strength: 1, on: true }); renderFace(); }; return; }
      if(act === 'gavol'){ el.onchange = () => { const c = selectedClip(); if(c){ const g = window.ensureGenParams(c); g.audio = Object.assign(g.audio || {}, { vol: Math.max(0, Math.min(200, parseInt(el.value, 10) || 100)) }); } }; return; }
      if(act === 'gafi'){ el.onchange = () => { const c = selectedClip(); if(c){ const g = window.ensureGenParams(c); g.audio = Object.assign(g.audio || {}, { fi: Math.max(0, Math.min(10, parseFloat(el.value) || 0)) }); } }; return; }
      if(act === 'gafo'){ el.onchange = () => { const c = selectedClip(); if(c){ const g = window.ensureGenParams(c); g.audio = Object.assign(g.audio || {}, { fo: Math.max(0, Math.min(10, parseFloat(el.value) || 0)) }); } }; return; }
      if(act === 'gach'){ el.onchange = () => { const c = selectedClip(); if(c){ const g = window.ensureGenParams(c); g.audio = Object.assign(g.audio || {}, { channels: el.value }); toast('声道：' + el.value); } }; return; }
      if(act === 'gasound'){ el.onchange = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g.sound = el.checked; if(window.updateGenChip) window.updateGenChip(); toast(el.checked ? '本段生成声音（胶囊 🔊）' : '本段不生成声音（胶囊 🔇 红斜线）'); }; return; }
      if(act === 'gspeed'){ el.onclick = () => { const c = selectedClip(); if(!c) return; const v = parseFloat(el.dataset.v) || 1; const oldSp = window.TelaFx ? window.TelaFx.clipSpeed(c) : 1; const consume = c.dur * oldSp; c.speed = v === 1 ? null : v; c.dur = Math.round((consume / v) * FPS) / FPS; syncGenModes(); layout(); renderFace(); toast(v === 1 ? '已恢复 1× 常速' : '变速 ' + v + '×（时长/帧数 ×' + Math.round(1 / v) + '，非真实插帧）'); }; return; }
      if(act === 'gtrdur'){ el.onchange = () => { const c = selectedClip(); if(c){ c.transition = Object.assign(c.transition || { type: 'none' }, { dur: Math.max(0, Math.min(5, parseFloat(el.value) || 0.5)) }); } }; return; }
      /* ---- W2b：画面 / 音频 / 变速 / 动画 / 调整 真实参数绑定 ---- */
      if(act === 'gpscale' || act === 'gpbeauty' || act === 'gpbody' || act === 'gapitch' || act === 'gapan' || act === 'gabright' || act === 'gacontrast' || act === 'gasat' || act === 'gahue' || act === 'gatemp' || act === 'gafeather'){
        const SPEC = {
          gpscale: ['pic','scale'], gpbeauty: ['pic','beauty'], gpbody: ['pic','body'],
          gapitch: ['audio','pitch'], gapan: ['audio','pan'],
          gabright: ['adjust','brightness'], gacontrast: ['adjust','contrast'], gasat: ['adjust','saturation'],
          gahue: ['adjust','hue'], gatemp: ['adjust','temperature'], gafeather: ['adjust','feather'],
        };
        const [box, key] = SPEC[act];
        const commit = () => {
          const c = selectedClip(); if(!c) return;
          const g = window.ensureGenParams(c);
          g[box] = g[box] || {}; g[box][key] = parseFloat(el.value);
          const lbl = pf.querySelector('[data-val="' + act + '"]'); if(lbl) lbl.textContent = el.value;
          if(window.applyClipVisual) window.applyClipVisual(c);
        };
        /* 返修⑧：滑杆同时绑 input 与 change——拖动手势 / 键盘调值 / 外部程序化只发 change，任何一条路都必须落数据并即时预览 */
        el.oninput = commit; el.onchange = commit;
        return;
      }
      if(act === 'gpratio' || act === 'galoud' || act === 'gasep' || act === 'gavb'){
        const SPEC = { gpratio: ['pic','keepRatio'], galoud: ['audio','loudness'], gasep: ['audio','sep'], gavb: ['audio','voiceBeauty'] };
        const [box, key] = SPEC[act];
        el.onchange = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g[box] = g[box] || {}; g[box][key] = el.checked; if(window.applyClipVisual) window.applyClipVisual(c); };
        return;
      }
      if(act === 'gpbg' || act === 'gpmask' || act === 'gamask'){
        const SPEC = { gpbg: ['pic','bgFill'], gpmask: ['pic','mask'], gamask: ['adjust','mask'] };
        const [box, key] = SPEC[act];
        el.onchange = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g[box] = g[box] || {}; g[box][key] = el.value; if(window.applyClipVisual) window.applyClipVisual(c); toast('已更新' + (box === 'pic' ? '画面' : '蒙版') + '设置'); };
        return;
      }
      if(act === 'gspeedval'){
        el.onchange = () => {
          const c = selectedClip(); if(!c) return;
          const v = Math.max(0.1, Math.min(4, parseFloat(el.value) || 1));
          const oldSp = window.TelaFx ? window.TelaFx.clipSpeed(c) : 1;
          if(window.pushUndo) window.pushUndo('变速 → ' + v + '×');
          const consume = c.dur * oldSp;
          c.speed = Math.abs(v - 1) < 0.001 ? null : v;
          c.dur = Math.round((consume / v) * FPS) / FPS;
          syncGenModes(); layout(); renderFace(); toast('变速 ' + v + '×（时长/帧数按倍率重算，非真实插帧）');
        };
        return;
      }
      if(act === 'gtr'){
        el.onclick = () => {
          const c = selectedClip(); if(!c) return;
          if(window.pushUndo) window.pushUndo('过渡 → ' + el.textContent.trim());
          c.transition = Object.assign(c.transition || { dur: 0.5 }, { type: el.dataset.v });
          renderFace(); if(window.renderClips) renderClips(); toast('过渡：' + el.textContent.trim());
        };
        return;
      }
      if(act === 'gtrdur'){
        el.onchange = () => { const c = selectedClip(); if(c){ c.transition = Object.assign(c.transition || { type: 'none' }, { dur: Math.max(0, Math.min(5, parseFloat(el.value) || 0.5)) }); if(window.renderClips) renderClips(); } };
        return;
      }
      if(act === 'adcurve-reset'){ el.onclick = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g.adjust = g.adjust || {}; g.adjust.curve = [0, 0.25, 0.5, 0.75, 1]; drawAdCurve(); if(window.applyClipVisual) window.applyClipVisual(c); toast('亮度曲线已重置'); }; return; }
    });
    /* W2b：HSL 分通道 / 色轮 / 亮度曲线可视化编辑 */
    pf.querySelectorAll('[data-hsl]').forEach(inp => {
      inp.onchange = () => {
        const c = selectedClip(); if(!c) return;
        const g = window.ensureGenParams(c); g.adjust = g.adjust || {}; g.adjust.hsl = g.adjust.hsl || {};
        const [k, ch] = inp.dataset.hsl.split(':');
        const o = g.adjust.hsl[k] || (g.adjust.hsl[k] = { h: 0, s: 0, l: 0 });
        const lim = ch === 'h' ? 180 : 100;
        o[ch] = Math.max(-lim, Math.min(lim, parseFloat(inp.value) || 0));
        inp.value = o[ch];
        if(window.applyClipVisual) window.applyClipVisual(c);
      };
    });
    pf.querySelectorAll('[data-wheel]').forEach(inp => {
      const commit = () => { // G4：oninput 与 onchange 同绑（只发 change 的自动化/键盘改值也必须落数据），并把色值读数同步到行内
        const c = selectedClip(); if(!c) return;
        const g = window.ensureGenParams(c); g.adjust = g.adjust || {}; g.adjust.wheels = g.adjust.wheels || {};
        g.adjust.wheels[inp.dataset.wheel] = inp.value;
        const sv = pf.querySelector('[data-act="wheel-val-' + inp.dataset.wheel + '"]'); if(sv) sv.textContent = inp.value;
        if(window.applyClipVisual) window.applyClipVisual(c);
      };
      inp.oninput = commit; inp.onchange = commit;
    });
    pf.querySelectorAll('[data-wheel-reset]').forEach(b => {
      b.onclick = () => { const c = selectedClip(); if(!c) return; const g = window.ensureGenParams(c); g.adjust = g.adjust || {}; g.adjust.wheels = g.adjust.wheels || {}; g.adjust.wheels[b.dataset.wheelReset] = '#808080'; renderFace(); if(window.applyClipVisual) window.applyClipVisual(c); };
    });
    const curveCv = pf.querySelector('#adCurveCv');
    if(curveCv){
      const drawAdCurve = () => {
        const c = selectedClip(); const g = c && window.ensureGenParams(c);
        const pts = (g && g.adjust && g.adjust.curve) || [0, 0.25, 0.5, 0.75, 1];
        const ctx = curveCv.getContext('2d'), w = curveCv.width, h = curveCv.height;
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = '#2d2d38'; ctx.lineWidth = 1;
        for(let i = 1; i < 4; i++){ ctx.beginPath(); ctx.moveTo(w*i/4, 0); ctx.lineTo(w*i/4, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, h*i/4); ctx.lineTo(w, h*i/4); ctx.stroke(); }
        ctx.strokeStyle = '#5d6678'; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w, 0); ctx.stroke();
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2; ctx.beginPath();
        pts.forEach((p, i) => { const x = w * i / (pts.length - 1), y = h * (1 - p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke();
        pts.forEach((p, i) => { const x = w * i / (pts.length - 1), y = h * (1 - p); ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); });
      };
      drawAdCurve();
      let dragIdx = -1;
      const ptAt = ev => {
        const r = curveCv.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width * curveCv.width;
        const y = (ev.clientY - r.top) / r.height * curveCv.height;
        return { i: Math.max(0, Math.min(4, Math.round(x / curveCv.width * 4))), v: Math.max(0, Math.min(1, 1 - y / curveCv.height)) };
      };
      const curveInit = (c) => { const g = window.ensureGenParams(c); g.adjust = g.adjust || {}; if(!Array.isArray(g.adjust.curve) || g.adjust.curve.length !== 5) g.adjust.curve = [0, 0.25, 0.5, 0.75, 1]; return g.adjust.curve; };
      /* 返修④：曲线拖拽健壮性——setPointerCapture 失败（合成指针/不支持）不得中断写值；拖动前先初始化控制点 */
      curveCv.onpointerdown = ev => {
        const p = ptAt(ev); dragIdx = p.i;
        try { if(curveCv.setPointerCapture) curveCv.setPointerCapture(ev.pointerId); } catch (e) { }
        const c = selectedClip(); if(!c) return;
        curveInit(c)[dragIdx] = Math.round(p.v * 100) / 100;
        drawAdCurve(); if(window.applyClipVisual) window.applyClipVisual(c);
      };
      curveCv.onpointermove = ev => {
        if(dragIdx < 0) return;
        const p = ptAt(ev); const c = selectedClip(); if(!c) return;
        curveInit(c)[dragIdx] = Math.round(p.v * 100) / 100;
        drawAdCurve(); if(window.applyClipVisual) window.applyClipVisual(c);
      };
      curveCv.onpointerup = ev => { try { if(curveCv.releasePointerCapture && ev && ev.pointerId != null) curveCv.releasePointerCapture(ev.pointerId); } catch (e) { } dragIdx = -1; };
      curveCv.onpointercancel = () => { dragIdx = -1; };
      curveCv.onpointerleave = () => { if(dragIdx >= 0) { /* 拖出画布不中断：靠 pointerup 收尾 */ } };
    }
    pf.querySelectorAll('[data-tone]').forEach(dot => {
      const c = selectedClip();
      if(c && String(c.tone) === dot.dataset.tone) dot.classList.add('on');
      dot.onclick = () => { const cl = selectedClip(); if(!cl) return toast('未选中片段'); cl.tone = +dot.dataset.tone; renderClips(); renderFace(); };
    });
    /* ---- 两级结构：顶 5 大分类 + 左竖子菜单切换 + Lora 多行编辑 ---- */
    pf.querySelectorAll('[data-pgroup]').forEach(b => { b.onclick = () => openVideoGroup(b.dataset.pgroup); });
    pf.querySelectorAll('[data-vtab]').forEach(b => {
      b.onclick = () => {
        videoTab = b.dataset.vtab;
        renderFace();
        if(window.PaneWins) PaneWins.tagsVisible(face === 'video' && videoGroup === 'gen' && videoTab === 'prompt'); // 标签库只在「AI生成→提示词」页
      };
    });
    const ll = pf.querySelector('#lobeList');
    if(ll){
      const c = selectedClip();
      const g = c && window.ensureGenParams ? window.ensureGenParams(c) : null;
      ll.innerHTML = '';
      (g && g.lobes ? g.lobes : []).forEach((lobe, i) => {
        const r = document.createElement('div');
        r.className = 'pf-row lobe-row';
        /* G4 返修：Lora 行控件此前只有 data-lobe-* 属性（按 [data-act] 扫 = 0 命中）；现补 data-act 别名 + 类名 + 行序标签，
           并把 oninput/onchange 同绑（只发 change 也要落数据），一行内五件套：路径框 · 浏览… · 强度 · 启用开关 · 删除 */
        r.innerHTML = '<span class="lobe-tag" title="第 ' + (i + 1) + ' 行 Lora">L' + (i + 1) + '</span>'
          + '<input type="text" class="lobe-path" data-act="lobe-path-' + i + '" data-lobe="' + i + '" value="' + esc(lobe.path || '') + '" placeholder="lora 路径（.safetensors）" style="flex:1 1 96px;min-width:96px">'
          + '<button type="button" class="btn lobe-browse" data-act="lobe-browse-' + i + '" data-lobe-browse="' + i + '" title="浏览…选 Lora 文件">…</button>'
          + '<input type="number" class="lobe-str" data-act="lobe-strength-' + i + '" data-lobe-str="' + i + '" min="0" max="2" step="0.05" value="' + (lobe.strength != null ? lobe.strength : 1) + '" style="width:56px" title="强度 0~2">'
          + '<input type="checkbox" class="lobe-on" data-act="lobe-on-' + i + '" data-lobe-on="' + i + '"' + (lobe.on !== false ? ' checked' : '') + ' title="启用这行 Lora">'
          + '<button type="button" class="rst lobe-del" data-act="lobe-del-' + i + '" data-lobe-del="' + i + '" title="删除这行 Lora">✕</button>';
        ll.appendChild(r);
      });
      ll.querySelectorAll('[data-lobe]').forEach(inp => { const commit = () => { g.lobes[+inp.dataset.lobe].path = inp.value.trim(); }; inp.oninput = commit; inp.onchange = commit; });
      ll.querySelectorAll('[data-lobe-browse]').forEach(b => { b.onclick = () => browseFsPath('lora', p => { g.lobes[+b.dataset.lobeBrowse].path = p; renderFace(); }); });
      ll.querySelectorAll('[data-lobe-str]').forEach(inp => { const commit = () => { g.lobes[+inp.dataset.lobeStr].strength = Math.max(0, Math.min(2, parseFloat(inp.value) || 1)); }; inp.oninput = commit; inp.onchange = commit; });
      ll.querySelectorAll('[data-lobe-on]').forEach(inp => { inp.onchange = () => { g.lobes[+inp.dataset.lobeOn].on = inp.checked; }; });
      ll.querySelectorAll('[data-lobe-del]').forEach(b => { b.onclick = () => { g.lobes.splice(+b.dataset.lobeDel, 1); renderFace(); }; });
    }
  }
  /* W2a：浏览…（列目录选文件）——HTTP 走后端 exact 路由 /api/qwen-studio/tela-fs；file:// 无后端如实提示手动输入 */
  function browseFsPath(kind, onPick){
    if(location.protocol === 'file:') return toast('file:// 打开时无后端列目录，请手动粘贴路径（插件网页可用「浏览…」）');
    const exts = kind === 'exe' || kind === 'python' ? ['.exe', '.bat', '.cmd', '.py'] : kind === 'lora' ? ['.safetensors', '.gguf'] : ['.safetensors', '.gguf', '.pt', '.bin'];
    const pop = document.createElement('div');
    pop.className = 'slot-menu fs-pop';
    pop.style.cssText = 'position:fixed;right:16px;top:110px;width:330px;max-height:58vh;overflow:auto;z-index:130';
    document.body.appendChild(pop);
    const render = async path => {
      pop.innerHTML = '<div class="slot-menu-hd">浏览…（' + esc(kind) + '）</div><div class="fs-list">列目录中…</div>';
      try {
        const r = await fetch('/api/qwen-studio/tela-fs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'list', path }) });
        const j = await r.json();
        if(!r.ok || !j.ok) throw new Error(j.error || ('HTTP ' + r.status));
        const list = pop.querySelector('.fs-list');
        list.innerHTML = '<div class="pf-note" style="word-break:break-all">' + esc(j.path) + '</div>';
        const up = document.createElement('button'); up.type = 'button'; up.textContent = '⬆ 上级目录'; up.style.cssText = 'display:block;width:100%;text-align:left';
        up.onclick = () => render(j.parent || j.path); list.appendChild(up);
        (j.entries || []).forEach(e => {
          const b = document.createElement('button');
          b.type = 'button'; b.style.cssText = 'display:block;width:100%;text-align:left';
          const match = e.isDir || exts.some(x => e.name.toLowerCase().endsWith(x));
          b.textContent = (e.isDir ? '📁 ' : '📄 ') + e.name + (match || e.isDir ? '' : '（类型不符）');
          if(!e.isDir && !match) b.style.opacity = '.45';
          b.onclick = () => {
            if(e.isDir) render((j.path === '\\' ? '' : j.path) + '\\' + e.name);
            else { pop.remove(); onPick((j.path === '\\' ? '' : j.path) + '\\' + e.name); }
          };
          list.appendChild(b);
        });
      } catch (e) { pop.querySelector('.fs-list').textContent = '列目录失败：' + String((e && e.message) || e); }
    };
    render('D:\\');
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
  // 需求①④：.m-tabs / .tl-a / .cbar 等顶部菜单栏统一由 OverflowBar 的 in-flow ▾ 下拉收纳，
  // 不再由 fitRows 挂悬浮 ≫（会遮住右侧按钮），此处只保留非顶栏的标签行
  const ROWS = ['.tagcats', '.chips'];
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
  }
  function closeKbdHelp(){ if(kbdOv) kbdOv.hidden = true; }
  function toggleKbdHelp(){ if(!kbdOv || kbdOv.hidden) openKbdHelp(); else closeKbdHelp(); }

  /* ================= 事件挂载 ================= */
  function boot(){
    // 默认视频素材菜单界面：开页参数面板即显示两级结构（#scriptBox 已原位搬入提示词页）
    showFace('video');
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
    /* W2c：供 harness agent 接通后受控调用——真改当前片段参数并实时回显；未接通时不做假对话 */
    aiDirector: {
      connected: false,
      sendPrompt: () => false,
      applyParams: (patch) => {
        const c = selectedClip(); if(!c || !patch || typeof patch !== 'object') return false;
        const g = window.ensureGenParams(c);
        const merge = (dst, src) => Object.keys(src || {}).forEach(k => {
          if(src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) merge(dst[k] = dst[k] || {}, src[k]);
          else dst[k] = src[k];
        });
        merge(g, patch);
        if(window.updateGenChip) window.updateGenChip();
        if(window.applyClipVisual) window.applyClipVisual(c);
        renderFace();
        return true;
      },
    },
    onSelect: (c) => { if(!c) return; curClip = c; showFace('video'); },
    onEmptySelect: () => showFace('props'),
    onAudSelect: selectAudById,
    onSubSelect: (s) => { curSub = s; showFace('subs'); }, // P6：点字幕小块 → 提示词窗字幕面
    showFace: showFace,
    openVideoTab: (tab, c) => { const grp = groupOfTab(tab || 'prompt'); if(grp){ videoGroup = grp[0]; videoTab = tab || 'prompt'; } showFace('video'); if(c) curClip = c; },
    refreshFace: () => renderFace(), // T2：音频静音/字幕字号等顶行图标改完数据后刷新右面板回显（旧「脚本面」已删除，恒刷新）
    fitRows: fitRows,
    deleteSelected: deleteSelected, // T1②/T2：统一删除入口（主轨波纹 / 音频 / 字幕）
    // D1：轨道头状态变化后，若当前面依赖的选中对象已被清掉，则退回时间轴属性面
    syncAfterTracks: () => {
      if(face === 'video' && !selectedClip()) showFace('props');
      else if(face === 'audio' && !S.auds.some(a => a.sel)) showFace('props');
      else if(face === 'subs' && !S.subs.some(s => s.sel)) showFace('props');
    },
  };
  window.TelaAIDirector = window.ClipKit.aiDirector;
})();
