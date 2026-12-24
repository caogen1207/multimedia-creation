/* lib/tela-director-fs.js — 「浏览…」列目录后端（W2a 参数面板引擎/模型/Lora 选文件）
 * 独立文件：不动 tela-director-backend / tela-store / media 等在途文件；由 lib/index.js 的 exact 路由调用。
 * 只读列目录（不写盘）：仅接受绝对路径（盘符根或更深），返回 { ok, path, parent, entries:[{name,isDir,size}] }。
 * 安全：拒绝相对路径/UNC/含 \0 与 .. 段的路径；只列不读内容。 */
import { readdir, stat, realpath, unlink, lstat, open } from "node:fs/promises";
import { resolve, dirname, parse, join, extname, sep } from "node:path";
import { createReadStream } from "node:fs";
import { homedir } from "node:os";
import { resolveSource } from "./tela-director-peaks.js";

/* 列出本机可用磁盘根目录 + 用户主目录，供前端「选择文件夹」窗口作为起点 */
export async function listDrives(){
	const drives = [];
	for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
		const root = letter + ":\\";
		try { const st = await stat(root); if (st.isDirectory()) drives.push({ name: letter + ":", path: root }); } catch { }
	}
	let home = "";
	try { home = homedir(); } catch { }
	return { ok: true, drives, home };
}

function checkPath(p) {
	if (typeof p !== "string" || !p.trim()) throw new Error("path 不能为空");
	if (p.includes("\u0000")) throw new Error("非法路径");
	const norm = p.replace(/\//g, "\\");
	if (!/^[a-zA-Z]:\\/.test(norm)) throw new Error("只接受绝对路径（如 D:\\）");
	if (/(^|\\)\.\.(\\|$)/.test(norm)) throw new Error("路径含 .. 段");
	return norm;
}

export async function listDir(rawPath) {
	const norm = checkPath(rawPath);
	const st = await stat(norm).catch(() => null);
	if (!st || !st.isDirectory()) throw new Error("目录不存在：" + norm);
	const names = await readdir(norm, { withFileTypes: true });
	const entries = [];
	for (const d of names.slice(0, 800)) {
		let size = 0;
		try { size = d.isFile() ? (await stat(resolve(norm, d.name))).size : 0; } catch { }
		entries.push({ name: d.name, isDir: d.isDirectory(), size });
	}
	entries.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));
	const parsed = parse(norm);
	const parent = norm.length > 3 && norm !== parsed.root ? dirname(norm) : parsed.root;
	return { ok: true, path: norm, parent, entries };
}

/* 素材「本地删除」：按用户要求不设目录白名单，解析出的本地文件直接删除（含同名 .json 侧车）；
   仅做最基本的防呆：目标是存在的文件（不是目录/链接）。 */
export async function deleteAsset({ source, materialsRoot, genDir }){
	const fp = resolveSource(source, { materialsRoot, genDir });
	if (!fp) throw new Error("无法解析素材本地路径");
	const rp = await realpath(fp).catch(() => null);
	if (!rp) throw new Error("本地文件不存在，可能已删除：" + fp);
	const st = await lstat(rp);
	if (!st.isFile()) throw new Error("只能删除文件，不能删除目录或链接");
	const deleted = [rp];
	await unlink(rp);
	// 同名 .json 侧车一并删除（生成视频/图片的元数据）
	const side = join(dirname(rp), parse(rp).name + ".json");
	if (extname(rp).toLowerCase() !== ".json" && await stat(side).then(s => s.isFile(), () => false)) {
		await unlink(side).catch(() => {});
		deleted.push(side);
	}
	return { ok: true, deleted };
}

const MEDIA_EXT = new Set([".png",".jpg",".jpeg",".webp",".gif",".bmp",".avif",
	".mp4",".mov",".mkv",".avi",".webm",".m4v",".flv",".wmv",
	".mp3",".wav",".flac",".m4a",".aac",".ogg",".opus",".wma"]);
const MIME = { ".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".gif":"image/gif",".bmp":"image/bmp",
	".mp4":"video/mp4",".mov":"video/quicktime",".mkv":"video/x-matroska",".avi":"video/x-msvideo",".webm":"video/webm",".m4v":"video/mp4",
	".mp3":"audio/mpeg",".wav":"audio/wav",".flac":"audio/flac",".m4a":"audio/mp4",".aac":"audio/aac",".ogg":"audio/ogg",".opus":"audio/ogg" };

/* 扫描任意本地文件夹下所有视频/音频/图片（含子文件夹），返回相对路径与分组信息 */
export async function scanFolder(dir){
	if (typeof dir !== "string" || !dir.trim()) throw new Error("文件夹路径不能为空");
	const rp = await realpath(dir).catch(() => null);
	if (!rp) throw new Error("文件夹不存在：" + dir);
	const st = await stat(rp).catch(() => null);
	if (!st || !st.isDirectory()) throw new Error("不是文件夹：" + rp);
	const files = [];
	async function walk(cur, rel){
		const entries = await readdir(cur, { withFileTypes: true }).catch(() => []);
		for (const e of entries){
			if (e.name.startsWith(".")) continue;
			const full = join(cur, e.name), r = rel ? rel + "/" + e.name : e.name;
			if (e.isDirectory()) await walk(full, r);
			else if (e.isFile()){
				const ext = extname(e.name).toLowerCase();
				if (!MEDIA_EXT.has(ext)) continue;
				const kind = [".mp4",".mov",".mkv",".avi",".webm",".m4v",".flv",".wmv"].includes(ext) ? "vid"
					: [".mp3",".wav",".flac",".m4a",".aac",".ogg",".opus",".wma"].includes(ext) ? "aud" : "img";
				files.push({ rel: r, name: e.name, kind, ext, dir: rel || "", size: (await stat(full).catch(() => ({ size: 0 }))).size });
			}
		}
	}
	await walk(rp, "");
	files.sort((a, b) => a.rel.localeCompare(b.rel, "zh-CN"));
	return { ok: true, dir: rp, files, count: files.length };
}

/* 直接把任意本地媒体文件流式返回给前端（支持 Range 供视频拖动播放） */
export async function serveFile(req, res, fp){
	const rp = await realpath(fp).catch(() => null);
	if (!rp) { res.writeHead(404); res.end("not found"); return; }
	const st = await stat(rp).catch(() => null);
	if (!st || !st.isFile()) { res.writeHead(404); res.end("not a file"); return; }
	const type = MIME[extname(rp).toLowerCase()] || "application/octet-stream";
	const range = req.headers && req.headers.range;
	if (range){
		const m = /^bytes=(\d*)-(\d*)$/.exec(range);
		if (m){
			const start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
			if (start <= end && start < st.size){
				res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${st.size}`,
					"accept-ranges": "bytes", "content-length": end - start + 1 });
				createReadStream(rp, { start, end }).pipe(res);
				return;
			}
		}
	}
	res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": st.size });
	createReadStream(rp).pipe(res);
}
