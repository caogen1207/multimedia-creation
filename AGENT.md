# AGENT.md — 项目总览与 AI 开发指南（单一知识库）

> 本文件是本项目的**单一知识入口**：项目身份、目录结构、改动生效规则、开发约定、常见坑、历史要点，以及文末的**每次 agent 改动记录**。
> 后续 agent 接手前先通读本文件；每完成一次改动，在「七、Agent 变更记录」追加一条（日期＋改了什么＋涉及文件＋如何生效），方便后续 agent 接着开发。
> 面向用户的使用说明见 `README.md`。本文件由 AI 维护，人类也可读。

## 一、项目身份
- 包名 `dsh-qwen-studio-custom`（DSH-Spicy 本地定制分支），当前版本 **3.1.4**（见 `package.json`）。
- 功能：DSH 插件，集成 **Qwen-Image 2.1 图像生成/编辑 + MiniMax H3 有声视频 + 多镜头长片剪辑**；左侧「多模态创作」入口。
- **两套目录，务必分清**：
  - 源码真源：`D:\AI\deepseek\plugins\dsh-qwen-studio-dev`（`src/` 39 个 `.ts`、`tests/`、`tsconfig`、`tsdown` 配置、`node_modules` 已装；**无 .git，改前手动备份**）。
  - 部署产物：`D:\AI\deepseek\plugins\dsh-qwen-studio-custom`（本目录，`lib/` 是构建产物；DSH 经软链接 `~\.dsh\profiles\desktop\node_modules\dsh-qwen-studio-custom` 加载）。
  - 规则：**改源码去 dev，部署看 custom**。
