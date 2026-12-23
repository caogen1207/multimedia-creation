/* panewins.js — Tela 导演台面板窗系统化（PR 式：调大小 / 折叠 / 换位 / 记忆）2026-12-23
 * 作用对象（导演台 iframe 内部）：媒体架 #panelMedia · 监视器 #panelRun · 时间轴 #panelTl · 提示词窗 #panelScript · 标签库 #panelTags
 * v3：取消独立窗标题条与文字窗名——⠿ 把手 + ▾ 折叠钮嵌进各窗自己的顶行菜单尾部（MENU 映射）；窗体=圆角8px卡片，窗间 2px 缝隙由拖拽线净宽提供。
 * 四轨道拖拽条：
 *   media(媒体架宽) · right(右列宽) · tl(时间轴区高) · tags(标签库高) —— 拖轨道实时调宽/高，比例记忆；
 *   ▾ 折叠：面板缩成只剩把手条（宽度列缩成 34px 竖条、高度列缩成 28px 横条），再点展开，轨道一并收紧/还原；
 *   ⠿ 换位：按住把手拖到同组另一面板顶行菜单尾部的 ⠿ 上放手 → 两窗位置互换（本期限同组互换：媒体架↔监视器、提示词窗↔标签库；跨大区域互换风险高，验证好用后再扩）；
 *   全部状态存 localStorage["qstudio.pw.tela.v1"]（轨道比例/折叠集合/组内顺序），窗口缩放自适应。
 * 形态：经典脚本 IIFE，仅暴露 window.PaneWins；不改导演台既有 js。
 */
