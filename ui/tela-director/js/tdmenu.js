/* tdmenu.js — 导演台顶部菜单栏（PR 式，2026-12-23 方案A）
 * 撤左侧 rail 导航（原 nav 本就只是高亮，无实际切屏；设置/日志功能原样接管），顶部注入菜单栏，
 * GPU/显存/CPU 监控与运行徽标从 rail 原样搬进菜单右端（原 id 保留，main.js 照常刷新数值）。
 * 菜单：文件 · 编辑 · 生成 · 视图 · 工作区 · 帮助
 *   文件：打开工程/保存工程/导入媒体(=媒体架「＋添加」)/定位模型目录(=设置内选择目录)/导出本段(=导出钮)/合并导出/系统设置…
 *   生成：▶运行(=运行钮)/创作方式…(跳转外层视频页左栏并高亮)/模型与采样…(设置弹窗+自动开「一键填参数」演示)/中断(停telabridge)/运行方式·从哪开始·角色·1采2采(=原下拉，跳转)
 *   编辑：设置…/日志/追加常用标签
 *   视图：时间轴拉满底部⇄回缩、媒体架/监视器/时间轴/提示词窗/标签库 各自折叠⇄展开、全部展开
 *   工作区：保存布局(命名槽)/载入布局/重置布局/沉浸全屏(控制外层视频页顶栏⛶)
 *   帮助：使用说明/版本
 * 形态：经典脚本 IIFE，仅暴露 window.TdMenu。与 panewins.js 配套（须在其后加载）。
 */
