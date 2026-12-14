# 工具设计原则 · Code Review Checklist（dsh-qwen-studio-custom）

适用：每次新增/修改 defineTool、execute、output.render、技能文档或可调参数时逐条勾选。原则出处：会话「插件开发与模型学习」笔记的工具设计五原则。

## A. 输出有界（返回 id/路径，而非整段日志/内容）
- [ ] A1 新工具的 `output.schema` 存在，且 `additionalProperties:false`；字段是 id/状态/计数/短消息，不含整段日志、全量历史或整张图二进制。
- [ ] A2 查询类工具不返回附件本体；只有 status 类在「已完成」时返回 1 个附件（对照 qwen_image_status 的 presentationMeta/render）。
- [ ] A3 批量工具返回 `accepted/failed` 的数组 + 计数（对照 qwen_image_batch），不返回每个任务的完整正文/日志。
- [ ] A4 渲染文本（`render` 的 `text`）是一句话摘要 + 必要 id；错误信息只给原因与下一步，不贴堆栈全文。
- [ ] A5 若工具会「顺带回传大量数据」，自检能否改为「先返回 id，由调用方再用 status 取回」。

## B. 最小上下文起步
- [ ] B1 新工具在 docs/TOOLS.md 的分组表里有对应行（提交/查询/资源/图库/质量/连接），写清「何时用」与「与相邻工具区别」。
- [ ] B2 参数有上界且 execute 显式校验（如 paths≤20、jobs≤10、ids≤200）；无上限的数组参数要给出理由。
- [ ] B3 描述首句说明「做什么 + 不做什么」，让 Agent 不调用错工具（对照 status 的 Read-only）。
- [ ] B4 只读工具与提交工具不合并；提交工具不隐式做只读遍历（对照 TOOLS.md「明确不做的事」）。

## C. 每个事实只说一次（单一权威源）
- [ ] C1 一条约束只在一处写全（技能或工具 description 二选一作权威），其余位置用「见 <工具/SKILL>」引用，不整段复述。
- [ ] C2 改工作流规则时，grep 全仓同名约束，确认只改权威源；同步删掉其它位置的重复段落。
- [ ] C3 工具 description 与返回 note 不重复同一句提醒；二选一（建议 note 保留「下一步怎么做」，description 保留「能力边界」）。
- [ ] C4 同一数值/枚举不在 description 与参数 description 里各写一遍导致漂移。

## D. 可调值放 Config
- [ ] D1 模型路径、间隔、空闲时间、连接模式、端口等会随部署变化的值走 schemastery Config，不硬编码。
- [ ] D2 工具级 timeoutMs、并发上限、ID/数量上限若为「协议/后端硬限制」可留在代码，但需在参数 description 写明来源（如「backend admission cap」）。
- [ ] D3 新增可调值同步补 docs/SETUP.md / docs/REMOTE.md 的设置表，并在设置页展示实际生效值与来源。
- [ ] D4 密钥类字段标 `.role("secret")`，不进日志/预设/返回体。

## E. 描述行为而非实现
- [ ] E1 description 用「做什么/边界/何时用/失败会怎样」措辞，不写「内部如何调用 Python/如何分波/变量名」。
- [ ] E2 实现细节变化（超时数值、分波算法）不要求改 description；若必须改，说明该细节其实是行为契约。
- [ ] E3 错误文案面向调用方（「任务不存在，请确认原始 ID；未提交新任务」），不暴露堆栈或内部路径。

## F. 发布前一致性（与 check:release 对应）
- [ ] F1 `package.json.version` 与 CHANGELOG 顶部条目一致。
- [ ] F2 package.json `scripts` 引用的每个脚本文件真实存在；运行时快照缺测试脚本属正常，须在源码仓库/完整 Release 核对。
- [ ] F3 `files` 数组覆盖新增文档/脚本（docs/*.md、scripts/ 已覆盖）。
- [ ] F4 无个人目录/私有 IP/令牌进入源码与日志（check:privacy）。

## G. 发布前命令顺序
`typecheck → test → test:worker → build → check:package → check:privacy`，最后 `check:release`（版本/脚本/files 一致性探针）。
快照层可执行 typecheck / build / check:release；其余须在源码仓库或完整 Release（快照不含 test.mjs 等脚本）。CI 边界：不加载模型、不开 SSH、不跑 GPU 推理。
隐私：`QWEN_PRIVATE_MARKERS` 设为本机测试标记（绝不写进源码），`npm run check:privacy` 应通过。

---

# 关键坑覆盖核对清单（建议 B）

6 个坑已核实全部写进权威文件；本清单防文档演化丢失，锚点用小节标题而非行号。

- [x] 坑① CFG 不是质量旋钮 → skills/qwen-image/SKILL.md「资源选择与高级参数」已覆盖
- [x] 坑② edit≠variation → skills/qwen-image/SKILL.md「执行路由/搜索参考图」已覆盖
- [x] 坑③ seed 跨后端不可比 → skills/qwen-image/SKILL.md「远程使用与进度」已覆盖
- [x] 坑④ 帧对齐 24 fps / 17k+5 → skills/h3-video/SKILL.md「从对话到镜头」+ docs/VIDEO.md 已覆盖（技能侧已补 8 秒=192 帧 / 10 秒=243 帧例子）
- [x] 坑⑤ 带参考图走 Ref2VA / quality480 → skills/h3-video/SKILL.md「人物与参考图」+ docs/VIDEO.md + h3-long-film + studio-creation 已覆盖
- [x] 坑⑥ 先文生图探索再上参考图 → skills/qwen-image/SKILL.md「默认路线」+ docs/TOOLS.md「常见组合」已覆盖
- [x] docs/TOOLS.md「关键坑速查」小节：严格版，只留指向不写结论，符合「每个事实只说一次」
- [ ] 文档演化时重新核对：grep 六坑关键词，确认权威出处仍在、无重复正文
