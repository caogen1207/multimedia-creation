/* lib/tela-director-fs.js — 「浏览…」列目录后端（W2a 参数面板引擎/模型/Lora 选文件）
 * 独立文件：不动 tela-director-backend / tela-store / media 等在途文件；由 lib/index.js 的 exact 路由调用。
 * 只读列目录（不写盘）：仅接受绝对路径（盘符根或更深），返回 { ok, path, parent, entries:[{name,isDir,size}] }。
 * 安全：拒绝相对路径/UNC/含 \0 与 .. 段的路径；只列不读内容。 */
import { readdir, stat } from "node:fs/promises";
import { resolve, dirname, parse } from "node:path";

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
