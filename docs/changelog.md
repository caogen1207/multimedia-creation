# Agent 变更记录归档

> 原 AGENT.md「七、Agent 变更记录」整体挪到这里。每次 agent 完成改动后**在本文件末尾追加**一条（日期＋改了什么＋涉及文件＋如何生效）。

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
- **2026-12-23** · **仓库目录大扫除（A+B+C）**：tela-ui-study(106MB)、tmp-panxxpan(含嵌套.git)、preview、qc_* 散图全部移出到 D:\AI\deepseek\refs\qwen-studio\；拆分/验证脚本转正为 scripts\split\（14 项，含 build4-6 与三份拆分报告）、历史 fix-*.ps1 进 scripts\archive\；docs 旧时点文档 15 篇进 docs\archive\；tela_cli.md→docs\tela-cli.md；config\*.json 脱离 git 跟踪（磁盘保留、gitignore）；AGENT.md 变更记录整体归档到 docs\changelog.md（AGENT.md 161→77 行，今后变更记录追加到 changelog）。插件目录磁盘占用约 124MB→9MB。lib/ ui/ 零改动，无需重载或刷新。commit ef766d7。
- **2026-12-23** · **新增沉浸创作模式**：创作页顶栏加 ⛶ 按钮（默认开）。开启时运行时收起 DSH 宿主左侧栏（sidebarCol）与右侧面板列表（panelList），创作占满主区；切走视图/关闭/pagehide 自动恢复（800ms 自检 + MutationObserver 300ms 防抖重贴 + 样式原值回填）。启发式选择器不写死哈希，官方升级最坏降级为"开关无效"不坏界面。新增 ui\panels\immersive.js；ui\studio.html 顶栏与 script 各 +1 行；后端零改动无需重载，纯 UI 刷新即生效。
- **2026-12-23** · **沉浸模式 v2（修"没收全屏"问题）**：v1 藏栏内内容导致三列网格留下空列黑条（截图实证）。挖宿主包确认外框=mP3x 三列网格（sidebarCol|centerCol|rightbarCol，列宽为 frame 行内 grid-template-columns，官方折叠也走 0 宽合法路径）。v2 改为运行时找到该 frame 把列宽覆写为「0px minmax(0,1fr) 0px」important，恢复用 removeProperty 回填；窄屏抽屉模式跳过；不再隐藏任何栏内内容。文件 ui\panels\immersive.js（重写）；纯 UI，刷新创作页即生效。
- **2026-12-23** · **沉浸模式 v3（仿 Blueprint 交互）**：进创作视图自动全屏（无按钮）；创作页左上「↩ 切回 DSH」按钮 → 恢复外框两栏并点击侧栏激活面板入口切回原视图（toggle 语义，含 2 层兜底与 suppress 防吞循环，重进创作自动复位）。删顶栏 ⛶ 开关；ui\studio.html 标题区+1 行、顶栏-1 行；ui\panels\immersive.js 重写。纯 UI 刷新即生效；调试后门 localStorage qstudio.immersive=0。
- **2026-12-23** · **切回 DSH v3.1**：截图反馈切回只恢复了外框、视图没切走（入口 toggle 语义不可靠），且按钮压住副标题。改用官方侧栏「解除固定」panelUnpin 按钮作首选退出动作（entry 内→父级内两级查找，再退回 toggle）；按钮从 brand 内层移到 brand 直接子级（标题右侧同行），样式改 align-self:center。文件：ui\panels\immersive.js、ui\studio.html。纯 UI 刷新生效。
- **2026-12-23** · **沉浸 v4 加自检诊断**：截图显示左栏未收（右栏 0 宽可能是官方默认，不能作证据）。findFrames 加第二层兜底（从列向上 4 层找网格祖先）；观察器改为「即时修复被冲掉的归零 + 防抖补挂新 frame」；归零后 500ms 实测左列宽度，结果写进切回按钮文案（未生效时显示「全屏未生效」或「全屏被覆盖」，便于小白截图回传）；800ms 周期幂等重扫。文件 ui\panels\immersive.js。纯 UI 刷新生效。
- **2026-12-23** · **应用户要求回退到 v2 行为**：git checkout b22ac30 恢复 ui\panels\immersive.js 与 ui\studio.html——自动全屏 + 顶栏 ⛶ 开关；撤销 v3/v4 的「切回 DSH」按钮与诊断版查找逻辑（实机反馈全屏不稳）。若日后重做切回交互，从 changelog 本条之前的 d0f1810/f774660/e826bc8 取参考。
- **2026-12-23** · **PR 式分屏 第1期（图像页）**：自研 ui\panels\splitpane.js（npm splitjs 已 404，弃外部库）——aside.sidebar|.stage 两栏间插 9px 拖拽条（悬停变粗握线），拖拽实时调宽（min 240px/max 72%），比例记忆 localStorage qstudio.split.panel-image（窗口缩放自适应），双击折叠表单列至 42px 再双击还原，拖动>80px 自动解除折叠。studio.html 在 immersive.js 前加 script。仅挂 #panel-image；第2期扩四页+布局方案按钮。纯 UI 刷新生效。
- **2026-12-23** · **PR 式分屏 第2期（四页+布局方案）**：splitpane.js 升级——拖拽条挂满图像/视频/音乐/语音四页（每页独立记忆互不干扰）；顶栏新注入「标准(30%)｜宽预览(18%，夹 240px 下限)｜重置布局」按钮组（作用于当前页签，方案记入该页 qstudio.split.<id>.preset；重置=恢复所选方案初始比例，PR 同款）；页签切换时方案高亮跟随。文件仅 ui\panels\splitpane.js（重写）。纯 UI 刷新生效；与沉浸模式互不干扰。
- **2026-12-23** · **导演台窗系统化（视频页 5 窗）**：新 ui\tela-director\js\panewins.js 挂进导演台 index.html——媒体架/监视器/时间轴/文案台/标签库各加窗标题条（⠿+名称+▾）；四轨道拖拽条（媒体架宽/右列宽/时间轴高/标签库高，比例记忆、窗口缩放自适应）；▾ 折叠成 34px 竖条或 28px 横条（名称竖排）再点展开、轨道联动收紧还原；⠿ 拖到同组面板标题条互换位置（本期同组互换：媒体架↔监视器、文案台↔标签库）；状态存 localStorage qstudio.pw.tela.v1。纯 UI，刷新视频页生效。
- **2026-12-23** · **导演台拖拽条位置修正**：媒体架是横排首窗，通用规则把它的分隔条贴到了容器最左缘（用户找不到，反馈"媒体架还没"）。修正：拖拽条放在被调面板与邻居的边界——组内首窗放其后、其余放其前。文件 ui\tela-director\js\panewins.js。刷新生效；另待用户截图确认时间轴/媒体架标题条是否渲染。
- **2026-12-23** · **导演台拖拽条改认真实父容器**：用户反馈监视器与文案台之间没有分隔线（right 轨道绑在猜错的 .wrap 上被跳过）。TRACKS 删 host 字段，buildGutters/applyTrack/startTrackDrag 全部改为 target.parentElement 动态取真实边界；saveSlots/applySlots 改按面板真实分组记录（兼容旧 ".toprow" 键）。至此主区四边界全可拖：媒体↔监视器、主区↔右列、上排↔时间轴、文案台↔标签库。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **时间轴可横贯底部（PR 式拉长）**：时间轴区右缘新增专属拖拽线（蓝灰竖线，悬停变亮变粗）——往右拖过 30px：时间轴升格为全宽行横跨整个底部（DOM 移入主区+网格重排），标签库自动收起、文案台占满右列；往左拖回缩；双击切换；状态记忆 qstudio.pw.tela.v1.tlExt，刷新保持。拉长模式下 tl/right 两条普通拖拽条暂停（改由网格行/列轨道控制，高度沿用上次比例）。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **拉长模式标签库不隐藏**（按用户澄清：标签库是文案台窗的子窗）：删除 .main.tl-ext #panelTags 隐藏规则——时间轴拉满底部时右列整条为文案台，标签库作为其下方子窗继续显示（tags 拖拽线与高度记忆照常生效）。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **折叠补位与折叠态恢复修复**：官方 .taglib 固定高 200px——折叠文案台(flex:1)时标签库不补位留大片空白（用户反馈"点缩小后右边空白"）；现折叠任一面板时同组兄弟自动 flex:1 填缝、展开归位（dataset.sf 保存）。附带修复：boot 恢复折叠误调 toggleCollapse 会反向展开——改 applyCollapse(el,true) 幂等恢复。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **导演台顶部菜单栏（方案A 第一期）**：新 ui\tela-director\js\tdmenu.js——撤左 rail（其 nav 原为纯高亮；设置/日志/GPU 监控原样接管，真身搬入菜单右端保留原 id），顶部注入 PR 式菜单：文件(导入/导出/合并导出/设置) · 生成(运行/中断/创作方式…跳转外层左栏 vidModes 并高亮/模型与采样…打开设置弹窗+自动一键填参数演示/运行方式·角色=运行条高亮/画布时长种子=时间轴高亮) · 编辑(设置/日志/追加标签) · 视图(时间轴拉满⇄、五窗逐个折叠⇄、全部展开——经 PaneWins.togglePanel/expandAll/tlExt(null)) · 工作区(保存/载入/重置布局 localStorage qstudio.td.menu.<名> + 沉浸全屏=外层⛶) · 帮助。跨外层桥失败仅 toast 不抛错。panewins.js 导出补 togglePanel/expandAll/tlExt(null 切换)。挂 index.html panewins 之后。纯 UI 刷新生效。
- **2026-12-23** · **拉长模式恢复两根拖拽线**（用户反馈：时间轴拉满后 文案台|监视器 竖线与 时间轴|上排 横线消失——原实现为躲网格占位把这两根线摘了）。改法：拉长模式这两根线挂到 .main 上绝对定位（不占网格格）；layoutExtTracks 让它们跟随列宽/行高边界（竖线只跨上排、横线贴时间轴上缘）；startTrackDrag 增 extMode 分支——拖它们直接改 gridTemplateColumns/Rows，松手存比例记忆。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **拉长模式拖线生效修复**：extMode 拖拽时网格模板被 layoutExtTracks 用旧比例拉回——拖了没反应。现 move 中即时写 S.tracks 比例再重排，边拖边生效；up 保存不变。文件 ui\tela-director\js\panewins.js。刷新生效。
- **2026-12-23** · **右列拖线方向修复（全面自查六根线）**：文案台|监视器竖线两种模式都错用「指针到左缘距离」（=左半宽），右列宽必须从右缘反算——方向反+数值串。move 计算统一为方向规则：尾侧窗（right/tl/tags）从右缘/底缘反算，头侧窗（media）左缘正算。其余五根线自查无错。文件 ui\tela-director\js\panewins.js。刷新生效。

## 2026-12-23 修复"拖分屏线后文案台右边多出空白缝"（CUA 电脑控制实测揪出）
- 根因：拉长模式下右列/时间轴由网格轨道管尺寸，但官方固定宽 352px 与旧 inline 尺寸把面板锁死——网格变宽面板不动，线与面板脱开，右缘多出一条空白；松手还把被锁死的错误宽度写回记忆比例，污染下次布局。
- 修复（ui/tela-director/js/panewins.js）：①拉长模式 CSS 把右列/时间轴改 width/height:auto 交给网格，进入拉长时摘除旧 inline 尺寸，回缩时按记忆比例重建 ②applyTrack 在拉长模式跳过由网格管的两个窗（窗口缩放不会再把尺寸写回去锁死） ③拖线抓持改保护式 try 且 pointermove/pointerup 挂 window（拉长模式线跟着边界挪走也不会拖到中途失联，机器合成输入也兼容） ④拉长模式松手不再拿面板 rect 反算比例 ⑤setTlExt 先重建拖拽线再定位，新线不再漏绝对定位。
- 回归：workspace\tdcdp.cjs 真浏览器 CDP 量测 23 PASS 0 FAIL（拉长竖线 354→455 即时跟手、时间轴面板与网格行一致、回缩无缝、右列高度/宽度缝隙全断言为 0）。
- 生效方式：创作页切走再切回，或导演台窗口 Ctrl+F5 刷新。

## 2026-12-23 修复"拖文案台竖线到头后监视器不联动"：统一双重上限 + 到极限变橙提示
- 根因：右列宽度上限存在两处——拖线 handler 的 maxRatio 与 layoutExtTracks 网格轨道各自的硬编码（0.55/0.55），拖过上限的值会被网格"下一帧按回去"，面板与监视器都看似不动，看起来像联动坏了。
- 修复（ui/tela-director/js/panewins.js）：①右列上限 0.55 提到 0.72 且两处统一（文案台可拖到窗口 72% 宽，监视器保底）②拖到最大/最小极限时拖线变橙色 + 悬停提示，用户立刻知道"到顶了"而不是"坏了"③所有轨道拖拽都带该反馈。
- 回归：workspace\probe_ext2.cjs 还原用户记忆状态（拉长已开+文案台拖宽）复现场景：真实鼠标拖 -120 → 面板 543→664 即时跟手；workspace\tdcdp.cjs 全量 23 PASS 0 FAIL。
- 生效方式：创作页切走再切回，或导演台窗口 Ctrl+F5 刷新。

## 2026-12-23 修复"文案台拖宽后压到监视器上面（运行按钮被遮）"：网格列改 minmax(0,1fr)
- 根因：拉长模式网格第一列用裸 1fr——它的轨道最小宽度默认等于内容最小宽度，左列（监视器）被挤到极限后网格拒绝再压缩，右列直接溢出压到监视器上面，运行按钮被遮住。
- 修复（ui/tela-director/js/panewins.js）：三处列定义 1fr → minmax(0,1fr)（CSS 基线、layoutExtTracks、拖拽即时更新），左列可以被压到 0，右列永远不可能骑到监视器上。
- 回归：workspace\tdcdp.cjs 新增断言"拉长拖到接近 72% 上限也不遮挡监视器（总宽守恒+监视器存活）"：左列 383.6 + 文案台 606 = 989.6 = main 宽，监视器 88.6px 存活。全量 24 PASS 0 FAIL；workspace\probe_ext2.cjs 还原用户记忆状态复现路径拖 -120 → 544→665 即时跟手无遮挡。
- 生效方式：创作页切走再切回，或导演台窗口 Ctrl+F5 刷新。

## 2026-12-23 落实用户规则"四窗同级、尺寸联动、谁也不压谁"：新增 relinkTracks 级联联动 + 全面布局审计
- 规则：媒体架/时间轴/文案台/监视器四窗同级（无层级压制，快捷标签库是文案台子窗）；任何拖线都联动；任何窗不得遮挡别的窗。
- 源码审计：四窗全部无 z-index 声明（static 同层）✓；缺口在联动——拖宽文案台后媒体架挂旧固定宽凸出左列、把监视器压到 0 宽并被盖住（"运行按钮被遮"）。
- 修复（ui/tela-director/js/panewins.js）：新增 relinkTracks 级联——任意拖线的每一次移动与松手，媒体架/标签库按记忆比例即时重算；配合媒体架 180px 下限与右列 240px 下限，形成保底：监视器最窄也有约 53px 存活。进入/退出拉长模式也执行级联。
- 测试（workspace\audit_four.cjs 新增）：14 个场景×5 断言=74 项——四窗同级/边界不重叠/宽度守恒/各窗不越出主区/监视器存活，六根线两端极限、普通+拉长模式全过；tdcdp 24/24。另发现测试环境 Edge 的 file:// 缓存会跨实例复用旧脚本，测试脚本已全部加 cache-buster 参数。
- 生效方式：创作页切走再切回，或导演台窗口 Ctrl+F5 刷新。

## 2026-12-23 修复"窗口缩小后界面不跟着缩小"：时间轴轨道高度自适应（PR 同款做法）
- 现象：全屏正常，缩小整个窗口后底部被顶出去一块；视口越小凸出越多（900 高凸 46px，480 高凸 164px）。
- 根因（vertical_probe.cjs 实测定位）：时间轴窗口内部三层轨（刻度尺/视频轨/音频轨）硬编码固定 168px 高，外层行只剩 146px 时内容仍要 288px——每级视口纵向溢出 140+px；标签库另凸 12px。
- 修复：学 Premiere Pro——窗口高度不足时压缩轨道高度而不是挂死固定值：
  - timeline.css：.tl-body/.tl-scroll/.tl-canvas 固定 168px → 100% 自适应（视频轨/音频轨高度改由 CSS 变量驱动）。
  - panewins.js：新增 tlFit()——按时间轴行实际高度动态分配 --vtrackH(≥48px)/--atrackH(≥28px)，在每次时间轴尺寸变化/进入拉长模式时调用；时间轴最小行高 30→140（保证标题+刻度+最矮轨道都可见）；bottomrow/rightcol/panelTags 加 overflow:hidden 兜底。
