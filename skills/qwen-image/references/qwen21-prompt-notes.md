# Qwen Image 2.1 提示词要点

写提示词只产出文字描述；真正出图一律走 `qwen_generate_image`，不跑独立脚本/CLI。

## 尺寸与档位
- 默认 1024×1024；横图 1344×768；竖图 768×1344。仅用户明确要试稿才 512×512 或低步数。
- `image_mode="turbo"`：远程纯文生图专用，固定 8 步，只接受正向文本，不支持参考图/LoRA/高级控制。
- `image_mode="quality"`：质量档，支持完整参数。单独改 steps 不会切换模型档位。

## 四种工作流（模式不可混用）
1. 文生图：仅 prompt，无 source_image_id。默认路线，先用它探索姿势/构图/服装。
2. 参考变体：`source_image_id` + `change_strength`（默认 0.45，越低越接近原图）；强度式 img2img，即使换 prompt 也可能强烈重建原图，不等于指令编辑。
3. 原生编辑：`reference_mode="edit"` + `scheduler="linear"` + 32 倍数尺寸；需先查 `qwen_image_resources` 的 `reference_edit.supported` 为 true；不传 change_strength、不与 ControlNet/蒙版混用；本机需完整视觉组件 + QwenImage21Edit，纯文生图权重不可用。
4. 局部重绘：`source_image_id` + `mask_image_id`，白区重画、黑区保留；保持原图尺寸；不传 change_strength。
- 多图：`source_image_ids`（2–10 张，仅远程网关），prompt 用 `<image1>`…指代，不与单图参数混用。

## 关键坑（别踩）
- CFG / guidance 不是通用质量旋钮：普通文生图仅在负向词非空且 guidance > 1 时生效；负向词非空但 guidance=1 时插件自动提到 2.5。结构控制/蒙版分支可在 CFG > 1 时用空负向词。
- `edit` ≠ `variation`：要"转水彩/换颜色/按指令改"用 edit；"保留照片做轻微变化"用 variation。
- seed 跨后端不可比：本机 MLX 与远程 CUDA 的量化/随机/实现不同，同 seed 不保证像素一致；固定同后端/精度/尺寸/步数/调度器/提示词/LoRA 后 seed 才有复现意义。
- 先文生图，再上参考图：默认不把所有需求做成参考编辑；仅当要指定人物身份、指定服装上身、或保留指定场景做局部修改时才用参考图。
- 描述写主体、环境、构图、风格、光线与需逐字呈现的文字；不添加无关主体或风格。尺寸/比例由 width/height 参数传递，不写进提示词正文。
