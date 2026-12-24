/* tela-director-gen.js — 导演台「AI生成」三页到小肥猴 H3-tela 的真实接线
 * 参考：D:\AI\小肥猴H3-tela Studio\webui\server.py（启动参数）与 webui\static\app.js（/v1/generate 请求）。
 * 暴露：
 *   DEFAULTS        本机实测存在的模型/引擎预填（前端首次加载用）
 *   buildPlan(p)    由前端三页 genParams 组装 { serveCmd, renderCmd, request, profile, engine, env, missing }
 *   scanModels(dir) 扫描本机 diffusion_models / loras / text_encoders / vae 真实文件
 *   runRender(p)    真跑 tela render（一次一镜，返回 stdout/stderr；不造假输出）
 */
import { spawn } from "node:child_process";
import { existsSync, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, writeFile, rename } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectCaps, vramFlag, fitComboRules, formatLoraSpecs } from "./tela-director-caps.js";

const MODELS = "D:\\AI\\ComfyUI-aki-v3\\ComfyUI\\models";
export const DEFAULTS = {
  engine: {
    exe: "D:\\AI\\tela\\v0.5.25-sm75-cu134\\bin\\tela.exe",
    modelsDir: MODELS,
    port: 8765,
    vramBudget: "auto",
    spark: "on",
    preview: "on",
    preloadCodecs: "auto",
    textQuant: "auto",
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
    textEncoder: "", // 对齐小肥猴已验证设置：不指定文本编码器，走 tela 默认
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
  // 前端引擎页字段叫 exePath（见 clipkit.js gexe），后端统一映射成 exe；
  // 若用户只选了文件名（如 tela.exe），按同目录/sm75 版解析，不再忽略引擎页的选择。
  const eng = Object.assign({}, input.engine || {});
  if (eng.exePath && !eng.exe) eng.exe = eng.exePath;
  if (eng.exe && /^[^\\/]+\.exe$/i.test(eng.exe)) {
    eng.exe = "D:\\AI\\tela\\v0.5.25-sm75-cu134\\bin\\" + eng.exe;
  }
  const e = { ...DEFAULTS.engine, ...eng };
  const p = { ...DEFAULTS.profile, ...(input.profile || {}) };
  const r = { ...DEFAULTS.request, ...(input.request || {}) };
  const prompt = str(input.prompt || r.prompt);

  const missing = [];
  if (!p.checkpoint) missing.push("主模型（diffusion_models，需带 pruned 剪枝版）");
  else if (!/pruned/i.test(p.checkpoint)) missing.push("主模型必须是 pruned 剪枝版：" + p.checkpoint);
  if (!p.videoVae) missing.push("视频 VAE → " + DEFAULTS.required.videoVae);
  if (!p.audioVae) missing.push("音频 VAE → " + DEFAULTS.required.audioVae);

  // 参考小肥猴 server.py 的 tela serve 启动参数
  const serveCmd = [str(e.exe) || DEFAULTS.engine.exe, "serve"];
  if (p.checkpoint) serveCmd.push("--checkpoint", p.checkpoint);
  serveCmd.push("--lora", "none"); // 启动先空，生成时按 profile 传；换 LoRA 不必重启
  if (e.textQuant && e.textQuant !== "auto") serveCmd.push("--quant", "text=" + e.textQuant);
  serveCmd.push("--spark", e.spark === "off" ? "off" : "on");
  // 能力探测：这份 tela 不支持采样预览时强制 off，避免启动报错；支持且用户没关时才开
  const caps = detectCaps(str(e.exe) || DEFAULTS.engine.exe);
  serveCmd.push("--preview", caps.preview && e.preview !== "off" ? "on" : "off");
  if (e.preloadCodecs === "on" || e.preloadCodecs === "off") serveCmd.push("--preload-codecs", e.preloadCodecs);
  // 自动显存预算：22GB 卡留 1.5GB、256MB 取整（约 21000mb），避免占满触发 Windows 共享内存
  const vram = vramFlag(e.vramBudget, e.gpuIndex);
  if (vram) serveCmd.push("--vram-budget", vram);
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

  // tela 要求宽高均为 32 的正整数倍（如 1280x720 的 720 不是 32 倍数会报
  // "the output size ... is not a positive multiple of 32"）；用户选任意尺寸时自动向下对齐到 32 的倍数
  const rawSize = str(r.size) || DEFAULTS.request.size;
  const align32 = (n) => Math.max(32, Math.floor((Number(n) || 0) / 32) * 32);
  const size = (() => {
    const m = /^(\d+)\s*[xX×]\s*(\d+)$/.exec(rawSize);
    if (!m) return rawSize;
    const w = align32(m[1]), h = align32(m[2]);
    return w + "x" + h;
  })();

  let request = {
    prompt,
    size,
    frames: Number(r.frames) || DEFAULTS.request.frames,
    audio: str(r.audio) || "generate",
    sampler: str(r.sampler) || "euler",
    cfg: r.cfg == null || r.cfg === "" ? 1 : Number(r.cfg),
    steps: r.steps == null || r.steps === "" ? 8 : Math.round(Number(r.steps)),
    seed: r.seed == null || r.seed === "" ? -1 : Math.round(Number(r.seed)),
    options,
    crf: Number(r.crf ?? e.crf ?? 12)
  };
  if (r.firstFrame) request.first_frame = r.firstFrame;
  if (r.lastFrame) request.last_frame = r.lastFrame;
  if (r.windowFrames || r.window_frames) request.window_frames = Number(r.windowFrames || r.window_frames);
  if (r.windowOverlap || r.window_overlap) request.window_overlap = Number(r.windowOverlap || r.window_overlap);
  // 组合规则（照搬 server.py:3430）：分窗口 CFG→1、CFG<=1 去 guidance/slg、
  // forced 无参考→generate、有裁剪意图 crf=0
  request = fitComboRules(request, input);

  const loraSpecs = formatLoraSpecs(p.loras);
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
  // tela render CLI 只认专用参数，不接受 --option k=v（实测报 unknown option 'option'）
  for (const o of options) {
    if (o.startsWith("knots=")) renderCmd.push("--knots", o.slice(6));
    else if (o.startsWith("shift=")) renderCmd.push("--shift", o.slice(6));
    else if (o.startsWith("guidance=")) renderCmd.push("--guidance", o.slice(9));
    else if (o.startsWith("slg=")) renderCmd.push("--slg", o.slice(4));
  }
  renderCmd.push("--sampler", request.sampler, "--cfg", String(request.cfg), "--steps", String(request.steps));
  renderCmd.push("--audio", request.audio, "--prompt", request.prompt, "--size", request.size,
    "--frames", String(request.frames), "--seed", String(request.seed), "--crf", String(request.crf));
  if (request.first_frame) renderCmd.push("--first-frame", request.first_frame);
  if (request.last_frame) renderCmd.push("--last-frame", request.last_frame);
  if (str(e.gpuIndex)) renderCmd.push("--gpu-limit", str(e.gpuIndex));

  const env = {
    TELA_MODELS: str(e.modelsDir) || MODELS,
    TELA_VRAM_BUDGET: vram,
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
/* 与已验证成功的小肥猴 H3-tela Studio 同构：tela serve 常驻 + HTTP /v1/videos 生成，
 * 不再用 tela render 命令行（0.5.25 版的 --option/--shift 等参数与旧命令行组装不兼容）。 */
function httpJson(port, method, path, body = null, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const data = body === null ? null : JSON.stringify(body);
    const req = http.request({ hostname: "127.0.0.1", port, method, path, timeout,
      headers: data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {} }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks);
        try { resolve({ status: res.statusCode, json: raw.length ? JSON.parse(raw.toString("utf8")) : {} }); }
        catch { resolve({ status: res.statusCode, json: { raw: raw.toString("utf8").slice(0, 400) } }); }
      });
    });
    req.on("timeout", () => req.destroy(new Error("tela HTTP 超时")));
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}
function httpDownload(port, path, outPath, timeout = 180000) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path, timeout }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); return httpDownload(port, res.headers.location, outPath, timeout).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error("下载成片失败 HTTP " + res.statusCode)); }
      const tmp = outPath + ".part";
      const f = createWriteStream(tmp);
      res.pipe(f);
      f.on("finish", () => f.close(() => rename(tmp, outPath).then(resolve, reject)));
      f.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("下载成片超时")));
    req.on("error", reject);
  });
}
function pickFreePort(preferred = 8765) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once("error", () => pickFreePort(preferred + 1).then(resolve, reject));
    srv.listen(preferred, "127.0.0.1", () => { const p = srv.address().port; srv.close(() => resolve(p)); });
  });
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function runRender(input = {}, onProgress = null, signal = null, hooks = null) {
  const plan = buildPlan(input);
  if (plan.missing.length) throw new Error("缺少必需模型：" + plan.missing.join("；"));
  const exe = str(plan.engine.exe) || DEFAULTS.engine.exe;
  const out = str(input.outputPath) || join(plan.engine.cacheDir || process.env.TEMP || ".", "tela-director-" + Date.now() + ".mp4");
  await mkdir(dirname(out), { recursive: true });
  const t0 = Date.now();
  let port = Number(plan.engine.port) || 8765;
  let child = null, serveLog = "", reused = false;
  // 若已有就绪的 tela serve（小肥猴工作台或上次生成），直接复用，避免双份模型占显存
  try {
    const h = await httpJson(port, "GET", "/health", null, 2000);
    if (h.json && h.json.ready) reused = true;
  } catch { }
  if (!reused) {
    port = await pickFreePort(port);
    const serveCmd = plan.serveCmd.slice(0, -2).concat(["--listen", "127.0.0.1:" + port]);
    const env = Object.assign({}, process.env, plan.env, {
      NO_COLOR: "1", COMFYUI_MODELS: str(plan.engine.modelsDir) || MODELS,
      TELA_MODELS: str(plan.engine.modelsDir) || MODELS,
    });
    plan.serveCmd = serveCmd;
    child = spawn(exe, serveCmd.slice(1), {
      cwd: dirname(exe), env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], signal: signal || undefined
    });
    hooks?.onContext?.({ port, serveCmd, child });
    const eat = (c) => { const s = c.toString(); serveLog = (serveLog + s).slice(-8000); onProgress?.(s); };
    child.stdout.on("data", eat); child.stderr.on("data", eat);
    let exited = false;
    child.on("exit", (code) => { exited = true; });
    const waitReady = Date.now() + 300000;
    while (Date.now() < waitReady) {
      if (signal?.aborted) throw new Error("已取消生成");
      if (exited) throw new Error("tela serve 启动失败：" + serveLog.slice(-600));
      try {
        const h = await httpJson(port, "GET", "/health", null, 3000);
        if (h.json && h.json.ready) break;
      } catch { }
      await sleep(1000);
    }
    if (Date.now() >= waitReady) throw new Error("等待 tela 就绪超时：" + serveLog.slice(-500));
  }
  try {
    const submitAndWait = async (body) => {
      onProgress?.("[tela] 已提交 /v1/videos 生成请求\n");
      const created = await httpJson(port, "POST", "/v1/videos", body, 60000);
      const vid = created.json && created.json.id;
      if (!vid) throw new Error("提交生成失败：" + JSON.stringify(created.json).slice(0, 500));
      hooks?.onContext?.({ port, telaId: vid });
      hooks?.onStage?.("编码", 5);
      let st = null, lastPct = -1;
      const deadline = Date.now() + 1800000;
      while (Date.now() < deadline) {
        if (signal?.aborted) throw new Error("已取消生成");
        await sleep(1000);
        st = (await httpJson(port, "GET", "/v1/videos/" + encodeURIComponent(vid), null, 15000)).json;
        const pct = st && st.progress;
        if (typeof pct === "number" && pct !== lastPct) {
          lastPct = pct;
          onProgress?.(`[tela] 进度 ${pct}%\n`);
          hooks?.onProgress?.(pct);
        }
        if (st && st.status === "completed") break;
        if (st && (st.status === "failed" || st.error)) throw new Error("tela 生成失败：" + JSON.stringify(st.error || st).slice(0, 600));
      }
      if (signal?.aborted) throw new Error("已取消生成");
      if (!st || st.status !== "completed") throw new Error("tela 生成超时");
      hooks?.onStage?.("解码", 95);
      await httpDownload(port, "/v1/videos/" + encodeURIComponent(vid) + "/content", out);
      try { await httpJson(port, "DELETE", "/v1/videos/" + encodeURIComponent(vid), null, 10000); } catch { }
      return {
        ok: true, code: 0, cmd: plan.serveCmd, plan, out, stdout: serveLog, stderr: "",
        telaId: vid,
        wallMs: Date.now() - t0, frames: st.frames, width: st.width, height: st.height,
        tela: st.tela || null, reusedServe: reused
      };
    };
    let body = Object.assign({}, plan.request);
    delete body.out; delete body.file; delete body.rel; delete body.url;
    // 失败降级（照搬 server.py:3456-3472）：提速项/显卡编码不兼容 → 去掉重试一次；
    // 仍失败且带首帧 → 去掉首帧再试一次
    try {
      return await submitAndWait(body);
    } catch (e) {
      if (signal?.aborted) throw e;
      const msg = String(e && e.message || e);
      const sp = (body.options || []).filter(o => /^(spectral|step-cache)=/i.test(o));
      if ((sp.length || body.video_codec || body.video_preset) && /spectral|step.cache|liteca|nvenc|video_codec|video_preset/i.test(msg)) {
        onProgress?.("[tela] 提速选项这次用不了，去掉后重试一次\n");
        body = Object.assign({}, body, { options: (body.options || []).filter(o => !/^(spectral|step-cache)=/i.test(o)) });
        delete body.video_codec; delete body.video_preset;
        try { return await submitAndWait(body); } catch (e2) {
          if (signal?.aborted || !body.first_frame) throw e2;
          onProgress?.("[tela] 带首帧生成失败，去掉首帧后重试一次\n");
          const body2 = Object.assign({}, body); delete body2.first_frame;
          return await submitAndWait(body2);
        }
      }
      if (body.first_frame) {
        onProgress?.("[tela] 带首帧生成失败，去掉首帧后重试一次\n");
        const body2 = Object.assign({}, body); delete body2.first_frame;
        return await submitAndWait(body2);
      }
      throw e;
    }
  } finally {
    // 自己拉起的 serve 用完后结束，避免占用显存；复用工作台的则不动
    if (child && !child.killed) { try { child.kill(); } catch { } }
  }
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
  /* AI 生成实际引用的参考素材（首尾帧图 / 驱动音频 / 多参参考图 / 视频转视频原视频），
     与「是否加到时间轴」无关；媒体架「引用」页按此字段展示。 */
  if (Array.isArray(input.references)) meta.references = input.references;
  if (result && result.wallMs) meta.wallMs = result.wallMs;
  const sidePath = join(dirname(videoPath), basename(videoPath, extname(videoPath)) + ".json");
  await mkdir(dirname(sidePath), { recursive: true });
  await writeFile(sidePath, JSON.stringify(meta, null, 2), "utf8");
  return { sidePath, meta };
}