- 测试：新增 workspace\shrink_audit.cjs——1440×900 / 1100×700 / 860×560 / 700×480 四档视口 + 缩小后回放大，逐档断言无横向/纵向溢出、各窗按比例跟缩、监视器存活：30/30 全过；audit_four 74/74、tdcdp 24/24 无回归。
- 顶部菜单说明：#tdMenu 已是 PR 式固定 34px 菜单条（独立于面板大小，文件/编辑等下拉菜单），实测各视口下无横向溢出。
- 生效方式：创作页切走再切回，或导演台窗口 Ctrl+F5 刷新。

## 2026-12-23 记录：剪映专业版两轮一手体验 → 导演台实装待办清单
- 体验方式：Windows-MCP 真实点击剪映 12.0（用户真实项目，只读）——①界面组织逐面板 ②窗口布局与缩放机制（实测硬最小窗口≈1475×812、各区收缩下限、标签溢出 ≫/« 收纳、分隔条只认人手手势等）。
- 新增 docs\jianying-borrow-notes.md：两轮体验结论 + 实装待办 P1–P14 + 明确不采用项 + 实装纪律，作为后续实装依据（用户已确认待会实装）。
- 文件：docs\jianying-borrow-notes.md。
- 生效方式：纯文档记录，无代码改动；实装时照清单逐项施工并跑 audit_four.cjs（涉布局另跑 shrink_audit.cjs）。

## 2026-12-23 记录补充：用户实拍五图 → 时间轴细节专项 + 待办 P15–P20
- 用户实拍剪映五图分析：时间轴多行轨道容器结构、拖水平分隔条的显示机制（轨道槽增多/保持比例不回弹/预览压缩视频自缩）、空态引导、多视频轨、时间轴"基础属性"面板、音频波形缩略图、素材卡徽章三件套。
- 待办清单 docs\jianying-borrow-notes.md 追加 P15–P20；其中 P19 为策略修正：导演台自研"预览↔时间轴高度分配拖拽条"，不再全盘排除分隔条。
- 文件：docs\jianying-borrow-notes.md。
- 生效方式：纯文档记录，无代码改动。

## 2026-12-23 记录补充：剪映"选择联动"机制 → 待办 P21–P22
- 用户实拍两图（选音频片段 vs 选视频片段）确认：右面板随选中对象"三面换脸"（画面/音频/时间轴属性同窗原位切换）；时间轴工具条 = 固定通用组 + 类型换组 + 不可用工具置灰留位（按钮不消失不跳位）。
- 待办清单追加 P21（参数区随选中素材换面板）、P22（工具条三层：固定组+换组+置灰）。
- 文件：docs\jianying-borrow-notes.md。
- 生效方式：纯文档记录，无代码改动。

## 2026-12-23 记录补充：剪映右键上下文菜单专项 → 待办 P23–P26
- 用户实拍两图（右键视频片段 vs 右键音频片段）：菜单"共同骨架+类型中部专属"；菜单行右端标快捷键（兼新手教学）；限免徽章长在菜单行；▸箭头图标语言面板与菜单共用；混合组用预设色点排。
- 待办清单追加 P23（片段右键菜单骨架）、P24（菜单标快捷键）、P25（▸统一展开图标）、P26（颜色用色点排）。
- 文件：docs\jianying-borrow-notes.md。
- 生效方式：纯文档记录，无代码改动。

## 2026-12-23 记录补充：剪映轨道折叠机制 → 待办 P27
- 用户实拍两图：三轨全显 vs 高度不够时剪映自动折叠——行高不压缩，按自下而上顺序隐藏次级轨（音频/画中画先收起），主轨永远保留，内容不删可展开。
- 待办清单追加 P27：导演台 tlFit 混合策略升级（先压行高到最小可读阈值，再折叠次级轨保主轨 + 折叠指示钮）。
- 文件：docs\jianying-borrow-notes.md。
- 生效方式：纯文档记录，无代码改动。

## 2026-12-23 批次1实装：贴皮（P1/P4/P7/P18/P20/P21色板）+ 测试基线加固
- 统一选中态色板：筛选/分类/页签选中态一律青色圆角底；选中片段青色描边+青色柔光（终结蓝/青选中态混用）。
- P1：媒体架卡片"已添加"青色角标——素材已排进时间轴即亮（srcId 关联，随片段增删刷新）。
- P20：片段左端名字徽章 + 右端时长徽章常驻（剪映两端徽章）；标签角改左下避让时长。
- P7/P22（部分）：时间轴右端工具条加竖线分组（段工具组｜音频组）；未选片段时 版本/复制/删除 置灰留位不消失；tooltip 原本就是 title 悬停即显。
- P4：控制器条显示"缩放 N%"读数（18px/秒 = 100%，按钮/滚轮缩放实时更新）。
- P18：空时间轴整行虚线引导「把素材拖到这里开始创作」。
- 测试基线加固：tdcdp/audit_four 固定测试视口 1280×720（无头窗口尺寸不确定曾致窄窗误报）；shrink_audit 写入比例后 reload（不重载新比例不生效）。panewins rightCap 硬底线（P11 前置）：右列最大 = min(72%, 主区 − 媒体架180 − 监视器100 − 缝隙36)，窗口再窄监视器必有活路。
- 文件：ui\tela-director\{index.html, css\base.css, css\timeline.css, js\state.js, js\media.js, js\timeline.js, js\panewins.js}；workspace\{tdcdp.cjs, audit_four.cjs, shrink_audit.cjs}。
- 生效方式：纯 UI/前端脚本改动，无需重载后端；导演台页面刷新即生效。
- 测试：tdcdp 24/24 · audit_four 74/74 · shrink_audit 30/30。

## 2026-12-23 批次2实装：选择联动 + 右键菜单（P16/P21/P23/P24/P25/P26/P10/P5，P7 收尾）
- 新增 ui\tela-director\js\clipkit.js（IIFE 暴露 window.ClipKit，timeline.js 之后加载）。
- P21 三面换脸（铁律：不开第五窗，文案台窗内原位切换）：选视频片段→「片段·画面」面（名字/时长/接帧/种子/画布 + 画面与色彩 + 动画▸子页 + 输出组）；点音频轨上的音频→「片段·音频」面（音量/淡入/淡出 滑杆+数值框双向联动 P5 + 响度归一 + 编辑▸/高级▸）；点时间轴空白→「时间轴·基础属性」面（名字/总时长/段数/音频数/帧率/存储路径）。页签栏动态「▣ 片段」页签随换脸出现，点「文案台」页签回文本面。
- P16：tl-a 新增时间轴名字胶囊 tlNameChip（localStorage qstudio.tl.name 持久，属性面可改名即时刷新）。
- P23-P25 右键菜单：片段右键 = 共同骨架（重命名 Enter/复制 Ctrl+C/复制其后 Ctrl+D/切换版本 V/接帧▸/导出/删除 Del）+ 尾部通用组（全选 Ctrl+A/时间轴属性）；音频右键 = 重命名/音量·淡入淡出/编辑▸/音频分离▸/删除；空白右键 = 添加一段/播放头添加音频/属性▸。菜单行右端快捷键列兼新手教学；▸ 为面板头与菜单统一的子页入口符号。Ctrl+C/V/D/A 已实装（全选多段时 Ctrl+C 拒绝歧义复制）。
- P26：配色改色点排（9 预设色点 + 自定义取色器）→ 片段缩略图 hue 滤镜；带 ↺ 复位。
- P10：标签行（筛选/分类/页签）单行裁切，溢出时行尾出现「≫」收纳按钮 → 下拉列出被挤下的标签，点条目行自动滚到位并触发。
- P7 收尾：音频轨点击选段（波形青色描边高亮，与片段选中态同色板）+ 参数面联动。
- 文件：ui\tela-director\js\clipkit.js（新）、ui\tela-director\index.html、ui\tela-director\js\timeline.js；workspace\smoke.cjs（功能烟测脚本）。
- 生效方式：纯前端脚本，页面刷新即生效；未动后端。
- 测试：tdcdp 24/24 · audit_four 74/74 · shrink_audit 30/30 · smoke 10/10（换脸/色点/右键菜单/快捷键/收纳/无JS错误全绿）。

## 2026-12-23 批次3实装：布局加固与双视频轨（P27/P17，P19 验证已存在，P9/P11/P12 底线核对）
- P27 tlFit 重写（panewins.js）：按实测 tl-body 高度分配轨高（主轨 62% · 轨道2 22% · 音频轨其余）；空间不足按「音频轨 → 次级视频轨」顺序自动折叠，**主轨永不折叠**；折叠指示钮「⌄N」（tl-gutter 尾部、绝对定位不占轨高预算）点开尝试全部展开，高度不够自动保持折叠并提示「拖时间轴上缘横线变高再展开」。tl 轨道最小高 140→190（窗标题26+控制器34+参数条32+刻度24+主轨最小可读48+边距28：最小也必须完整露出主轨）。补齐 tl 拖拽链三处 tlFit 调用（拖拽中/松手/拉长模式实时折叠还原——原先只有 applyTrack 会触发，move/up 链漏调）。
- P17 双视频轨：S.clips2（state.js）；index.html 加 #vTrack2 + 轨头「2」(g-tracks2) + 常显空轨槽；媒体架素材卡 draggable，拖到主轨/轨道2 直接落段（addFromAsset：视频素材建带 srcId 的段 → 媒体架「已添加」角标随 P1 联动点亮；音频素材落音频轨）；renderClips 拆成按轨 renderTrackClips；选中/删除/复制/添加/跳段/段数/净时长 全部双轨适配；shiftAfter 统一按轨顺延（主轨与轨道2 互不推挤）。
- P19 验证已存在（未新建）：「预览↔时间轴」高度拖拽条即 panewins 的 tl 轨道上缘线——拖保持值不回弹✓高度记忆✓轨高联动✓，本批 smoke 拖拽断言覆盖。
- P9/P11/P12 底线核对与微调：素材卡 grid 改 auto-fill minmax(90px,1fr)（列数随列宽自适应，卡片再窄不压碎）；监视器硬底线由批次1 rightCap 兜住；音频波形画布高度跟随 --atrackH（行高恒定，多出内容走横向滚动）。
- 文件：ui\tela-director\js\panewins.js、js\timeline.js、js\state.js、js\media.js、index.html、css\timeline.css、css\base.css。
- 生效方式：纯前端脚本，页面刷新即生效；未动后端。
- 测试：tdcdp 24/24 · audit_four 74/74 · shrink_audit 30/30 · smoke 15/15（拖矮时间轴→自动折叠音频/轨道2「⌄2」+主轨 vh60 必留+无纵向溢出；拖回→自动还原；拖落轨道2 编号续排+角标联动）。

## 2026-12-23 批次4实装：功能层（P2/P6/P15）
- P2 媒体架三层漏斗：顶部检索框（名字实时过滤）；左侧漏斗竖列 48px = 状态层（全部/已用/未用）+ 类型层（图/视频/音频），单选互斥、检索随时叠加；「已用」判定 = 视频素材 srcId 落段 或 音频素材已落音频轨；统计行增「已用 N」；空过滤结果给出换筛提示。
- P6 字幕逐句小块：S.subs（seed 预置 4 句演示台词）；时间轴新增 26px 字幕行（.tl-strack：点小块 → 文案台字幕面【文本/起点/长度/增删】，仍在文案台窗内不开新窗；字幕行空白右键 → 空菜单「添加字幕」）；tlFit 把字幕行并入折叠账，折叠顺序 音频→字幕→次级视频（实测压到最小高「⌄3」三行连折、主轨 vh48 必留、无纵向溢出、拖回自动还原）。
- P15 真波形：带 url 的真音频素材经 WebAudio decodeAudioData 一次解码、96 桶峰值缓存后重画真包络；解码失败静默退回合成伪波形；演示素材保持伪波形。
- 文件：ui\tela-director\{index.html, css\base.css, css\timeline.css, js\media.js, js\timeline.js, js\clipkit.js, js\state.js, js\main.js, js\panewins.js}。
- 生效方式：纯前端脚本，页面刷新即生效；未动后端。
- 测试：tdcdp 24/24（一条断言按字幕行新基线适配：上拖撞 62% 占比上限属既有设计上限）· audit_four 74/74 · shrink_audit 30/30 · smoke 19/19（字幕面/添加字幕/漏斗三层/真波形 96 桶解码/折叠三行全绿）。

## 2026-12-23 P10 hotfix：≫ 溢出收纳失效根修（lead 视觉复核发现）
- 根因：.tagcats/.chips 原为 flex-wrap:wrap 换行——横向溢出永不发生，fitRows 的 scrollWidth-clientWidth>8 判定永假，≫ 收纳钮永远不挂载（批次3 的 grid auto-fill 只是让「换行掩盖」更显眼，机制冲突早已存在）；且标签条 .chips 行不在收纳监视列表里。
- 修复（剪映式「标签条单行裁切 + 排尾 ≫ 收纳点击展开」）：.tagcats/.chips/.script .tabs 全部改 flex nowrap + overflow:hidden + position:relative，页签按钮 flex:none 不压扁；fitRows ROWS 加入 .chips（现为 分类行/标签条/页签行 三行盯防；.filters 已被媒体架漏斗竖列取代仅作占位）。溢出时 ≫ 出现、点开下拉列出被裁掉的标签、点条目横向滚到该项并触发点击。
- 文件：ui\tela-director\css\base.css、js\clipkit.js。
- 生效方式：纯前端，刷新即生效。
- 测试：tdcdp 24/24 · audit_four 74/74 · shrink_audit 30/30 · smoke 20/20——≫ 断言升级为强断言：默认宽下三个收纳钮预挂载；收窄至 860×640 后标签条真实横向溢出 → ≫ display 出现、点击弹出下拉、收纳 2 个隐藏标签、scrollWidth>clientWidth 实测为真（未溢出的行 ≫ 正确保持隐藏）。

## 2026-12-23 批次A实装（v3 窗口布局改造）：每窗=顶行菜单+主显示区 · 五窗圆角卡片 · 2px 窗缝
- 全局规则落实：①每窗顶部一行就是它的菜单，其余全是主显示区；菜单排不下走 ≫ 收纳 ②五窗圆角卡片（1px 描边 + border-radius 8px），窗间缝隙 2px——由拖拽线净宽提供（margin -3→-2.5px），旧 1px 边框线分隔撤除 ③取消窗口文字名：pw-bar 改 inline（⠿把手+▾折叠钮）嵌进各窗顶行菜单尾部（panewins MENU 映射），窗型只留小图标字 ▣◉▤¶◈ 作折叠窄条上的身份标记。
- 素材窗：顶行=上图标下名字 5 类标签格（图|视频|音频|LoRA|风格 #mTabs）×左列状态过滤（全部|已用|未用 #mFunnel）两维正交（state.js filter 拆 cat/st 两维；再点已选类标签=取消看全部）；旧 loraBar/phead 撤除；mediaCnt 计数迁顶行尾。
- 监视器窗：旧 runbar 撤除 → 顶行纯图标条 .cbar（⬇导出当前段 · ⤓合并导出 · ⛁覆写钮点击循环 覆盖→续接→首尾帧，替代原「运行方式」下拉 · 蓝色「运行」主钮——批次B 起迁时间轴顶行）；其余整窗=预览区。
- 时间轴窗：窗名「时间轴控制器」/左侧 gutter 图标列/常驻参数条/常驻 pass 横幅全部撤除 → 顶行菜单 = 播放组(播放|上段|下段|吸附)｜缩放组｜轨道组(主|轨2|音频|字幕——tlFit 折叠哪条哪钮置灰留位)｜工具组(版本/追加/复制/删除/音频) + 项目胶囊 + 名字胶囊 + 段·净时长·帧·时间信息(runState 迁入) + 缩放% + ⌄轨道折叠钮(迁入) + ⋮参数面板钮；参数条(画布/时长/种子/1采2采) + 起播位置/角色下拉 + 通道横幅收进 ⋮ 弹出面板 #tlMenuPanel（点外部自动关）；tl 轨道最小高 190→160（顶行菜单省出的高度：最小高时折叠序实测「⌄2」音频→字幕，轨道2 可保住——主轨必留硬规则不变）。
- 标签库窗：phead 撤除；tagCnt 计数迁 tagcats 行尾。
- clipkit：≫ 收纳监视列表扩到各窗顶行菜单（.m-tabs/.tl-a/.cbar 加入共 7 行）——窄窗菜单溢出项收进 ≫ 下拉；收纳窗把手时下拉条目自动转发点它的折叠钮。
- 修复记录（诊断实录）：barFor 重构后把手全部失踪——创建的 bar 是游离节点，placeBar 用 p.querySelector 找未入 DOM 的节点找不到即 return（appendChild/innerHTML 拦截器定位）；修复=barFor 先 insertBefore 落位、placeBar 再按折叠态安置。
- 文件：ui\tela-director\{index.html, css\base.css, css\timeline.css, js\state.js, js\media.js, js\main.js, js\tdmenu.js, js\timeline.js, js\run.js, js\panewins.js, js\clipkit.js}。
- 生效方式：纯前端，导演台页面刷新即生效。
- 测试：tdcdp 24/24（各缝隙断言实测 2.0）· audit_four 76/76（新增 2 项：五窗圆角≥8px描边、四对窗间缝隙∈[1,3]px 实测 2.0）· shrink_audit 30/30 · smoke 21/21（新增 v3 骨架断言组：圆角/旧头部撤除/参数入面板/把手落位/缝净宽2px；P2 漏斗断言改两维正交：顶行 5 标签再点取消×左列 3 状态×检索；折叠断言适配 min160 新行为「⌄2」）。

