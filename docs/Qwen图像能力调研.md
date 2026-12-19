# Qwen 图像插件功能与能力调研（2026-12-15）

> 依据：对 `backend/qwen_workflow.py`（140 行，全量读）、`backend/qwen_gateway.py`（336 行，核心段读）、`backend/server.py`（438 行，validate/generate 段读）、`lib/index.js`（生成参数/草稿映射/批量工具段读）、`ui/studio.html`（透明开关/模式联动/提交/预览读）、`lib/client.js`（transparent 命中全部为 CSS）做的只读核对。未改代码、未发图。
> 结论口径：**能用**=已实现且有校验/测试支撑；**有条件**=实现但受模式/模式组合/后端限制；**不能用**=未实现或会静默忽略。

## 一、当前实际可用的功能清单

| 功能 | 结论 | 依据与前提 |
|---|---|---|
| 文生图（quality / turbo） | **能用** | `qwen_workflow.py:99-100` turbo 切专用 8 步权重；远程走 `/v1/qwen/jobs`（`qwen_gateway.py:202-204`），本地走 19388 `/v1/jobs`（`server.py:410`）；旧兼容路由 `/v1/images/generations` 仅返回 b64_json（`qwen_gateway.py` `legacy`） |
| 参考编辑 · variation（img2img） | **能用** | `server.py:104-111` 传 `image_path` + `image_strength=1-change_strength`；`qwen_workflow.py:125-126` 用 `VAEEncode` 作初始潜变量、`sigmas()` 截断（`:86-87`） |
| 参考编辑 · edit（原生，QwenImage21Edit） | **能用（受限）** | `server.py:313-315` 加载 edit 变体、`:329-333` 走 `image_paths` + linear + strength 1.0；`qwen_workflow.py:51-53` 要求有源图、linear、32 倍数、无 mask/control/change_strength；远程也走同一套协议（`lib/index.js:6002-6005`） |
| 多图参考 2–10 | **能用（远程/本地均按 10）** | `qwen_workflow.py:34-35` 2–10；`lib/index.js:6010` 工具层 2–10；`:4544` 草稿 >10 拒；`advancedParameters` `:3305` 2–10。**UI 里文案仍写"最多 8 张"**（`ui/studio.html:236`、`:1000`），属陈述不过期 |
| 蒙版局部重绘 | **能用** | `server.py:137-143,339-341,347-352`：mask 需配源图、control 与 source 同时给必须有 mask；输出用 `preserve_unmasked` 保留未遮挡区。远程 `qwen_gateway.py:258-262` 用 `Image.composite` |
| ControlNet（Union） | **能用（需权重）** | `server.py:316-320` 要求本地 Union checkpoint，不会下载；`qwen_workflow.py:113-122` 走 `ModelPatchLoader`+`ZImageFunControlnet`；`qwen_gateway.py:193` 权重缺失会拒 |
| LoRA | **能用（1–8）** | `server.py:115-127` 绝对路径、`*.safetensors`、须在配置/插件/资产 LoRA 根下；`qwen_workflow.py:57-60` 远程 ≤8、scale 0–2；切 LoRA 会整体重载引擎（`server.py:301-305,359-366`），耗时可感知 |
| 负向提示词 | **有条件** | 两端只有 guidance>1 时才真 CFG：`server.py:71-74` 注明 mflux 只在 guidance>1 计算负向分支，guidance≤1 会自动抬 2.5（`:85-87`）；`qwen_workflow.py:64-68` 同逻辑。turbo 模式禁止负向（`:64`）。远程`+lora/control/mask`可用，文生图纯模式要 guidance>1 |
| 透明通道（RGBA） | **网关层能用 / 本地层待实测** | 远程：`qwen_workflow.py:7` FEATURES 含 `transparent`、`:21-22` 布尔校验、`:46-47` 只允许纯文生图、`:64` turbo 禁止、`:91` 自动前置 alpha 引导词、VAE 本身 4 通道（`encoder.conv1.weight=[96,4,1,3,3]`，已实测 safetensors 头）；`lib/index.js:4503-4506,6013,6043` 工具层互斥校验；`ui/studio.html:347,1003-1015,1591` 有开关且只在 t2i 启用。本地 worker（19388）`validate()` 参数表（`:93-94`）**不含 transparent**，按现代码会被静默丢弃，产物可能是不透明 → 需要实测确认，不能下结论说"本地也能出透明" |
| 批量 | **工具层能用 / UI 批量只是预估** | `qwen_image_batch`（`lib/index.js:6080-6144`）一次提交 1–10 张、`max_parallel` 1–4；两端队列上限 4（`server.py:185` pending≥4 拒、`qwen_gateway.py:199` 4 任务）。UI 的 `imgBatch`（`:334`）只喂 `estImage()`（`:1102-1103`）算预估时间，`renderImage`（`:1578-1604`）始终只发 1 张 |
| 预设 | **能用（不含透明）** | `qwen_image_presets`（`:5463-5504`）+ `settingsFromDraft`（`:5182-5188`）；但 `draftDefaults`（`:4510-4535`）与 `generationPayload$1`（`:4537-4601`）**没有 transparent 字段**，预设/草稿不会带透明标记 |
| 状态/取消/图库/评分/重排/导出 | **能用** | `qwen_image_status/jobs/cancel/gallery/export/score/reroll` 段（`:5508-6207`）；取消有 `cancelling` 状态与 `/interrupt`（`qwen_gateway.py:213-218`） |
| `/v1/images/edits` | **不能用（且无人用）** | 网关未注册（`qwen_gateway.py` 路由表无此路径，实测 404）；插件全源码不调用，编辑走 `/v1/qwen/assets` + `/v1/qwen/jobs`（`docs/第3步-404验证结果-2026-12-14.md`） |

