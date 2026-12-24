/* splitpane.js — 创作页分屏（PR 式）第 2 期：四页全挂 + 顶栏布局方案 + 重置布局
 * 形态：经典脚本 IIFE，仅暴露 window.SplitPane。对每个 .workspace 内 aside.sidebar | .stage 两栏生效。
 * 能力：
 *   - 9px 拖拽分隔条（悬停变粗握线）：实时调表单列宽（min 240px / max 面板宽 72%）；
 *   - 比例记忆 localStorage["qstudio.split.<页面id>"]（{ratio, collapsed, preset}），窗口缩放自适应；
 *   - 双击分隔条：折叠表单列到 42px（PR 同款），再双击还原；拖动超 80px 自动解除折叠；
 *   - 顶栏布局方案按钮（傻瓜式）：「标准」ratio 30% ｜「宽预览」ratio 18%（窄窗自动夹到 240px 下限），
 *     作用于当前页签并记为该页方案；「重置布局」= 当前页恢复所选方案的初始比例（PR 的 Reset Current Workspace）；
 *   - 切换页签时方案按钮高亮跟随该页已存方案（点过方案才有高亮；纯手动拖拽不改高亮）。
 * 沉浸模式（immersive.js）与本组件互不干扰：immersive 收宿主外框，本组件调创作页内部两栏。
 */
