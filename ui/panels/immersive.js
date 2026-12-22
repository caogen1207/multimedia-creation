/* immersive.js — 沉浸创作 v4（2026-12-23）：自动全屏 + 「切回 DSH」 + 内置自检诊断
 * 交互：进创作视图自动把宿主外框左右两列归零（全屏）；左上「↩ 切回 DSH」恢复外框并用官方
 *   panelUnpin（解除固定）退出面板视图；重进创作自动复位（suppress 只在当前 iframe 生命周期内生效）。
 * 全屏机制：宿主外框=三列网格（sidebarCol|centerCol|rightbarCol，列宽在 frame 行内 grid-template-columns），
 *   运行时覆写为 0px minmax(0,1fr) 0px（important）。找 frame 三层兜底：
 *   ① 行内 style 含 grid-template-columns 且含侧栏列的祖先；② 从 sidebarCol/rightbarCol 列向上 4 层找网格父级；
 *   ③（观察器发现新 frame 时补挂）。归零后实测左列宽度验证，结果直接写进「切回」按钮文案（小白可读）：
 *   正常=「↩ 切回 DSH」；没找到外框=「↩ 切回 DSH（未找到界面外框）」；归零被覆盖=「↩ 切回 DSH（全屏被界面覆盖了）」。
 * 观察器：即时修复被官方重渲染冲掉的归零（不防抖）+ 300ms 防抖补挂新 frame；800ms 周期自检。
 * 应急后门：localStorage["qstudio.immersive"]="0" 停用。形态：经典脚本 IIFE，仅暴露 window.Immersive。
 */
(function () {
	"use strict";
	if (window.Immersive) return;
	const KEY = "qstudio.immersive";
	const ZERO = "0px minmax(0, 1fr) 0px";
	let enabled = localStorage.getItem(KEY) !== "0";
	const saved = new Map(); // frame -> 原行内 grid-template-columns
	let observer = null, reTimer = 0, suppress = false, diag = "unknown";

	const inFrame = () => { try { return !!window.parent && window.parent !== window; } catch { return false; } };
	const pdoc = () => { try { return window.parent.document; } catch { return null; } };

	function gridAncestor(el) {
		try {
			let p = el.parentElement, depth = 0;
			while (p && depth < 4) {
				const cs = p.ownerDocument.defaultView.getComputedStyle(p);
				if (/grid/.test(cs.display) && cs.gridTemplateColumns && cs.gridTemplateColumns !== "none") return p;
				p = p.parentElement; depth++;
			}
		} catch { }
		return null;
	}
	function findFrames(d) {
		const out = new Set();
		try {
			for (const el of d.querySelectorAll('[style*="grid-template-columns"]')) {
				if (el.hasAttribute("data-sidebar-drawer")) continue;
				if (el.querySelector('[class*="sidebarCol"]') && (el.querySelector('[class*="rightbarCol"]') || el.querySelector('[class*="centerCol"]'))) out.add(el);
			}
		} catch { }
		if (!out.size) {
			try {
				for (const col of d.querySelectorAll('[class*="sidebarCol"], [class*="rightbarCol"]')) {
					const g = gridAncestor(col);
					if (g && !g.hasAttribute("data-sidebar-drawer")) out.add(g);
				}
			} catch { }
		}
		return [...out];
	}
	function apply() {
		if (!enabled || suppress || !inFrame()) return;
		const d = pdoc(); if (!d || !d.body) return;
		const frames = findFrames(d);
		if (!frames.length) { diag = "no-frame"; paintDiag(); return; }
		diag = "ok";
		for (const f of frames) {
			if (!saved.has(f)) saved.set(f, f.style.getPropertyValue("grid-template-columns"));
			f.style.setProperty("grid-template-columns", ZERO, "important");
			f.setAttribute("data-qstudio-immersive", "1");
		}
		setTimeout(() => { // 归零实效验证：左列还占宽说明覆写被覆盖
			try {
				const col = d.querySelector('[class*="sidebarCol"]');
				if (col && col.getBoundingClientRect().width > 24) diag = "zero-failed";
			} catch { }
			paintDiag();
		}, 500);
		paintDiag();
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
			observer = new window.parent.MutationObserver(() => {
				for (const f of saved.keys()) { // 即时修复被重渲染冲掉的 important 归零
					try { if (f.style.getPropertyValue("grid-template-columns") !== ZERO) f.style.setProperty("grid-template-columns", ZERO, "important"); } catch { }
				}
				clearTimeout(reTimer);
				reTimer = setTimeout(() => { if (enabled && !suppress) apply(); }, 300);
			});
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
		else if (enabled && visible() && !suppress) apply(); // 周期重扫（幂等），兜新出现的 frame
	}, 800);

	function clickActivePanelEntry(d) {
		const entry = d.querySelector('[class*="panelEntryActive"]') || d.querySelector('[class*="panelEntry"]');
		if (!entry) return false;
		const unpin = entry.querySelector('[class*="panelUnpin"]') || (entry.parentElement && entry.parentElement.querySelector('[class*="panelUnpin"]'));
		if (unpin) { try { unpin.click(); return true; } catch { } }
		const btnEl = (entry.closest && entry.closest("button")) || (entry.querySelector && entry.querySelector("button")) || entry;
		try { btnEl.click(); return true; } catch { return false; }
	}
	function backToDsh() {
		const d = pdoc();
		if (!d) return;
		suppress = true;
		const entryFound = clickActivePanelEntry(d);
		restore();
		setTimeout(() => {
			if (!entryFound) { try { clickActivePanelEntry(d); } catch { } }
			setTimeout(() => { if (visible()) { try { clickActivePanelEntry(d); } catch { } } }, 700);
		}, 80);
	}

	function paintDiag() {
		const back = document.getElementById("backToDshBtn");
		if (!back) return;
		if (diag === "no-frame") { back.textContent = "↩ 切回 DSH（全屏未生效）"; back.title = "诊断：没找到宿主界面外框，请截图这个按钮反馈给助手"; }
		else if (diag === "zero-failed") { back.textContent = "↩ 切回 DSH（全屏被覆盖）"; back.title = "诊断：已找到外框但归零被界面覆盖，请截图这个按钮反馈给助手"; }
		else { back.textContent = "↩ 切回 DSH"; back.title = "切回 DSH 此前的界面"; }
	}

	const st = document.createElement("style");
	st.textContent = ".back-dsh{align-self:center;margin-left:14px;padding:5px 10px;font-size:12px;border-radius:8px;border:1px solid rgba(148,180,255,.4);background:rgba(94,140,255,.16);color:#dfe7ff;cursor:pointer;white-space:nowrap}.back-dsh:hover{background:rgba(94,140,255,.3)}";
	document.head.appendChild(st);
	const back = document.getElementById("backToDshBtn");
	if (back) back.addEventListener("click", backToDsh);

	window.addEventListener("pagehide", restore);
	apply(); watch();
	window.Immersive = { isOn: () => enabled, frames: () => saved.size, diag: () => diag, back: backToDsh, refresh: () => { restore(); apply(); } };
})();
