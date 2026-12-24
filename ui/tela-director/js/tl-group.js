/* tl-group.js — 时间轴：建组/解除组合、组内联动拖动、空白框选多选、分离音频（2026-12-25）
 * 纯增量，加载于 timeline.js / clipkit.js 之后；依赖全局 S / layout / renderClips / drawWave / pushUndo / toast。 */
(function () {
	"use strict";
	const $ = id => document.getElementById(id);
	const allItems = () => (S.clips || []).concat(S.clips2 || [], S.auds || []);
	const isAud = x => !!(x && typeof x.dur === "number" && x.url && !x.versions && (S.auds || []).indexOf(x) >= 0);
	const setSel = (v) => { allItems().forEach(x => { x.sel = !!v; }); renderClips(); drawWave(); renderSubs(); updateInfo(); };
	const groupOf = x => x && x.groupId ? String(x.groupId) : null;
	const groupMembers = gid => allItems().filter(x => groupOf(x) === gid);
	const selItems = () => allItems().filter(x => x.sel);
	const groupNo = gid => { const m = /^g(\d+)$/.exec(String(gid || "")); return m ? m[1] : "?"; };

	function paintGroups(){
		// 视频/图片卡角标
		document.querySelectorAll('#vTrack .clip,#vTrack2 .clip').forEach(el => {
			const c = allItems().find(x => String(x.id) === String(el.dataset.id));
			const gid = c ? groupOf(c) : null;
			el.classList.toggle('tl-grouped', !!gid);
			let b = el.querySelector('.tl-group-tag');
			if(gid){
				if(!b){ b = document.createElement('span'); b.className = 'tl-group-tag'; el.appendChild(b); }
				b.textContent = '组' + groupNo(gid); b.style.left = ''; b.style.right = '3px';
			} else if(b) b.remove();
		});
		// 音频：在轨道上叠组标记（不干扰 canvas 波形）
		const host = $('tlCanvas'); if(!host) return;
		let layer = $('tlGroupAudLayer');
		if(!layer){ layer = document.createElement('div'); layer.id = 'tlGroupAudLayer'; layer.className = 'tl-group-aud-layer'; host.appendChild(layer); }
		layer.innerHTML = '';
		(S.auds || []).filter(a => groupOf(a)).forEach(a => {
			const tr = audLaneEl(audLaneOf(a)); if(!tr) return;
			const b = document.createElement('span');
			b.className = 'tl-group-tag tl-group-aud-tag';
			b.textContent = '组' + groupNo(groupOf(a));
			b.style.left = Math.max(0, Math.round(a.start * S.zoom) + 3) + 'px';
			b.style.top = Math.round(tr.offsetTop + 2) + 'px';
			layer.appendChild(b);
		});
	}
	const _origRenderClips = window.renderClips;
	if(typeof _origRenderClips === 'function') window.renderClips = function(){ const r = _origRenderClips.apply(this, arguments); try{ paintGroups(); }catch{} return r; };
	const _origDrawWave = window.drawWave;
	if(typeof _origDrawWave === 'function') window.drawWave = function(){ const r = _origDrawWave.apply(this, arguments); try{ paintGroups(); }catch{} return r; };

	const style = document.createElement('style');
	style.textContent = [
		'.tl-group-tag{position:absolute;top:2px;right:3px;z-index:5;font-size:9px;line-height:12px;padding:0 4px;border-radius:4px;',
		'background:rgba(56,189,248,.22);border:1px solid rgba(56,189,248,.55);color:#bae6fd;pointer-events:none;white-space:nowrap}',
		'.tl-grouped{outline:1px solid rgba(56,189,248,.45);outline-offset:-1px}',
		'.tl-group-aud-layer{position:absolute;inset:0;pointer-events:none;z-index:6}',
		'.tl-group-aud-tag{position:absolute}',
		'#tlMarquee{position:absolute;z-index:30;border:1px solid #38bdf8;background:rgba(56,189,248,.14);pointer-events:none}'
	].join('\n');
	document.head.appendChild(style);

	function groupAction(){
		const sel = selItems();
		if(!sel.length) return toast('先框选或右键选中要组合的素材');
		const gids = sel.map(groupOf).filter(Boolean);
		if(gids.length){
			const gid = gids[0];
			const members = groupMembers(gid);
			members.forEach(x => { delete x.groupId; });
			pushUndo('解除组合'); layout(); paintGroups();
			if(window.TelaStore && TelaStore.markDirty) TelaStore.markDirty();
			toast('已解除组合（' + members.length + ' 个素材恢复独立）');
			return false;
		}
		const gid = 'g' + String(Date.now()).slice(-8);
		sel.forEach(x => { x.groupId = gid; });
		pushUndo('建组'); layout(); paintGroups();
		if(window.TelaStore && TelaStore.markDirty) TelaStore.markDirty();
		toast('已建组「组' + groupNo(gid) + '」：' + sel.length + ' 个素材，拖动任一成员整组一起移动');
		return true;
	}
	const groupMenuItem = () => ({ ic: '⛓', t: groupOf(selItems()[0]) ? '解除组合' : '建组', f: groupAction });

	/* 组内联动拖动：记录拖动前快照，pointerup 后若被拖项属于组，按 delta 同步同组其它成员 */
	let snapBeforeGroup = null;
	window.addEventListener('pointerdown', e => {
		if(e.button !== 0) return;
		snapBeforeGroup = new Map(allItems().map(x => [x, Number(x.start) || 0]));
	}, true);
	window.addEventListener('pointerup', () => setTimeout(() => {
		if(!snapBeforeGroup) return;
		try {
			const moved = [...snapBeforeGroup.keys()].find(x => Math.abs((Number(x.start) || 0) - snapBeforeGroup.get(x)) > 1e-4);
			const gid = moved && groupOf(moved);
			if(gid){
				const delta = (Number(moved.start) || 0) - snapBeforeGroup.get(moved);
				groupMembers(gid).forEach(x => {
					if(x === moved) return;
					const base = snapBeforeGroup.get(x);
					if(base == null) return;
					x.start = Math.max(0, Math.round((base + delta) * 1000) / 1000);
				});
				S._skipPackMain = true;
				try { layout(); } finally { S._skipPackMain = false; }
				paintGroups();
				if(window.TelaStore && TelaStore.markDirty) TelaStore.markDirty();
			}
		} catch(e){ }
		snapBeforeGroup = null;
	}, 0), true);

	/* 空白框选多选 */
	(function marquee(){
		const cv = $('tlCanvas'); if(!cv) return;
		let box = null, sx = 0, sy = 0, active = false;
		const localRect = () => { const r = cv.getBoundingClientRect(); return { x: r.left, y: r.top }; };
		cv.addEventListener('pointerdown', e => {
			if(e.button !== 0 || e.target.closest('.clip,.join,.clip-slot,.tl-drop-ghost,#tlGroupAudLayer')) return;
			const o = localRect(); sx = e.clientX - o.x; sy = e.clientY - o.y; active = true;
			box = document.createElement('div'); box.id = 'tlMarquee';
			box.style.left = sx + 'px'; box.style.top = sy + 'px'; box.style.width = '0px'; box.style.height = '0px';
			cv.appendChild(box);
		}, true);
		window.addEventListener('pointermove', e => {
			if(!active || !box) return;
			const o = localRect(), x = e.clientX - o.x, y = e.clientY - o.y;
			box.style.left = Math.min(sx, x) + 'px'; box.style.top = Math.min(sy, y) + 'px';
			box.style.width = Math.abs(x - sx) + 'px'; box.style.height = Math.abs(y - sy) + 'px';
		}, true);
		window.addEventListener('pointerup', e => {
			if(!active || !box) return;
			active = false;
			const o = localRect(), x1 = Math.min(sx, e.clientX - o.x), x2 = Math.max(sx, e.clientX - o.x);
			const y1 = Math.min(sy, e.clientY - o.y), y2 = Math.max(sy, e.clientY - o.y);
			box.remove(); box = null;
			if(Math.abs(x2 - x1) < 6 && Math.abs(y2 - y1) < 6) return; // 单击不干预原选片段/播放头行为
			const hit = [];
			document.querySelectorAll('#vTrack .clip,#vTrack2 .clip').forEach(el => {
				const r = el.getBoundingClientRect();
				const l = r.left - o.x, rr = r.right - o.x, t = r.top - o.y, b = r.bottom - o.y;
				if(l < x2 && rr > x1 && t < y2 && b > y1){
					const c = (S.clips || []).concat(S.clips2 || []).find(c => String(c.id) === String(el.dataset.id));
					if(c) hit.push(c);
				}
			});
			(S.auds || []).forEach(a => {
				const tr = audLaneEl(audLaneOf(a)); if(!tr) return;
				const t = tr.offsetTop, b = t + tr.offsetHeight;
				const l = a.start * S.zoom, rr = (a.start + a.dur) * S.zoom;
				if(l < x2 && rr > x1 && t < y2 && b > y1) hit.push(a);
			});
			setSel(hit);
			toast(hit.length ? ('已框选 ' + hit.length + ' 个素材') : '框选区域没有素材');
		}, true);
	})();

	/* 分离音频：ffmpeg 真导出独立 wav → 新建音频轨 → 视频静音 → 自动建组 */
	async function splitAudio(c){
		if(!c || !c.versions || !c.versions[c.cur]) return toast('该视频没有可用的源素材');
		if(!window.TelaStore || !TelaStore.isHttp()) return toast('分离音频需要在 DSH 插件内操作（file:// 无法调用本地 ffmpeg）');
		const g = c.genParams || {}, ff = (g.engine && g.engine.ffmpegPath) || (window.ClipKit && window.ClipKit.videoEngine && window.ClipKit.videoEngine().exePath) || '';
		try {
			toast('正在用 ffmpeg 分离音轨…');
			const r = await fetch('/api/qwen-studio/tela-split-audio', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ source: c.versions[c.cur], ffmpegPath: ff, name: c.name || '视频' })
			});
			const j = await r.json();
			if(!j || !j.ok) return toast('分离音频失败：' + ((j && j.error) || '未知错误'));
			const lane = audLaneMax() + 1;
			const url = '/api/qwen-studio/tela-director/__media/gen/' + encodeURIComponent(j.file);
			const item = { id: uid(), start: c.start, dur: j.dur > 0 ? j.dur : c.dur, vol: 1,
				name: (c.name || '视频') + '·分离音频', url, srcId: 'split-' + c.id, srcDur: j.dur || c.dur, lane, sel: true };
			S.auds.push(item);
			ensureAudLaneMeta();
			// 视频设无声并同步胶囊/采样页
			const gp = window.ensureGenParams ? window.ensureGenParams(c) : (c.genParams || (c.genParams = {}));
			gp.sound = false;
			if(!gp.request) gp.request = {};
			gp.request.audio = 'none';
			const gid = 'g' + String(Date.now()).slice(-8);
			c.groupId = gid; item.groupId = gid;
			if(window.TelaStore && TelaStore.toAssets){
				// 让分离出的音频也出现在媒体架
				S.all = S.all || [];
				if(!S.all.some(a => a.url === url)) S.all.unshift({ id: 'split-' + c.id, kind: 'aud', name: item.name, url, dur: item.dur });
			}
			// 先清其它选中
			allItems().forEach(x => { x.sel = (x === c || x === item); });
			pushUndo('分离音频');
			layout(); paintGroups();
			if(window.updateGenChip) window.updateGenChip();
			if(window.ClipKit && ClipKit.refreshFace) ClipKit.refreshFace();
			if(window.TelaStore && TelaStore.markDirty) TelaStore.markDirty();
			toast('已分离音轨到新建「音频轨 ' + (lane + 1) + '」，原视频已静音并与音频自动建组「组' + groupNo(gid) + '」');
		} catch(e){ toast('分离音频失败：' + e.message); }
	}

	window.TlGroups = { groupAction, groupMenuItem, splitAudio, paintGroups, selItems, groupOf };
	if(window.renderClips) window.renderClips();
})();
