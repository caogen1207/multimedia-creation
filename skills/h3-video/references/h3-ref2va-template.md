# H3 全参考（Ref2VA）提示词六段式模板

适用：带 1–9 张参考图的 Ref2VA 生成/编辑（MiniMaxH3ReferenceToVideo + Ref2VA 权重，quality480 / quality768）。所有段落用英文书写；仅对白、歌词与画面中可见文字保留原文语言。

## 输出六段（顺序固定，不可缺段、不可换序）
1. `subject_definitions` — 逐条定义需跟踪的引用内容及其标签，每条一行。
2. `summary` — 一段英文，以方括号任务类型前缀开头，概述主体、镜头流与引用关系。
3. `retention_analysis` — 每个引用标签一行，写明出现位置与保留/迁移关系标记。
4. `detailed_description` — 正文主体，按目标视频播放顺序逐镜描述；生成任务通常 350–500 英文词。
5. `overall_soundscape` — 全片环境声与物理声；对白/歌词留在 detailed_description。
6. `non_diegetic_music` — 观众可闻、角色不可闻的配乐；写明配器、节奏与动态；无则写 N/A。

## subject_definitions 写法
- 标签：`<Subject N>`（可复用可见内容：人/物/场景/服装/动作/风格）、`<Picture N>`（具体帧/构图锚点）、`<Video N>`（剪辑源/续写起点/全片时序结构）、`<Audio N>`（复制或参考的音频）。
- 标签一经分配，六段中含义必须一致，不得中段改义或新增标签。
- 仅当图片/视频本身是镜头的首帧/关键帧/尾帧/构图锚点时才单列 `<Picture N>`/`<Video N>`；若只是为某个 `<Subject N>` 提供身份/外观，则在对应 Subject 定义内引用来源，不单列。
- `<Audio N>` 若对应目标说话人，复用其全局说话人 ID：`<Subject N> (Sx)`。

## summary 任务类型前缀（可 + 组合，不重复）
keyframe completion / reference generation / video editing / video continuation / audio reuse / audio reference
- 仅当源视频被直接剪辑或续写才用 video editing / video continuation；只借用运镜/剪辑/节奏用 reference generation。
- 剪辑源视频且原声仍可闻时加 audio reuse；续写但不复制原声、只延续听感时用 audio reference。
- 剪辑类以 `[...] The target video is an edited version of <Video 1>.` 起句。

## retention_analysis 关系标记（固定英文值，不可自造）
可见内容 `<Subject N>`/`<Picture N>`/`<Video N>`：fully_preserved / partially_preserved / attribute_transfer / weak_reference
音频 `<Audio N>`：fully_copy / partially_copy / reference / weak_reference
格式：`<Subject 1> (appears in [Shot 1], [Shot 3]): fully_preserved - ...`

## detailed_description 写法
- 开头先用 1–2 句英文定风格/光线/色调，再进 `[Shot 1]`。
- `[Shot 1]` 为开场，不带时码；后续镜头 `[Shot N] At MM:SS.mmm, ...` 标注切点。
- 每镜写清：构图、主体外观与位置、环境与光、动作与状态变化、运镜、当前声音、引用内容出现/生效的点。不要退化成剧情梗概或引用关系清单。
- 说话人：`(S1)`、`(S2)` 按目标视频实际发声顺序分配一次并全片复用；受引用主体说话写 `<Subject N> (Sx)`；画外说话加 off-screen；非既定主体的声音用稳定音色描述 + `(Sx)`。
- 对白/歌词：`<d>[Language] ...</d>`，保留原文语言，规范标点（, . ? !），听不清写 `[unclear]`；跨切用 `<scenetr>`，被片尾截断用 `<cutoff>`。
- 仅来自直接复用 BGM、无人声源的文字用 `<Audio N>` 作声源，不另造 `(Sx)`。

## 两个音频段
- 以 `overall_soundscape:` / `non_diegetic_music:` 起行。
- 引用音频的复制/参考关系只在对应听感层那一段声明；同一音频兼具两层则两段分别写。
- 完整对白/歌词只在 detailed_description 的 `<d>` 内出现，不在这两段重复。

来源：本机官方 h3-prompt-writing 技能 `references/ref-en.txt` 提炼的精简可执行版。规则更新时同步本文件。
