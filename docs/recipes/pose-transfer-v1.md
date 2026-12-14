# 姿势迁移操作示例（白膜参考 + PoseStudio LoRA）

借鉴整合包 sd-webui-forge-neo-agent 的「Qwen-Image 2.1 姿势迁移」能力，在本插件用 ControlNet 姿势骨架 + LoRA 在目标角色上复现参考人物的姿势。

## 前置条件

- 网关能力 `reference_edit.supported` 为真（原生编辑）。
- 已准备好姿势参考图：白膜/火柴人/骨架图均可，关键是姿势清晰、肢体不被遮挡。
- 已准备 `PoseStudio` 姿势迁移 LoRA（路径由 `qwen_image_resources` 查询真实 LoRA 路径，勿手猜）。

## 操作步骤

1. 用 `qwen_image_import` 导入目标角色图（identity 来源）与姿势参考图（control 来源），取得真实 ID。
2. 用 `qwen_image_resources` 查 PoseStudio LoRA 的真实路径和权重，建议先用较低权重（如 0.6–0.8）起步。
3. 提交 `qwen_generate_image`：
   - `source_image_id`：目标角色图（提供人物身份/服装）。
   - `controlnet_image_id`：姿势参考图（提供姿势结构）。
   - `controlnet_strength`：0.7–1.0；越高越贴参考姿势。
   - `lora_paths` / `lora_scales`：PoseStudio LoRA 及权重。
   - `scheduler: linear`，尺寸 32 倍数（如 832×1216），steps 40。
   - 提示词只描述角色外观/服装/光线，不描述姿势；姿势由 control 图承担。
4. 注意：原生 edit 模式不与 ControlNet 混用。此方案走「source + ControlNet」变体分支，不要同时设 `reference_mode=edit` 与 mask。

## 创作页操作

图像页选「按指令编辑」→ 主参考放目标角色 → 高级参数里挂 PoseStudio LoRA → 用 ControlNet 上传姿势图 → 提交。

## 已知边界

- 白膜姿势图质量直接决定迁移效果；手部、交叠肢体容易出错，需要逐张检查。
- 第二张全身人物参考会污染脸型和体型，姿势请用骨架/白膜而非真人照片。
- LoRA 权重、control 强度、seed 只控制可复现条件，不代表成功率；不同种子应逐张比对。
- 此示例是操作说明，不是成功率或速度基准。
