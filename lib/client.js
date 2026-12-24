window.__ModuleLoader__.load({
	id: "dsh-qwen-studio-custom",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react_jsx_runtime = require("react/jsx-runtime");
		let react = require("react");
		let react_dom = require("react-dom");
		//#region video/client.js
		const base = "/api/h3-video/";
		const labels = {
			queued: "已排队",
			running: "生成中",
			complete: "已完成",
			failed: "生成失败",
			unknown: "等待确认"
		};
		const url = (id) => base + "video?id=" + encodeURIComponent(id);
		async function api(route, data) {
			const response = await fetch(base + route, data ? {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(data)
			} : { cache: "no-store" });
			const value = await response.json();
			if (!response.ok) throw Error(value.error || "请求失败");
			return value;
		}
		const css = `
  .h3page{box-sizing:border-box;height:100%;overflow:auto;padding:clamp(18px,4vw,54px);padding-top:max(32px,var(--dsh-frame-top-clearance,0px));font-family:"Instrument Sans",sans-serif;font-size:14px;line-height:1.55;color:inherit}
  .h3page *{box-sizing:border-box}.h3wrap{max-width:1080px;margin:0 auto}.h3page h1{font-size:clamp(28px,4vw,44px);line-height:1.08;margin:0 0 6px;letter-spacing:-.04em}.h3page h2{margin:0 0 12px;font-size:16px}
  .h3head{border-bottom:1px solid color-mix(in srgb,currentColor 20%,transparent);margin-bottom:24px;padding:8px 0 20px;display:flex;justify-content:space-between;align-items:end;gap:12px}.h3page small,.h3meta{opacity:.72}
  .h3grid{display:grid;grid-template-columns:minmax(240px,5fr) minmax(270px,7fr);gap:clamp(16px,3vw,40px)}.h3form{display:grid;gap:14px;align-content:start}.h3form label{display:grid;gap:5px;font-weight:600}
  .h3page textarea,.h3page select,.h3page input,.h3page button,.h3page a{font:inherit}.h3page textarea,.h3page select,.h3page input{border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:5px;color:inherit;background:transparent;padding:9px;width:100%}.h3page select option{color:CanvasText;background:Canvas}
  .h3advanced{border-block:1px solid color-mix(in srgb,currentColor 18%,transparent);padding-block:10px}.h3advanced summary{cursor:pointer;font-weight:600}.h3advanced label{margin-top:10px}.h3advanced small{display:block;margin-top:4px}
  .h3page textarea{resize:vertical;min-height:130px}.h3options{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .h3page button,.h3page a{color:inherit;cursor:pointer}.h3page button{border:1px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;border-radius:5px;padding:7px 12px}
  .h3page button:disabled{opacity:.45;cursor:default}.h3page .h3go{background:#a7e8c0;color:#112d20;border-color:#75ae8b;font-weight:700;padding:11px}.h3screen{background:#121b18;color:#bcd4c6;aspect-ratio:16/9;display:grid;place-items:center;border-radius:7px;overflow:hidden}.h3screen video{width:100%;height:100%;object-fit:contain}
  .h3foot{margin-top:9px;display:flex;align-items:center;justify-content:space-between}.h3clips{display:flex;flex-wrap:wrap;gap:8px}.h3clips button[aria-pressed=true]{border-color:#489065;font-weight:700}
  .h3collection{margin-top:28px;border-top:1px solid color-mix(in srgb,currentColor 17%,transparent);padding-top:18px}.h3msg{overflow-wrap:anywhere}.h3page :focus-visible{outline:2px solid #449765;outline-offset:3px}
  .h3nav,.h3bar,.h3actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
  .h3nav button[aria-pressed=true]{color:Canvas;background:CanvasText}.h3head{align-items:center}
  .h3bar{margin:16px 0}.h3bar input[type=search],.h3bar input:not([type]){width:min(100%,300px)}
  .h3bar label{display:flex;align-items:center;gap:6px}.h3privacy{margin-inline-start:auto}.h3privacy input{width:auto}.h3bar select{width:auto}
  .h3import{position:relative;border:1px solid color-mix(in srgb,currentColor 25%,transparent);padding:7px 12px;border-radius:5px;cursor:pointer}.h3import input{position:absolute;inset:0;opacity:0;cursor:pointer}.h3import:focus-within{outline:2px solid #449765}
  .h3count{opacity:.7;margin:14px 0}.h3cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(205px,100%),1fr));gap:24px 16px}
  .h3card{position:relative;min-width:0}.h3card .h3open{display:grid;width:100%;text-align:start;padding:0;gap:5px;border:none}
  .h3open strong{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.h3thumb,.h3frame{position:relative;display:grid;place-items:center;background:#141817;border-radius:8px;overflow:hidden;aspect-ratio:16/9;width:100%}
  .h3thumb img,.h3frame video{width:100%;height:100%;object-fit:contain}.h3thumb img{object-fit:cover}
  .h3triangle,.h3card .h3star{position:absolute;border:0;background:#111b;color:white;border-radius:99px}
  .h3triangle{left:8px;bottom:8px;padding:1px 8px;font-size:11px}.h3card .h3star{top:8px;right:8px;width:30px;height:30px;padding:0;font-size:21px}
  .h3empty{margin:35px 0;opacity:.78}.h3dialog{color:CanvasText;background:Canvas;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:12px;width:min(680px,92vw);max-height:88vh;padding:18px;overflow:auto}
  .h3dialog::backdrop{background:#0009}.h3dialog header{margin:0 0 12px}.h3actions{margin-top:12px}
  .h3player .h3playbtn{position:absolute;font-size:24px;background:#101a;padding:10px 17px;border-radius:99px;color:white;border:1px solid #fff9}
  .h3inline,.h3tool{display:grid;gap:6px;max-width:560px;margin:8px 0}.h3inline video,.h3tool video{max-width:100%;max-height:320px;border-radius:8px;background:#161818}.h3inline button{justify-self:start;cursor:pointer}.h3foot{gap:8px;flex-wrap:wrap}
  @media(max-width:720px){.h3grid{grid-template-columns:1fr}.h3page{padding:16px}.h3head{align-items:center}}
`;
		const clipId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
		const posterUrl = (id) => base + "poster?id=" + encodeURIComponent(id);
		function bindPlayer(video, id) {
			const abort = new AbortController();
			let objectUrl = "", loading = false, disposed = false, compat = false;
			const local = location.protocol === "dsh-app:";
			function report(text) {
				video.closest(".h3player,.h3inline")?.querySelector(".h3playmsg")?.replaceChildren(text);
			}
			async function load() {
				if (disposed || loading) return;
				if (objectUrl) {
					await video.play().catch(() => {});
					return;
				}
				loading = true;
				compat = true;
				report("正在准备兼容预览…");
				try {
					let res = await fetch(base + "preview?id=" + encodeURIComponent(id), { signal: abort.signal });
					if (!res.ok && local) res = await fetch(url(id), { signal: abort.signal });
					if (!res.ok) {
						const err = await res.json().catch(() => ({}));
						throw Error(err.error || "HTTP " + res.status);
					}
					const blob = await res.blob();
					if (disposed) return;
					if (!blob.size) throw Error("文件为空");
					objectUrl = URL.createObjectURL(blob);
					video.src = objectUrl;
					await video.play();
					report("");
				} catch (e) {
					if (!disposed) report("播放未开始：" + (video.error?.message || e.message) + "。可重试或下载 MP4。");
				} finally {
					loading = false;
				}
			}
			const trigger = () => {
				if (local || video.error) load();
				else video.play().catch(() => load());
			};
			const fail = () => {
				if (disposed) return;
				if (!compat && !local) {
					load();
					return;
				}
				if (objectUrl) {
					URL.revokeObjectURL(objectUrl);
					objectUrl = "";
				}
				report("无法播放预览（" + (video.error?.message || video.error?.code || "媒体错误") + "）");
			};
			const playing = () => report("");
			let lastSecond = -1;
			function updateTime() {
				const second = Math.floor(video.currentTime);
				if (second === lastSecond || !Number.isFinite(video.duration)) return;
				lastSecond = second;
				const format = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t) % 60).padStart(2, "0");
				video.closest(".h3player,.h3inline")?.querySelector(".h3time")?.replaceChildren(format(second) + " / " + format(video.duration));
			}
			video.addEventListener("timeupdate", updateTime);
			video.addEventListener("error", fail);
			video.addEventListener("playing", playing);
			if (!local) video.src = url(id);
			return {
				trigger,
				dispose() {
					disposed = true;
					abort.abort();
					video.removeEventListener("timeupdate", updateTime);
					video.removeEventListener("error", fail);
					video.removeEventListener("playing", playing);
					video.pause();
					video.removeAttribute("src");
					video.load();
					if (objectUrl) URL.revokeObjectURL(objectUrl);
				}
			};
		}
		function Player({ id, title, autoStart = false }) {
			const node = (0, react.useRef)(null), control = (0, react.useRef)(null);
			const [started, setStarted] = (0, react.useState)(autoStart);
			(0, react.useEffect)(() => {
				const bound = bindPlayer(node.current, id);
				control.current = bound;
				if (autoStart) bound.trigger();
				return () => {
					bound.dispose();
					control.current = null;
				};
			}, [id]);
			return (0, react.createElement)("div", { className: "h3player" }, (0, react.createElement)("div", { className: "h3frame" }, (0, react.createElement)("video", {
				ref: node,
				controls: started,
				playsInline: true,
				preload: "metadata",
				poster: posterUrl(id),
				"aria-label": title
			}), !started && (0, react.createElement)("button", {
				className: "h3playbtn",
				"aria-label": "播放 " + title,
				onClick: () => {
					setStarted(true);
					control.current?.trigger();
				}
			}, "▶")), (0, react.createElement)("div", { className: "h3foot" }, (0, react.createElement)("span", {
				className: "h3playmsg",
				role: "status"
			}), (0, react.createElement)("small", { className: "h3time" }), started && (0, react.createElement)("button", { onClick: () => control.current?.trigger() }, "重新播放"), (0, react.createElement)("a", {
				href: url(id),
				download: "H3-" + id + ".mp4"
			}, "下载 MP4")));
		}
		function installChatPlayers() {
			if (typeof document === "undefined") return;
			const mounted = /* @__PURE__ */ new Map();
			function idFor(link) {
				if (link.closest(".h3page,.h3inline,.h3tool") || link.hasAttribute("download")) return;
				let u;
				try {
					u = new URL(link.getAttribute("href"), location.href);
				} catch {
					return;
				}
				if (u.host === location.host && u.protocol === location.protocol && u.pathname === base + "video") {
					const id = u.searchParams.get("id");
					if (clipId.test(id)) return id;
				}
				if (!["file:", location.protocol].includes(u.protocol) || u.host && u.host !== location.host) return;
				const match = u.pathname.match(/\/attachments\/videos\/h3\/([a-f0-9-]+)\.mp4$/);
				if (match && clipId.test(match[1])) return match[1];
			}
			function scan() {
				for (const [link, entry] of mounted) {
					if (link.isConnected && entry.wrap.isConnected && idFor(link) === entry.id) continue;
					entry.dispose();
					entry.wrap.remove();
					mounted.delete(link);
				}
				for (const link of document.querySelectorAll("a[href*=\"/h3-video/video\"],a[href*=\"/videos/h3/\"]")) {
					const id = idFor(link);
					if (!id || mounted.has(link)) continue;
					const wrap = document.createElement("span");
					wrap.className = "h3inline";
					const video = document.createElement("video");
					video.playsInline = true;
					video.preload = "none";
					video.poster = posterUrl(id);
					const button = document.createElement("button");
					button.textContent = "▶ 播放视频";
					button.type = "button";
					const message = document.createElement("span");
					message.className = "h3playmsg";
					message.setAttribute("role", "status");
					const time = document.createElement("small");
					time.className = "h3time";
					wrap.append(video, button, message, time);
					link.after(wrap);
					const player = bindPlayer(video, id);
					button.onclick = () => {
						video.controls = true;
						player.trigger();
					};
					mounted.set(link, {
						id,
						wrap,
						dispose: player.dispose
					});
				}
			}
			let frame = 0;
			const observer = new MutationObserver(() => {
				if (!frame) frame = requestAnimationFrame(() => {
					frame = 0;
					scan();
				});
			});
			observer.observe(document.body, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ["href"]
			});
			scan();
			return () => {
				observer.disconnect();
				cancelAnimationFrame(frame);
				for (const v of mounted.values()) {
					v.dispose();
					v.wrap.remove();
				}
			};
		}
		async function importBlob(blob, title, signal) {
			const response = await fetch(base + "import", {
				method: "POST",
				headers: { "content-type": "video/mp4" },
				body: blob,
				signal
			});
			const value = await response.json();
			if (!response.ok) throw Error(value.error || "导入失败");
			const storedTitle = title.replace(/\.mp4$/i, "").slice(0, 120);
			if (storedTitle && value.created) await api("mark", {
				id: value.id,
				field: "title",
				value: storedTitle
			});
			return value.id;
		}
		function DeliveredVideo({ sessionId, file, readBytes }) {
			const [id, setId] = (0, react.useState)(""), [busy, setBusy] = (0, react.useState)(false), [error, setError] = (0, react.useState)("");
			const controller = (0, react.useRef)(null);
			(0, react.useEffect)(() => () => controller.current?.abort(), []);
			const title = file.path.split(/[\\/]/).pop();
			async function openDelivered() {
				if (busy) return;
				setBusy(true);
				setError("");
				const abort = new AbortController();
				controller.current = abort;
				try {
					const chunks = [];
					let offset = 0, version;
					for (;;) {
						const result = await readBytes(sessionId, file.path, { range: {
							offset,
							length: 1048576
						} }, abort.signal);
						if (!result.ok) throw Error(result.error?.message || "原文件不可读");
						const row = result.value;
						if (version !== void 0 && version !== row.version || row.offset !== offset) throw Error("读取期间文件发生变化");
						version = row.version;
						if (row.bytes > 268435456 || offset + row.data.byteLength > 268435456) throw Error("较大文件请使用视频库中的「导入 MP4」");
						chunks.push(row.data);
						offset += row.data.byteLength;
						if (row.eof) break;
						if (!row.data.byteLength) throw Error("原文件读取中断");
					}
					const key = await importBlob(new Blob(chunks, { type: "video/mp4" }), title, abort.signal);
					if (!abort.signal.aborted) setId(key);
				} catch (e) {
					if (!abort.signal.aborted) setError(e.message);
				} finally {
					if (!abort.signal.aborted) setBusy(false);
				}
			}
			return (0, react.createElement)("div", { className: "h3tool" }, id ? (0, react.createElement)(Player, {
				id,
				title,
				autoStart: true
			}) : (0, react.createElement)("button", {
				disabled: busy,
				onClick: openDelivered
			}, busy ? "读取视频…" : "▶ 在对话中播放 " + title), error && (0, react.createElement)("small", { role: "alert" }, error));
		}
		function installVideoPlayers(ctx) {
			ctx.effect(() => installChatPlayers(), "H3 chat players");
			ctx.effect(() => {
				const style = document.createElement("style");
				style.textContent = css;
				document.head.append(style);
				return () => style.remove();
			}, "H3 player styles");
			ctx.inject(["remote", "remote.workspaceFiles"], (owner) => {
				owner.slots.inject("conversation.chat.turnTail", () => owner.slots.register({
					name: "conversation.chat.turnTail",
					id: "h3-delivered-videos",
					inject: () => ({})
				}, ({ turn, sessionId }) => {
					const files = turn?.data?.get("deliverables")?.presented || [];
					return [...new Set(files.map((f) => f.path).filter((p) => typeof p === "string" && /\.mp4$/i.test(p)))].map((path) => (0, react.createElement)(DeliveredVideo, {
						key: sessionId + "-" + path,
						sessionId,
						file: { path },
						readBytes: (...args) => owner.remote.workspaceFiles.readBytes(...args)
					}));
				}));
			});
			for (const name of ["h3_generate_video", "h3_video_status"]) ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
				name: "tool.call.toolview",
				key: name
			}, ({ block }) => {
				const meta = block?.meta;
				if (meta?.status === "complete" && clipId.test(meta.id)) return (0, react.createElement)("div", { className: "h3tool" }, (0, react.createElement)(Player, {
					key: meta.id,
					id: meta.id,
					title: "H3 成片"
				}));
				return (0, react.createElement)("span", null, meta?.message || labels[meta?.status] || (block?.isError ? "视频任务失败" : block?.kind === "tool-result" ? "H3 视频结果" : "正在处理 H3 视频…"));
			}));
		}
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const toKebabCase = (string) => string?.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		function toLucideIconData(iconName, iconNode, aliases = []) {
			if (iconNode == null) throw new Error("[lucide]: iconNode is required when icon name is used");
			return {
				name: toKebabCase(iconName),
				size: 24,
				node: iconNode,
				...aliases.length > 0 ? { aliases } : {}
			};
		}
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const toCamelCase = (string) => {
			let out = "";
			let upperNext = false;
			for (const ch of string) {
				if (ch === "-" || ch === "_" || ch <= " ") {
					upperNext = out.length > 0;
					continue;
				}
				if (out.length === 0) out += ch.toLowerCase();
				else out += upperNext ? ch.toUpperCase() : ch;
				upperNext = false;
			}
			return out;
		};
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const toPascalCase = (string) => {
			const camelCase = toCamelCase(string);
			return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
		};
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const mergeClasses = (...classes) => classes.filter((className, index, array) => {
			return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
		}).join(" ").trim();
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/build/defaultAttributes.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const defaultAttributes = {
			xmlns: "http://www.w3.org/2000/svg",
			width: 24,
			height: 24,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			"stroke-width": 2,
			"stroke-linecap": "round",
			"stroke-linejoin": "round"
		};
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		function isDefined(value) {
			return value !== null && value !== void 0;
		}
		function buildLucideIconNode(icon, params = {}) {
			const attributeNames = params.attributeNames ?? {};
			const getAttributeName = (attributeName) => attributeNames[attributeName] ?? attributeName;
			const viewBoxWidth = icon.size ?? icon.width ?? defaultAttributes["width"];
			const viewBoxHeight = icon.size ?? icon.height ?? defaultAttributes["height"];
			const aliasClassNames = icon.aliases?.filter((alias) => typeof alias === "string" && alias.trim() !== "").map((alias) => `lucide-${alias}`) ?? [];
			const iconClassNames = [...icon.name ? [`lucide-${icon.name}`] : [], ...aliasClassNames];
			const classNamesFromClassName = params.className?.split(" ").filter(Boolean) ?? [];
			const className = params.includeDefaultClasses === false ? mergeClasses(...classNamesFromClassName) : mergeClasses("lucide", ...iconClassNames, ...classNamesFromClassName);
			const calculatedStrokeWidth = params.absoluteStrokeWidth ? Number(params.strokeWidth ?? defaultAttributes["stroke-width"]) * Number(icon.size ?? icon.width ?? defaultAttributes["width"]) / Number(params.size ?? params.width ?? defaultAttributes["width"]) : params.strokeWidth ?? defaultAttributes["stroke-width"];
			return [
				"svg",
				{
					...Object.entries(defaultAttributes).reduce((attrs, [attrName, value]) => {
						attrs[getAttributeName(attrName)] = value;
						return attrs;
					}, {}),
					..."color" in params && params.color && { [getAttributeName("stroke")]: params.color },
					..."size" in params && isDefined(params.size) && {
						[getAttributeName("width")]: params.size,
						[getAttributeName("height")]: params.size
					},
					..."width" in params && isDefined(params.width) && { [getAttributeName("width")]: params.width },
					..."height" in params && isDefined(params.height) && { [getAttributeName("height")]: params.height },
					[getAttributeName("stroke-width")]: calculatedStrokeWidth,
					...className && { [getAttributeName("class")]: className },
					[getAttributeName("viewBox")]: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
					...params.hasA11yProp === false ? { [getAttributeName("aria-hidden")]: "true" } : {},
					..."attributes" in params && params.attributes
				},
				icon.node.map((child) => {
					const [name, attrs, children] = child;
					const nextAttrs = params.nonScalingStroke ? {
						[getAttributeName("vector-effect")]: "non-scaling-stroke",
						...attrs
					} : attrs;
					return children ? [
						name,
						nextAttrs,
						children
					] : [name, nextAttrs];
				})
			];
		}
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconForReact.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		function buildLucideIconForReact(icon, params = {}) {
			return buildLucideIconNode(icon, {
				...params,
				attributeNames: {
					...params.attributeNames,
					class: "className",
					"stroke-width": "strokeWidth",
					"stroke-linecap": "strokeLinecap",
					"stroke-linejoin": "strokeLinejoin",
					"vector-effect": "vectorEffect"
				}
			});
		}
		//#endregion
		//#region node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const hasA11yProp = (props) => {
			for (const prop in props) if (prop.startsWith("aria-") || prop === "role" || prop === "title") return true;
			return false;
		};
		//#endregion
		//#region node_modules/lucide-react/dist/esm/context.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const LucideContext = (0, react.createContext)({});
		const useLucideContext = () => (0, react.useContext)(LucideContext);
		//#endregion
		//#region node_modules/lucide-react/dist/esm/Icon.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const Icon = (0, react.forwardRef)(({ color, size, width, height, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className = "", children, iconNode = [], icon = {
			node: iconNode,
			aliases: [],
			size: 24
		}, ...rest }, ref) => {
			const { size: contextSize = 24, strokeWidth: contextStrokeWidth = 2, absoluteStrokeWidth: contextAbsoluteStrokeWidth = false, nonScalingStroke: contextNonScalingStroke = false, color: contextColor = "currentColor", className: contextClass = "" } = useLucideContext() ?? {};
			const hasAccessibleProp = Boolean(children) || hasA11yProp(rest);
			const [name, svgAttributes, builtIconNode = []] = buildLucideIconForReact(icon, {
				color: color ?? contextColor,
				width: width ?? size ?? contextSize,
				height: height ?? size ?? contextSize,
				strokeWidth: strokeWidth ?? contextStrokeWidth,
				absoluteStrokeWidth: absoluteStrokeWidth ?? contextAbsoluteStrokeWidth,
				nonScalingStroke: nonScalingStroke ?? contextNonScalingStroke,
				className: mergeClasses(contextClass, className),
				hasA11yProp: hasAccessibleProp,
				attributes: rest
			});
			return (0, react.createElement)(name, {
				ref,
				...svgAttributes
			}, [...builtIconNode.map(([tag, attrs]) => (0, react.createElement)(tag, attrs)), ...Array.isArray(children) ? children : [children]]);
		});
		//#endregion
		//#region node_modules/lucide-react/dist/esm/createLucideIcon.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		function createLucideIcon(iconDataOrName, iconNode = [], aliases = []) {
			const iconData = typeof iconDataOrName === "string" ? toLucideIconData(iconDataOrName, iconNode, aliases) : iconDataOrName;
			const Component = (0, react.forwardRef)(({ className, ...props }, ref) => (0, react.createElement)(Icon, {
				ref,
				icon: iconData,
				className,
				...props
			}));
			if (iconData.name) Component.displayName = toPascalCase(iconData.name);
			return Component;
		}
		//#endregion
		//#region node_modules/lucide-react/dist/esm/icons/circle-question-mark.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const __iconData$4 = {
			name: "circle-question-mark",
			size: 24,
			node: [
				["circle", {
					cx: "12",
					cy: "12",
					r: "10",
					key: "1mglay"
				}],
				["path", {
					d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3",
					key: "1u773s"
				}],
				["path", {
					d: "M12 17h.01",
					key: "p32p05"
				}]
			],
			aliases: ["help-circle", "circle-help"]
		};
		__iconData$4.node;
		const CircleQuestionMark = createLucideIcon(__iconData$4);
		//#endregion
		//#region node_modules/lucide-react/dist/esm/icons/file.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const __iconData$3 = {
			name: "file",
			size: 24,
			node: [["path", {
				d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
				key: "1oefj6"
			}], ["path", {
				d: "M14 2v5a1 1 0 0 0 1 1h5",
				key: "wfsgrz"
			}]]
		};
		__iconData$3.node;
		const File = createLucideIcon(__iconData$3);
		//#endregion
		//#region node_modules/lucide-react/dist/esm/icons/folder-open.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const __iconData$2 = {
			name: "folder-open",
			size: 24,
			node: [["path", {
				d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",
				key: "usdka0"
			}]]
		};
		__iconData$2.node;
		const FolderOpen = createLucideIcon(__iconData$2);
		//#endregion
		//#region node_modules/lucide-react/dist/esm/icons/images.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const __iconData$1 = {
			name: "images",
			size: 24,
			node: [
				["path", {
					d: "m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16",
					key: "9kzy35"
				}],
				["path", {
					d: "M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2",
					key: "1t0f0t"
				}],
				["circle", {
					cx: "13",
					cy: "7",
					r: "1",
					fill: "currentColor",
					key: "1obus6"
				}],
				["rect", {
					x: "8",
					y: "2",
					width: "14",
					height: "14",
					rx: "2",
					key: "1gvhby"
				}]
			]
		};
		__iconData$1.node;
		const Images = createLucideIcon(__iconData$1);
		//#endregion
		//#region node_modules/lucide-react/dist/esm/icons/loader-circle.mjs
		/**
		* @license lucide-react v1.58.0 - ISC
		*
		* This source code is licensed under the ISC license.
		* See the LICENSE file in the root directory of this source tree.
		*/
		const __iconData = {
			name: "loader-circle",
			size: 24,
			node: [["path", {
				d: "M21 12a9 9 0 1 1-6.219-8.56",
				key: "13zald"
			}]],
			aliases: ["loader-2"]
		};
		__iconData.node;
		const LoaderCircle = createLucideIcon(__iconData);
		//#endregion
		//#region lib/types/shared.js
		const API = "/api/qwen-studio";
		const active = (job) => [
			"queued",
			"uploading",
			"loading",
			"running",
			"saving",
			"cancelling"
		].includes(job.status);
		const statusLabel = (s) => ({
			queued: "排队中",
			uploading: "同步资源",
			loading: "加载模型",
			running: "生成中",
			saving: "保存图片",
			complete: "已完成",
			failed: "失败",
			cancelling: "正在取消",
			cancelled: "已取消"
		})[s] ?? s;
		//#endregion
		//#region lib/types/client/api.js
		var APIError = class extends Error {
			status;
			constructor(message, status) {
				super(message);
				this.status = status;
			}
		};
		async function request(path, data) {
			const r = await fetch(`${API}/${path}`, data === void 0 ? {
				cache: "no-store",
				signal: AbortSignal.timeout(5e3)
			} : {
				method: "POST",
				signal: AbortSignal.timeout(["presets", "updates"].includes(path) ? 24e4 : 15e3),
				headers: { "content-type": "application/json" },
				body: JSON.stringify(data)
			});
			let value;
			try {
				value = await r.json();
			} catch {
				if (!r.ok) throw new APIError(`请求失败 (${r.status})`, r.status);
				throw new APIError("服务返回了无效的 JSON 数据", r.status);
			}
			if (!r.ok) throw new APIError(typeof value?.error === "string" ? value.error : `请求失败 (${r.status})`, r.status);
			return value;
		}
		const imageURL = (id) => `${API}/image?id=${id}`;
		//#endregion
		//#region lib/types/client/style.js
		const STYLE = `
.q2 {
 --q-bg:var(--dsw-alias-bg-base,#fff); --q-surface:var(--dsw-alias-bg-layer-1,#f5f5f5);
 --q-text:var(--dsw-alias-label-primary,#202124); --q-muted:var(--dsw-alias-label-secondary,#686b70);
 --q-line:var(--dsw-alias-border-l3,#ddd); --q-accent:var(--dsw-alias-state-business-primary,#4d6bfe);
 color:var(--q-text);font-family:inherit;font-size:var(--dsh-content-font-size,14px);line-height:1.5;box-sizing:border-box;isolation:isolate;
}
.q2 *{box-sizing:border-box}.q2 h2,.q2 h3,.q2 p{margin:0}.q2 svg{width:1.15em;height:1.15em;flex-shrink:0}
.q2 button,.q2 input,.q2 select,.q2 textarea{font:inherit;color:inherit}
.q2 button{display:inline-flex;align-items:center;justify-content:center;gap:.45em;cursor:pointer;background:transparent;border:1px solid var(--q-line);padding:.45em .8em;border-radius:var(--dsw-radius-md,8px);white-space:nowrap;box-shadow:none;background-image:none;transition:background-color .12s ease,color .12s ease,border-color .12s ease}
.q2 button:hover:not(:disabled){box-shadow:none;filter:none;transform:none;background:var(--dsw-alias-interactive-bg-hover,var(--q-surface))}.q2 button:disabled{opacity:.4;cursor:not-allowed}
.q2 :focus-visible{outline:1px solid var(--q-accent);outline-offset:2px}
.q2 input,.q2 select,.q2 textarea{min-width:0;background:var(--q-surface);border:1px solid var(--q-line);border-radius:var(--dsw-radius-md,8px);padding:.55em .7em}
.q2 label,.q2-path-field{display:flex;flex-direction:column;gap:.6em}.q2 small,.q2-muted{color:var(--q-muted);font-size:.875em}
.q2-studio{height:100%;min-height:0;overflow:hidden;display:flex;flex-direction:column;background:var(--q-bg);position:relative;container-type:inline-size}
.q2-brand{display:flex;justify-content:space-between;align-items:center;padding:4px 24px;gap:24px;flex-shrink:0;border-bottom:1px solid var(--q-line);min-height:48px}
.q2-brand h2{font:inherit;font-size:1em;font-weight:600;line-height:1.5}.q2-status{display:flex;align-items:center;gap:.5em;color:var(--q-muted);font-size:.875em;white-space:nowrap}
.q2-status i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#699b7d)}.q2-status i.working{background:var(--q-accent)}
.q2-nav{display:flex;gap:20px;padding:0;border-bottom:0;flex:1;min-width:0}
.q2-nav button{border:0;border-radius:0;padding:.6em 0;color:var(--q-muted);position:relative}.q2-nav button[aria-pressed=true]{color:var(--q-text)}
.q2-nav button[aria-pressed=true]:after{content:'';position:absolute;bottom:-1px;height:2px;background:var(--q-accent);left:0;right:0}
.q2 .q2-nav button:hover:not(:disabled){background:transparent;color:var(--q-text);box-shadow:none}.q2-nav button span{color:var(--q-muted);font-size:.875em}.q2-nav .q2-unload{margin-left:auto}
.q2-toolbar{display:flex;gap:12px;align-items:center;padding:16px 24px;flex-shrink:0}.q2-search{flex:1;min-width:60px;position:relative}
.q2-search svg{position:absolute;left:0;top:.7em;color:var(--q-muted)}.q2 .q2-search input{width:100%;border:0;background:transparent;padding:.55em .3em .55em 1.8em}
.q2-toolbar select{border:0;background:transparent;max-width:10em}.q2-gallery-scroll{flex:1;min-height:0;overflow:auto;padding:0 24px 24px;scrollbar-gutter:stable}
.q2-masonry{columns:3;column-gap:20px}.q2-card{break-inside:avoid;margin-bottom:22px;position:relative}
.q2 .q2-thumb{padding:0;display:block;width:100%;border:0;border-radius:var(--dsw-radius-md,8px);overflow:hidden;position:relative;text-align:left;background:var(--q-surface);line-height:0}
.q2-thumb img{width:100%;height:auto;display:block}.q2-caption{display:flex;gap:6px;align-items:center;padding:8px 1px 0;min-width:0;font-size:.875em;color:var(--q-muted)}
.q2-caption>span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.q2 .q2-caption button{padding:3px;border:0}.q2-caption button[aria-pressed=true]{color:var(--q-accent)}
.q2-card.selected .q2-thumb{outline:1px solid var(--q-accent);outline-offset:2px}.q2-check{position:absolute;top:10px;left:10px;border:1px solid #fffa;background:#202126cc;width:24px;height:24px;border-radius:6px;display:grid;place-items:center;color:white}.q2-card.selected .q2-check{background:var(--q-accent);border-color:var(--q-accent)}
.q2-archived{position:absolute;bottom:10px;left:10px;background:#131417c0;color:#fff;padding:.35em .6em;font-size:.875em;line-height:1.5;border-radius:6px}
.q2-batch{display:flex;align-items:center;flex-wrap:wrap;gap:8px;background:var(--q-surface);margin:0 24px 16px;padding:8px 12px;border-radius:8px}.q2-batch button{border:0}.q2-batch>span{color:var(--q-muted);margin-right:auto}
.q2 .q2-danger{color:var(--dsw-alias-state-error-primary,#b53e3e)}.q2-empty{text-align:center;padding:64px 24px}.q2-empty>svg{width:32px;height:32px;color:var(--q-muted);margin-bottom:16px}.q2-empty h3{font:inherit;font-weight:500;font-size:1.1em}.q2-empty p{color:var(--q-muted);margin:8px 0 20px}
/* Persistent preview beside an editor; only the editor scrolls at the outer edge. */
.q2-create{padding:16px 24px;overflow:hidden;scrollbar-gutter:stable;min-height:0;flex:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,36%);gap:24px;align-items:stretch}
.q2-prompt-label{min-width:0;display:flex;flex-direction:column}.q2 textarea{resize:vertical;min-height:112px;line-height:1.7;background:var(--q-surface);padding:12px}
.q2-options{min-width:0;display:flex;flex-direction:column;gap:16px}.q2-option-label{margin-bottom:-8px}.q2-presets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.q2-presets button{padding:.5em .25em;font-variant-numeric:tabular-nums}.q2-presets button[aria-pressed=true]{color:var(--q-accent);border-color:var(--q-accent);background:var(--q-surface)}
.q2 summary{cursor:pointer;color:var(--q-muted);padding:.4em 0}.q2-advanced summary{display:flex;align-items:center;gap:.5em}.q2-advanced summary span{display:none}.q2-param-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:8px 0}.q2-param-grid label:first-child{grid-column:1/-1}.q2-param-grid input,.q2-param-grid select{width:100%}
.q2-submit{flex-shrink:0;padding-top:12px;background:var(--q-bg)}.q2-submit p{font-size:.875em;color:var(--q-muted);margin-bottom:12px}.q2 .q2-primary{background:var(--dsw-alias-button-primary-fill,#4d6bfe);border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:500;padding:.65em 1em;min-height:2.6em}.q2 .q2-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#3c55db)}.q2-submit>.q2-primary{width:100%}.q2-primary small{margin-left:auto;color:inherit;opacity:.7}
.q2-retry{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.q2-alert,.q2-notice{margin:12px 24px 0;padding:8px 12px;border-radius:8px;display:flex;gap:8px;align-items:center;flex-shrink:0}.q2-alert{color:var(--dsw-alias-state-error-primary,#b53e3e);background:var(--q-surface)}.q2-notice{color:var(--q-muted);background:var(--q-surface)}.q2-alert button,.q2-notice button{padding:2px;border:0;margin-left:auto}
.q2-running{display:flex;gap:8px;align-items:center;margin:0 24px 16px;color:var(--q-muted)}.q2-running small{margin-left:auto}.q2-task{min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;line-height:1.5;text-align:center}.q2-task span{font-size:.875em;color:var(--q-muted)}.q2-progress{height:4px;background:var(--q-line);width:100%;overflow:hidden;border-radius:4px}.q2-progress i{display:block;height:100%;background:var(--q-accent)}
.q2-overlay{position:absolute;inset:0;z-index:4;background:var(--q-bg)}.q2-detail{height:100%;display:flex;flex-direction:column}.q2-detail>header{padding:12px 24px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--q-line);flex-shrink:0}.q2-detail>header button{border:0}.q2-detail-scroll{overflow:auto;min-height:0;flex:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,30%);align-items:start}.q2-original{display:block;width:100%;height:auto;max-height:100%;object-fit:contain;align-self:center}.q2-detail-copy{padding:24px}.q2-eyebrow{font-size:.875em;color:var(--q-muted)}.q2-detail-copy>p{line-height:1.8;margin-top:12px;overflow-wrap:anywhere}.q2-metadata{display:flex;flex-wrap:wrap;gap:8px 16px;color:var(--q-muted);font-size:.875em;margin-top:20px}.q2-detail footer{display:flex;gap:8px;padding:16px 24px;border-top:1px solid var(--q-line);flex-shrink:0}.q2-detail footer>button:first-child{margin-right:auto}
.q2-confirm-backdrop{position:absolute;inset:0;z-index:6;background:#0006;display:grid;place-items:center;padding:24px}.q2-confirm{background:var(--q-bg);border:1px solid var(--q-line);border-radius:16px;padding:24px;max-width:440px;box-shadow:0 16px 50px #0002}.q2-confirm>svg{color:var(--dsw-alias-state-error-primary,#b53e3e);margin-bottom:16px}.q2-confirm h3{font:inherit;font-weight:600;font-size:1.1em}.q2-confirm p{color:var(--q-muted);margin:12px 0 24px}.q2 .q2-danger-fill{background:var(--dsw-alias-state-error-primary,#b53e3e);border-color:transparent;color:white}.q2-actions{display:flex;gap:10px;flex-wrap:wrap}
.q2-settings{max-width:900px;padding:8px 0 24px;display:flex;flex-direction:column;gap:20px}.q2-settings .q2-brand{padding:0}.q2-segment{display:flex;gap:4px;background:var(--q-surface);padding:4px;border-radius:10px;align-self:flex-start}.q2-segment button{border:0}.q2-segment button[aria-pressed=true]{background:var(--q-bg)}.q2-settings label input{width:100%}.q2-input-unit{display:flex;align-items:center;gap:10px;color:var(--q-muted)}.q2-input-unit input{max-width:120px}.q2-settings details p{padding-top:10px;color:var(--q-muted)}.q2-message{color:var(--q-accent)}.q2-path-row{display:flex;gap:8px;align-items:center}.q2-path-row input{min-width:0;flex:1}.q2-path-row button{flex-shrink:0}
.q2-editor{min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:0}.q2-editor-scroll{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:2px 4px 8px 2px;scrollbar-gutter:stable}.q2-editor .q2-options{gap:12px;flex-shrink:0}.q2-editor textarea{height:7em;min-height:5em;max-height:30vh}.q2-parameter-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--q-muted)}.q2-preview{min-width:0;min-height:0;display:flex;flex-direction:column;gap:12px}.q2-preview>header{display:flex;align-items:center;justify-content:space-between;gap:12px}.q2-preview>header small{color:var(--q-muted)}.q2-preview-stage{flex:1;min-height:180px;position:relative;background:var(--q-surface);border:1px solid var(--q-line);border-radius:var(--dsw-radius-md,8px);overflow:hidden;display:flex;align-items:center;justify-content:center}.q2-preview-stage>img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.q2-preview-empty{display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px;text-align:center;color:var(--q-muted);max-width:440px}.q2-preview-empty>svg{width:28px;height:28px}.q2-preview-empty progress{width:180px;height:4px;accent-color:var(--q-accent)}.q2-result-actions{display:flex;gap:8px;flex-wrap:wrap}.q2-result-actions button{font-size:.875em;border:0;background:var(--q-surface)}.q2-history{display:flex;gap:8px;overflow-x:auto;padding:3px;flex-shrink:0}.q2-history button{padding:0;width:56px;height:56px;flex-shrink:0;overflow:hidden}.q2-history img{width:100%;height:100%;object-fit:cover}.q2-history span{font-size:.75em;white-space:normal}.q2-history button[aria-pressed=true]{outline:1px solid var(--q-accent);outline-offset:2px}.q2-reference{background:var(--q-surface);border:1px solid var(--q-line);border-radius:var(--dsw-radius-md,8px);padding:12px;display:flex;flex-direction:column;gap:10px}.q2-reference-head{display:flex;gap:10px;align-items:center}.q2-reference-head img{width:48px;height:48px;object-fit:cover;border-radius:4px}.q2-reference-head>div{flex:1;min-width:0;display:flex;flex-direction:column}.q2-reference-head button{border:0;padding:4px}.q2-reference label{display:flex;flex-direction:row;align-items:center;flex-wrap:wrap;font-size:.875em}.q2-reference label>span{margin-left:auto;color:var(--q-muted)}.q2 input[type=range]{width:100%;height:16px;padding:0;border:0;background:transparent;accent-color:var(--q-accent)}
.q2-gallery-hint{padding:0 24px 12px;color:var(--q-muted);font-size:.875em}
.q2-field-title{display:flex;align-items:center;gap:6px}.q2-help{position:relative;display:inline-flex;font-weight:400}.q2 .q2-help button{padding:2px;border:0;color:var(--q-muted);line-height:1}.q2-tooltip-layer{position:fixed;z-index:2147483647;width:300px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;padding:10px 12px;border:1px solid var(--q-line);border-radius:8px;background:var(--q-bg);box-shadow:0 4px 16px #0002;color:var(--q-text);line-height:1.6;white-space:normal;overflow-wrap:anywhere}
.q2 .q2-advanced-link{align-self:flex-start;border:0;padding:4px 0;color:var(--q-muted)}.q2-advanced-page{overflow:auto;flex:1;min-height:0;padding:24px;display:flex;flex-direction:column;gap:24px}.q2-advanced-page>section,.q2-advanced-page>footer,.q2-advanced-page>p{width:100%;max-width:720px;margin:0 auto}.q2-advanced-page section{display:flex;flex-direction:column;gap:14px;padding-bottom:24px;border-bottom:1px solid var(--q-line)}.q2-advanced-page h3{font:inherit;font-weight:600}.q2-advanced-fields{display:grid;grid-template-columns:1fr 1fr;gap:20px}.q2-advanced-page section>button{align-self:flex-start}.q2-advanced-page footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.q2-preview>header{flex-wrap:wrap}.q2-preview>header small{margin-left:auto}.q2 .q2-clear-preview{border:0;padding:4px 6px;font-size:.875em;color:var(--q-muted)}.q2-result-actions button[aria-pressed=true]{color:var(--q-accent)}
.q2-privacy-setting{display:grid;grid-template-columns:1fr auto;gap:10px 24px;padding:16px;border:1px solid var(--q-line);border-radius:8px}.q2-privacy-setting h3{font:inherit;font-weight:600;margin-bottom:6px}.q2-privacy-setting>small{grid-column:1/-1}.q2 .q2-switch{padding:3px;width:38px;height:22px;border:0;border-radius:20px;background:var(--q-line);align-self:center;justify-content:flex-start}.q2 .q2-switch[aria-checked=true]{background:var(--q-accent)}.q2-switch::before{content:"";display:block;flex-shrink:0;height:16px;width:16px;border-radius:50%;background:#fff;transition:transform .15s}.q2-switch[aria-checked=true]::before{transform:translateX(16px)}
.q2-live-tasks{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.q2-live-tasks button{font-size:.875em}.q2-chat-progress{margin:12px 0;max-width:512px;border:1px solid var(--q-line);border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:10px}.q2-chat-progress>div{display:flex;align-items:center;gap:8px}.q2-chat-progress>div>span{margin-left:auto;color:var(--q-muted);font-size:.875em}.q2-chat-progress strong{font-weight:500}.q2-chat-progress progress{width:100%;height:5px;accent-color:var(--q-accent)}.q2-chat-progress>img{width:100%;height:auto;border-radius:6px}
.q2-spin{animation:q2-spin 1.5s linear infinite}@keyframes q2-spin{to{transform:rotate(360deg)}}.q2-indeterminate i{width:35%;animation:q2-progress-slide 1.6s ease-in-out infinite alternate}@keyframes q2-progress-slide{to{transform:translateX(185%)}}
@container(min-width:1200px){.q2-masonry{columns:4}}
@container(max-width:760px){.q2-create{grid-template-columns:1fr;align-items:start;gap:24px}.q2-create{overflow:auto}.q2-editor{overflow:visible}.q2-editor-scroll{overflow:visible;flex:none}.q2-preview{min-height:360px}.q2-preview-stage{min-height:260px}.q2-prompt-label{min-height:0}.q2-options{gap:12px}.q2-submit{margin-top:0}.q2-masonry{columns:2}.q2-detail-scroll{display:block}.q2-original{max-height:none}}
@container(max-width:420px){.q2-brand,.q2-create,.q2-toolbar{padding:12px 16px}.q2-nav{padding:0;gap:12px}.q2-brand{gap:12px;flex-wrap:wrap}.q2-gallery-scroll{padding:0 16px 16px}.q2-status{font-size:.875em}.q2-toolbar{gap:6px}.q2-masonry{columns:1}}
@media(prefers-reduced-motion:reduce){.q2 *{animation:none!important;transition:none!important}}

/* Advanced effects use the host typography, compact cards and a single outer scrollbar. */
.q2-effects-page{gap:16px;padding:20px 24px;scrollbar-gutter:stable}.q2 .q2-effects-page>div,.q2 .q2-effects-page>section,.q2 .q2-effects-page>details,.q2 .q2-effects-page>footer,.q2 .q2-effects-page>p{width:100%;max-width:1180px;margin:0 auto}.q2-effects-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}.q2-effects-page .q2-effect-section{min-width:0;border:1px solid var(--q-line);border-radius:var(--dsw-radius-md,8px);padding:18px;gap:14px}.q2-effect-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.q2-effect-heading h3{font-size:1em}.q2-effect-heading p{color:var(--q-muted);font-size:.875em;margin-top:4px}.q2-effect-tag{font-size:.8em;color:var(--q-muted);border:1px solid var(--q-line);padding:2px 7px;border-radius:5px}.q2 label.q2-inline-check{display:flex;flex-direction:row;align-items:center;gap:7px;white-space:nowrap}.q2-inline-check input{accent-color:var(--q-accent)}.q2-effect-empty{background:var(--q-surface);color:var(--q-muted);padding:18px;border-radius:6px;font-size:.875em;line-height:1.8}.q2-file-upload{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.q2-file-progress{color:var(--q-muted);font-size:.875em;overflow-wrap:anywhere}.q2-lora-list{display:flex;flex-direction:column;gap:10px}.q2-lora-item{display:flex;align-items:center;gap:10px;border:1px solid var(--q-line);padding:10px;border-radius:6px;flex-wrap:wrap}.q2-lora-item>.q2-inline-check{flex:1;min-width:120px}.q2-lora-item .q2-inline-check span{overflow:hidden;text-overflow:ellipsis;max-width:23em;white-space:nowrap}.q2 .q2-lora-weight{flex-direction:row;align-items:center;gap:8px;color:var(--q-muted);font-size:.875em}.q2-lora-weight input{width:5em}.q2-lora-item>button{border:0;padding:4px}.q2-selected-image{display:flex;align-items:center;gap:10px;min-width:0;border:1px solid var(--q-line);border-radius:6px;padding:8px}.q2-selected-image img{width:72px;height:72px;object-fit:contain;background:var(--q-surface);border-radius:4px}.q2-selected-image>span{flex:1;min-width:0;overflow-wrap:anywhere;font-size:.875em}.q2-selected-image>button{border:0;padding:4px}.q2-mask-section{grid-column:1/-1}.q2-mask-inputs{display:grid;grid-template-columns:1fr 1fr;gap:20px}.q2-mask-inputs>div{display:flex;flex-direction:column;gap:10px}.q2-mask-legend{display:flex;gap:24px;flex-wrap:wrap;font-size:.875em;color:var(--q-muted)}.q2-mask-legend span{display:flex;align-items:center;gap:7px}.q2-mask-legend i{display:inline-block;width:14px;height:14px;border:1px solid var(--q-line);border-radius:3px}.q2-mask-legend .white{background:#fff}.q2-mask-legend .black{background:#111}.q2-effect-note,.q2-effect-error{padding:10px 12px;background:var(--q-surface);border:1px solid var(--q-line);border-radius:6px;font-size:.875em}.q2-effect-error{color:var(--dsw-alias-state-error-primary,#b53e3e);display:flex;align-items:center;gap:10px}.q2-effect-error button{margin-left:auto;border:0;padding:3px}.q2-base-settings{border:1px solid var(--q-line);border-radius:6px;padding:12px 18px}.q2-base-settings>summary{color:var(--q-text)}.q2-base-settings .q2-advanced-fields{margin-top:14px;gap:16px}.q2-effects-page>footer{border:0;padding:0;gap:12px;align-items:center}.q2-effects-page>footer .q2-primary{margin-left:auto}.q2 .q2-advanced-summary{border:0;padding:4px 0;margin-bottom:6px;color:var(--q-accent);font-size:.875em;max-width:100%;white-space:normal;text-align:left}
@container(max-width:760px){.q2-effects-grid,.q2-mask-inputs{grid-template-columns:1fr}.q2-mask-section{grid-column:auto}.q2-effects-page{padding:16px}.q2-effect-heading{flex-wrap:wrap}.q2-base-settings .q2-advanced-fields{grid-template-columns:1fr}}

.q2-settings-fields{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:18px;min-width:0}.q2-config-origin{display:flex;align-items:center;justify-content:space-between;color:var(--q-muted);font-size:.8em;margin-top:5px;gap:12px}.q2-config-origin button{border:0;padding:2px 4px;font-size:inherit}.q2-settings dd{overflow-wrap:anywhere;font-size:.85em}.q2 .q2-effects-page>section.q2-preset-library{position:relative;max-width:1180px;background:var(--q-bg,var(--dsw-alias-background-primary,#181818));padding:12px;border:1px solid var(--q-line);border-radius:8px;display:flex;flex-direction:column;gap:10px}.q2-preset-row,.q2-preset-manage,.q2-resource-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:10px}.q2-preset-row>details[open]{flex-basis:100%}.q2-preset-row>label{min-width:180px;flex:1}.q2-preset-row>label select{width:100%}.q2-preset-library p{margin:0}.q2-preset-manage{padding:12px 0}.q2-preset-manage label{min-width:180px}.q2-resource-toolbar{justify-content:space-between}.q2-resource-toolbar>button{font-size:.875em}.q2-effect-heading .q2-field-title{gap:6px}.q2-effect-heading .q2-help{flex-shrink:0}.q2-effects-page .q2-effect-section{gap:12px;padding:16px}.q2-effects-page .q2-effect-empty{padding:10px 12px}.q2-preset-library .q2-preset-row{align-items:center}.q2-resource-picker{border-top:1px solid var(--q-line);padding-top:10px}.q2-resource-picker>input{margin:10px 0;width:100%}.q2-resource-list{display:flex;flex-direction:column;max-height:300px;overflow:auto;gap:4px}.q2-resource-list>button{width:100%;display:flex;text-align:left;gap:10px;justify-content:space-between;min-width:0}.q2-resource-list>button[aria-pressed=true]{border-color:var(--q-accent)}.q2-resource-list img{width:40px;height:40px;object-fit:contain;flex-shrink:0}.q2-resource-list strong,.q2-resource-list small{display:block;overflow-wrap:anywhere}.q2-resource-list strong{font-size:.875em;font-weight:500}.q2-resource-list small{font-size:.75em;color:var(--q-muted)}.q2-resource-list>button>span:first-of-type{flex:1}.q2 .q2-text-controls{display:flex;flex-direction:column;gap:12px;border:1px solid var(--q-line);border-radius:8px;padding:18px}.q2-text-controls textarea{min-height:90px}.q2-settings input,.q2-settings select{max-width:100%}

.q2-update-settings{border-top:1px solid var(--q-line);padding-top:20px;display:flex;flex-direction:column;gap:12px}.q2-update-settings h3{margin:0;font-size:1em;font-weight:600}.q2-update-toggles{display:flex;flex-wrap:wrap;gap:18px}.q2-settings .q2-update-toggles label{display:flex;align-items:center;gap:8px}.q2-settings .q2-update-toggles input{width:16px;height:16px;min-height:0;margin:0;accent-color:var(--q-accent)}
`;
		//#endregion
		//#region lib/types/client/conversation-progress.js
		const PROGRESS_KIND = "qwen-studio-image-progress";
		function parseProgress(event) {
			if (event.type !== "tool/call" || event.data.name !== "qwen_generate_image" || typeof event.data.callId !== "string") return;
			try {
				const args = typeof event.data.arguments === "string" ? JSON.parse(event.data.arguments) : event.data.arguments;
				if (typeof args?.prompt !== "string" || !args.prompt.trim()) return;
				return {
					callId: event.data.callId,
					prompt: args.prompt,
					seq: event.seq,
					since: event.time ?? 0
				};
			} catch {
				return;
			}
		}
		const progressDefinition = {
			kind: PROGRESS_KIND,
			target: "chat",
			match(event) {
				const call = parseProgress(event);
				if (call) return {
					id: call.callId,
					role: "start"
				};
				const callId = event.type === "tool/result" ? event.data.message?.toolCallId : void 0;
				return typeof callId === "string" ? {
					id: callId,
					role: "update"
				} : null;
			},
			start(_context, match) {
				return parseProgress(match.event);
			},
			update(context, match) {
				return match.event.type === "tool/result" && context.state ? {
					...context.state,
					ended: true
				} : context.state;
			},
			buildViewNode(context) {
				if (!context.state) return null;
				return {
					key: context.key,
					kind: PROGRESS_KIND,
					id: context.id,
					target: "chat",
					anchorSeq: context.state.seq,
					location: { kind: "session" },
					visibility: context.state.ended ? "hidden" : "visible",
					data: context.state
				};
			}
		};
		function ConversationProgress({ node, sessionId = "" }) {
			const { callId, prompt, since } = node.data;
			const [state, setState] = (0, react.useState)({ status: "waiting" });
			const [disconnected, setDisconnected] = (0, react.useState)(false);
			(0, react.useEffect)(() => {
				let alive = true, pending = false, finished = false;
				const poll = async () => {
					if (pending || finished) return;
					pending = true;
					try {
						const next = await request("progress", {
							call_id: callId,
							prompt,
							since,
							session_id: sessionId
						});
						if (alive) {
							setState(next);
							setDisconnected(false);
						}
						finished = next.status === "failed" || Boolean(next.job && !active(next.job));
					} catch (error) {
						if (alive && error instanceof APIError && error.status === 404) {
							setState({
								status: "failed",
								error: "请正常退出并重新打开 DSH，加载本版生图进度接口。"
							});
							finished = true;
						} else if (alive) setDisconnected(true);
					} finally {
						pending = false;
					}
				};
				poll();
				const timer = setInterval(() => void poll(), 1500);
				return () => {
					alive = false;
					clearInterval(timer);
				};
			}, [
				callId,
				prompt,
				since,
				sessionId
			]);
			const job = state.job, total = job?.sampling_steps ?? job?.steps ?? 1;
			return (0, react_jsx_runtime.jsxs)("section", {
				className: "q2 q2-chat-progress",
				"aria-label": "图像生成进度",
				children: [
					(0, react_jsx_runtime.jsx)("style", { children: STYLE }),
					(0, react_jsx_runtime.jsxs)("div", { children: [
						(0, react_jsx_runtime.jsx)(LoaderCircle, { className: job && !active(job) ? "" : "q2-spin" }),
						(0, react_jsx_runtime.jsx)("strong", { children: "图像" }),
						(0, react_jsx_runtime.jsx)("span", {
							role: "status",
							children: disconnected ? "连接中断，正在重连…" : job ? statusLabel(job.status) : state.status === "failed" ? "提交失败" : "正在提交任务…"
						})
					] }),
					job && active(job) && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsx)("progress", {
						max: total,
						value: job.source === "remote" && !job.progress_supported || ["queued", "loading"].includes(job.status) ? void 0 : job.step ?? 0
					}), (0, react_jsx_runtime.jsx)("small", { children: job.source === "remote" && !job.progress_supported ? "远程服务处理中，暂不提供逐步进度" : `${job.phase ? job.phase + " · " : ""}${job.step ?? 0} / ${total} 步` })] }),
					job?.status === "complete" && (0, react_jsx_runtime.jsx)("img", {
						src: imageURL(job.id),
						alt: prompt
					}),
					(state.error || job?.error) && (0, react_jsx_runtime.jsx)("small", { children: state.error ?? job?.error }),
					(0, react_jsx_runtime.jsx)("small", { children: "进度同步到左侧「图像」，切换页面不会取消任务。" })
				]
			});
		}
		//#endregion
		//#region lib/types/client/parameter-help.js
		function ParameterHelp({ name, text }) {
			const id = (0, react.useId)();
			const trigger = (0, react.useRef)(null);
			const tooltip = (0, react.useRef)(null);
			const timer = (0, react.useRef)();
			const [open, setOpen] = (0, react.useState)(false);
			const [position, setPosition] = (0, react.useState)({
				left: 0,
				top: 0,
				fontFamily: "inherit",
				fontSize: "14px"
			});
			const show = () => {
				clearTimeout(timer.current);
				setOpen(true);
			};
			const hide = () => {
				clearTimeout(timer.current);
				timer.current = setTimeout(() => {
					if (document.activeElement !== trigger.current) setOpen(false);
				}, 120);
			};
			(0, react.useEffect)(() => () => clearTimeout(timer.current), []);
			(0, react.useLayoutEffect)(() => {
				if (!open) return;
				const place = () => {
					if (!trigger.current || !tooltip.current) return;
					const rect = trigger.current.getBoundingClientRect();
					const box = tooltip.current.getBoundingClientRect();
					const font = getComputedStyle(trigger.current);
					const gap = 8, margin = 12;
					const left = Math.max(margin, Math.min(rect.left, window.innerWidth - box.width - margin));
					const top = rect.top - box.height - gap >= margin ? rect.top - box.height - gap : Math.min(rect.bottom + gap, Math.max(margin, window.innerHeight - box.height - margin));
					setPosition({
						left,
						top,
						fontFamily: font.fontFamily,
						fontSize: font.fontSize
					});
				};
				const escape = (event) => {
					if (event.key === "Escape") {
						setOpen(false);
						event.stopPropagation();
					}
				};
				place();
				const observer = new ResizeObserver(place);
				if (tooltip.current) observer.observe(tooltip.current);
				window.addEventListener("resize", place);
				window.addEventListener("scroll", place, true);
				document.addEventListener("keydown", escape, true);
				return () => {
					observer.disconnect();
					window.removeEventListener("resize", place);
					window.removeEventListener("scroll", place, true);
					document.removeEventListener("keydown", escape, true);
				};
			}, [open]);
			return (0, react_jsx_runtime.jsxs)("span", {
				className: "q2-help",
				onMouseEnter: show,
				onMouseLeave: hide,
				children: [(0, react_jsx_runtime.jsx)("button", {
					ref: trigger,
					type: "button",
					"aria-label": `${name}说明`,
					"aria-describedby": open ? id : void 0,
					onFocus: show,
					onBlur: () => {
						clearTimeout(timer.current);
						setOpen(false);
					},
					onClick: (e) => {
						e.preventDefault();
						show();
					},
					children: (0, react_jsx_runtime.jsx)(CircleQuestionMark, {})
				}), open && (0, react_dom.createPortal)((0, react_jsx_runtime.jsx)("span", {
					ref: tooltip,
					id,
					role: "tooltip",
					className: "q2 q2-tooltip-layer",
					style: position,
					onMouseEnter: show,
					onMouseLeave: hide,
					children: text
				}), document.body)]
			});
		}
		//#endregion
		//#region lib/types/client/gallery-preferences.js
		const KEY = "qwen-studio-private-gallery-v1";
		const EVENT = "qwen-studio-gallery-preference";
		function privacyEnabled() {
			try {
				return localStorage.getItem(KEY) !== "false";
			} catch {
				return true;
			}
		}
		function setPrivacyEnabled(enabled) {
			localStorage.setItem(KEY, String(enabled));
			window.dispatchEvent(new Event(EVENT));
		}
		function subscribe(listener) {
			const storage = (event) => {
				if (event.key === KEY || event.key === null) listener();
			};
			window.addEventListener(EVENT, listener);
			window.addEventListener("storage", storage);
			return () => {
				window.removeEventListener(EVENT, listener);
				window.removeEventListener("storage", storage);
			};
		}
		function usePrivacyGallery() {
			return (0, react.useSyncExternalStore)(subscribe, privacyEnabled, () => true);
		}
		//#endregion
		//#region lib/types/client/conversation-result.js
		const RESULT_KIND = "qwen-studio-image-result";
		function parseResult(event) {
			if (event.type !== "tool/result") return;
			const meta = event.data.meta;
			if (meta?.kind === "qwen-studio" && typeof meta.id === "string" && meta.attachment?.attachmentId) return {
				id: meta.id,
				prompt: meta.prompt ?? "生成的图片",
				attachment: meta.attachment,
				seq: event.seq
			};
			const content = event.data.message?.content;
			if (!Array.isArray(content)) return;
			const id = (content.find((b) => b.type === "text" && /^(Qwen Studio|图像)任务[a-f0-9]{32}已完成/.test(b.text ?? ""))?.text)?.match(/任务([a-f0-9]{32})已完成/)?.[1];
			const attachment = content.find((b) => b.type === "image")?.attachment;
			if (id && attachment?.attachmentId) return {
				id,
				prompt: "生成的图片",
				attachment,
				seq: event.seq
			};
		}
		const resultDefinition = {
			kind: RESULT_KIND,
			target: "chat",
			match(event) {
				return parseResult(event) ? {
					id: `result:${event.seq}`,
					role: "start"
				} : null;
			},
			start(_context, match) {
				return parseResult(match.event);
			},
			update(context) {
				return context.state;
			},
			buildViewNode(context) {
				if (!context.state) return null;
				return {
					key: context.key,
					kind: RESULT_KIND,
					id: context.id,
					target: "chat",
					anchorSeq: context.state.seq,
					location: { kind: "session" },
					visibility: "visible",
					data: context.state
				};
			}
		};
		function ConversationImage({ node }) {
			const { id, attachment, prompt } = node.data, [url, setUrl] = (0, react.useState)(""), [error, setError] = (0, react.useState)("");
			(0, react.useEffect)(() => {
				const controller = new AbortController();
				let objectURL = "";
				setUrl("");
				setError("");
				fetch(API + "/attachment", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ attachment }),
					signal: controller.signal
				}).then(async (response) => {
					if (response.status === 404) response = await fetch(API + "/image?id=" + encodeURIComponent(id), { signal: controller.signal });
					if (!response.ok) throw Error("无法读取对话图片附件");
					return response.blob();
				}).then((blob) => {
					if (controller.signal.aborted) return;
					objectURL = URL.createObjectURL(blob);
					setUrl(objectURL);
				}).catch((e) => {
					if (!controller.signal.aborted) setError(String(e));
				});
				return () => {
					controller.abort();
					if (objectURL) URL.revokeObjectURL(objectURL);
				};
			}, [id, attachment.attachmentId]);
			return (0, react_jsx_runtime.jsx)("figure", {
				style: {
					margin: "16px 0",
					font: "inherit"
				},
				"aria-label": "生成的图片",
				children: url ? (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsx)("a", {
					href: url,
					target: "_blank",
					rel: "noreferrer",
					"aria-label": "查看生成的图片",
					children: (0, react_jsx_runtime.jsx)("img", {
						src: url,
						alt: prompt,
						width: attachment.width,
						height: attachment.height,
						style: {
							display: "block",
							width: "min(100%, 512px)",
							height: "auto",
							borderRadius: "var(--dsw-radius-md,8px)"
						}
					})
				}), (0, react_jsx_runtime.jsx)("figcaption", {
					style: {
						marginTop: 8,
						color: "var(--dsw-alias-label-secondary)",
						fontSize: ".875em"
					},
					children: "图片已保存到左侧「图像」图库"
				})] }) : (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					children: error || "正在加载图片…"
				})
			});
		}
		//#endregion
		//#region lib/types/client/path-field.js
		function pythonInDirectory(path) {
			const windows = /^[A-Za-z]:[\\/]/.test(path) || path.startsWith("\\\\");
			return path.replace(/[\\/]+$/, "") + (windows ? "\\Scripts\\python.exe" : "/bin/python");
		}
		function PathField({ label, name, value, placeholder, kind = "directory", onChange, onError }) {
			const id = (0, react.useId)(), input = (0, react.useRef)(null), [picking, setPicking] = (0, react.useState)(false);
			const desktop = window;
			async function pick() {
				onError("");
				if (kind === "file") {
					if (!desktop.__DSH_HOST_PATHS__) {
						onError("当前环境无法取得本机文件路径，请手动输入。");
						return;
					}
					input.current?.click();
					return;
				}
				if (!desktop.__DSH_DIRECTORY_PICKER__) {
					onError("当前环境不支持本机文件夹选择，请手动输入。");
					return;
				}
				setPicking(true);
				try {
					const path = await desktop.__DSH_DIRECTORY_PICKER__.pick();
					if (path) onChange(kind === "python" ? pythonInDirectory(path) : path);
				} catch (e) {
					onError(e instanceof Error ? e.message : String(e));
				} finally {
					setPicking(false);
				}
			}
			return (0, react_jsx_runtime.jsxs)("div", {
				className: "q2-path-field",
				children: [
					(0, react_jsx_runtime.jsx)("label", {
						htmlFor: id,
						children: label
					}),
					(0, react_jsx_runtime.jsxs)("div", {
						className: "q2-path-row",
						children: [(0, react_jsx_runtime.jsx)("input", {
							id,
							"aria-label": name,
							value,
							placeholder,
							onChange: (e) => onChange(e.target.value)
						}), (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: picking,
							"aria-label": `选择${name}`,
							onClick: () => void pick(),
							children: [kind === "file" ? (0, react_jsx_runtime.jsx)(File, {}) : (0, react_jsx_runtime.jsx)(FolderOpen, {}), kind === "file" ? "选择文件" : kind === "python" ? "选择 Python 环境" : "选择文件夹"]
						})]
					}),
					kind === "file" && (0, react_jsx_runtime.jsx)("input", {
						type: "file",
						ref: input,
						hidden: true,
						tabIndex: -1,
						onChange: (e) => {
							const file = e.target.files?.[0];
							if (file) try {
								const path = desktop.__DSH_HOST_PATHS__?.pathFor(file);
								if (!path) throw Error("没有取得本机文件路径，请手动输入。");
								onChange(path);
							} catch (error) {
								onError(error instanceof Error ? error.message : String(error));
							}
							e.target.value = "";
						}
					})
				]
			});
		}
		//#endregion
		//#region lib/types/client/update-settings.js
		function UpdateSettings() {
			const [value, setValue] = (0, react.useState)(), [busy, setBusy] = (0, react.useState)(false), [error, setError] = (0, react.useState)("");
			(0, react.useEffect)(() => {
				let alive = true;
				request("updates").then((v) => {
					if (!v.preferences) throw Error("更新服务尚未加载，请重新打开 DSH");
					if (alive) setValue(v);
				}).catch((e) => {
					if (alive) setError(e.message);
				});
				return () => {
					alive = false;
				};
			}, []);
			async function action(data) {
				setBusy(true);
				setError("");
				try {
					await request("updates", data);
					setValue(await request("updates"));
				} catch (e) {
					setError(e instanceof Error ? e.message : String(e));
				} finally {
					setBusy(false);
				}
			}
			const toggle = (key) => void action({
				action: "preferences",
				preferences: { [key]: !value?.preferences[key] }
			});
			return (0, react_jsx_runtime.jsxs)("section", {
				className: "q2-update-settings",
				children: [
					(0, react_jsx_runtime.jsxs)("div", {
						className: "q2-field-title",
						children: [(0, react_jsx_runtime.jsx)("h3", { children: "插件更新" }), (0, react_jsx_runtime.jsx)(ParameterHelp, {
							name: "插件更新",
							text: "默认每 6 小时自动检查，自动安装默认关闭。安装前校验 SHA256 并保留可回滚安装包。上传、排队、生成期间延后；不会自动重启 DSH。模型、图库、预设和服务器依赖不随插件升级。"
						})]
					}),
					value && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						(0, react_jsx_runtime.jsxs)("p", {
							className: "q2-muted",
							children: [
								"运行版本 ",
								value.runningVersion,
								value.availableVersion ? ` · 最新 ${value.availableVersion}` : "",
								value.checkedAt ? ` · 检查于 ${new Date(value.checkedAt).toLocaleString()}` : ""
							]
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: "q2-update-toggles",
							children: [(0, react_jsx_runtime.jsxs)("label", { children: [(0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: value.preferences.autoCheck,
								disabled: busy,
								onChange: () => toggle("autoCheck")
							}), "自动检查更新"] }), (0, react_jsx_runtime.jsxs)("label", { children: [(0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: value.preferences.autoInstall,
								disabled: busy,
								onChange: () => toggle("autoInstall")
							}), "自动安装更新"] })]
						}),
						(0, react_jsx_runtime.jsxs)("label", { children: ["检查间隔（小时）", (0, react_jsx_runtime.jsx)("select", {
							"aria-label": "更新检查间隔",
							value: value.preferences.intervalHours,
							disabled: busy,
							onChange: (e) => void action({
								action: "preferences",
								preferences: { intervalHours: Number(e.target.value) }
							}),
							children: [.../* @__PURE__ */ new Set([
								1,
								6,
								12,
								24,
								value.preferences.intervalHours
							])].sort((a, b) => a - b).map((n) => (0, react_jsx_runtime.jsx)("option", {
								value: n,
								children: n
							}, n))
						})] }),
						value.restartRequired && (0, react_jsx_runtime.jsxs)("p", {
							role: "status",
							children: [
								"已安装 ",
								value.pendingVersion,
								"，请方便时手动退出并重新打开 DSH。"
							]
						}),
						value.error && (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							children: value.error
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: "q2-actions",
							children: [(0, react_jsx_runtime.jsx)("button", {
								disabled: busy,
								onClick: () => void action({ action: "check" }),
								children: "检查更新"
							}), (0, react_jsx_runtime.jsx)("button", {
								disabled: busy || !value.hasUpdate || value.restartRequired,
								onClick: () => void action({ action: "install" }),
								children: "安装新版"
							})]
						}),
						!!value.backups?.length && (0, react_jsx_runtime.jsxs)("details", { children: [(0, react_jsx_runtime.jsx)("summary", { children: "安装备份与回滚" }), value.backups.map((b) => (0, react_jsx_runtime.jsxs)("div", {
							className: "q2-actions",
							children: [(0, react_jsx_runtime.jsxs)("span", { children: [
								b.version,
								" · ",
								b.id.slice(0, 13)
							] }), (0, react_jsx_runtime.jsx)("button", {
								disabled: busy,
								onClick: () => {
									if (window.confirm(`回滚插件到 ${b.version}？设置、预设和图库保留，完成后需手动重启。`)) action({
										action: "rollback",
										id: b.id,
										confirm: true
									});
								},
								children: "回滚"
							})]
						}, b.id))] })
					] }),
					error && (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						children: error
					}),
					(0, react_jsx_runtime.jsxs)("details", { children: [
						(0, react_jsx_runtime.jsx)("summary", { children: "收藏记录恢复" }),
						(0, react_jsx_runtime.jsx)("p", {
							className: "q2-muted",
							children: "仅在收藏记录损坏时使用。恢复上一次操作前的标记，损坏文件另存保留，不修改图片原件。"
						}),
						(0, react_jsx_runtime.jsx)("button", {
							disabled: busy,
							onClick: async () => {
								if (!window.confirm("恢复上一次收藏/归档标记备份？当前记录会先另存，图片原件保留。")) return;
								setBusy(true);
								try {
									await request("gallery-restore", { confirm: true });
									setError("收藏记录已恢复，请重新打开图库");
								} catch (e) {
									setError(e instanceof Error ? e.message : String(e));
								} finally {
									setBusy(false);
								}
							},
							children: "恢复收藏备份"
						})
					] })
				]
			});
		}
		//#endregion
		//#region lib/types/client/settings.js
		const rawDefaults = {
			localMfluxDirectory: "",
			localMfluxIdleMinutes: 10,
			connectionMode: "local",
			pythonPath: "",
			modelPath: "",
			hfHome: "",
			loraDirectory: "",
			remoteBaseURL: "",
			remoteModel: "qwen-image",
			remoteImageMode: "quality",
			remoteApiKey: "",
			remoteSshHost: "",
			remoteSshPort: 19488
		};
		function Settings({ scope }) {
			const privacy = usePrivacyGallery(), [snapshot, setSnapshot] = (0, react.useState)(() => scope?.getSnapshot()), [value, setValue] = (0, react.useState)(() => scope?.getSnapshot().value ?? {}), [dirty, setDirty] = (0, react.useState)({}), [effective, setEffective] = (0, react.useState)(), [health, setHealth] = (0, react.useState)(), [message, setMessage] = (0, react.useState)(""), [busy, setBusy] = (0, react.useState)(false);
			const editingRevision = (0, react.useRef)(void 0);
			const dirtyRef = (0, react.useRef)(dirty);
			dirtyRef.current = dirty;
			(0, react.useEffect)(() => scope?.subscribe(() => {
				const next = scope.getSnapshot();
				setSnapshot(next);
				setValue((old) => ({
					...next.value,
					...Object.fromEntries(Object.keys(dirtyRef.current).map((k) => [k, old[k]]))
				}));
			}), [scope]);
			(0, react.useEffect)(() => {
				let alive = true;
				const timer = setTimeout(() => {
					const { remoteApiKey: _, ...config } = value;
					request("settings", { config }).then((r) => {
						if (alive) {
							setEffective(r.effective);
							setHealth(r.health);
						}
					}).catch((e) => {
						if (alive) setMessage(e.message);
					});
				}, 150);
				return () => {
					alive = false;
					clearTimeout(timer);
				};
			}, [value]);
			const change = (key, v) => {
				if (!Object.keys(dirtyRef.current).length) editingRevision.current = snapshot?.revision;
				setValue((old) => ({
					...old,
					[key]: v
				}));
				setDirty((old) => ({
					...old,
					[key]: "set"
				}));
			};
			const reset = (key) => {
				if (!Object.keys(dirtyRef.current).length) editingRevision.current = snapshot?.revision;
				const base = snapshot?.base;
				setValue((old) => ({
					...old,
					[key]: base?.[key] ?? rawDefaults[key]
				}));
				setDirty((old) => ({
					...old,
					[key]: "unset"
				}));
			};
			function source(key) {
				if (dirty[key] === "set") return "未保存";
				const inherited = dirty[key] === "unset" || !Object.prototype.hasOwnProperty.call(snapshot?.user ?? {}, key);
				if (key === "remoteApiKey") return dirty[key] === "unset" ? "未配置" : effective?.remoteApiKeyConfigured ? "已配置" : "未配置";
				if (key === "remoteBaseURL" && !value[key]) return "未配置";
				if (key === "hfHome" && !value[key] && effective?.hfHomeSource === "environment") return "环境变量";
				return inherited || value[key] === "" ? "默认" : "已设置";
			}
			const hint = (key) => (0, react_jsx_runtime.jsxs)("div", {
				className: "q2-config-origin",
				children: [(0, react_jsx_runtime.jsx)("span", { children: source(key) }), (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: busy,
					"aria-label": `恢复 ${key} 默认`,
					onClick: () => reset(key),
					children: "恢复默认"
				})]
			});
			async function save(check = false) {
				if (!scope) return setMessage("设置接口尚未加载，请重新打开 DSH");
				setBusy(true);
				setMessage("");
				try {
					await request("settings", { config: value });
					const ops = Object.entries(dirty).map(([key, action]) => ({
						op: action,
						path: [key],
						...action === "set" ? { value: value[key] } : {}
					}));
					if (ops.length && !await scope.mutate(ops, editingRevision.current)) throw Error("设置未保存，可能已被其他页面修改；请刷新核对");
					setDirty({});
					editingRevision.current = void 0;
					setSnapshot(scope.getSnapshot());
					setValue(scope.getSnapshot().value ?? {});
					const r = check ? await request("check", {}) : null;
					setMessage(r?.message ?? "设置已保存；已启动模型的路径设置在下次启动生效");
				} catch (e) {
					setMessage(e instanceof Error ? e.message : String(e));
				} finally {
					setBusy(false);
				}
			}
			return (0, react_jsx_runtime.jsxs)("section", {
				className: "q2 q2-settings",
				children: [
					(0, react_jsx_runtime.jsx)("style", { children: STYLE }),
					(0, react_jsx_runtime.jsxs)("fieldset", {
						disabled: busy,
						className: "q2-settings-fields",
						children: [
							(0, react_jsx_runtime.jsx)("header", {
								className: "q2-brand",
								children: (0, react_jsx_runtime.jsx)("h2", { children: "图像" })
							}),
							(0, react_jsx_runtime.jsx)("p", {
								className: "q2-muted",
								children: "显示解析后的实际配置。默认值随数据目录和运行环境变化，保存不会将未修改的默认值固定下来。"
							}),
							(0, react_jsx_runtime.jsxs)("section", {
								className: "q2-privacy-setting",
								children: [(0, react_jsx_runtime.jsxs)("div", { children: [(0, react_jsx_runtime.jsx)("h3", { children: "隐私图库" }), (0, react_jsx_runtime.jsx)("p", { children: "仅控制图库分类，对话中的图片和进度始终可见。" })] }), (0, react_jsx_runtime.jsx)("button", {
									role: "switch",
									"aria-label": "启用隐私图库",
									"aria-checked": privacy,
									className: "q2-switch",
									onClick: () => {
										setPrivacyEnabled(!privacy);
									}
								})]
							}),
							(0, react_jsx_runtime.jsxs)("label", { children: [
								"运行位置",
								(0, react_jsx_runtime.jsxs)("select", {
									"aria-label": "运行位置",
									value: value.connectionMode ?? "local",
									onChange: (e) => change("connectionMode", e.target.value),
									children: [(0, react_jsx_runtime.jsx)("option", {
										value: "local",
										children: "本地 Mac"
									}), (0, react_jsx_runtime.jsx)("option", {
										value: "remote",
										children: "远程服务器"
									})]
								}),
								hint("connectionMode")
							] }),
							(0, react_jsx_runtime.jsxs)("div", { children: [
								(0, react_jsx_runtime.jsxs)("div", {
									className: "q2-field-title",
									children: [(0, react_jsx_runtime.jsx)("label", {
										htmlFor: "qwen-idle-minutes",
										children: "空闲后释放模型（分钟）"
									}), (0, react_jsx_runtime.jsx)(ParameterHelp, {
										name: "空闲卸载时间",
										text: "本地与配套 Qwen 网关共用此时间，从最后一个任务结束开始计时。上传、排队和生成时不会断开；按需 SSH 在确认远程模型卸载后断开。普通 Images API 不支持卸载控制。"
									})]
								}),
								(0, react_jsx_runtime.jsx)("input", {
									id: "qwen-idle-minutes",
									"aria-label": "空闲卸载时间",
									type: "number",
									min: ".1",
									max: "1440",
									step: ".1",
									value: value.localMfluxIdleMinutes ?? effective?.localMfluxIdleMinutes ?? 10,
									onChange: (e) => change("localMfluxIdleMinutes", Number(e.target.value))
								}),
								hint("localMfluxIdleMinutes")
							] }),
							(0, react_jsx_runtime.jsxs)("div", { children: [(0, react_jsx_runtime.jsx)(PathField, {
								label: "图库与任务目录",
								name: "图库与任务目录",
								value: dirty.localMfluxDirectory === "set" ? value.localMfluxDirectory ?? "" : effective?.localMfluxDirectory ?? "",
								placeholder: "正在解析默认目录…",
								onChange: (v) => change("localMfluxDirectory", v),
								onError: setMessage
							}), hint("localMfluxDirectory")] }),
							(0, react_jsx_runtime.jsxs)("div", { children: [
								(0, react_jsx_runtime.jsx)(PathField, {
									label: "Python 可执行文件（图片导入/评分也需要）",
									name: "Python路径",
									kind: "python",
									value: dirty.pythonPath === "set" ? value.pythonPath ?? "" : effective?.pythonPath ?? "",
									placeholder: "选择安装了 Pillow 的 Python 虚拟环境",
									onChange: (v) => change("pythonPath", v),
									onError: setMessage
								}),
								hint("pythonPath"),
								(0, react_jsx_runtime.jsx)("p", {
									className: "q2-muted",
									children: "远程模式仍在本机处理输入图片，需 Python 3.10+、Pillow 与 numpy（评分）。本机 Mac 推理另需 MFLUX；安装步骤见随包 docs/SETUP.md。"
								})
							] }),
							(0, react_jsx_runtime.jsxs)("div", { children: [(0, react_jsx_runtime.jsx)(PathField, {
								label: "LoRA 文件夹",
								name: "LoRA 文件夹",
								placeholder: "正在解析实际路径…",
								value: dirty.loraDirectory === "set" ? value.loraDirectory ?? "" : effective?.loraDirectory ?? "",
								onChange: (v) => change("loraDirectory", v),
								onError: setMessage
							}), hint("loraDirectory")] }),
							value.connectionMode !== "remote" ? (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								[[
									"modelPath",
									"Qwen Image 2.1 MLX 模型目录",
									"模型目录",
									"directory"
								], [
									"hfHome",
									"Hugging Face 缓存目录",
									"缓存目录",
									"directory"
								]].map(([key, label, name, kind]) => (0, react_jsx_runtime.jsxs)("div", { children: [(0, react_jsx_runtime.jsx)(PathField, {
									label,
									name,
									kind,
									value: dirty[key] === "set" ? value[key] ?? "" : effective?.[key] ?? "",
									placeholder: "正在解析实际路径…",
									onChange: (v) => change(key, v),
									onError: setMessage
								}), hint(key)] }, key)),
								health?.runtime && (0, react_jsx_runtime.jsxs)("details", { children: [(0, react_jsx_runtime.jsx)("summary", { children: "当前运行配置 · 已保存路径在下次启动生效" }), (0, react_jsx_runtime.jsx)("dl", { children: [
									"pythonPath",
									"modelPath",
									"hfHome"
								].map((key) => (0, react_jsx_runtime.jsxs)("div", { children: [(0, react_jsx_runtime.jsx)("dt", { children: key }), (0, react_jsx_runtime.jsxs)("dd", { children: [health.runtime[key] || "由运行环境确定", effective?.[key] !== health.runtime[key] ? " · 与已保存值不同" : ""] })] }, key)) })] }),
								(0, react_jsx_runtime.jsx)("p", {
									className: "q2-muted",
									children: "可选 LoRA 会合并托管资源、图库下的 loras 和自定义文件夹。在高级设置中可直接选择已导入资源。"
								})
							] }) : (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								(0, react_jsx_runtime.jsxs)("label", { children: [
									"接口地址",
									(0, react_jsx_runtime.jsx)("input", {
										"aria-label": "远程接口地址",
										value: value.remoteBaseURL ?? "",
										placeholder: "https://你的服务器/v1",
										onChange: (e) => change("remoteBaseURL", e.target.value)
									}),
									hint("remoteBaseURL")
								] }),
								(0, react_jsx_runtime.jsxs)("label", { children: [
									"远程文生图默认档位",
									(0, react_jsx_runtime.jsxs)("select", {
										"aria-label": "远程文生图默认档位",
										value: value.remoteImageMode ?? "quality",
										onChange: (e) => change("remoteImageMode", e.target.value),
										children: [(0, react_jsx_runtime.jsx)("option", {
											value: "quality",
											children: "质量 · 基础模型"
										}), (0, react_jsx_runtime.jsx)("option", {
											value: "turbo",
											children: "Turbo · 8 步预览"
										})]
									}),
									(0, react_jsx_runtime.jsx)("small", { children: "纯文生图可在对话中临时指定档位；参考图和高级控制沿用质量档。" })
								] }),
								(0, react_jsx_runtime.jsxs)("label", { children: [
									"模型名称",
									(0, react_jsx_runtime.jsx)("input", {
										"aria-label": "远程模型名称",
										value: value.remoteModel || effective?.remoteModel || "qwen-image",
										onChange: (e) => change("remoteModel", e.target.value)
									}),
									hint("remoteModel")
								] }),
								(0, react_jsx_runtime.jsxs)("label", { children: [
									"API Key",
									(0, react_jsx_runtime.jsx)("input", {
										"aria-label": "远程API Key",
										type: "password",
										autoComplete: "off",
										value: dirty.remoteApiKey === "set" ? value.remoteApiKey ?? "" : "",
										placeholder: effective?.remoteApiKeyConfigured ? "已配置，输入新值替换" : "配套 Qwen 网关必填；普通 API 按服务要求",
										onChange: (e) => change("remoteApiKey", e.target.value)
									}),
									hint("remoteApiKey")
								] }),
								(0, react_jsx_runtime.jsxs)("label", { children: [
									"按需 SSH 主机",
									(0, react_jsx_runtime.jsx)("input", {
										"aria-label": "按需 SSH 主机",
										value: value.remoteSshHost ?? "",
										placeholder: "留空直接连接；例如 my-qwen-server",
										onChange: (e) => change("remoteSshHost", e.target.value)
									}),
									hint("remoteSshHost")
								] }),
								value.remoteSshHost?.trim() && (0, react_jsx_runtime.jsxs)("label", { children: [
									"服务器网关端口",
									(0, react_jsx_runtime.jsx)("input", {
										"aria-label": "服务器网关端口",
										type: "number",
										min: "1",
										max: "65535",
										value: value.remoteSshPort ?? 19488,
										onChange: (e) => change("remoteSshPort", Number(e.target.value))
									}),
									hint("remoteSshPort")
								] }),
								(0, react_jsx_runtime.jsx)(ParameterHelp, {
									name: "按需 SSH",
									text: "SSH 复用本机已配置的密钥和主机别名；首次信任主机请先在终端完成。留空时直接访问接口。填入后只有提交生图才连接，浏览图库、预设和检查配置都不建立隧道。接口地址须为 http://127.0.0.1:本机端口/v1。"
								}),
								(0, react_jsx_runtime.jsx)("p", {
									className: "q2-muted",
									children: "使用自部署 OpenAI 兼容 Images API。使用配套 Qwen 网关可同步 LoRA、控制图、蒙版与采样进度；普通 Images API 仍仅支持基础文生图。"
								})
							] }),
							(0, react_jsx_runtime.jsxs)("div", {
								className: "q2-actions",
								children: [
									(0, react_jsx_runtime.jsx)("button", {
										className: "q2-primary",
										disabled: busy || !effective,
										onClick: () => void save(),
										children: "保存设置"
									}),
									(0, react_jsx_runtime.jsx)("button", {
										disabled: busy || !effective,
										onClick: () => void save(true),
										children: "保存并检查连接"
									}),
									(0, react_jsx_runtime.jsx)("button", {
										disabled: busy || !Object.keys(dirty).length,
										onClick: () => {
											setDirty({});
											editingRevision.current = void 0;
											setSnapshot(scope?.getSnapshot());
											setValue(scope?.getSnapshot().value ?? {});
											setMessage("已放弃未保存修改，重新读取当前设置");
										},
										children: "放弃修改并重新读取"
									})
								]
							}),
							(0, react_jsx_runtime.jsx)("p", {
								role: "status",
								className: "q2-message",
								children: message
							})
						]
					}),
					(0, react_jsx_runtime.jsx)(UpdateSettings, {})
				]
			});
		}
		//#endregion
		//#region lib/types/client/index.js
		const inject = [
			"slots",
			"connection",
			"remote"
		];
		function apply(ctx) {
			ctx.inject([], async (owner) => {
				if (!(await request("legacy")).video) installVideoPlayers(owner);
			});
			const scope = ctx.get("configForms")?.get("qwen-studio");
			const register = ctx.slots.register.bind(ctx.slots);
			const mount = ctx.slots.inject.bind(ctx.slots);
			mount("plugins.bundle.config", () => register({
				name: "plugins.bundle.config",
				key: "dsh-qwen-studio",
				inject: () => ({ scope })
			}, Settings));
			ctx.inject(["uiConversation"], (owner) => {
				const conversation = owner.get("uiConversation");
				owner.effect(() => conversation.events.register(progressDefinition), "image progress");
				owner.effect(() => conversation.events.register(resultDefinition), "image result");
				const reg = owner.slots.register.bind(owner.slots);
				owner.slots.inject("conversation.chat.node", () => reg({
					name: "conversation.chat.node",
					key: PROGRESS_KIND,
					inject: (sessionId) => ({ sessionId })
				}, ConversationProgress));
				owner.slots.inject("conversation.chat.node", () => reg({
					name: "conversation.chat.node",
					key: RESULT_KIND,
					inject: () => ({})
				}, ConversationImage));
			});
			mount("main", () => register({
				name: "main",
				key: "qwen-studio",
				inject: () => ({})
			}, StudioPage));
			mount("sidebar.panellist", () => register({
				name: "sidebar.panellist",
				id: "qwen-studio",
				order: 10,
				label: "多模态创作"
			}, StudioIcon));
		}
		function StudioIcon({ size = 16 }) {
			return (0, react_jsx_runtime.jsx)(Images, {
				size,
				"aria-hidden": "true"
			});
		}
		function StudioPage() {
			return (0, react_jsx_runtime.jsx)("div", {
				style: {
					height: "100%",
					minHeight: 0,
					display: "flex"
				},
				children: (0, react_jsx_runtime.jsx)("iframe", {
					src: "/api/qwen-studio/studio-ui?t=" + Date.now(),
					title: "创作工作台",
					allow: "autoplay; fullscreen; picture-in-picture",
					allowFullScreen: true,
					style: {
						flex: 1,
						width: "100%",
						height: "100%",
						border: 0,
						display: "block",
						background: "#0b0d12",
						colorScheme: "dark"
					}
				})
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map