(function () {
	"use strict";
	if (window.SplitPane) return;
	const MIN_PX = 240;
	const COLLAPSED_PX = 42;
	const MAX_RATIO = 0.72;
	const PANELS = ["panel-image", "panel-video", "panel-music", "panel-voice"];
	const PRESETS = { standard: 0.3, wide: 0.18 };

	const controllers = {};
	const keyOf = (id) => "qstudio.split." + id;
	function load(id) { try { return JSON.parse(localStorage.getItem(keyOf(id))) || {}; } catch { return {}; } }
	function saveState(id, ratio, collapsed, preset) { try { localStorage.setItem(keyOf(id), JSON.stringify({ ratio, collapsed, preset })); } catch { } }

	function enhance(panel) {
		const sidebar = panel.querySelector(":scope > aside.sidebar");
		const stage = panel.querySelector(":scope > .stage");
		if (!sidebar || !stage || panel.dataset.qSplit) return null;
		panel.dataset.qSplit = "1";
		const id = panel.id || "default";

		const grip = document.createElement("div");
		grip.className = "q-splitter";
		grip.title = "拖动调整左右宽度 · 双击折叠/展开表单列";
		panel.insertBefore(grip, stage);

		const st0 = load(id);
		let ratio = typeof st0.ratio === "number" ? st0.ratio : null;
		let collapsed = !!st0.collapsed;
		let preset = st0.preset || null;
		let lastRatio = ratio;

		const panelW = () => panel.getBoundingClientRect().width || 1;
		function setWidth(px) {
			px = Math.max(collapsed ? COLLAPSED_PX : MIN_PX, Math.min(px, panelW() * MAX_RATIO));
			sidebar.style.width = px + "px";
			return px;
		}
		if (collapsed) sidebar.style.width = COLLAPSED_PX + "px";
		else if (ratio != null) setWidth(ratio * panelW());

		grip.addEventListener("pointerdown", (e) => {
			grip.setPointerCapture(e.pointerId);
			const move = (ev) => {
				const px = setWidth(ev.clientX - panel.getBoundingClientRect().left);
				if (px > 80 && collapsed) collapsed = false;
				ratio = px / panelW();
			};
			const up = () => {
				grip.removeEventListener("pointermove", move);
				grip.removeEventListener("pointerup", up);
				ratio = sidebar.getBoundingClientRect().width / panelW();
				lastRatio = ratio;
				saveState(id, ratio, collapsed, preset);
			};
			grip.addEventListener("pointermove", move);
			grip.addEventListener("pointerup", up);
			e.preventDefault();
		});
		grip.addEventListener("dblclick", () => {
			if (collapsed) { collapsed = false; if (lastRatio == null) lastRatio = PRESETS.standard; setWidth(lastRatio * panelW()); }
			else { lastRatio = sidebar.getBoundingClientRect().width / panelW(); collapsed = true; sidebar.style.width = COLLAPSED_PX + "px"; }
			saveState(id, lastRatio || ratio, collapsed, preset);
		});
		window.addEventListener("resize", () => { if (!collapsed && ratio != null) setWidth(ratio * panelW()); });

		return {
			id,
			applyPreset(name) {
				preset = name; collapsed = false;
				ratio = PRESETS[name]; lastRatio = ratio;
				setWidth(ratio * panelW());
				saveState(id, ratio, collapsed, preset);
				paintPresetBtns();
			},
			getPreset: () => preset,
		};
	}

	const activePanel = () => document.querySelector(".workspace:not([hidden])");
	function paintPresetBtns() {
		const p = activePanel(); const c = p && controllers[p.id];
		const cur = c && c.getPreset();
		for (const b of document.querySelectorAll("[data-qpreset]")) b.classList.toggle("qp-on", b.dataset.qpreset === cur);
	}
	function buildPresetBar() {
		return; // 顶栏合并为单栏（2026-12-25）：「标准/宽预览/重置布局」按用户要求从顶栏移除，两栏分屏能力仍保留
		const bar = document.querySelector(".topbar-right");
		if (!bar || document.getElementById("qsplitReset")) return;
		const wrap = document.createElement("div");
		wrap.className = "qpreset-group";
		wrap.innerHTML =
			'<button type="button" class="qpreset" data-qpreset="standard" title="表单列约三成宽">标准</button>' +
			'<button type="button" class="qpreset" data-qpreset="wide" title="表单列收到最窄可用，预览占大头">宽预览</button>' +
			'<button type="button" class="qpreset qp-reset" id="qsplitReset" title="把本页两栏比例恢复成所选方案的初始值">重置布局</button>';
		bar.insertBefore(wrap, bar.firstChild);
		wrap.addEventListener("click", (e) => {
			const p = activePanel(); if (!p || !controllers[p.id]) return;
			const name = e.target.dataset && e.target.dataset.qpreset;
			if (name && PRESETS[name]) controllers[p.id].applyPreset(name);
			else if (e.target.id === "qsplitReset") controllers[p.id].applyPreset(controllers[p.id].getPreset() || "standard");
		});
		// 切页签后高亮跟随该页方案（委托监听页签按钮）
		document.addEventListener("click", (e) => { if (e.target.closest(".tabs .tab")) setTimeout(paintPresetBtns, 60); }, true);
	}

	const css = document.createElement("style");
	css.textContent = [
		".q-splitter{flex:0 0 9px;margin:0 -4px;cursor:col-resize;position:relative;z-index:6;touch-action:none}",
		'.q-splitter::after{content:"";position:absolute;left:4px;top:0;bottom:0;width:1px;background:var(--border);transition:width .12s}',
		".q-splitter:hover::after,.q-splitter:active::after{width:3px;background:var(--accent,#6c8cff)}",
		".qpreset-group{display:flex;gap:6px;margin-right:10px}",
		".qpreset{padding:6px 10px;font-size:12px;border-radius:8px;border:1px solid var(--border);background:var(--panel-3,#1c2130);color:var(--text-2,#c8d2e8);cursor:pointer;white-space:nowrap}",
		".qpreset:hover{border-color:var(--accent,#6c8cff)}",
		".qpreset.qp-on{background:rgba(108,140,255,.24);border-color:var(--accent,#6c8cff);color:#eaf0ff}",
		".qp-reset{opacity:.85}",
	].join("");
	document.head.appendChild(css);

	const boot = () => {
		for (const pid of PANELS) { const p = document.getElementById(pid); if (p) { const c = enhance(p); if (c) controllers[pid] = c; } }
		buildPresetBar(); paintPresetBtns();
	};
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

	window.SplitPane = { enhance, controllers, applyPreset: (pid, name) => controllers[pid] && controllers[pid].applyPreset(name), MIN_PX, COLLAPSED_PX, PRESETS };
})();