## 2026-12-23 批次B实装（v3 提示词窗）：文案台→提示词 · 标签库条件存在 · 运行▶搬时间轴顶行 · 顶行优先级让位
- 提示词窗（原「文案台」）：窗内字样全部统一为「提示词」；顶行页签 =「提示词」|「▣ 片段」(选段时出现)|「我的」|「AI 导演」|「角色」(原误写「备角」已正名)|「术语」；页签切换按 button index 定位，改名不影响换脸/占位逻辑。全 JS 注释同步（clipkit/timeline/panewins/tdmenu/base.css）。
- 标签库条件存在（lead 规则「标签库子窗仅提示词页存在」）：只在「提示词」页时显示——切到片段面/属性面/字幕面/占位页签时标签库与它的拖线一起收起，flex 列里提示词窗自动占满整列；回到提示词页自动复原。实现：panewins 新 API tagsVisible(on)（clipkit showFace/页签点击调用）；顺带修复「回页时 ≫ 状态陈旧不刷新」的真 bug（tagsVisible 内同步 ClipKit.fitRows 重算）。
- 运行 ▶ 主按钮搬家：监视器 cbar → 时间轴顶行菜单末尾（蓝色 primary；菜单 生成→▶ 运行 同步可达；引用 id 不变零改动面）。
- 时间轴顶行 rearrange + 压缩（响应 lead 视觉验收 4 观察项）：项目/名字胶囊并入顶行右组贴近缩放%（保持文字）；段数+净时长合并一条、帧/时间标签压缩、runState 文案「完成 · 二采」——ids（segIdx/netDur/frameNo/timeSec/runState/zoomPct）全部保留；tb-ic/tb-group/tl-a 间距收紧。改动前 1400×900 实测顶行内容 1221>1044，⋮/▶ 被 overflow 裁切（lead 观察项④根源）；改动后实测 sw 1044 = cw 1044 零溢出：⋮/▶/缩放/胶囊/信息 1400 下全部直接可见、无 ≫。
- ≫ 收纳升级——优先级让位机制（clipkit fitRows）：低优先项标记 .tl-prio（时间轴的胶囊+信息文本）；fitRows 幂等探测（先按全布局测量、放不下才让位）：窄窗时信息项整体收进 ≫ 下拉（下拉条目直接列出数值文本，读得回），播放/轨道/⋮/▶ 按钮永远占位不消失。实测：1280×720（cw 924）与 1000×560（cw 644）→ 按钮全部可见 + ≫ 出现；1400×900 → 全归位无 ≫。
- 文件：ui\tela-director\{index.html, css\base.css, css\timeline.css, js\clipkit.js, js\panewins.js, js\timeline.js, js\run.js, js\tdmenu.js}。
- 生效方式：纯前端，导演台页面刷新即生效（老会话若遗留折叠/布局状态：菜单 工作区→重置布局 一键清）。
- 测试：tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30 · smoke 24/24（新增两组断言：①提示词窗——页签序/运行钮归时间轴顶行且 cbar 无残留/标签库离页即消失且提示词窗占满整列 6px 内、回页复原；②优先级让位——1000×560 窄窗 ⋮/▶/缩放/图标组全部保可见、≫ 下拉列出 ≥3 个让位项，1400 全归位零溢出）。

## 2026-12-23 批次C实装（v3 收尾）：≫ 统一接线终版断言 + 死行清理
- 清理 clipkit 盯防死行：`.filters` 是媒体窗 v2 重构（批次A）后 DOM 里已不存在的旧行——fitRows 对它永远 continue、CSS nowrap 注入空转——从 ROWS 撤除；盯防收敛为 6 行：标签分类行 / 标签条 / 提示词窗页签行 / 媒体架顶行 / 时间轴顶行 / 监视器顶行。
- 终版断言组（smoke 新增，760×560 窄窗实测）：6 盯防行 ≫ 全挂载；溢出行 ≫ 必现；时间轴顶行 ≫ 下拉列得出 ≥3 个让位项（胶囊/信息数值在条目里读得回）；**媒体架窗把手经 ≫ 收纳进下拉、点击下拉条目 → 窗真实折叠**（把手转发点击链路端到端验证，随后复原）。断言教训记录：`:scope` 选择器必须相对行元素查询（`document.querySelector('.tl-a :scope > .ovf')` 是坏语法恒不命中）。
- v3 批次A-C 终版断言复核全绿：五窗圆角≥8px描边+窗缝实测 2.0px（audit 76/76 含四对缝隙）· 提示词窗页签序+标签库条件存在/复原（smoke）· 运行▶归时间轴顶行且 cbar 无残留（smoke）· 素材两维漏斗 5类×3态 正交（smoke）· 优先级让位——1400×900 顶行 sw 1044=cw 1044 零溢出全可见无 ≫，1280×720 与 1000×560 播放/轨道/⋮/▶ 全保位+≫出现+信息进下拉（smoke）· 双视频轨拖落/波形/字幕/滤镜/右键/Ctrl 键组（tdcdp 24/24）· 缩小联动与最小高保底（shrink 30/30）· 全程无 JS 错误。
- 文件：ui\tela-director\js\clipkit.js（ROWS 撤 .filters）、docs\changelog.md。测试脚本 workspace\{smoke,tdcdp,audit_four,shrink_audit,fit_probe,layout_probe}.cjs 留 workspace 未入库（.gitignore）。
- 测试：smoke 25/25 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

## 2026-12-23 标签库整理（规格A+B+C，用户确认默认范围；D 分组不做）
- A 分层：标签库顶行 = 只有分类（「全部」+ 角色/实体 · 对白/台词 · 画面风格 · 动作/镜头 4 类；「媒体引用」类撤除——库内无此类数据）；「枚#7」计数改挂「全部」右上角小角标（行尾单独计数 span 撤除）；分类行维持 nowrap+≫ 收纳。新增独立**预设区**（纯标签网格，无分类按钮混排——此前标签库只有 7 枚已用 chips，没有预设库）：点分类 → 预设区只显示该类、「已用」行同步过滤并出小节头「已用·画面风格」，再点当前分类取消回「全部」。
- B 同色+格式统一：已用行按类别聚类排序（同类相邻、类别顺序=顶行分类序）；同类同色，全库色板 4 色（实体=青 对白=琥珀 风格=绿 动作/镜头=紫——旧黄青紫品红乱跳全撤，死 c1 样式删除）；<> 规则从数据源头统一：数据只存裸名，渲染/追加按类别派生——实体类 c2 必带 <>、对白 c3 用 <d>…</d>、风格/镜头/动作 c4/c5 一律不带；已用 7 枚随数据源跟着变（旧 <角色A>/<物品A>/<场景A>/<d>对白内容</d> 硬编码带括号的数据改为裸名）。
- C 排布收纳：已用标签单行按类别顺序、溢出走 ≫（下拉条目天然保持类别序）；× 删除钮悬停/键盘聚焦才显示（隐藏态 pointer-events:none 防误删；无障碍兜底：chip tabindex=0，Enter=追加、Delete/Backspace=删除；触屏=轻点一次聚焦现 × 再点删除）；预设标签固定列网格（1400 实测 3 列、窄窗 2 列起，minmax 104px auto-fill）、名单行省略号 + 悬停 title 看全名，杜绝换行参差。
- 预设点击 → 追加进提示词并进入「已用」（角标 +1，重复不重复入账）；tdmenu「追加标签」两项改走 useTag() 闭环（旧 appendTag 全局函数删除）。
- 文件：ui\tela-director\{index.html（taglib 三行结构 tagcats/tagUsed/tagpresets，已用行保留 .chips 类 ≫ 盯防不变）、js\main.js（TAG_CATS/TAGS/PRESET_TAGS/tagWrap/useTag/sortTagsByCat/renderTagPresets 重写）、css\base.css（tg-badge/chip-head/×hover/4 色板/tagpresets 网格）、js\tdmenu.js}。
- 生效方式：纯前端，导演台页面刷新即生效。
- 测试：smoke 28/28（新增 3 组：①A+B——5 分类钮+角标7、无旧计数 span、预设区 0 按钮 15 标签 grid 3 列省略号、已用聚类同类同色 ≤5 色、实体 3 枚带 <> 风格类不带、× 默认隐藏；②× 悬停 computed opacity 0→1；③C——点分类已用 2 枚+预设 4 枚同步过滤+小节头、再点取消回 7、预设点击入已用角标 8 且提示词追加生效、× 删除复原角标 7）· tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30——v3 既有断言（窗缝/圆角/≫ 让位/标签库条件存在）全部保持不破。

### 标签库默认态返修（lead 实拍 21_tag_default.png 打回，两层机制级修复 + 连坐 bug）
- 机制级无截断：分类按钮与已用 chip 一律 `flex:none + white-space:nowrap`——个体不压缩不换行、完整名最小宽度，溢出交给容器测，≫ 收纳的是整个按钮/chip 而非半截残字（旧态：个体被压成 49px 宽两行、文字在钮内换行裁掉，容器 scrollWidth==clientWidth，≫ 永远测不到）。实测 352px 窗：分类行内容 496>350 → ≫ 出现（「全部」+3 个完整分类可见、「动作/镜头」整体收进下拉）；已用行 784>350 → ≫ 出现（3-4 枚完整 chip 可见）；任何个体无残字。
- 第二层根因（probe_h 实测取证）：标签库窗 200px 定高 + .taglib 为 column flex——预设区网格内容偏高时把分类行/已用行**在主轴上压缩到 21/26px**（分类钮盒高被压成 13px，文字溢出盒外）→ 分类行/已用行 `flex:none`，预设区（内部 overflow-y 滚动）独自吸收剩余高度。实测修正后：分类行 32px / 分类钮 24px / chip 26px / 窗体 200px 稳定。
- 连坐 bug 修复：renderTagCats/renderTagChips 的 `innerHTML=''` 会把行内 clipkit ≫ 按钮与窗把手连坐清空（点过一次分类后 ≫ 永不再挂载、把手失踪）→ 改 clearTagRow() 保留式清空 + insertBefore 锚点，保持 [标签…, 把手, ≫] 行尾顺序。
- 预设括号一致性核查：DOM textContent 实测预设 15 枚括号齐全——实体 4 枚 `<对手A>` 等 + 对白 3 枚 `<d>…</d>`，与已用态一致，无需改动（视觉若见缺括号是网格 104px 列尾省略号裁切所致，括号在词首不受影响；省略号为 C 规格设计）。
- 新断言组 smoke f25：1400×900 默认态——分类行/chip 行个体无截断（scrollWidth≤clientWidth）+ 单行高度 ≤28px + 两行均真实溢出且 ≫ 必现 + 预设括号 4+3 与已用一致。测试：smoke 29/29 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

### 标签库第二次返修（lead 二次打回：fitRows 收纳预算机制级重写）
- 根因（lead 实拍+探针确认）：旧 fitRows 只「探测溢出并显示 ≫」，**从不收纳**——溢出钮/把手/≫ 全被 overflow:hidden 裁成半截（tagcats「动作/镜头」w73 裁剩 51 半显），≫(x1498)/▾(x1462) 自己掉出 350px 可视区——收纳预算从未给行尾固定元素（把手32+≫33）预留。
- 机制：fitRows 重写——恢复全部内容并先藏 ≫ → 溢出则 .tl-prio 低优先项先让位（批次B 设计保持）→ **≫ 先占位**（防止最后一个内容项把 ≫ 顶出去）→ 再从右往左逐项收纳（display:none），直到 `row.scrollWidth ≤ row.clientWidth`（scrollWidth 天然含把手与 ≫ 的实测宽度，**固定元素预算自动 baked**，收纳判定即在预留后的宽度上做）：把手/≫ 永远完整可见、行内零半截字；被收项进 ≫ 下拉（openOvf 判定改按 display:none，不再依赖 offset 裁切；废弃 scrollLeft 定位）。
- probe_final（lead 同一探针）复测：352px 窗分类行 sw350==cw350；「全部⑦/角色·实体/对白·台词」完整可见（46/73/73），「画面风格」「动作/镜头」display:none 被收纳；▾ x1316 w32、≫ x1352 w33 均 clipped=false。
- 连坐修复：小节头「已用」appendChild 在保留式清空后会被甩到 把手/≫ 之后并被收纳吃掉 → 改 insertBefore(anchor) 归行首。
- 全窗排查（smoke 新断言 f26，1400 默认态；f23 760 窄窗改写为「收纳后 fits+零裁切+把手常驻可直接点击折叠」语义；f8b 修断言读取 race + 收纳语义）：6 条盯防行逐条 scrollWidth≤clientWidth · 可见项零裁切 · ≫/把手 rect 完整在容器内（display:none 豁免 rect 检查）——含时间轴顶行多固定件场景（把手+⋮+▶+≫+缩放：760 下 prio 5 项先让位、11 收纳项下拉全可读、固定钮零裁切）。
- 测试纪律事故记录：批量四测曾两轮出现「Execution context destroyed/navigation」与数字错乱——根因是**早前 job_kill 只取消 pwsh 包装、其 node 子进程链孤儿化后仍在串行操纵同一页面**，与 lead 终验探针并发互踩；已清杀孤儿并三方确认独跑。教训：kill 后台任务后必须核查其派生子进程（区分 harness 运行时 .workbuddy 路径勿误杀）。
- 测试（清干扰后串行独跑）：smoke 30/30 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

