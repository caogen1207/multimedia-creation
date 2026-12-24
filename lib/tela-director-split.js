/* tela-director-split.js — 分离视频音轨为独立 wav 文件（真分离，使用 ffmpeg） */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { resolveSource } from "./tela-director-peaks.js";

export const DEFAULT_FFMPEG = "D:/AI/ffmpeg/ffmpeg-master-latest-win64-gpl-shared/bin/ffmpeg.exe";

function outputAudioDir(){
  return join(homedir(), ".dsh", "attachments", "videos", "h3");
}
function safeStem(s){
  return String(s || "audio").replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^\.+/, "").slice(0, 80) || "audio";
}
export function splitAudio({ source, ffmpegPath, name, materialsRoot, genDir }){
  const exe = existsSync(String(ffmpegPath || "")) ? String(ffmpegPath) : (existsSync(DEFAULT_FFMPEG) ? DEFAULT_FFMPEG : "");
  if(!exe) return Promise.resolve({ ok: false, error: "ffmpeg 未找到，请在「AI生成 → 引擎 → ffmpeg 程序」里选好路径" });
  const fp = resolveSource(source, { materialsRoot, genDir });
  if(!fp || !existsSync(fp)) return Promise.resolve({ ok: false, error: "找不到视频源文件：" + String(source || "").slice(0, 120) });
  const dir = outputAudioDir();
  try { mkdirSync(dir, { recursive: true }); } catch(e){ return Promise.resolve({ ok: false, error: "无法创建音频输出目录：" + e.message }); }
  const stem = safeStem((name || basename(fp, extname(fp))) + "_分离音频");
  const out = join(dir, stem + ".wav");
  const args = ["-y", "-v", "error", "-nostdin", "-i", fp, "-vn", "-acodec", "pcm_s16le", "-ar", "44100", out];
  return new Promise(resolve => {
    const p = spawn(exe, args, { windowsHide: true });
    let err = "";
    p.stderr.on("data", c => { err = (err + c.toString()).slice(-1500); });
    const timer = setTimeout(() => { try{ p.kill(); }catch{} resolve({ ok: false, error: "ffmpeg 分离音频超时" }); }, 120000);
    p.on("error", e => { clearTimeout(timer); resolve({ ok: false, error: "ffmpeg 启动失败：" + e.message }); });
    p.on("close", code => {
      clearTimeout(timer);
      if(code !== 0 || !existsSync(out)) return resolve({ ok: false, error: "视频没有可分离的音轨或分离失败：" + err.slice(-300) });
      let dur = 0;
      try { const st = statSync(out); dur = Math.max(0, (st.size - 44) / (44100 * 2 * 2)); } catch {}
      resolve({ ok: true, out, file: basename(out), rel: "audio/" + basename(out), dur: Math.round(dur * 1000) / 1000 });
    });
  });
}
