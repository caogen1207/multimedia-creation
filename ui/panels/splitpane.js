/* splitpane.js — 创作页分屏分隔条（PR 式拖拽调宽 + 记忆 + 双击折叠）第 1 期挂图像页
 * 形态：经典脚本 IIFE，仅暴露 window.SplitPane；对 .workspace 内 aside.sidebar | .stage 两栏生效。
 * 能力：
 *   - 两栏之间插入 9px 拖拽条（悬停显示加粗握线）；拖拽实时调表单列宽度（min 240px，max 面板宽 72%）；
 *   - 比例（非像素）记忆到 localStorage（每页独立 key），窗口缩放自适应换算；
 *   - 双击拖拽条：折叠表单列到 42px 窄条（PR 同款收起），再双击还原之前比例；拖动超过 80px 自动解除折叠；
 *   - 状态 JSON { ratio, collapsed } 存 localStorage["qstudio.split.<页面id>"]。
 * 第 1 期只对 #panel-image 启用；第 2 期扩到四页并接布局方案按钮。
 */
(function () {
	"use strict";
	if (window.SplitPane) return;
	const MIN_PX = 240;      // 表单列最小宽度
	const COLLAPSED_PX = 42; // 折叠后窄条
	const MAX_RATIO = 0.72;  // 表单列最多占面板 72%

	function keyOf(panelId) { return "qstudio.split." + panelId; }
	function load(panelId) { try { return JSON.parse(localStorage.getItem(keyOf(panelId))) || null; } catch { return null; } }
	function save(panelId, ratio, collapsed) { try { localStorage.setItem(keyOf(panelId), JSON.stringify({ ratio, collapsed })); } catch { } }

	function enhance(panel) {
		const sidebar = panel.querySelector(":scope > aside.sidebar");
		const stage = panel.querySelector(":scope > .stage");
		if (!sidebar || !stage || panel.dataset.qSplit) return;
		panel.dataset.qSplit = "1";
		const id = panel.id || "default";

		const grip = document.createElement("div");
		grip.className = "q-splitter";
		grip.title = "拖动调整左右宽度 · 双击折叠/展开表单列";
		panel.insertBefore(grip, stage);

		let ratio = null, collapsed = false, lastRatio = null;
		const st = load(id);
		if (st) { ratio = typeof st.ratio === "number" ? st.ratio : null; collapsed = !!st.collapsed; lastRatio = ratio; }
		if (ratio == null) ratio = null; // 未记忆则用默认样式（--side-w）

		function panelW() { return panel.getBoundingClientRect().width || 1; }
		function setWidth(px) {
			px = Math.max(collapsed ? COLLAPSED_PX : MIN_PX, Math.min(px, panelW() * MAX_RATIO));
			sidebar.style.width = px + "px";
			return px;
		}
		function applySaved() {
			if (collapsed) { sidebar.style.width = COLLAPSED_PX + "px"; return; }
			if (ratio != null) setWidth(ratio * panelW()); // 无记忆时不动（跟随原 --side-w）
		}
		applySaved();

		grip.addEventListener("pointerdown", (e) => {
			grip.setPointerCapture(e.pointerId);
			const move = (ev) => {
				const w0 = panel.getBoundingClientRect();
				const px = setWidth(ev.clientX - w0.left);
				if (px > 80 && collapsed) collapsed = false;
				ratio = px / w0.width;
			};
			const up = (ev) => {
				grip.removeEventListener("pointermove", move);
				grip.removeEventListener("pointerup", up);
				const w0 = panel.getBoundingClientRect();
				const px = sidebar.getBoundingClientRect().width;
				ratio = px / w0.width; lastRatio = ratio;
				save(id, ratio, collapsed);
			};
			grip.addEventListener("pointermove", move);
			grip.addEventListener("pointerup", up);
			e.preventDefault();
		});
		grip.addEventListener("dblclick", () => {
			if (collapsed) { collapsed = false; if (lastRatio == null) lastRatio = 0.3; setWidth(lastRatio * panelW()); }
			else { lastRatio = sidebar.getBoundingClientRect().width / panelW(); collapsed = true; sidebar.style.width = COLLAPSED_PX + "px"; }
			save(id, lastRatio || ratio, collapsed);
		});
		window.addEventListener("resize", () => { if (!collapsed && ratio != null) setWidth(ratio * panelW()); });
	}

	const css = document.createElement("style");
	css.textContent = [
		".q-splitter{flex:0 0 9px;margin:0 -4px;cursor:col-resize;position:relative;z-index:6;touch-action:none}",
		".q-splitter::after{content:\"\";position:absolute;left:4px;top:0;bottom:0;width:1px;background:var(--border);transition:width .12s}",
		".q-splitter:hover::after,.q-splitter:active::after{width:3px;background:var(--accent,#6c8cff)}",
	].join("");
	document.head.appendChild(css);

	// 第 1 期：图像页
	const boot = () => { const p = document.getElementById("panel-image"); if (p) enhance(p); };
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

	window.SplitPane = { enhance, MIN_PX, COLLAPSED_PX };
})();
