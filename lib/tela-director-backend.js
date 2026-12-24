/* tela-director-backend.js — 导演台（Tela-H3-Director）本地后端路由逻辑
 * M1：只读素材目录扫描 + 只读媒体流（Range 支持）；由 lib/index.js 挂载到
 *      `${API}/tela-director/__materials` 与 `${API}/tela-director/__media/<相对路径>`，
 *      同一份逻辑也被 scripts/tela-director-test-server.mjs 复用（本机测试服务器）。
 * 约定：素材目录绝不写；只允许读取 root 内的白名单媒体扩展名（防 .. 路径穿越/符号链接出界）。
 */
import { readFile, readdir, stat, realpath, writeFile, rename, mkdir, unlink } from "node:fs/promises";
import { existsSync, createReadStream } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { homedir } from "node:os";

const execFileP = promisify(execFile);

export const MATERIAL_FOLDERS = [
  { dir: "图片", code: "img", kind: "img", subtype: "image", exts: [".png", ".jpg", ".jpeg", ".webp", ".gif"] },
  { dir: "视频", code: "vid", kind: "vid", subtype: "video", exts: [".mp4", ".webm", ".mov", ".m4v"] },
  { dir: "音乐", code: "mus", kind: "aud", subtype: "music", exts: [".flac", ".wav", ".mp3", ".m4a", ".ogg"] },
  { dir: "语音", code: "voi", kind: "aud", subtype: "voice", exts: [".mp3", ".wav", ".m4a", ".ogg"] },
];

export const MEDIA_MIME = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
  ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg", ".flac": "audio/flac",
};

/* ================= 媒体架批次A：插件统一产出库（gen 根） =================
 * H3/tela 成片统一落在 gallery（DSH 数据目录 attachments/videos/h3）——媒体架「全部」视图的
 * 插件输出路径就是这个库：平铺扫描，同名 .json sidecar 定类型/标题/时长/生成时间；
 * 无 JSON 的按扩展名推导（音频再按命名启发式分 音乐/语音，规则见 inferKind，写入 changelog）。
 * env TELA_GEN_DIR 覆盖；显式传 null 关闭。 */
export const GEN_ALIAS = "gen";

export function defaultGenDir() {
  const envDir = process.env.TELA_GEN_DIR;
  if (envDir) return resolve(envDir);
  const dataHome = process.env.DSH_HOME || join(homedir(), ".dsh");
  return join(dataHome, "attachments", "videos", "h3");
}

const GEN_EXTS = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm", ".mov", ".m4v", ".mp3", ".wav", ".m4a", ".ogg", ".flac"];
const KNOWN_SUB = { img: ["image", "character", "scene", "prop", "composition"], vid: ["video", "character", "scene", "prop", "composition"], aud: ["music", "voice"] };

/** 类型推导：JSON sidecar 的 kind/subtype 字段优先；缺 sidecar/字段时按扩展名推导。
 *  音频启发式：文件名/标题/sidecar 文本含 语音合成线索(voice|tts|speech|narrat|dub|朗读|旁白|配音|语音) → voice，否则 music。 */