## 媒体架全面重构（剪映式素材系统）
### 批次A：数据源 + JSON sidecar + 清单 API
- 扫描根裁定（用户确认）：媒体架「全部」= **本插件输出路径**——两引擎（tela/remote）成片统一落产出库 `DSH_HOME/.dsh/attachments/videos/h3`（video/index.js 的 videos 库，也是 playback 路由的家）；tela out 目录的原始 h3-*.mp4 是同内容源，不重复扫。产出库作为素材库四目录之外的第二扫描根并入清单（alias gen）；env TELA_GEN_DIR 覆盖，显式 null 关闭。
- **sidecar 规格（对齐用户贴的 tela Studio 样例全结构）**：生成完成点写同名 JSON——prompt(用户提示词)/autoFill bool/profile{checkpoint,loras[]}/trim/cut/request{prompt,size,frames,audio,sampler,cfg,seed,out,crf}/result{ok,out,frames,width,height,cache_hit,decode_ms,dit_ms,encode_ms,wall_ms}/error，**并强制带类型字段：mediaType(video/image)+shotType(角色/场景/道具/构图——取导演台生成语境，当前生成链无此语境先 null 留位，批次B/C 接线)**；tela 路径字段全（提示词/分辨率/种子/时长/耗时），remote 引擎无提示词文本只有参数与时长（collect 端上下文所限，已注明）；wx 写入不覆盖已有。
- 类型解析优先链（scanTelaMaterials/inferKind）：sidecar `kind` → `mediaType` → 扩展名推导；subtype：sidecar `subtype` → `shotType`（角色/场景/道具/构图对图与视频都有效）→ 默认。**音乐/语音推导规则（用户定：sidecar 未定，先启发式，定了即切换——口子已留）**：音频扩展名 → 文件名/标题/sidecar 文本含 voice|tts|speech|narrat|dub|朗读|旁白|配音|语音 → voice，否则 music。
- 无 JSON 素材按扩展名定类型（现有产出库 28 条 uuid 视频即时可入库）；卡片名回落：sidecar title → 提示词前 24 字 → 带扩展名文件名（时长仍 ffprobe 实测优先、sidecar dur 兜底）；mtime 入清单（批次B 排序「导入时间」维度可用）。
- 后端路由：`__materials` 返回双根合并清单；`__media/gen/<文件>` 别名路由到产出库（同受 realpath 白名单约束）；item 带 genRoot/rootKey 字段；file:// 静态清单重建 **177 条 = 素材库 148 + 产出库 29**（51/51 实测时长）。
- 前端：tela-store mediaUrl 支持 gen 项（file:// 直连产出库文件、http 走 __media/gen/ 别名，URL 不含 alias 段）；M1 演示铺轨排序改「素材库视频优先」（gen 项进媒体架浏览池，净时长/片段断言基线不变）。
- 批次A 自捕 bug：mediaUrl 把 item 对象传给 fileUrlFor 的 root 参数 → 主根素材 URL 变 `file://[object Object]/…`（M1 预览/拖落断言第一时间抓住并修复——断言网的回报）。
- 单测（workspace/sidecar_probe.cjs，11/11）：扩展名推导/语音启发式/sidecar 全字段优先/用户样例 studio 结构(mediaType+shotType→vid·scene、名回落提示词24字)/图卡(→img·character)/gen 字段/计数/mtime。
- 责任区测试（lead 裁定新标准）：**smoke 50/2 · tdcdp 24/24 · shrink_audit 30/30**。**T1① 豁免项（他处会话在途半成品连坐，批次A 六个文件 diff 不含任何 DOM/布局/时间轴改动，归因证据=同断言在 43dd180 基线全绿）**：①「v3窄窗时间轴顶行」run/⋮ 被收纳（T1① 给 tl-a 顶行新增「2 新建轨道」等钮吃收纳预算，下拉 ddTexts 11）②「1400默认宽度」顶行出现 ≫（同因真实溢出）③audit_four 异常 `Cannot read properties of null (classList)`——audit 脚本查询的 DOM 元素在 T1① 在途 index.html 中已不存在。T1① 作者完工后由 lead 联合全测终验清零。
- 提交范围：只含本批次文件（lib/tela-director-backend.js、video/index.js、tela-store.js、main.js、materials×2）；在途 6 文件（timeline.js/index.html/state.js/clipkit.js/panewins.js/timeline.css）保持 M 态由其作者提交，未触碰。

### 剪映时间轴隐藏功能实装 · D1 轨道头四钮（2026-12-23）
- 四条轨（主视频轨 vTrack / 轨道2 vTrack2 / 音频轨 aTrack / 字幕轨 sTrack）左侧新增统一轨道头列 #tkCol（92px，轨道头与轨道行逐行对齐；折叠时轨头随轨同步隐藏、展开一起回来，状态保留在 S.trackState 中）。
- 每条轨 4 个小图标（.tk-btn，title 悬停提示，.on 青色高亮 = 当前手动状态；独奏时被压制的轨钮态仍保留、行半透明 + 独奏轨左缘青色标记）：
  - 🔒 锁定：不可选/不可拖/不可删/不可被粘贴或复制进来；主轨锁后 selectClip、Ctrl+A、toolDel/toolAdd/toolDup、Ctrl+V pasteClip、addFromAsset 拖落、cycleVersion、applyDur、字幕增删/音频删除/音频选择均被拦截并 toast「轨道已锁定，解锁后才能操作」；锁轨时自动清掉该轨选中。
  - 👁 隐藏：renderClips/renderSubs/drawWave 跳过该轨内容并显示「已隐藏（数据保留）」斜纹占位；S 数组数据完全保留；眼睛点回立即恢复显示。
  - 🔊 静音：状态真实落 S.trackState[轨].muted；音频轨波形变灰（drawWave dataset.muted/hidden），视频轨加 tk-muted；再点恢复。
  - S 独奏：S.trackSolo 一次只一条轨；独奏轨强制可见/可听（覆盖自身手动 hidden/muted），其余三轨有效隐藏+有效静音（tkHidden/tkMuted 派生，不改写各自手动状态）；再点同一 S 取消，原手动隐藏/静音原样回来；点另一轨 S 切换独奏。
- 边界如实说明：导演台当前没有真实音频播放/后端导出（播放只是走时间轴、导出是 demo toast），所以静音/隐藏对「真实发声/真实导出文件」的边界只做到状态+时间轴显示层；rAF 播放头与 demo 导出提示未接音频引擎。选轨选择联动 syncAfterTracks：锁定/隐藏清掉当前选中时提示词窗退回时间轴属性面。
- 测试：新增 smoke D1 五组断言（轨道头骨架/锁定全链/四轨隐藏数据保留/静音独奏状态恢复/真实拖矮折叠状态保留与轨头同步）。smoke 35/35 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

### 剪映时间轴隐藏功能实装 · D2 效率三件套 + 快捷键速查（2026-12-23）
- ① 手动标记点：Ctrl+J 在播放头处打标记（S.marks[{id,t}]，同位置不重复叠加），标尺上渲染琥珀小旗 .tl-mark（title 显示时间）；点旗跳播放头、右键旗删除（toast + 标尺即时刷新）；整屏重渲染（renderRuler）标记不丢。
- ② 停用片段：片段右键菜单「停用片段/启用片段」（.clip.disabled 灰化斜纹 opacity .55、不可选/不可拖、清掉选中；selectedClip() 过滤 disabled）。净时长 updateInfo 剔除 disabled（42.00→32.00 实测）；导出链 buildExportPlan() 真实过滤 disabled（window.buildExportPlan / S.lastExportPlan；合并导出 toast 报「3 段 · 净 00:32.00（演示：已停用片段已过滤）」），右键启用恢复 42.00/4 段/可选。边界如实说明：导出演算仍是本地 demo toast（后端无真实文件导出），过滤逻辑在唯一导出计划入口真实生效。
- ③ 闭合空隙：window.closeGaps(key|null='all')——按起点排序后逐个左移补缝（首段归 0，cursor=前段终点，重叠保持），支持 v1/v2/aud/sub 单轨与全轨批量（锁定轨跳过并 toast 说明）。入口：轨道空白右键（v1/v2/aud/sub 各自菜单动态项「闭合「<轨名>」空隙」+「闭合全部轨道空隙」）、片段右键「闭合本轨空隙」、音频右键「闭合音频轨空隙」。新增 vTrack2 右键监听（此前轨道2 无右键）。
- ④ Alt+拖拽复制片段：renderTrackClips 为每个片段挂真实 pointerdown/pointermove/pointerup 拖拽（原无片段拖拽）。普通拖拽=改 c.start（0.1s 取整，排序重排）；按住 Alt 拖出=克隆（新 id、继承 versions/tags/name/dur/join/gen/tone，sel=true，原片段留在原位未动）；拖拽中 transform 预览，<4px 不当拖拽保留点击选中；锁定/停用轨不可拖。修了真 bug：片段缩略图 img 原生 draggable 触发浏览器 dragstart→pointercancel（拖 3px 被取消、dx 截断），现 d.draggable=false + img.draggable=false + dragstart preventDefault，pointercancel 只还原样式不落数据。
- ⑤ 快捷键速查：⋮ 参数面板新增「⌨ 快捷键速查」按钮（index.html #btnShortcuts），? 键亦可（输入框聚焦时不触发）；fixed overlay .kbdov/.kbd-card（z-index 95，不挤压布局，实测 panelTl 几何不变）列出导演台当前真实可用的 14 条：空格/Delete·Backspace/V/Ctrl+C/V/D/A/Ctrl+J/?/Esc/Alt+拖拽/滚轮缩放/双击预览/右键菜单；卡片内点击不关、Esc 关、点背景关。
- 测试（独跑）：smoke 40/40（+D2 五组断言：标记/停用导出过滤/闭合空隙含批量与锁定跳过/Alt 真实鼠标拖拽复制+普通拖拽移动/速查 overlay 开关与几何不扰）；tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

### Tela 导演台 · M1 真实素材接入（2026-12-24）
- 新增只读素材后端 lib/tela-director-backend.js：scanTelaMaterials(root) 扫描 D:\资料\AI素材（图片/视频/音乐/语音 四目录；只收白名单媒体扩展名 + 同名 json 摘要；视频/音频时长用 ffprobe 实测）；稳定 id=tela-<code>-<basename>；显示名：图片中文文件名直接使用、时间戳图用「图片·HH:MM:SS」（json.title 可能为空/与画面不符，不用于图片）、视频「视频·HH:MM:SS」、音乐/语音「音乐·…/语音·…」、title 非未命名优先（视频/音频）；同类撞名用源时间括注去重（148 条显示名全唯一）。manifest 含 kind/subtype/name/rel/file/size/dur/prompt/title/generatedAt/seed/params 摘要与 counts。
- 新增 scripts/scan-tela-materials.mjs（可复跑，默认 D:\资料\AI素材 或 TELA_MATERIALS_ROOT；FFPROBE_PATH 可覆盖）→ 生成 ui/tela-director/data/materials.json（可读）+ materials.js（window.__TELA_MATERIALS__，file:// 可直接 <script>）。本次实测扫描：total=148 img=126 vid=17 aud=5（music1 voice4），22/22 媒体时长全部实测。清单只含元数据，不复制任何素材二进制。
- lib/index.js：在现有 `${API}/tela-director` prefix handler 的静态读取前接 telaDirectorBackend.handle：GET `__materials`（动态扫描真实目录，返回 148 条 JSON；时长缓存来自静态清单，新文件缺时长时 ffprobe 兜底）、GET/HEAD `__media/<相对路径>`（只读 root 内白名单媒体；realpath 防符号链接出界；支持 Range 206 / suffix range / 416 / Accept-Ranges / 正确 MIME image/png video/mp4 audio/flac 等）。package.json files 白名单补 lib/tela-director-backend.js 与两个 scripts。
- 新增 scripts/tela-director-test-server.mjs（`node scripts/tela-director-test-server.mjs [端口默认8791]`；打开 http://127.0.0.1:<port>/api/qwen-studio/tela-director/index.html）复用同一 createTelaDirectorBackend；实测 HTTP：manifest 200 JSON counts 正确、PNG 200 2196213B、MP4 Range bytes=100-1123 → 206 content-range bytes 100-1123/1987901、HEAD 200 content-length、编码穿越 %2e%2e 403 / ..%2f 404；HTTP 页面真实图 naturalWidth=1024、5 段真实视频 readyState=4 且 videoWidth=512 / duration 5.166667。
- 前端新增 js/tela-store.js：file:// 用静态清单，媒体 URL=file:///D:/资料/AI素材/（逐段 encodeURIComponent）；http(s) 先 GET 相对 `__materials` 动态清单（失败回退静态），媒体 URL=`__media/<相对路径>`。媒体资产带真实 url/dur/srcId。
- 默认展示（无存档）：main.js init 改为 async，先 TelaStore.ready() → applyRealShowcase：S.all=148 真实资产；S.refs=前3张真图（选中首张）；主轨=按文件名排序前5个真 mp4，versions=[真实 URL]、mediaKind='vid'、dur=真实时长并连续排（实测 [5.17,1.63,1.63,5.17,5.17] 起 0/5.17/6.8/8.43/13.6，净 18.77s）；音频轨=音乐.flac 真 URL 15s；S.subs/S.clips2/S.marks 清空；提示词框保留演示文案；清单不可得时才退回原 seed 彩色占位。
- 媒体架：renderAll 真图 <img loading=lazy decoding=async>、真视频 <video muted preload=metadata playsinline>；dragstart 载荷补 dur/rel/subtype；addFromAsset 真实视频/音频用真实时长落段（图片/未知回退），音频带 srcId；isUsedAsset 音频认 srcId/url。previewAsset 真图/真视频 <video controls>/音频 <audio controls> 进监视器；previewClip 对真实视频片段改用 <video>；时间轴片段缩略图对 mediaKind=vid 用 <video muted preload=metadata>（不再把 mp4 当 img.src），.clip video CSS。实测首屏无 JS 错误；图126 lazy/视频17 metadata；真实预览 videoWidth>0 / naturalWidth>0；dragstart 载荷 dur=5.167 → 落轨道2 dur=5.17。
- 测试：smoke 44/44（旧 D1/D2/P6/漏斗断言改为显式注入 legacy seed 夹具，另加 M1 四组真实接入断言：清单与默认展示/真实卡片与计数/真预览/拖落真实时长），tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30（三套布局门禁在真实素材默认页下直接通过）。本机 HTTP 验证：workspace/_m1_http_probe.cjs + _m1_http_ui_probe.cjs 实测结果如上报。

### Tela 导演台 · M2 参数配置持久化（2026-12-24）
- 后端（lib/tela-director-backend.js，同一 handler 自动对 lib/index.js 与 scripts/tela-director-test-server.mjs 生效）新增 `GET/POST ${API}/tela-director/__state`：
  - 真实配置路径：`<插件目录>/config/tela-director-state.json`（config/ 已在 .gitignore，运行期不脏 git）；绝对路径 `D:\AI\deepseek\plugins\dsh-qwen-studio-custom\config\tela-director-state.json`。用 uiRoot 无关的 stateFile（构造函数可从 uiRoot 推导/参数传入）。
  - POST 校验 envelope `{schema:1,state:{...}}`（800万字节上限）；写入 `{schema:1,version:1,savedAt(服务端UTC ISO),materialRoot,state}`；同目录临时文件 `stateFile.pid.ts.tmp` → rename 原子替换；返回 `{ok,savedAt,bytes,file}`。GET：不存在→200 `{ok:true,exists:false}`；损坏 JSON/缺 state/schema 错→把坏文件改名 `.corrupt-<ts>` 保留，返回 200 `{ok:true,exists:false,corrupt:true,error}`（不崩、前端安全回退）；成功→200 `{ok:true,exists:true,schema,version,savedAt,materialRoot,state,file}`。非法 JSON/非法 envelope → 400。实测 GET空→POST(193B)→GET成功→磁盘文件 schema/version/savedAt/materialRoot/state全对；非法json 400、坏schema 400、损坏回退返回 corrupt:true 且生成 .corrupt 备份。