## 二、模型与后端边界（硬事实）

**远程网关 19488（`qwen_gateway.py`）**

- 路由：`/v1/models`、`/v1/qwen/capabilities`、`/v1/qwen/health`、`/v1/qwen/unload`、`/v1/qwen/runtime-config`、`HEAD/PUT /v1/qwen/assets/{sha}`、`POST /v1/qwen/jobs`、`GET /v1/qwen/jobs/{id}`、`GET /v1/qwen/jobs/{id}/image`、`POST /v1/qwen/jobs/{id}/cancel`、`/v1/images/generations`（旧，n 必须 1）、`/health`、`/unload`。鉴权 Bearer（`:313-318`）。路由表位于末尾 6 行。
- 入参（`normalize`）：`id` 32 位 hex；`model` 仅 `qwen-image-2.1-int8|qwen-image`；prompt 1–16000；尺寸 512–2048 且 16 倍数；steps 1–60；seed 0–2^32-1；guidance 1–10；negative ≤8000；LoRA ≤8、scale 0–2；`source_shas` 2–10（不能与 `source_sha` 同时）；mask 要求源图；control 需 Union 权重存在；edit 需 linear + 32 倍数；turbo 仅纯文生图（8 步、linear、guidance=1、无负向/LoRA/源图/蒙版/控制）。
- 队列：同一时刻最多 4 个任务（`:199`）；任务状态 `queued/loading/running/saving/complete/failed/cancelled`，`elapsed_seconds` 记录耗时。
- 输出保存：蒙版支路 `Image.composite(generated.convert('RGB'), source.convert('RGB'), mask)`（`:258-262`）→ **蒙版输出是 RGB**，alpha 被丢弃；非蒙版透明输出则原样保存 VAE 输出（RGBA 保留）。

**本地 worker 19388（`server.py`，mflux）**

- `validate`：尺寸 512–2048/16 倍数、steps 1–60、guidance 1–10（≤1 且有负向自动 2.5 并标记 `guidance_auto_raised`）、LoRA 1–8 绝对路径且须在根目录下、edit 需 linear+32、control/mask 需 linear、control 与 source 同时必须有 mask、mask 需 source。**不含 `transparent`**（见上表缺口）。
- 队列：`ThreadPoolExecutor(max_workers=1)`、`pending>=4` 拒（`:185`）；有 1 号线程跑推理。
- 引擎选择：txt2img / edit / controlnet 三个变体（`:313-323`）；`engine_key` 含 variant + LoRA 文件 mtime/size + scales（`:301-305`），任何 LoRA 变化都重载模型。
- 输出：`image.save` 后若有 mask 走 `preserve_unmasked`（`:347-352`，内部 `.convert('RGB')`），**同样是 RGB**。
- 兼容：`/v1/jobs` 提交、`/v1/cancel`、`/v1/unload`、`/health`；idle 超时自动卸载并关服务（`:422-430`）。

**模型/资产**

- 默认 VAE `qwen_image_2.1_vae_bf16.safetensors`（644.2 MB）是 **4 通道 RGBA VAE**（encoder 输入通道 4），所以解码本身带 alpha；`qwen_image_layered_vae`（242.1 MB）是另一套 Layered 模型的 VAE，不能和 2.1 扩散模型混用。
- 参考/控制/蒙版资产走 `/v1/qwen/assets/{sha}`（PUT，sha256 校验，PNG ≤64MB / LoRA ≤2GB，`qwen_gateway.py:158-184`）。
- 网关与本地 worker 是两套实现（ComfyUI 图 vs mflux 调用），能力声明不完全一致：本地 `transparent` 未实现、远程已实现；UI 开关不区分后端，靠提交层报错/静默丢失可见。

