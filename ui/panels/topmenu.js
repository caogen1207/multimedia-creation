/* topmenu.js — 单栏顶栏主菜单（2026-12-25）
 * 父页 studio.html 顶栏渲染「文件/生成/编辑/视图/工作区/帮助」，
 * 菜单项来自导演台 iframe 的 TdMenu.MENUS（同源直调原函数，不重写功能）；
 * 「生成」菜单顶部追加四页切换（图像生成/视频生成/音乐生成/语音合成），
 * 对应原 .tabs .tab[data-panel] 的点击逻辑（保留分屏/激活态同步）。 */
(function () {
	"use strict";
	const $ = (s, r) => (r || document).querySelector(s);
	const bar = $("#mainMenu"), dd = $("#mainMenuDD");
	if (!bar || !dd) return;
	const frame = () => $("#panel-video iframe.td-frame");
	const frameWin = () => { try { const f = frame(); return f && f.contentWindow; } catch { return null; } };
	const PAGES = [["image", "图像生成"], ["video", "视频生成"], ["music", "音乐生成"], ["voice", "语音合成"]];
	let openI = -1;

	function close() { dd.hidden = true; openI = -1; bar.querySelectorAll("button.on").forEach(b => b.classList.remove("on")); }
	function render(items) {
		dd.innerHTML = "";
		items.forEach(it => {
			if (it.sep) { const s = document.createElement("div"); s.className = "sep"; dd.appendChild(s); return; }
			const b = document.createElement("button");
			b.type = "button"; b.textContent = it.t;
			b.onclick = () => { close(); try { it.f(); } catch (e) { console.warn("菜单项执行失败", e); } };
			dd.appendChild(b);
		});
	}
	function openMenu(i, btn) {
		const fw = frameWin(), menus = fw && fw.TdMenu && fw.TdMenu.MENUS;
		const items = [];
		if (i === 1) { // 生成：四页切换二级菜单 + 原导演台生成命令
			PAGES.forEach(([panel, label]) => items.push({ t: label, f: () => {
				const tab = $(`.tabs .tab[data-panel="${panel}"]`);
				if (tab) tab.click();
			} }));
			if (menus && menus[1]) { items.push({ sep: true }); menus[1].items.forEach(it => items.push(it)); }
		} else if (menus && menus[i]) {
			menus[i].items.forEach(it => items.push(it));
		} else {
			items.push({ t: "菜单加载中…", f: () => { } });
		}
		render(items);
		dd.hidden = false;
		const r = btn.getBoundingClientRect();
		dd.style.top = Math.round(r.bottom + 2) + "px";
		dd.style.left = Math.max(4, Math.round(r.left)) + "px";
		bar.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === btn));
		openI = i;
	}
	bar.addEventListener("click", e => {
		const b = e.target.closest("button[data-mi]"); if (!b) return;
		e.stopPropagation();
		const i = Number(b.dataset.mi);
		if (openI === i && !dd.hidden) close(); else openMenu(i, b);
	});
	document.addEventListener("click", e => { if (!dd.hidden && !dd.contains(e.target) && !e.target.closest("#mainMenu")) close(); });
	document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
	window.addEventListener("resize", close);
})();