- 前端 js/tela-store.js（M2 扩展，仍单文件经典 IIFE）：
  - buildSnapshot()/buildEnvelope() 保存完整现场：S.clips/clips2（全部字段含 start/dur/versions/cur/gen/join/tags/name/srcId/mediaKind/tone/disabled/sel）、S.auds、S.subs、S.marks、S.refs、zoom/playT/pass/seed、trackState 四轨 locked/hidden/muted、trackSolo、scriptBox.value、TAGS.used+tagCat、removedMaterialIds（媒体架删除素材持久化）、ui.panelLayout(localStorage qstudio.pw.tela.v1)+ui.tlName。真实媒体 URL 存成稳定 token `tela-asset://<资产id>`（实测 state 里无原始 file:// 或 __media 长 URL），恢复时用当前清单解析（用全量清单，即使用户删了某素材，已有片段/引用仍能解回真 URL）。
  - restoreIntoState()：http(s) 先 GET `__state` → 有存档 source='disk'；后端不可用/无存档/损坏则读取 localStorage 镜像 `qstudio.tela.state.v1` (source='mirror')；都没有才返回 false 走 M1 默认真实展示。applyStateToMemory() 还原全部字段、TAGS/tagCat、scriptText(S.scriptText 由 main 填进 #scriptBox)、把 uid 计数抬到旧最大 id 之上（state.js 新增 ensureUidAbove，防新对象撞 id）；localStorage 写回面板布局/时间轴名，若与运行中的 PaneWins 状态不同且 PaneWins.applyState 存在则运行中应用（panewins.js 新增 applyState 快照应用：先展开旧折叠→还原 slots/tracks/tlExt→按轨道重放→重新折叠 collapsed→persist）。
  - 自动保存：afterInit 在 DOMContentLoaded/PaneWins&TdMenu 启动后取基线签名；450ms 轮询快照签名变化→markDirty→650ms 防抖 saveNow（真实操作到落盘/镜像约0.7~1.1s）；saveNow 总是先写 localStorage 镜像，http 再 POST（失败则 badge 显示本地镜像兜底）；保存中并发用 pendingSave 续写。beforeunload/pagehide：若当前快照与基线不同（含刚输入还没轮到轮询的改动）立即写镜像 + http keepalive POST（实测输入后立刻 reload，凭借 beforeunload 成功恢复 `[UNLOAD_FLUSH_TEST]`）。刚打开未操作不会凭空写存档（dirty=false 且签名=基线）。
  - 手动入口：顶栏右侧 .tdm-status 注入 `保存状态` / `导出参数文件` / `导入参数文件` 三钮 + 保存状态徽标 #telaSaveBadge（状态：pending/saving/saved/mirror/restored/ready/mirrorOnly；时间显示本地 HH:MM:SS；≤820px 窄窗该区自动隐藏以免顶栏横向溢出——shrink_audit 700断言仍绿）。保存状态→立即 saveNow(true)；导出→Blob JSON 文件下载 tela-director-state-<时间>.json；导入→隐藏 file input 读 .json→校验 schema/state→写镜像+POST 磁盘→reload 恢复；非法文件 toast 拒绝。
  - main.js init 恢复分支：TelaStore.restoreIntoState(S) 成功则跳过 M1 默认 seed，不重置用户现场；把 S.scriptText 回填 #scriptBox；afterInit 继续渲染；首次无存档仍走 M1 真实默认展示。state.js 新增 ensureUidAbove。
- 实测证据（探针 scripts 留在 workspace，未入库）：_m2_state_api.cjs 后端往返/损坏回退；_m2_file_probe.cjs file模式操作→镜像JSON→刷新还原（clip名/色调、trackState.v1.muted+类、TAGS+预设、script追加、zoom、playT、折叠 panelRun 全恢复）；_m2_http_probe.cjs 测试服务器HTTP实测：操作→磁盘 config/tela-director-state.json 自动更新(约4.4KB, savedAt/version/schema/materialRoot齐全且无原始URL)→reload restoredFrom=disk还原→清掉 localStorage 镜像与布局后 reload仍 restoredFrom=disk（纯磁盘恢复）、面板折叠 runW=34 via PaneWins.applyState→手动保存钮使磁盘 zoom21+savedAt 更新。_m2_import_probe.cjs：非法 envelope 拒绝；导出函数生成 .json 名；importEnvelope(clip改名/zoom27/mark)写盘→reload disk恢复一致。_m2_edge_probe.cjs：beforeunload即时保存、删除素材 removedMaterialIds 持久化(S.all 148→147，片段/引用URL仍真)。
- 配置绝对路径：D:\AI\deepseek\plugins\dsh-qwen-studio-custom\config\tela-director-state.json（gitignore；交付前已清空我的测试存档，验收首开为无存档真实默认）。测试（独跑）：smoke 46/46（+M2 file镜像自动保存/刷新还原/手动保存按钮两条断言）· tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。测试脚本已加 M2 状态键清理与收尾 Storage.clearDataForOrigin(file://) 防测试存档污染下一次验收。

### Tela 导演台 · T1 时间轴轨道规则（2026-12-24）
- 需求【1】除主轨外，空轨道整条不显示：`vTrack2`/音频轨/字幕轨数据为空时内容区+轨头 `display:none`（不留空行/空槽），主轨永远保留空态引导。创建入口：拖音频素材到时间轴→音频轨即时出现；时间轴空白右键「添加字幕」→字幕轨即时出现；顶行「2」按钮或右键「新建轨道2（投放素材）」→显临时空轨槽，拖入后保留；清空后自动消失。`panewins.tlFit` 改读全局 `window.TS` 数据决定显隐（panewins 内局部 S 是窗布局状态）；新增 `syncTracks()`：未手动拖过时间轴高度时只切显隐（用 CSS 默认行高，不把时间轴越压越矮），设过高度才走原 `tlFit` 分配/折叠。
- 需求【2】主轨波纹删除：新增 `ClipKit.deleteSelected()` 统一删除入口（工具条垃圾桶/Del/Backspace共用）；主轨删任意段后经 `layout()→packMain()` 后面全部左移贴紧；右键删除同样走 layout→packMain；音频段/字幕句也可被 Del 删除，删空即自动隐藏整条轨。
- 需求【4】主轨始终从 00:00 连续：新增 `packMain()`（按 start 稳定排序，首段 0，后段 start=前段 start+dur），每次 `layout()` 开头无条件执行（覆盖初始化/存档还原/添加/删除/粘贴/拖动松手/闭合空隙/停用启用）；所有主轨增删/拖动/Alt复制都因 layout 自动收拢（Alt 副本自动贴到原段末尾；普通拖左移被磁吸拉回连续位）。次要轨道不强制。
- 涉及文件：ui/tela-director/js/timeline.js、clipkit.js、panewins.js。测试：tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30 全绿；smoke 本批 T1 断言全 PASS（空轨隐藏/拖音频现轨+删空消失/右键字幕现轨+删空消失/轨道2新建→拖落→删空消失/主轨波纹删除三入口+自动贴紧）。M1/M2 旧断言因另一 agent 在改 tela-store/素材库仍红，不属本批。

### Tela 导演台 · T2 音频/字幕选中联动与顶行图标换组（2026-12-24）
- 三类对象互斥选中：点视频片段清音频/字幕选中；点音频轨音频段（`selectAudById`）清视频/字幕并高亮青色描边；点字幕小块清视频/音频并高亮；顶部用 `grpVideo/grpAudio/grpText` 三组 `.tb-group`（`.grp-off{display:none!important}`，避免 fitRows 内联 display 探测把隐藏组又放开）按选中对象切组：选音频→🎚音频参数 / 🔇静音(vol=0再点恢复上次音量，钮点亮) / ⧉复制到其后 / 🗑删除；选字幕→✎聚焦右侧文本 / A- / A+ 改字号(真实写 `sub.fs`，时间轴小块字号同步) / ⧉复制到其后 / 🗑删除；视频或无选中保持原视频通用组。主操作（播放/帧步进/缩放/加轨/⋮/▶运行）不受影响，窄窗仍由 ≫ 收纳。
- 右侧音频面（clipkit.audioFace）：补真实可编辑字段 起点 `audstart` / 时长 `auddur`（写回 S.auds.start/dur 并 layout 重排），连同已有 名字/音量/淡入淡出/响度归一 全部双向回显；滑杆拖到 0 时顶行静音钮同步点亮（commitSlider→updateToolStates）。
- 右侧字幕面（subsFace）：文本/起点/长度 + 新增 字号 `subfs`（8–48，写回 sub.fs，renderSubs 应用 fontSize）+ 颜色 `subcolor`（写回 sub.color）；`ClipKit.refreshFace` 供顶行按钮改数据后刷新右面板回显。
- 删除统一：`ClipKit.deleteSelected` 已覆盖音频/字幕（上批新增），Del/工具条/右键/顶行 🗑 都真实删除并联动空轨自动隐藏；选中音频时 Del 不会误删视频段。
- 涉及文件：ui/tela-director/index.html（时间轴菜单组）、css/timeline.css、js/timeline.js、js/clipkit.js。独立探针（workspace/_t2_dbg.cjs）与 smoke T2 两条全 PASS：音频点选→音频面/音频组→改名1.5S/20s/50%→静音回50%→复制+1→删副本→Del删最后音频轨消失回视频组；字幕点选→字幕面/文字组→文本/20#ffcc00/A+到21px 渲染同步→✎聚焦文本→复制+1→删副本→逐句删光字幕轨消失回视频组。tdcdp/audit_four/shrink 受另一 agent 并发写共享文件影响上一轮不理想，本批不改布局门禁相关；待其落定复测。

### Tela 导演台 · T2.5 需求8/9（落轨规则+总帧动态）与 T10 主轨首尾帧图片占位符（2026-12-24）
- 【8】`addFromAsset`：视频仍用真实时长；**图片落主轨/轨道2 固定 dur=2s（48帧@24fps）**，缩略图正常显示；音频素材（kind aud）拖到时间轴/音频轨→走音频分支真实时长并 layout→空音频轨立即出现、已有则落音频轨；`tlDropHandlers` 增补 aTrack 投放（非音频误投按主轨素材处理）。空轨与T1规则兼容，占位符不算素材不建轨。
- 【9】`layout()` 去掉 `Math.max(50,…)`：`computeTimelineEnd()` = 主轨/轨道2/音频/字幕所有实际占时片段的最大 start+dur；空轴 `S.total=0`（画布固定 240px 仅用于显示空态引导，标尺只画 0 刻度不崩）；删段/缩音频后 total 即时缩短（例：图片主轨2s+轨道2图片2s→total2；加音频3.25s→total3.25；删音频→2；删光→0）；顶行新增读数「总N帧·总时长」`#totFrames/#totDur` 同步，`#frameNo/#timeSec` 播放头刻度仍钳制 0..S.total。首尾帧占位符无 dur，不影响 total。
- 【10】顶行左侧视频工具组新增按钮 `#btnSlotAdd`（🖼 图标）：点开小菜单「⬅在片段前加首帧占位符 / ➡在片段后加尾帧占位符」；作用于当前选中的主轨片段（未选/选的是轨道2则 toast 拒绝）；同侧已有不重复叠加；默认/恢复存档/生成/拖素材均不自动添加占位符。
  - 数据：挂在主轨 clip 上的 `c.headSlot` / `c.tailSlot` = `{img:url|null, source:'manual'|'captured'|null}`；无 dur、不参与 packMain/净时长/净总帧/导出 plan，主轨仍连续贴紧。随 S.clips 自动进 M2 快照（未改 tela-store）。
  - 模式：`window.getClipGenMode(c)`/`TelaSlots.getClipGenMode`：head+tail→first_last_frame 首尾帧生视频；仅 head→first_frame 首帧图生视频；仅 tail→last_frame 尾帧图生视频；都没有→读 c.libMode/c.sourceMode 扩展点，缺省 text2video（当前片段库暂无字段，运行时黄「文生视频/多参生视频」）。每个 clip 同步 `c.genMode` + `data-gen-mode` + title 悬停提示。
  - 视觉：片段左/右边缘的零宽小徽章 `.clip-slot.head/.tail`（空显示「首/尾」，有图显示缩略图），title 标明占用0帧/模式；不占片段排列、不挤压帧位置。
  - 悬停：鼠标移到徽章上方→`#slotHover` 气泡固定在鼠标上方（`top = clientY - 气泡高 - 16`，图片加载完再重算一次保证仍在上方）；有图显示该图+来源说明，空图显示「空占位符·拖入图片素材或点运行自动截取前段视频末帧」；移出即隐藏。
  - 拖图：素材区图片卡 dragstart 载荷 `application/x-tela-asset` drop 到徽章→`setSlotImage(...,'manual')` 存图片 URL 并显示为徽章缩略图/悬停大图；stopPropagation 不误落成新片段；非图片(视频/音频)drop 拒绝并 toast。右键徽章可移除占位符并还原模式。
  - 运行自动截帧：run.js 的 `#btnRun` 改 async，在演示进度开始前 `await TelaSlots.fillEmptySlotsByRun()`：遍历空占位符——尾帧取「所属视频片段」末帧；首帧取「主轨紧挨着的前一段视频」末帧；用隐藏 `<video>` seek 到 `dur−1/FPS` → `canvas.drawImage` → `toDataURL('image/jpeg')` 写回 `slot.img/source='captured'/capturedFrom`；只填空占位、手动图绝不覆盖；前无视频/非视频保持空并统计 blank、截帧失败统计 failed 并 toast 原因（file:// 画布污染如实报失败保持空；HTTP 同源可截）。**现有运行仍是本地演示模拟进度，真正 AI 后端生成尚未接入；本次真实做的是占位符/模式判定/材质拖放/真实视频末帧截取。**
  - 涉及文件：ui/tela-director/js/timeline.js、js/run.js、index.html（时间轴顶行/总读数码）、css/timeline.css（徽章/气泡/菜单样式）。未碰 tela-store/backend/媒体架配置。
  - 证据（workspace/_t8_9_10_probe.cjs，独立CDP，file://+HTTP 8794 同源）：空轴 total0/画布240/刻度1；图片主轨dur2/48帧、轨道2 dur2；音频3.25s total3.25且轨出现；删音频/删段后 total 2→0。T10：无占位默认 modes全 text2video；libMode fallback multi_ref；菜单 head/tail 两入口；head→first_frame、head+tail→first_last_frame、仅tail→last_frame；重复同侧不叠加；total/netDur/starts/plan 数无变化；hover 空/有图 both above=true 且 move 出血隐藏；drop 非图片拒绝、drop 图片 manual+徽章显缩略图；HTTP 8794（page.route 拦 __state 不写配置）：fillEmptySlotsByRun captured=2 failed=0 blank=1（首片段head无前段视频保持空）；c0尾帧→c1.headSlot 为 data:image/jpeg、source captured、from=c0.id；c2.tailSlot 取本段末帧；c1.tailSlot 手动图原样保留 source=manual；total/netDur/plan 全程不变；badgeImgs=3。无 JS 错误。
- 测试：tdcdp 24/24（ab20517后独占实测）；audit_four/shrink/整份smoke 因另一 agent 仍在改 tela-store/main 且与 lead/另一测试并发共用CDP暂无稳定数字，独立探针全绿。T12的T1/T2 smoke断言此前已全 PASS。

### Tela 导演台 · T3 播放头实时预览 + 帧步进（2026-12-24）
- 可抓播放头：`.tl-playhead` pointer-events:auto + 10px 热区（cursor ew-resize），`#playhead pointerdown→startScrub`；标尺/主轨空白仍可点拖。每移动一帧 `setPlayT`→`positionPlayhead/updateInfo`→`schedulePreview`（rAF 节流）；松手再落一次精确帧；拖时若在播放先暂停。
- 监视器实时跟帧：`renderPreviewAt(t)`（暴露 window.renderPreviewAt）按 S.playT 找命中：轨道2 上层优先覆盖主轨；跳过停用片段与 tkHidden 隐藏/独奏排除的轨；真实视频用单一 `<video muted preload=auto>` 复用，换源后等 loadedmetadata 再 seek 到 `t-start`（修复换源时 readyState 仍为旧值导致 seek 丢失；applySeek 用实时 S.playT 计算）；暂停时 pause + currentTime；图片/占位图直接换 `<img>`；无素材/未生成返回 `#stagePh` 空态提示（空轴文案「时间轴还是空的…」）；stageMeta 显示片段名+片内时刻/总长+生成模式。`layout()` 末尾也 schedulePreview，片段删/移/总长变时画面同步。
- 播放从当前帧：`togglePlay` 非空才播放；开始时让预览 video `play()`，`tick` → `setPlayT` 每帧→schedulePreview 使真实视频画面跟着走（偏差>0.18s 校 currentTime）；暂停时 pause + 精确 seek；播放到 S.total 自动停。
- ←/→ 逐帧：`stepFrame(dir)` 取整到帧后 ±1/FPS（FPS24=1/24s），clamp 0..S.total，播放中先暂停，暂停态也立刻 `renderPreviewAt`；keydown 输入框豁免内新增 ArrowLeft/ArrowRight（preventDefault）。原 btnPrevSeg/btnNextSeg 两按钮改「◀ 上一帧 / ▶ 下一帧」并 title 标注 ←/→ 1/24 秒=1帧，点击同 ef（jumpSeg 仍保留为函数但不再绑按钮）。
- 文件：ui/tela-director/js/timeline.js、css/timeline.css。
- 证据（workspace/_t3_probe.cjs，HTTP 8795 + page.route 拦 __state，真实 5 段 mp4）：初始 t0 预览第一段真视频 readyState≥2；mouse.down 抓蓝线拖到 t7.0 未松手：playT=7、left126px、stage video 当前片第3段 src 041111.mp4、currentTime0.2=paused、frameNo168/timeSec7.00s；继续拖到 t10.9 换源 042358.mp4，seek 完成 currentTime=2.47 (=10.9-8.43) paused；←→：2→2.0417(frame49)→2(48)，按钮同效；播放：pre t0.4 →0.9s 后 playT1.305/video currentTime1.269!paused、再 0.7s 后 playT2.005/vT1.971；暂停后 playT2.005/vT2.005 paused；轨道2放图片覆盖主轨在 t1 显示 img(meta 图片片段)，隐藏轨道2后回主轨视频025856.mp4；清空全轨 total0 → stagePh 显示「时间轴还是空的…」无残留媒体；无 JS 错误。smoke 已追加 T3 四组断言（待与 lead/audit 并发窗口错开后复测）。

## 媒体架批次B实装（2026-12-24）：顶行四标签 + 左列类型菜单 + 两维求交
- 顶行 = 来源/语境维四格：全部｜片段｜收藏（筛选位，再点已选=回全部）＋ **导入动作位**（点击弹「导入文件（单/多个）/ 导入整个目录」二选一；folderPick 用 webkitdirectory；tdmenu「导入媒体」改指 mImport）。网格区不再有导入/添加按钮（addAll 与 allGrid addcard 退役；参考图区加卡保留）。
- 左列 = 类型维九格：全部/图片/视频/音乐/语音/角色/场景/道具/构图；与来源维**两维求交**（matchType：图片/视频按媒体类型；音乐/语音按推导 subtype；角色/场景/道具/构图=分镜类型 subtype，跨图与视频）；再点已选=回全部。**「已用」从筛选项降级为仅卡片角标**（P1 机制不变）。
- 片段视图：选中态指纹 600ms 轮询联动（不碰 clipkit 在途代码），显示选中片段引用的素材（srcId/URL 双命中）；未选时空态引导「点选时间轴上的片段——它引用的素材会全部显示在这里」。收藏视图：toggleFav + localStorage `qstudio.tela.favs` + **M2 快照 favs 字段**（跨会话持久）+ 卡片 ★ 角标（右键菜单入口批次C 上线）。导入素材：稳定 id（名+大小+修改时间 djb2 哈希，收藏跨会话可用）+ 扩展名定类型 + 音频命名启发式（与后端 voice/music 同规则，见批次A节）；blob URL 导入项刷新后失效——持久拷贝目录批次C 解决。
- 断言随架构重写（媒体架区归我）：f17 重写为两维新语义（夹具素材是图片——我首版写反成视频，已纠）；新增 f28 真实 177 素材组断言：全部×图片126/视频46/音乐1/语音4、点片段→片段视图显引用1张、toggleFav→收藏1张+localStorage+★角标、已用角标 6 张保持。
- **M2 存档断言 race-free 重写（lead 认可）**：旧断言「新开无存档不写镜像」与防抖自动存盘存在时序竞态（此前靠侥幸通过，并发污染时必红）。新流程：旧页清存档→900ms 等 pending 防抖落出→再清→goto（**不 reload**——reload 会读到 init 后写入的镜像造成假 restored）→断言 init 未还原且无存档→1.5s 后仍无（init/showcase 抑制期不写）→操作触发自动写入（原有内容完整性断言不变）。**隔离通道验证：M2 原始语义本就成立，前几轮红全是并发污染。**
- **测试通道迁离 9222（lead 根治方案）**：四测改用专用 headless Edge——`--headless=new --remote-debugging-port=9223 --user-data-dir=workspace\.edge_test --no-first-run --disable-extensions --use-angle=swiftshader`；四脚本 connect 改 `process.env.TELA_CDP || http://127.0.0.1:9223`；新增 cdp_check.cjs 连通自检。效果立竿见影：audit_four 自动回 76/76，此前 tl-a 审计中的「时间轴 1/测试2/总1488帧」等他人场景数据与 M2 假 restored 全部消失。
- 责任区测试（9223 隔离通道串行）：**smoke 58/3 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30**。smoke 3 豁免全归他方：①②「v3窄窗/1400默认 时间轴顶行」= T1 系列给 tl-a 新增按钮吃收纳预算（其作者适配）；③「T3 空轴预览回空态」= 对方 9fede13 T3 提交自身断言未适配（其节内自注「待并发窗口错开后复测」）。
- 入库事故记录：本批次 index.html 媒体架 DOM 块（四格/九格/folderPick）被其他会话 a92b593/6773505 的整文件提交顺带入库（内容与我的补丁一致，无需重复提交，特此注明）；本 commit 仅含 JS 逻辑层（media.js 全重写、state.js src/mtype/favs、tela-store.js 快照 favs、tdmenu.js）。

### Tela 导演台 · T4 片段信息带/视频波形 + 顶行右侧三开关/轨道设置/缩放滑轨（2026-12-24）
- 片段卡片重排（renderTrackClips）：顶部深色信息带 `.clip-info` 19px——真实文件名（`clipFileLabel` 从 version URL basename/asset.file 取，如 2026-12-14_025856.mp4；`middleEllipsisName` 中间省略保留头尾+扩展名，title 全名；窄片段按剩余像素自动减字数）+ 紧凑时长 `mm:ss.ms`（title 保留完整 时:分:秒:帧 `fmtTimecode`，如 5.17s→00:00:05:04）；版本胶囊仅多版本时显示小字 v2/2；原编号退到缩略图左下小圆点 `.cnum`（textContent 仍为编号，f10兼容）；miss/ctag 保留。下方 `.clip-body` 放真实缩略图/视频；**视频片段追加 `<canvas class="clip-wave">`** 高度=波形占比档（low20%/mid36%/high58%），`drawClipWaves()` 按 canvas 真实像素画音频包络：`requestVideoPeaks` 用 WebAudio `decodeAudioData` 解视频 URL 音轨（真峰值缓存，失败/等待显示稳定 hash 示意波形 data-peaks=synthetic）；图片片段无波形。实际 HTTP 默认 5 段：3 段解出真峰值(real)、2 段 fail 保持示意(synthetic)并如实标在 canvas.dataset.peaks；不假称全部真波形。
- 顶行 tl-a 重排：移除左组 zoom；右侧按剪映序新增 ① `#tlToggles` 三开关：`tgMagnet` 主轨磁吸 / `tgSnap` 自动吸附 / `tgLink` 联动 + ▾`tgLinkCaret` 下拉（可切总开关/带字幕/带标记）；默认全开，`.on` 青色高亮，状态/偏好存 `localStorage qstudio.tl.prefs.v1`（`window.TLPrefs`；不改 tela-store/配置结构）② `#tlDisplayG` 显示设置▾：`showWave/showInfo/showJoins` 真实切视频波形/信息带/接帧条（`#panelTl.tl-nowave/.tl-noinfo/.tl-nojoin`）③ `#btnTrackSettings` 尺子齿轮图标→浮层：轨道高度滑杆 48–140px（真实改 `--vtrackH`/tkRowV1 行高/片段高，syncTracks+tlFit 均读 TLP.trackHeight；波形 canvas 重绘）＋ 波形占比三档▁▄█（写 TLP.waveRatio，改 `.clip-wave` 高度20/36/58% 并重画，选中档 `.on` 青色）④ 缩放 −(zoomOut)/`#zoomSlider` 连续滑轨(4–80px/s) / zoomIn + 顶行 % 同步；滚轮/−＋也同步滑轨 ⑤ ⋮ 参数面板 ⑥ 蓝 ▶ 运行仍最后。`.tl-prio` 两级让位：先收 tlNameChip+三组读数，仍不够再收 `.tl-opt`（三开关/显示/轨道设置组）进 ≫；`.tl-keep`（运行/⋮/缩放/播放等）永不被收。项目代号 projChip / runState 永久让位给必需读数（CSS display:none）。1400 实测 sw=cw=1044 无 ≫、读数全可见；窄窗 opts 可进 ≫ 下拉（用 title 作条目名）。
- 真实行为：`attachClipDrag` 改造——自动吸附：拖任意片段(主/轨道2)靠近其它片段边/播放头 8px 内出现 `#tlSnapLine` 青色对齐参考线并吸到该边（真实测试拖 v2 图片夹 raw2.9s→snap end到5→start=3.0 且过程中 line 可见；关 tgSnap → 同拖落2.9 无线）。联动：移动视频段落定后，旧区间 [oldStart, oldStart+dur) 内字幕起始与标记 t 按实际 Δt 平移（主轨按 packMain 后最终起点算；linkSubs/linkMarks 可单独关）；实测 v2 片段0→4s：字幕0.5→4.5、标记1.0→5.0；关联动后同拖字幕/标记留在0.5/1.0。主轨磁吸：开时拖主轨片段落 0.1s 磁格并照常 packMain 贴紧；关时拖动过程连续自由，但松手仍按需求2/4硬规则 packMain 连续（边界已如实说明）。
- 文件：ui/tela-director/js/timeline.js、clipkit.js（fitRows 两级让位+title兜底）、panewins.js（TPrefs轨道高+重绘波）、index.html（tl-a右组/读数）、css/timeline.css（信息带/波形/开关/滑条/浮层；含顶行紧凑与隐藏projChip/runState）。
- 证据（workspace/_t4_probe1/2.cjs，HTTP 8795 + 拦__state）：默认卡 file title=2026-12-14_025856.mp4/visible 20…6.mp4、dur 00:05.17、title完整时码 00:00:05:04、infoH19/bodyTop779、waveH24px 36% data-peaks real/synthetic；顶行 sw=cw1044 无≫、三开关 on、slider18/100%；轨道设置滑杆→70：pref70, --vtrackH70px, clipH87→61, rowH70, waveH14；波形high→58% 38px、low→20% 13px、选中on切换；zoom滑轨36→S.zoom36/200%/canvas675.72px，zoomOut→28.8/160%/slider29；tgSnap关/回、联动下拉3项、linkSubs可切；显示设置 showInfo→tl-noinfo/info disp none/body top0，showWave→tl-nowave/wave none；自动吸附真拖 on line可见start3.0 vs off 无line start2.9；联动 on subs0.5→4.5 mark1→5 vs off 留0.5/1.0；无 JS 错误。

### Tela 导演台 · T5 取消全部窗口右上角拖动/折叠三钮（2026-12-24）
- panewins.js：boot 不再调用 barFor/placeBar 注入 `.pw-bar`（⠿ 换位把手 + 窗型图标 + ▾ 折叠钮）——DOM 0 个 `.pw-bar/.pw-c/.pw-grip/.pw-name`；注入 CSS 中所有 `.pw-bar/.pw-grip/.pw-name/.pw-c/.pw-collapsed` 规则删除；只保留六根 `.pw-gut` 拖拽分隔线（media/right/tl/tags/tlx）与 2px 缝不变。
- 旧折叠态彻底忽略：读 localStorage 时强制 `S.collapsed=[]` 并 boot 时 `persist()` 清掉旧 collapsed 集合；`uncollapseAll()` 会移除残留 `.pw-bar` 并恢复任何 `.pw-collapsed` 窗；M2 `PaneWins.applyState(snapshot)` 里即使 `collapsed:['panelRun','panelTags',…]` 也强制清空、不再 applyCollapse；四窗同级互不遮挡/圆角/2px 缝/顶行一行菜单/≫收纳硬门禁保持。
- 旧 API `PaneWins.togglePanel/expandAll` 改为空操作（togglePanel 仅 toast「窗口折叠已取消：窗口固定在当前布局，只保留分隔线可拖大小」），tdmenu 旧「折叠⇄展开」菜单项不再让窗口消失（未改 tdmenu.js）。拖宽/拖高/拉长模式/比例记忆照旧。
- 文件：ui/tela-director/js/panewins.js。测试同步改写（workspace 未入库）：tdcdp 第6节由「折叠补位」改为「T5 无按钮+旧 API 空操作」（其他节保留）→ tdcdp 24/24；smoke f20/f23/f26/M2 相应去掉把手/折叠要求，f22b 改为 T4 顶行新读数/新控件可见（旧 f22b/f23/f26 的 pw-bar 断言作废）。运行结果：**tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30**（全绿）；smoke 自有 T1/T2/T3/T4/T5 断言全 PASS（T3 空轴一条我测试里漏清 audio/sub 已修正为全清；T4 keepVis 去掉原本仅在折叠时才显示的 tlFoldBtn 之后 PASS）；M1/M2 旧真实素材/镜像用例仍被另一 agent 文件态（file:// 下 S.all/卡片为空，其刚提交的 media.js 对 file:// 行为）阻断，非本批改动；其独立测试已由其负责。
- 独立探针 workspace/_t5_probe.cjs + _t5_nobuttons.png：预置旧 localStorage collapsed 五窗全名 → reload 后 bars0/collapsedDom0、五窗全部可见（media295×612/run701×612/tl997×252/script401×639/tags401×225）、旧 collapsed 写回 []；`togglePanel('panelRun')` 返回 false 仍显示并 toast；`applyState({collapsed:['panelRun','panelTags'],…})` 后两窗仍展开、localStorage collapsed=[]；无 JS 错误。

### Tela 导演台 · 批次C 媒体架：排序/卡片缩放/时长徽章/智能截断/右键菜单/导入 IndexedDB 持久化 + M2 还原回写循环根治（2026-12-24，impl-4）
- 排序：素材架 m-search 行新增 `#matSort`（创建时间/导入时间/名称/文件类型/时长）+ `#matSortDir`（↓升/↑降切换）；media.js `SORTERS/sortAssets/assetTs`——创建时间取 manifest `mtime`（后端 stat 新增 mtime+size，file:// 下真实可比）、导入时间取 `importedAt`、类型按 kind+扩展、时长按 `dur`；默认 created/desc。持久：localStorage `qstudio.tela.sort/sortDir/gcell` + M2 快照 `ui` 三键（buildSnapshot/applyStateToMemory 双侧接线），刷新与重启插件都保留。
- 卡片缩放：`#gridZoomOut` − / `#gridZoomIn` ＋ 四档 GCELL_STEPS=[90,120,160,210]；base.css `.grid` 改 `minmax(var(--gcell,90px),1fr)`，gcell 写 CSS 变量即时重排。
- 时长徽章+智能截断：视频/音频卡右下 `.mdur` 显示 `mm:ss`（真实 51 张=46 视频+5 音频，时长源=manifest dur）；长文件名 `smartCutName(name,26)` 显示「头…尾」且完整保留扩展后缀，`title` 保全长名（uuid 名实测 `1b1849fc…50fa.mp4` 形态）。
- 卡片右键菜单（media.js `openCardMenu`）：收藏（☆/取消）、「预览」（进收藏预览同款）、移除（`window.mediaDeleteAsset`：连删 IndexedDB blob + `removedMaterialIds` 记录 + markDirty——防下次 manifest 扫描复活）；点别处即关。设计口径（lead 定）：**参考图片·「本段用」区不受左列类型筛选影响——参考区恒显示全部参考图**。
- 导入 IndexedDB 持久化：新库 `qstudio.tela.imports`（store `blobs`）存导入文件二进制；`addImportedFile`→`impPut`（djb2 稳定 id）成功后素材 `persisted=true`、url 为 `blob:`；重开页面 `restoreImported`（600ms）按 M2 快照 `state.imported` **白名单**复活——白名单为空数组=清空全部 IDB 残留（移除后不复活），`undefined`=旧存档无该字段=放行全部（向后兼容）；`mediaDeleteAsset` 连删 IDB 项。修 `impGetAll` 读取竞态：allKeys/getAll 各自 onsuccess 收齐再返回（此前先完成方提前读未完成 result 抛 IDBRequest 'result' not finished）。
- 后端：`lib/tela-director-backend.js` scan 的 stat 增 `size+mtime`；重跑 `scripts/scan-tela-materials.mjs` → `data/materials.js/json`=177 条（148 素材库+29 插件输出库 gen）、51 条带真实时长。file:// 静态清单与后端动态清单同时长可比，排序两模式一致。
- **M2 产品级修复（本轮测试污染的根治，两处）**：① `restoreIntoState` 还原成功后 `lastSig = buildSnapshot()` 基线复位——断掉「还原改变 S → 450ms 签名轮询判脏 → 650ms 防抖把刚还原的现场再写回存档」回写循环（此前表现为 clear 存档永失效、下一张全新页被毒档假还原）；② `restoreImported` 延迟 1200→600ms，缩短新页 IDB 复活链与导航的交叠窗。
- 测试卫生（workspace 脚本，不入库）：四测固化 9223 专用 headless Edge（`--headless=new --remote-debugging-port=9223 --user-data-dir=workspace\.edge_test`，PID 记录在 `.edge_test\test_browser_pid.txt`；9222=用户实例已弃用为测试口）；smoke M1 段改**循环净化**（goto 新 URL→等满回写周期→检毒并清，≤5 轮，达标判据「init 无存档+showcase 真实」——基线复位后被污染的历史页不再回写，2 轮内必达）；所有清档点=2000ms drain + 只清 `qstudio.tela.state.v1` + `deleteDatabase(qstudio.tela.imports)`——**不删 `qstudio.pw.tela.v1`/`qstudio.tl.name`**（删它们会改快照签名→卸载 flush 无条件回写毒档，本轮实证）；「刷新后还原」语义一律用新 URL goto（file:// `page.reload()` 有脚本重载竞态+unload 冲刷，实证引发 materials/tela-store 缺载假兜底）；收尾先 `goto about:blank` 再 clearDataForOrigin(local_storage+indexeddb)。
- 验收数字：**smoke 61 PASS / 5 FAIL · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30**。smoke 5 红全为他方 U 系列行为重设计连带（豁免，附归因）：D1 折叠态保留（3e5f264 U1 折叠行为）、D2② 停用片段导出计划（U1 历史栈后 planAfter=4≠lastPlan=3）、D2⑤ 快捷键速查入口（⋮ 面板结构 U1/T4）、T3 预览跟 playT（meta 文案=f6f82ba T4 片段信息带行为）、「无 JS 错误」（timeline.js 折叠路径未设防元素的 onclick 赋值 null=U1 连带）；另记：3e5f264 提交窗口内 td/audit 各一次瞬态红/崩（pw-bar DOM 换位瞬间撞上测试读取），工作区静止复跑即全绿。批次C 自有断言（M1 真实清单×2/M1 拖落/M2 四件套/f27/f28/批次C 排序/缩放/徽章截断/右键收藏/导入 IDB 持久）全绿。
- 文件：ui/tela-director/js/media.js、js/state.js、js/tela-store.js、css/base.css、index.html（m-search 行排序/缩放控件）、lib/tela-director-backend.js、data/materials.js+json（重扫产物）。生效：导演台页刷新即可；后端改动需重载插件（lead 侧）。

- **时间轴 U 系列 + W1 + V 播放器（impl-tl-u-v，接替 QUOTA 失败的 impl-tl-opt）**：
  - `3e5f264` U1+U2a：历史栈（Ctrl+Z/Y 80 步快照式）· 鼠标四模式 A/B/[/] · 音频自由拖动+前后边框 6-8px 热区裁剪（帧对齐/inPoint/波形切片）· 片段边框裁剪 · 帧对齐分割 · 向左/向右裁剪；全编辑入口入撤销栈。
  - `6f31405` U2b：定格（播放头插 3s=72 帧静帧，真截帧，file:// 污染降级占位并如实提示）· 倒放 c.reversed（源片反向取帧映射）· 镜像 c.mirrored（scaleX(-1) 真翻转）· 裁剪弹层（比例 自由/1:1/16:9/9:16/4:3 + 缩放滑杆，写回 c.crop 真应用；无旋转控件按用户要求）· 升格慢放 1×/0.5×/0.25×（时长帧数按倍率重算顺延，非真实插帧已注明）。
  - `595916d` U3：「添加」=主轨末尾 5.00s=120 帧空视频素材占位符（c.ph 虚线块）·「添加音频驱动素材」钮（未选中 toast「请点击 + 号添加空视频占位符并选中」）· 拖音频卡到占位符=绑定/换绑、占位符下画波形（按 inPoint/dur 切片）、时长按音频帧对齐顺延。
  - `1788f29` U4：顶行按用户顺序总重排（新建|模式▾|撤销|重置=重做|分割|左右裁剪|删除|手动标记|定格|倒放|镜像|裁剪|升格|播放|上一帧|下一帧|复制|添加|音频驱动|首尾帧占位 + 右组三开关/显示设置/轨道设置/缩放滑轨 + 运行末尾；JS 组装不动共享 index.html）· 撤下 📷/1·2·♪·文/📁/🎵/⋮ 钮（⋮ 参数面板原节点搬进右「时间轴属性」面）· 接帧条 .join 退役（显示设置改「首/尾帧小图」开关）· 新建=真空时间线+名字胶囊时间线列表（V0 最小多时间线；列表仅本机内存，当前条内容随 M2 存档）。
  - `56b8314` W1：胶囊信息条（比例·分辨率·时长·声道🔊/红斜线🔇）在蓝运行前，只显示不设置；genParams{ratio,width,height,sound} 挂 clip 随快照持久化（W2 面板将写这里）。
  - 本条 V：播放器剪映化——V1 标题左上（选时间轴=播放器-时间线0n / 点素材=正在预览-视频/图片/音频）· V2 「≡」菜单（调色示波器 Waveform+Vectorscope 开/关，随预览帧实时绘制；导出静帧画面→POST /api/qwen-studio/tela-frame-export 落盘 <素材库根>/静帧/<素材名>_第N帧.png）· V3 底部条（左下 时:分:秒:帧/总长 · 正中 ▶播放自顶行搬来 · 右下 预览缩放 适应/50%/100%/200% 循环+全屏）。后端新模块 lib/tela-director-frames.js（防路径穿越+原子写，单测过）；lib/index.js 注册 exact 路由（需重载插件生效）。
  - 边界如实：倒放播放中逐帧 seek（HTML5 无负 playbackRate）；升格非真实插帧；file:// 下画布污染→定格降级占位、示波器显示同源限制、静帧导出失败如实提示（HTTP 同源/插件网页可用）；运行/导出成片链路仍是演示后端。
  - 测试卫生（重要）：探针残留的旧 app 页面（带自动保存循环）会污染共享 9223 的 pages()[0] 造成 tdcdp/audit 假红——测试前必跑 workspace\_tidy9223.cjs 清残留页；localStorage 残留镜像同理会恢复出空态，探针前置 Storage.clearDataForOrigin。
  - 门禁：tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30（U1/U2b/U3/U4/W1/V 每批独跑复测）。

- **W2a 视频片段参数面板 10 菜单（impl-tl-u-v）**：提示词（genParams.prompt+标签库仅本页显示、点标签追加进片段提示词）｜采样（采样器/步数/CFG/负面词/分辨率档/时长档，默认对齐 config/视频.json）｜引擎（exe+浏览+版本）｜模型（模型/python/VAE+Lora 多行 路径/强度/开关/增删）｜AI导演（W2c 接入，如实未接通）｜画面（名字/时长/画布/接帧/种子/导出）｜音频（音量/淡入淡出/声道/生成声音开关↔W1 胶囊🔇）｜变速（=升格参数面）｜动画（transition 真实存数据，预览层 W2b）｜调整（P26 九色点真滤镜）。全部真实写 c.genParams{prompt,sampler,steps,cfg,neg,res,durRange,engine,model,lobes[],audio,sound} 随快照持久化。浏览…后端新模块 lib/tela-director-fs.js（只读列目录/绝对路径/拒 ..）+ lib/index.js 新增 exact 路由 tela-fs（与 tela-frame-export 一起需重载插件生效）；file:// 打开时浏览…如实提示手动粘贴。探针 _w2a_probe 全绿；门禁 tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。

- **2026-12-24 · R1–R7 全量补齐与返修（impl-final-w2，模型切换后重新核对）**：
  - R1 W2b 参数面板后六项富化：画面（文件名/缩放/等比缩放/背景填充/蒙版/美颜美体）· 音频（音量/淡入淡出/响度统一/声道配置/声道分离/人声美化/变调/立体声平衡）· 变速=升格（点顶行升格钮直接打开「变速」页，含自定义倍率）· 动画（7 种过渡预设+时长，存 c.transition，时间轴转场小标记+预览层叠化/擦除/推拉真生效）· 调整（基础调色/HSL 8 通道/亮度曲线可拖可视化编辑/色轮三通道/蒙版羽化/色点排，用 CSS filter+clipPath 在缩略图与监视器预览实时生效）；全部按片段存 genParams，随 S 快照持久化。
  - R2 采样联动：引擎版本（tela 0.7 / 0.6）与分辨率/模型档变化真实切换采样字段组（0.7 有 shiftVideo/shiftAudio/quality 二采 LoRA，0.6 有 CRF/文本缓存），来源对齐 config/视频.json。
  - R3 AI 导演：完整聊天 UI + 明确「harness 会话通道未接通」提示，不做假回复；暴露受控接口 window.TelaAIDirector.applyParams(patch) 供后续真通道接入实时改参数。
  - R4 smoke 断言按新规格清扫：画面面→W2 10 菜单、tk2→openTrack2、⋮→右面板快捷键入口、净时长/折叠/读数格式全部对齐；修复 U4 连坐删掉 #zoomPct 读数、W2a 标签库点标签不进已用、时间轴操作未显式标脏导致 M2 清档后不自动保存三处真回归。最终 smoke 66/66 · tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30。
  - R5 示波器补 RGB 分量/直方图（Waveform+Vectorscope+RGB 三块）；导出静帧 HTTP 真落盘实测通过（临时 TELA_MATERIALS_ROOT/静帧/<素材名>_第N帧.png）；W1 胶囊改 tl-keep 常驻运行前，1400 与 760 窄窗均可见。
  - R6/R7 核对：顶行无播放键、监视器底部播放键与空格从当前帧走正常；lib/index.js 两条新路由（tela-frame-export / tela-fs）与新模块 tela-director-frames.js / tela-director-fs.js 防穿越+原子写，测试服务器已补齐同两套路由；需重载插件生效。
  - 文件：ui/tela-director/js/{clipkit,timeline,run}.js、css/timeline.css、scripts/tela-director-test-server.mjs、docs/changelog.md；他人 WIP（base.css/index.html/media.js/tela-store.js）未触碰。


- **2026-12-24 · 批次C 返修（打回①②）+ 持久化竞态根治（impl-4-batches）**：
  - ① 时长徽章按验收移到缩略图**右上角**（base.css .card .mdur top/right 4px，不再占名字行）；菜单项改 .ci 图标 + .ct 纯文本（「收藏/预览到大监视器/移除」），两个菜单加标题行（「素材」/「导入到媒体架」——兼修自动化按文本找元素误击外层容器的坑）；收藏空态文案改「还没有收藏 —— 右键素材卡选「☆ 收藏」…」引导。
  - ② 导入 UI 链路重构（media.js）：菜单点击后运行时真实创建 input[type=file multiple]（1×1 透明可视，非 display:none），[data-imp=file]→pickFiles、新增目录项→pickFolder(webkitdirectory)；不再依赖常驻隐形 #filePick/#folderPick（index.html 已移除死元素——旧元素会挡自动化 waitForSelector 首匹配）；cancel 不立即摘 input（headless chooser 被拦也触发 cancel，秒摘让 input 一闪而过），统一 30s 回收 + onchange 完成即摘。真人链路：点「导入」→「导入文件」→ 页内出现系统文件框。
  - ③ 持久化三连竞态根治（tela-store.js/media.js，全部批次C 遗留问题的总根）：a) 显式脏 vs 签名漂移脏分离（markDirty(explicit)/pollChanges 漂移 markDirty(false)；漂移且存档已被外部清除时自动保存与卸载兜底都不再新建存档——测试/用户清档后「复活毒档」的源头断绝）；b) seed 兜底/半空窗拦截（isSeedFallback+isUnapplied：init 竞态里 S 还没换上真实素材时，自动保存一律 skip——「removed 全量假存档」正是这么写出来的）；c) 还原闸门 whenRestoreSettled：IDB 复活链等还原落定（9s 兜底永不悬挂）再决策，防「S.all 重建覆盖先复活项」与「白名单未就位=全放行」；白名单三级取源（内存→直读存档→全放行）；storage.estimate 门控防「清库页 blocked 连接被晚执行的 deleteDatabase 抹掉新写入」。
  - smoke 重开页检查窗口 2800→5400ms（复活链被闸门串行化后必须盖过最慢合法链）。
  - 门禁全绿：**smoke 66/66（上轮 5 项豁免红已被 R 系列修复清零）· tdcdp 24/24 · audit_four 76/76 · shrink_audit 30/30**；lead 验收脚本 media_review_c2 全程 PASS（DUR-POS TOP-RIGHT · MENU-FAV/FAV-PERSIST · MENU-IMPORT/IMPORT-COUNT 176/IMPORT-F5 176 · MENU-REMOVE/REMOVE-F5 175）。
