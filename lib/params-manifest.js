/* params-manifest.js — 全局页面参数配置清单（唯一总账）
 * 汇总创作页四模式 + 导演台所有参数字段：中文说明、当前值、归属文件。
 * 每次用户在界面改参数并落盘后，后端自动调用 syncParamsManifest() 重写
 * config/params-manifest.json，保证「总账 = 各配置文件实时快照」。
 * 规则（写进 AGENT.md）：今后界面新增或修改任何参数，必须同步更新本文件
 * PARAM_LABELS 与 SOURCES，否则总账会把它标进 unknownFields 告警。
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

export const MANIFEST_FILE = "config/params-manifest.json";

/* 页面归属与落盘文件 */
export const SOURCES = [
	{ key: "image_t2i", page: "图像生成 · 文生图", file: "config/图像_t2i.json" },
	{ key: "image_i2i", page: "图像生成 · 图生图", file: "config/图像_i2i.json" },
	{ key: "image_edit", page: "图像生成 · 参考编辑", file: "config/图像_edit.json" },
	{ key: "image_multi", page: "图像生成 · 多图参考", file: "config/图像_multi.json" },
	{ key: "video", page: "视频生成", file: "config/视频.json" },
	{ key: "music", page: "音乐生成", file: "config/音乐.json" },
	{ key: "voice", page: "语音合成", file: "config/语音.json" },
	{ key: "studio_defaults", page: "图像页默认配置", file: "ui/studio-config.json" },
	{ key: "director", page: "导演台（M2 存档参数区）", file: "config/tela-director-state.json", stateOnly: true },
];

/* 字段中文说明（键名 → 说明；未知字段会进 unknownFields 便于补登记） */
export const PARAM_LABELS = {
	"_comment": "文件说明（非运行参数）",
	"imgComfyRoot": "ComfyUI 根目录",
	"imgPrompt": "图像提示词",
	"imgNeg": "图像负面词",
	"imgOrientSel": "画幅方向（方形/横屏/竖屏）",
	"imgMpSel": "像素倍率",
	"imgW": "图像宽度",
	"imgH": "图像高度",
	"imgSteps": "采样步数（越高越精细、越慢）",
	"imgCfg": "CFG 引导强度（越高越贴提示词、越高越易过饱和）",
	"imgSched": "采样调度器",
	"imgSeed": "随机种子（-1 每次随机）",
	"imgBatch": "一次生成张数",
	"imgFormat": "输出图片格式",
	"imgMode": "图像模式（turbo/quality 等）",
	"imgPythonPath": "Python 解释器路径",
	"imgCheckpointPath": "主模型文件路径",
	"imgVaePath": "VAE 模型路径",
	"imgClipPath": "文本编码器路径",
	"imgCustomOn": "启用自定义模型/路径",
	"imgTransparent": "透明背景输出",
	"imgTitle": "作品标题",
	"imgRefMode": "参考方式（variation 变化 / edit 编辑）",
	"imgChangeStrength": "参考变化强度（0~1，越高改动越大）",
	"imgCanvasSrc": "画布来源",
	"imgCnId": "ControlNet 编号",
	"imgCnName": "ControlNet 名称",
	"imgCnStrength": "ControlNet 强度",
	"imgRefIds": "参考图 ID 列表",
	"imgModelPreset": "模型预设名",
	"imgRatioSel": "比例选择",
	"imgSizeSel": "尺寸选择",
	"loraFiles": "LoRA 文件列表",
	"vidPromptMode": "视频提示词模式（struct 结构化 / free 自由）",
	"vidPrompt": "视频结构化提示词",
	"vidPromptFree": "视频自由提示词",
	"durRange": "视频时长（秒）",
	"vidRes": "视频分辨率/质量档",
	"vidSteps": "视频采样步数",
	"vidSeed": "视频随机种子",
	"vidPythonPath": "视频 Python 路径",
	"vidModelPath": "视频主模型路径",
	"vidLoraDir": "视频 LoRA 目录",
	"vidNeg": "视频负面词",
	"vidSampler": "视频采样器",
	"vidCfg": "视频 CFG 引导强度",
	"crf": "视频编码质量（越低画质越高、文件越大）",
	"segN": "分段数",
	"shiftVideo": "视频 shift 参数",
	"shiftAudio": "音频 shift 参数",
	"vidVramBudget": "显存预算",
	"vidTextCache": "文本缓存开关（复用缓存更快）",
	"musStyle": "音乐风格",
	"musLyrics": "音乐歌词/描述",
	"musDur": "音乐时长（秒）",
	"musSeed": "音乐随机种子",
	"voiceText": "合成文本",
	"voiceVoice": "音色（默认小晓 zh-CN-XiaoxiaoNeural）",
	"voiceRate": "语速调节",
	/* ui/studio-config.json（图像页默认值） */
	"pythonPath": "Python 路径（默认值）",
	"checkpointPath": "主模型路径（默认值）",
	"vaePath": "VAE 路径（默认值）",
	"clipPath": "文本编码器路径（默认值）",
	"prompt": "提示词（默认值）",
	"neg": "负面词（默认值）",
	"orient": "画幅方向（默认值）",
	"mp": "像素倍率（默认值）",
	"customOn": "启用自定义路径（默认值）",
	"w": "宽度（默认值）",
	"h": "高度（默认值）",
	"steps": "采样步数（默认值）",
	"cfg": "CFG 引导强度（默认值）",
	"sched": "采样调度器（默认值）",
	"seed": "随机种子（默认值）",
	"batch": "生成张数（默认值）",
	"transparent": "透明背景（默认值）",
	"format": "输出格式（默认值）",
	/* 导演台 M2 存档参数区 */
	"zoom": "时间轴缩放比例",
	"playT": "播放头位置",
	"pass": "导出的当前步次",
	"seed": "导演台随机种子",
	"trackState": "各轨锁定/隐藏/静音状态",
	"trackSolo": "独奏轨道",
	"scriptText": "提示词窗文案",
	"tags": "标签库已用标签与分类",
	"ui": "界面布局/排序/缩放/缩略图比例等 UI 参数",
	"removedMaterialIds": "已从媒体架移除的素材 ID（运行时）",
	"favs": "收藏素材 ID（运行时）",
	"imported": "导入素材元数据（运行时）",
	"clips": "主视频轨片段（运行时数据）",
	"clips2": "视频轨2片段（运行时数据）",
	"auds": "音频片段（运行时数据）",
	"subs": "字幕小块（运行时数据）",
	"marks": "标记点（运行时数据）",
	"refs": "当前片段引用的图片（运行时数据）",
	"genParamsSample": "导演台片段级生成参数汇总（来自各片段 genParams，含采样/引擎/模型/画面等字段）",
};