export function inferKind(file, meta) {
  const ext = extname(file).toLowerCase();
  const kindMeta = meta && typeof meta.kind === "string" ? meta.kind : "";
  const subMeta = meta && typeof meta.subtype === "string" ? meta.subtype : "";
  const byExt = [".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext) ? "img"
    : [".mp4", ".webm", ".mov", ".m4v"].includes(ext) ? "vid"
    : [".mp3", ".wav", ".m4a", ".ogg", ".flac"].includes(ext) ? "aud" : "";
  // 媒体类型字段（video/image/audio，用户定的 sidecar 规格）优先于扩展名
  const mediaType = meta && typeof meta.mediaType === "string" ? meta.mediaType.toLowerCase() : "";
  const mediaKind = mediaType === "video" ? "vid" : mediaType === "image" ? "img" : mediaType === "audio" ? "aud" : "";
  const kind = ["img", "vid", "aud"].includes(kindMeta) ? kindMeta
    : ["img", "vid", "aud"].includes(mediaKind) ? mediaKind : byExt;
  if (!kind) return null;
  const shotType = meta && typeof meta.shotType === "string" ? meta.shotType.toLowerCase() : "";
  if (KNOWN_SUB[kind].includes(subMeta)) return { kind, subtype: subMeta };
  if (KNOWN_SUB[kind].includes(shotType)) return { kind, subtype: shotType }; // 分镜类型（角色/场景/道具/构图）落 subtype
  if (kind === "aud") {
    const hint = /voice|tts|speech|narrat|dub|朗读|旁白|配音|语音/i.test(file + " " + String((meta && (meta.title || meta.voiceText)) || ""));
    return { kind, subtype: hint ? "voice" : "music" };
  }
  return { kind, subtype: kind === "img" ? "image" : "video" };
}

export function findFfprobe() {
  const env = process.env.FFPROBE_PATH;
  if (env && existsSync(env)) return env;
  for (const p of [
    "D:/AI/ffmpeg/ffmpeg-master-latest-win64-gpl-shared/bin/ffprobe.exe",
    "D:/AI/ffmpeg/bin/ffprobe.exe",
  ]) if (existsSync(p)) return p;
  return "ffprobe"; // 依赖 PATH；失败则 dur=null，由前端 <video>/<audio> metadata 兜底
}

async function probeDuration(ffprobe, file) {
  try {
    const { stdout } = await execFileP(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { timeout: 10000, windowsHide: true });
    const n = parseFloat(String(stdout).trim().split(/\s+/).pop());
    return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : null;
  } catch { return null; }
}

function readableFromStamp(base, prefix) {
  const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(base);
  if (!m) return null;
  return prefix + "·" + m[4] + ":" + m[5] + ":" + m[6];
}
function displayName(folder, base, meta) {
  const t = meta && typeof meta.title === "string" ? meta.title.trim() : "";
  if (folder.kind === "img") {
    const stamp = readableFromStamp(base, "图片");
    if (!stamp) return base; // 中文标题文件名（如「人像·温室植物学家」）直接使用
    return stamp; // 时间戳命名的图：用「图片·HH:MM:SS」——json.title 可能为空/未命名/与画面不符，不能拿来做显示名
  }
  if (t && t !== "未命名") return t;
  const prefix = folder.subtype === "video" ? "视频" : folder.subtype === "music" ? "音乐" : "语音";
  return readableFromStamp(base, prefix) || (prefix + "·" + base);
}
function nonEmpty(v) { return v != null && String(v).trim() !== ""; }
function summarize(folder, meta) {
  if (!meta || typeof meta !== "object") return {};
  const pick = (keys) => { const o = {}; for (const k of keys) if (nonEmpty(meta[k])) o[k] = meta[k]; return o; };
  if (folder.kind === "img") return pick(["imgPrompt", "imgNeg", "imgW", "imgH", "imgSteps", "imgCfg", "imgSeed", "imgSched", "imgFormat", "generatedAt", "title"]);
  if (folder.kind === "vid") return pick(["vidPrompt", "vidPromptFree", "durRange", "vidRes", "vidSteps", "vidSeed", "vidSampler", "vidCfg", "segN", "generatedAt", "title"]);
  if (folder.subtype === "music") return pick(["musStyle", "musLyrics", "musDur", "musSeed", "generatedAt", "title"]);
  return pick(["voiceText", "voiceVoice", "voiceRate", "generatedAt", "title"]);
}

/**
 * 只读扫描真实素材目录。
 * @param {string} root  D:/资料/AI素材
 * @param {{durations?: Record<string, number|null>, ffprobe?: string | null, generatedAt?: string}} opts
 */
export async function scanTelaMaterials(root, opts = {}) {
  const rootAbs = resolve(String(root || "D:/资料/AI素材"));
  const durations = opts.durations || {};
  const ffprobe = opts.ffprobe === null ? null : (opts.ffprobe || findFfprobe());
  const items = [];
  const counts = { img: 0, vid: 0, aud: 0 };
  let genCount = 0;
  for (const folder of MATERIAL_FOLDERS) {
    let names;
    try { names = await readdir(join(rootAbs, folder.dir), { withFileTypes: true }); } catch { continue; }
    const files = names.filter((d) => d.isFile() && folder.exts.includes(extname(d.name).toLowerCase()))
      .map((d) => d.name).sort((a, b) => a.localeCompare(b, "zh-Hans-CN", { numeric: true }));
    for (const file of files) {
      const ext = extname(file).toLowerCase();
      const base = basename(file, ext);
      const rel = folder.dir + "/" + file;
      const abs = join(rootAbs, folder.dir, file);
      let meta = null;
      try { meta = JSON.parse(await readFile(join(rootAbs, folder.dir, base + ".json"), "utf8")); } catch { }
      let size = 0; let mtimeIso = null;
      try { const stt = await stat(abs); size = stt.size; mtimeIso = stt.mtime.toISOString(); } catch { continue; }
      let dur = null;
      if (folder.kind !== "img") {
        if (Number.isFinite(durations[rel])) dur = durations[rel];
        else if (ffprobe) dur = await probeDuration(ffprobe, abs);
        if (dur == null && meta) {
          const guess = parseFloat(meta.durRange || meta.musDur);
          if (Number.isFinite(guess) && guess > 0) dur = guess; // 仅作兜底，明确不是 ffprobe 实测
        }
      }
      const prompt = folder.kind === "img" ? (meta?.imgPrompt || "") : folder.kind === "vid" ? (meta?.vidPrompt || meta?.vidPromptFree || "")
        : folder.subtype === "music" ? (meta?.musStyle || meta?.musLyrics || "") : (meta?.voiceText || "");
      const seedVal = folder.kind === "img" ? meta?.imgSeed : folder.kind === "vid" ? meta?.vidSeed : folder.subtype === "music" ? meta?.musSeed : null;
      const item = {
        id: "tela-" + folder.code + "-" + base,
        kind: folder.kind, subtype: folder.subtype, folder: folder.dir,
        name: displayName(folder, base, meta),
        rel, file, size, mtime: mtimeIso,
        dir: folder.dir, mime: MEDIA_MIME[ext] || "application/octet-stream",
        title: meta?.title || null, prompt,
        generatedAt: meta?.generatedAt || null, seed: nonEmpty(seedVal) ? String(seedVal) : null,
        params: summarize(folder, meta),
      };
      if (folder.kind === "img") {
        const w = parseInt(meta?.imgW, 10), h = parseInt(meta?.imgH, 10);
        if (Number.isFinite(w) && w > 0) item.w = w;
        if (Number.isFinite(h) && h > 0) item.h = h;
      } else if (dur != null) item.dur = dur;
      counts[folder.kind]++;
      items.push(item);
    }
  }
  /* gen 根平铺扫描（插件产出库）：见文件头批次A说明 */
  const genRoot = opts.extraOutDir === undefined ? defaultGenDir() : (opts.extraOutDir ? resolve(String(opts.extraOutDir)) : null);
  if (genRoot) {
    let names;
    try { names = await readdir(genRoot, { withFileTypes: true }); } catch { names = []; }
    const genFiles = names.filter((d) => d.isFile() && GEN_EXTS.includes(extname(d.name).toLowerCase()))
      .map((d) => d.name).sort((a, b) => a.localeCompare(b, "zh-Hans-CN", { numeric: true }));
    for (const file of genFiles) {
      const ext = extname(file).toLowerCase();
      const base = basename(file, ext);
      const abs = join(genRoot, file);
      let meta = null;
      try { meta = JSON.parse(await readFile(join(genRoot, base + ".json"), "utf8")); } catch { }
      const guess = inferKind(file, meta);
      if (!guess) continue;
      let stInfo;
      try { stInfo = await stat(abs); } catch { continue; }
      if (!stInfo.isFile()) continue;
      const rel = GEN_ALIAS + "/" + file;
      let dur = null;
      if (guess.kind !== "img") {
        if (Number.isFinite(durations[rel])) dur = durations[rel];
        else if (ffprobe) dur = await probeDuration(ffprobe, abs);
        if (dur == null && meta) {
          const durGuess = parseFloat(meta.dur ?? meta.durRange ?? meta.musDur);
          if (Number.isFinite(durGuess) && durGuess > 0) dur = durGuess;
        }
      }
      const prompt = String((meta && (meta.prompt || meta.imgPrompt || meta.vidPrompt || meta.vidPromptFree || meta.musStyle || meta.voiceText)) || "");
      const seedVal = meta && (meta.seed ?? meta.imgSeed ?? meta.vidSeed ?? meta.musSeed);
      const item = {
        id: "tela-gen-" + base,
        kind: guess.kind, subtype: guess.subtype, folder: GEN_ALIAS,
        name: (meta && nonEmpty(meta.title)) ? String(meta.title).trim() : (meta && nonEmpty(meta.prompt)) ? String(meta.prompt).trim().slice(0, 24) : file,
        rel, file, size: stInfo.size,
        dir: GEN_ALIAS, mime: MEDIA_MIME[ext] || "application/octet-stream",
        title: (meta && nonEmpty(meta.title)) ? String(meta.title).trim() : null,
        prompt,
        generatedAt: (meta && nonEmpty(meta.generatedAt)) ? String(meta.generatedAt) : (meta && nonEmpty(meta.createdAt)) ? String(meta.createdAt) : null,
        seed: nonEmpty(seedVal) ? String(seedVal) : null,
        params: summarize(guess, meta),
        genRoot: genRoot.replace(/\\/g, "/"), rootKey: GEN_ALIAS,
        mtime: stInfo.mtime.toISOString(),
      };
      if (guess.kind === "img") {
        const w = parseInt(meta?.imgW, 10), h = parseInt(meta?.imgH, 10);
        if (Number.isFinite(w) && w > 0) item.w = w;
        if (Number.isFinite(h) && h > 0) item.h = h;
      } else if (dur != null) item.dur = dur;
      counts[guess.kind]++;
      genCount++;
      items.push(item);
    }
  }
  // 同名去重：同一类里显示名撞名时，用源文件时间（或短文件名）括注，避免用户面对多个一模一样的卡片名
  const byName = new Map();
  for (const it of items) {
    const key = it.kind + "|" + it.name;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(it);
  }
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    for (const it of list) {
      const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(basename(it.file, extname(it.file)));
      it.name = it.name + (m ? "（" + m[4] + ":" + m[5] + ":" + m[6] + "）" : "（" + basename(it.file, extname(it.file)) + "）");
    }
  }
  // 固定顺序：图 → 视频 → 音乐 → 语音（与素材架展示一致）；组内已按文件名排序
  return {
    schema: 1, generatedAt: opts.generatedAt || new Date().toISOString(),
    materialRoot: rootAbs.replace(/\\/g, "/"),
    counts: { total: items.length, img: counts.img, vid: counts.vid, aud: counts.aud, music: items.filter((x) => x.subtype === "music").length, voice: items.filter((x) => x.subtype === "voice").length, out: genCount },
    items,
  };
}

