/* tela-director-runlog.js — 导演台「▶ 运行」真实生成运行日志（落盘）
 * 每次运行（成功/失败）都追加一条 JSONL 到 config/tela-director-runlog.jsonl：
 *   时间、结果、完整请求参数（提示词/采样/引擎/模型）、启动命令、输出路径、同名 JSON、
 *   时长、耗时、stdout/stderr、错误信息。失败原因永久留存，便于复现排查。
 * 超过 2MB 自动轮转为 .1；读取最近 N 条供「生成信息」页展示。
 */
import { appendFile, readFile, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { mkdir, stat } from "node:fs/promises";

export const RUNLOG_NAME = "tela-director-runlog.jsonl";
const MAX_BYTES = 2 * 1024 * 1024;

export function runlogPath(rootDir) {
	return join(rootDir, "config", RUNLOG_NAME);
}

const clip = (s, n = 4000) => {
	const v = String(s == null ? "" : s);
	return v.length > n ? v.slice(-n) : v;
};

/** 追加一条运行日志；返回 { ok, file }，写日志失败绝不影响主流程 */
export async function appendRunLog(rootDir, record) {
	const file = runlogPath(rootDir);
	const row = Object.assign({ ts: new Date().toISOString() }, record);
	try {
		await mkdir(dirname(file), { recursive: true });
		try {
			const st = await stat(file);
			if (st.size > MAX_BYTES) { await rename(file, file + ".1"); }
		} catch { }
		await appendFile(file, JSON.stringify(row) + "\n", "utf8");
		return { ok: true, file };
	} catch { return { ok: false, file }; }
}

/** 读取最近 limit 条运行日志（新→旧） */
export async function readRunLogs(rootDir, limit = 20) {
	const file = runlogPath(rootDir);
	try {
		const txt = await readFile(file, "utf8");
		const lines = txt.split(/\r?\n/).filter(Boolean);
		const out = [];
		for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
			try { out.push(JSON.parse(lines[i])); } catch { }
		}
		return out;
	} catch { return []; }
}