(function () {
	"use strict";
	if (window.PaneWins) return;
	const LS = "qstudio.pw.tela.v1";
	// v3：窗名取消——NAMES 只留一个窗型小图标（折叠竖条上的身份标记）；键集仍是「哪些是面板窗」的判定
	const NAMES = { panelMedia: "▣", panelRun: "◉", panelTl: "▤", panelScript: "¶", panelTags: "◈" };
	// v3：把手/折叠钮常驻各窗顶行菜单（窗口头部=菜单行）
	const MENU = { panelMedia: ".m-tabs", panelRun: ".cbar", panelTl: ".tl-a", panelScript: ".tabs", panelTags: ".tagcats" };
	const TRACKS = [
		{ id: "media", target: "#panelMedia", axis: "w", min: 180, maxRatio: 0.62 },
		{ id: "right", target: ".rightcol", axis: "w", min: 240, maxRatio: 0.72 },
		{ id: "tl", target: ".bottomrow", axis: "h", min: 160, maxRatio: 0.62 }, // v3：160=顶行菜单34+刻度24+主轨最小可读48+折叠指示与边距54：P27 折叠保底——最小也要完整露出主轨（次级轨会自动折叠，见 tlFit）
		{ id: "tags", target: "#panelTags", axis: "h", min: 30, maxRatio: 0.7 },
	];
	const $ = (s, r) => (r || document).querySelector(s);
	let S = { tracks: {}, collapsed: [], slots: {} };
	try { Object.assign(S, JSON.parse(localStorage.getItem(LS)) || {}); } catch { }
	const persist = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { } };
	const collapsed = new Set(S.collapsed || []);

	function panelsIn(hostEl) {
		return [...hostEl.children].filter((c) => c.id && NAMES[c.id]);
	}
	function barFor(p) {
		if (p.querySelector(".pw-bar")) return;
		const bar = document.createElement("span");
		bar.className = "pw-bar";
		bar.draggable = true;
		bar.innerHTML = '<span class="pw-grip" title="按住拖动，可与同组另一面板交换位置">⠿</span><span class="pw-name">' + (NAMES[p.id] || p.id) + '</span><button type="button" class="pw-c" title="折叠 / 展开">' + "▾</button>";
		$(".pw-c", bar).addEventListener("click", () => toggleCollapse(p));
		bar.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; });
		bar.addEventListener("dragover", (e) => { const src = e.dataTransfer ? e.dataTransfer.types.includes("text/plain") : true; if (src && p.parentElement && panelsIn(p.parentElement).length > 1) { e.preventDefault(); bar.classList.add("pw-drop"); } });
		bar.addEventListener("dragleave", () => bar.classList.remove("pw-drop"));
		bar.addEventListener("drop", (e) => {
			e.preventDefault(); bar.classList.remove("pw-drop");
			const srcId = e.dataTransfer.getData("text/plain"); const src = srcId && document.getElementById(srcId);
			if (src && src !== p && src.parentElement === p.parentElement) swapPanels(src, p);
		});
		p.insertBefore(bar, p.firstChild); // 先把把手落进窗内（游离节点 querySelector 找不到），再由 placeBar 决定：展开态归菜单行尾 / 折叠态留头部
		placeBar(p);
	}
	// v3：展开态把手常驻菜单行尾部；折叠态独立成行放在窗最前（否则 34px 窄条里看不见）
	function placeBar(p) {
		const bar = p.querySelector(".pw-bar"); if (!bar) return;
		if (collapsed.has(p.id)) { if (bar.parentElement !== p) p.insertBefore(bar, p.firstChild); return; }
		const m = p.querySelector(MENU[p.id] || "");
		if (m) { if (m !== bar.parentElement) m.appendChild(bar); }
		else if (bar.parentElement !== p) p.insertBefore(bar, p.firstChild);
	}
	function swapPanels(a, b) {
		const aNext = a.nextSibling, bNext = b.nextSibling;
		if (aNext === b) a.parentElement.insertBefore(b, a);
		else if (bNext === a) b.parentElement.insertBefore(a, b);
		else { a.parentElement.insertBefore(b, aNext); b.parentElement.insertBefore(a, bNext); }
		saveSlots(); buildGutters(); persist();
	}
	function saveSlots() {
		const groups = new Map();
		for (const id of Object.keys(NAMES)) {
			const el = document.getElementById(id); if (!el || !el.parentElement) continue;
			const key = (el.parentElement.className || "default").split(/\s+/)[0];
			if (!groups.has(key)) groups.set(key, []);
			groups.get(key).push(id);
		}
		for (const [key, list] of groups) if (list.length > 1) S.slots[key] = list;
	}
	function applySlots() {
		for (const [key, order] of Object.entries(S.slots || {})) {
			const cls = String(key).replace(/^\./, "").split(/\s+/)[0];
			const host = document.querySelector("." + cls); if (!host) continue;
			for (const id of order) { const el = document.getElementById(id); if (el && el.parentElement === host) host.appendChild(el); }
		}
	}

	function axisOf(el) { try { return getComputedStyle(el.parentElement).flexDirection === "column" ? "h" : "w"; } catch { return "w"; } }
	function trackFor(p) { return TRACKS.find((t) => t.target === "#" + p.id || (p.closest && p.closest(t.target))); }
	// 折叠时：同组兄弟面板自动 flex:1 填满腾出的空间（官方 .taglib 是固定高度窗，不补位会留大片空白）；展开时还原兄弟原样
	function siblingsFor(p) { return p.parentElement ? [...p.parentElement.children].filter((c) => c !== p && c.id && NAMES[c.id]) : []; }
	function applyCollapse(p, on) {
		const axis = axisOf(p);
		if (on) {
			datasetSave(p);
			for (const s of siblingsFor(p)) { s.dataset.sf = s.style.flex || ""; s.style.flex = "1 1 auto"; } // 兄弟补位
			const tr = trackFor(p);
			if (tr) { S.tracks[tr.id + "_prev"] = S.tracks[tr.id] != null ? S.tracks[tr.id] : null; S.tracks[tr.id] = 0; } // 轨道收紧
			collapsed.add(p.id); p.classList.add("pw-collapsed");
			placeBar(p); // 折叠：把手挪回独立行，留在窄条可见处
			if (axis === "w") { p.style.flex = "0 0 auto"; p.style.width = "34px"; p.style.minWidth = "34px"; }
			else { p.style.flex = "0 0 auto"; p.style.height = "28px"; p.style.minHeight = "28px"; }
			if (tr) applyTrack(tr);
		} else {
			collapsed.delete(p.id); p.classList.remove("pw-collapsed");
			placeBar(p); // 展开：把手回到菜单行尾部
			datasetRestore(p);
			for (const s of siblingsFor(p)) { s.style.flex = s.dataset.sf || ""; delete s.dataset.sf; } // 兄弟归位
			const tr = trackFor(p);
			if (tr) { S.tracks[tr.id] = S.tracks[tr.id + "_prev"] != null ? S.tracks[tr.id + "_prev"] : S.tracks[tr.id] || (axis === "w" ? 0.24 : 0.22); delete S.tracks[tr.id + "_prev"]; applyTrack(tr); }
		}
		S.collapsed = [...collapsed]; persist();
	}
	function toggleCollapse(p) { applyCollapse(p, !collapsed.has(p.id)); }
	function datasetSave(p) { p.dataset.ow = p.style.width || ""; p.dataset.oh = p.style.height || ""; p.dataset.of = p.style.flex || ""; }
	function datasetRestore(p) {
		p.style.width = p.dataset.ow || ""; p.style.height = p.dataset.oh || ""; p.style.flex = p.dataset.of || "";
		p.style.minWidth = ""; p.style.minHeight = ""; delete p.dataset.ow; delete p.dataset.oh; delete p.dataset.of;
	}

	function guttersOf() { return [...document.querySelectorAll(".pw-gut")]; }
	function buildGutters() {
		guttersOf().forEach((g) => g.remove());
		const ext = !!S.tlExt;
		for (const t of TRACKS) {
			const target = document.querySelector(t.target);
			const host = target && target.parentElement; // 真实父容器，不靠猜
			if (!target || !host) continue;
			const g = document.createElement("div");
			g.className = "pw-gut " + (t.axis === "w" ? "pw-gut-v" : "pw-gut-h");
			g.dataset.track = t.id;
			g.title = "按住拖拽调整大小；拖到线变橙 = 已到允许极限（给别的窗留最低空间）";
			if (ext && (t.id === "tl" || t.id === "right")) {
				const m = document.querySelector(".main"); if (m) m.appendChild(g); // 拉长模式：绝对定位在边界上（不占网格格），坐标由 layoutExtTracks 跟随
			} else {
				// 拖拽条放在被调面板与邻居的边界上：target 不是组内第一个 → 放它前面；是第一个 → 放它后面
				const sibs = [...host.children].filter((c) => !c.classList.contains("pw-gut"));
				if (sibs.indexOf(target) > 0) host.insertBefore(g, target);
				else host.insertBefore(g, target.nextSibling);
			}
			g.addEventListener("pointerdown", (e) => startTrackDrag(t, g, e));
		}
		const bottom = document.querySelector(".bottomrow"); // 时间轴右边框专属线（永远贴在时间轴区右缘）
		if (bottom) buildTlxGutter(bottom);
	}
	function buildTlxGutter(bottom) {
		const g = document.createElement("div");
		g.className = "pw-gut pw-gut-v pw-gut-tlx";
		g.title = "往右拖：时间轴横贯底部（右列提示词窗变整列，标签库是其内子窗）· 往左拖：回缩 · 双击也可切换";
		bottom.appendChild(g);
		g.addEventListener("pointerdown", (e) => {
			try { g.setPointerCapture(e.pointerId); } catch { }
			const sx = e.clientX; let done = false;
			const off = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
			const move = (ev) => {
				if (done) return;
				const dx = ev.clientX - sx;
				if (dx > 30 && !S.tlExt) { done = true; setTlExt(true); off(); }
				else if (dx < -30 && S.tlExt) { done = true; setTlExt(false); off(); }
			};
			const up = () => off();
			window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
			e.preventDefault();
		});
		g.addEventListener("dblclick", () => setTlExt(!S.tlExt));
	}
	function setTlExt(on) {
		const main = $(".main"), leftcol = $(".leftcol"), bottom = $(".bottomrow");
		if (!main || !leftcol || !bottom) return;
		if (on) {
			if (bottom.parentElement !== main) main.appendChild(bottom); // 时间轴区升格为主区全宽行
			const rc = document.querySelector(".rightcol");
			if (rc) rc.style.width = ""; bottom.style.height = ""; // 网格接管：摘掉普通模式写下的 inline 尺寸（旧尺寸不摘 → 面板锁死 → 右缘空白缝）
			main.classList.add("tl-ext"); S.tlExt = true;
		} else {
			if (bottom.parentElement !== leftcol) leftcol.appendChild(bottom);
			main.classList.remove("tl-ext"); main.style.gridTemplateColumns = ""; main.style.gridTemplateRows = "";
			S.tlExt = false;
		}
		persist(); buildGutters(); layoutExtTracks(); // 先重建拖拽线再定位它们：顺序反了新线会漏掉绝对定位
		if (!on) for (const t of TRACKS) if (typeof S.tracks[t.id] === "number") applyTrack(t); // 回普通模式：按记忆比例恢复 inline 尺寸
		relinkTracks(); // 进入/退出拉长都会改变左列与右列的可用空间：媒体架/标签库立即按新空间重算
		setTimeout(() => window.dispatchEvent(new Event("resize")), 30); // 提示时间轴画布重排
	}
	function layoutExtTracks() {
		const main = $(".main"); if (!main || !main.classList.contains("tl-ext")) return;
		const mw = main.getBoundingClientRect().width || 1, mh = main.getBoundingClientRect().height || 1;
		const rightPx = Math.max(240, Math.min((typeof S.tracks.right === "number" ? S.tracks.right : 0.24) * mw, 0.72 * mw, mw - 316)); // 0.72 必须等于 TRACKS 里 right 的 maxRatio：两处上限不一致时，拖过旧上限会被网格下一帧按回去，面板看起来"拖不动、监视器不联动"；mw-316 是监视器硬底线，三处上限必须一致
		const tlPx = Math.max(60, Math.min((typeof S.tracks.tl === "number" ? S.tracks.tl : 0.25) * mh, 0.62 * mh));
		main.style.gridTemplateColumns = "minmax(0,1fr) " + Math.round(rightPx) + "px"; // minmax(0,1fr)：裸 1fr 的轨道最小宽度=内容最小宽度，左列拒绝再窄就会让右列溢出压到监视器上面（遮挡 Run 按钮）
		main.style.gridTemplateRows = "minmax(0,1fr) " + Math.round(tlPx) + "px";
		tlFit();
		// 绝对定位的两根拖拽线跟随边界：竖线只跨上排（提示词窗|监视器边界），横线贴在时间轴上缘
		const gR = document.querySelector('.pw-gut[data-track="right"]');
		if (gR) { gR.style.position = "absolute"; gR.style.margin = "0"; gR.style.width = "7px"; gR.style.height = "auto"; gR.style.top = "0"; gR.style.bottom = tlPx + "px"; gR.style.left = "auto"; gR.style.right = (rightPx - 3) + "px"; }
		const gT = document.querySelector('.pw-gut[data-track="tl"]');
		if (gT) { gT.style.position = "absolute"; gT.style.margin = "0"; gT.style.height = "7px"; gT.style.width = "100%"; gT.style.left = "0"; gT.style.right = "0"; gT.style.top = "auto"; gT.style.bottom = (tlPx - 3) + "px"; }
	}
	function hostSize(host, axis) { return (host.getBoundingClientRect()[axis === "w" ? "width" : "height"]) || 1; }
	// 硬底线（P11）：右列最大不止按比例 72%，还必须给媒体架最小 180 + 监视器最小 100 + 缝隙缓冲 36 留路——窗口再窄监视器也有一条活路，不会被挤成 0
	function rightCap(hs) { return Math.min(0.72 * hs, hs - 316); } // hs 必须是宿主全宽；0.72 与 TRACKS 里 right 的 maxRatio 保持一致
	// 四窗联动保底：任何一个窗改变大小，其余按记忆比例跟着缩（媒体架不跟着缩就会凸出左列、被提示词窗盖住——"运行按钮被遮"就是这么来的）
	function relinkTracks(skipId) {
		for (const tt of TRACKS) if (tt.id !== skipId && (tt.id === "media" || tt.id === "tags")) applyTrack(tt);
	}
	// P27 剪映式折叠升级：先按最小可读行高分配轨高；空间仍不够时按「音频轨→次级视频轨」顺序折叠，主轨永不折叠；被折叠的轨道有指示钮可展开，内容从不删除
	function tlFit() {
		const brow = document.querySelector(".bottomrow"); if (!brow) return;
		const bodyEl = brow.querySelector(".tl-body");
		const bodyH = bodyEl ? bodyEl.getBoundingClientRect().height : Math.max(150, brow.getBoundingClientRect().height - 40); // v3：窗口只剩顶行菜单34+余量（参数条/横幅/左槽都不再常驻）
		const RULER = 24, MAIN_MIN = 48, SUB_MIN = 40, AUD_MIN = 28;
		const root = document.documentElement.style;
		const sEl = brow.querySelector("#vTrack2"), aEl = brow.querySelector("#aTrack");
		const gS = brow.querySelector(".g-tracks2"), gA = brow.querySelector(".g-aud");
		const strk = brow.querySelector(".tl-strack"), gSt = brow.querySelector(".g-strack"); // 字幕轨（批次4）一并计入折叠账
		const SUBH = strk ? 26 : 0;
		// T1①：除主轨外，空轨整条不存在（数据为空 → 连同行高/轨头/空槽占位一起不显示）。轨道2 的“新建”临时空槽由 S.createV2 显式打开。
		const TS = window.TS || {}; // T1：panewins 内的 S 是窗布局状态，时间轴数据在 window.TS（全局导演台状态）
		const hasAud = !!(TS.auds && TS.auds.length), hasSub = !!(TS.subs && TS.subs.length);
		const hasV2 = !!((TS.clips2 && TS.clips2.length) || TS.createV2);
		let aShow = !!aEl && hasAud && !S.tlHideAud, sShow = !!sEl && hasV2 && !S.tlHideSub;
		let subShow = !!strk && hasSub && !S.tlHideSubs;
		let need = RULER + MAIN_MIN + (subShow ? SUBH : 0) + (aShow ? AUD_MIN : 0) + (sShow ? SUB_MIN : 0);
		if (bodyH < need && aShow) { aShow = false; need -= AUD_MIN; } // 折叠顺序自下而上：音频轨先收（剪映）
		if (bodyH < need && subShow) { subShow = false; need -= SUBH; } // 字幕轨第二收
		if (bodyH < need && sShow) { sShow = false; need -= SUB_MIN; }  // 最后收次级视频轨；主轨永远保留（硬规则）
		const avail = Math.max(MAIN_MIN, bodyH - RULER - (subShow ? SUBH : 0));
		const mins = MAIN_MIN + (sShow ? SUB_MIN : 0) + (aShow ? AUD_MIN : 0);
		const extra = Math.max(0, avail - mins);
		let v = MAIN_MIN + Math.round(extra * 0.62); // 富余高度按「主轨 62% · 轨道2 22% · 音频轨其余」分配（剪映式：窗口变高轨道跟着长高）
		const prefH = window.TLPrefs && Number(window.TLPrefs.trackHeight); // T4：轨道高度滑杆偏好（真实改主视频轨行高）
		if(Number.isFinite(prefH) && prefH > 0){
			const maxV = Math.max(MAIN_MIN, bodyH - RULER - (subShow ? SUBH : 0) - (sShow ? SUB_MIN : 0) - (aShow ? AUD_MIN : 0));
			v = Math.max(MAIN_MIN, Math.min(prefH, maxV));
		}
		const s = sShow ? SUB_MIN + Math.round(extra * 0.22) : 0;
		const a = aShow ? AUD_MIN + Math.max(0, extra - Math.round(extra * 0.62) - Math.round(extra * 0.22)) : 0;
		root.setProperty("--vtrackH", v + "px");
		root.setProperty("--vtrack2H", s + "px");
		root.setProperty("--atrackH", a + "px");
		if (sEl) sEl.style.display = sShow ? "" : "none";
		if (gS) gS.style.display = sShow ? "" : "none";
		if (aEl) aEl.style.display = aShow ? "" : "none";
		if (gA) gA.style.display = aShow ? "" : "none";
		if (strk) strk.style.display = subShow ? "" : "none";
		if (gSt) gSt.style.display = subShow ? "" : "none";
		// D1：轨道头列与轨道行同步折叠/展开（被折叠的轨头隐藏；状态在 S.trackState 里原样保留，重新露出时还原）
		const setTkRow = (id, on) => { const r = brow.querySelector("#" + id); if (r) r.style.display = on ? "" : "none"; };
		setTkRow("tkRowV1", true); // 主轨必留
		setTkRow("tkRowV2", sShow);
		setTkRow("tkRowAud", aShow);
		setTkRow("tkRowSub", subShow);
		// 折叠指示钮（v3：常驻顶行菜单尾部，index.html 预置 #tlFoldBtn）：有轨道被折叠才出现；点它尝试全部展开，高度不够会自动保持折叠并给出提示
		const folded = (hasAud && aEl && !aShow ? 1 : 0) + (hasSub && strk && !subShow ? 1 : 0) + (hasV2 && sEl && !sShow ? 1 : 0);
		let btn = brow.querySelector(".tl-fold");
		if (!btn) {
			const ta = brow.querySelector(".tl-a");
			if (ta) { btn = document.createElement("button"); btn.type = "button"; btn.className = "tb-ic tl-fold"; ta.appendChild(btn); }
		}
		if (btn) btn.onclick = () => {
			S.tlHideAud = false; S.tlHideSub = false; S.tlHideSubs = false; tlFit(); persist();
			const left = (aEl && aEl.style.display === "none" ? 1 : 0) + (strk && strk.style.display === "none" ? 1 : 0) + (sEl && sEl.style.display === "none" ? 1 : 0);
			if (left) toast("时间轴高度不够，已自动保持折叠 —— 拖时间轴上缘的横线把时间轴变高再展开");
		}
		if (btn) { btn.style.display = folded ? "inline-flex" : "none"; btn.textContent = "⌄" + folded; btn.title = "已折叠 " + folded + " 条轨道：点一下尝试展开（高度不足会自动保持折叠）"; }
		// v3：顶行轨道图标钮随折叠置灰（哪条轨被收，哪个钮暗；置灰不消失=剪映式）
		// T1①：空轨隐藏不等于按钮禁用——「2」是新建轨道2的入口，始终可点；♪/文保留作提示入口。
		const tk2 = brow.querySelector("#tk2"), tka = brow.querySelector("#btnAudHead"), tks = brow.querySelector("#tkSub");
		if (tk2) tk2.disabled = false;
		if (tka) tka.disabled = false;
		if (tks) tks.disabled = false;
		try { if (window.redrawClipWaves) requestAnimationFrame(() => window.redrawClipWaves()); } catch { } // T4：行高变→片段内波形 canvas 重量重绘
	}
	function applyTrack(t) {
		const target = document.querySelector(t.target);
		const host = target && target.parentElement;
		if (!host || !target) return;
		if (S.tlExt && (t.id === "tl" || t.id === "right")) return; // 拉长模式这两个窗由网格轨道管尺寸：在这里写 inline 等于把面板重新锁死（列右缘空白缝的真凶）
		const r = S.tracks[t.id];
		if (typeof r !== "number") return;
		const hs = hostSize(host, t.axis);
		const lim = t.id === "right" ? rightCap(hs) : t.maxRatio * hs;
		const px = Math.max(t.min, Math.min(r * hs, lim));
		target.style.flex = "0 0 auto";
		if (t.axis === "w") { target.style.width = px + "px"; target.style.minWidth = "0"; }
		else { target.style.height = px + "px"; target.style.minHeight = "0"; }
		if (t.id === "tl") tlFit(); // 时间轴行高一变，轨道高度立刻跟随
	}
	/* T1①：数据驱动的内容变更调用的轨道显示同步。
	   没有手动拖过时间轴高度（.bottomrow 还没显式高度）时，不能跑 tlFit——它会按当前内容高度算富余并把时间轴越压越矮；
	   这时只切空轨的显隐（高度用 CSS 默认），时间轴高度随内容自然伸缩。
	   一旦用户拖过高度（S.tracks.tl 有数或 brow.style.height 存在），就回到原 tlFit 的按高分配+空间不足折叠逻辑。 */
	function syncTracks(){
		const brow = document.querySelector(".bottomrow"); if (!brow) return;
		if (brow.style.height || typeof S.tracks.tl === "number") return tlFit();
		const TS = window.TS || {};
		const hasAud = !!(TS.auds && TS.auds.length), hasSub = !!(TS.subs && TS.subs.length);
		const hasV2 = !!((TS.clips2 && TS.clips2.length) || TS.createV2);
		const root = document.documentElement.style;
		const prefH = window.TLPrefs && Number(window.TLPrefs.trackHeight); // T4：轨道高度偏好
		const hMain = Number.isFinite(prefH) && prefH > 0 ? Math.max(48, Math.min(140, prefH)) : 96;
		root.setProperty("--vtrackH", hMain + "px");
		root.setProperty("--vtrack2H", (Number.isFinite(prefH) && prefH > 0 ? Math.max(28, Math.round(hMain * 0.55)) : 44) + "px");
		root.setProperty("--atrackH", (Number.isFinite(prefH) && prefH > 0 ? Math.max(28, Math.round(hMain * 0.5)) : 48) + "px");
		const aShow = hasAud && !S.tlHideAud, sShow = hasV2 && !S.tlHideSub, subShow = hasSub && !S.tlHideSubs;
		const setDisp = (sel, on) => { const el = brow.querySelector(sel); if (el) el.style.display = on ? "" : "none"; };
		setDisp("#vTrack2", sShow); setDisp("#aTrack", aShow); setDisp(".tl-strack", subShow);
		setDisp("#tkRowV2", sShow); setDisp("#tkRowAud", aShow); setDisp("#tkRowSub", subShow);
		setDisp("#tkRowV1", true);
		const btn = brow.querySelector(".tl-fold"); if (btn) btn.style.display = "none";
		const tk2 = brow.querySelector("#tk2"), tka = brow.querySelector("#btnAudHead"), tks = brow.querySelector("#tkSub");
		if (tk2) tk2.disabled = false; if (tka) tka.disabled = false; if (tks) tks.disabled = false;
		try { if (window.redrawClipWaves) requestAnimationFrame(() => window.redrawClipWaves()); } catch { }
	}
	function startTrackDrag(t, g, e) {
		try { g.setPointerCapture(e.pointerId); } catch { } // 合成/后台输入的 pointerId 可能无效：抓持失败也没关系，move/up 都挂在 window 上照样拖
		const target = document.querySelector(t.target);
		const host = target && target.parentElement;
		if (!target || !host) return;
		const extMode = !!S.tlExt && (t.id === "tl" || t.id === "right"); // 拉长模式下这两根线改网格轨道而不是改面板
		const move = (ev) => {
			const hr = host.getBoundingClientRect();
			let px;
			// 统一方向规则：被调窗在容器尾侧（右列/时间轴/标签库）→ 从右缘/底缘反算；头侧（媒体架）→ 从左缘正算
			if (t.id === "right") px = hr.right - ev.clientX;
			else if (t.id === "tl" || t.id === "tags") px = hr.bottom - ev.clientY;
			else px = t.axis === "w" ? ev.clientX - hr.left : ev.clientY - hr.top;
			const hs0 = hostSize(host, t.axis);
			const lim = t.id === "right" ? rightCap(hs0) : t.maxRatio * hs0;
			g.classList.toggle("pw-gut-max", px > lim || px < t.min); // 到极限变橙：不是坏了，是这窗允许的最大/最小到了
			px = Math.max(t.min, Math.min(px, lim));
			if (extMode) {
				S.tracks[t.id] = px / hostSize(host, t.axis); // 即时保存比例：否则 layoutExtTracks 会把网格拉回旧比例，拖了等于没拖
				const m = document.querySelector(".main");
				if (target.style.width) target.style.width = ""; if (target.style.height) target.style.height = ""; // 拉长模式改的是网格轨道：必须摘掉面板身上的旧 inline 尺寸，否则面板被锁在旧宽度、网格变宽，右缘就多出一条空白缝
				if (t.id === "right") m.style.gridTemplateColumns = "minmax(0,1fr) " + Math.round(px) + "px";
				else m.style.gridTemplateRows = "minmax(0,1fr) " + Math.round(px) + "px";
				layoutExtTracks(); // 网格轨道与两根绝对定位拖拽线一起跟随
				relinkTracks(t.id); // 拖拽实时联动（拉长模式）
				if (t.id === "tl") tlFit(); // P27：拉长模式拖 tl 线时轨高/折叠也实时跟随
				return;
			}
			target.style.flex = "0 0 auto";
			if (t.axis === "w") target.style.width = px + "px"; else target.style.height = px + "px";
			relinkTracks(t.id); // 拖拽实时联动：提示词窗变宽的同时媒体架同步收窄，监视器永远留活路（保底 ≥53px）
			if (t.id === "tl") tlFit(); // P27：拖时间轴边界时轨道高度实时跟随（不够高当场折叠，够高当场还原）
		};
		const up = () => {
			window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
			g.classList.remove("pw-gut-max");
			if (extMode) persist();
			else {
				const px = t.axis === "w" ? target.getBoundingClientRect().width : target.getBoundingClientRect().height;
				S.tracks[t.id] = px / hostSize(host, t.axis);
				persist();
			}
			relinkTracks(t.id); // 松手联动收尾：把所有还挂旧尺寸的窗按新容器重算一遍
			if (t.id === "tl") tlFit(); // P27：松手后按新行高重新分配轨高/折叠
		};
		window.addEventListener("pointermove", move); // 挂 window 而不是挂线：拉长模式中线会跟着边界挪走，挂线上拖到中途会失联
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		e.preventDefault();
	}

	const css = document.createElement("style");
	css.textContent = [
		".pw-bar{display:inline-flex;align-items:center;gap:6px;margin-left:auto;flex:none;user-select:none;white-space:nowrap;font-size:11px;color:#aab3c5}",
		".pw-grip{cursor:grab;padding:0 3px;opacity:.55}.pw-grip:active{cursor:grabbing}",
		".pw-name{opacity:.45;font-size:10px}",
		".pw-c{border:1px solid var(--line,#2a2a33);background:transparent;color:#aab3c5;border-radius:6px;padding:2px 7px;cursor:pointer;font-size:11px}",
		".pw-c:hover{border-color:#6c8cff;color:#eaf0ff}",
		".pw-bar.pw-drop{outline:2px dashed #6c8cff;outline-offset:-2px;background:rgba(108,140,255,.14)}",
		".pw-collapsed>*:not(.pw-bar){display:none!important}",
		".pw-collapsed{border:1px solid var(--line,#2a2a33)}",
		".pw-collapsed>.pw-bar{display:flex;flex-direction:column;align-items:center;gap:3px;padding:3px 2px;margin-left:0}",
		".pw-collapsed .pw-name{writing-mode:vertical-rl;text-orientation:upright}",
		".pw-gut{position:relative;z-index:7;touch-action:none;flex:0 0 7px}",
		".pw-gut-v{cursor:col-resize;margin:0 -2.5px}.pw-gut-h{cursor:row-resize;margin:-2.5px 0}", // v3：线净宽 7-5=2px = 窗间 2px 缝隙本身（旧 -3px→1px 缝）
		'.pw-gut::after{content:"";position:absolute;background:#3a3a45;transition:background .12s,width .12s,height .12s}',
		".pw-gut-v::after{left:3px;top:0;bottom:0;width:1px}.pw-gut-h::after{top:3px;left:0;right:0;height:1px}",
		".pw-gut:hover::after,.pw-gut:active::after{background:#6c8cff}",
		".pw-gut-v.pw-gut-max::after{background:#ff8a4c;width:3px;left:2px}.pw-gut-h.pw-gut-max::after{background:#ff8a4c;height:3px;top:2px}",
		".pw-gut-v:hover::after{width:3px;left:2px}.pw-gut-h:hover::after{height:3px;top:2px}",
		".pw-gut-tlx{position:absolute;right:0;top:0;bottom:0;width:7px;flex:none;cursor:ew-resize;z-index:8}",
		".pw-gut-tlx::after{left:3px;top:0;bottom:0;width:2px;background:#4a5878}",
		".pw-gut-tlx:hover::after{width:4px;left:2px;background:#6c8cff}",
		".bottomrow{position:relative;overflow:hidden}",
		".rightcol{overflow:hidden}",
		"#panelTags{overflow:hidden}",
		".main.tl-ext{display:grid;grid-template-columns:minmax(0,1fr) 352px;grid-template-rows:minmax(0,1fr) 180px;position:relative}",
		".main.tl-ext .leftcol{grid-area:1/1;min-width:0}.main.tl-ext .rightcol{grid-area:1/2;min-height:0;width:auto}", // width:auto：拉长模式右列交给网格轨道管，官方固定宽 352px 不放开就会和网格脱开（右缘空白缝）；v3 卡片化后 border-left 撤除
		".main.tl-ext .bottomrow{grid-column:1/3;width:auto;height:auto}", // 拉长时右列=提示词窗整窗；标签库仍在其下方作子窗（提示词页才显示，不隐藏）
	].join("");
	document.head.appendChild(css);

	const boot = () => {
		for (const p of Object.keys(NAMES)) { const el = document.getElementById(p); if (el) barFor(el); }
		for (const p of Object.keys(NAMES)) { const el = document.getElementById(p); if (el) placeBar(el); } // v3：先把把手嵌进各窗顶行菜单再建线
		applySlots(); buildGutters();
		for (const t of TRACKS) if (typeof S.tracks[t.id] === "number") applyTrack(t);
		if (S.tlExt) setTlExt(true);
		for (const id of collapsed) { const el = document.getElementById(id); if (el) applyCollapse(el, true); } // 刷新后直接恢复折叠态（原 toggle 写法会反向展开）
		window.addEventListener("resize", () => { for (const t of TRACKS) if (typeof S.tracks[t.id] === "number") applyTrack(t); layoutExtTracks(); });
	};
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

	// M2：把参数配置里的面板布局快照（qstudio.pw.tela.v1 的 JSON）在运行中应用（跨浏览器/清过 localStorage 时由 TelaStore.restore 调用；同浏览器刷新已由 boot 按 localStorage 应用）
	function applyStateSnapshot(snap) {
		try {
			if (!snap || typeof snap !== "object") return false;
			for (const id of [...collapsed]) { const el = document.getElementById(id); if (el) applyCollapse(el, false); } // 先全部展开回初始样式
			S.slots = Object.assign({}, snap.slots || {});
			applySlots();
			const nextTracks = {};
			for (const [k, v] of Object.entries(snap.tracks || {})) if (!k.endsWith("_prev") && typeof v === "number") nextTracks[k] = v;
			S.tracks = nextTracks;
			S.collapsed = Array.isArray(snap.collapsed) ? snap.collapsed.slice() : [];
			S.tlExt = !!snap.tlExt;
			buildGutters();
			for (const t of TRACKS) if (typeof S.tracks[t.id] === "number") applyTrack(t);
			setTlExt(!!snap.tlExt);
			for (const id of S.collapsed) { const el = document.getElementById(id); if (el && !collapsed.has(id)) applyCollapse(el, true); }
			relinkTracks(); layoutExtTracks(); persist();
			if (window.ClipKit) window.ClipKit.fitRows();
			return true;
		} catch { return false; }
	}
	window.PaneWins = { TRACKS, swap: swapPanels, applyState: applyStateSnapshot, tlFit: () => { try { tlFit(); } catch { } }, syncTracks: () => { try { syncTracks(); } catch { } }, tlExt: (v) => setTlExt(v == null ? !S.tlExt : !!v), togglePanel: (id) => { const el = document.getElementById(id); if (el) applyCollapse(el, !collapsed.has(id)); }, expandAll: () => { for (const id of [...collapsed]) { const el = document.getElementById(id); if (el) applyCollapse(el, false); } }, refresh: () => { buildGutters(); for (const t of TRACKS) applyTrack(t); layoutExtTracks(); },
		// v3批次B：标签库条件存在——只在提示词窗「提示词」页时显示；隐藏时它的拖线一起收起，flex 列里提示词窗自动占满
		tagsVisible: (on) => { const el = document.getElementById("panelTags"); if (!el) return; el.style.display = on ? "" : "none"; for (const g of guttersOf()) if (g.dataset.track === "tags") g.style.display = on ? "" : "none"; if (on) { const t = TRACKS.find((x) => x.id === "tags"); if (t) applyTrack(t); } if (window.ClipKit) window.ClipKit.fitRows(); } };
})();