## 三、透明色偏：模型特性还是可调

- **机制**：透明输出只在纯文生图、quality 模式下成立（`qwen_workflow.py:46-47,64`）；`graph()`（`:91`）在用户提示词前固定加一行 `This is an RGBA image with transparency...alpha channel...`，用户原文不改。
- **同 seed 开透明 → 苹果变品红**：属模型/采样对 alpha 引导的敏感反应，不是插件改色。插件层没有"去色/校正"参数，可调的只有提示词与 guidance。
- **可调手段（按优先级）**：
  1. 提示词：保留 alpha 引导句不要删，必要时补"natural skin/apple color, no color cast"类描述；注意负向词在 guidance≤1 时无效（会被自动抬到 2.5），纯 t2i 若想 guidance=1 就别给负向。
  2. guidance：t2i 默认 1（`qwen_workflow.py:132` CFG=1 时负向/control/mask 才用 cfg；否则 cfg=1），透明纯文生图想压色偏通常不该提 guidance；提 guidance 会改变整体对比/饱和，不是专门校正。
  3. 步数/调度器：linear 默认，改调度器会整条采样变，color 不是可线性解释的参数。
  4. 分辨率：1024 起步，2048 会显著增加耗时（实测级别：1024²/20 步约秒级量级，2048 放大 4 倍像素）。
- **结论**：色偏是模型特性 + 提示词/采样交互，**不是 bug、也没有单一参数能保证无色偏**；要可复现对比，必须固定 seed、只改 `transparent` 一个变量（插件已强制纯文生图、无 mask/control，变量可控）。若颜色对业务硬要求（商品色），应走"出图后人工/工具校正"或换提示词模板，而不是期待模型参数修好。

## 四、已知缺口（写给实现/验收时对照）

1. ~~UI 多图文案仍是 8 张~~ → **2026-12-15 已改**（`ui/studio.html:237,1055` → "最多 10 张 · 按 Picture 1–10 编号"，N13 备份 `ui/studio.html.bak-n13-multi10-20261215-0220`）。
   另加**透明↔参考图互斥的 UI 兜底**（`syncImgTransparent`：参考图存在即置灰并取消；提交前再删 `payload.transparent`）——原设计只在模式切换时拦，参考图增加时不拦，属同一缺口。UI 参考区实际只装单张（本地 worker 只认单源图、UI 提交层未传 `source_image_ids`），"最多 10 张"是远程工具能力说明，文案已标注。
2. UI 批量滑块只算预估，不提交批量；要批量用 `qwen_image_batch`。（`ui/studio.html:334` 的 `imgBatch` 只喂 `estImage()`，`renderImage` 单图提交；`imgBatch` 输入范围 1–8，与工具 1–10 不同，属 UI 限制）
3. 草稿/预设不含 `transparent`（`draftDefaults`/`:4537-4601`），从预设加载后透明状态不会带回。
4. 本地 worker 未处理 `transparent`，需实测确认是"静默丢弃"还是"报错"；确认前不要对外说本地也能出透明。
5. 蒙版/ControlNet 输出是 RGB（两端均 `convert('RGB')`），不需要 alpha 时正常；要透明必须走纯文生图透明分支。
6. `qwen_generate_image` 工具层与 UI 行为一致（都走同一套 `generationPayload`/提交），但 DSH 侧 `lib/client.js` 没有透明参数，说明该参数只在工具与创作页存在。
7. UI 参考区只装单张（本地 worker 只认单源图、UI 提交层未传 `source_image_ids`），"最多 10 张"是远程工具能力说明，文案已标注"UI 仅单张"；透明↔参考图互斥已在 `syncImgTransparent` 置灰/取消并在提交前删 `payload.transparent` 兜底。

## 五、官方与二手来源

- 官方博客（仅取得标题页，正文未能完整抓取）：https://qwen.ai/blog?id=qwen-image-2.1
- 实测文章（透明/10 图/提示词模板，含许可证与显存提醒）：https://baijiahao.baidu.com/s?id=1877033838185423761&wfr=spider&for=pc
- 开源报道（7B、RGBA、10 图、4 亮点）：https://news.aibase.com/zh/news/31212
- 新浪快讯（四点摘要）：https://cj.sina.com.cn/article/norm_detail?finpagefr=w_110&url=https%3A%2F%2Ffinance.sina.com.cn%2F7x24%2F2026-09-20%2Fdoc-inisnsst2505348.shtml
- 掘金（多图拼搭）：https://juejin.cn/post/7699431070982930482
- GitCode（全面解析）：https://blog.gitcode.com/1c62898b7de4314df6108b783d24e518.html

