# Windows 兼容补丁桥接（film_win）

## 这是什么

`win_bridge.py` 是长片桥接的 Windows 启动垫片。它不是插件本体，也不改随包代码。

## 为什么需要

随包的 `film/bridge.py` 和 `film/characters.py` 用 POSIX `fcntl.flock` 做文件锁，
Windows 原生 Python 没有 `fcntl`，导入即失败，长片工具在 Windows 上根本起不来。

本机没有 Mac、WSL 也禁用，所以用一个独立垫片：在导入随包 `bridge` 之前，
先把一个等价的 `fcntl` 模块注入 `sys.modules`，用 Windows `msvcrt.locking`
提供真正的排他文件锁（不是空锁），随后 `import bridge` 调用它的 `run()`。
随包的 `bridge.py`/`characters.py` 一个字都不改。

## 怎么接上

`h3-video/film.json` 的 `bridge` 字段指向本文件：

```json
{
  "python": "D:\\AI\\ComfyUI-aki-v3\\python\\python.exe",
  "bridge": "D:\\AI\\deepseek\\plugins\\dsh-qwen-studio-custom\\film\\film_win\\win_bridge.py",
  "project_root": "D:\\AI\\h3-film-projects",
  "data_home": "C:\\Users\\Administrator\\.dsh"
}
```

`film/index.js` 读到 `config.bridge` 后会用它替代随包 bridge.py：`execFile(config.python, [bridge, configPath, op])`。

## 升级后怎么复用

插件升级只更新随包文件，不会动 `film/film_win/win_bridge.py` 和外部的
`film.json`。升级后确认两点即可：

1. `win_bridge.py` 还在；
2. `film.json` 的 `bridge` 仍指向它。

如果随包 `bridge.py` 的 `run(config, op, payload)` 接口或 `flock` 用法变了，
本垫片需要相应复核（目前对应的是随包版本：CLI 为 `<bridge> <film.json> <op>`、
stdin 收 JSON、stdout 出 JSON；锁对象是文件对象）。

## 已修正的随包 bug（跨平台，非 Windows 专属）

随包 `bridge.py` 的 `DIMS` 常量与 H3/tela 引擎实际输出不符：

| 档位 | 随包 DIMS | 引擎实测输出 | 处理 |
| --- | --- | --- | --- |
| 480 | 864×480 | **832×480** | 本垫片已改 `DIMS["480"]=(832,480)` |
| 768 | 1344×768 | 1312×736 | 暂不改，仅记录；真跑 768 长片时需在垫片层同步修 |

该不符会导致 `materialize()` 裁片校验、"分镜帧数/帧率或分辨率不符合计划" 报错，
在 Mac 上同样会踩，与 Windows 无关。修在垫片层、随包源码零改动、可回滚。

## 调试脚手架

`_run.py`（UTF-8 文件驱动的本地调用器）、`_payload.json` / `_receipt.json` /
`_stdin.json`（本地测试样本）仅为本机验证用，非运行依赖；插件正常路径是
`film/index.js` → `win_bridge.py` 的 stdin/stdout CLI。保留供复测，可随时删除。

## B 方案：H3 原生音 + 画外旁白（win_narration.py）

用户拍板的旁白方案：旁白**写进 H3 提示词当画外音**，保留 H3 原生音轨进母版，
不用 edge-tts/system say。`win_narration.py` 在垫片层 monkey-patch：

- `resolve_plan` / `project_for`：把每镜 `shots[].narration` 文案按官方三字段模板
  折进 prompt：`(S1, off-screen) says: <d>[Chinese] 文案</d>`；
- `materialize`：不再 `-an`，把 H3 原生音轨合回 edit.mp4，并重算 review_token；
- `bridge.narration` 置 no-op（避免 macOS say）；`clip_checks` 放行"有音轨"；
- `render_master` 替换为混入每镜原音版：各镜音轨按时间线 `adelay` 对齐后 `amix`，
  末端沿用随包 `loudnorm=I=-14` 目标（不放宽 QA，保留质检意义）。

### 旁白文案入口与字数上限

- 入口：每镜 `shots[].narration`（`h3_film_create` 填、`h3_film_narration` 可改稿），
  语义从"系统 TTS"改为"画外旁白文本"。
- **字数上限：中文每镜约 12–18 字**（3 秒镜头；约每秒 4–6 字）。写长会被截断或
  与画面不同步；需要更长旁白就延长该镜秒数（每镜 1–15 整秒）。

### 调试脚手架

`_run.py` / `_payload*.json` / `_receipt.json` / `_review.json` / `_stdin.json` /
`_narration_samples/`（1s、4s 音轨 wav 与抽帧）均为本机验证用，非运行依赖，可删。

## 边界

- 本垫片只解决 Windows 导入/文件锁、480 DIMS 常量、B 方案旁白；
  768 档 DIMS 仍不符（引擎 1312×736 vs 随包 1344×768），真跑 768 时需在垫片层同步修。
- 画外音由 H3 生成、与画面绑定；改稿需重新生成该镜。母版响度目标 -14 LUFS，
  实测约 -17 LUFS（原生音偏低，真峰值达标），如需更响可在混音阶段加增益。
- GPU 生成走 tela 本地引擎，与 ComfyUI 8188 无关。
