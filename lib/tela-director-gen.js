/* tela-director-gen.js — 导演台「AI生成」三页到小肥猴 H3-tela 的真实接线
 * 参考：D:\AI\小肥猴H3-tela Studio\webui\server.py（启动参数）与 webui\static\app.js（/v1/generate 请求）。
 * 暴露：
 *   DEFAULTS        本机实测存在的模型/引擎预填（前端首次加载用）
 *   buildPlan(p)    由前端三页 genParams 组装 { serveCmd, renderCmd, request, profile, engine, env, missing }
 *   scanModels(dir) 扫描本机 diffusion_models / loras / text_encoders / vae 真实文件
 *   runRender(p)    真跑 tela render（一次一镜，返回 stdout/stderr；不造假输出）
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MODELS = "D:\\AI\\ComfyUI-aki-v3\\ComfyUI\\models";
export const DEFAULTS = {
  engine: {
    exe: "D:\\AI\\小肥猴H3-tela Studio\\bin\\tela.exe",
    modelsDir: MODELS,
    port: 8765,
    vramBudget: "auto",
    spark: "on",
    preview: "on",
    preloadCodecs: "auto",
    textQuant: "int8",
    cacheDir: "",
    gpuIndex: "",
    crf: 12,
    encoder: "libx264",
    extraArgs: "",
    ffmpegPath: "D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin\\ffmpeg.exe",
    ffmpegOk: existsSync("D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin\\ffmpeg.exe")
  },
  profile: {
    checkpoint: join(MODELS, "diffusion_models", "Minimax-h3_Singularity_ref2va_v2_pruned_int8.safetensors"),
    loras: [{ path: join(MODELS, "loras", "pika_h3_flex_turbo_8step_hd_ref2va.safetensors"), strength: 1, on: true }],
    textEncoder: join(MODELS, "text_encoders", "qwen3vl_32b_minimax_h3_int8_convrot.safetensors"),
    videoVae: join(MODELS, "vae", "minimax_h3_video_vae_int8_convrot.safetensors"),
    audioVae: join(MODELS, "vae", "minimax_h3_audio_vae_fp32.safetensors")
  },
  request: {
    preset: "turbo8",
    sampler: "euler",
    steps: 8,
    cfg: 1,
    knots: "1.0,0.972973,0.923077,0.8,0.571429,0.333333,0.0",
    shiftVideo: 6,
    shiftAudio: 3,
    guidance: "",
    slg: "",
    seed: 42,
    size: "864x480",
    frames: 125,
    audio: "generate",
    crf: 12
  },
  required: {
    textEncoder: "text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors",
    videoVae: "vae/minimax_h3_video_vae_int8_convrot.safetensors",
    audioVae: "vae/minimax_h3_audio_vae_fp32.safetensors"
  }
};

const PRESETS = {
  turbo8: { label: "Turbo 8 步（快，画质略软）", sampler: "euler", steps: 8, cfg: 1, knots: DEFAULTS.request.knots, shiftVideo: 6, shiftAudio: 3, guidance: "", slg: "" },
  tela: { label: "tela 默认（均衡）", sampler: "euler", steps: 25, cfg: 1, knots: "", shiftVideo: 12, shiftAudio: 3, guidance: "", slg: "" },
  std25: { label: "标准 25 步（慢，最稳）", sampler: "euler", steps: 25, cfg: 1.5, knots: "", shiftVideo: 6, shiftAudio: 3, guidance: "3.0", slg: "" }
};

export function presetInfo(name) { return PRESETS[name] || null; }
export function presets() { return Object.entries(PRESETS).map(([k, v]) => ({ key: k, ...v })); }

function str(v, d = "") { return v == null ? d : String(v).trim(); }

/** 组装启动命令与 /v1/generate 请求；所有字段来自前端三页，不做假值。 */
export function buildPlan(input = {}) {
  const e = { ...DEFAULTS.engine, ...(input.engine || {}) };
  const p = { ...DEFAULTS.profile, ...(input.profile || {}) };
  const r = { ...DEFAULTS.request, ...(input.request || {}) };
  const prompt = str(input.prompt || r.prompt);

  const missing = [];
  if (!p.checkpoint) missing.push("主模型（diffusion_models，需带 pruned 剪枝版）");
  else if (!/pruned/i.test(p.checkpoint)) missing.push("主模型必须是 pruned 剪枝版：" + p.checkpoint);
  if (!p.textEncoder) missing.push("文本编码器 → " + DEFAULTS.required.textEncoder);
  if (!p.videoVae) missing.push("视频 VAE → " + DEFAULTS.required.videoVae);
  if (!p.audioVae) missing.push("音频 VAE → " + DEFAULTS.required.audioVae);

  // 参考小肥猴 server.py 的 tela serve 启动参数
  const serveCmd = [str(e.exe) || DEFAULTS.engine.exe, "serve"];
  if (p.checkpoint) serveCmd.push("--checkpoint", p.checkpoint);
  serveCmd.push("--lora", "none"); // 启动先空，生成时按 profile 传；换 LoRA 不必重启
  if (p.videoVae && /int8|fp16/i.test(p.videoVae)) serveCmd.push("--quant", "vae-video-enc=" + (/fp16/i.test(p.videoVae) ? "fp16" : "int8"));
  serveCmd.push("--quant", "vae-video-dec=int8");
  if (e.textQuant && e.textQuant !== "auto") serveCmd.push("--quant", "text=" + e.textQuant);
  if (p.textEncoder) serveCmd.push("--text-encoder", p.textEncoder);
  serveCmd.push("--spark", e.spark === "off" ? "off" : "on");
  serveCmd.push("--preview", e.preview === "off" ? "off" : "on");
  if (e.preloadCodecs === "on" || e.preloadCodecs === "off") serveCmd.push("--preload-codecs", e.preloadCodecs);
  if (e.vramBudget && e.vramBudget !== "unlimited") {
    const vb = e.vramBudget === "auto" || e.vramBudget === "percent" ? "auto" : String(e.vramBudget);
    serveCmd.push("--vram-budget", vb);
  }
  if (str(e.gpuIndex)) serveCmd.push("--gpu-limit", str(e.gpuIndex));
  serveCmd.push("--allow-local-paths");
  if (str(e.extraArgs)) serveCmd.push(...str(e.extraArgs).split(/\s+/).filter(Boolean));
  serveCmd.push("--listen", "127.0.0.1:" + (Number(e.port) || 8765));

  // /v1/generate 的 request 对象（字段与参考项目一致）
  const options = [];
  if (str(r.knots)) options.push("knots=" + str(r.knots));
  if (Number(r.shiftVideo) > 0 || Number(r.shiftAudio) > 0)
    options.push("shift=" + (Number(r.shiftVideo) || 6) + "/" + (Number(r.shiftAudio) || 3));
  if (str(r.guidance)) options.push("guidance=" + str(r.guidance));
  if (str(r.slg)) options.push("slg=" + str(r.slg));
  if (Array.isArray(r.extraOptions)) options.push(...r.extraOptions.map(String));

  const request = {
    prompt,
    size: str(r.size) || DEFAULTS.request.size,
    frames: Number(r.frames) || DEFAULTS.request.frames,
    audio: str(r.audio) || "generate",
    sampler: str(r.sampler) || "euler",
    cfg: r.cfg == null || r.cfg === "" ? 1 : Number(r.cfg),
    steps: r.steps == null || r.steps === "" ? 8 : Math.round(Number(r.steps)),
    seed: r.seed == null || r.seed === "" ? -1 : Math.round(Number(r.seed)),
    options,
    crf: Number(r.crf ?? e.crf ?? 12),
    encoder: str(e.encoder) || "libx264"
  };
  if (r.firstFrame) request.first_frame = r.firstFrame;
  if (r.lastFrame) request.last_frame = r.lastFrame;
  if (r.windowFrames) request.window_frames = Number(r.windowFrames);
  if (r.windowOverlap) request.window_overlap = Number(r.windowOverlap);

  const activeLoras = (Array.isArray(p.loras) ? p.loras : []).filter(l => l && l.on !== false && str(l.path));
  const loraSpecs = activeLoras.map(l => {
    const base = str(l.path).replace(/\|/g, ""); // 保留盘符冒号，只去掉旧格式分隔符 |
    return base + (l.strength != null && l.strength !== "" ? ":" + Number(l.strength) : "");
  });
  const profile = {
    checkpoint: p.checkpoint || null,
    loras: loraSpecs,
    textEncoder: p.textEncoder || null,
    videoVae: p.videoVae || null,
    audioVae: p.audioVae || null
  };
  // one-shot tela render 命令（与 video/tela.js 同构，补上三页所有已接参数）
  const renderCmd = [];
  if (p.checkpoint) renderCmd.push("--checkpoint", p.checkpoint);
  if (p.textEncoder) renderCmd.push("--text-encoder", p.textEncoder);
  if (e.textQuant && e.textQuant !== "auto") renderCmd.push("--quant", "text=" + e.textQuant);
  if (p.videoVae) renderCmd.push("--quant", "vae-video-enc=" + (/fp16/i.test(p.videoVae) ? "fp16" : "int8"));
  renderCmd.push("--quant", "vae-video-dec=int8");
  renderCmd.push("--spark", e.spark === "off" ? "off" : "on");
  renderCmd.push("--preview", e.preview === "off" ? "off" : "on");
  renderCmd.push("--lora", loraSpecs.length ? loraSpecs.join(";") : "none");
  for (const o of options) {
    if (o.startsWith("knots=")) renderCmd.push("--knots", o.slice(6));
    else renderCmd.push("--option", o);
  }
  renderCmd.push("--sampler", request.sampler, "--cfg", String(request.cfg), "--steps", String(request.steps));
  renderCmd.push("--audio", request.audio, "--prompt", request.prompt, "--size", request.size,
    "--frames", String(request.frames), "--seed", String(request.seed), "--crf", String(request.crf));
  if (request.first_frame) renderCmd.push("--first-frame", request.first_frame);
  if (request.last_frame) renderCmd.push("--last-frame", request.last_frame);
  if (str(e.gpuIndex)) renderCmd.push("--gpu-limit", str(e.gpuIndex));

  const env = {
    TELA_MODELS: str(e.modelsDir) || MODELS,
    TELA_VRAM_BUDGET: e.vramBudget === "unlimited" ? "" : (str(e.vramBudget) || "auto"),
    TELA_CACHE: str(e.cacheDir),
    CUDA_VISIBLE_DEVICES: str(e.gpuIndex)
  };
  Object.keys(env).forEach(k => { if (!env[k]) delete env[k]; });

  return { serveCmd, renderCmd, request, profile, engine: e, env, missing, preset: str(r.preset) || "turbo8" };
}

