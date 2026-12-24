/* tela-director-genjobs.js — 「▶ 运行」真生成异步任务管理
 * 后端 action=render 立刻返回 jobId，后台跑完整流程；前端轮询 gen-status / gen-preview / gen-cancel。
 * 预计总耗时照小肥猴 estimate() 算法拟合 config/tela-director-runlog.jsonl 历史成功记录。
 */
import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";

const jobs = new Map();
let seq = 0;
const STAGES = ["加载模型", "编码", "采样", "解码"];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function pxOf(size) {
	const m = /^(\d+)\s*[xX×]\s*(\d+)$/.exec(String(size || ""));
	return m ? Number(m[1]) * Number(m[2]) : 0;
}
function workOf(frames, size, steps) {
	const px = pxOf(size), f = Number(frames) || 0, s = Number(steps) || 8;
	return f * px * s * Math.pow(Math.max(1, f * px), 0.3);
}
function fmtDur(sec) {
	const s = Math.max(0, Math.round(Number(sec) || 0));
	return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

/** 读历史成功运行日志，估计本次预计总耗时（秒）；无历史返回 null */
export async function estimateTotal(rootDir, reqObj = {}) {
	let rows = [];
	try {
		const txt = await readFile(join(rootDir, "config", "tela-director-runlog.jsonl"), "utf8");
		rows = txt.split(/\r?\n/).filter(Boolean).map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
	} catch { return null; }
	const done = rows.filter(r => r.ok && r.wallMs > 0 && r.request && pxOf(r.request.size) && r.request.frames);
	if (!done.length) return null;
	const req = reqObj.request || {};
	if (!pxOf(req.size) || !req.frames) return null;
	const steps = Number(req.steps) || 8;
	const pool = [...new Set([...done.filter(h => h.request.size === req.size), ...done])].slice(-4);
	const rate = pool.reduce((a, h) => {
		const wall = Number(h.wallMs) / 1000;
		const dit = wall * 0.8;
		return a + dit / Math.max(1, workOf(h.request.frames, h.request.size, Number(h.request.steps) || 8));
	}, 0) / pool.length;
	const rest = pool.reduce((a, h) => {
		const wall = Number(h.wallMs) / 1000;
		return a + Math.max(0, wall - wall * 0.8) / Math.max(1, h.request.frames);
	}, 0) / pool.length;
	const total = rate * workOf(req.frames, req.size, steps) + rest * Number(req.frames);
	return Number.isFinite(total) && total > 0 ? Math.round(total) : null;
}

/** 按 tela 自报 progress 推导阶段（编码 5–15，采样 18–85，解码 86–95） */
function stageOf(pct, prev) {
	if (pct == null) return prev || "加载模型";
	if (pct < 18) return "编码";
	if (pct < 86) return "采样";
	return "解码";
}

/* 照搬小肥猴 server.py stage_from_log / enc_detail / calib_running：
 * 从 tela stdout 实时日志识别阶段，比纯按 progress 百分比猜更准。 */
const TE_LOAD_TAGS = new Set(["text_weights", "text_w4", "text_w4a8", "text_nvfp4", "text_bf16"]);
function stageFromLog(lines, prev) {
	let stage = prev || "加载模型";
	for (const line of lines) {
		const low = String(line || "").toLowerCase();
		if (/^(stages |render |clip )/.test(low)) stage = "收尾";
		else if (low.includes("video_vae loaded") || /^decode/.test(low)) stage = "解码";
		else if (low.includes("sampl") || /\bstep\s*\d+/.test(low)) stage = "采样";
		else if (low.includes("text_encoder") || /^cache prompt/.test(low) || low.includes("codecs evicted")) {
			if (stage === "准备" || stage === "编码" || stage === "加载模型") stage = "编码";
		}
	}
	return stage;
}
function encDetail(lines, prev = {}) {
	const d = { sub: prev.sub || "", slow: prev.slow || "" };
	for (const line of lines) {
		const low = String(line || "").trim().toLowerCase();
		if (!low) continue;
		const tag = low.split(/\s+/, 1)[0].replace(/^[\[:]+|[\]:]+$/g, "");
		if (tag === "text_encoder" && low.includes("prefix=")) d.sub = "加载文本编码器、编码提示词";
		else if (TE_LOAD_TAGS.has(tag)) d.sub = "编码提示词";
		else if ((tag === "text_encoder" && low.includes("prompt_cache=hit")) || (tag === "codecs" && low.includes("text_encoder after encode"))) d.sub = "编码参考图和视频";
		else if ((tag === "cache" && low.includes("prompt=")) || tag === "dit_load" || tag === "dit_stream") d.sub = "加载主模型、准备采样";
		if (low.includes("weight_spill") || low.includes("degraded to disk") || (low.includes("host_ram_budget") && low.includes("stream"))) {
			d.slow = "内存不够，tela 正在借硬盘中转，会慢很多";
		}
	}
	return d;
}
function calibRunning(lines) {
	let start = -1, done = -1;
	for (let i = 0; i < lines.length; i++) {
		const low = String(lines[i] || "").toLowerCase();
		if (low.includes("calibrating") && low.includes("cache miss")) start = i;
		else if (low.includes("calibrated & cached") || low.includes("calibrated and cached")) done = i;
	}
	return start > done;
}

/** 取消/结束时安全清理已退出 tela 留下的 spill 临时分片（只碰 run_<pid>_*，绝不碰用户素材） */
async function sweepSpill() {
	const roots = [];
	if (process.env.TELA_CACHE) roots.push(join(process.env.TELA_CACHE, "spill"));
	if (process.env.TELA_SPILL_DIR) roots.push(process.env.TELA_SPILL_DIR);
	roots.push(join(process.env.USERPROFILE || "", ".cache", "tela", "spill"));
	for (const root of roots) {
		try {
			const entries = await readdir(root, { withFileTypes: true });
			for (const e of entries) {
				if (!e.isDirectory()) continue;
				const m = /^run_(\d+)/.exec(e.name);
				if (!m) continue;
				const pid = Number(m[1]);
				if (!Number.isFinite(pid) || pid === process.pid) continue;
				let alive = false;
				try { process.kill(pid, 0); alive = true; } catch { }
				if (!alive) await rm(join(root, e.name), { recursive: true, force: true });
			}
		} catch { }
	}
}

/** 失败时给出降级建议（不重复执行 runFn，避免双份生成） */
function retryHintOf(err) {
	const s = String(err || "");
	if (/spectral|step.cache|liteca|nvenc|video_codec|video_preset/i.test(s)) return "建议关闭提速选项（Spectral / 步数缓存 / 显卡编码）后重试";
	if (/first_frame|first frame/i.test(s)) return "建议去掉首帧参考后重试";
	return "";
}

function rawRequest(port, method, path, body = null, timeout = 10000) {
	return new Promise((resolve, reject) => {
		const data = body === null ? null : Buffer.from(body);
		const req = http.request({ hostname: "127.0.0.1", port, method, path, timeout,
			headers: data ? { "content-length": data.length, "content-type": "application/json" } : {} }, res => {
			const chunks = [];
			res.on("data", c => chunks.push(c));
			res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
		});
		req.on("timeout", () => req.destroy(new Error("tela 请求超时")));
		req.on("error", reject);
		if (data) req.write(data);
		req.end();
	});
}

/** 运行前参数校验：逐项列出具体缺失项，供前端弹窗明确提示 */
export function validateGenInput(data = {}) {
	const missing = [];
	const e = data.engine || {}, p = data.profile || {}, r = data.request || {};
	const prompt = String(data.prompt || r.prompt || "").trim();
	let exe = String(e.exePath || e.exe || "").trim();
	if (exe && /^[^\\/]+\.exe$/i.test(exe)) exe = "D:\\AI\\tela\\v0.5.25-sm75-cu134\\bin\\" + exe;
	if (!exe) missing.push("引擎程序路径未配置");
	else if (!existsSync(exe)) missing.push("引擎程序路径不存在：" + exe);
	if (!p.checkpoint) missing.push("主模型未配置");
	else if (!existsSync(p.checkpoint)) missing.push("主模型文件不存在：" + p.checkpoint);
	else if (!/pruned/i.test(p.checkpoint)) missing.push("主模型必须是 pruned 剪枝版：" + p.checkpoint);
	if (!prompt) missing.push("提示词为空");
	const samplers = ["lcm", "euler", "piflow", "res_multistep", "res_2s", "er_sde", "euler_ancestral", "dpmpp_2m", "dpmpp_2m_sde", "dpmpp_3m_sde"];
	if (r.sampler && !samplers.includes(r.sampler)) missing.push("采样器无效：" + r.sampler);
	if (r.steps !== undefined && (!(Number(r.steps) > 0) || Number(r.steps) > 100)) missing.push("采样步数无效：" + r.steps);
	if (r.cfg !== undefined && !(Number(r.cfg) >= 0)) missing.push("CFG 无效：" + r.cfg);
	if (r.frames !== undefined && (Number(r.frames) < 1 || Number(r.frames) > 360)) missing.push("帧数超出 1–360（模型最长 15 秒）：" + r.frames);
	if (r.size && !/^\d+x\d+$/i.test(r.size)) missing.push("尺寸格式无效：" + r.size);
	return { ok: missing.length === 0, missing };
}

/** 启动异步生成；返回 jobId 与初始状态（不阻塞） */
export async function startRenderJob(data, runFn, estimateFn, logRoot) {
	// 强制校验入口：杜绝空提示词/缺主模型/无效参数直达 tela（对齐小肥猴 post_api_jobs 双层校验）
	const check = validateGenInput(data);
	if (!check.ok) {
		const err = new Error("生成参数未配置完整：" + check.missing.join("；"));
		err.missing = check.missing;
		throw err;
	}
	const now = Date.now();
	const jobId = "gen-" + now + "-" + (++seq);
	const estimatedTotal = await estimateFn(logRoot, data).catch(() => null);
	const job = {
		jobId, startedAt: now, status: "running", stage: "加载模型",
		telaId: null, port: null, child: null,
		progress: null, pct: 2, estimatedTotal, elapsed: 0, eta: null,
		error: null, canceled: false, logFile: null,
		result: null, request: data.request || null, cmd: [], stdout: "", stderr: "",
		controller: new AbortController(),
	};
	jobs.set(jobId, job);
	// 后台异步跑完整流程，绝不阻塞 HTTP 响应
	setTimeout(() => runJob(job, data, runFn, logRoot), 0);
	return publicStatus(job);
}

async function runJob(job, data, runFn, logRoot) {
	const logLines = [];
	let lineBuf = "";
	const hooks = {
		onContext: (ctx) => {
			if (ctx.port) job.port = ctx.port;
			if (ctx.telaId) job.telaId = ctx.telaId;
			if (ctx.child !== undefined) job.child = ctx.child;
			if (ctx.cmd) job.cmd = ctx.cmd;
		},
		onStage: (stage, pct) => {
			job.stage = stage;
			job.stageFromLog = true;
			if (typeof pct === "number") job.progress = pct;
			refreshEta(job);
		},
		onProgress: (pct) => { if (typeof pct === "number") job.progress = pct; refreshEta(job); },
	};
	const timer = setInterval(() => refreshEta(job), 1000);
	try {
		const result = await runFn(data, (line) => {
			const s = String(line || "");
			job.stdout = (String(job.stdout || "") + s).slice(-4000);
			lineBuf += s;
			const parts = lineBuf.split(/\r?\n/);
			lineBuf = parts.pop();
			const fresh = parts.filter(Boolean);
			if (fresh.length) {
				logLines.push(...fresh);
				if (logLines.length > 300) logLines.splice(0, logLines.length - 300);
				const st = stageFromLog(fresh, job.stage);
				if (st !== job.stage) job.stage = st;
				job.stageFromLog = true;
				const ed = encDetail(fresh, { sub: job.stageSub, slow: job.slowHint });
				job.stageSub = ed.sub || "";
				job.slowHint = ed.slow || "";
				job.calibrating = calibRunning(logLines);
				refreshEta(job);
			}
		}, job.controller.signal, hooks);
		job.result = result;
		if (!job.stageFromLog || job.stage === "加载模型") job.stage = "解码";
		job.pct = 100;
		job.status = "done";
		job.elapsed = result.wallMs || (Date.now() - job.startedAt);
		job.eta = 0;
	} catch (e) {
		job.error = String(e && e.message || e);
		job.retryHint = retryHintOf(job.error);
		job.canceled = !!job.controller.signal.aborted;
		job.status = "error";
		job.elapsed = Date.now() - job.startedAt;
	} finally {
		clearInterval(timer);
		// 强制结束的 tela 来不及删 spill，稍等进程退出后安全清理
		if (job.child || job.canceled) setTimeout(() => { sweepSpill(); }, 2000);
		job.child = null;
		// 仅保留最近 20 个任务，防止内存无限增长
		if (jobs.size > 20) {
			const keys = [...jobs.keys()];
			for (const k of keys.slice(0, keys.length - 20)) {
				const j = jobs.get(k);
				if (j && j.status !== "running") jobs.delete(k);
			}
		}
	}
}

function refreshEta(job) {
	if (job.status !== "running") return;
	job.elapsed = Date.now() - job.startedAt;
	const t = job.estimatedTotal;
	if (t) {
		job.eta = Math.max(0, t - job.elapsed / 1000);
		const f = Math.min(1, (job.elapsed / 1000) / t);
		const base = f < 0.9 ? f : 0.9 + 0.08 * (1 - Math.exp(-(f - 0.9) * 3));
		job.pct = Math.round(Math.max(2, Math.min(98, base * 100)));
	}
	if (typeof job.progress === "number") {
		// tela 自报进度分档（5–15 编码 / 18–85 采样 / 86–95 解码）比“启动时先标高5”的初始钩子准：
		// 只要 tela 已上报进度的数值档位，就用它推进阶段（否则全程只显示「编码」不切「采样」）
		if (job.stage !== "收尾") job.stage = stageOf(job.progress, job.stage);
		if (!t) job.pct = Math.round(Math.max(2, Math.min(98, job.progress)));
	}
}

/** 对外状态快照（不含 child/controller 等内部对象） */
export function publicStatus(jobOrId) {
	const job = typeof jobOrId === "string" ? jobs.get(jobOrId) : jobOrId;
	if (!job) return { ok: false, error: "未找到生成任务" };
	const r = job.result || {};
	return {
		ok: true, jobId: job.jobId, status: job.status, stage: job.stage,
		progress: job.progress, pct: job.pct,
		elapsed: job.elapsed, elapsedText: fmtDur(job.elapsed / 1000),
		estimatedTotal: job.estimatedTotal, estimatedText: job.estimatedTotal ? fmtDur(job.estimatedTotal) : null,
		eta: job.eta, etaText: job.eta == null ? null : (job.eta > 5 ? fmtDur(job.eta) : "快好了"),
		slow: job.status === "running" && job.estimatedTotal && job.elapsed / 1000 > job.estimatedTotal + 5,
		stageSub: job.stageSub || "", slowHint: job.slowHint || "", calibrating: !!job.calibrating,
		retryHint: job.retryHint || "",
		error: job.error, canceled: job.canceled, logFile: job.logFile,
		previewAvailable: !!job.telaId,
		out: r.out || "", file: r.file || "", rel: r.rel || "", url: r.url || "",
		sidecar: r.sidecar || "", dur: r.dur == null ? null : r.dur,
		cmd: job.cmd || r.cmd || [], stdout: r.stdout || job.stdout || "", stderr: r.stderr || "",
		wallMs: r.wallMs == null ? job.elapsed : r.wallMs, plan: r.plan || null,
		request: job.request || null,
	};
}

export function getStatus(jobId) {
	if (jobId) return publicStatus(jobId);
	const last = [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)[0];
	return last ? publicStatus(last) : { ok: false, error: "暂无生成任务" };
}

/** 转发 tela GET /v1/videos/{id}/preview：204=无新步，200=mp4，404=不支持 */
export async function getPreview(jobId, have = "") {
	const job = jobId ? jobs.get(jobId) : [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)[0];
	if (!job || !job.telaId || !job.port) return { status: 404, body: null, headers: {} };
	try {
		const r = await rawRequest(job.port, "GET", "/v1/videos/" + encodeURIComponent(job.telaId) + "/preview", null, 20000);
		if (r.status === 404) return { status: 404, body: null, headers: {} }; // 引擎不支持预览：优雅降级，不抛异常打断轮询
		if (r.status === 200 && have && r.headers["x-preview-step"] === have) return { status: 204, body: null, headers: {} };
		return {
			status: r.status, body: r.status === 200 ? r.body : null,
			headers: {
				"x-step": r.headers["x-preview-step"] || "",
				"x-steps": r.headers["x-preview-steps"] || "",
				"x-kind": r.headers["x-preview-kind"] || "",
			}
		};
	} catch { return { status: 204, body: null, headers: {} }; }
}

/** 取消生成：DELETE /v1/videos/{id} + 中断本地任务 */
export async function cancelJob(jobId) {
	const job = jobId ? jobs.get(jobId) : [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)[0];
	if (!job) return { ok: false, error: "未找到生成任务" };
	job.canceled = true;
	if (job.status === "running") { job.status = "error"; job.error = "已取消生成"; }
	try { job.controller.abort(); } catch { }
	if (job.telaId && job.port) {
		try { await rawRequest(job.port, "DELETE", "/v1/videos/" + encodeURIComponent(job.telaId), null, 10000); } catch { }
		// serve 还活着时发 /free 主动释放显存（对齐小肥猴 post_api_release mode=vram）
		try { await rawRequest(job.port, "POST", "/free", Buffer.from("{}"), 15000); } catch { }
	}
	if (job.child && !job.child.killed) { try { job.child.kill(); } catch { } }
	setTimeout(() => { sweepSpill(); }, 2000);
	return { ok: true, canceled: true, jobId: job.jobId };
}
