/* immersive.js — 沉浸创作模式（2026-12-23 批次）
 * 目标：开关打开时收起 DSH 宿主的左侧栏与右侧面板列表，让创作工作台占满整屏；
 *       离开创作页、关掉开关或页面卸载时自动恢复原样，绝不把宿主弄坏。
 * 形态：单个经典脚本 IIFE，不新增全局变量；仅暴露 window.Immersive。
 * 健壮性设计：
 *   - 运行时同源查找父文档 DOM（data-slot / 类名启发式匹配），不写死哈希类名；
 *     官方升级后若匹配不到，等于收起失效（降级为"开关无效"，不会破坏界面）；
 *   - MutationObserver（300ms 防抖）在宿主重渲染后重新应用；
 *   - 800ms 自检：创作 iframe 不可见（切到别的视图）→ 自动恢复宿主外观；重新可见 → 重新收起；
 *   - pagehide 时整体恢复。
 * 开关：顶栏 ⛶ 按钮；状态存 localStorage["qstudio.immersive"]（默认开）。
 */
(function () {
	"use strict";
	if (window.Immersive) return;
	const KEY = "qstudio.immersive";
	// 启发式选择器（现行官方构建实测类名片段）：sidebarCol=左侧栏列，panelList=右侧面板列表
	const HEURISTIC = ['[class*="sidebarCol"]', '[class*="panelList"]'];
	let enabled = localStorage.getItem(KEY) !== "0";
	const hidden = new Map(); // 宿主元素 -> 收起前的 style 原值
	let observer = null, reTimer = 0;

	const inFrame = () => { try { return !!window.parent && window.parent !== window; } catch { return false; } };
	const pdoc = () => { try { return window.parent.document; } catch { return null; } };

	function targets(d) {
		const out = [];
		for (const sel of HEURISTIC) { try { d.querySelectorAll(sel).forEach((el) => out.push(el)); } catch { } }
		return out;
	}
	function apply() {
		if (!enabled || !inFrame()) return;
		const d = pdoc(); if (!d || !d.body) return;
		for (const el of targets(d)) {
			if (hidden.has(el)) continue;
			hidden.set(el, el.getAttribute("style") || "");
			el.style.setProperty("display", "none", "important");
		}
	}
	function restore() {
		for (const [el, prev] of hidden) { try { if (prev) el.setAttribute("style", prev); else el.removeAttribute("style"); } catch { } }
		hidden.clear();
	}
	function watch() {
		if (observer || !inFrame()) return;
		const d = pdoc(); if (!d || !d.body) return;
		try {
			observer = new window.parent.MutationObserver(() => { clearTimeout(reTimer); reTimer = setTimeout(apply, 300); });
			observer.observe(d.body, { childList: true, subtree: true });
		} catch { }
	}
	function visible() {
		const d = pdoc(); if (!d) return false;
		try {
			const f = d.querySelector('iframe[src*="studio-ui"]');
			if (!f) return false;
			const r = f.getBoundingClientRect();
			return r.width > 80 && r.height > 80 && f.offsetParent !== null;
		} catch { return true; } // 读不到就当还在创作页，宁可保守不撤销
	}
	setInterval(() => {
		if (hidden.size && !visible()) restore();
		else if (enabled && hidden.size === 0 && visible()) apply();
	}, 800);

	const btn = document.getElementById("immersiveBtn");
	function paint() {
		if (!btn) return;
		btn.style.background = enabled ? "rgba(94,140,255,.28)" : "";
		btn.style.outline = enabled ? "1px solid rgba(94,140,255,.65)" : "";
		btn.title = enabled ? "沉浸创作已开：创作时收起宿主两侧栏，点击恢复外围" : "沉浸创作已关：点击让创作占满全屏";
	}
	if (btn) btn.addEventListener("click", () => {
		enabled = !enabled;
		try { localStorage.setItem(KEY, enabled ? "1" : "0"); } catch { }
		if (enabled) apply(); else restore();
		paint();
	});
	window.addEventListener("pagehide", restore);
	paint(); apply(); watch();
	window.Immersive = { isOn: () => enabled, refresh: () => { restore(); apply(); } };
})();
