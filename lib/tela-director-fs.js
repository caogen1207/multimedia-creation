/* lib/tela-director-fs.js — 「浏览…」列目录后端（W2a 参数面板引擎/模型/Lora 选文件）
 * 独立文件：不动 tela-director-backend / tela-store / media 等在途文件；由 lib/index.js 的 exact 路由调用。
 * 只读列目录（不写盘）：仅接受绝对路径（盘符根或更深），返回 { ok, path, parent, entries:[{name,isDir,size}] }。
 * 安全：拒绝相对路径/UNC/含 \0 与 .. 段的路径；只列不读内容。 */
import { readdir, stat, realpath, unlink, lstat } from "node:fs/promises";
import { resolve, dirname, parse, join, extname } from "node:path";
import { resolveSource } from "./tela-director-peaks.js";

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

/* 素材「本地删除」：只删位于素材根目录或产出库内的真实文件（含同名 .json 侧车），
   拒绝目录、符号链接与越界路径，防止误删系统或其它盘文件。 */
export async function deleteAsset({ source, materialsRoot, genDir }){
	const fp = resolveSource(source, { materialsRoot, genDir });
	if (!fp) throw new Error("无法解析素材本地路径");
	const roots = [materialsRoot, genDir].filter(Boolean).map(r => resolve(String(r)).toLowerCase());
	if (!roots.length) throw new Error("未配置素材根目录");
	const rp = await realpath(fp).catch(() => null);
	if (!rp) throw new Error("本地文件不存在，可能已删除：" + fp);
	const lower = rp.toLowerCase();
	if (!roots.some(root => lower.startsWith(root + "\\") || lower === root)) {
		throw new Error("只允许删除素材目录或产出库内的文件：" + rp);
	}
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
