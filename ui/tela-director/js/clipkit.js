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
    '.pface{flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; gap:3px; padding:3px 3px}',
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
    '.pf-tabs{gap:2px;padding:2px 2px}',
    '.pf-tab{padding:1px 4px 2px;gap:2px}',
    // 小肥猴 H3-tela 三页：通俗分组小标题 + 一行短提示 + 无折叠分组
    '.pf-sec{font-size:11px;font-weight:700;color:var(--cyan);padding:7px 2px 3px;margin-top:4px;border-bottom:1px dashed #2a2f3d;letter-spacing:.3px}',
    '.pf-tip{font-size:10px;color:var(--dim2);line-height:1.35;padding:1px 0 5px 2px}',
    '.pf-warn{background:rgba(232,176,75,.12);border:1px solid rgba(232,176,75,.45);color:#f3c677;border-radius:6px;padding:6px 8px;font-size:10.5px;line-height:1.5;margin:5px 0}',
    '.pf-main .pf-row{flex-wrap:wrap;gap:4px;padding:2px 0}',
    '.pf-main .pf-row label{width:100%;flex:none;font-size:11px;color:var(--dim)}',
    '.pf-main .pf-row input[type=text],.pf-main .pf-row input[type=number],.pf-main .pf-row select{flex:1 1 120px;min-width:0;max-width:100%}',
    '.pf-main .pf-row .btn{flex:none}',
    // 参数面板排版 v2：带浏览📁的字段行 = 标签78px | 输入框最大宽 | 浏览34px 单行网格；长说明折叠成 ⓘ 点击展开
    '.pf-main .pf-row.pf-row-grid{flex-wrap:nowrap;align-items:center;gap:5px;padding:3px 0}',
    '.pf-main .pf-row.pf-row-grid label{width:86px;min-width:86px;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.pf-main .pf-row.pf-row-grid input[type=text],.pf-main .pf-row.pf-row-grid input[type=number],.pf-main .pf-row.pf-row-grid select{flex:1 1 100px;min-width:0}',
    // 单行紧凑行（AI生成三页全部参数行）：标签86px左 + 控件右 + ⓘ 说明，默认一行不占第二行
    '.pf-main .pf-row.pf-row-comp{flex-wrap:nowrap;align-items:center;gap:5px;padding:2px 0;min-height:22px}',
    '.pf-main .pf-row.pf-row-comp label{width:86px;min-width:86px;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--txt);font-size:11px}',
    '.pf-main .pf-row.pf-row-comp select,.pf-main .pf-row.pf-row-comp input[type=text],.pf-main .pf-row.pf-row-comp input[type=number]{flex:1 1 auto;min-width:0;max-width:100%;margin-left:auto;height:22px;padding:0 5px;font-size:11px}',
    '.pf-main .pf-row.pf-row-comp .btn,.pf-main .pf-row.pf-row-comp .browse-btn{flex:none}',
    '.pf-main .pf-row.pf-row-comp .pf-help{margin-left:0}',
    '.pf-main .pf-comp-group{border:1px solid rgba(56,189,248,.16);border-radius:8px;background:rgba(56,189,248,.04);padding:2px 3px;margin:2px 0 3px}',
    '.pf-secbox .pf-comp-group{border:none;background:transparent;padding:0;margin:0}', // 性能组已在外层 .pf-secbox 卡片内：去掉重复边框/底色
    // 提示词页：同款淡青卡片包裹 + 标题行(字数/粘贴/清空/恢复) + 舒展易读文本框
    '.pf-main.pf-prompt-main .pf-prompt-card{position:relative; flex:1; min-height:0; display:flex; flex-direction:column; margin:2px 0 1px; padding:2px 2px 3px}',
    '.pf-main.pf-prompt-main .pf-prompt-head{display:flex; align-items:center; gap:4px; flex:none; padding-bottom:1px; margin-bottom:2px; border-bottom:1px dashed #23232a; min-height:19px}',
    '.pf-main.pf-prompt-main .pf-prompt-head .pf-sec{border:none; margin:0; padding:0; font-size:11.5px; line-height:1.2}',
    '.pf-main.pf-prompt-main .pf-prompt-meta{margin-left:auto; display:flex; align-items:center; gap:2px}',
    '.pf-main.pf-prompt-main .pf-prompt-count{font-size:10px; color:var(--dim2); font-variant-numeric:tabular-nums; margin-right:3px}',
    // 头部三按钮改小图标（与底部快捷标签图标同 13px 字号），省掉文字宽度与行高
    '.pf-main.pf-prompt-main .pf-mini-btn{border:1px solid transparent; background:transparent; color:var(--dim); border-radius:4px; font-size:13px; line-height:1; width:20px; height:18px; padding:0; display:inline-flex; align-items:center; justify-content:center; cursor:pointer}',
    '.pf-main.pf-prompt-main .pf-mini-btn:hover{color:var(--cyan); border-color:rgba(56,189,248,.5); background:rgba(56,189,248,.1)}',
    '.pf-main.pf-prompt-main .pf-prompt-wrap{flex:1; min-height:0; padding:2px 0 0}',
    '.pf-main.pf-prompt-main .pf-tags-dock{height:230px; margin:0 0 2px; border-radius:8px}',
    // 提示词页底部「案例」图标 + 浮窗（复刻图片生成界面案例：方形缩略图/待生成、悬停看完整提示词、点击填入）
    '.pf-case-btn{width:20px;height:18px;padding:0 3px;font-size:13px;line-height:1;border-radius:4px;border:1px solid transparent;background:transparent;color:#aab3c5;cursor:pointer}',
    '.pf-case-btn:hover,.pf-case-btn.on{color:var(--cyan);border-color:rgba(56,189,248,.45);background:rgba(56,189,248,.12)}',
    '.pf-cases-pop{position:absolute;right:4px;bottom:24px;width:min(330px,calc(100% - 8px));max-height:min(430px,calc(100% - 30px));z-index:30;display:flex;flex-direction:column;background:#0e1117;border:1px solid rgba(56,189,248,.38);border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.6);overflow:hidden}',
    '.pf-cases-pop[hidden]{display:none}',
    '.pf-cases-pop .tpl-head{display:flex;justify-content:space-between;align-items:center;padding:5px 8px;font-size:11px;font-weight:700;color:var(--cyan);border-bottom:1px solid var(--line);background:rgba(56,189,248,.07);flex:none}',
    '.pf-cases-pop .tpl-list{flex:1;min-height:0;overflow:auto}',
    '.pf-cases-pop .tpl-item{display:flex;align-items:center;gap:7px;padding:5px 7px;cursor:pointer;border-bottom:1px solid #1c2029;font-size:11px}',
    '.pf-cases-pop .tpl-item:hover{background:rgba(56,189,248,.09)}',
    '.pf-cases-pop .tpl-thumb{flex:none;width:44px;height:44px;border-radius:4px;border:1px solid #2b333d;background:#141821;overflow:hidden;display:flex;align-items:center;justify-content:center;color:var(--dim2);font-size:9px}',
    '.pf-cases-pop .tpl-thumb img{width:100%;height:100%;object-fit:cover;display:block}',
    '.pf-cases-pop .tpl-meta{min-width:0;flex:1}',
    '.pf-cases-pop .tpl-title{color:var(--txt);font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.pf-cases-pop .tpl-desc{color:var(--dim2);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}',
    '.pf-cases-pop .tpl-preview{flex:none;border-top:1px solid var(--line);background:#0b0d12;max-height:128px;display:flex;flex-direction:column}',
    '.pf-cases-pop .tpl-prev-bar{display:flex;justify-content:space-between;align-items:center;padding:3px 7px;font-size:10px;color:var(--dim2);border-bottom:1px dashed #23232a}',
    '.pf-cases-pop .tpl-copy{border:1px solid var(--line);background:#1c1c22;color:var(--dim);border-radius:4px;font-size:10px;padding:1px 6px;cursor:pointer}',
    '.pf-cases-pop .tpl-prev-text{flex:1;min-height:0;overflow:auto;padding:4px 7px;font-size:10px;line-height:1.45;color:#b6c2d1;white-space:pre-wrap;user-select:text}',
    '.pf-main.pf-prompt-main textarea.script-box{flex:1; height:100%; width:100%; min-height:118px; margin:0; padding:10px 11px; line-height:1.6; font-size:12.5px; border-radius:8px; background:#0f1014; border:1px solid rgba(56,189,248,.25); resize:vertical; caret-color:var(--cyan)}',
    '.pf-main.pf-prompt-main textarea.script-box:focus{outline:none; border-color:rgba(56,189,248,.55); box-shadow:0 0 0 1px rgba(56,189,248,.18)}',
    '.pf-main.pf-prompt-main textarea.script-box::-webkit-scrollbar{width:6px;height:6px}',
    '.pf-main.pf-prompt-main textarea.script-box::-webkit-scrollbar-thumb{background:rgba(126,160,180,.32);border-radius:6px}',
    '.pf-main.pf-prompt-main textarea.script-box::-webkit-scrollbar-track{background:transparent}',
    // 多选状态条：框选多项时替换单块参数视图，避免把某块参数错当成全部
    '.pf-multi-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:7px 9px;border:1px solid rgba(56,189,248,.32);border-radius:8px;background:rgba(56,189,248,.08);font-size:11px;color:var(--cyan);margin:2px 0}',
    '.pf-multi-bar .btn{font-size:10px;padding:2px 7px}',
    // 提示词页默认：提示词区略收，把高度让给标签库（约多显示 2 行预设；用户拖过的 inline 高度仍优先）
    '.rightcol > #panelTags.taglib{height:252px}',
    // 标签库紧凑层次：分类 tabs / 已用小标题 / 预设小标题(网格整行) / chips 紧凑 / 细滚动条
    '#panelTags .tagcats{gap:4px;padding:4px 8px 0}',
    '#panelTags .tagcats button{padding:2px 8px;font-size:11px;border-radius:5px}',
    '#panelTags .chips{gap:4px;padding:3px 8px}',
    '#panelTags .chip{padding:2px 8px;font-size:11px;border-radius:5px}',
    '#panelTags .chip-head{font-size:10px;letter-spacing:.6px;color:var(--cyan);opacity:.85;font-weight:700;padding:0 2px}',
    '#panelTags .tagpresets{grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:4px 5px;padding:2px 8px 6px}',
    '#panelTags #tagPresets::before{content:"预设";grid-column:1/-1;font-size:10px;font-weight:700;color:var(--cyan);opacity:.85;letter-spacing:.6px;padding:2px 2px 0;line-height:1.2}',
    '#panelTags::-webkit-scrollbar,#panelTags *::-webkit-scrollbar{width:6px;height:6px}',
    '#panelTags::-webkit-scrollbar-thumb,#panelTags *::-webkit-scrollbar-thumb{background:rgba(126,160,180,.32);border-radius:6px}',
    '.browse-btn{flex:none;width:34px;min-width:34px;padding:0 2px;text-align:center}',
    '.pf-help{flex:none;border:none;background:transparent;color:var(--dim2);cursor:pointer;font-size:13px;line-height:1;padding:0 3px;border-radius:4px}',
    '.pf-help:hover,.pf-help.open{color:var(--cyan)}',
    '.pf-tip[hidden]{display:none}',
    // 排版 v2：分组卡片框 + LoRA 表格式（列头与每行同一 grid 模板，五列上下对齐）
    '.pf-secbox{border:1px solid rgba(56,189,248,.16);border-radius:9px;background:rgba(56,189,248,.05);padding:2px 3px 5px;margin:4px 0}',
    '.lobe-card{border:1px solid #232a38;border-radius:8px;background:#0d1015;padding:3px 3px 4px;margin:4px 0}',
    '.lobe-head{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--dim);padding:1px 0}',
    '.lobe-head label{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.lobe-head .btn{flex:none;font-size:11px;padding:2px 8px}',
    '.lobe-colhead,.lobe-row{display:grid;grid-template-columns:18px 1fr 30px 46px 20px 22px;gap:5px;align-items:center}',
    '.lobe-colhead{color:var(--dim2);font-size:9px;padding:2px 0 3px;border-bottom:1px solid #22262f}',
    '.pf-main .lobe-row{padding:3px 0;gap:5px}',
    '.pf-main .lobe-row .lobe-browse{width:30px;min-width:30px;padding:0;font-size:11px}',
    '.pf-main .lobe-row .lobe-str{width:46px!important;min-width:46px}',
    '.lobe-row .lobe-on{justify-self:center;margin:0}',
    '.lobe-row .lobe-del{justify-self:center}',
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
  function row(label, ctrlHtml, resetAct, gridFlag){
    // gridFlag='grid'：pfRow 单控件行强制单行网格（采样/引擎页全部参数一行化）；带浏览📁的行本就单行
    const gridCls = (gridFlag === 'grid' || /class="[^"]*\bbrowse-btn\b/.test(ctrlHtml)) ? ' pf-row-grid' : '';
    return '<div class="pf-row' + gridCls + '"><label>' + label + '</label>' + ctrlHtml
      + (resetAct ? '<button type="button" class="rst" data-reset="' + resetAct + '" title="恢复默认">↺</button>' : '') + '</div>';
  }
  function sliderPair(name, val, min, max, step, unit){ // P5：滑杆+数值框双向联动
    return '<input type="range" data-slider="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">'
      + '<input type="number" data-num="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span style="color:var(--dim);font-size:11px">' + (unit || '') + '</span>';
  }

  /* ================= 参数面板两级结构：顶 5 大按钮 + 左竖子菜单 + 内容区 =================
     内容渲染函数尽量原样复用（genParams 落盘、滑杆↔数字联动、标签库仅提示词页存在、⏎/复位等）。 */
  const VIDEO_GROUPS = [
    ['gen', 'AI生成', '✦', [['prompt', '提示词', '✎'], ['sample', '采样', '⚙'], ['engine', '引擎', '▣'], ['model', '模型', '◈'], ['info', '生成信息', '▤']]],
    ['edit', '视频编辑', '✂', [['pic', '画面', '▤'], ['audio', '音频', '♪'], ['speed', '变速', '⏩'], ['anim', '动画', '✨'], ['adjust', '调整', '◐']]],
    ['replace', '人物替换', '👤', []],
    ['upscale', '超分', '⬆', []],
['ai', 'AI导演', '✧', []], // 需求⑥：图标与「AI导演」文字不重复（原 'AI' 拼出「AIAI导演」）
  ];
  const VIDEO_TABS = [['prompt', '提示词'], ['sample', '采样'], ['engine', '引擎'], ['model', '模型'], ['info', '生成信息'], ['ai', 'AI导演'], ['pic', '画面'], ['audio', '音频'], ['speed', '变速'], ['anim', '动画'], ['adjust', '调整']];
  let videoGroup = 'gen', videoTab = 'prompt';
  /* —— 小肥猴 H3-tela Studio 本机真实预填（与 lib/tela-director-gen.js DEFAULTS 一致） —— */
  const TELA_MODELS_ROOT = 'D:\\AI\\ComfyUI-aki-v3\\ComfyUI\\models';
  const TELA_DEFAULTS = {
    engine: {
      exePath: 'D:\\AI\\小肥猴H3-tela Studio\\bin\\tela.exe', modelsDir: TELA_MODELS_ROOT,
      ffmpegPath: 'D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin\\ffmpeg.exe',
      port: 8765, vramBudget: 'auto', spark: 'on', preview: 'on', preloadCodecs: 'auto',
      textQuant: 'int8', cacheDir: '', gpuIndex: '', crf: 12, encoder: 'libx264', extraArgs: ''
    },
    profile: {
      checkpoint: TELA_MODELS_ROOT + '\\diffusion_models\\Minimax-h3_Singularity_ref2va_v2_pruned_int8.safetensors',
      loras: [{ path: TELA_MODELS_ROOT + '\\loras\\pika_h3_flex_turbo_8step_hd_ref2va.safetensors', strength: 1, on: true }],
      textEncoder: TELA_MODELS_ROOT + '\\text_encoders\\qwen3vl_32b_minimax_h3_int8_convrot.safetensors',
      videoVae: TELA_MODELS_ROOT + '\\vae\\minimax_h3_video_vae_int8_convrot.safetensors',
      audioVae: TELA_MODELS_ROOT + '\\vae\\minimax_h3_audio_vae_fp32.safetensors'
    },
    request: {
      preset: 'turbo8', sampler: 'euler', steps: 8, cfg: 1,
      knots: '1.0,0.972973,0.923077,0.8,0.571429,0.333333,0.0',
      shiftVideo: 6, shiftAudio: 3, guidance: '', slg: '', seed: 42,
      size: '864x480', frames: 125, audio: 'generate', crf: 12
    },
    presets: {
      turbo8:  { label: 'Turbo 8 步（快，常用）', sampler: 'euler', steps: 8,  cfg: 1,   knots: '1.0,0.972973,0.923077,0.8,0.571429,0.333333,0.0', shiftVideo: 6,  shiftAudio: 3, guidance: '', slg: '' },
      tela:    { label: 'tela 默认（均衡）',      sampler: 'euler', steps: 25, cfg: 1,   knots: '', shiftVideo: 12, shiftAudio: 3, guidance: '', slg: '' },
      std25:   { label: '标准 25 步（慢，最稳）',  sampler: 'euler', steps: 25, cfg: 1.5, knots: '', shiftVideo: 6,  shiftAudio: 3, guidance: '3.0', slg: '' }
    },
    required: [
      ['textEncoder', 'text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors'],
      ['videoVae', 'vae/minimax_h3_video_vae_int8_convrot.safetensors'],
      ['audioVae', 'vae/minimax_h3_audio_vae_fp32.safetensors']
    ]
  };
  let telaModelsCache = null; // 扫描到的真实模型列表（file:// 下用内置预填，HTTP 下向后端扫）
  function gp(){ // 统一返回片段 genParams，并自动预填本机真实路径/参数（打开即可用，不覆盖用户已有值）
    const c = selectedClip();
    const g = window.ensureGenParams ? window.ensureGenParams(c) : (c && (c.genParams = c.genParams || {})) || {};
    const d = TELA_DEFAULTS;
    g.engine = g.engine || {};
    Object.keys(d.engine).forEach(k => { if(g.engine[k] === undefined) g.engine[k] = d.engine[k]; });
    g.profile = g.profile || {};
    Object.keys(d.profile).forEach(k => { if(g.profile[k] === undefined) g.profile[k] = d.profile[k]; });
    if(!Array.isArray(g.profile.loras)) g.profile.loras = d.profile.loras.map(x => Object.assign({}, x));
    g.request = g.request || {};
    Object.keys(d.request).forEach(k => { if(g.request[k] === undefined) g.request[k] = d.request[k]; }); // 空串是合法值（如 knots 留空=自动），不当缺失覆盖
    // 兼容旧字段：把旧 g.sampler/g.steps/g.cfg/g.res/g.shiftVideo 等迁入 request，避免参数倒退丢失
    const alias = { sampler: 'sampler', steps: 'steps', cfg: 'cfg', neg: 'neg', shiftVideo: 'shiftVideo', shiftAudio: 'shiftAudio', crf: 'crf', res: 'size', durRange: 'durRange' };
    Object.keys(alias).forEach(k => { if(g[k] != null && g.request[alias[k]] == null) g.request[alias[k]] = g[k]; });
    return g;
  }
  // 单控件行一律单行网格（标签86px左 + 控件右拿剩余宽 + ⓘ）；滑杆行保持滑杆占满原样
  function pfRow(label, ctrl, tip){ return row(label, ctrl + (tip ? '<button type="button" class="pf-help" title="点击查看说明">ⓘ</button>' : ''), null, /data-slider/.test(ctrl) ? '' : 'grid') + (tip ? '<div class="pf-tip" hidden>' + tip + '</div>' : ''); }
  // 用户点名的单行紧凑形式：标签左 + 控件右同一行 + ⓘ 说明默认收起（三页全部参数行统一用它）
  function pfCompRow(label, ctrl, tip){
    return '<div class="pf-row pf-row-comp" data-comp="1"' + (tip ? ' title="' + esc(tip) + '"' : '') + '><label>' + label + '</label>' + ctrl
      + (tip ? '<button type="button" class="pf-help" title="点击查看说明">ⓘ</button>' : '') + '</div>'
      + (tip ? '<div class="pf-tip" hidden>' + tip + '</div>' : '');
  }
  function pfSec(t){ return '<div class="pf-sec">' + t + '</div>'; }
  function optList(list, cur){ return list.map(([v, lb]) => '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(lb) + '</option>').join(''); }
  function browseBtn(act, title){ return '<button type="button" class="btn browse-btn" data-act="' + act + '" title="' + esc(title || '打开本机文件选择框') + '">📁</button>'; }
  /* —— 单一数据源同步（ratio/width/height/sound ↔ request.size/frames/audio/firstFrame/lastFrame ↔ 片段 dur/headSlot/tailSlot） —— */
  const RATIO_SIZES = {
    '16:9': ['864x480', '1280x720', '1920x1080'],
    '9:16': ['480x832', '720x1280'],
    '1:1': ['640x640', '960x960'],
    '4:3': ['640x480', '1280x960'],
    '3:4': ['480x640', '960x1280'],
    '21:9': ['1280x548', '1920x822']
  };
  const FRAME_OPTS = [41, 59, 77, 125, 173, 221, 360]; // H3 帧数规律 5+17k；360=15 秒模型硬上限
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  function ratioOf(w, h){
    const COMMON = [[16,9],[9,16],[1,1],[4,3],[3,4],[21,9]];
    const hit = COMMON.find(([a, b]) => Math.abs(w / h - a / b) < 0.025);
    if(hit) return hit[0] + ':' + hit[1];
    const d = gcd(w, h) || 1; return (w / d) + ':' + (h / d);
  }
  function sizesForRatio(r){ return RATIO_SIZES[r] || [String(r || '16:9').replace(':', 'x')]; }
  function canForcedAudio(c){
    if(!c || c.driveAudio || c.ph) return false;
    const f = c.file || c.cfile || (c.versions && c.versions[c.cur]) || '';
    return c.mediaKind === 'vid' || /\.(mp4|mov|webm|m4v)$/i.test(String(f));
  }
  function syncGenFromClip(c){ // 时间轴 → genParams（选段/播放头/裁剪后刷新）
    const g = window.ensureGenParams ? window.ensureGenParams(c) : (c && c.genParams);
    if(!g) return null;
    const r = g.request || (g.request = {});
    r.firstFrame = (c.headSlot && c.headSlot.img) || '';
    r.lastFrame = (c.tailSlot && c.tailSlot.img) || '';
    r.frames = Math.max(1, Math.min(360, Math.round((Number(c.dur) || 0) * 24))); // 空素材/生成硬上限 15 秒=360 帧
    if(c.driveAudio) r.audio = 'none'; // 音频驱动固定无声
    if(!['generate', 'none', 'forced'].includes(r.audio)) r.audio = 'generate';
    if(r.audio === 'forced' && !canForcedAudio(c)) r.audio = 'generate';
    if(r.size && /^\d+x\d+$/i.test(r.size)){
      const [w, h] = r.size.split('x').map(Number);
      g.width = w; g.height = h; g.ratio = ratioOf(w, h);
    }
    g.sound = r.audio !== 'none';
    return g;
  }
  function syncClipFromGen(c){ // genParams → 时间轴（改采样页后同步 dur / headSlot / tailSlot / 胶囊）
    const g = window.ensureGenParams ? window.ensureGenParams(c) : (c && c.genParams);
    if(!g || !g.request) return;
    const r = g.request;
    const m = /^(\d+)x(\d+)$/i.exec(String(r.size || ''));
    if(m){ g.width = +m[1]; g.height = +m[2]; g.ratio = ratioOf(g.width, g.height); }
    g.sound = r.audio !== 'none';
    if(r.frames > 0 && c.dur != null){
      if(c.ph && r.frames > 360){ r.frames = 360; toast('模型最长 15 秒，已按 15 秒限制'); }
      if(c.driveAudio && r.frames > Math.round(c.dur * 24)){
        r.frames = Math.round(c.dur * 24); // 音频驱动片段禁止拉长：夹回当前时长（缩短才同步裁音频）
        toast('音频驱动模式不能拉长，只能缩短（缩短会同时裁切音频，作为视频生成时长）');
      }
      const nd = Math.round((r.frames / 24) * 1000) / 1000;
      if(Math.abs(nd - c.dur) > 0.005){
        c.inPoint = Math.round(Math.max(0, Number(c.inPoint) || 0) * 1000) / 1000; // 缩短尾部不动 inPoint；音频尾部被裁掉
        c.dur = nd;
        if(window.layout) window.layout(); // 顺延后续段并刷新轨道/时间读数
      }
    }
    if(r.firstFrame !== undefined){
      c.headSlot = c.headSlot || { img: null, source: null };
      c.headSlot.img = r.firstFrame || null; c.headSlot.source = 'manual';
    }
    if(r.lastFrame !== undefined){
      c.tailSlot = c.tailSlot || { img: null, source: null };
      c.tailSlot.img = r.lastFrame || null; c.tailSlot.source = 'manual';
    }
    if(c.genMode !== undefined && window.TelaSlots && TelaSlots.getClipGenMode) c.genMode = TelaSlots.getClipGenMode(c);
    if(window.renderClips) window.renderClips();
    if(window.updateGenChip) window.updateGenChip();
    if(window.TelaStore) TelaStore.markDirty();
  }
  function groupOfTab(k){ return VIDEO_GROUPS.find(g => g[3].some(t => t[0] === k)); }
  function openVideoGroup(gk){
    const grp = VIDEO_GROUPS.find(g => g[0] === gk) || VIDEO_GROUPS[0];
    videoGroup = grp[0];
    videoTab = grp[3].length ? grp[3][0][0] : (grp[0] === 'ai' ? 'ai' : '');
    if(window.PaneWins) PaneWins.tagsVisible(face === 'video' && videoGroup === 'gen' && videoTab === 'prompt');
    renderFace();
  }
  /* 需求④：AI生成→提示词界面 = 整页大文本框 + 右下角小图标按钮菜单 + 可调整高度的快捷标签子窗 */
  let _promptTagsOpen = false, _promptTagsH = 230; // 默认略收提示词区，把高度让给下方标签库（约多显示 2 行预设）
  function promptUi(){
    // 快捷标签子窗放在 .pf-quick-bar 之前（同卡片内）：打开时按钮始终固定在卡片最底部、窗口从按钮上方弹出
    return '<div class="pf-secbox pf-prompt-card">'
      + '<div class="pf-prompt-head"><span class="pf-sec">提示词</span>'
      + '<span class="pf-prompt-meta"><span class="pf-prompt-count" data-prompt-count>0 字</span>'
      + '<button type="button" class="pf-mini-btn" data-act="prompt-paste" title="粘贴：把剪贴板文字追加到提示词末尾">⧉</button>'
      + '<button type="button" class="pf-mini-btn" data-act="prompt-clear" title="清空提示词（可点「↺」找回）">✕</button>'
      + '<button type="button" class="pf-mini-btn" data-act="prompt-restore" title="恢复：找回清空前的提示词">↺</button></span></div>'
      + '<div class="pf-prompt-wrap" data-prompt-wrap="1"></div>'
      + '<div class="pf-tags-dock" id="pfTagsDock" hidden><div class="pf-tags-handle" id="pfTagsHandle" title="上下拖动调整快捷标签窗口高度"></div></div>'
      + '<div class="pf-cases-pop" id="pfCasesPop" hidden></div>'
      + '<div class="pf-quick-bar"><button type="button" class="pf-case-btn" data-act="prompt-cases" title="MiniMax H3 优质视频提示词案例">&#10022;</button><button type="button" class="pf-quick-btn" data-act="quick-tags" title="快捷输入标签（在按钮上方弹出标签库）">&#9737;</button></div>'
      + '</div>'
      ;
  }
  function videoFace(c){
    // 视频素材（含空视频占位符/未生成内容）都进这套默认菜单；无 c 时仍显示五按钮+空内容区
    const grp = VIDEO_GROUPS.find(g => g[0] === videoGroup) || VIDEO_GROUPS[0];
    let head = '<div class="pf-tabs" id="pfGroups">';
    VIDEO_GROUPS.forEach(([k, lb, ic]) => { head += '<button type="button" class="pf-tab' + (videoGroup === k ? ' on' : '') + '" data-pgroup="' + k + '"><span class="gi">' + ic + '</span>' + lb + '</button>'; });
    head += '</div>';
    // 需求⑦：二级菜单横排，显示在顶部一级菜单下面、浅色包裹容器、纯文字无图标
    if(grp[3].length){
      head += '<div class="pf-side" data-pgroup-side="' + grp[0] + '">';
      grp[3].forEach(([k, lb]) => { head += '<button type="button" class="pf-sub' + (videoTab === k ? ' on' : '') + '" data-vtab="' + k + '">' + lb + '</button>'; });
      head += '</div>';
    }
    const isPrompt = videoGroup === 'gen' && videoTab === 'prompt';
    head += '<div class="pf-tabbody"><div class="pf-main' + (isPrompt ? ' pf-prompt-main' : '') + '">';
    // 无选中片段时仍保持提示词页的 #scriptBox 大文本框与标签库联动（#scriptBox 不因换面/清选丢失）
    if(!c){
      if(isPrompt) head += promptUi();
      else head += '<div class="pf-note">先在时间轴上点选一个视频片段。</div>';
      head += '</div></div>'; return head;
    }
    const g = gp(); // 三页统一预填本机真实路径/参数，打开即可用
    let out = head;
    if(isPrompt){
      // 需求④：AI生成→提示词整页只显示 #scriptBox 大文本框 + 右下角小图标菜单 + 快捷标签子窗
      out += promptUi();
    } else if(videoTab === 'sample'){
      const r = g.request, P = TELA_DEFAULTS.presets;
      // 采样预设（傻瓜下拉，选了自动填下面）
      out += '<div class="pf-secbox">';
      out += pfSec('一键选采样预设');
      out += pfCompRow('采样预设', '<select data-act="gpreset">' + optList(Object.keys(P).map(k => [k, P[k].label]), r.preset || 'turbo8') + '</select>', '不知道怎么选就用「Turbo 8 步」：快、效果稳定；想更细腻再换「标准 25 步」。');
      out += '</div>';
      out += '<div class="pf-secbox">';
      out += pfSec('采样细节（想微调再改）');
      out += pfCompRow('采样器', '<select data-act="gsampler">' + optList([['euler','euler（最稳）'],['lcm','lcm（快）'],['piflow','piflow（快）'],['euler_ancestral','euler_ancestral（带随机）'],['res_2s','res_2s（细节）']], r.sampler) + '</select>', 'euler 最稳；lcm / piflow 出片快但细节略少；带随机的每次画面略有不同。');
      out += pfCompRow('步数', '<input type="number" data-act="gsteps" min="1" max="100" step="1" value="' + esc(r.steps) + '">', '步数越多画面越细、耗时越久；Turbo 8 步够用，标准 25 步更稳但慢约 3 倍。');
      out += pfCompRow('CFG 贴合度', '<input type="number" data-act="gcfg" min="0" max="30" step="0.1" value="' + esc(r.cfg) + '">', '调高更听提示词的话，太高会过曝、变形；Turbo 建议 1，标准可 1.5。');
      out += pfCompRow('sigma 表 knots', '<input type="text" data-act="gknots" value="' + esc(r.knots || '') + '" placeholder="留空 = tela 自动">', '控制每一步去噪节奏，一般不用改；预设切换会自动填好。');
      out += pfCompRow('画面偏移 shift', '<input type="number" data-act="gshv" min="0" max="30" step="0.5" value="' + esc(r.shiftVideo) + '">', '调高画面运动幅度大、更灵活，调低更稳；常用 6（Turbo）或 12（默认）。');
      out += pfCompRow('声音偏移 shift', '<input type="number" data-act="gsha" min="0" max="30" step="0.5" value="' + esc(r.shiftAudio) + '">', '调高声音变化丰富，调低更贴画面；常用 3。');
      out += pfCompRow('引导 guidance', '<input type="text" data-act="gguidance" value="' + esc(r.guidance || '') + '" placeholder="留空 = 默认">', '只有 CFG 大于 1 时才生效，用来稳住构图；不懂就留空。');
      out += pfCompRow('SLG 跳层', '<input type="text" data-act="gslg" value="' + esc(r.slg || '') + '" placeholder="留空 = 关闭">', '减轻高光过曝，数值越大抑制越强；小白留空即可。');
      out += pfCompRow('种子 seed', '<input type="number" data-act="gseed" min="-1" max="2147483647" step="1" value="' + esc(r.seed) + '">', '同一个种子 + 同一套参数 = 复现同一段画面；填 -1 每次随机。');
      out += '</div>';
      // 画面与时长（用户明确：不建二级菜单，直接并进采样页；与时间轴胶囊/片段双向联动）
      syncGenFromClip(c);
      const curRatio = g.ratio || '16:9', szList = sizesForRatio(curRatio);
      const szCur = szList.indexOf(r.size) >= 0 ? r.size : szList[0];
      r.size = szCur; // 非法组合自动纠正到本比例合法值，单一来源
      out += '<div class="pf-secbox">';
      out += pfSec('画面与时长（直接在这里调）');
      out += pfCompRow('比例', '<select data-act="gratio">' + optList(Object.keys(RATIO_SIZES).map(k => [k, k + (k === '16:9' ? ' · 横屏' : k === '9:16' ? ' · 竖屏' : k === '1:1' ? ' · 方图' : '')]), curRatio) + '</select>', '先选横屏/竖屏/方图，下面「分辨率/画幅」只列符合该比例的清晰档；也会同步到时间轴胶囊。');
      out += pfCompRow('分辨率 / 画幅', '<select data-act="gres">' + optList(szList.map(s => [s, s.replace('x', '×') + ' · ' + (s === szList[0] ? '快' : s === szList[szList.length - 1] ? '高清' : '均衡')]), szCur) + '</select>', '同一比例下分辨率越高越清晰但越慢、越吃显存；改画幅比例会自动跟着变。');
      const curFrames = Math.max(1, Math.min(360, Math.round((Number(c.dur) || 0) * 24)));
      const FRAMES = FRAME_OPTS.map(f => [f, '约 ' + (f / 24).toFixed(1) + ' 秒（' + f + ' 帧）']);
      if(FRAME_OPTS.indexOf(curFrames) < 0) FRAMES.push([curFrames, '实测 ' + (c.dur || 0).toFixed(2) + ' 秒（' + curFrames + ' 帧）']);
      out += pfCompRow('时长 / 帧数', '<select data-act="gdur">' + optList(FRAMES, curFrames) + '</select>', 'H3 帧数按 5+17k 的规律生成；这里改会同步改时间轴片段时长，时间轴裁剪后这里也会跟着回显。');
      const forcedOk = canForcedAudio(c);
      let audioOpts = [['generate', '生成声音（AI 配乐/台词）'], ['none', c.driveAudio ? '无声（音频驱动）' : '无声（更快）']];
      if(c.driveAudio) audioOpts = [['none', '无声（音频驱动 · 声音来自驱动音频轨）']];
      else if(forcedOk) audioOpts.push(['forced', '原声（沿用参考视频原片声音）']);
      else audioOpts.push(['forced', '原片声音（没有带声参考视频，不可用）']);
      out += pfCompRow('声音模式', '<select data-act="gaudio"' + (c.driveAudio ? ' disabled' : '') + '>' + optList(audioOpts, r.audio) + '</select>', c.driveAudio ? '音频驱动片段画面不生成 AI 声音，声音来自绑定的驱动音频轨。' : '「生成声音」自动配乐台词；「无声」最快；「原声」只在片段本身是带声视频时可选，会同步到时间轴胶囊。');
      out += pfCompRow('首帧图（可选）', '<input type="text" data-act="gfirst" value="' + esc((c.headSlot && c.headSlot.img) || r.firstFrame || '') + '" placeholder="留空 = 不指定">' + browseBtn('browse-first', '选首帧图片'), '与时间轴上的「首帧占位符」同一份数据：改这里徽章同步，拖图到徽章这里也同步。');
      out += pfCompRow('尾帧图（可选）', '<input type="text" data-act="glast" value="' + esc((c.tailSlot && c.tailSlot.img) || r.lastFrame || '') + '" placeholder="留空 = 不指定">' + browseBtn('browse-last', '选尾帧图片'), '与时间轴上的「尾帧占位符」同一份数据：改这里徽章同步，拖图到徽章这里也同步。');
      out += pfCompRow('负面词（可选）', '<input type="text" data-act="gneg" value="' + esc(g.neg || '') + '" placeholder="不希望出现的元素，如 模糊、畸变、水印">', '写上不想出现的东西；留空即可，不懂不用填。');
      out += '</div>';
    } else if(videoTab === 'engine'){
      const e = g.engine;
      out += '<div class="pf-secbox">';
      out += pfSec('引擎与目录');
      out += pfCompRow('引擎程序', '<input type="text" data-act="gexe" value="' + esc(e.exePath || '') + '" placeholder="tela.exe 路径">' + browseBtn('browse-exe', '选 tela.exe'), '点「浏览…」选本机 tela.exe；换引擎版本时改这里。');
      const ffOk = window.__telaFfmpegOk !== false;
      out += pfCompRow('ffmpeg 程序', '<input type="text" data-act="gffmpeg" value="' + esc(ffOk ? (e.ffmpegPath || '') : '') + '" placeholder="ffmpeg.exe 路径">' + browseBtn('browse-ffmpeg', '选 ffmpeg.exe'), ffOk ? '波形提取、音频裁剪/编码等用到的 ffmpeg；换位置时在这里改。' : '默认路径未找到 ffmpeg.exe，请点「浏览…」选择本机 ffmpeg.exe。');
      out += pfCompRow('模型目录', '<input type="text" data-act="gmodelsDir" value="' + esc(e.modelsDir || '') + '" placeholder="ComfyUI models 目录">' + browseBtn('browse-modelsdir', '选模型根目录'), '主模型/LoRA/编码器/VAE 都放在这个目录下；点「浏览…」选文件夹。');
      out += pfCompRow('缓存目录', '<input type="text" data-act="gcache" value="' + esc(e.cacheDir || '') + '" placeholder="留空 = 默认">' + browseBtn('browse-cache', '选缓存文件夹'), '模型缓存放这里；路径建议全英文，留空用默认位置。');
      out += '</div>';
      out += '<div class="pf-secbox">';
      out += pfSec('性能与启动开关');
      out += '<div class="pf-comp-group">';
      out += pfCompRow('显存上限', '<select data-act="gvram">' + optList([['auto','自动（推荐，留余量给桌面）'],['unlimited','不限（可能占满显存）'],['80','用约 80% 显存'],['90','用约 90% 显存']], e.vramBudget) + '</select>', '自动最稳；选「不限」出片可能更快，但桌面和其他程序会卡。');
      out += pfCompRow('Spark 加速', '<select data-act="gspark">' + optList([['on','开（快，推荐）'],['off','关（慢一点，显存省一点）']], e.spark) + '</select>', '开启后出片明显更快；显存不够或画面异常时先关掉试试。');
      out += pfCompRow('采样预览', '<select data-act="gpreview">' + optList([['on','开（能看到进度预览）'],['off','关（省一点显存）']], e.preview) + '</select>', '开着能早点看到大致画面；省显存可关。');
      out += pfCompRow('预加载编解码器', '<select data-act="gpreload">' + optList([['auto','自动（推荐）'],['on','开（启动略慢、出片快）'],['off','关（启动快）']], e.preloadCodecs) + '</select>', '自动让程序自己决定；不懂保持自动。');
      out += pfCompRow('文本量化精度', '<select data-act="gtextquant">' + optList([['int8','int8（推荐，省显存）'],['w4a8','w4a8（更省、略损画质）'],['nvfp4a8','nvfp4a8（新卡）'],['auto','默认']], e.textQuant) + '</select>', 'int8 画质和显存最均衡；显存紧再降 w4a8。');
      out += pfCompRow('显卡编号', '<select data-act="ggpu">' + optList([['','自动（第 0 块）'],['0','第 0 块'],['1','第 1 块'],['2','第 2 块'],['3','第 3 块']], e.gpuIndex || '') + '</select>', '只有一块显卡就选「自动」；多卡时选要跑生成的那块。');
      out += '</div>';
      out += '</div>';
      out += '<div class="pf-secbox">';
      out += pfSec('服务与成片');
      out += pfCompRow('服务端口', '<input type="number" data-act="gport" min="1024" max="65535" value="' + esc(e.port) + '">', '本地服务端口号，默认 8765；被占用时换一个（如 8766）。');
      out += pfCompRow('成片画质 CRF', '<input type="number" data-act="gcrf" min="0" max="51" value="' + esc(e.crf) + '">', '数字越小画质越好、文件越大；12 接近无损，18 是常用清晰档。');
      out += pfCompRow('编码方式', '<select data-act="gencoder">' + optList([['libx264','libx264（通用，推荐）'],['nvenc','nvenc（N 卡硬件编码，快）']], e.encoder) + '</select>', '通用选 libx264；N 显卡想更快导出可选 nvenc。');
      out += pfCompRow('额外启动参数', '<input type="text" data-act="gextra" value="' + esc(e.extraArgs || '') + '" placeholder="例如 --spark-reblock-reuse on">', '高级选项，一般留空；填的内容会原样加到启动命令末尾。');
      out += '</div>';
    } else if(videoTab === 'model'){
      const p = g.profile;
      out += '<div class="pf-secbox">';
      out += pfSec('主模型与 LoRA');
      const ckList = telaModelsCache && telaModelsCache.diffusion_models ? telaModelsCache.diffusion_models : [p.checkpoint];
      if(ckList.indexOf(p.checkpoint) < 0) ckList.unshift(p.checkpoint);
      out += pfCompRow('主模型', '<select data-act="gmodel">' + optList(ckList.map(x => [x, x.split(/[\\/]/).pop()]), p.checkpoint) + '</select>' + browseBtn('browse-model', '选主模型文件'), '必须带 pruned 剪枝版，否则 tela 读不了；下拉列出的是模型目录里真实存在的主模型。');
      out += '<div class="lobe-card"><div class="lobe-head"><label>LoRA（加速 / 风格，可多行）</label><button type="button" class="pf-help" title="点击查看说明">ⓘ</button><button type="button" class="btn" data-act="lobe-add">＋ 添加</button></div>'
        + '<div class="pf-tip" hidden>每行 = 路径框 · 📁浏览 · 强度(0~2) · 启用开关 · ✕删除，真实写进 genParams.lobes / genParams.profile.loras，并传给后端启动参数；强度调高风格更明显，1 为标准；真正加载 LoRA 出片需模型后端读取这些参数。</div>'
        + '<div class="lobe-colhead"><span>#</span><span>路径</span><span>浏览</span><span>强度</span><span>开</span><span>删</span></div>'
        + '<div id="lobeList"></div></div>';
      out += '</div>';
      out += '<div class="pf-secbox">';
      out += pfSec('必需配套模型（缺一不可）');
      out += pfCompRow('文本编码器', '<input type="text" data-act="gte" value="' + esc(p.textEncoder || '') + '">' + browseBtn('browse-te', '选文本编码器'), '放 text_encoders 目录：qwen3vl_32b_minimax_h3_int8_convrot.safetensors');
      out += pfCompRow('视频 VAE', '<input type="text" data-act="gvae" value="' + esc(p.videoVae || '') + '">' + browseBtn('browse-vvae', '选视频 VAE'), '放 vae 目录：minimax_h3_video_vae_int8_convrot.safetensors');
      out += pfCompRow('音频 VAE', '<input type="text" data-act="gavae" value="' + esc(p.audioVae || '') + '">' + browseBtn('browse-avae', '选音频 VAE'), '放 vae 目录：minimax_h3_audio_vae_fp32.safetensors');
      const miss = [];
      if(!/pruned/i.test(p.checkpoint || '')) miss.push('主模型必须带 pruned 剪枝版 → diffusion_models/');
      TELA_DEFAULTS.required.forEach(([k, rel]) => { if(!p[k]) miss.push('缺少 ' + rel + ' → ' + rel.split('/')[0] + ' 目录'); });
      if(miss.length) out += '<div class="pf-warn">' + miss.map(esc).join('<br>') + '</div>';
      else out += '<div class="pf-tip" style="color:#4ec9b0">✓ 本机必需配套模型齐全，打开即可用。</div>';
      out += '</div>';
    } else if(videoTab === 'info'){
      out += '<div id="genInfoBody">' + genInfoFace() + '</div>';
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
    // 非提示词页（采样/引擎/模型/生成信息）也把 #scriptBox 保活在文档内的隐藏容器，
    // 否则 getElementById('scriptBox') 返回 null，点「▶ 运行」会误判提示词为空（存档 S.scriptText 其实有内容）
    if(sb && ((videoTab !== 'prompt') || (videoGroup !== 'gen'))){
      let keep = $id('scriptBoxKeep');
      if(!keep){ keep = document.createElement('div'); keep.id = 'scriptBoxKeep'; keep.hidden = true; document.body.appendChild(keep); }
      keep.appendChild(sb);
    }
    // 需求④：标签库若正搬在提示词子窗 #pfTagsDock 内，先救出避免被 pf.innerHTML 连坐销毁
    const pt = $id('panelTags');
    if(pt && pt.parentElement && pt.parentElement.id === 'pfTagsDock'){
      const rc = document.querySelector('.rightcol');
      if(rc) rc.appendChild(pt);
      else document.body.appendChild(pt);
      // 从快捷标签子窗救出后默认隐藏：只有提示词页且用户点开快捷标签图标时才在 dock 内显示，
      // 切到其它一级/二级页时不能变成右列独立窗占位
      pt.style.display = 'none';
    }
    const selN = window.tlUnits ? window.tlUnits().filter(u => u.members.some(m => m.sel)).length : 0;
    const multiBar = selN > 1
      ? '<div class="pf-multi-bar" data-multi-bar>已选 <b>' + selN + '</b> 个个体（视频 ' + S.clips.concat(S.clips2).filter(x => x.sel).length + ' · 音频 ' + S.auds.filter(x => x.sel).length + '）'
        + '<button type="button" class="btn" data-multi-act="copy">⧉ 复制</button>'
        + '<button type="button" class="btn" data-multi-act="del">🗑 删除</button>'
        + '<button type="button" class="btn" data-multi-act="clear">取消选择</button></div>'
      : '';
    const html = multiBar + (face === 'video' ? videoFace(selectedClip()) : face === 'audio' ? audioFace(curAud) : face === 'subs' ? subsFace(curSub) : propsFace());
    pf.innerHTML = html;
    bindFace(pf);
    if(selN > 1) pf.querySelectorAll('[data-multi-act]').forEach(b => {
      b.onclick = () => {
        const act = b.dataset.multiAct;
        if(act === 'del') deleteSelected();
        else if(act === 'copy') copyMultiSelected();
        else if(act === 'clear'){ S.clips.concat(S.clips2).forEach(x => { x.sel = false; }); S.auds.forEach(x => { x.sel = false; }); S.subs.forEach(x => { x.sel = false; }); layout(); renderFace(); }
      };
    });
    if(videoTab === 'info' && typeof window.renderGenInfo === 'function') window.renderGenInfo();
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
    let _caseFillBusy = false; // 案例填充期间屏蔽「手改清归属」逻辑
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
      const clearCaseTag = () => { if(_caseFillBusy) return; S._activeCaseTitle = ''; const cur = selectedClip(); if(cur && cur.caseTitle) delete cur.caseTitle; };
      if(sb.parentElement !== wrap) wrap.appendChild(sb);
      sb.hidden = false; sb.style.display = ''; // [hidden] 真隐藏曾压过内联 display:''，必须显式清属性
      if(!sb.value && promptText) sb.value = promptText; // 回填当前提示词（含 M2 镜像还原/用户编辑），不因切页丢失
      // 用户编辑实时同步 S.scriptText，供 M2 快照 buildSnapshot 落盘（视频提示词页 = 原提示词窗界面，不丢）
      sb.oninput = () => { S.scriptText = sb.value; clearCaseTag(); };
      const cc = selectedClip();
      if(cc){
        const g = window.ensureGenParams ? window.ensureGenParams(cc) : (cc.genParams = cc.genParams || {});
        // 双向接好不丢：片段已有独立 prompt 时优先回填，并同步到 #scriptBox；否则沿用当前提示词文本落回片段
        if(g.prompt) sb.value = g.prompt;
        else if(sb.value) g.prompt = sb.value;
        S.scriptText = sb.value;
        const sync = () => { g.prompt = sb.value; S.scriptText = sb.value; if(window.GenInfo) window.GenInfo.prompt = sb.value; clearCaseTag(); };
        sb.oninput = sync; sb.onchange = sync;
      }
      /* 提示词卡片头部：字数统计 · 粘贴 / 清空 / 恢复（清空先存一份，可一键找回，不影响原有 M2 落盘） */
      const pcard = wrap.closest('.pf-prompt-card') || pf;
      const cntEl = pcard.querySelector('[data-prompt-count]');
      const updCnt = () => { if(cntEl) cntEl.textContent = (sb.value || '').length + ' 字'; };
      let _promptUndo = sb.value;
      const setPromptVal = (v, msg) => { sb.value = v; try{ sb.dispatchEvent(new Event('input', { bubbles: true })); }catch{ if(sb.oninput) sb.oninput(); } updCnt(); if(msg) toast(msg); };
      updCnt();
      sb.addEventListener('input', updCnt);
      const pClear = pcard.querySelector('[data-act="prompt-clear"]');
      if(pClear) pClear.onclick = () => { if(!sb.value){ toast('提示词已经是空的'); return; } _promptUndo = sb.value; setPromptVal('', '已清空提示词（可点「恢复」找回）'); };
      const pRestore = pcard.querySelector('[data-act="prompt-restore"]');
      if(pRestore) pRestore.onclick = () => { if(sb.value === _promptUndo){ toast('当前已是最初的提示词'); return; } setPromptVal(_promptUndo, '已恢复清空前的提示词'); };
      const pPaste = pcard.querySelector('[data-act="prompt-paste"]');
      if(pPaste) pPaste.onclick = async () => {
        try {
          const t = await navigator.clipboard.readText();
          if(!t){ toast('剪贴板里没有文字'); return; }
          _promptUndo = sb.value;
          setPromptVal(sb.value ? (sb.value.replace(/\s*$/, '') + '\n' + t) : t, '已粘贴剪贴板文字');
        } catch { toast('浏览器不让读剪贴板，请用 Ctrl+V 粘贴到框里'); }
      };
    }
    // 需求④：右下角「快捷输入标签」图标 → 从提示词面板下方弹起标签库子窗（面板内、高度可拖、可收起）
    const qBtn = pf.querySelector('[data-act="quick-tags"]'), dock = pf.querySelector('#pfTagsDock');
    if(qBtn && dock){
      const renderDock = () => {
        const pt = $id('panelTags');
        if(_promptTagsOpen && pt){
          if(window.PaneWins) window.PaneWins.tagsVisible(false); // 收起独立标签窗与拖线，统一由提示词子窗托管
          if(pt.parentElement !== dock) dock.appendChild(pt);
          pt.style.display = ''; dock.hidden = false;
          dock.style.height = _promptTagsH + 'px';
          qBtn.classList.add('on');
        } else {
          dock.hidden = true; qBtn.classList.remove('on');
          if(pt && pt.parentElement === dock){
            const rc = document.querySelector('.rightcol');
            if(rc) rc.appendChild(pt);
            pt.style.display = 'none';
          }
        }
      };
      qBtn.onclick = () => { _promptTagsOpen = !_promptTagsOpen; renderDock(); };
      renderDock();
      const handle = dock.querySelector('#pfTagsHandle');
      if(handle) handle.onpointerdown = ev => {
        ev.preventDefault();
        const y0 = ev.clientY, h0 = dock.getBoundingClientRect().height;
        const mv = e => {
          const maxH = Math.max(80, Math.round(pf.getBoundingClientRect().height * 0.8));
          _promptTagsH = Math.max(80, Math.min(maxH, Math.round(h0 + y0 - e.clientY)));
          dock.style.height = _promptTagsH + 'px';
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      };
    }
    // MiniMax H3 优质提示词案例：底部 ❖ → 上方浮窗（复刻图片案例：方形缩略图/待生成、悬停看全文、点击填入）
    const caseBtn = pf.querySelector('[data-act="prompt-cases"]'), casePop = pf.querySelector('#pfCasesPop');
    if(caseBtn && casePop){
      const cases = window.H3_PROMPT_CASES || [];
      let curCase = null;
      const showCasePrev = item => {
        curCase = item || null;
        const txt = casePop.querySelector('.tpl-prev-text'), ttl = casePop.querySelector('.tpl-prev-title');
        if(ttl) ttl.textContent = curCase ? ('完整提示词 · ' + curCase.t) : '完整提示词预览';
        if(txt){ txt.textContent = curCase ? ('【英文原版】\n' + curCase.p + (curCase.pzh ? '\n\n【中文对照】\n' + curCase.pzh : '')) : '把鼠标移到案例上查看完整提示词，点击案例即可填入。'; txt.scrollTop = 0; }
      };
      const renderCases = () => {
        casePop.innerHTML = '';
        const head = document.createElement('div'); head.className = 'tpl-head';
        head.innerHTML = '<span></span><span>H3 视频案例 · 点击填入</span>';
        head.firstChild.textContent = 'MiniMax H3 提示词案例（' + cases.length + '）';
        casePop.appendChild(head);
        const list = document.createElement('div'); list.className = 'tpl-list';
        cases.forEach((item, idx) => {
          const row = document.createElement('div'); row.className = 'tpl-item'; row.dataset.idx = String(idx); row.tabIndex = 0;
          const thumb = document.createElement('div'); thumb.className = 'tpl-thumb';
          const cover = (S.caseCovers && S.caseCovers[item.t]) || '';
          if(cover){ const im = document.createElement('img'); im.alt = ''; im.src = cover; thumb.appendChild(im); }
          else thumb.textContent = '待生成';
          const meta = document.createElement('div'); meta.className = 'tpl-meta';
          const title = document.createElement('div'); title.className = 'tpl-title'; title.textContent = item.t;
          const desc = document.createElement('div'); desc.className = 'tpl-desc'; desc.textContent = item.s || item.p;
          meta.appendChild(title); meta.appendChild(desc);
          row.appendChild(thumb); row.appendChild(meta);
          row.addEventListener('mouseenter', () => showCasePrev(item));
          row.addEventListener('focus', () => showCasePrev(item));
          const fill = () => {
            const sb = $id('scriptBox');
            _caseFillBusy = true;
            try {
              if(sb){ sb.value = item.p; sb.dispatchEvent(new Event('input', { bubbles:true })); sb.dispatchEvent(new Event('change', { bubbles:true })); }
              S.scriptText = item.p; S._activeCaseTitle = item.t;
              const cur = selectedClip(); if(cur) cur.caseTitle = item.t; // 归属到片段，避免切换片段/手改后错配
              const cntEl2 = pf.querySelector('.pf-prompt-card [data-prompt-count]') || pf.querySelector('[data-prompt-count]'); if(cntEl2) cntEl2.textContent = item.p.length + ' 字';
            } finally { _caseFillBusy = false; }
            casePop.hidden = true; caseBtn.classList.remove('on');
            toast('已填入案例「' + item.t + '」提示词，生成后会自动显示预览图');
          };
          row.addEventListener('click', fill);
          row.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); fill(); } });
          list.appendChild(row);
        });
        casePop.appendChild(list);
        const prev = document.createElement('div'); prev.className = 'tpl-preview';
        prev.innerHTML = '<div class="tpl-prev-bar"><span class="tpl-prev-title">完整提示词预览</span><button type="button" class="tpl-copy">复制</button></div><div class="tpl-prev-text"></div>';
        prev.querySelector('.tpl-copy').onclick = e => {
          e.stopPropagation();
          if(!curCase) return toast('先悬停到一个案例上再点复制');
          const done = () => toast('已复制提示词');
          if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(curCase.p).then(done, () => toast('复制失败，请手动选中复制'));
          else toast('复制失败，请手动选中复制');
        };
        casePop.appendChild(prev);
        showCasePrev(null);
      };
      caseBtn.onclick = () => {
        const open = casePop.hidden;
        if(open && _promptTagsOpen && qBtn) qBtn.click(); // 与标签库互斥
        if(open) renderCases();
        casePop.hidden = !open;
        caseBtn.classList.toggle('on', open);
      };
      (pf.querySelector('.pf-prompt-card') || pf).addEventListener('click', ev => {
        if(casePop.hidden) return;
        if(casePop.contains(ev.target) || caseBtn.contains(ev.target)) return;
        casePop.hidden = true; caseBtn.classList.remove('on');
      });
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
    // 排版 v2：ⓘ 说明折叠——行尾 ⓘ 点击展开/收起紧随其后的 .pf-tip（pfRow 与 lobe-head 同规则）
    pf.querySelectorAll('.pf-help').forEach(h => { h.onclick = () => { const host = h.closest('.pf-row,.lobe-head'); const t = host && host.nextElementSibling; if(t && t.classList.contains('pf-tip')){ t.hidden = !t.hidden; h.classList.toggle('open', !t.hidden); } }; });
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
      /* ---- 小肥猴 H3-tela 三页参数：全部真实落 c.genParams（request/engine/profile），随 S 快照持久化 ---- */
      if(act === 'gprompt'){ el.oninput = () => { const c = selectedClip(); if(c) gp().prompt = el.value; }; return; }
      // 采样预设一键自动填下面全部采样字段
      if(act === 'gpreset'){
        el.onchange = () => { const g = gp(), P = TELA_DEFAULTS.presets[el.value]; if(!P) return;
          Object.assign(g.request, { preset: el.value, sampler: P.sampler, steps: P.steps, cfg: P.cfg, knots: P.knots, shiftVideo: P.shiftVideo, shiftAudio: P.shiftAudio, guidance: P.guidance, slg: P.slg });
          renderFace(); toast('已套用「' + P.label + '」'); };
        return;
      }
      /* —— 与时间轴胶囊/片段双向联动的四组字段 —— */
      if(act === 'gratio'){
        el.onchange = () => {
          const c = selectedClip(); if(!c) return;
          const g = gp(), list = sizesForRatio(el.value);
          g.ratio = el.value;
          g.request.size = list[0]; // 换比例→过滤画幅并自动选合法值
          syncClipFromGen(c); renderFace();
          toast('比例已改 ' + el.value + ' · 画幅同步为 ' + list[0] + '，时间轴胶囊已更新');
        };
        return;
      }
      if(act === 'gres'){
        el.onchange = () => {
          const c = selectedClip(); if(!c) return;
          const g = gp(), m = /^(\d+)x(\d+)$/i.exec(el.value); if(!m) return;
          g.request.size = m[1] + 'x' + m[2]; // 改画幅→比例自动跟着变
          syncClipFromGen(c); renderFace();
          toast('画幅已改 ' + g.request.size + ' · 比例同步为 ' + g.ratio);
        };
        return;
      }
      if(act === 'gdur'){
        el.onchange = () => {
          const c = selectedClip(); if(!c) return;
          const g = gp(), f0 = parseInt(el.value, 10); if(!(f0 > 0)) return;
          const f = Math.min(360, f0);
          if(f0 > 360) toast('模型最长 15 秒，已按 15 秒限制');
          g.request.frames = f;
          syncClipFromGen(c); // c.dur = frames/24 + layout()
          renderFace();
          toast('时长已改 ' + (f / 24).toFixed(2) + ' 秒（' + f + ' 帧），时间轴已同步');
        };
        return;
      }
      if(act === 'gaudio'){
        el.onchange = () => {
          const c = selectedClip(); if(!c) return;
          const g = gp();
          if(c.driveAudio){ g.request.audio = 'none'; g.sound = false; renderFace(); return; }
          if(el.value === 'forced' && !canForcedAudio(c)){
            g.request.audio = 'generate'; g.sound = true; renderFace();
            toast('没有参考视频，原声用不了，已自动改为生成声音'); return;
          }
          g.request.audio = el.value; g.sound = el.value !== 'none';
          syncClipFromGen(c); renderFace();
          toast('声音模式：' + (el.value === 'generate' ? '🔊 生成声音' : el.value === 'none' ? '🔇 无声' : '🎵 原声'));
        };
        return;
      }
      if(act === 'gfirst' || act === 'glast'){
        const side = act === 'gfirst' ? 'headSlot' : 'tailSlot';
        const commit = () => {
          const c = selectedClip(); if(!c) return;
          const g = gp(), v = el.value.trim();
          g.request[act === 'gfirst' ? 'firstFrame' : 'lastFrame'] = v;
          c[side] = c[side] || { img: null, source: null };
          c[side].img = v || null; c[side].source = v ? 'manual' : null;
          if(c.genMode !== undefined && window.TelaSlots && TelaSlots.getClipGenMode) c.genMode = TelaSlots.getClipGenMode(c);
          if(window.renderClips) window.renderClips();
          if(window.updateGenChip) window.updateGenChip();
          if(window.TelaStore) TelaStore.markDirty();
        };
        el.onchange = commit; el.oninput = commit;
        return;
      }
      // 字段到 genParams 的统一映射：目标对象 + 键名 + 数值类型
      const GP_MAP = {
        gsampler: ['request','sampler',0], gsteps: ['request','steps',1], gcfg: ['request','cfg',2],
        gknots: ['request','knots',0], gshv: ['request','shiftVideo',2], gsha: ['request','shiftAudio',2],
        gguidance: ['request','guidance',0], gslg: ['request','slg',0], gseed: ['request','seed',1],
        gres: ['request','size',0], gdur: ['request','frames',1], gaudio: ['request','audio',0],
        gfirst: ['request','firstFrame',0], glast: ['request','lastFrame',0], gneg: ['', 'neg', 0],
        gexe: ['engine','exePath',0], gmodelsDir: ['engine','modelsDir',0], gcache: ['engine','cacheDir',0],
        gffmpeg: ['engine','ffmpegPath',0],
        gvram: ['engine','vramBudget',0], gspark: ['engine','spark',0], gpreview: ['engine','preview',0],
        gpreload: ['engine','preloadCodecs',0], gtextquant: ['engine','textQuant',0], ggpu: ['engine','gpuIndex',0],
        gport: ['engine','port',1], gcrf: ['engine','crf',1], gencoder: ['engine','encoder',0], gextra: ['engine','extraArgs',0],
        gmodel: ['profile','checkpoint',0], gte: ['profile','textEncoder',0], gvae: ['profile','videoVae',0], gavae: ['profile','audioVae',0]
      };
      if(GP_MAP[act]){
        const [box, key, num] = GP_MAP[act];
        const write = () => {
          const g = gp();
          let v = el.value;
          if(num === 1) v = parseInt(v, 10); else if(num === 2) v = parseFloat(v);
          if(num && !Number.isFinite(v)) v = null;
          if(box) g[box][key] = v; else g[key] = v;
          // 同步旧字段别名，兼容已有老断言/老读法
          const OLD = { gsampler:'sampler', gsteps:'steps', gcfg:'cfg', gres:'res', gdur:'durRange', gshv:'shiftVideo', gsha:'shiftAudio', gcrf:'crf', gmodel:'modelPath', gvae:'vaePath', gexe:'exePath' };
          if(OLD[act]) g[OLD[act]] = v;
          if(window.TelaStore) TelaStore.markDirty();
        };
        el.onchange = write;
        if(el.tagName === 'TEXTAREA' || el.type === 'text') el.oninput = write;
        if(act === 'gmodel') el.onchange = () => { write(); renderFace(); };
        return;
      }
      // 真实文件/目录选择框（运行时创建 input 并 click；不依赖任何死元素）
      const BROWSE_MAP = {
        'browse-exe': ['file', 'gexe'], 'browse-modelsdir': ['dir', 'gmodelsDir'], 'browse-cache': ['dir', 'gcache'],
        'browse-ffmpeg': ['file', 'gffmpeg'],
        'browse-model': ['file', 'gmodel'], 'browse-te': ['file', 'gte'], 'browse-vvae': ['file', 'gvae'],
        'browse-avae': ['file', 'gavae'], 'browse-first': ['file', 'gfirst'], 'browse-last': ['file', 'glast']
      };
      if(BROWSE_MAP[act]){
        el.onclick = () => {
          const [kind, target] = BROWSE_MAP[act];
          openNativePicker(kind, path => {
            const t = pf.querySelector('[data-act="' + target + '"]');
            if(t){ t.value = path; t.dispatchEvent(new Event('change', { bubbles: true })); }
          });
        };
        return;
      }
      if(act === 'lobe-add'){ el.onclick = () => { const g = gp(); if(!Array.isArray(g.profile.loras)) g.profile.loras = []; g.profile.loras.push({ path: '', strength: 1, on: true }); g.lobes = g.profile.loras; renderFace(); }; return; }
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
    pf.querySelectorAll('[data-pgroup]').forEach(b => { b.onclick = () => { if(b.dataset.pgroup !== 'gen') _promptTagsOpen = false; openVideoGroup(b.dataset.pgroup); }; });
    pf.querySelectorAll('[data-vtab]').forEach(b => {
      b.onclick = () => {
        _promptTagsOpen = false; // 底部快捷标签默认关闭，只有用户主动点图标才弹出
        videoTab = b.dataset.vtab;
        renderFace();
        if(window.PaneWins) window.PaneWins.tagsVisible(false); // 标签库由提示词子窗统一托管，不另开独立窗
      };
    });
    const ll = pf.querySelector('#lobeList');
    if(ll){
      ll.innerHTML = '';
      const g = gp();
      if(!Array.isArray(g.profile.loras)) g.profile.loras = [];
      g.lobes = g.profile.loras; // 兼容老字段读法
      g.profile.loras.forEach((lobe, i) => {
        const r = document.createElement('div');
        r.className = 'pf-row lobe-row';
        /* G4 返修：Lora 行控件此前只有 data-lobe-* 属性（按 [data-act] 扫 = 0 命中）；现补 data-act 别名 + 类名 + 行序标签，
           并把 oninput/onchange 同绑（只发 change 也要落数据），一行内五件套：路径框 · 浏览… · 强度 · 启用开关 · 删除 */
        r.innerHTML = '<span class="lobe-tag" title="第 ' + (i + 1) + ' 行 Lora">L' + (i + 1) + '</span>'
      + '<input type="text" class="lobe-path" data-act="lobe-path-' + i + '" data-lobe="' + i + '" value="' + esc(lobe.path || '') + '" placeholder="lora 路径（.safetensors）" title="' + esc(lobe.path || '') + '">'
      + '<button type="button" class="btn lobe-browse" data-act="lobe-browse-' + i + '" data-lobe-browse="' + i + '" title="📁 选 Lora 文件">📁</button>'
      + '<input type="number" class="lobe-str" data-act="lobe-strength-' + i + '" data-lobe-str="' + i + '" min="0" max="2" step="0.05" value="' + (lobe.strength != null ? lobe.strength : 1) + '" title="强度 0~2">'
          + '<input type="checkbox" class="lobe-on" data-act="lobe-on-' + i + '" data-lobe-on="' + i + '"' + (lobe.on !== false ? ' checked' : '') + ' title="启用这行 Lora">'
          + '<button type="button" class="rst lobe-del" data-act="lobe-del-' + i + '" data-lobe-del="' + i + '" title="删除这行 Lora">✕</button>';
        ll.appendChild(r);
      });
      ll.querySelectorAll('[data-lobe]').forEach(inp => { const commit = () => { g.profile.loras[+inp.dataset.lobe].path = inp.value.trim(); }; inp.oninput = commit; inp.onchange = commit; });
      ll.querySelectorAll('[data-lobe-browse]').forEach(b => { b.onclick = () => openNativePicker('file', p => { g.profile.loras[+b.dataset.lobeBrowse].path = p; renderFace(); }); });
      ll.querySelectorAll('[data-lobe-str]').forEach(inp => { const commit = () => { g.profile.loras[+inp.dataset.lobeStr].strength = Math.max(0, Math.min(2, parseFloat(inp.value) || 1)); }; inp.oninput = commit; inp.onchange = commit; });
      ll.querySelectorAll('[data-lobe-on]').forEach(inp => { inp.onchange = () => { g.profile.loras[+inp.dataset.lobeOn].on = inp.checked; }; });
      ll.querySelectorAll('[data-lobe-del]').forEach(b => { b.onclick = () => { g.profile.loras.splice(+b.dataset.lobeDel, 1); renderFace(); }; });
    }
  }
  /* 运行时创建原生 input[type=file] / webkitdirectory 并 click——真开系统文件/目录选择框，不依赖死元素 */
  function openNativePicker(kind, onPick){
    const inp = document.createElement('input');
    inp.type = 'file';
    if(kind === 'dir') inp.setAttribute('webkitdirectory', '');
    else inp.accept = '.exe,.bat,.cmd,.safetensors,.gguf,.pt,.png,.jpg,.jpeg,.webp';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(inp);
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      const p = f ? (f.path || (kind === 'dir' ? (f.webkitRelativePath ? f.webkitRelativePath.split('/')[0] : '') : f.name)) : '';
      if(p) onPick(kind === 'dir' && !f.path ? prompt('目录选择框仅返回相对名，请粘贴完整目录路径：', p) || p : p);
      inp.remove();
    };
    inp.click();
    setTimeout(() => { if(inp.parentNode) inp.remove(); }, 60000);
  }
  /* ================= 生成信息（「AI生成 → 生成信息」二级菜单） =================
   * 原「查看真实命令」「用这套参数生成」两按钮退役，其信息全部集中在此页；
   * 真实生成由时间轴顶行「▶ 运行」触发（run.js），状态写到 window.GenInfo 后由本页实时展示。 */
  window.GenInfo = window.GenInfo || {
    status: 'idle', prompt: '', cmd: [], request: null, log: '', out: '', sidecar: '', dur: null, wallMs: null, updatedAt: ''
  };
  function genInfoFace(){
    const gi = window.GenInfo;
    const statusTxt = { idle: '空闲 · 等待运行', running: '运行中 · 真实生成中，请稍候…', done: '完成 · 视频已落盘并更新当前片段', error: '失败 · 见下方错误' }[gi.status] || gi.status;
    const statusCls = gi.status === 'done' ? '#4ec9b0' : gi.status === 'error' ? '#f87171' : gi.status === 'running' ? '#fbbf24' : 'var(--dim)';
    const rowTxt = (label, val) => '<div class="pf-row"><label>' + label + '</label><span class="val-txt" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(val || '') + '">' + esc(val || '—') + '</span></div>';
    let out = '<div class="pf-secbox"><div class="pf-sec">生成状态</div>'
      + '<div class="pf-row"><label>状态</label><span class="val-txt" id="genInfoStatus" style="color:' + statusCls + '">' + esc(statusTxt) + '</span></div>'
      + rowTxt('输出路径', gi.out)
      + rowTxt('同名 JSON', gi.sidecar)
      + rowTxt('视频时长', gi.dur != null ? (Number(gi.dur).toFixed(2) + ' 秒') : '')
      + rowTxt('耗时', gi.wallMs != null ? ((Number(gi.wallMs) / 1000).toFixed(1) + ' 秒') : '')
      + '<div class="pf-note">点时间轴顶行「▶ 运行」开始真实生成：提示词以「提示词」页当前内容为准，生成结果落素材库总路径下的「视频」文件夹，并原地更新当前时间轴片段、刷新媒体架。</div>'
      + '</div>';
    out += '<div class="pf-secbox"><div class="pf-sec">启动命令</div>'
      + '<pre id="genInfoCmd" style="margin:0;white-space:pre-wrap;word-break:break-all;font-size:10px;color:var(--dim);max-height:150px;overflow:auto">' + esc((gi.cmd || []).join(' ') || '运行后显示真实启动命令') + '</pre></div>';
    out += '<div class="pf-secbox"><div class="pf-sec">请求参数</div>'
      + '<pre id="genInfoReq" style="margin:0;white-space:pre-wrap;word-break:break-all;font-size:10px;color:var(--dim);max-height:170px;overflow:auto">' + esc(gi.request ? JSON.stringify(gi.request, null, 1) : '运行后显示真实请求参数') + '</pre></div>';
    out += '<div class="pf-secbox"><div class="pf-sec">运行日志</div>'
      + '<pre id="genInfoLog" style="margin:0;white-space:pre-wrap;word-break:break-all;font-size:10px;color:var(--dim);max-height:200px;overflow:auto">' + esc(gi.log || '暂无日志') + '</pre></div>';
    out += '<div class="pf-secbox"><div class="pf-sec">历史运行日志（落盘 · 参数与失败原因永久留存）</div>'
      + '<pre id="genInfoHistory" style="margin:0;white-space:pre-wrap;word-break:break-all;font-size:10px;color:var(--dim);max-height:220px;overflow:auto">加载中…</pre></div>';
    return out;
  }
  window.renderGenInfo = function(){
    const pf = $id('paramFace');
    const box = pf && pf.querySelector('#genInfoBody');
    if(box) box.innerHTML = genInfoFace();
    // 落盘运行日志（每次运行的完整参数、命令、输出、错误）；失败原因可回看
    if(location.protocol !== 'file:'){
      fetch('/api/qwen-studio/tela-gen', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ action:'runlog', limit:10 }) })
        .then(r => r.ok ? r.json() : null).then(j => {
          const el = $id('genInfoHistory'); if(!el || !j || !j.ok) return;
          const rows = j.rows || [];
          el.textContent = rows.length ? rows.map((x, i) => {
            const tag = x.ok ? '成功' : '失败';
            const head = '#' + (i + 1) + ' [' + (x.ts || '') + '] ' + tag + ' · ' + (x.wallMs != null ? ((x.wallMs / 1000).toFixed(1) + 's') : '');
            const lines = [head, '提示词：' + String(x.prompt || '').slice(0, 180), '输出：' + (x.outputPath || '—')];
            if(x.error) lines.push('错误：' + x.error);
            if(x.stderr) lines.push('stderr：' + String(x.stderr).slice(-400));
            return lines.join('\n');
          }).join('\n\n') : '暂无运行记录（点「▶ 运行」后自动写入 config/tela-director-runlog.jsonl）';
        }).catch(() => { const el = $id('genInfoHistory'); if(el) el.textContent = '运行日志读取失败（后端可能未重载）'; });
    }
  };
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
    if(c.driveAudio && nd > c.dur + 0.005){
      nd = c.dur;
      toast('音频驱动模式不能拉长，只能缩短（缩短会同时裁切音频，作为视频生成时长）');
    }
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
    const refs = window.tlSelectedRefs ? window.tlSelectedRefs() : [];
    if(refs.length > 1){
      if(window.pushUndo) window.pushUndo('批量删除 ' + refs.length + ' 项');
      const cset = new Set(refs.filter(x => x.kind === 'clip').map(x => x.ref));
      const aset = new Set(refs.filter(x => x.kind === 'aud').map(x => x.ref));
      const sset = new Set(refs.filter(x => x.kind === 'sub').map(x => x.ref));
      S.clips = S.clips.filter(x => !cset.has(x));
      S.clips2 = S.clips2.filter(x => !cset.has(x));
      if(!S.clips2.length) S.createV2 = false;
      S.auds = S.auds.filter(x => !aset.has(x));
      S.subs = S.subs.filter(x => !sset.has(x));
      curClip = null; curAud = null; curSub = null;
      layout();
      if(face === 'video'){ if(selectedClip()){ curClip = selectedClip(); renderFace(); } else showFace('props'); }
      toast('已删除选中的 ' + refs.length + ' 项');
      return true;
    }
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
    // 空视频占位符 + 已绑驱动音频 → 驱动音频本身就是独立音频文件，无需后端 ffmpeg 导出
    function splitAudioFromPh(c){
      const da = c && c.driveAudio;
      if(!da || !da.url) return toast('先给空素材绑定音频驱动（把音频卡拖到空素材上）');
      const lane = Math.max(0, ...(S.auds || []).map(a => Number(a.lane) || 0)) + 1;
      const dur = (Number.isFinite(da.dur) && da.dur > 0) ? da.dur : c.dur;
      const item = { id: uid(), start: c.start, dur, vol: 1, name: (da.name || '驱动音频') + '·分离音频',
        url: da.url, srcId: 'split-' + c.id, srcDur: da.dur || c.dur, lane, sel: true };
      if(window.pushUndo) pushUndo('分离音频（空素材驱动音频）');
      S.auds.push(item);
      // 解除驱动绑定，避免同一音频既当驱动又独立在音频轨重复发声；占位符时长保持
      delete c.driveAudio;
      if(window.TLEnsureAudLanes) window.TLEnsureAudLanes();
      const gid = 'g' + String(Date.now()).slice(-8);
      c.groupId = gid; item.groupId = gid;
      if(window.TelaStore && TelaStore.toAssets){
        S.all = S.all || [];
        if(!S.all.some(a => a.url === item.url)) S.all.unshift({ id: 'split-' + c.id, kind: 'aud', name: item.name, url: item.url, dur: item.dur });
      }
      [S.clips, S.clips2].forEach(x => x.forEach(z => { z.sel = (z === c); }));
      S.auds.forEach(x => { x.sel = (x === item); });
      S.subs.forEach(x => { x.sel = false; });
      layout();
      if(window.TlGroups && window.TlGroups.paintGroups) window.TlGroups.paintGroups();
      if(window.updateGenChip) window.updateGenChip();
      renderFace();
      if(window.TelaStore && TelaStore.markDirty) TelaStore.markDirty();
      toast('已从空视频素材的驱动音频分离到「音频轨 ' + (lane + 1) + '」· 已解除驱动绑定并自动建组');
    }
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
      ...(window.TlGroups ? [
        { ic: '♫', t: '分离音频',
          dis: c.ph ? !(c.driveAudio && c.driveAudio.url) : !(c.versions && c.versions[c.cur]),
          f: () => c.ph ? splitAudioFromPh(c) : window.TlGroups.splitAudio(c) },
        window.TlGroups.groupMenuItem()
      ] : []),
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
    const a = S.auds.find(x => x.id === id) || null; curAud = a;
    if(window.tlSelectUnits) window.tlSelectUnits(a ? [window.tlUnitOf(a)] : [], 'replace');
    if(a){ curClip = null; curSub = null; }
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
  function copyMultiSelected(){
    const refs = window.tlSelectedRefs ? window.tlSelectedRefs() : [];
    if(refs.length < 2){ const c = selectedClip(); if(c) copyClip(c); return; }
    S._copy = {
      kind: 'batch',
      clips: refs.filter(x => x.kind === 'clip').map(x => Object.assign({}, x.ref)),
      auds: refs.filter(x => x.kind === 'aud').map(x => Object.assign({}, x.ref))
    };
    toast('已复制 ' + refs.length + ' 项（Ctrl+V 粘贴到时间轴末尾）');
  }
  function pasteMulti(){
    const cp = S._copy; if(!cp || cp.kind !== 'batch') return false;
    if(tkLocked('v1')){ toast(tkLockName('v1')); return true; }
    const clipRefs = cp.clips || [], audRefs = cp.auds || [];
    const minC = clipRefs.length ? Math.min.apply(null, clipRefs.map(c => c.start)) : 0;
    const minA = audRefs.length ? Math.min.apply(null, audRefs.map(a => a.start)) : 0;
    const base = S.total;
    if(window.pushUndo) window.pushUndo('批量粘贴 ' + (clipRefs.length + audRefs.length) + ' 项');
    S.clips.concat(S.clips2).forEach(x => { x.sel = false; }); S.auds.forEach(x => { x.sel = false; });
    clipRefs.forEach(c => S.clips.push(Object.assign({}, c, { id: uid(), start: Math.round((base + c.start - minC) * 1000) / 1000, sel: true, versions: (c.versions || []).slice(), tags: (c.tags || []).slice() })));
    if(S.clips.length) packMain();
    audRefs.forEach(a => S.auds.push(Object.assign({}, a, { id: uid(), start: Math.round((base + a.start - minA) * 1000) / 1000, sel: true })));
    layout(); renderFace();
    toast('已粘贴 ' + (clipRefs.length + audRefs.length) + ' 项到时间轴末尾');
    return true;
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
    if(location.protocol !== 'file:') fetch('/api/qwen-studio/tela-gen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'models' }) })
      .then(r => r.json()).then(j => { if(j && j.ok && j.models) telaModelsCache = j.models; }).catch(() => {});
    if(location.protocol !== 'file:') fetch('/api/qwen-studio/tela-gen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'defaults' }) })
      .then(r => r.json()).then(j => { if(j && j.ok && j.defaults){ window.__telaFfmpegOk = j.defaults.ffmpegOk !== false; if(videoGroup === 'gen' && videoTab === 'engine') renderFace(); } }).catch(() => {});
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
      if(ctrl && (e.key === 'c' || e.key === 'C')){ if(window.tlSelectedRefs && window.tlSelectedRefs().length > 1){ copyMultiSelected(); e.preventDefault(); return; } const c = selectedClip(); if(c && S.clips.filter(x => x.sel).length === 1) copyClip(c); return; }
      if(ctrl && (e.key === 'v' || e.key === 'V')){ if(S._copy && S._copy.kind === 'batch'){ if(pasteMulti()) e.preventDefault(); return; } if(S._copy){ pasteClip(); e.preventDefault(); } return; }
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
    captureCaseCover: (url, clip) => { // 用案例生成视频后抓首帧作方形缩略图，随导演台存档持久（零后端改动）
    const title = clip ? (clip.caseTitle || '') : (S._activeCaseTitle || '');
    if(!title || !url) return;
    if(clip && clip.caseTitle) delete clip.caseTitle;
    S._activeCaseTitle = '';
    try {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      let done = false;
      const draw = () => {
        if(done) return; done = true;
        try {
          const c = document.createElement('canvas'); c.width = 96; c.height = 96;
          const g = c.getContext('2d');
          const vw = v.videoWidth || 96, vh = v.videoHeight || 96, s = Math.min(vw, vh);
          g.drawImage(v, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, 96, 96);
          S.caseCovers = S.caseCovers || {};
          S.caseCovers[title] = c.toDataURL('image/png');
          if(window.TelaStore && window.TelaStore.markDirty) window.TelaStore.markDirty();
          toast('案例「' + title + '」预览图已保存');
        } catch(e){ if(window.console) console.warn('案例封面抓帧失败', e); }
      };
      v.onloadeddata = draw;
      v.onerror = () => { done = true; };
      v.src = url;
    } catch(e){ }
  },
  refreshFace: () => renderFace(), // T2：音频静音/字幕字号等顶行图标改完数据后刷新右面板回显（旧「脚本面」已删除，恒刷新）
    syncSampleFromClip: (c) => { // 播放头/时间轴裁剪/首尾帧占位符变化 → 只刷新采样页联动控件，不重建 DOM
      if(!c || face !== 'video' || videoGroup !== 'gen' || videoTab !== 'sample') return;
      const pf = $id('paramFace'); if(!pf) return;
      const g = syncGenFromClip(c), r = g && g.request; if(!r) return;
      const set = (act, val) => { const e = pf.querySelector('[data-act="' + act + '"]'); if(e && e.value !== String(val)) e.value = String(val); };
      set('gratio', g.ratio || '16:9');
      const list = sizesForRatio(g.ratio || '16:9');
      const szEl = pf.querySelector('[data-act="gres"]');
      if(szEl){
        const want = list.indexOf(r.size) >= 0 ? r.size : list[0];
        if(szEl.dataset.ratio !== g.ratio){ szEl.innerHTML = optList(list.map(s => [s, s.replace('x', '×')]), want); szEl.dataset.ratio = g.ratio; }
        if(szEl.value !== want) szEl.value = want;
      }
      const frames = Math.round((Number(c.dur) || 0) * 24);
      const duEl = pf.querySelector('[data-act="gdur"]');
      if(duEl){
        const vals = [...duEl.options].map(o => Number(o.value));
        if(vals.indexOf(frames) < 0){ const o = document.createElement('option'); o.value = frames; o.textContent = '实测 ' + (c.dur || 0).toFixed(2) + ' 秒（' + frames + ' 帧）'; duEl.appendChild(o); }
        if(duEl.value !== String(frames)) duEl.value = String(frames);
      }
      set('gaudio', r.audio); set('gfirst', (c.headSlot && c.headSlot.img) || ''); set('glast', (c.tailSlot && c.tailSlot.img) || '');
    },
    applyGenPatch: (patch, c) => { // 胶囊浮窗 → 单一数据源统一写入，并同步时间轴/胶囊/采样页/浮窗
      c = c || selectedClip(); if(!c) return;
      const g = gp(), r = g.request;
      if(patch.reset){
        c.genParams = {}; const fresh = gp();
        Object.assign(r, fresh.request);
        g.ratio = fresh.ratio; g.width = fresh.width; g.height = fresh.height; g.sound = fresh.sound;
      }
      if(patch.ratio){
        const map = window.TELA_GEN_BASE || {};
        const list = map[patch.ratio] || [String(patch.ratio).replace(':', 'x')];
        r.size = list[0]; // 换比例→合法画幅首档
      }
      if(patch.size) r.size = patch.size;
      if(patch.seconds != null){
        const sec = Math.max(1, Math.min(15, Number(patch.seconds) || 5)); // 模型硬上限 15 秒
        let f = Math.min(360, 5 + 17 * Math.ceil((sec * 24 - 5) / 17)); // 5+17k 帧规律，钳 360 帧
        if(c.driveAudio && f > Math.round(c.dur * 24)){
          f = Math.round(c.dur * 24);
          toast('音频驱动模式不能拉长，只能缩短（缩短会同时裁切音频，作为视频生成时长）');
        }
        r.frames = f;
      }
      if(patch.audio !== undefined){
        if(c.driveAudio) r.audio = 'none';
        else if(patch.audio === 'forced' && !canForcedAudio(c)){ r.audio = 'generate'; toast('没有参考视频，原声用不了，已自动改为生成声音'); }
        else r.audio = patch.audio;
      }
      syncClipFromGen(c); // c.dur / headSlot / tailSlot / renderClips / updateGenChip / markDirty
      if(face === 'video' && videoGroup === 'gen' && videoTab === 'sample') renderFace();
      if(window.updateGenPop) window.updateGenPop(c);
    },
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
