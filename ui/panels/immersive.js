/* immersive.js — 沉浸创作 v3（2026-12-23）：进入创作视图自动全屏，左上「切回 DSH」返回
 * 交互（仿 Blueprint）：
 *   - 侧栏「多模态创作」入口 → 创作整页视图 → 本模块自动把宿主外框两栏归零（全屏）；
 *   - 创作页左上标题区「↩ 切回 DSH」→ 恢复两栏 → 点击侧栏当前激活的面板入口（官方 toggle 语义退出面板视图）；
 *     若 toggle 未生效，重试一次；仍失败则至少保证外框已恢复（用户可自行点侧栏回去）。
 * 全屏机制（v2 结论保留）：宿主外框为三列网格（sidebarCol|centerCol|rightbarCol，列宽在 frame 行内
 *   grid-template-columns），运行时找到该 frame 覆写为 0px minmax(0,1fr) 0px（important），恢复 removeProperty。
 *   官方折叠也走 0 宽列（合法路径）。官方升级最坏 = 匹配不到 frame（全屏无效），不会破坏界面。窄屏抽屉跳过。
 * 应急后门：localStorage["qstudio.immersive"]="0" 可整体停用本模块（调试用，界面上无开关）。
 * 形态：单个经典脚本 IIFE，仅暴露 window.Immersive。
 */
(function () {
	"use strict";
	if (window.Immersive) return;
	const KEY = "qstudio.immersive";
	const ZERO = "0px minmax(0, 1fr) 0px";
	let enabled = localStorage.getItem(KEY) !== "0";
	const saved = new Map(); // frame 元素 -> 原行内 grid-template-columns
	let observer = null, reTimer = 0, suppress = false; // suppress：本 iframe 生命周期内用户已表达"切回"意图，不再自动全屏；重新进入创作页（新 iframe）自动复位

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
		if (!out.length) {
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
		if (!enabled || suppress || !inFrame()) return;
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
		else if (enabled && saved.size === 0 && visible() && !suppress) apply();
	}, 800);

	// —— 切回 DSH：优先点官方侧栏的「解除固定」(panelUnpin)——官方明确的退出面板视图动作；再退而求其次 toggle 入口 ——
	function clickActivePanelEntry(d) {
		const entry = d.querySelector('[class*="panelEntryActive"]') || d.querySelector('[class*="panelEntry"]');
		if (!entry) return false;
		// 官方面板入口尾部有 panelUnpin（解除固定）按钮：点击即清除 activePanelId，回 conversation 视图
		const unpin = entry.querySelector('[class*="panelUnpin"]') || (entry.parentElement && entry.parentElement.querySelector('[class*="panelUnpin"]'));
		if (unpin) { try { unpin.click(); return true; } catch { } }
		const btnEl = (entry.closest && entry.closest("button")) || (entry.querySelector && entry.querySelector("button")) || entry;
		try { btnEl.click(); return true; } catch { return false; }
	}
	function backToDsh() {
		const d = pdoc();
		if (!d) return;
		suppress = true; // 防止自动全屏把"切回"吞回去；若 toggle 未生效，外框保持恢复态供用户手动导航
		const entryFound = clickActivePanelEntry(d); // 先不恢复也试试（有些布局恢复后入口会重渲染）
		restore();
		setTimeout(() => {
			if (!entryFound) { try { clickActivePanelEntry(d); } catch { } }
			setTimeout(() => { // 兜底：若还停在创作视图，恢复后入口应已重渲染，再点一次
				if (visible()) { try { clickActivePanelEntry(d); } catch { } }
			}, 700);
		}, 80);
	}

	const st = document.createElement("style");
	st.textContent = ".back-dsh{align-self:center;margin-left:14px;padding:5px 10px;font-size:12px;border-radius:8px;border:1px solid rgba(148,180,255,.4);background:rgba(94,140,255,.16);color:#dfe7ff;cursor:pointer;white-space:nowrap}.back-dsh:hover{background:rgba(94,140,255,.3)}";
	document.head.appendChild(st);
	const back = document.getElementById("backToDshBtn");
	if (back) back.addEventListener("click", backToDsh);

	window.addEventListener("pagehide", restore);
	apply(); watch();
	window.Immersive = { isOn: () => enabled, frames: () => saved.size, back: backToDsh, refresh: () => { restore(); apply(); } };
})();