/** 扫描本机模型目录（只读列文件名，供下拉与缺件提示） */
export async function scanModels(modelsDir = MODELS) {
  const base = str(modelsDir) || MODELS;
  const out = {};
  for (const sub of ["diffusion_models", "loras", "text_encoders", "vae"]) {
    try {
      const items = await readdir(join(base, sub), { withFileTypes: true });
      out[sub] = items.filter(d => d.isFile() && /\.(safetensors|gguf|ckpt|pt)$/i.test(d.name)).map(d => join(base, sub, d.name)).sort();
    } catch { out[sub] = []; }
  }
  return out;
}

/** 真执行 tela render（一次一镜），stdout/stderr 原样返回，不模拟成功 */
export function runRender(input = {}, onProgress = null, signal = null) {
  const plan = buildPlan(input);
  if (plan.missing.length) return Promise.reject(new Error("缺少必需模型：" + plan.missing.join("；")));
  const exe = str(plan.engine.exe) || DEFAULTS.engine.exe;
  const out = str(input.outputPath) || join(plan.engine.cacheDir || process.env.TEMP || ".", "tela-director-" + Date.now() + ".mp4");
  const args = ["render", ...plan.renderCmd, "-o", out];
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      env: { ...process.env, ...plan.env, NO_COLOR: "1" },
      windowsHide: true,
      signal
    });
    let stdout = "", stderr = "";
    const cut = (s, n = 16000) => s.length > n ? s.slice(-n) : s;
    child.stdout.on("data", c => { stdout = cut(stdout + c.toString()); onProgress?.(c.toString()); });
    child.stderr.on("data", c => { stderr = cut(stderr + c.toString()); onProgress?.(c.toString()); });
    child.on("error", err => reject(new Error("无法启动 tela：" + err.message)));
    child.on("close", code => code === 0
      ? resolve({ ok: true, code, cmd: [exe, ...args], plan, out, stdout, stderr, wallMs: Date.now() - t0 })
      : reject(new Error("tela 退出码 " + code + "：" + (stderr || stdout).slice(-600))));
  });
}

