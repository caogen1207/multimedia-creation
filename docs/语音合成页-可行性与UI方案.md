# 语音合成页 · 可行性勘察 + UI 方案（N27，待用户确认后才实现）

> 状态：**只查不改**。本轮未写任何代码、未启动推理、未改配置。证据均为本机只读勘察，时间 2026-12-15。

## 一、可行性核实（结论：两条路都具备条件，IndexTTS 未实跑验证）

### 1. IndexTTS / IndexTTS-2 权重完整

根目录 `D:\AI\ComfyUI-aki-v3\ComfyUI\models\TTS\IndexTTS\`：

| 组件 | 关键文件 | 大小 | 结论 |
| --- | --- | --- | --- |
| IndexTTS-2 主模型 | `gpt.pth` 3.32GB、`s2mel.pth` 1.15GB、`feat1.pt`/`feat2.pt`、`bpe.model`、`config.yaml`、README/License | ≈4.6GB | 齐 |
| IndexTTS-2 情感文本模型 | `qwen0.6bemo4-merge/model.safetensors` 1.14GB + tokenizer/config/vocab 全套 | ≈1.15GB | 齐 |
| bigvgan 声码器 | `bigvgan_v2_22khz_80band_256x/bigvgan_generator.pt` 428MB + `config.json` | 428MB | 齐 |
| campplus 说话人 | `campplus/campplus_cn_common.bin` 26.7MB | 26.7MB | 齐 |
| MaskGCT 语义编码 | `semantic_codec/model.safetensors` 169MB | 169MB | 齐 |
| w2v-bert-2.0 | `model.safetensors` 2.21GB + `conformer_shaw.pt` 2.22GB + config/preprocessor | ≈4.4GB | 齐 |

合计约 **10GB**，未见 0 字节或缺失的关键权重（`.cache/huggingface/download/*.metadata` 只是下载元数据，实体文件都在）。

补充：`models\qwen-tts\voices`、`models\Qwen3-TTS\prompts` 两个目录**是空的**，不是现成音色库，不能指望它们提供预设音色。

### 2. ComfyUI 侧已有可用节点和现成工作流

`custom_nodes\TTS-Audio-Suite`（v5.5.2）已装，README 明确列出 IndexTTS-2 引擎（中/英/日，约 4.7GB，8 个情绪向量、文本作参考）；同机还装有 `qwen3-tts-comfyui`（语音合成/克隆/音色设计）和 `comfyui_voicebridge`（任意 TTS 节点 + SRT 对齐）。

现成工作流：`user\default\workflows\🌈 IndexTTS-2 integration.json`，节点链为
`PrimitiveStringMultiline → UnifiedTTSTextNode → IndexTTSEngineNode → PreviewAudio`，另有 `LoadAudio → CharacterVoicesNode`、`IndexTTSEmotionOptionsNode`、`QwenEmotionNode`、`UnifiedTTSSRTNode`。

实测读到的 `IndexTTSEngineNode` 参数值：`IndexTTS-2 | auto(device) | temperature 0.7 | ... | 30 | ... | 3 | 9.5 | 1500 | ...`，情绪节点是 8 个 0–1 浮点向量。说明**参数面比我原设想丰富**：音色角色、参考音频、8 维情绪、temperature/top-p/top-k、语速相关项都有现成入口。

判断：**工作流层面即插即用，不需要从零写推理代码**；但只读勘察未实际点运行，能否在当前显卡/依赖下跑通需用户在 ComfyUI 里实跑一次或授权我做一次最小生成验证（这一步会加载 ~10GB 模型、占显存，属于"改动/运行"，本轮不做）。

### 3. edge-tts 路线

- `D:\AI\ComfyUI-aki-v3\python\python.exe` 存在；`edge_tts 7.4.2` 已装并 import 成功。
- `C:\Users\Administrator\Documents\deepseek-harness\default-workspace\speak.py` 存在，带 `--no-play` / `--out`。
- ffmpeg 在 `D:\AI\ffmpeg\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe`（N27 记忆已核实）。
- 音色 `zh-CN-XiaoxiaoNeural`（小晓）已定，属用户偏好，不擅自改。

### 4. 长片配音接入点（读完 N4 的 `docs/TTS接入预留评估.md`）

- 槽位已齐：`shots[].narration`（文案）、`project.data["audio"]["narration"]`（轨道文件）、`render_audio_inputs()`/`qa.py` 的 loudnorm 链（混音与响度），**不需要新增字段或改渲染链**。
- 推荐落点：在 `film/film_win/win_narration.py` 加可开关 `tts_narration()`，替换当前 `bridge.narration = no-op`；逐镜生成→ffmpeg 转 48kHz/stereo wav→`atempo` 超长压速/`apad`→concat 成 `narration/track.wav`→写 `audio.narration`。
- 两个必须处理的互斥点：① 走 TTS 时**关掉 B 方案的 off-screen 折叠**（否则 H3 自己说中文和 TTS 重叠）；② 混合模式下 H3 原音要降到 0.2–0.4 作环境床，`amix(normalize=0)` 不会自动配平。
- 模式切换建议一个显式开关（如 `film.json` 的 `audio_mode`），别靠删改代码切。

## 二、两条路线对比

| 维度 | edge-tts（快） | IndexTTS-2（高质量） |
| --- | --- | --- |
| 速度 | 秒级，纯网络 | 需加载 ~10GB 模型，首次分钟级 |
| 费用 | 免费 | 本机算力，无 API 费用 |
| 中文自然度 | 可用，偏"播报" | 更好，8 维情绪可调 |
| 音色克隆 | ❌ 只能选在线预设音色 | ✅ 参考音频零样本克隆 |
| 情绪控制 | ❌ 只有有限 style | ✅ 8 情绪向量 + 文本参考 |
| 产物 | mp3→ffmpeg 转 wav | ComfyUI 出 wav |
| 依赖 | 已装、已验证 import | 已装节点+权重，**未实跑验证** |
| 适合 | 长片批量旁白、草稿试听 | 成片精修、指定音色/情绪 |

建议：**两条都做，但分两步**——先 edge-tts 做最小可运行系统（长片旁白马上能用），再接 IndexTTS-2 作高质量选项。不一次性铺两个后端。

## 三、UI 方案（拟新增第三个 tab「语音合成」）

`ui/studio.html` 目前只有 `图像生成` / `视频生成` 两个 tab（`data-panel="image"|"video"`）。新增 `<button class="tab" data-panel="tts">语音合成</button>` + `<section id="panel-tts">`，其余文件只做精确替换，不动图像页/视频页/音乐页。

布局参考视频页：左侧参数栏 + 右侧舞台 + 底部生成按钮。

### 参数（按路线分组）

**共用**
- 文本：多行输入框（长文本按标点切句，逐句合成后拼接）
- 路线选择：分段按钮 `快速(edge-tts)` / `高质量(IndexTTS-2)`，切换时参数区联动显隐
- 语速：edge-tts 用百分比（如 -20%~+50%），IndexTTS 用 0.8–1.6 倍速（可复用长片 atempo）
- 试听播放器：复用视频页那套自定义控件（播放/暂停、进度条、时间、音量），音频用 `<audio>`
- 产物：wav（长片直接可用）+ 可选 mp3；输出到固定目录并显示在页面

**edge-tts 模式**
- 音色下拉：`zh-CN-XiaoxiaoNeural`（默认，用户已定）+ 其他 zh-CN 声线
- 无参考音频、无情绪控件（灰掉并提示"该路线不支持音色克隆"）

**IndexTTS-2 模式**
- 音色/角色：CharacterVoicesNode 的预设角色 + **参考音频上传**（零样本克隆）
- 情绪：8 个滑杆（0–1，对应 IndexTTSEmotionOptionsNode），另可用 QwenEmotion 文本描述
- 高级：temperature 0.7、top-p/top-k、device=auto（沿用工作流默认值，不暴露过多）

### 后端怎么调

- edge-tts：Python 小脚本调 `edge_tts` 合成到文件→ffmpeg 转 wav；不复用 speak.py 的播放段（长片要"只落盘不播放"）。
- IndexTTS-2：走 ComfyUI 已有 HTTP API（8188）提交上面那份现成工作流 JSON，改文本/音色/情绪/参考音频节点后取 `PreviewAudio` 产物；**不重写推理代码**。
- 产物目录：建议 `<图库>/tts/`（与现有 qwen-studio 数据放一起），具体路径等用户拍板。

### 长片联动

页面加一个「生成长片旁白轨」按钮：读取当前项目 `shots[].narration`，逐镜生成→按 N4 文档的 concat/loudnorm 流程写 `audio.narration`，并提示用户当前是"纯 TTS"还是"H3 环境声 + TTS 解说"（对应 B 方案两个互斥点）。真正改 `win_narration.py` 属于 N4 的长片范围，**我只把 TTS 产物和接口准备好，是否写入长片由用户决定是否派给 N4 做**。

## 四、待用户确认的开放项（确认后才实现）

1. **路线优先级**：同意"先 edge-tts 最小可运行、再 IndexTTS-2"吗？还是 IndexTTS-2 优先？
2. **IndexTTS 后端方式**：同意走 ComfyUI 8188 API + 现成工作流（不重写推理）吗？需要我实跑一次最小生成验证吗（会加载约 10GB 模型）？
3. **长片模式**：纯 TTS 解说，还是 H3 环境声 + TTS 解说混合？
4. **产物目录**：用 `<图库>/tts/` 还是用户指定其他路径？
5. **参考音频克隆**：IndexTTS-2 模式要不要现在就做上传参考音频的 UI？

缺的东西（诚实说明）：
- **没有缺权重/缺节点**；IndexTTS 能否在当前显卡实跑通，本轮只读勘察**未验证**，需要一次实跑。
- `qwen-tts\voices`、`Qwen3-TTS\prompts` 是空目录，不构成现成音色库。
- 长片真正题材/时长未定，旁白轨功能只能先做接口，具体镜头文案得等用户拍板。

本轮未写任何代码、未改任何配置、未启动模型。等用户确认上面 5 项后再进入实现。
