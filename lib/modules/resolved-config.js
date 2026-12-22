// 从 lib/index.js 按原打包模块边界自动拆出（build6）
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import * as tela from "../../video/tela.js";

//#region lib/types/resolved-config.js
function resolveConfig(raw, env = process.env, home = homedir()) {
	const path = (value) => resolve(/^~[\\/]/.test(value) ? join(home, value.slice(2)) : value);
	const directory = path(raw.localMfluxDirectory || join(home, ".dsh/qwen-studio"));
	const minutes = raw.localMfluxIdleMinutes ?? 10;
	if (!Number.isFinite(minutes) || minutes < .1 || minutes > 1440) throw Error("空闲时间应为0.1–1440分钟");
	const hfHome = path(raw.hfHome || env.HF_HOME || join(env.XDG_CACHE_HOME || join(home, ".cache"), "huggingface"));
	return {
		localMfluxDirectory: directory,
		localMfluxIdleMinutes: minutes,
		connectionMode: raw.connectionMode ?? "local",
		pythonPath: path(raw.pythonPath || join(directory, process.platform === "win32" ? "venv/Scripts/python.exe" : "venv/bin/python")),
		modelPath: path(raw.modelPath || join(directory, "models/qwen-image-2.1")),
		hfHome,
		loraDirectory: path(raw.loraDirectory || join(directory, "loras")),
		remoteBaseURL: raw.remoteBaseURL || "",
		remoteImageMode: raw.remoteImageMode ?? "quality",
		remoteModel: raw.remoteModel || "qwen-image",
		remoteApiKeyConfigured: Boolean(raw.remoteApiKey),
		remoteSshHost: raw.remoteSshHost || "",
		remoteSshPort: raw.remoteSshPort ?? 19488,
		videoEngine: raw.videoEngine ?? "tela",
		tela: {
			binary: raw.telaBinary || tela.telaDefaults.binary,
			models: raw.telaModels || "D:\\AI\\ComfyUI-aki-v3\\ComfyUI\\models",
			cache: raw.telaCache || tela.telaDefaults.cache,
			outputDir: raw.telaOutputDir || tela.telaDefaults.outputDir,
			cudaLib: raw.telaCudaLib || tela.telaDefaults.cudaLib,
			ffmpegDir: raw.telaFfmpegDir || "D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin",
			loras: (Array.isArray(raw.telaLoras) ? raw.telaLoras : []).filter((s) => typeof s === "string" && s.trim()),
			vramBudget: "auto"
		},
		telaOutputDir: raw.telaOutputDir || tela.telaDefaults.outputDir,
		hfHomeSource: raw.hfHome ? "configured" : env.HF_HOME || env.XDG_CACHE_HOME ? "environment" : "default"
	};
}
const loraRoots = (config) => [.../* @__PURE__ */ new Set([
	join(config.localMfluxDirectory, "assets/loras"),
	join(config.localMfluxDirectory, "loras"),
	config.loraDirectory
])];
//#endregion

export { resolveConfig, loraRoots };