#!/usr/bin/env node
/* tela-director-test-server.mjs — 本机测试 HTTP 服务器（复用 lib/tela-director-backend.js 的同一套接口逻辑）
 * 用法：node scripts/tela-director-test-server.mjs [端口，默认 8791]
 * 打开：http://127.0.0.1:<port>/api/qwen-studio/tela-director/index.html
 * 路由（与 DSH 插件线上一致）：/__materials 动态清单 · /__media/<相对路径> 媒体流(Range) · /__state 配置持久化(M2)
 * · /api/qwen-studio/tela-frame-export 静帧落盘 · /api/qwen-studio/tela-fs 只读列目录
 * 仅用于本机验收；不改真实素材目录，状态文件写到插件 config/tela-director-state.json（已在 .gitignore）。
 */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTelaDirectorBackend } from "../lib/tela-director-backend.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UI_ROOT = path.join(ROOT, "ui", "tela-director");
const MATERIALS_ROOT = process.env.TELA_MATERIALS_ROOT || "D:/资料/AI素材";
const STATE_FILE = path.join(ROOT, "config", "tela-director-state.json");
const PORT = Number(process.argv[2] || process.env.PORT || 8791);
const HOST = process.env.HOST || "127.0.0.1";
const PREFIX = "/api/qwen-studio/tela-director";
const backend = createTelaDirectorBackend({ uiRoot: UI_ROOT, materialsRoot: MATERIALS_ROOT, stateFile: STATE_FILE });
const MIME = {
  html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", woff2: "font/woff2", mp4: "video/mp4", wav: "audio/wav", mp3: "audio/mpeg",
};
function send(res, code, text, headers) { res.writeHead(code, Object.assign({ "content-type": "text/plain; charset=utf-8" }, headers || {})); res.end(text); }
function sendJson(res, code, value) { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(value)); }
async function readBody(req, limit) {
  let n = 0, parts = [];
  for await (const c of req) { n += c.length; if (n > limit) throw new Error("请求体过大"); parts.push(c); }
  return JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    if (u.pathname === "/api/qwen-studio/tela-frame-export" && req.method === "POST") {
      const frames = await import("../lib/tela-director-frames.js");
      return sendJson(res, 200, await frames.saveStillFrame(await readBody(req, 8388608)));
    }
    if (u.pathname === "/api/qwen-studio/tela-fs" && req.method === "POST") {
      const data = await readBody(req, 65536);
      if (!data || data.action !== "list") throw new Error("仅支持 action=list");
      const fsMod = await import("../lib/tela-director-fs.js");
      return sendJson(res, 200, await fsMod.listDir(data.path));
    }
    if (u.pathname === "/" || u.pathname === PREFIX || u.pathname === PREFIX + "/") {
      res.writeHead(302, { location: PREFIX + "/index.html" }); res.end(); return;
    }
    if (!u.pathname.startsWith(PREFIX + "/") && u.pathname !== PREFIX) { send(res, 404, "not found"); return; }
    let sub;
    try { sub = decodeURIComponent(u.pathname.slice(PREFIX.length)).replace(/\\/g, "/").replace(/^\/+/, ""); } catch { send(res, 400, "bad path"); return; }
    if (sub === "") sub = "index.html";
    if (sub.split("/").some((p) => p === ".." || p === ".")) { send(res, 403, "forbidden"); return; }
    if (await backend.handle(req, res, sub)) return;
    const abs = path.resolve(UI_ROOT, sub);
    const rel = path.relative(UI_ROOT, abs);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) { send(res, 403, "forbidden"); return; }
    let data;
    try { data = await readFile(abs); } catch { send(res, 404, "not found"); return; }
    const ext = sub.split(".").pop().toLowerCase();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream", "cache-control": "no-store", "content-length": data.length });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch (e) {
    if (!res.headersSent) send(res, 500, "server error: " + (e?.message || e)); else try { res.end(); } catch { }
  }
});
server.listen(PORT, HOST, () => {
  console.log(`[tela-test-server] http://${HOST}:${PORT}${PREFIX}/index.html`);
  console.log(`[tela-test-server] materials=${MATERIALS_ROOT} state=${STATE_FILE}`);
});
