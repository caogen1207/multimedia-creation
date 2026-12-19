# TTS 接入预留评估（不改代码，仅评估）

> 状态：长片配音工作暂停，B 方案（H3 原音 + 画外音，项目 `d4e5f60718293a4b5c6d7e8f90a1b2c3`）成果全部保留不撤。
> 本文只评估"用户后续接 TTS 做旁白"时现有流程哪些地方要接、怎么接。

## 0. 现有旁白相关槽位一览（代码事实）

| 位置 | 作用 | 现状 |
| --- | --- | --- |
| `film/bridge.py:106-107` | `create` 时对 `shots[].narration` 做文本校验（限 250 字） | 字段存在 |
| `film/bridge.py:561` | `h3_film_narration` 改单镜文案，同样限 250 字 | 字段可改稿 |
| `film/bridge.py:252-296` `narration()` | 旧"系统 TTS"实现：`/usr/bin/say` 逐镜生成 aiff → atempo 压速 → wav → concat → `track.wav` → 写 `project.data["audio"]["narration"]` | **Windows 无 say，B 方案已用垫片置 no-op** |
| `film/video_pipeline/project.py:64-68` | `audio` 块：`narration` / `narration_lufs=-16` / `music` / `ambience` / `master_lufs=-14` / `true_peak_dbtp=-1.0` | 槽位齐全 |
| `film/h3_pipeline/qa.py:1180-1190` `render_audio_inputs()` | 按 `audio.master_mix/narration/music/ambience` 读音频文件路径，作为母版混音输入 | 通用入口，不挑 TTS 来源 |
| `film/h3_pipeline/qa.py:1269-1272` | `narration` 分支：`loudnorm=I=-16,TP=-2`，有 music 时 `asplit` 出 sidechain 供 ducking | 已标准化 |
| `film/h3_pipeline/qa.py:1294-1298` | 最终 `amix(... normalize=0)` + `loudnorm=I=-14:TP=-1.3` | 母版统一响度 |
| `film/film_win/win_narration.py` | B 方案垫片：把 `shots[].narration` 折进 H3 prompt 当画外音；`bridge.narration` 置 no-op；保留 H3 原音混入母版 | 与 TTS 旁白互斥（见第 4 节） |

**结论**：旁白槽位（`shots[].narration`、`audio.narration`、混音与响度链）早已存在，接 TTS 不需要新增字段或大改渲染链；要动的只有"音频如何产生"这一步和 B 方案垫片的开关。

## 1. 被剥掉的 `/usr/bin/say` 旧逻辑：能不能改成调用户 TTS

原逻辑（`bridge.py:252-296`，逐镜）：

```python
line = shot.get("narration", "").strip()          # 取每镜文案
spoken = directory / f"{i}.aiff"                   # macOS 系统语音输出 aiff
subprocess.run(["/usr/bin/say", *(["-v", cfg["voice"]] if cfg.get("voice") else []),
                 "-o", str(spoken), "-f", "-"], input=line, ...)
duration = float(probe(spoken)["format"]["duration"])
speed = max(1.0, duration / max(0.5, seconds - 0.15))   # 超长则加速，最多 1.6x
if speed > 1.6: raise ValueError("旁白过长，请用 h3_film_narration 缩短")
args = ["-i", spoken, "-af", f"atempo={speed:.5f},apad"] # 压速 + 补尾静音
media(*args, "-t", seconds, "-ar", "48000", "-ac", "2", f"{i}.wav")
# 全部镜头 concat → track.wav → project.data["audio"]["narration"] = 相对路径
```

**能改成调用户 TTS**：这段是"文案 → 音频文件 → 压速对齐 → 拼接 → 写 audio.narration"的完整骨架，只有第一行 `subprocess.run(["/usr/bin/say"...])` 是 macOS 专属。把它替换成"调 TTS 生成 mp3/wav 落到 `spoken`"即可，后面 `atempo`/`apad`/concat/写字段全部可复用。

接入落点（推荐仍走垫片层，随包零改动）：在 `win_narration.py` 加一个可开关的 `tts_narration()`，替换当前 `bridge.narration = no-op`；配置里用 `cfg["voice"]` 或新增字段指定音色/服务。

## 2. 两种 TTS 分别怎么接：生成音频 → 混进母版哪一步

### 2.1 edge-tts（本机已装，小晓 `zh-CN-XiaoxiaoNeural`）

本机已有 `speak.py` 朗读脚本（edge-tts 小晓，`python speak.py "文字"` → mp3 → ffmpeg 转 wav → 播放；ffmpeg 在 `D:\AI\ffmpeg\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe`），**生成音频的能力已具备，不用从零造**。

