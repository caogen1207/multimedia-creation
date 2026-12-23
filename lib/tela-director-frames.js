/* lib/tela-director-frames.js — 导出静帧画面（播放器 ≡ 菜单）后端落盘模块
 * 独立文件：不动 tela-director-backend / tela-store / media 等在途文件；由 lib/index.js 的 exact 路由调用。
 * 落盘位置：<素材库根>/静帧/<素材名>_第<帧号>帧.png；素材库根 = process.env.TELA_MATERIALS_ROOT || D:\资料\AI素材
 *   （与 scripts/scan-tela-materials.mjs 的默认根一致）。只新建文件、防路径穿越、原子写（临时文件+rename）。 */
import { mkdir, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";

const ILLEGAL = /[\\/:*?"<>|\u0000-\u001f]/g;

export function materialRoot() {
	return process.env.TELA_MATERIALS_ROOT || "D:\\资料\\AI素材";
}

export async function saveStillFrame({ name, frame, dataUrl } = {}) {
	if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/png;base64,")) {
		throw new Error("dataUrl 必须是 data:image/png;base64, 前缀的 PNG");
	}
	const base64 = dataUrl.slice("data:image/png;base64,".length);
	const buf = Buffer.from(base64, "base64");
	if (!buf.length) throw new Error("PNG 数据为空");
	if (buf.length > 32 * 1024 * 1024) throw new Error("PNG 数据过大（>32MB）");
	// 文件名消毒：去掉路径分隔符/非法字符/前导点，杜绝路径穿越；名字只保留纯文件名部分
	let safe = String(name == null || name === "" ? "画面" : name);
	safe = safe.replace(ILLEGAL, "_").replace(/^\.+/, "_").slice(0, 120);
	if (!safe) safe = "画面";
	const fr = Number.isFinite(Number(frame)) ? Math.max(0, Math.round(Number(frame))) : 0;
	const dir = join(materialRoot(), "静帧");
	await mkdir(dir, { recursive: true });
	const fileName = `${safe}_第${fr}帧.png`;
	const target = join(dir, fileName); // dir 固定为 <root>/静帧，safe 无分隔符 → 不可能写出目录外
	const tmp = `${target}.tmp-${Date.now()}`;
	await writeFile(tmp, buf);
	await rename(tmp, target); // 原子写
	return { ok: true, name: fileName, path: target, bytes: buf.length };
}
