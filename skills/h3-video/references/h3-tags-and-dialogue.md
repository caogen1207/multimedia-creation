# H3 标签体系与对白速查

## 引用标签（全参考 Ref2VA；标签一经分配，六段含义不变）
| 标签 | 含义 |
| --- | --- |
| `<Subject N>` | 从引用素材抽象、可在目标视频中复用/修改的可见内容（人/物/场景/服装/动作/风格） |
| `<Picture N>` | 作为具体首帧/关键帧/尾帧/构图锚点的参考图 |
| `<Video N>` | 提供剪辑源、续写起点或全片时序结构的参考视频 |
| `<Audio N>` | 被复制或参考的音频信号 |

- `<Video N>` 与 `<Audio N>` 独立编号，序号不表示二者配对；同一源视频可对应 `<Video 1>` 与 `<Audio 2>`。
- 普通带声参考视频不会仅因含声音就生成 `<Audio N>`。

## 说话人与对白
- `(S1)`/`(S2)`… 为目标视频中每个实际发声源分配一次并全片复用；受引用主体说话写 `<Subject N> (Sx)`，画外说话加 `off-screen`，无既定主体的声音用稳定音色描述 + `(Sx)`。
- 对白/歌词：`<d>[Language] ...</d>`，保留原语言，规范标点，听不清 `[unclear]`。
- 跨切 `<scenetr>`；被片尾截断 `<cutoff>`；跨镜连续声音写明延续关系。
- 复用 BGM/完整音轨中仅作提示的人声文字用 `<Audio N>` 作声源，不另造 `(Sx)`。

## 关系标记（retention_analysis 用，固定英文值）
可见：fully_preserved / partially_preserved / attribute_transfer / weak_reference
音频：fully_copy / partially_copy / reference / weak_reference

## 任务类型前缀（summary 用，可 + 组合）
keyframe completion / reference generation / video editing / video continuation / audio reuse / audio reference