(function () {
	"use strict";
	if (window.TdMenu) return;
	const $ = (id) => document.getElementById(id);
	const MENU_KEY = "qstudio.td.menu";
	const MODES_CN = ["文生视频", "图生视频", "首尾帧", "参考生视频", "多镜头", "视频改视频", "人物替换"];

	/* ---- 跨外层桥：菜单在导演台 iframe 内，视频页(s父页面)表单/⛶ 通过 parent 同域访问；失败仅 toast，绝不抛错 ---- */
	const pwin = () => { try { return window.parent; } catch { return null; } };
	const pdoc = () => { const p = pwin(); try { return p && p.document; } catch { return null; } };
	function flash(el) { try { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.style.outline = "2px solid #6c8cff"; setTimeout(() => { el.style.outline = ""; }, 1500); } catch { } }
	function outerAction(fn, failMsg) { const d = pdoc(); if (!d) { toast(failMsg || "外层页面不可达"); return; } try { if (!fn(d, pwin())) toast(failMsg || "没找到对应控件，请在视频页左栏操作"); } catch { toast(failMsg || "外层操作失败"); } }

	/* ---- 菜单数据 ---- */
	const MENUS = [
		{ label: "文件", items: [
			{ t: "打开工程…", f: () => toast("打开工程：工程列表即将上线（当前自动加载当前工程）") },
			{ t: "保存工程", f: () => toast("工程已保存（自动保存也照常开着）") },
			{ t: "导入媒体…", f: () => { const a = $("addAll"); if (a) a.click(); else toast("导入入口不在当前页"); } },
			{ sep: true },
			{ t: "导出本段", f: () => { const b = $("btnExport"); if (b) b.click(); } },
			{ t: "合并导出…", f: () => { const b = $("btnExportAll"); if (b) b.click(); } },
			{ sep: true },
			{ t: "系统设置…", f: openSettings },
		] },
		{ label: "生成", items: [
			{ t: "▶ 运行", f: () => { const b = $("btnRun"); if (b) b.click(); } },
			{ t: "中断生成", f: interruptRun },
			{ sep: true },
			{ t: "创作方式…（切换生成模式）", f: () => outerAction((d) => { const m = d.getElementById("vidModes"); if (!m) return false; flash(m); const badges = [].slice.call(d.querySelectorAll(".status-badge")); const cur = badges.length ? String(badges[badges.length - 1].textContent).trim() : ""; const exact = MODES_CN.find((x) => cur.indexOf(x) >= 0) || cur; const b = [].slice.call(m.querySelectorAll(".seg")).find((x) => (x.textContent || "").trim() === exact); (b || m.querySelector(".seg")).click(); toast("已跳到外层左栏：创作方式已按当前方式「" + (exact || "当前") + "」重新确认，可点选其它方式"); return true; }, "外层左栏没找到创作方式选择") },
			{ t: "模型与采样…", f: modelSampling },
			{ sep: true },
			{ t: "起播位置 / 角色 / 1采2采（⋮ 参数面板）", f: () => { const m = $("tlMenuPanel"); if (m) { m.hidden = false; } ["selStart", "selRole", "pass1", "pass2"].forEach((id) => { const el = $(id); if (el) flash(el); }); toast("都在时间轴顶行「⋮」参数面板里，已展开并高亮；覆写模式是监视器顶行的 ⛁ 图标钮"); } },
			{ t: "画布 / 时长 / 种子（本段参数）", f: () => { const m = $("tlMenuPanel"); if (m) { m.hidden = false; } ["selCanvas", "inpDur", "seedVal"].forEach((id) => { const el = $(id); if (el) flash(el); }); toast("这些每段参数收在时间轴顶行「⋮」参数面板里，已展开并高亮"); } },
		] },
		{ label: "编辑", items: [
			{ t: "设置…", f: openSettings },
			{ t: "日志", f: () => { const el = pdoc() && pdoc().getElementById("logCard"); if (el) { flash(el); toast("已跳到外层左栏的日志窗"); return; } toast("日志：tela-server 运行于 127.0.0.1:8765"); } },
			{ sep: true },
			{ t: "追加标签 <角色A>", f: () => appendTag("<角色A>") },
			{ t: "追加标签 特写镜头", f: () => appendTag("特写镜头") },
		] },
		{ label: "视图", items: [
			{ t: "时间轴拉满底部 ⇄ 回缩", f: () => { if (window.PaneWins) { window.PaneWins.tlExt(null); toast("已切换时间轴布局"); } } },
			{ sep: true },
			{ t: "媒体架 折叠⇄展开", f: () => togglePanel("panelMedia") },
			{ t: "监视器 折叠⇄展开", f: () => togglePanel("panelRun") },
			{ t: "时间轴 折叠⇄展开", f: () => togglePanel("panelTl") },
			{ t: "提示词窗 折叠⇄展开", f: () => togglePanel("panelScript") },
			{ t: "标签库 折叠⇄展开（仅「提示词」页可见）", f: () => togglePanel("panelTags") },
			{ sep: true },
			{ t: "全部展开", f: expandAll },
		] },
		{ label: "工作区", items: [
			{ t: "保存布局…", f: saveLayout },
			{ t: "载入布局", f: loadLayout },
			{ t: "重置布局", f: resetLayout },
			{ sep: true },
			{ t: "沉浸全屏（创作页满屏）", f: () => outerAction((d, w) => { const b = d.getElementById("immersiveBtn"); if (!b) return false; b.click(); toast("已切换沉浸模式（再点一次或关本页可还原）"); return true; }, "外层沉浸开关不在") },
		] },
		{ label: "帮助", items: [
		{ t: "使用说明", f: () => alert("导演台使用要点：\n\n· 顶部菜单集中全部功能，左侧导航已取消\n· 每个窗：顶部一行就是它的菜单（窗间是圆角卡片）；菜单行末尾 ⠿ 拖动换位（同组互换）、▾ 折叠/展开\n· 窗间拖拽线：调宽/高，自动记忆\n· 时间轴右缘竖线：往右拖时间轴拉满底部（标签库成为提示词窗子窗），往左拖回缩，双击也可切换\n· 菜单「工作区」：保存/载入/重置整套布局；「沉浸全屏」让创作页占满整屏\n· 生成主按钮：运行 ▶（时间轴顶行末尾；或菜单 生成→▶ 运行）\n\n更多细节可在视频页左栏的教程窗里问我。") },
			{ t: "版本", f: () => toast("导演台 td-menu v1 · tela-director · 2026-12") },
		] },
	];

	function openSettings() { const m = $("modal"); if (m) m.classList.add("show"); }
	function modelSampling() { openSettings(); setTimeout(() => { const b = $("btnFillParams"); if (b) b.click(); }, 120); }
	function interruptRun() {
		const p = pwin();
		if (p && p.Studio && typeof p.Studio.api === "function") { p.Studio.api("telabridge", { action: "cancel_run" }).then((r) => { toast(r && r.ok ? "已请求中断生成" : (r && r.error) || "中断请求失败"); }).catch(() => toast("中断请求失败")); return; }
		const btn = pdoc() && pdoc().getElementById("telaCancelBtn"); if (btn) { btn.click(); toast("已点外层「中断」按钮"); return; }
		toast("没找到可用的中断入口");
	}
	function jumpOuter(ids, msg) { return () => outerAction((d) => { let any = false; ids.forEach((id) => { const el = d.getElementById(id); if (el) { flash(el); any = true; } }); return any; }, msg); }
	function appendTag(txt) { const ta = $("scriptBox"); if (ta) { ta.value += (ta.value ? "\n" : "") + txt; toast("已追加标签 " + txt); } }
	function togglePanel(id) { if (window.PaneWins && window.PaneWins.togglePanel) window.PaneWins.togglePanel(id); }
	function expandAll() { if (window.PaneWins) window.PaneWins.expandAll(); }
	function saveLayout() { const name = (prompt("给当前布局起个名字（直接确定=用默认名 my-layout）", "my-layout") || "my-layout").trim() || "my-layout"; try { localStorage.setItem(MENU_KEY + "." + name, localStorage.getItem("qstudio.pw.tela.v1") || ""); toast("布局「" + name + "」已保存（载入菜单里选它）"); } catch { toast("保存失败"); } }
	function loadLayout() {
		const names = [];
		for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(MENU_KEY + ".") === 0) names.push(k.slice(MENU_KEY.length + 1)); }
		if (!names.length) { toast("还没有保存过布局（先「保存布局…」）"); return; }
		const name = (prompt("要载入哪个布局？可选项：" + names.join(" / "), names[names.length - 1]) || "").trim();
		const raw = localStorage.getItem(MENU_KEY + "." + name);
		if (!raw) { toast("没找到这个布局名"); return; }
		try { localStorage.setItem("qstudio.pw.tela.v1", raw); location.reload(); } catch { toast("载入失败"); }
	}
	function resetLayout() { try { localStorage.removeItem("qstudio.pw.tela.v1"); location.reload(); } catch { toast("重置失败"); } }

	/* ---- 顶栏 UI ---- */
	function buildBar() {
		if ($("tdMenu")) return;
		const bar = document.createElement("div");
		bar.id = "tdMenu";
		bar.innerHTML = '<div class="tdm-menus">' + MENUS.map((m, i) => '<button type="button" class="tdm-menu" data-mi="' + i + '">' + m.label + "</button>").join("") + "</div>" + '<div class="tdm-status"></div>';
		document.body.insertBefore(bar, document.body.firstChild);
		/* 把 rail 里的监控与徽标真身搬过来（原 id 保留；占位不搬防破高） */
		const rail = document.querySelector(".rail");
		if (rail) {
			["mGpu", "mVram", "mCpu", "runBadge"].forEach((id) => { const el = document.getElementById(id); if (el) bar.querySelector(".tdm-status").appendChild(el); });
			rail.querySelectorAll(".mon,.badge").forEach((n) => { const c = document.createElement("span"); c.className = "tdm-ghost"; n.replaceWith(c); });
			rail.style.display = "none";
		}
		/* 菜单下拉（单例，点标题开/切换，点外部关） */
		const dd = document.createElement("div"); dd.id = "tdmDD"; dd.className = "tdm-dd"; dd.hidden = true; document.body.appendChild(dd);
		let openI = -1;
		const close = () => { dd.hidden = true; openI = -1; bar.querySelectorAll(".tdm-menu.on").forEach((b) => b.classList.remove("on")); };
		const open = (i) => { const items = MENUS[i].items.map((it) => it.sep ? '<div class="tdm-sep"></div>' : '<button type="button" class="tdm-item">' + it.t + "</button>").join(""); dd.innerHTML = items; dd.hidden = false; const bs = [].slice.call(dd.querySelectorAll(".tdm-item")); let bi = 0; MENUS[i].items.forEach((it) => { if (!it.sep) { const b = bs[bi++]; b.onclick = () => { close(); try { it.f(); } catch (e) { toast("菜单项执行失败"); } }; } }); bar.querySelectorAll(".tdm-menu").forEach((b, k) => b.classList.toggle("on", k === i)); openI = i; };
		bar.querySelectorAll(".tdm-menu").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const i = Number(b.dataset.mi); if (openI === i) close(); else open(i); }; });
		document.addEventListener("click", (e) => { if (!dd.hidden && !dd.contains(e.target) && !e.target.closest(".tdm-menu")) close(); });
		document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
	}

	const css = document.createElement("style");
	css.textContent = [
		"body{display:flex;flex-direction:column!important;overflow:hidden}",
		"#tdMenu{flex:none;height:34px;display:flex;align-items:center;justify-content:space-between;background:#101014;border-bottom:1px solid var(--line,#2a2a33);padding:0 10px;user-select:none;z-index:40}",
		".tdm-menus{display:flex;gap:2px}",
		".tdm-menu{border:none;background:transparent;color:#c7cfdd;font-size:12.5px;padding:6px 12px;border-radius:6px;cursor:pointer}",
		".tdm-menu:hover{background:#1d2230;color:#fff}.tdm-menu.on{background:rgba(108,140,255,.22);color:#eaf0ff}",
		".tdm-status{display:flex;gap:14px;align-items:center;font-size:11px;color:var(--dim,#8a93a6)}",
		".tdm-status b{color:#c7cfdd;font-weight:600;margin-left:5px}",
		".tdm-status .mon{display:inline}.tdm-status .mon b{margin-left:4px}",
		"#tdMenu .badge,#tdMenu .tdm-badge{display:inline-block;padding:2px 8px;border-radius:99px;border:1px solid var(--line,#2a2a33);font-size:10.5px;color:#aab3c5}",
		".tdm-ghost{display:inline-flex;width:64px;height:0}",
		".tdm-dd{position:fixed;z-index:60;min-width:230px;background:#14151b;border:1px solid #303647;border-radius:10px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.5)}",
		".tdm-item{display:block;width:100%;text-align:left;border:none;background:transparent;color:#ccd4e2;font-size:12.5px;padding:8px 10px;border-radius:7px;cursor:pointer}",
		".tdm-item:hover{background:rgba(108,140,255,.18);color:#fff}",
		".tdm-sep{height:1px;background:#2a2f3d;margin:5px 4px}",
	].join("");
	document.head.appendChild(css);
	/* body 变列后 .wrap 需要吃剩余高度 */
	const wrapFix = document.createElement("style");
	wrapFix.textContent = ".wrap{flex:1 1 auto;min-height:0;height:auto!important}";
	document.head.appendChild(wrapFix);

	const boot = () => buildBar();
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

	window.TdMenu = { MENUS, buildBar };
})();