接法：
1. `tts_narration()` 对每镜 `shots[].narration` 调 edge-tts（Python 包或 CLI）直接合成 mp3 落 `工程/narration/{i}.mp3`；指定声线 `zh-CN-XiaoxiaoNeural`。
2. ffmpeg 转 wav（48kHz/stereo）→ 复用旧逻辑的 `atempo`（超长压速）/ `apad` / `-t seconds` 裁到镜长。
3. concat 成 `工程/narration/track.wav`，写 `project.data["audio"]["narration"]`。
4. **混进母版**：无需改渲染链——`render_audio_inputs()` 自动读到 `audio.narration`，`render_master` 的 narration 分支做 `loudnorm=-16`，最终 `amix + loudnorm=-14` 出母版。

注意：`speak.py` 是"朗读并播放"的一次性工具，长片里要的是"逐镜落盘不播放"，建议直接调 edge-tts 合成到文件，而不是复用它的 winsound 播放段。

### 2.2 在线 TTS 服务（HTTP API）

接法：把第 2.1 步的"合成"换成 HTTP 请求（文本 → 服务返回音频字节 → 落盘 mp3/wav），后续 ffmpeg 转码/压速/拼接/写 `audio.narration` 完全一样，混音入口也一样。差异仅在：
- 需要服务地址、鉴权、音色参数（凭据不得写进文档或 git）；
- 网络失败重试/超时要有上限；
- 部分在线服务对中文断句、标点敏感，文案需按 TTS 服务规则预处理。

**共同点**：无论哪种 TTS，最终都汇聚到同一个文件槽位 `工程/narration/track.wav` + `audio.narration`，渲染链不动。

## 3. B 方案（H3 原音）与 TTS 旁白能否共存

**技术上可行**，推荐"H3 出环境音床 + TTS 出解说"的混合模式：

- H3 原音：`win_narration.py` 的 `materialize`（保留原音）+ 垫片 `render_master` 混入每镜 `[i]:a`，作为环境/物理声床；
- TTS 解说：独立走 `audio.narration` → narration 分支 → 最终 amix。

**但必须处理两个互斥点**：

1. **prompt 不能同时让 H3 说话**。B 方案 `resolve_plan` 把 `shots[].narration` 折成 `(S1, off-screen) says: <d>[Chinese] …</d>`；走 TTS 后必须**关掉这个折叠**（或提供开关），并把三字段模板里那行 off-screen 对白删掉、保留 `overall_soundscape` 的环境声描述——否则 H3 自己生成的中文人声会和 TTS 解说重叠。
2. **音量分层**。H3 原音实测 mean 约 -31~-40dB，TTS 人声通常更响；混合时建议给 H3 环境轨加 `volume=0.2~0.4` 衰减垫底，让解说清晰。`amix(normalize=0)` 不会自动平衡，需手动配平。

两种模式对应两种垫片状态：
- **纯 B**：off-screen 折叠开、`bridge.narration=no-op`、H3 原音混入。
- **混合**：off-screen 折叠关、启用 `tts_narration()`、H3 原音降电平作环境床、TTS 走 narration 分支。
- 切换建议用一个显式开关（如 `film.json` 的 `audio_mode`，或垫片模块级变量），避免靠删改代码切换。

## 4. 响度处理：TTS 进来后 loudnorm 怎么配合

现有链条已经为"多路音频 + 统一响度"设计好，TTS 接入后照用，无需改 QA 目标：

1. **单路标准化**：narration 分支 `loudnorm=I=-16:TP=-2:LRA=7`（`qa.py:1271`）先把 TTS 人声拉到解说目标；若有 music，同期生成 sidechain 供 ducking（解说压低配乐）。
2. **母版统一**：`amix(inputs=…, normalize=0)` 汇总后，末端 `loudnorm=I=-14:TP=-1.3:LRA=7`（`qa.py:1297`）把整条母版拉到 -14 LUFS。
3. **QA 校验**：`master_checks` 检 `master_lufs` 目标 ±1、`master_true_peak ≤ true_peak_dbtp`，不会因 TTS 来源改变而失效——这正是"不放宽 QA 目标"的好处。
4. **实测参考**：B 方案纯 H3 原音母版实测 `input_i≈-17 LUFS`、`input_tp≈-1.27 dBTP`（真峰值达标、整体略低）；TTS 人声进来并经 narration 分支标准化后，预计更接近 -14，需用 `ffmpeg loudnorm print_format=json` 复测确认。

**风险提醒**：`LRA=7` 对纯语音可能把动态压得过平；若用户要更自然的解说动态，可在 narration 分支调小 LRA 或改用 spoken-word 预设——这属于调音，不属于功能接入。

## 5. 待用户确认的开放项

1. TTS 类型：edge-tts（本机现成）还是某在线服务（需地址/密钥/音色）。
2. 模式：纯 TTS 解说（H3 只出画面）还是混合（H3 环境声 + TTS 解说）。
3. 音色与语速、每镜旁白字数上限（沿用 3 秒约 12–18 字，超长用 atempo 压速或延长镜长）。
4. 是否需要字幕 SRT 同步（`subtitles` 字段已存在，但本评估未展开）。

---

本文仅为评估，未改任何代码或配置；B 方案母版与垫片成果保持原状。