- 数据目录 `C:\Users\Administrator\.dsh\qwen-studio\`：`assets`（生成图）、`state`（任务/日志）、`studio-params`（预设）。
- 本机硬件：RTX 2080 Ti（22GB 显存，语言模型常驻）；tela doctor 正常；4 个 H3 checkpoint 就位；ffmpeg 正常。

## 二、目录结构与关键文件
- `lib/index.js` 后端主文件（接口、配置读写、工具注册）；`lib/client.js` 客户端（创作页 iframe 入口，label 硬编码在 L5203 附近）；`lib/maintenance.js` 更新维护。
- `ui/studio.html` 创作页界面（单文件含 HTML+CSS+JS，约 4000 行）。
- `video/`：`tela.js`（本地引擎）、`index.js`（引擎调度，L22/241-244 区分 tela/remote）。
- `film/`：`bridge.py`（长片桥接）、`film_win/win_bridge.py`（Windows 兼容垫片）。
- `backend/`：Python 后端（qwen_gateway、qwen_workflow、voice_tts、comfy_bridge 等）。
- `config/图像_t2i|i2i|edit|multi.json`、`视频.json`、`音乐.json`、`语音.json`：各模式参数配置（界面下拉框选择落盘于此）。
- `skills/`、`locale/`、`scripts/`、`bin/`：技能、多语言、脚本、CLI。

## 三、改动如何生效（关键）
- **纯 UI 改动**（`ui/studio.html`）：刷新创作页即生效，**不用重载插件**（studio-ui 路由每次从磁盘实时读取，`cache-control: no-store`）。
- **后端改动**（`lib/index.js` 等）：需**重载插件**（关→开）才生效；尽量合并多次改动后一次重载，避免频繁刷新工具注册表拖慢每次请求。
- **`lib/client.js` 改动**：需**重启 DSH**。
- **配置改动**（`config/*.json`）：落盘即生效。

## 四、开发流水线与约定
- 流水线：`dev 改源码 → 守门（备份/回植检查/自引用修正）→ 构建 → 部署到 custom → 验收 → 用户用`。每加一个功能都走这条线，避免"入口消失""改了不生效"。
- **备份用 git 提交**，不要手搓 `.bak-*` 散文件；`lib/`、`ui/` 只放工作文件（`.gitignore` 已挡 `*.bak`、`*.bak-*`）。dev 无 .git，改前手动备份。
- 界面偏好：**傻瓜式下拉选择**，不要"高级参数"折叠分组；技术参数用通俗语言解释，并说明调高/调低或开关的好处与坏处。
- 工具调用最少化：独立调用合并一轮并行、批量检查写成一个脚本一次输出、同一事实只查一次、写操作前后必须验证。
- 各创作模式（文生图/图生图/参考编辑/多图参考）配置独立，互不串。
- **方向性取舍**（上游版本分歧、定制与源码冲突、恢复源码还是继续改产物）停下来把两三条路和后果摆给用户定，不自行决定。

## 五、常见任务与坑
- **字段持久化**：新增/改界面字段要同时改 `collectCfg()`、`cfgFromBackend()`、`applyCfg()` 及三个写回后端的 values 对象（`cfgValuesObj`、`schedulePendingSync`、`syncBackendConfig`）。曾漏 `imgModelPreset` 致下拉框不保存。后端 `studio-config-set` 的 keep 正则 `/^(img|vid|mus|voice)[A-Z]|.../` 已放行 img* 字段，通常无需改后端。
- **字段显隐**：`#panel-image .field{display:flex}` 会压过 `hidden` 属性；隐藏字段要用行内 `style.display`，或加 `#id[hidden]{display:none!important}`。模式显隐走 `data-show` + `applyShow()`。
- **模式联动**：`setImgMode()` → `applyShow()`（按 `data-show` 显隐）+ `syncRefModeUi()` 等；初始加载走 `setImgMode(localStorage 保存的模式)`。多图参考的"参考方式"固定为 edit（该字段已隐藏，内部仍 `sel.value='edit'`）。
- **包自引用陷阱（最高优先级隐患）**：凡 `import ... from "dsh-qwen-studio/video-host"` / `"film-host"` 在改名 `-custom` 包里会解析到 profile 里另一个纯净插件 → 同名工具冲突 → fiber 加载失败（表现为**侧栏入口消失**）。必须用相对路径 `../video/index.js` / `../film/index.js`。**`dev\src\index.ts` L32-33 当前又是自引用，下次构建前必先改回。**
- **插件整体加载失败**：排查第一步看 `plugin_manager` 的 `fiberPhase`（null=未加载），而非只盯 client.js。
- **视频两条后端别混谈**：`tela`（本地 CLI，默认）与 `remote`（Windows ComfyUI worker，读 `~/.dsh/h3-video/connection.json`，该文件当前不存在 → remote 不可用，属缺配置非故障）。图像走 19488 Qwen 网关、视频走 tela、长片走 film 桥接，**三者独立**，排障先分清链路。
- **DIMS 常量不符**：`film/bridge.py` 写 `DIMS["480"]=(864,480)`，但 tela 实际出 832×480；`film/film_win/win_bridge.py` 垫片已修 `_bridge.DIMS["480"]=(832,480)`。改长片分辨率别照抄 bridge.py。Windows Python stdin 默认 cp936 会破坏中文，垫片 `main()` 已 `sys.stdin/stdout.reconfigure(encoding="utf-8")`。
- **改上限/边界要同步改测试断言**（如多图 8→10、透明通道互斥），否则旧断言把合法用例判红，长期飘红掩盖真问题。备份/临时文件不要放进测试扫描目录（曾造成"假红测试"）。
- **杀进程**只杀 ComfyUI 的（命令行含 `main.py` 或 `comfy_bridge.py`），不动语言模型等其它 python 进程。
- **测试生图**不把 image 模型加载进显存（显存不足、语言模型常驻），用桩服务/逻辑模拟做无生图验证。
- **"API 不能用"先问清是哪个 API**：曾指对话大语言模型额度用完，非生图/生视频模型、也非 19488 网关。

## 六、重要信息汇总（摘自已删除的 MD 文件）
### 安装 / 配置 / 使用（摘自 AGENTS.md）
- 要求 DSH `>=0.2.2-rc.1`，不设上限；版本号不拦截加载，实际兼容以新宿主上面板与工具实测为准。
- 安装：DSH 自定义插件市场加 `https://kingcharleslzy-ai.github.io/DSH-Spicy/index.json`；或取 Release TGZ + SHA256 校验后 `dsh plugin --profile desktop add <tgz 绝对路径>`。桌面 Agent 用 `plugin_manager install_bundle`。
- 后端选择：图像 Apple Silicon 走 MFLUX；NVIDIA 走 ComfyUI 网关（直连或 SSH）；H3 视频需 Windows NVIDIA + ComfyUI；长片剪辑需 POSIX + FFmpeg + Python。
- 图库/收藏：`<图库>/state/gallery.json`，写前备份 `gallery.json.bak`，损坏/权限错误时停止写入并提示、不覆盖，可恢复；增量索引 + 最长 30 秒对账；切页/切会话不取消任务。
- 开发测试发布：`npm run check`、`npm run check:privacy`、`npm run check:package`；隐私检查用 `QWEN_PRIVATE_MARKERS` 环境变量（不把真实标记写进源码/日志）；发布走 tag → 预编译包 + SHA256 → 市场索引；CI 不加载模型、不开 SSH、不跑 GPU 推理。

### 版本历史摘要（摘自 CHANGELOG.md）
- **3.1.4（当前，待定发布日）**：多图参考上限 8→10（`source_image_ids` 接受 2–10，网关 `source_shas` 同步）；元数据与技能文档中性化；远程 Turbo 文生图专用权重固定 8 步。
- **3.1.0–3.1.3**：左侧「创作」入口；高级设置可调画幅/种子/质量档步数；Windows 首装按工作区与数据卷空间选部署目录、分阶段下载验收。
- **3.0.0–3.0.2**：Qwen Image 2.1 + MiniMax H3 单镜 + 长片剪辑合为一个创作插件，保留任务 ID/连接/作品目录；更名 DSH-Spicy。
- **2.x 系列**：逐步加入原生参考编辑、多图编辑、LoRA/ControlNet/蒙版重绘，以及 `qwen_image_batch/score/reroll/jobs/cancel/gallery/import/export/connection/presets/status` 等工具、远程网关、按需 SSH、自动更新与回滚。

### 关键事故与教训（摘自 开发日志.md）
- **侧栏入口消失（2026-12-14 晚）**：client.js 的定制（创作页 iframe 指向 `/api/qwen-studio/studio-ui`）当初直接改产物、无对应 TS 源码，rebuild 时被纯净 3.1.3 覆盖；叠加包自引用冲突 → fiber 加载失败。改回相对路径修复。教训：rebuild 前备份 `lib/` 三文件、确认 client 层定制是否已回植，否则不要覆盖 client.js；插件整体加载失败先看 `fiberPhase`。
- **源码路线打通（2026-12-14）**：`lib/index.js` 未压缩可读，89 个 `//#region` 与 `src/*.ts` 一一对应；与纯净 3.1.3 逐 region 比对仅 6 个 region 不同、共 18,998 B，第三方依赖差异 0。`tsc`+`tsdown` 可构建出与官方字节级一致的产物。**结论：改 TS 源码 + 重建是可行且更优路线。**
- **回归基线**：原版与本移植版跑同一套 vitest，102 测试 / 92 过 / 10 败（失败全部源于本机缺 `python3`），集合相同，**移植未引入回归**。
- **侧栏标签改名（2026-12-14）**：`label` 由「创作」改「多模态创作」，产物 `lib/client.js` 与源码 `src/client/index.tsx`（L112）两处同改，保持一致避免构建回退。
- **网关 404 澄清**：`/v1/images/edits` 404 属实但插件从不调用该端点；原生编辑走 `/qwen/assets` + `/qwen/jobs`，网关 capabilities 已支持 reference_edit/img2img/mask/multi_image。

## 七、Agent 变更记录（每次改动后在此追加，最新在上）
> 规则：**每次用 agent 改动本项目，在下方追加一条**：日期 ＋ 改了什么 ＋ 涉及文件 ＋ 如何生效（刷新页面 / 重载插件 / 重启 DSH）。方便后续 agent 接手时了解当前状态。

- 2026-12-23 1:1 复刻 B 站 UP 主 TITSKY 的「Tela-H3-Director」界面为静态 HTML：新增 `tela-ui-study/titsky-director-replica.html`（1280×720 自适应舞台、深色主题；含浏览器外框、左功能栏、媒体库面板、中栏运行与导演/检视器/预览、时间轴控制器、右栏文案台剧本＋快捷标签库、系统设置弹窗——点左栏「设置」打开）。内容图取自高清帧裁剪：`tela-ui-study/hd/prev_frame.png`（预览画面）、`cards_row.png`（角色卡）、`tl_tracks.png`（时间线片段+波形），源帧 `hd/hd40.png` 等。素材来源：B 站 BV15ummzbEu6 的 720P 源片 `tela-ui-study/titsky_720p.mp4`（aria2 下载）。纯原型页，浏览器打开即可，无需重载插件。
- 2026-12-21 长片 Windows 垫片修正画幅常量：`film/film_win/win_bridge.py` 的 `DIMS["480"]` 由 (832,480) 改为 (640,384)、`DIMS["768"]` 由 (1344,768) 改为 (1312,736)，与 `video/tela.js` 实际输出一致（此前 480 档质量镜头 materialize 报「分镜帧数、帧率或分辨率不符合计划」）；同步把长片工程 `97fc7e89fdf4b7e143a3010bacca9e27` 的 `video_project.yaml` 9 个镜头 parameters 改为 640×384。垫片随每次桥接调用加载，无需重载插件。
- 2026-12-21 原型页改为 4 个 tab 并加「多参」悬停子菜单（用户要求）：`preview/video-redesign-3tab.html` 模式条改为 文生视频／首尾帧／**多参**／变清晰 —— ① 多参按钮外加深色 wrapper `#multiWrap`：只有多参被选中时，鼠标悬停按钮右侧才出现向右三角 `#multiArrow`（`.show`），移开即隐藏；移到三角上三角旋转向下（`.down`）并弹出与按钮同宽的菜单 `#multiMenu`（数字人／剧情音频／人物替换／动作迁移／超长视频），鼠标下移可选、移开菜单即隐藏；点菜单项调用 `applyMultiSub` 更新模式标签（如「多参 · 人物替换」）并填入对应英文示例提示词；② 新增「变清晰」模式卡 `#clearCard`（原视频格/路径、变清晰方式 像素放大/潜空间放大/修脸去油、放大倍数），选该 tab 时隐藏提示词卡/画布/采样卡、生成按钮改「开始变清晰」；③ 已验证 4 tab 与菜单展开效果（headless Edge 截图模拟 open 态）、内联 script `node --check` 通过、91 个 JS 引用 id 全存在、标签平衡。纯原型页，浏览器刷新即可。
- 2026-12-21 原型页 `preview/video-redesign-3tab.html` 按 0.5.25 新参数全面加控件（用户「只要新增的都加」）：① 提示词卡加负面提示词 `--prompt-neg`；② 参考素材卡：继承程度映射 `--ref-tokens full/pcrg/codec`，加「参与方式」`--ref` 后缀 match/max/prompt、「只作用于」时间窗、参考图复用缓存 `--ref-cache` 开关；③ 新增「控制素材」卡（多图参考模式下显示）：控制图/控制视频 tile＋强度 `--controlnet`＋起止；④ 采样与输出卡：加「粗到细扩散」`--spectral`、「步数缓存」`--step-cache`、显存上限 `--vram-budget`、内存上限 `--ram-budget`、显卡占用 `--gpu-limit`、精修驻留 `--refiner-residency`；采样器补 7 种；加「引导方式」`--guidance`、「层跳过」`--slg`；音轨「锁对白」改为「用指定音频文件」`--audio path[:start-end]`；导出改为 `--video-codec`＋`--video-preset`＋`--crf`；加「参数记录」`--metadata`、实时预览 `--preview`、预览缩放 `--preview-scale`、三开关 `--strict-fastpath/--swiglu-quant/--spark-reblock-reuse`；⑤ 新增「后期」卡：高清放大 `--upscaler`（像素放大 SeedVR2）/`--latent-upscaler`（潜空间放大）＋倍数/细节/每 N 帧/改写幅度；⑥ 模型与组件卡：引擎路径改 v0.5.25-sm75-cu134，加「文本编码器」`--text-encoder`、「引擎预设」`--preset`、「风格拨盘」`--dial`、「溢出缓存」`--spill-dir`；⑦ 新增「输出与复现」卡：`--from`、`--name`；⑧ 结果操作条加「配音 `--dub`」；时间线加续接设置（`--extend` 帧数/不接原声/柔和过渡）；🩺 体检文案更新为 0.5.25 数据。验证：内联 script `node --check` 通过；79 个 JS 引用 id 全存在；div/select/option/label/textarea 标签全平衡。纯原型页，刷新浏览器即可看到。
- 2026-12-21 切换 tela 引擎到 v0.5.25-sm75-cu134（用户确认）并清理：`video/tela.js` 的 `telaDefaults` binary/cache/outputDir 改为 `D:\AI\tela\v0.5.25-sm75-cu134\…`，cudaLib 改为该目录 `bin`（CUDA 13 的 cudart64_13/cublasLt64_13 在 bin）；`--quant text=int4` → `text=int8`（0.5.22+ 的 int4 需要预构建 W4A8 文件，本机没有）。重载插件一次后 `tela_status`/`tela_doctor` 实测：binary 路径正确、binary_present=true、ok=true、gpu RTX 2080 Ti (sm_75) supported、build CUDA 13.4 / l2_hints=on / archs=75、codec_gazer=on。清理：删除 `D:\AI\tela` 下 v0.5.25-sm75（cu128）、bench、buildtest、dl、releases、build.yml.keep 及旧 CI 日志；保留 v0.4.27、v0.5.25-sm75-cu134、ci-build（含 build.yml、monitor-cu134.ps1、README.md）。
- 2026-12-21 cu134 云编译成功：CI 用 CUDA 13.4.3 + `-DCMAKE_CUDA_ARCHITECTURES=75` 编出 tela v0.5.25，装到 `D:\AI\tela\v0.5.25-sm75-cu134`（zip 427MB，27 文件）；doctor 报 `RTX 2080 Ti (sm_75) … supported | driver=13.5/rt=13.5`、`build CUDA 13.4 | l2_hints=on | archs=75`、exit 0。同参数 5 秒实拍（640x384 / 120 帧 / seed 4242 / 6 步 / text=int8）：冷 56.1s、热 48.2s（DiT 35.9 + 解码 6.5，峰值 14.88GiB），对比 cu128 热 48.6s、0.4.27 热 50.8s；产出 124 帧 / 5.17s h264+aac，抽帧正常。插件仍指向 0.4.27。
- 2026-12-21 纠正：0.5.25 支持 `--quant text=int8`（默认 auto 即 int8，读 `qwen3vl_32b_minimax_h3_int8_convrot.safetensors`）：实测首次 57.3s（其中文本编码 8.7s，渲染 56.0s）、热缓存 48.6s、峰值显存 14.88GiB、出片正常；之前报错是沿用 0.4.27 的 `text=int4`，0.5.22+ 该值改指预构建 W4A8 文件 `qwen3vl_32b_minimax_h3_int4.safetensors`（本机没有），不是引擎不支持 int8。另已起 CI 编 CUDA 13.4.3（cu134）sm_75 版，将装到 `D:\AI\tela\v0.5.25-sm75-cu134`。
- 2026-12-21 引擎实拍对比（同参数 640x384 / 120 帧 / seed 4242 / 6 步 / text 量化）：v0.4.27 渲染 45.1s（DiT 36.2 + 解码 8.5），v0.5.25-sm75 热缓存 47.8s（DiT 36.4 + 解码 6.5，峰值显存 14.88GiB，cuda_graph 开）；两者均输出 124 帧 / 5.17s / h264+aac，画面正常（抽帧核对）。v0.5.25-sm75 注意：`--quant text=int4` 会报缺 qwen3vl_32b_minimax_h3_int4.safetensors，需改 `text=w4a16`，首次冷缓存约 99s 生成 14.2GB text-w4a16 缓存。结论：速度持平，插件暂留 0.4.27，0.5.25-sm75 备用（`D:\AI\tela\v0.5.25-sm75`）。测试产物在 `D:\AI\tela\bench`。
- 2026-12-21 引擎：用 GitHub Actions（私有仓 caogen1207/tela-sm75-ci，CUDA 12.8 + `-DCMAKE_CUDA_ARCHITECTURES=75`）编出 tela v0.5.25 的 sm_75 版，已装 `D:\AI\tela\v0.5.25-sm75`（832MB）；`tela doctor` 报 `RTX 2080 Ti (sm_75) … supported`、`build CUDA 12.8 | archs=75`、exit 0、codec_gazer=on。插件仍指向 `D:\AI\tela\v0.4.27`（abi v2 兼容 + 社区 sm_75 补丁未验证等效），切不切等一次同参数实拍对比。
- **2026-12-21** · 原型第二版加**草稿 320 清晰度档**（用户「先只做第一组」）：`preview/video-redesign-3tab.html` 四处联动——① 「清晰度」下拉加 `320`（横 512×320／竖 320×512／方 448×448）并给该下拉加 `data-tip`（说明草稿快约 35%、同一句话换清晰度引擎不重编码文本，所以先草稿挑画面种子再换大档）；② 「模型预设」下拉加 `草稿 320`（`PRESETS.draft320 = size320/6步/fast/balanced`）；③ `SIZE` 表加 `'320'`（base 30.3、vram8 6／vramInt8 11）；④ 选 320 时 `#vidResActual` 追加黄字「草稿档：挑好画面和种子后换 480/768 出成品」。默认选中项显式写回 `480`／`fast480`（加了 `selected`，避免新档变默认导致出图变糊）。按 `estimate()` 公式核对：5 秒片 320 档 25.8s／480 档 39.6s／768 档 227.8s（草稿比 480 快 34.8%，与 tela README 的「512x320 比 640×384 快约 35%」一致）。验证：内联 script `node --check` 通过。纯原型 UI，浏览器刷新即可，不涉及插件后端、无需重载。
- **2026-12-20** · **修掉上一条记录的待办：tela 路径全部改指 `D:\AI\tela\v0.4.27`**（用户确认「按你的建议执行」后执行）。① `video/tela.js` 的 `telaDefaults`：`binary` / `cache` / `outputDir` / `cudaLib` 四项由已移走的 `D:\tela\…` 改为 `D:\AI\tela\v0.4.27\…`（`models` / `ffmpegDir` 不变）；② `lib/index.js` 六处硬编码不再各自写死路径，统一回落到 `tela.telaDefaults`（L2944-2948、L2953、L7243、L8035、L8047），消除「改了默认值但别处还写死」的隐患；③ 引擎目录内 `启动.bat`／`_render_test.bat`／`_serve_test.bat` 的 `TELA_ROOT`／PATH／cache／out／`cd /d` 同步改新路径（按 GBK 936 原地改写避免中文乱码，原文备份在 `D:\AI\tela\v0.4.27\_bak_paths\`）；④ 原型页 `preview/video-redesign-3tab.html` 的「引擎」「输出目录」默认值与悬停说明改新路径，并把「官方已发到 0.5.x」更正为「官方 0.5.25 预编译包实测无 sm_75 内核，本机用社区 sm_75 构建的 0.4.27」。验证：插件内 `D:\tela` 残留 0 处；`node --check` 三个 JS 全过；新路径四项实测存在。另：按 safetensors 头部 `data_offsets` 自检，`pika_h3_flex_fl2va_v1_bf16`（1865.55MB / 416 张量）与 `minimax_h3_fl2va_pruned_int8_convrot`（19998.91MB / 932 张量）均判定**完整**，故删掉两个失效的 `.aria2` 控制文件（`models\loras\minimax h3\`、`models\diffusion_models\`）。生效方式：改 `lib/`＋`video/` → 插件重载一次（关→开，已重载）；原型页刷新浏览器即可。
- **2026-12-20** · **tela 引擎位置与版本现状核查（无代码改动，但影响生视频）**：用户已把引擎从 `D:\tela` 移到 `D:\AI\tela\v0.4.27`（含 `bin`/`cudalib`/`cache`/`out`/`presets`/`assets`，16.66GB）。按用户要求下载官方最新包并解压到 `D:\AI\tela\v0.5.25`（`tela-windows-x86_64-cu134.zip`，460.2MB，SHA256 `615f7e5f…4b80f` 校验通过；zip 已删）。**实测结论：官方 0.5.x 预编译包跑不了本机 2080 Ti**——`tela doctor` 原话 `gpu RTX 2080 Ti (sm_75) | no_kernel_image (built for [86,89,120]; rebuild with -DCMAKE_CUDA_ARCHITECTURES=75)`、`build CUDA 13.4 | archs=86,89,120`，exit 1；二进制里 `sm_75` 命中 0 次、`sm_86/89/120` 各 63/63/71 次。对照社区版 `wawo-123/tela-rtx20xx-sm75` 的 0.4.27：`sm_75` 命中 41 次、`blas_sm75` 15 次，是当前唯一可用的 sm_75 Windows 预编译包（其仓库有完整源码与 release.yml）。0.5.25 认本机四个 H3 权重（abi v5，标 image+video+audio），也有 `codec_gazer=on` 与自带 avcodec DLL，卡在缺 sm_75 内核这一件事。不本机编译的升级路子：社区现成云编译配方 `zhenlove/tela-sm75-build/.github/workflows/build.yml`（拉上游 tag、装 CUDA 12.8、MSVC、`-DCMAKE_CUDA_ARCHITECTURES=75`，产物 artifact `tela-windows-sm75-cu128`），改成 v0.5.25 后可在 GitHub Actions 编译好下载。**待办（尚未执行，需用户确认）**：`video/tela.js:15-19` 与 `lib/index.js:2944-2953/8035/8047` 仍硬编码 `D:\tela\bin|cache|out|cudalib`，目录已移走 → 现在点「生成视频」会失败，需要改指 `D:\AI\tela\v0.4.27\…`（或新的 0.5.25-sm75），改 `lib/`＋`video/` 要重载插件一次。手动跑 tela.exe 必须把同目录的 `cudalib`（0.4.27）或 `bin`（0.5.25，内含 cudart64_13/cublasLt64_13）加进 PATH，否则报缺 DLL（exit `0xC0000135`）。
- **2026-12-20** · 新增**第二版生视频原型（按用户新要求）**：`preview/video-redesign-3tab.html`（浏览器直接打开）。变化：① 模式段只留 **3 个 tab**——文生视频／首尾帧／多图参考；「首尾帧」tab 内是两个格子（首帧、尾帧），**放哪格自动判定子模式**（只首帧＝首帧模式 I2VA、只尾帧＝尾帧模式 L2VA、两个都放＝首尾帧模式 FL2VA，卡头实时显示当前是哪一种）；「只给尾帧」并入首尾帧，不再单独占 tab；② **排版风格照抄生图页**：同一套 CSS 变量与配色、顶栏 tabs（图像/视频/音乐/语音）、fcard 卡片、label 与控件同行、`.hint` 小标签与 `.foot-note` 隐藏、`ref-grid`/`ref-tile`/`ref-add` 方形素材格（＋/−/⟳、长按 0.4 秒拖动排序）、❖ 提示词案例下拉、`.switch` 开关、`.pathcell` 路径框（只显示文件名、悬停看全路径）、stage-toolbar/stage-canvas/stage-info、分镜时间线 `.tl-shot`、生成按钮下方 `#vidStepsBox` 实时步骤、`hover-tip` 悬停说明、`studio-toast` 底部提示；③ 参数照抄生图页习惯：「采样与输出」accent 卡片右上角「模型预设」下拉（极速 480／极速 768／均衡 480／高质量 768／自定义）一键配好清晰度＋步数＋加速，非自定义时步数滑条禁用、采样器与 shift 隐藏；「画布」卡含时长滑条＋方向（横/竖/方）＋清晰度，`#vidResActual` 那行回显**实际输出尺寸 · 帧数 · 实际秒数 · 预计耗时 · 预估显存**；④ 生成按钮生成中变成「停止生成」（同生图页 armStop 手感），舞台内覆盖进度条＋阶段色点；⑤ 只有 5 个真参数组、无折叠、无假字段。仍为**模拟**（不调用 tela、不占显存），未接进 `ui/studio.html`，等用户确认后再实装。上一版原型 `preview/video-redesign.html` 保留作对照。
- **2026-12-20** · 新增**生视频 UI 重设计原型**（独立预览页，不影响插件运行）：`preview/video-redesign.html`，浏览器直接打开即可预览。依据＝本机 tela v0.4.27 体检结果＋tela 官方 CLI 能力表（详见 Mnemon 项目笔记「tela 本机引擎现状」）。要点：① 模式段改回引擎真实的 5 种（文生视频／首帧动画／首尾帧／只给尾帧／多参考），「视频改视频、人物替换」降级为多参考里的用法快捷键；② 参考素材改「资产卡」（图／动作视频／音色，自动编号 `<Picture N>`/`<Video N>`/`<Audio j>`，可删换、长按 0.4 秒拖动排序，只追加不清空）；③ 提示词按 H3 官方三段 ＋ 台词 ＋ 画面内文字，带镜头词（运动×幅度×速度）与案例库 ❖；④ 参数只留真实生效项：时长（回显帧数 5+17k 与实际秒数）、画幅×清晰度（含竖屏）、加速模式（`--spark`/`--step-cache`）、精度显存档（`--quant`/`--vram-budget`）、常驻引擎（`tela serve`）、音轨（`--audio generate|forced|none|文件:起止`）、采样（质量档 `--sampler/--steps/--cfg/--shift`）、种子默认随机、批量（`--guides`）；⑤ 删假字段：N 段拼接、CRF、文本编码缓存、「高级参数」折叠、假分镜时间线；长片改「续接下一段 `--extend`」按钮＋真分镜队列；⑥ 右侧实时步骤框（启动引擎→载入权重→编码文本→采样 x/y→解码帧→合成音轨→编码 MP4→入库）＋真实信息栏＋结果操作条（再抽／复制／续接／取帧去生图／高清放大／下载／全屏）。页内「🔧 看参数映射」列出每个控件对应的 tela 参数及调高调低的好处坏处，「🩺 体检」显示本机实测（2080 Ti sm_75、显存 20.6GB 可用、内存仅剩 5.4GB、盘上另有 INT8 19.5GB 权重未用）。「生成视频」为**模拟**，不调用 tela、不占显存。尚未接入 `ui/studio.html`，等用户确认后再实装。
- **2026-12-20** · 主界面右上角 ⏏ 卸载模型去掉两个弹窗：不再弹 `confirm('卸载当前模型以释放显存？…')` 确认框，也不再弹 `alert('模型已卸载，显存已释放。')`／失败 alert；点一下直接卸载，结果改用页面底部已有小提示 `showToast`（成功显示「模型已卸载」，失败显示「卸载失败：原因」），showToast 自动消失时长由 2200ms 统一改为 2000ms。纯 UI（ui/studio.html），刷新创作页生效。**提交 `5b8a28f`／记录 `cc165d6` 已推送**（此前 github 连接被重置导致积压，2026-12-20 随 `ec22658` 一并推送成功，远端已到 `ec22658`）。
- **2026-12-20** · 后台生成的「停止」改为立即中断＋卸载模型：单张后台生成也显示「⏹ 停止」按钮（原来单张隐藏）；点击后 batchStopping 生效并调用 `fireBatchStop()` —— 先 action cancel 取消当前任务，再 action unload 卸载模型，步骤框显示「已停止：当前生成已中断，模型已卸载（显存已释放）」，轮询循环立刻退出（最多再等 20s），不再把用户主动停止计入失败清单。后端 Worker 新增 `comfyChildren`(id→桥接子进程)、`comfyStop`、`comfyCancelled`：本机 ComfyUI 模式的 `/v1/cancel` 直接杀该任务的 comfy_bridge 子进程并标记 cancelled（没有内置取消接口，原路径会 fall through 去 ensure 反而重启 ComfyUI）；`/v1/unload` 在杀 ComfyUI 前先杀所有桥接子进程并置 comfyStop，阻止 ensureComfy 自动重拉；桥接退出/启动失败时保留 cancelled 状态不改写为 failed。UI刷新＋lib需重载插件（已重载）。**提交 `88af491` 已推送**：首次 push 因 github.com 443 连接失败（重试 2 次失败），随后重试成功（远端已到 `72dd868`）。
- **2026-12-20** · 资产库单卡「直接生成（后台）」接入与批量同款底部悬浮步骤框：调用 runBatchPending([name],{single:true})，标题「⚡ 后台生成 · 单张」，实时显示阶段/色点轨道/用时/当前文件/成功失败，单张时隐藏「停止后续」（已被上一条取代：现在单张也显示停止按钮），完成或失败显示总结与失败清单、可关闭，结束后刷新资产库。同时修复检查发现的问题：单卡生成原先不写入 batchRunning 导致可与批量并发重复提交（现共用运行锁，运行中单卡/批量入口都隐藏或拦截）；单卡「直接生成（后台）」原先对非图像待生成项也显示但后端仅支持图像（现仅图像分类显示）；单卡成功后刷新原先只刷新某一种容器，可能更新错列表（现统一 rerenderAssets）。纯 UI（ui/studio.html），刷新创作页生效。
- **2026-12-20** · 修复批量后台生成「生成图未落盘到资产库」：applyAssetOverwrite 误把 overwrite 指向的媒体文件本身删掉（basename(overwrite)!==stem 判断错误），后台生成图写入后立刻被删导致报错；去掉该删除；悬浮步骤框失败时不再用轮询 phase 冒充失败阶段（避免显示假的「卡在：采样」）。lib需重载插件；UI刷新。
- **2026-12-20** · 批量后台生成增强：底部改为悬浮实时步骤框（与生图步骤同款主行/色点轨道/每秒计时，含第N/M张、当前文件、成功/失败数、停止后续、完成总结与失败清单、关闭）；运行中轮询 state 追踪活动任务阶段；修批量菜单仅图像分类显示后台生成、运行锁防重复、按张刷新资产、切分类清批量选择、失败原因不再吞；lib 待生成路由补尺寸16倍数/256–2048、步数1–60、CFG1–10、Turbo步数8、提示词≤16000校验。lib需重载插件；UI刷新。
- **2026-12-20** · 资产库待生成JSON：在 D:\资料\AI素材\图片 新建10个待生成侧车JSON（分镜·中秋九宫格、人像·温室植物学家、海报·霓虹招牌、排版·白板校准笔记、图标·云启应用图标、场景·月光餐馆、场景·折叠梦境城市、场景·雨夜赛博小吃摊、场景·鬼屋人像、人像·黑白窗边）；克隆 config/图像_t2i.json 全字段（Turbo 8步/CFG1/linear/配置模型路径），按题材设 1:1/16:9/A4 尺寸，imgNeg 置空满足 Turbo 校验，写 imgTitle/title 与独立种子；同时把5条偏短模板提示词补写更丰富。纯 UI，刷新资产库即可。
- **2026-12-20** · 参考素材区排序：全部模式（参考图≥2张时）鼠标左键长按约0.4秒激活拖动，拖动显示插入前/后高亮，松手重排 imgRefList 并立刻按从左到右、从上到下刷新 image1、image2… 编号；顺序随时保存、提交的 source_image_ids 同步；Esc/pointercancel 取消；参考图 img 禁用原生拖拽/选择，标题提示“长按拖动排序”。纯 UI，刷新生效。
- **2026-12-20** · 资产库 ☰ 菜单：全屏资产库与页内图库工具栏的缩略图 −/＋ 收进 ☰ 圆角方形菜单按钮，并新增一级菜单「图片对比」；图片对比先点一张标为 A 再点一张标为 B（卡片显示 A/B 徽标），对比界面支持拉帘对比/左右并排切换、A/B 标识及文件名/尺寸/提示词，Esc 或关闭退出；仅图片分类显示。纯 UI，刷新生效。
- **2026-12-20** · 资产库批量管理右键菜单：新增「去多图参考（N 张）」把选中已生成图片追加到多图参考并跳转（直接引用资产库文件、不清空、不改提示词）；「批量后台生成」只在选中项含待生成（有JSON无图）时显示，全是已生成图片时隐藏。纯 UI，刷新生效。
- **2026-12-20** · 资产库右键单个图片新增「去图生图 / 去图像编辑 / 去多图参考」：切换对应模式并只追加到参考素材（不清空、不改提示词、不做任何提醒）；资产库图片直接用 lib:<文件名> 引用输出目录「图片」下的文件，不额外上传副本；前端参考图缩略图/蒙版底图支持资产库URL；lib runComfy 校验放行 lib 引用（仅本机 ComfyUI 模式，其它模式明确报错）；bridge stage_image 直接读取资产库文件并转 PNG 送入 ComfyUI。lib需重载插件；UI刷新。
- **2026-12-20** · 图像预览鼠标操作：主预览区禁用图片原生拖拽（draggable=false/-webkit-user-drag:none），滚轮缩放沿用并提高可用性，鼠标左/中/右键按住均可平移（右键未拖动时保留菜单）；全屏查看器同步支持左/中/右键平移并屏蔽右键菜单。纯 UI，刷新生效。
- **2026-12-20** · 图像预览增强（3 agent 并行模块合并进 studio.html）：批次1 全屏查看器（滚轮缩放/拖动/双击/触屏/键盘、缩放百分比、⤢全屏、⤓下载、复制图片）；批次2 真实信息栏（实际宽高/步数/CFG/种子/用时/时间，参数改动不覆盖、移除假“中断”）、种子徽标仅真图显示、透明图棋盘格底、空状态；批次3 结果操作条（复制提示词/复制图片/复用参数/作为参考图/编辑此图）＋批量缩略图点击切换与高亮。纯 UI，刷新生效。
- **2026-12-20** · 提示词案例大扩充：从官方示例归档与 GitHub 精选整理 62 条新模板（文生图+30、图生图+2、图像编辑+23、多图参考+7），全部中文提示词（原英文透明模板也改中文），共 80 条且无重名；封面查询上限 30→200。UI刷新；lib需重载插件。
- **2026-12-20** · 提示词案例封面：模板短标题写入 imgTitle（隐藏字段/配置/侧车 JSON）；生成时图片与同名 JSON 按短标题命名、撞名 -001…（无短标题回退时间戳）；手动改提示词清空短标题；菜单每项左侧加缩略图（按短标题查最新序号，完整比例 contain，无图显示待生成的占位；新增只读接口 studio-case-cover）；四个模式通用。lib需重载插件；UI刷新。
- **2026-12-20** · UI：提示词案例菜单改为点击展开、点击外部或按 Esc 关闭（去掉悬停展开）；点模板直接填入，不再弹确认框。纯 UI，刷新生效。
- **2026-12-20** · UI：提示词框右上角 ❖ 改为按模式切换的提示词案例菜单（文生图/图生图/图像编辑/多图参考各 3–5 条，移除原 5 个通用模板）；悬停预览全文、可复制、点击填入（有内容先确认，默认占位文本不弹），透明/多图案例附提示；随模式切换自动刷新，不切页。纯 UI，刷新生效。
- **2026-12-20** · 修复图生图等步骤只能走到一半：bridge 的 WebSocket 用 clientId=每任务唯一id（dsh-studio-<id>）并与 POST /prompt 的 client_id 一致，之前用 client_id 参数且不匹配导致 ComfyUI 事件全被丢弃；补收 progress_state；job.json 加锁原子写＋重试；UI 采样格改名「采样」并显示 共N步/X/Y步。bridge每任务现取；UI刷新。
- **2026-12-20** · UI：去掉选模型预设时自动切换模式页（applyModelPreset 不再调 __switchImgMode），只填 checkpoint/步数/CFG/调度器/生成模式参数，停留在当前模式。纯 UI，刷新生效。
- **2026-12-20** · 修复冷启动步骤不显示：UI阶段名去空格匹配、queued时优先按phase推进、条件格缺失回落下一格；后端冷启动实时上报boot_detail（启动进程/等端口/端口就绪）并对齐"ComfyUI启动"；点击占位即带计时。lib需重载插件；UI刷新。
- **2026-12-20** · UI：单张计时器——点击生图起计时每秒刷新主行追加已用时Ns，批量每张重置。纯 UI，刷新生效。
- **2026-12-20** · 步骤补全LoRA与参考图真实节点：bridge映射LoraLoader→LoRA加载、LoadImage/ImageScale/VAEEncode→参考图准备；UI加LoRA加载条件格。bridge每任务现取；UI刷新。
- **2026-12-20** · bridge：提交前等ComfyUI端口就绪最多60秒（消除冷启动竞态10061失败）；监听线程移到POST前以免漏首节点。bridge每任务现取，不用重载。
- **2026-12-20** · UI：其它模式过程展示修复：点击即显示步骤框占位（全模式一致）；校验拦截原因写入imgFoot可见；turbo负向词清空改用推断modeVal。纯 UI，刷新生效。
- **2026-12-20** · UI：四个面板生成按钮点击后红底白字直到出图（成功/失败/停止复位原色）；步骤提示全模式共用（图生图/编辑/多图含参考图准备阶段）。纯 UI，刷新生效。
- **2026-12-20** · 修复步骤框停在加载文本编码模型：bridge 阶段映射改按节点id查工作流图取类型名＋子串匹配（TextEncodeQwenImage21/SamplerCustomAdvanced等自定义名）。bridge每任务现取，不用重载。
- **2026-12-20** · 修复完整版生图卡死：隐藏模式下拉无option写不进quality致空image_mode（bridge报Unknown image mode）；modeVal空值按checkpoint路径推断；预设切换同步切参考段；后端空image_mode默认quality；run.log加submit回执行。lib需重载，UI刷新。
- **2026-12-20** · 全阶段透传＋步骤框两段式重设计：后端报ComfyUI启动/冷启动标志/资产入库phase/失败定位；bridge报参考图/LoRA准备、排队位、缓存命中、失败定位；UI主行(当前阶段＋步数/排队/缓存/用时)＋单行色点轨道，条件阶段动态插入。lib需重载插件；bridge每任务现取；UI刷新。
- **2026-12-20** · bridge＋UI：bridge 监听 ComfyUI /ws 上报子阶段 phase/step（文本编码模型/文本编码/生图模型/采样/VAE/保存），步骤框按 phase 精确分阶段。bridge 每任务现取无需重载；UI 刷新生效。
- **2026-12-20** · UI：步骤框改单行横向滚动八阶段（检查参数→POST提交→加载文本编码模型→文本编码→加载生图模型→采样n步→VAE编码→保存图片）；停止按钮实时显示「停止（正在生图 X/Y）」。纯 UI，刷新生效。
- **2026-12-20** · UI：生图按钮点击后立即变「停止」且任意时刻可点，去掉「提交中/生成中」中间态；成功/失败/停止后才变回「生成图像」。纯 UI，刷新生效。
- **2026-12-20** · 修复残留：语音失败补 disarmStop；停止视频发 cancel 取消后端；音乐进行中标签加停止守卫；settle 去重复 disarmStop。纯 UI，刷新生效。
- **2026-12-20** · 修复：补回三处轮询调用 pollImage/pollJob/pollMusic（加停止按钮时被吞掉，致提交后不轮询、按钮卡住、互斥锁不释放）。纯 UI，刷新生效。
- **2026-12-20** · 后端：ComfyUI 启动等待循环句柄被并发清空时自动重拉一次（不再直接失败），配合空闲卸载避让任务，解决点生成后久等不出图。后端改动需重载插件生效。
- **2026-12-20** · 后端修复：ComfyUI 启动等待循环空句柄加守卫（停止/空闲卸载后不再报 null exitCode）；空闲卸载在有任务或启动中时延后不杀进程。后端改动需重载插件生效。
- **2026-12-19** · 停止增卸载：图像停止在取消回执后追加 unload 请求，本机模式结束 ComfyUI 进程（加载立即终止＋显存释放），远程模式释放远程模型。纯 UI，刷新生效。
- **2026-12-19** · 修复停止函数：修回 $() 取元素（此前丢 $ 致点停止中途报错不复位）；图像停止改为等后端取消回执后再复位按钮。纯 UI，刷新生效。
- **2026-12-19** · 停止按钮＋跳转不自动生图：① 资产库跳转后生成按钮直接可用、不再改参数自动生图；② 图像/视频/音乐/语音生成中按钮变「停止」，点击停止（图像走后端 cancel，其余停轮询复位 UI）。纯 UI，刷新生效。
- **2026-12-19** · 修复＋调整：① 资产库跳转统一切到文生图界面（loadIntoImagePanel 固定 wantMode=t2i）；② 修 TDZ：imgSegMode 从载荷字面量移到 segMode 声明之后赋值，恢复生成按钮响应。纯 UI，刷新生效。
- **2026-12-19** · 资产命名重构：普通生成图片按 YYMMDD-HHMMSS 时间戳命名＋同名侧车 json；资产库跳转新图按源 json 短标题命名、源 json 改名复用不新建、参数改动覆盖回写、缺键按界面配置补全；侧车配置按四模式分别读取；撞名 -001 递增；前端 payload 加 imgSegMode。涉及 lib/index.js、ui/studio.html。后端改动需重载插件生效。
- **2026-12-19** · 修复：markdown 替换丢了六个 data-tip 的闭合引号致整页结构错乱；整行重建六条提示，属性内换行改用 &#10; 实体避免多行属性。
- **2026-12-19** · A4 组加半尺寸：RATIO_SIZES a4 组增 720×1024 竖 / 1024×720 横（A4 横竖的约一半，16 倍数），SIZE_NOTE 加备注。
- **2026-12-19** · 悬浮框 markdown 排版：新增 mdToHtml 渲染器（**标题**/－列表/空行分段），tip 改 innerHTML 渲染；六个 data-tip 改 markdown 源码；新增 .tt-h/.tt-ul/.tt-li/.tt-gap 样式。
- **2026-12-19** · 常用尺寸加半尺寸档：16:9 组加 960×544、9:16 组加 544×960（1080p 横竖的精确一半，16 倍数），SIZE_NOTE 加备注。
- **2026-12-19** · 补：RATIO_SIZES 补回 4:5 组并加 a4 组（1424×2016 竖 / 2016×1424 横），A4 比例档常用尺寸齐备。
- **2026-12-19** · 比例加 A4 档：`ui/studio.html` 比例下拉加「A4 纸张」(a4)，RATIO_SIZES 增 a4 组横竖两档 1424×2016/2016×1424（16 倍数、≤2048，比例≈0.706 贴近 A4 的 0.707），SIZE_NOTE 加「A4 竖版/横版」备注。
- **2026-12-19** · 常用尺寸加社媒档：RATIO_SIZES 增 1088×1088/1920×1088/1088×1920 与 4:5 组 1088×1360，比例下拉加竖屏 4:5；SIZE_NOTE 备注表让选项带「≈1080p 方图」等大白话标注（option value 仍纯 W×H）。
- **2026-12-19** · 修复：步骤框提交 off-by-one 重复了一行 `function pollImage(ids){`，括号错配致整页 JS 语法错误（模式切换全失效）；删除重复行恢复。
- **2026-12-19** · 生成步骤显示框：`ui/studio.html` 生成按钮下新增 `#imgStepsBox`，轮询时按后端 phase/step 渲染五阶段清单（排队/加载模型/采样第n/m步/保存图片/完成，✓▶○ 标记＋已用时），settle 时清空。纯 UI，刷新创作页生效。
- **2026-12-19** · 悬浮提示统一排版：六个 data-tip（四模式 TAB＋变体/编辑）重排为「标题行＋分行要点」格式（hover-tip 为 pre-wrap），推荐参数以 · 项目符号分行，去除长段落堆叠。纯 UI，刷新创作页生效。
- **2026-12-19** · 参考方式悬浮提示追加推荐参数：`ui/studio.html` 变体/编辑两项 data-tip 换行追加 B站实测推荐值（变体：变化幅度 0.3–0.5 保构图 / 0.6–0.7 中等 / 0.8–0.9 重画，CFG turbo 1.0、quality 2.5；编辑：步数 20、CFG 2.5、一致性 LoRA 中档背景误差降约 45%）。hover-tip 为 pre-wrap 可显示换行。纯 UI，刷新创作页生效。
- **2026-12-19** · 方向下拉增四档比例：`ui/studio.html` `#imgOrientSel` 加 横屏4:3(r43)/竖屏3:4(r34)/竖屏2:3(r23)/横屏3:2(r32)，`ORIENT_RATIO` 同步扩展，百万像素档按新比例计算尺寸。纯 UI，刷新创作页生效。
- **2026-12-19** · 常用尺寸扩充高分辨率档：`ui/studio.html` RATIO_SIZES 每比例追加高分辨率尺寸（1:1+1920²；16:9+1792×1008/2048×1152；9:16+1008×1792/1152×2048；4:3+1920×1440；3:4+1440×1920；3:2+1728×1152/2016×1344；2:3+1152×1728/1344×2016），全部 16 倍数且 ≤2048（后端硬约束，1080×1920 因 1080 非 16 倍数不可用）。纯 UI，刷新创作页生效。
- **2026-12-19** · 默认负向提示词＋提示词快捷菜单「追加高清提示词」：四模式 `#imgNeg` 默认填官方负向模板（写入 `config/图像_<模式>.json`，键缺失时 `cfgFromBackend` 回落 `DEFAULT_NEG`）；提示词悬停菜单新增「追加高清提示词」项，点击在提示词末尾换行追加「超清，4K，电影级构图」；turbo 档提交守卫：`#imgMode=turbo` 时负向词不提交（`qwen_workflow.py` turbo 校验拒收非空负向）。纯 UI，刷新创作页生效。
- **2026-12-19** · 画布块新增「比例 + 常用尺寸」联动下拉：`ui/studio.html` 自定义尺寸下加 `#imgRatioSel`（比例 7 档）与 `#imgSizeSel`（常用尺寸）；未选比例时右侧列全部尺寸，选比例后只显示该比例尺寸；选尺寸自动填入宽高（宽高仍可手改）；尺寸表 7 比例 × 每比例 4 尺寸，全为 16 倍数且在 512–2048 内；持久化按模式落盘，挂钩 collectCfg / cfgFromBackend / applyCfg / cfgValuesObj / schedulePendingSync / syncBackendConfig / 模式切换同步 / 中文标签表（新字段 `imgRatioSel`、`imgSizeSel`）。纯 UI，刷新创作页生效。
- **2026-12-19** · 提交进 awesome-dsh-plugin 插件列表：仓库加 `dsh-plugin` topic；fork `awesome-dsh-plugin/awesome-dsh-plugin` 后建分支 `add-multimedia-creation`、写入 `data/plugins/caogen1207__multimedia-creation.yml`（category `vision`）、开 PR [#24641](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24641)。仓库未满 1 天，CI 年龄检查稍后自动重跑达标。
- **2026-12-19** · 发布配套：① files 白名单补入运行时必需文件 ui/studio.html、ui/studio-config.json、backend/comfy_bridge.py、backend/voice_tts.py（`956e5ec`）；② 建 GitHub Release `v3.1.4`（TGZ + SHA256SUMS）；③ 新增市场索引 `index.json`（git 源指向 `956e5ec`，commit `3ec8ab0`），DSH 索引源地址 `https://raw.githubusercontent.com/caogen1207/multimedia-creation/master/index.json`。
- **2026-12-19** · 发布到 GitHub：装 gh CLI 并登录 **caogen1207**；建**公开**仓库 `caogen1207/multimedia-creation`，提交并推送全部代码（commit `78bb260`，branch `master`）。git 身份 = caogen1207 + noreply 邮箱；.gitignore 加 `__pycache__/`。仓库用户名最终为 caogen1207（非 DSH）。
- **2026-12-19** · package.json 仓库地址：repository/bugs/homepage 改为 `github.com/caogen1207/multimedia-creation`；`private` 保留 true（仅发 GitHub，npm 为可选进阶）。
- **2026-12-19** · README 重写为「多媒体创作」+ package.json 调整：README.md 按现有插件情况重写（图像/视频/长片/音乐/语音）；package.json 更新 description 与 files 白名单（移除已删的 AGENTS.md/CHANGELOG.md/README.en.md，加入 AGENT.md）。repository/bugs/homepage 待用户给 GitHub 仓库名后补。
- **2026-12-19** · 根目录 MD 整理：只保留 `README.md` + `AGENT.md`；`AGENTS.md`、`CHANGELOG.md`、`README.en.md`、`开发日志.md`、`开发主线.md` 的重要信息已汇总进本文件（第六节）后删除。
- **2026-12-19** · 移除 Blueprint：删工作区 `.blueprint`/`系统文档`，清插件 `.gitignore` 相关条目；本项目以后**不用 Blueprint 开发，备份改用 git 提交**。
- **2026-12-19** · 文件系统整理：删 `_archive` 备份（73 个）与 `docs\verification` 测试图（10 张）；`系统文档`/`.blueprint` 元数据合并回工作区。
- **2026-12-19** · 多图参考隐藏"参考方式"：`ui/studio.html` 给字段加 `imgRefModeField` id，`syncRefModeUi` 在多图模式时 `display:none`（内部仍固定 `edit`）。纯 UI，刷新页面生效。
- **2026-12-19** · 模型预设持久化修复：`ui/studio.html` 三处 values 对象补 `imgModelPreset`；各模式 `config/*.json` 补写 `imgModelPreset`。纯 UI，刷新页面生效。

- **2026-12-23** · Tela-H3-Director 交互复刻（多文件版）：新建 `tela-ui-study/tela-director/`（index.html + css/base.css + css/timeline.css + js/state·media·timeline·run·settings·main.js）。时间轴 1:1 复刻：控制器条（≡/测试2/1采2采/段4·5/净时长/帧号）、参数条（画布/时长17n+5/帧秒/种子/固定/图象/视角/接帧39帧）、二采锁定黄条、左槽（◀▶缩放·播放·上下一段·截帧·音频）、标尺右端（📁选版本 ⧉复制 ＋加段 🗑删段 🎵加音频）、片段轨（vN/M·缺1采红框斜纹·接帧灰条·选中蓝框）、绿色波形轨+虚线空段、蓝色播放头；快捷键空格播放/V切版本/Del删除；去掉顶部浏览器条。纯静态，双击 index.html 即可运行。
- **2026-12-23** · 视频页换成 Tela-H3 导演台 UI：把 `tela-ui-study/tela-director` 多文件应用移入 `ui/tela-director/`；`lib/index.js` 新增 `tela-director` 前缀路由（`/api/qwen-studio/tela-director/*` 静态服务，含 `..` 穿越防护）；`ui/studio.html` 的 `#panel-video` 用全屏 iframe 覆盖旧视频表单（旧 DOM 保留以兼容启动脚本 renderVidStructFields/setVidMode 等，视觉与交互已被新 UI 取代）；`package.json` files 加 `ui/tela-director/**/*`。含后端改动，需重载插件（关→开）一次生效。- **2026-12-23** · **图像页从 studio.html 拆出（纯搬家不装修）**：内联单 `<style>`/`<script>`（431+5993 行）改为 `ui/panels/` 四文件——common.css/common.js（跨页通用）＋ image.css/image.js（图像页专用），studio.html 只留 HTML 骨架与 4 个外链标签。拆分由脚本完成（workspace/_split_work/）：316 候选块→314 个通过 new Function 语法校验的完整块，两文件内保持原始相对顺序；"三明治＋相邻绑定吸收＋加载期传递闭包"定点审计保证 common.js 先加载且加载期冲突零残留（18 个图像页桥接函数如因页签恢复/资产库/状态栏加载期引用留在 common：currentSize/calcSize/setImgMode/showImage/renderThumbStrip 等）。CSS 413 条按 token 排他性分类（69 条图像页专用）。验证：拆分前后基线截图像素级一致、四页签 console 0 报错（音乐/语音用临时测试服务强制打开页签验证）。`lib/index.js` 新增 panels 前缀路由（/api/qwen-studio/panels/* 静态服务含 .. 穿越防护）；`package.json` files 加 `ui/panels/**/*`。含后端改动，需重载插件（关→开）一次生效。回滚标签：`pre-split-image`。
- **2026-12-23** · **音乐页/语音页从 common.js 拆出（build.mjs v3，同一套方法）**：`ui/panels/` 扩为 8 文件——新增 music.js（5 块 87 行）、voice.js（6 块 65 行）、music.css/voice.css（各 0 条规则：两页样式全部属于跨页通用类，留在 common.css）；common.js 从 4019 行缩到 3867 行；studio.html 加载顺序扩为 common→image→music→voice（713→717 行）；审计升级为"按文件秩"定点闭包，跨页加载期冲突零残留；6 个 JS 全过 node --check；JS 5993 行、CSS 431 行完整守恒。验证：对照拆分前基线，图像/音乐/语音页截图**像素级一致**、视频页 0 报错画面完好（仅动态显存计时数字不同）。无后端改动，无需重载插件，刷新创作页即生效。回滚标签仍为 pre-split-image。
- **2026-12-23** · **common.js 模块化（方案C：拆旧视频表单/资产库/上传）**：从 190KB 的 common.js(v3) 拆出 video-legacy.js（49KB/135 块：旧视频表单逻辑，正则种子+区间传播，页签切换块钉回 common）、assets.js（55KB/5 块：资产库·图库·对比查看器）、upload.js（7.5KB/9 块：参考素材上传）；common.js 瘦到 82KB（真正共用部分；recalc/applyShow/setStudioBusy/estVideo/openCrop 等 19 个桥接函数被加载期审计拉回 common）。加载顺序扩为 common→image→music→voice→upload→assets→video-legacy（studio.html 7 个 script 标签）。过程中修掉两个脚本 bug：①`#vid[A-Za-z]`+忽略大小写误吞 `#video` 把页签切换块抓进 video-legacy（改负向断言+钉块）；②build4 不幂等，重跑会读已瘦身的 common.js、且在多标签 HTML 上重复插标签导致 video-legacy 加载两次报 vidDraft 重复声明（输入改快照 common.v3.js + studio.v3.html，splice 改健壮扫描）。验证：7 个 panels 文件 200；四页签 console 0 报错；图像/音乐/语音页截图与拆分前基线像素级一致；视频页画面完好。JS 行合计 3867 守恒、四新文件全过 node --check。无后端改动，无需重载插件，刷新创作页生效。回滚标签仍为 pre-split-image。
- **2026-12-23** · **后端 bundle 模块化（第一阶段）**：查明 lib/index.js 实为 rolldown 产出的打包产物（8283 行，内嵌 89 段 //#region 原始模块标记，仓库无 TS 源码）。build6 脚本按 region 边界自动抽出 5 个自包含模块共 2067 行 → lib/modules/：vendor-deps.js（61KB/1668 行，semver·cross-spawn·which 等 56 块 vendored 三方代码，自带 rolldown-runtime 助手副本，__require 仅加载 node 内置模块）、resolved-config.js、client_creation-draft.js、image-import.js、generation-request.js；核心瘦到 6217 行。安全规则：只抽"顶层不引用核心私名、不碰 import.meta.url"的块；模块只向前 import（执行顺序=原 region 顺序，加载时序不变）；import/export 跨模块对账全部命中；全部过 node --check；image-dns 零导出被孤儿规则退回核心。package.json files 增补 lib/modules/**/*。本机无 node_modules，核心无法整体冒烟，5 个新模块单独 import 冒烟通过。回滚标签 pre-split-backend。本次改后端，需重载插件生效。
- **2026-12-23** · **修复后端拆分后插件启动失败**（右侧菜单创作入口消失，插件 fiberPhase=null）：根因在 vendor-deps.js 两处——①拆分器把 semver 内部局部变量 z 误配成假 import（@deepseek-ai/schemastery），插件子模块拿不到宿主裸包依赖注入，import 必炸；②rolldown runtime 副本引用 createRequire 却没生成对应的 node:module import，模块一加载就 ReferenceError。已在 build6 生成器层面修（裸包影子跳过 + 副本 import 自动补齐），重新生成后 5 个新模块单独 import 冒烟全部通过，入口与全部模块过 node --check。教训：拆分产物必须做"独立可加载"冒烟，不能只做语法检查。
