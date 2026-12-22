/* immersive.js — 沉浸创作模式 v2（2026-12-23）
 * 目标：开关打开时收起 DSH 宿主的左栏与右栏，创作工作台占满整屏；离开/关闭/pagehide 自动恢复。
 * v1 教训：宿主外框是三列网格（sidebarCol | centerCol | rightbarCol，列宽是 frame 行内样式），
 *          只藏栏内内容会留下空列黑条。v2 改为"网格列归零"：把 frame 行内 grid-template-columns
 *          覆写成 0px minmax(0,1fr) 0px —— 官方自身折叠时也写 0 宽列（合法路径），列本身
 *          min-width:0 + overflow:hidden，归零不会有布局毛刺。
 * 找 frame 的运行时启发式：行内样式含 grid-template-columns、且子孙里有 sidebarCol/rightbarCol 特征列。
 * 官方升级最坏情况 = 匹配不到 frame（开关无效），不会破坏界面。窄屏抽屉模式（data-sidebar-drawer）自动跳过。
 * 恢复：removeProperty 行内 important 后，React 写的原行内值自动生效。
 * 形态：单个经典脚本 IIFE，仅暴露 window.Immersive；开关存 localStorage["qstudio.immersive"]（默认开）。
 */
(function () {
	"use strict";
	if (window.Immersive) return;
	const KEY = "qstudio.immersive";
	const ZERO = "0px minmax(0, 1fr) 0px";
	let enabled = localStorage.getItem(KEY) !== "0";
	const saved = new Map(); // frame 元素 -> 原行内 grid-template-columns（"" 表示原本没有）
	let observer = null, reTimer = 0;

	const inFrame = () => { try { return !!window.parent && window.parent !== window; } catch { return false; } };
	const pdoc = () => { try { return window.parent.document; } catch { return null; } };

	function findFrames(d) {
		const out = [];
		try {
			for (const el of d.querySelectorAll('[style*="grid-template-columns"]')) {
				if (el.hasAttribute("data-sidebar-drawer")) continue; // 窄屏抽屉模式不动
				if (el.querySelector('[class*="sidebarCol"]') && (el.querySelector('[class*="rightbarCol"]') || el.querySelector('[class*="centerCol"]'))) out.push(el);
			}
		} catch { }
		if (!out.length) { // 后备：从列往上找同时含两种列的网格父级
			try {
				for (const col of d.querySelectorAll('[class*="sidebarCol"]')) {
					const p = col.parentElement;
					if (p && p !== col && p.querySelector('[class*="rightbarCol"]') && !p.hasAttribute("data-sidebar-drawer")) out.push(p);
				}
			} catch { }
		}
		return out;
	}
	function apply() {
		if (!enabled || !inFrame()) return;
		const d = pdoc(); if (!d || !d.body) return;
		for (const f of findFrames(d)) {
			if (!saved.has(f)) saved.set(f, f.style.getPropertyValue("grid-template-columns"));
			f.style.setProperty("grid-template-columns", ZERO, "important");
			f.setAttribute("data-qstudio-immersive", "1");
		}
	}
	function restore() {
		for (const [f, prev] of saved) {
			try { f.style.removeProperty("grid-template-columns"); f.removeAttribute("data-qstudio-immersive"); if (prev && prev !== ZERO) f.style.setProperty("grid-template-columns", prev); } catch { }
		}
		saved.clear();
	}
	function watch() {
		if (observer || !inFrame()) return;
		const d = pdoc(); if (!d || !d.body) return;
		try {
			observer = new window.parent.MutationObserver(() => { clearTimeout(reTimer); reTimer = setTimeout(() => { if (enabled) apply(); }, 300); });
			observer.observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "data-sidebar-drawer"] });
		} catch { }
	}
	function visible() {
		const d = pdoc(); if (!d) return false;
		try {
			const f = d.querySelector('iframe[src*="studio-ui"]');
			if (!f) return false;
			const r = f.getBoundingClientRect();
			return r.width > 80 && r.height > 80 && f.offsetParent !== null;
		} catch { return true; }
	}
	setInterval(() => {
		if (saved.size && !visible()) restore();
		else if (enabled && saved.size === 0 && visible()) apply();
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
	window.Immersive = { isOn: () => enabled, frames: () => saved.size, refresh: () => { restore(); apply(); } };
})();