- 文件：ui/tela-director/js/{media,tela-store}.js、css/base.css、index.html、workspace/smoke.cjs（测试）。

- 2026-12-24 批次D1+D2 媒体架内部化（剪映化收尾）：**D1**① 顶行四格最紧凑（.m-tabs padding 3px、.mt 宽 44px 字号 10 行高 1.2——格高 44→31px 顶行→38px）② 顶行「段 x」计数退役（media.js updateStat 重写）③ 搜索框剪映式：.sbox 包裹＋左侧「⌕」放大镜图标、深色 #11151b 圆角 14px、灰 placeholder 浅色输入、隐形化系统清除钮——废弃白底黑字 ④ 缩放 − 向下扩 5 档：档位 [34,45,57,71,85,90,120,160,210]，34 为真正下限才禁用 ⑤ ＋后新增布局钮 #gridLayout：下拉「竖向 3:4｜横向 16:9｜方图 1:1」写 CSS 变量 --cardAR（.card/.addcard aspect-ratio 随选）——localStorage qstudio.tela.layout＋M2 快照 ui.layout 持久（同缩放待遇，实测跨重开页保持）。**D2**⑥ 「参考图片·本段用」常驻板块移除（#refGrid 删除），交互不减三迁移：时间轴选中片段→媒体架经「选中态指纹轮询」自动切片段视图（0→1 选中自动进入、全取消自动回「全部」；首轮轮询只记基线——showcase 自动选中首片段不抢初始视图）；参考图展示/勾选/删除＋「＋添加参考图」迁入片段视图（#clipRefsHead/#clipRefsGrid）；素材卡右键新增「＋加为当前片段参考」（9 张上限/同素材查重，直入 Picture 引用组）⑦ 顶行计数与小节头随「来源×类型」两维动态：「全部×全部 · 177 项」「全部×图片 · 126 项」「收藏×图片 · 0 项」＋类型维选中时计数条显示该维计数。测试：smoke 新批次D 断言 5 项（顶行紧凑/两维计数/扩档 9 级/布局持久含跨重开页/参考迁移含右键真实加1）全绿，总数 71/71；tdcdp 24/24、audit_four 76/76、shrink_audit 30/30；另修两处测试卫生竞态（m1c 监视器 <img> 解码等待、T3 播放起步窗口 650→1400ms——大页主线程竞争所致，断言语义不变）。刷新页面即生效（纯前端，无需重载插件）。
- 文件：ui/tela-director/index.html、css/base.css、js/media.js、js/tela-store.js（快照 ui 加 layout 键）；workspace/smoke.cjs（f30 新断言块＋f28 自动切换清扫＋竞态卫生修）。