> 说明：上述二手来源一致但非官方一手正文；模型规格（7B/10 图/RGBA）以报道为准，本机代码与模型文件以 `qwen_workflow.py`、`qwen_gateway.py` 和 safetensors 头为准。

## 六、本地 mflux worker（19388） vs 远程 ComfyUI 网关（19488）支援差异

同一功能两套实现，**能不能用取决于你现在连的是哪一个**（UI/工具都走当前连接模式；切换需 `qwen_image_connection`）。下面只列实证/代码可读的差异，不含猜测。

| 功能 | 远程网关 19488（ComfyUI） | 本地 worker 19388（mflux） |
|---|---|---|
| 文生图 | 能用（`/v1/qwen/jobs`，8 步 turbo 或 quality） | 能用（`/v1/jobs`，text2img 变体） |
| 参考编辑 variation | 能用（VAEEncode 初始化 + sigma 截断） | 能用（`image_path` + `image_strength`） |
| 原生参考编辑 edit | 能用（协议层需 linear/32/无 mask 控，`lib/index.js:6002-6005`；后端另行校验） | 能用（`QwenImage21Edit` 变体，`:313-315`） |
| 多图 2–10 | 能用（`source_shas` 2–10，`qwen_workflow.py:34-35`；多图要求 edit） | **代码层不支持多图**：`server.py` validate 只认单 `source_image_id`（`:98-111`），`source_image_ids` 未见入参 → 按"本地不可用"对待，待实测 |
| 蒙版局部重绘 | 能用（`Image.composite`，输出 RGB） | 能用（`preserve_unmasked`，输出 RGB） |
| ControlNet Union | 能用（需 Union 权重，缺则拒） | 能用（`QwenImage21Controlnet` 变体，`:316-320`，需本地 Union） |
| LoRA 1–8 | 能用（≤8，scale 0–2，须已上传资产） | 能用（1–8，绝对路径且须在插件/配置/资产 LoRA 根下） |
| 负向提示词 | 有条件（guidance>1 才真 CFG；turbo 禁用） | 有条件（同样 mflux 仅 guidance>1 计算，`:71-74`） |
| **透明输出（RGBA）** | **能用**（FEATURES 含 transparent、纯文生图、alpha 引导词、VAE 4 通道） | **代码未支持**：`validate()` 参数表不含 `transparent`（`:93-94`），按现代码会被静默丢弃，产物可能不透明 → **须实测确认**；确认前视为"本地不可用" |
| 批量（工具层 1–10） | 能用（提交后异步；队列上限 4） | 能用（同一 `/v1/jobs`，`max_workers=1` 串行，队列上限 4） |
| 输出格式 | PNG（SaveImage 原生，带 alpha 时 RGBA） | PNG（`image.save`；无 mask 时保留模型输出通道，mask 时转 RGB） |
| 调度器 | linear / flow_match_euler_discrete / seedvr2_euler | 代码层面 text2img 传 scheduler（`:342`），edit 强制 linear（`:332`）；mflux 实际支持范围待实测 |
| 错误/拒绝 | 参数违法 400（boundary 捕获 ValueError），权重缺失 400 | 参数违法 400（`server.py:417`），队列满 409 |
| 模型/权重 | 远程自带（用户侧只配 URL/Key） | 本机需 `QWEN_MODEL_PATH` 或插件 models 目录；Union 需手动放好 |
| 空闲卸载 | idle_seconds（默认 600，`runtime-config` 可调） | idle_seconds（默认 600，`:275-280`），超时自动关服务 |

**只在远程可用 / 只在本地可用**

- 只在远程（按现代码，待实测前按此）：透明输出；多图。
- 只在本地：LoRA 绝对路径形式（远程需先上传资产再用 id）、本地 Union 权重依赖、`image_strength` 的 variation 实现细节；远程也能用 LoRA，但走资产上传。
- 两者共同：文生图、variation、edit、蒙版、ControlNet、负向（guidance>1 条件下）、状态/取消/图库/评分。

**差异带来的实操影响**：UI 透明开关不区分后端——连本地时要么提交报错（若实现加了校验），要么静默不透明（现状）。用户看到"勾了但背景不透明"时，先问连的是哪个模式；要确认本地透明，走实测（`transparent=true` 512² 纯文生图 → 取图 PIL 查 `mode=='RGBA'` 且存在 alpha<255）。
