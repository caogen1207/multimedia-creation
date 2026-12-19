<div align="center">

# 多媒体创作

**基于 Qwen-Image 2.1 与 MiniMax H3 的 DSH 多媒体创作插件**

在 DeepSeek Harness 中创作**图像、有声视频、多镜头短片、音乐与语音**。从一张定妆照开始，用 Qwen Image 2.1 调整造型、光线和构图，再交给 MiniMax H3 拍成有声镜头；也可以生成音乐、合成语音旁白。创作可以在自己的机器或远程 GPU 上完成。

</div>

## 可以做什么

| 创作环节 | 怎么做 |
| --- | --- |
| 写真与插画 | 用提示词生成定妆照，加载后端支持的 LoRA 统一画风，或用蒙版只重绘服饰、背景等选区；支持多图参考（最多 10 张）。 |
| 从写真到动态镜头 | 将满意的作品作为参考图，描述镜头运动、人物动作与声音，生成可直接播放的 MP4（480p / 768p，1–15 秒，带声音）。 |
| 多镜头叙事 | 让 Agent 用角色卡和参考图维持人物造型，按分镜生成片段，逐镜审看、重做，再加旁白、剪辑并导出母版。 |
| 音乐与语音 | 用 YuE2 生成音乐；用语音合成生成旁白 / 配音。 |

## 安装

DSH **0.2.2-rc.1 或更新版本**。通过 DSH 插件管理器安装，或从仓库 Release 下载预编译 TGZ 后从实际 profile 安装。桌面版 CLI 示例：

```sh
dsh plugin --profile desktop add /absolute/path/to/tgz
```

图库、预设、视频、角色卡和未完成工程沿用原位置。详细安装、迁移与开发说明见 [AGENT.md](AGENT.md)。

## 打开左栏「多媒体创作」，或直接在对话里说

| 要做什么 | 可以这样说 | 交付结果 |
| --- | --- | --- |
| 画图、局部重绘或参考编辑 | 把这只蓝色陶杯改成水彩，保留把手和构图。 | 图像附件、图库记录、任务 ID |
| 拍一个单镜 | 用刚画的杯子做参考，拍 5 秒热气升起的镜头，保留环境声。 | MP4、对话播放器 |
| 制作完整影片 | 做一支 60 秒的陶艺短片，人物跨镜一致，配中文旁白。 | 角色卡、分镜工程、逐镜审片、剪辑母版 |

图像页支持 LoRA、ControlNet、蒙版、模型预设、批量任务；视频页支持 480p / 768p、Turbo / 质量档、参考图、收藏与本地播放。参考图用质量档，单镜可请求 1–15 秒。长片由对话 Agent 推进，先审代表镜，完成的母版进入视频库。

## 按设备选择模型

| 运行位置 | 配置内容 |
| --- | --- |
| Apple Silicon Mac 本机 | MFLUX、完整 Qwen checkpoint |
| 本机或远程 NVIDIA | Qwen ComfyUI、专用网关、按需 SSH |
| Windows NVIDIA，本机或 SSH | MiniMax H3、对应权重、ComfyUI、工作流核对 |
| 剪辑端 + GPU | FFmpeg、工程目录、系统旁白、角色库 |

插件随包提供工作流、桥接和技能。权重、算力、连接和作品由安装者自行管理，可以只配置要用的功能。

## 给安装插件的 Agent

> 请先读仓库根目录 **AGENT.md**（项目知识库与开发指南），检查当前 DSH profile 和已有模型，按 studio-model-setup 配置所选后端，告诉我哪些检查已通过，再用我指定的素材完成一次创作。

| 自动注册的技能 | 何时使用 |
| --- | --- |
| [studio-model-setup](skills/studio-model-setup/SKILL.md) | 安装、升级、模型与连接诊断 |
| [studio-creation](skills/studio-creation/SKILL.md) | 选择创作流程，将 Qwen 附件交给 H3 |
| [qwen-image](skills/qwen-image/SKILL.md) | 图像、编辑、资源、预设、批量与任务恢复 |
| [h3-video](skills/h3-video/SKILL.md) | 单镜生成、查询与取片 |
| [h3-long-film](skills/h3-long-film/SKILL.md) | 角色、分镜、重做、旁白、审片和交付 |

开发环境使用 Node 22.19+ 或 24+、Python 3.12。执行 `npm ci --ignore-scripts`、`npm run check`、`npm run check:privacy`、`npm run check:package`。第三方组件归属见 [NOTICE](NOTICE)，模型许可见各模型卡。