- 2026-12-24 批次D3+D4 悬停预览与窗体润色（批次D 收尾）：**D3** 素材卡悬停「完整预览」浮层 #cardHover（~220×160·position:fixed 浮于网格之上——零扰动卡片位置，实测四卡坐标逐位一致·260ms 驻停才弹防扫过闪烁·pointer-events:none 不吞点击）：图片真放大解码；**视频默认「首帧静图」**（preload=metadata 不解码不播），**驻留 800ms 自动起播**（不点也播·muted），鼠标离开即关闭并暂停；音频卡显信息卡（名/时长/类别）。**D4** 五窗描边卡片圆角 8→**12px**；窗间缝隙 2→**5px**（pw-gut 线宽 9px·负 margin 4px→净缝 5px——保持好拖的 9px 命中热区，audit 实测 gaps=[5,5,5,5]；audit_four 缝隙断言 4..6·宽度守恒容差→6·圆角≥12 与 smoke T5 同步更新，收纳预算自适应不受扰 shrink 30/30）。**导入复活竞态根治（生产健壮性）**：`pagehide` 即释放 IndexedDB 连接——旧页连接 lingering 会把重开页的 open/读排到其后，实测「重开页复活晚于可见窗口」(n=177 假象)；`impGetAll` 加 6s 读超时兜底（排在旧连接后不无限悬挂，下轮 init 自动重试）。测试卫生四项：m1c 监视器 <img> 解码等待；T3 播放起步窗口 650→1400ms（大页主线程竞争，语义不变·断言文本已注明）；M1 sanitize 增清独立收藏键 qstudio.tela.favs（实测被 c2 复验遗留收藏毒染 f28 favN=2）；断言内不再直开 IndexedDB（与还原链 deleteDatabase 版本死锁会挂死整条 smoke——两轮静默挂起实证）。四测终态：smoke **73/73**（新 D3 两项）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30；c2 验收项（时长徽章/收藏/导入/移除）对应功能未动。刷新页面即生效（纯前端，无需重载插件）。
  - 文件：ui/tela-director/js/media.js（#cardHover 浮层+悬停接线+pagehide 释放+读超时）、css/base.css（#cardHover 样式+五窗圆角 12px）、js/paneWins.js（pw-gut 净缝 5px）；workspace/{smoke,audit_four}.cjs（断言随新值+卫生修）。

