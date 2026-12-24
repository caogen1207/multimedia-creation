/* tela-director-caps.js — 引擎能力探测 / 显存预算 / 组合规则（照搬小肥猴 H3-tela Studio）
 * 参考：D:\AI\小肥猴H3-tela Studio\webui\server.py
 *   tela_caps() 987 · vram_reserve_gb/auto_vram_budget/vram_flag 2247 · 主循环组合规则 3430
 * 纯逻辑模块，无副作用；被 lib/tela-director-gen.js 调用，接口冻结由 gen.js 保证。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const CAP_CACHE = new Map();
const has = (blob, needle) => blob.includes(Buffer.from(needle, "utf8"));

/** 扫 exe 同目录二进制字符串探测这份 tela 真实能力（按 路径+mtime+size 缓存） */
export function detectCaps(exePath) {
	const exe = String(exePath || "").trim();
	if (!exe || !existsSync(exe)) {
		return { v1: false, preview: false, legacy_flag: false, multi_audio: false, new: false,
			spectral: false, liteca: false, guide: false, reblock: false, lup: false, ups: false,
			cn: false, dial: false, refsz: false, res2s: false, audio_win: false, extend: false,
			dub: false, nvenc: false, cu13: false };
	}
	let key;
	try { const st = statSync(exe); key = exe + "|" + st.mtimeMs + "|" + st.size; }
	catch { return detectCaps(""); }
	if (CAP_CACHE.has(key)) return CAP_CACHE.get(key);
	const dir = dirname(exe);
	const parts = [];
	for (const n of [exe.split(/[\\/]/).pop(), "tela.dll", "h3.dll"]) {
		try { parts.push(readFileSync(join(dir, n))); } catch { }
	}
	const blob = Buffer.concat(parts);
	const caps = {
		legacy_flag: has(blob, "allow-legacy-render"),
		multi_audio: has(blob, "multiple voice refs"),
		v1: has(blob, "allow-local-paths"),
		preview: has(blob, "sampling previews are off"),
		new: has(blob, "allow-legacy-render"),
		lup: has(blob, "latent-upscaler"),
		ups: has(blob, "--upscaler"),
		cn: has(blob, "--controlnet"),
		dial: has(blob, "--dial"),
		refsz: has(blob, ":match|:max"),
		res2s: has(blob, "res_2s"),
		audio_win: has(blob, "<start>-<end>"),
		reblock: has(blob, "spark-reblock-reuse"),
		extend: has(blob, "extend: video has no frames"),
		dub: has(blob, "dub: --dub requires a video file"),
		guide: has(blob, "guidance: --guidance stages"),
		spectral: has(blob, "spectral: is incompatible with windowed mode"),
		liteca: has(blob, "liteca"),
		nvenc: has(blob, "h264_nvenc"),
		cu13: existsSync(join(dir, "cudart64_13.dll"))
	};
	CAP_CACHE.clear();
	CAP_CACHE.set(key, caps);
	return caps;
}

/** 自动显存预留（GB）：24GB 及以上留 2，8GB 及以下留 1，其余留 1.5 */
export function vramReserveGb(totalMb) {
	const nominal = Math.round((Number(totalMb) || 0) / 1024);
	return nominal >= 24 ? 2.0 : nominal <= 8 ? 1.0 : 1.5;
}

function nvidiaSmiGpus() {
	try {
		const out = execFileSync("nvidia-smi",
			["--query-gpu=index,name,memory.total", "--format=csv,noheader,nounits"],
			{ encoding: "utf8", timeout: 8000, windowsHide: true });
		return String(out || "").split(/\r?\n/).map(ln => ln.split(",").map(x => x.trim()))
			.filter(x => x.length >= 3 && /^\d+$/.test(x[0]) && /^\d+$/.test(x[2]))
			.map(x => ({ index: Number(x[0]), name: x[1], memTotal: Number(x[2]) }));
	} catch { return []; }
}

/** auto 时实际给 tela 的 --vram-budget（总显存减保留量、256MB 取整、最低 3072MB）；失败返回 "" */
export function autoVramBudget(gpuIndex = "") {
	const gpus = nvidiaSmiGpus();
	if (!gpus.length) return "";
	const idx = String(gpuIndex || "").trim();
	const g = (/^\d+$/.test(idx) ? gpus.find(x => x.index === Number(idx)) : null) || gpus[0];
	const mb = g && g.memTotal;
	if (!mb) return "";
	return Math.max(3072, Math.floor((mb - vramReserveGb(mb) * 1024) / 256) * 256) + "mb";
}

/** 把设置里的显存预算解析成 tela 认的值；unlimited 返回 ""（不传）；读不到显卡回退原值 */
export function vramFlag(budget, gpuIndex = "") {
	const v = String(budget == null ? "auto" : budget).trim().toLowerCase();
	if (v === "unlimited") return "";
	if (v === "auto" || v === "percent" || !v) return autoVramBudget(gpuIndex) || "auto";
	const m = /^(\d+(?:\.\d+)?)(gb|mb)$/.exec(v);
	if (!m) return autoVramBudget(gpuIndex) || v;
	const x = Number(m[1]);
	if (m[2] === "mb") return Math.round(x) + "mb";
	return x === Math.round(x) ? Math.round(x) + "gb" : Math.round(x * 1024) + "mb";
}

/** 照搬 server.py:3430 的组合规则（纯函数，返回新 request，不修改入参） */
export function fitComboRules(request = {}, input = {}) {
	const req = Object.assign({}, request);
	req.options = Array.isArray(req.options) ? req.options.slice() : [];
	// 分窗口（MultiDiffusion）不支持 CFG > 1、也用不上反向提示词
	const wf = Number(req.window_frames) || 0;
	const windowed = wf > 0 && (Number(req.frames) || 0) > wf;
	if (windowed) {
		if (Number(req.cfg) > 1) req.cfg = 1;
		delete req.prompt_neg;
	}
	// guidance / slg 要 CFG > 1 才生效，CFG<=1 时自动剔除
	if (!(Number(req.cfg) > 1)) {
		req.options = req.options.filter(o => !/^(guidance|slg)=/i.test(String(o)));
	}
	// audio=forced 但没有参考视频/音频时没有原声可用，自动改成 generate
	if (String(req.audio || "").startsWith("forced")) {
		const refs = Array.isArray(input.references) ? input.references : [];
		const hasRef = req.refs || req.first_frame || req.last_frame || refs.length ||
			input.hasReferences || input.hasAudioReference;
		if (!hasRef) req.audio = "generate";
	}
	// 有裁剪意图先无损出片（crf=0），裁剪阶段再压一次，避免二次压缩损失
	if (input.cut) req.crf = 0;
	return req;
}

/** 按小肥猴 presetLoras 规则把 profile.loras[] 转成带 mode 的 spec 列表 */
export function formatLoraSpecs(loras = []) {
	return (Array.isArray(loras) ? loras : [])
		.filter(l => l && l.on !== false && String(l.path || "").trim())
		.map(l => {
			const base = String(l.path).trim().replace(/\|/g, ""); // 保留盘符冒号，只去旧分隔符
			const strength = l.strength != null && l.strength !== "" ? ":" + Number(l.strength) : "";
			const mode = l.mode && String(l.mode).trim() ? ":" + String(l.mode).trim() : "";
			return base + strength + mode;
		});
}
