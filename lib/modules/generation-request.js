// 从 lib/index.js 按原打包模块边界自动拆出（build6）
import { request } from "node:https";
import { randomUUID } from "node:crypto";

//#region lib/types/generation-request.js
/** Same validation as the single-image tool, shared with batch submission. */
function validateGeneration(args) {
	if (args.reference_mode !== void 0 && !["variation", "edit"].includes(args.reference_mode)) throw Error("参考图模式无效");
	if (args.source_image_ids?.length) {
		if (args.reference_mode !== "edit") throw Error("多图参考只用于 reference_mode=edit");
		if (args.source_image_id) throw Error("source_image_ids 与 source_image_id 只能二选一");
		if (args.source_image_ids.length < 2 || args.source_image_ids.length > 10) throw Error("多图参考需要 2–10 张图片");
		if (args.change_strength !== void 0 || args.mask_image_id || args.controlnet_image_id) throw Error("多图参考不使用变化幅度、蒙版或结构控制");
	} else if (args.reference_mode === "edit" && (!args.source_image_id || args.change_strength !== void 0 || args.mask_image_id || args.controlnet_image_id)) throw Error("原生参考编辑需要 source_image_id 或 source_image_ids，不使用变化幅度、蒙版或结构控制");
	if (args.transparent === true && (args.source_image_id || args.source_image_ids?.length || args.mask_image_id || args.controlnet_image_id || args.change_strength !== void 0 || args.reference_mode === "edit")) throw Error("透明输出只支持纯文生图，不能与参考图、蒙版、结构控制或原生编辑同用");
	if (args.mask_image_id && args.change_strength !== void 0) throw Error("蒙版重绘不使用 change_strength，请移除此参数");
	if (args.change_strength !== void 0 && !args.source_image_id) throw Error("变化幅度必须配合上一张图片的source_image_id");
	for (const key of [
		"checkpoint_path",
		"vae_path",
		"text_encoder_path"
	]) {
		const value = args[key];
		if (value !== void 0 && (typeof value !== "string" || !value.trim())) throw Error(`${key} 需为非空字符串`);
	}
	if (args.lora_paths && args.lora_scales && args.lora_paths.length !== args.lora_scales.length) throw Error("每个 LoRA 必须对应一个权重");
}
function newJobId() {
	return randomUUID().replaceAll("-", "");
}
/** Build the worker payload; callers submit it through the same queue. */
function generationPayload(args, id) {
	return {
		id,
		prompt: args.prompt,
		...args.overwrite_asset ? { overwrite_asset: args.overwrite_asset } : {},
		...args.image_mode ? { image_mode: args.image_mode } : {},
		width: args.width ?? 1024,
		height: args.height ?? 1024,
		steps: args.steps ?? 40,
		seed: args.seed ?? null,
		...args.source_image_ids?.length ? {
			source_image_ids: args.source_image_ids,
			reference_mode: "edit"
		} : args.source_image_id ? {
			source_image_id: args.source_image_id,
			...!args.mask_image_id ? args.reference_mode === "edit" ? { reference_mode: "edit" } : { change_strength: args.change_strength ?? .45 } : {}
		} : {},
		...args.negative_prompt ? { negative_prompt: args.negative_prompt } : {},
		...args.guidance !== void 0 ? { guidance: args.guidance } : {},
		...args.scheduler ? { scheduler: args.scheduler } : {},
		...args.lora_paths ? { lora_paths: args.lora_paths } : {},
		...args.lora_scales ? { lora_scales: args.lora_scales } : {},
		...args.comfy_root ? { comfy_root: args.comfy_root } : {},
		...args.python_path ? { python_path: args.python_path } : {},
		...args.meta ? { meta: args.meta } : {},
		...args.transparent ? { transparent: true } : {},
		...args.checkpoint_path ? { checkpoint_path: args.checkpoint_path } : {},
		...args.vae_path ? { vae_path: args.vae_path } : {},
		...args.text_encoder_path ? { text_encoder_path: args.text_encoder_path } : {},
		...args.controlnet_image_id ? { controlnet_image_id: args.controlnet_image_id } : {},
		...args.controlnet_strength !== void 0 ? { controlnet_strength: args.controlnet_strength } : {},
		...args.mask_image_id ? { mask_image_id: args.mask_image_id } : {}
	};
}
//#endregion

export { validateGeneration, newJobId, generationPayload };