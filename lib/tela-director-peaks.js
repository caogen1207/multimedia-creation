/* tela-director-peaks.js — 用 ffmpeg 解码真实音频/视频音轨，输出 N 点振幅峰值（0..1）
 * 供导演台时间轴：音频轨、带声视频片段、音频驱动占位符显示真实波形，不再画伪随机示意波。
 * 缓存键 = 真实路径 + size + mtimeMs + bins，避免重复解码。
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { stat } from "node:fs/promises";
import { defaultGenDir } from "./tela-director-backend.js";

export const DEFAULT_FFMPEG = "D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin\\ffmpeg.exe";
export const ffmpegOk = () => existsSync(DEFAULT_FFMPEG);

const cache = new Map();

/** file:/// URL → 本机绝对路径；也接受 Windows 绝对路径（/D:/... 或 D:\...） */
export function fileUrlToPath(input){
  let s = String(input || "").trim();
  if(!s) return "";
  if(s.startsWith("file:///")){
    try { s = decodeURIComponent(new URL(s).pathname).replace(/^\//, ""); } catch { return ""; }
  } else if(s.startsWith("/") && /^\/[A-Za-z]:\//.test(s)) s = s.slice(1);
  s = s.replace(/\//g, "\\");
  if(/^[A-Za-z]:\\/.test(s) && !s.includes("..")) return s;
  return "";
}

/** 解析前端传来的源：本机绝对路径 / file:/// / 插件 __media URL（含 tela-director/__media/gen/ 别名） */
export function resolveSource(input, opts = {}){
  const direct = fileUrlToPath(input);
  if(direct) return direct;
  let p = String(input || "");
  try { p = decodeURIComponent(new URL(p, "http://localhost").pathname); } catch { p = decodeURIComponent(p); }
  const m = /\/tela-director\/__media\/(.+)$/.exec(p) || /\/__media\/(.+)$/.exec(p);
  if(!m) return "";
  const rel = m[1].replace(/^\/+/, "");
  if(rel.split("/").some(x => x === "..")) return "";
  const root = opts.materialsRoot || process.env.TELA_MATERIALS_ROOT || "D:/资料/AI素材";
  const gd = opts.genDir || defaultGenDir();
  if(rel === "gen" || rel.startsWith("gen/")) return join(gd, rel.slice(4));
  return join(root, rel);
}

/** 用 ffmpeg 解码为单声道 8kHz f32le PCM，按 bins 求每桶最大绝对振幅 */
export function extractPeaks(filePath, bins = 96, ffmpeg = DEFAULT_FFMPEG){
  const n = Math.max(16, Math.min(512, Math.round(Number(bins) || 96)));
  const exe = existsSync(String(ffmpeg || "")) ? String(ffmpeg) : (existsSync(DEFAULT_FFMPEG) ? DEFAULT_FFMPEG : "");
  if(!exe || !filePath) return Promise.resolve({ ok: false, reason: !exe ? "ffmpeg 未找到" : "路径为空" });
  return stat(filePath).then(async st => {
    const key = filePath + "|" + st.size + "|" + Math.round(st.mtimeMs) + "|" + n;
    if(cache.has(key)) return { ok: true, peaks: cache.get(key), cached: true, size: st.size };
    const chunks = [];
    const args = ["-v", "error", "-nostdin", "-i", filePath, "-vn", "-ac", "1", "-ar", "8000", "-f", "f32le", "-"];
    await new Promise((resolve, reject) => {
      const p = spawn(exe, args, { windowsHide: true });
      let err = "";
      p.stdout.on("data", c => chunks.push(c));
      p.stderr.on("data", c => { err = (err + c.toString()).slice(-2000); });
      const timer = setTimeout(() => { try{ p.kill(); }catch{} reject(new Error("ffmpeg 解码超时")); }, 60000);
      p.on("error", e => { clearTimeout(timer); reject(e); });
      p.on("close", code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error("ffmpeg 退出码 " + code + "：" + err.slice(-300))); });
    });
    const buf = Buffer.concat(chunks);
    const samples = Math.floor(buf.length / 4);
    if(samples < 16) return { ok: false, reason: "无音轨或解码为空" }; // 无音轨视频：不画假波形
    const peaks = new Array(n).fill(0);
    const step = samples / n;
    let gmax = 0;
    for(let i = 0; i < n; i++){
      const a = Math.floor(i * step), b = Math.min(samples, Math.floor((i + 1) * step));
      let mx = 0;
      for(let j = a; j < b; j++){ const v = Math.abs(buf.readFloatLE(j * 4)); if(v > mx) mx = v; }
      peaks[i] = Math.round(Math.min(1, mx) * 1000) / 1000;
      if(mx > gmax) gmax = mx;
    }
    if(gmax < 1e-5) return { ok: false, reason: "音轨静音" };
    cache.set(key, peaks);
    if(cache.size > 256) cache.delete(cache.keys().next().value);
    return { ok: true, peaks, cached: false, size: st.size, max: Math.round(gmax * 1000) / 1000 };
  }).catch(e => ({ ok: false, reason: String(e?.message || e) }));
}