/* ================= 视频同名 JSON 侧车（严格照图片生成口径） =================
 * 图片侧规则（lib/index.js 5383/5409-5491）：图与同名 .json 永远同名；
 * JSON = 界面配置文件的全部键（缺一不可、空值补 ""）+ 实际执行值覆盖 + generatedAt + title。
 * 视频照此办理：全键取 config/视频.json（动态读取，界面新增字段自动进 JSON），
 * 实际执行值来自 plan.request / plan.profile / input；另保留 mediaType/shotType 供媒体架类型筛选。
 */
export const VIDEO_META_KEYS = [
  "vidPrompt", "vidPromptFree", "durRange", "vidRes", "vidSteps", "vidSeed", "vidPythonPath",
  "vidModelPath", "vidLoraDir", "vidNeg", "vidSampler", "vidCfg", "crf", "segN",
  "shiftVideo", "shiftAudio", "vidPromptMode", "vidVramBudget", "vidTextCache"
];
const fmtTimeText = (ms) => {
  const d = new Date(ms), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const makeTitle = (prompt) => String(prompt || "").replace(/\\n|\s+/g, " ").replace(/[\[\]<>:：*?"|]/g, "").trim().slice(0, 24) || "未命名视频";
const val = (v) => v === undefined || v === null ? "" : String(v);

export async function writeVideoSidecar(videoPath, input = {}, plan = null, result = {}) {
  const cfgPath = fileURLToPath(new URL("../config/视频.json", import.meta.url));
  let base = {};
  try { base = JSON.parse(await readFile(cfgPath, "utf8")); } catch { base = {}; }
  // 动态并入 config/视频.json 的全部键，保证与图片侧「缺一不可」一致
  const keys = [...new Set([...VIDEO_META_KEYS, ...Object.keys(base)])];
  const meta = {};
  for (const k of keys) meta[k] = val(base[k]);
  const rq = (plan && plan.request) || {};
  const pf = (plan && plan.profile) || {};
  const en = (plan && plan.engine) || {};
  const prompt = str(input.prompt) || str(rq.prompt);
  if (prompt) meta.vidPrompt = prompt;
  if (rq.sampler !== undefined) meta.vidSampler = val(rq.sampler);
  if (rq.steps !== undefined) meta.vidSteps = val(rq.steps);
  if (rq.cfg !== undefined) meta.vidCfg = val(rq.cfg);
  if (rq.seed !== undefined && rq.seed !== "") meta.vidSeed = val(rq.seed);
  if (rq.size) meta.vidRes = val(rq.size);
  if (rq.crf !== undefined || en.crf !== undefined) meta.crf = val(rq.crf ?? en.crf);
  if (rq.knots !== undefined) meta.knots = val(rq.knots);
  if (rq.shiftVideo !== undefined) meta.shiftVideo = val(rq.shiftVideo);
  if (rq.shiftAudio !== undefined) meta.shiftAudio = val(rq.shiftAudio);
  if (rq.audio !== undefined) meta.audio = val(rq.audio);
  if (rq.frames) meta.durRange = val(Math.round((Number(rq.frames) || 0) / 24 * 100) / 100);
  if (rq.preset) meta.preset = val(rq.preset);
  if (pf.checkpoint) meta.checkpoint = val(pf.checkpoint);
  if (Array.isArray(pf.loras) && pf.loras.length) meta.loras = pf.loras.map(x => x.path).filter(Boolean).join(", ");
  if (en.ffmpegPath) meta.ffmpegPath = val(en.ffmpegPath);
  meta.mediaType = "video";
  meta.shotType = str(input.shotType) || "video";
  meta.file = basename(videoPath);
  meta.title = str(input.title) || makeTitle(prompt);
  meta.generatedAt = fmtTimeText(Date.now());
  if (result && result.wallMs) meta.wallMs = result.wallMs;
  const sidePath = join(dirname(videoPath), basename(videoPath, extname(videoPath)) + ".json");
  await mkdir(dirname(sidePath), { recursive: true });
  await writeFile(sidePath, JSON.stringify(meta, null, 2), "utf8");
  return { sidePath, meta };
}