- 2026-12-24 批次D 视觉验收打回返修①②＋导入复活健壮性根治：**①「选片段→自动跳片段视图」真实点击不生效**（media.js）——根因：选中态指纹轮询只在选中态**变化**时触发，且首轮只记基线（防 showcase 自动选段抢视图）；开页首片段本已选中，用户真实点击「已选中片段」sel 不变→指纹不变→永不跳（lead 两次 page.mouse 取证 + media_review_e 截图实锤）。修法：**document capture 阶段点击钩子**——点击命中 `[class*="clip"],[class*="seg"]` 且 closest 在时间轴窗 `.timeline` 内（面板实证无 id="timeline"；提示词窗 tab-clip 不在时间轴窗内天然排除）→150ms 后若有选中片段且 src≠clip 即进片段视图；轮询保留兜底 Ctrl+A 等程序化选择；手动「全部/收藏」页签不受影响（非片段元素）。**②「片段参考图·当前片段引用…」信息条在「全部」视图残留**——根因：`.subhead{display:flex}` author 规则压过 UA `[hidden]{display:none}`，renderRefs 的 head.hidden 视觉无效。修法：全局 `[hidden]{display:none !important}`（顺带根治 .ctxm 等同族隐患）。**③导入复活间歇失败根治（imp_probe 探针实证）**——origin 层排队：重开页 IDB open 可排在跨页残留连接释放之后，旧 impGetAll 的 6s 超时只包 tx 读不包 open 等待；修法三件套：open 等待 4s 上限（impGetAll race）＋ impDb open onerror/onblocked **不再永久缓存 false**（一次抖动毁掉整页读写→复活恒空）＋写 tx abort 换连接重试一次＋白名单非空读空时 **2s×4 退避再读**；`_impDiag` 轻量埋点（window.__impDiag 记录 open/put/read/退避全程，复活异常可溯源）。测试卫生：smoke 基线复位前关闭其他脚本遗留的导演台页（runBeforeUnload 触发 pagehide 释放其 IDB 连接，实测解 delete-blocked）；f29 复活检查改宽容循环（≤6×2800ms）。新 **f32 断言**（page.mouse 真实点击链）：点未选片段自动跳(参考卡 3)→手动点「全部」回全部且**信息条 hidden 真生效**(headShown false)→**再点已选中片段仍自动跳**——lead 取证场景全覆盖。四测终态：smoke **74/74**（新 f32；f29 复活 tries=1 首轮即中 persisted+blob n=178）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30；media_review_e（lead 验收脚本）预跑 PASS：TABS◣片段 on=true · CLIPREFS vis imgs=3 · D3 悬停/关闭如常。刷新页面即生效（纯前端，无需重载插件）。
  - 文件：ui/tela-director/js/media.js（点击钩子+IDB 健壮性+_impDiag 埋点）、css/base.css（[hidden] 强制隐藏）；workspace/smoke.cjs（f32 断言+复活宽容循环+残留页清扫）、workspace/imp_probe.cjs（诊断探针·不入库）。

- 2026-12-24 画面/音频页返修（返修①②③④：W2b 参数「声称生效」与代码不符的缺口补齐）：**①音频页参数真实作用到预览**——新增 `clipAudioGainAt` + `applyClipAudioFx`（音量 = media.volume；淡入/淡出 = 播放头在本段内位置的增益包络；立体声平衡 = WebAudio StereoPanner 懒接线，首次设平衡且已点 ▶ 播放才接入，接不上如实退回「音量/淡入淡出仍生效、平衡只存参数」；浏览器自动播放策略：无用户手势前预览保持静音，点 ▶ 后解除）；实测 音量60+淡入淡出1s → 包络 头0.03/中段0.489/尾0.03，播放中预览 `media.volume` 由恒 1 变为被包络调制（实测 0.027 / 0.6 随位置变化），`muted=false`。**②「等比缩放」真起作用**——勾选=等比 `scale(s)`，取消=只横向拉伸 `scale(s, 1)`（实测取消勾选后缩略图 `transform: scale(1.6, 1)`，不再锁定宽高比）。**③「模糊铺底」真实化**——新增 `clipBgFillInto` + `.clip-bgfill` 层：图片素材片段用自身画面做真模糊底（实测拖图片落主轨 2.00s=48 帧后 clip-body 首层存在 `background-image:url(该图)` + computed `blur(14px) saturate(1.12)` opacity .82；切「深色留边」层移除、切回「模糊铺底」重建），视频片段无静帧底时退回暗色渐变底并在界面如实标注（不假称真模糊），选项文案改为「模糊铺底（图片真实模糊）」。**④调整页亮度曲线拖拽健壮性**——`setPointerCapture` 失败（合成指针/不支持）曾中断写值并抛 `Cannot set properties of undefined`；改为先初始化 5 控制点、捕获失败不中断、pointerup 释放 + pointercancel 兜底（实测拖拽后 `genParams.adjust.curve=[0,0.25,0.8,0.75,1]` 真实写值、0 JS 错误）。**顺带核正两条探针误判（非缺陷）**：转场小标记与预览擦除本来就正常（首片段 i=0 无「与上一段」转场属规则，之前探针选错片段）——实测 `.clip-trans` 出「转场：向左擦除 0.5s（与上一片段之间）」、播放头入窗时预览 `clip-path: inset(0 40% 0 0)` 真实擦除。**持久化复验**：genParams（pic/adjust/audio）与 c.transition 随 M2 快照保存并在刷新后回显（镜像实测 `"audio":{}`/`"transition":{}` 命中，刷新回显 pic/adjust）。四测（33c81b1 之上）：**smoke 77/77**（新增 3 条返修断言：音频生效 / 曲线不崩 / 图片模糊铺底）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30，与媒体架批次 D 交叉无回归。边界如实：响度统一/声道分离/人声美化/变调 仍只存片段参数（需后端音频重算）；美体属 AI 重绘；视频片段的模糊底需静帧/poster；参数面板改参数目前不入撤销栈（撤销栈覆盖剪辑手势）。刷新页面即生效（纯前端，无需重载插件）。
  - 文件：ui/tela-director/js/timeline.js（clipAudioGainAt/applyClipAudioFx/clipBgFillInto + applyMediaTransform 等比开关 + renderTrackClips/applyClipVisual 接线）、js/clipkit.js（曲线拖拽健壮性 + 画面/音频页说明与「模糊铺底」文案如实化）、css/timeline.css（.clip-bgfill 模糊底 + 媒体层 z-index 压上）；workspace/{smoke,_picfx_probe,_picfx_fix_probe2,_picfx_img_probe}.cjs（断言与探针·不入库）。

- 2026-12-24 画面页续修（返修⑤⑥⑦⑧，承接 lead 第二轮实测单）：**先按 lead 的定位方式（按行 label 找控件、派发 input+change）在 e33c6ad 上复测**——画面页 range 实测**确实落数据**（只派发 input → `genParams.pic.scale=160`；派发 input+change → beauty=70/body=60），缩略图 `<VIDEO>` 真实带 `filter:blur(0.84px) brightness(104.2%)` + `clip-path:ellipse(50% 50% at 50% 50%)` + `transform`，改名写进 `clip.name` 且随 M2 快照持久（刷新回显）。lead 观测到的「pic 仍为 {}」在本仓库现行代码上不可复现；但顺测出**三条真实缺口**并已修：**返修⑤背景填充只在改参数那一刻生效**——片段一重渲染就被 CSS 默认 `#000` 盖回（lead 实测 bodyBg 为空的真因）；新增 `picBgCss()` 统一取色入口，`renderTrackClips` 每次渲染都重建背景色与模糊底层（实测 white 铺底 inline+computed `rgb(242,244,248)`，调 `layout()` 重渲染后仍在）。**返修⑥改了参数监视器看不到**——`#stage` 只显示播放头所在片段，选中片段不在蓝线处时自然无效果；现「改完参数若蓝线不在本段，蓝线自动移到本段起点」（纯选中和手动拖蓝线行为不变），实测 playT=5.191 ∈ 片段 [5.17, …]，`#stage` 媒体与缩略图 filter/clip-path/transform **完全一致**。**返修⑦「美体」此前只存不用**——并入 `applyMediaTransform` 的纵向轻微比例近似（`body=80 → scaleY(1.04)`），pf-note 如实写「美体为纵向轻微比例近似，AI 重绘级需后端」。**返修⑧滑杆只绑 `input`**——程序化/键盘只发 `change` 时不落数据；现 `oninput`/`onchange` 同绑 commit（实测只派发 change → `pic.scale=170` 落数据）。**静帧导出 HTTP 真落盘留证**（TELA_MATERIALS_ROOT 指临时根 + 测试服务器 8799）：`留证素材A_第42帧.png` 71 bytes、PNG 魔数 `89 50 4E 47 0D 0A 1A 0A`；恶意名 `../../../../evil/逃逸名` 被消毒为 `__.._.._.._evil_逃逸名_第7帧.png` 且仍在 `<根>/静帧` 内（目录外 0 文件，防穿越成立）；`tela-fs action=list` 只读列目录正常；真实素材库 `D:\资料\AI素材\静帧` 文件数 0→0 未被污染，临时根已删。四测：**smoke 80/80**（+3 断言：滑杆只发 change 也落数据且 pic 六键齐 / 效果可见（缩略图 filter+clip-path+transform、蓝线定位使 #stage 同步、重渲染后背景不丢）/ 改名即时+进快照）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30，0 JS 错误。刷新页面即生效。
  - 文件：ui/tela-director/js/timeline.js（picBgCss 统一取色 + renderTrackClips 重建背景/模糊底 + 改参数自动定位播放头 + 美体 scaleY 近似）、js/clipkit.js（滑杆 oninput/onchange 同绑 + 画面页说明如实化）；workspace/{smoke,_picfx_lead_method,_picfx_recheck}.cjs（断言与探针·不入库）。

- 2026-12-24 G1+G3 遮挡返修（lead 全量复核打回，真实鼠标场景）：**G1 播放条横跨全屏吞事件**——根因 `#panelRun` 是 `position:static`，`.pl-bar{position:absolute;left:0;right:0}` 于是锚到更外层，实测 pl-bar 横跨 0→1400（top 862）、`.pl-center`(flex:1，宽 1138) 又继承 `pointer-events:auto`，`elementsFromPoint(223,875)` 第一命中就是 `SPAN.pl-center` → 用户真实鼠标完全够不到音轨。修：`#panelRun{position:relative}`（播放条只待在播放器面板内）+ `.pl-bar{max-width:100%}` + `.pl-center{pointer-events:none}`（只有按钮本身可点）+ `.pl-time{pointer-events:none}`。实测修后 plBar=[306,652,736,38] 完全落在 #panelRun=[305,34,738,657] 内、`.pl-center`=[479,474] 在面板内，(223,875) 与 (120,875) 第一命中变回 `CANVAS.waveCv` → `DIV.aTrack`。**顺带纠正示波器锚点**：`.pl-scopes` 此前也因 panelRun 无定位而锚到视口右缘，现回到播放器右上角（V2 设计本意）。**G3 片段/音频边缘被播放头吞**——`hit` 诊断显示 x=94..98 第一命中是 `DIV.tl-playhead`（蓝线 z-index:7 且 `::before` 抓握带宽 10px），紧挨播放头的音频块前沿热区（8px）整片被盖住 → 前沿裁剪点不到。修：抓握带 10px→6px（`::before left:-3px;width:6px`）、顶部把手 10px→8px 并给 cursor:ew-resize，蓝线仍可抓可拖（T3 不变）。**全部用 page.mouse 真实鼠标复测**（不是 dispatchEvent）：① 音频中段：悬停 cursor=grab，拖 140px → start 0→7.778（=140/18 精确）、dur 15 不变、不被 packMain 收拢、不对齐 0，Ctrl+Z 还原 0 ✓；② 音频后沿：悬停 cursor=**ew-resize**，向左拖 100px → dur 15→9.458、start 不变，Ctrl+Z 还原 ✓；③ 音频前沿（此前不可用）：悬停第一命中 `CANVAS.waveCv`、cursor=**ew-resize**，向右拖 → start 0→5、dur 15→10、inPoint 0→5（右端固定、入点前移），Ctrl+Z 还原 ✓；④ 视频片段：后沿拖 → dur 1.63→0.083（裁到最小 2 帧）后续段 packMain 顺延（6.8→5.253 等）、Ctrl+Z 还原 1.63 ✓；中段拖 210px → 主轨顺序 [4,5,6,7,8]→[5,6,7,4,8]，Ctrl+Z 完全还原 ✓。0 JS 错误。四测：**smoke 85/85**（+5 条真实鼠标断言：G1 不吞事件 / 音频拖动 / 音频后沿裁 / 音频前沿裁 / 视频裁+拖+撤销）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30。纯 CSS 改动，刷新页面即生效。
  - 文件：ui/tela-director/css/timeline.css（#panelRun 定位基准 + .pl-bar/.pl-center/.pl-time 事件穿透 + 播放头抓握带收窄）；workspace/{smoke,_g1_measure,_g1_audio_mouse,_g3_hotzone,_g3_edge_cover,_g3_head,_g3_full}.cjs（断言与诊断探针·不入库）。

- 2026-12-24 G2 时间线序号返修（播放器标题「播放器-时间线0n」）：**标题 n 不跟随当前时间线**——两个真因：① `S.timelines` 只存"非当前"的其它条，当前活动条不在序号体系里（lead 实测「列表里只有时间轴1」）；② 标题只在 `setPlayerTitle` 被调用时才刷新，而新建/切换时间线从不叫它，所以名字胶囊已是「时间线02」、标题还挂「01」。**新增稳定序号体系**：每条时间线（含活动条）带 `ord`，当前活动条序号存 `S.tlIndex` 并镜像 localStorage `qstudio.tl.ord`（刷新后仍是同一序号）；新建 = 旧活动条带自己序号进列表、新条取「已用最大序号+1」（切换过也不会重复编号）；切换 = 两条序号互换；`window.Timelines` 增 `index()/pad()/ordKey`；`run.js tlNumber()` 优先取序号体系（无序号才退回从名字抠数字），并在 create/switch 后即时 `setPlayerTitle('timeline')`；列表菜单项前缀序号（`01 时间轴 1 · 6 段`）。**顺带查出一条真实可达性缺陷并修**：时间线名字胶囊 `#tlNameChip` 被放在可折叠组 `tb-group tl-prio` 里，实测 1400×900 下该组 `display:none`、胶囊 rect 全 0（看不见也点不到）——用户根本没有新建/切换时间线的入口；现把名字胶囊单独放进 `tb-group tl-keep`（fitRows 核心常驻永不收），其余信息胶囊仍按 tl-prio 优先让位。**真实鼠标点击实测**：1400 胶囊 [504,704,53,20]、760 窄窗 [5,696,53,20] 均可见可点 → 点「＋ 新建空时间线」→ 标题即时「播放器-时间线02」·chip 时间线02·ord 2·LS 2·列表 `[{时间轴 1, ord 1}]`；再点胶囊 → 菜单「01 时间轴 1 · 6 段」→ 切回 → 标题即时「播放器-时间线01」·ord 1·列表 `[{时间线02, ord 2}]`；刷新后标题与序号一致。0 JS 错误。四测：**smoke 87/87**（+2 断言）、tdcdp 24/24、audit_four 76/76、shrink_audit 30/30（窄窗胶囊常驻未破缩小审计）。刷新页面即生效。
  - 文件：ui/tela-director/js/timeline.js（tlCurOrd/tlSetOrd/tlPad 序号体系 + create/switch 序号互换与即时刷标题 + Timelines.index + 列表显序号 + 名字胶囊改 tl-keep 常驻）、js/run.js（tlNumber 优先序号体系 + 导出 setPlayerTitle）；workspace/{smoke,_g2_title,_g2_chip,_g2_chain,_g2_more,_g2_ovf,_g2_ui}.cjs（断言与诊断探针·不入库）。