/* 从导演台存档里只抽「参数」部分，不把全部片段/引用数据倒进总账 */
function pickDirectorParams(state) {
	const out = {};
	for (const k of ["zoom", "playT", "pass", "seed", "trackState", "trackSolo", "scriptText", "tags", "ui"]) {
		if (state && state[k] !== undefined) out[k] = state[k];
	}
	// 片段级生成参数（genParams）键总览，便于核查新增字段是否已登记
	const gp = {};
	for (const c of [...(state?.clips || []), ...(state?.clips2 || [])]) {
		if (c && c.genParams && typeof c.genParams === "object") Object.assign(gp, c.genParams);
	}
	if (Object.keys(gp).length) out.genParamsSample = gp;
	return out;
}

async function readJsonSafe(path) {
	try { return JSON.parse(await readFile(path, "utf8")); } catch { return null; }
}

/** 重读全部配置并重写 config/params-manifest.json；返回 { ok, updatedAt, unknownFields } */
export async function syncParamsManifest(rootDir) {
	const sources = {};
	const fields = {};
	const unknownFields = new Set();
	const byField = new Map();
	for (const s of SOURCES) {
		const raw = await readJsonSafe(join(rootDir, s.file));
		const values = raw ? (s.stateOnly ? pickDirectorParams(raw.state) : raw) : {};
		sources[s.key] = { page: s.page, file: s.file, exists: !!raw, values };
		for (const k of Object.keys(values || {})) {
			if (k === "_comment") continue;
			const label = PARAM_LABELS[k] || "";
			if (!label) unknownFields.add(k);
			if (!byField.has(k)) byField.set(k, { label, pages: [], files: [] });
			const e = byField.get(k);
			if (!e.pages.includes(s.page)) e.pages.push(s.page);
			if (!e.files.includes(s.file)) e.files.push(s.file);
		}
	}
	for (const [k, v] of [...byField.entries()].sort((a, b) => a[0].localeCompare(b[0]))) fields[k] = v;
	const manifest = {
		_comment: "全局页面参数配置总账：由后端在每次参数落盘后自动同步，勿手工编辑本文件的值；新增/修改界面参数须同步登记 lib/params-manifest.js 的 SOURCES 与 PARAM_LABELS（见 AGENT.md）。",
		schema: 1,
		updatedAt: new Date().toISOString(),
		sources,
		fields,
		unknownFields: [...unknownFields].sort(),
	};
	const outPath = join(rootDir, MANIFEST_FILE);
	await mkdir(join(outPath, ".."), { recursive: true });
	await writeFile(outPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
	return { ok: true, updatedAt: manifest.updatedAt, unknownFields: manifest.unknownFields, file: outPath };
}