/* ---------- 路径安全 ---------- */
function normalizeSub(sub) {
  return String(sub || "").replace(/\\/g, "/").replace(/^\/+/, "");
}
function safeMaterialPath(rootAbs, rel) {
  const norm = normalizeSub(rel);
  if (!norm) return null;
  const parts = norm.split("/");
  if (parts.some((p) => !p || p === "." || p === "..")) return null;
  const abs = resolve(rootAbs, ...parts);
  const r = relative(rootAbs, abs);
  if (!r || r.startsWith("..") || isAbsolute(r)) return null;
  return abs;
}

async function serveMedia(req, res, rootAbs, rel) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }); res.end("method not allowed"); return true; }
  const abs = safeMaterialPath(rootAbs, rel);
  if (!abs) { res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }); res.end("forbidden"); return true; }
  const ext = extname(abs).toLowerCase();
  const mime = MEDIA_MIME[ext];
  if (!mime) { res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }); res.end("unsupported media type"); return true; }
  let st, realAbs, realRoot;
  try {
    realAbs = await realpath(abs); realRoot = await realpath(rootAbs);
    const rr = relative(realRoot, realAbs);
    if (!rr || rr.startsWith("..") || isAbsolute(rr)) { res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }); res.end("forbidden"); return true; }
    st = await stat(realAbs);
    if (!st.isFile()) throw new Error("not a file");
  } catch { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); res.end("not found"); return true; }
  const size = st.size;
  const headers = {
    "content-type": mime, "accept-ranges": "bytes", "cache-control": "private, max-age=60",
    "content-disposition": "inline",
  };
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (!m) { res.writeHead(416, { "content-range": "bytes */" + size }); res.end(); return true; }
    let start, end;
    if (m[1] === "") { // 后缀范围 bytes=-N
      const suffix = parseInt(m[2], 10);
      if (!Number.isFinite(suffix) || suffix <= 0) { res.writeHead(416, { "content-range": "bytes */" + size }); res.end(); return true; }
      start = Math.max(0, size - suffix); end = size - 1;
    } else {
      start = parseInt(m[1], 10); end = m[2] === "" ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
      res.writeHead(416, { "content-range": "bytes */" + size }); res.end(); return true;
    }
    res.writeHead(206, Object.assign(headers, { "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 }));
    if (req.method === "HEAD") { res.end(); return true; }
    const stream = createReadStream(realAbs, { start, end });
    stream.on("error", () => { try { res.destroy(); } catch { } });
    stream.pipe(res);
    return true;
  }
  res.writeHead(200, Object.assign(headers, { "content-length": size }));
  if (req.method === "HEAD") { res.end(); return true; }
  const stream = createReadStream(realAbs);
  stream.on("error", () => { try { res.destroy(); } catch { } });
  stream.pipe(res);
  return true;
}

/**
 * 创建导演台后端处理器（挂到 ${API}/tela-director 前缀下）。
 * handle(req,res,sub) 返回 true 表示已处理；false 则交回静态文件服务。
 */
export function createTelaDirectorBackend(opts = {}) {
  const uiRoot = resolve(String(opts.uiRoot || "ui/tela-director"));
  const materialsRoot = resolve(String(opts.materialsRoot || process.env.TELA_MATERIALS_ROOT || "D:/资料/AI素材"));
  const stateFile = resolve(String(opts.stateFile || "config/tela-director-state.json"));
  const ffprobe = opts.ffprobe === undefined ? findFfprobe() : opts.ffprobe;
  const extraOutDir = opts.extraOutDir === undefined ? undefined : (opts.extraOutDir === null ? null : resolve(String(opts.extraOutDir)));
  const genDir = extraOutDir === undefined ? defaultGenDir() : extraOutDir;
  let durCache = null;
  async function loadDurCache() {
    if (durCache) return durCache;
    durCache = {};
    try {
      const m = JSON.parse(await readFile(join(uiRoot, "data", "materials.json"), "utf8"));
      for (const it of m.items || []) if (Number.isFinite(it.dur)) durCache[it.rel] = it.dur;
    } catch { }
    return durCache;
  }
  /* ---------- M2：参数配置持久化（GET/POST __state；同一 stateFile 原子写） ---------- */
  function sendJson(res, code, obj, extra) {
    const body = JSON.stringify(obj);
    res.writeHead(code, Object.assign({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(body) }, extra || {}));
    res.end(body);
  }
  function readBody(req, max = 8 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0; let done = false;
      req.on("data", (c) => {
        if (done) return;
        size += c.length;
        if (size > max) { done = true; const e = new Error("body too large"); e.status = 413; reject(e); try { req.destroy(); } catch { } return; }
        chunks.push(c);
      });
      req.on("end", () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
      req.on("error", (e) => { if (!done) { done = true; reject(e); } });
    });
  }
  async function handleState(req, res) {
    if (req.method === "GET" || req.method === "HEAD") {
      let txt;
      try { txt = await readFile(stateFile, "utf8"); }
      catch (e) {
        if (e && e.code === "ENOENT") { sendJson(res, 200, { ok: true, exists: false }); return true; }
        sendJson(res, 500, { ok: false, exists: false, error: "read failed", message: String(e?.message || e) }); return true;
      }
      try {
        const env = JSON.parse(txt);
        if (!env || typeof env !== "object" || env.schema !== 1 || !env.state || typeof env.state !== "object") throw new Error("invalid state schema");
        sendJson(res, 200, Object.assign({ ok: true, exists: true, file: stateFile }, env));
      } catch (e) {
        // 损坏的存档安全回退：不抛错、不崩；告诉前端 exists:false + corrupt，另存一份 .corrupt 以防误覆盖前可人工查看
        try { await rename(stateFile, stateFile + ".corrupt-" + Date.now()); } catch { }
        sendJson(res, 200, { ok: true, exists: false, corrupt: true, error: String(e?.message || e) });
      }
      return true;
    }
    if (req.method === "POST" || req.method === "PUT") {
      let raw;
      try { raw = await readBody(req); } catch (e) { sendJson(res, e.status || 400, { ok: false, error: "bad body", message: String(e?.message || e) }); return true; }
      let env;
      try { env = JSON.parse(raw.toString("utf8")); } catch { sendJson(res, 400, { ok: false, error: "invalid json" }); return true; }
      if (!env || typeof env !== "object" || env.schema !== 1 || !env.state || typeof env.state !== "object") { sendJson(res, 400, { ok: false, error: "invalid state envelope: need {schema:1, state:{...}}" }); return true; }
      const savedAt = new Date().toISOString();
      const record = { schema: 1, version: 1, savedAt, materialRoot: materialsRoot.replace(/\\/g, "/"), state: env.state };
      const text = JSON.stringify(record, null, 1) + "\n";
      try {
        await mkdir(dirname(stateFile), { recursive: true });
        const tmp = stateFile + "." + process.pid + "." + Date.now() + ".tmp"; // 同目录临时文件 → rename 原子替换
        await writeFile(tmp, text, "utf8");
        try { await rename(tmp, stateFile); }
        catch { try { await unlink(stateFile); } catch { } await rename(tmp, stateFile); }
        try { if (typeof opts.onStateSaved === "function") opts.onStateSaved(); } catch { }
        sendJson(res, 200, { ok: true, savedAt, bytes: Buffer.byteLength(text), file: stateFile });
      } catch (e) {
        sendJson(res, 500, { ok: false, error: "write failed", message: String(e?.message || e) });
      }
      return true;
    }
    res.writeHead(405, { "content-type": "application/json; charset=utf-8", allow: "GET, HEAD, POST" });
    res.end(JSON.stringify({ ok: false, error: "method not allowed" }));
    return true;
  }
  async function handle(req, res, rawSub) {
    const sub = normalizeSub(rawSub);
    if (sub === "__state") return handleState(req, res);
    if (sub === "__materials") {
      if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }); res.end("method not allowed"); return true; }
      try {
        const manifest = await scanTelaMaterials(materialsRoot, { durations: await loadDurCache(), ffprobe, extraOutDir });
        const body = JSON.stringify(manifest);
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(body) });
        res.end(req.method === "HEAD" ? undefined : body);
      } catch (e) {
        res.writeHead(500, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "scan failed", message: String(e?.message || e) }));
      }
      return true;
    }
    if (sub.startsWith("__media/")) {
      const rel = sub.slice("__media/".length);
      const first = rel.split("/")[0];
      // gen 根别名路由：__media/gen/<文件> → 产出库目录（同样受 realpath 白名单约束）
      if (first === GEN_ALIAS) { if (!genDir) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); res.end("gen dir off"); return true; } return serveMedia(req, res, genDir, rel.slice(GEN_ALIAS.length + 1)); }
      return serveMedia(req, res, materialsRoot, rel);
    }
    return false;
  }
  return { handle, uiRoot, materialsRoot, stateFile, genDir, loadDurCache, scan: () => scanTelaMaterials(materialsRoot, { durations: durCache || {}, ffprobe, extraOutDir }) };
}
