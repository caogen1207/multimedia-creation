# 图片预览增强 · 批次2

## 交付文件

- `workspace/preview_batch2_meta.js`（经典脚本 IIFE）
- `workspace/preview_batch2_meta.md`（本说明）

本批次不修改 `ui/studio.html`、`lib/`、git 或其它现有文件，只交付这两个文件。

## 一、插入位置

1. 打开 `ui/studio.html`。
2. 找到文件末尾最后一个 `</script>`（约第 4564 行）。
3. 把 `workspace/preview_batch2_meta.js` 的全部内容粘贴到这个 `</script>` 之前。
4. 不需要改 HTML 或 CSS，也不需要新增 `<script>` 标签；样式、空状态节点、棋盘格 class 由模块运行时自己注入。
5. 这是普通脚本，不要放进 `type="module"`。

与其它批次共存：
- 模块只新增一个全局 `window.PreviewMeta`。
- 被包装的函数都带 `__pv2` 标记，并且内部会调用被包装的原函数，所以三个模块先后粘贴都能一起工作。
- 如果其它模块也要包装 `window.showImage` 或 `window.recalc`，请同样先保存原函数再调用。

## 二、功能说明

### 1. 真实信息栏 `#imgInfo`

- 有预览图时显示这张图的真实信息，例如：`2048 × 2048`、`步数 20`、`CFG 2.5`、`种子 12345`、`用时 42.3秒`、`生成 12-20 14:52`；没有的项不显示。
- 不再使用左侧面板的估算参数，也不出现写死的“中断”。
- 宽高优先取 `img.naturalWidth / img.naturalHeight`；取不到再用 `job.width/height`，再用侧车 `imgW/imgH`。
- 其它信息优先取 `showImage(job)` 中 job 自身字段（`steps`、`guidance`、`seed` 等）；没有则用 `job.dest` 到 `api('studio-assets?kind=image')` 返回的 `items` 中按 `name` 匹配 `item.meta`（`imgSteps`、`imgCfg`、`imgSeed`、`imgW`、`imgH`、`generatedAt`）。
- 都没有时显示已有宽高；完全没有数据时显示“图像已生成”。
- 生成时间：侧车 `generatedAt`（`YYYY-MM-DD HH:mm:ss`）显示为 `MM-DD HH:mm`；没有侧车时用 `job.at`。
- 用时：优先 job 自带 `elapsed / duration / elapsed_seconds / duration_ms`；其次 `started_at` 到 `at`；最后用 `window.__imgStartMs` 到 `job.at`。只接受 0 到 6 小时的正数，异常不显示。
- 不会为了元数据重新下载大图，只请求 `studio-assets?kind=image` 的 JSON 列表（与 `bulkSyncComfyRoot` 使用同一接口）。
- 列表缓存：打开过预览后复用；新图完成且缓存时间早于 `job.at` 时自动刷新；匹配不到时 1.5 秒后重查一次；接口失败时降级，保留旧缓存或只显示宽高。

参数改动不覆盖：
- 包装 `window.recalc`：调用原函数后立刻重新渲染真实信息。
- 监听 `#imgInfo` 与 `#imgMock`（含 `#imgBadge`）：即使旧监听器在注册时提前捕获了原始 recalc（例如 `#imgBatch`、`#imgSeed` 的监听），写完估算值或“中断”后也会在同一帧改回真实信息。
- 在 document 上监听 input 与 change 冒泡，结束后再同步一次。
- 无图时显示“等待生成”，可附带当前尺寸、步数、CFG；任何情况下都不显示假“中断”。

### 2. 种子徽标 `#imgBadge`

- 只在有生成图且拿到真实种子时显示，文字为 `种子 <真实种子>`。
- 无图、或种子拿不到时隐藏并清空文字（不会再留下“种子 999999”）。
- 参数改动时不会被 recalc 写回当前输入种子（包装加观察器兜底）。
- 兼容 `setImgMode` 对 `.badge` 的显示切换。

### 3. 棋盘格底 `#imgMock`

- 给 `#imgMock` 加 class `pv2-checker`，CSS 由 `#pv2-style` 注入。
- CSS 规则 `#imgMock.pv2-checker > img { background: transparent !important }`，同时 JS 把 showImage 写入的内联 `background:#000` 改为 `transparent`。两处一起保证透明 PNG 的透明区域露出棋盘格。
- 不透明图内容本身正常显示；只改背景，不影响 object-fit、缩放平移、蒙版层、框选层。
- 保留 `.badge`；空状态是 div，不是 img，不改动现有对 `:scope > img` 与 `.badge` 的查询。

### 4. 空状态 `#pv2-empty`

- 页面加载后 `#imgMock` 内没有 img 时，显示居中图标和提示：“生成图像后，结果会显示在这里”，副提示：“透明 PNG 的透明区域会显示为棋盘格”。
- `pointer-events:none`，不挡缩放、平移、双击复位；z-index 为 1，badge 为 2。
- 用 MutationObserver 监听 `#imgMock` 子节点：有 img 就隐藏，img 移除后恢复。
- 监听 `.stage-canvas` 子节点：点击工具栏图库按钮进入页内网格再返回时会重建 `#imgMock`，模块会自动重新绑定观察器并恢复显示。

### 5. 模块形态

- 单个 IIFE，普通脚本，无外部库，不新增全局 const/let/function。
- 只暴露 `window.PreviewMeta`：`update()`、`refresh()`、`currentJob`、`__pv2`。
- 包装的函数：`window.loadImgBlobUrl`、`window.showImage`、`window.renderThumbStrip`、`window.recalc`（都保存原函数，带 `__pv2` 防重复包装）。
- 注入的 id 与 class 都用 `pv2-` 前缀。

## 三、依赖的函数 / 接口 / DOM

依赖项与缺失时的行为：

- `window.showImage(job)`：包装；缺失时不包装，其它功能照常。
- `window.renderThumbStrip(want, done)`：包装；缺失时不包装。
- `window.recalc()`：包装；缺失时只靠观察器兜底。
- `window.loadImgBlobUrl(url)`：包装，记录 blob URL 对应的 job id；缺失时从 `src` 的 `?id=` 解析。
- `window.api('studio-assets?kind=image')`：取侧车列表；缺失时用 `fetch` 请求同一路径；失败时降级。
- `window.currentSize()`：无图时显示当前宽高，可缺省。
- `window.__imgStartMs`：用于估算用时，可缺省。
- DOM：`#imgMock`、`#imgInfo`、`#imgBadge`、`#imgSteps`、`#imgCfg`、`#panel-image .stage-canvas`。
- 接口返回：`{ items: [{ name, meta, pending }] }`；meta 使用 `imgW`、`imgH`、`imgSteps`、`imgCfg`、`imgSeed`、`generatedAt`。
- 现有 CSS 变量：`--text-2`、`--text-3`（已提供十六进制回退值）。

说明：state 里的 job 通常只有 `id/status/dest/error/at`，其它信息来自侧车 `items[].meta`；`dest` 可以是文件名，也可以是带目录的路径，模块内部用文件名匹配。如果 job 自身带 `width/height/steps/guidance/seed/elapsed/started_at` 等字段，会优先使用 job 字段。

## 四、测试清单

### 已做的验证

- `node --check workspace/preview_batch2_meta.js` 通过。
- 在 Node vm 加轻量假 DOM 的环境中运行过模块（脚手架放在临时目录，未写入项目，已删除），以下场景全部通过：
  - 初始空状态：信息栏显示“等待生成”且不含“中断”；徽标隐藏并清空；空状态可见；棋盘格 class 存在；样式已注入。
  - 生成完成后：信息栏显示 `2048 × 2048`、`步数 20`、`CFG 2.5`、`种子 12345`、`用时 42.3秒`、`生成 12-20 14:52`；徽标显示真实种子；图片内联背景变为 transparent；空状态隐藏。
  - 观察器与包装函数组合使用时状态稳定，没有循环刷新。
  - 参数改动：调用 `window.recalc()` 后真实信息与徽标保持；模拟旧监听器直接调用原始 recalc 写入估算值与“中断”后，观察器在同一个事件循环内恢复真实信息与徽标。
  - 无侧车降级：只显示宽高，不编造步数、CFG、种子；徽标隐藏。
  - 移除图片：回到“等待生成”，空状态显示，徽标隐藏。
  - 新图刷新：缓存早于新 job 完成时间时会重新拉列表，并显示新图信息。

### 合并后的人工测试清单

1. 生成前空状态：打开图像页，预览区为棋盘格底加居中图标与提示；信息栏显示“等待生成”（可带当前尺寸、步数、CFG），不出现“中断”；徽标不显示。
2. 生成完成后真实信息：生成一张图，信息栏显示实际宽高、步数、CFG、种子、用时、生成时间；与资产库同名 `.json` 侧车一致。
3. 参数改动不覆盖：有图时改步数、CFG、种子、批量张数，拖动滑块，切换尺寸、方向、比例；信息栏始终是上次图的真实信息，不闪回估算值，徽标不被改回当前输入种子。
4. 透明图棋盘格：勾选透明生成 PNG，或预览资产库里的透明 PNG，透明区域显示棋盘格；不透明图正常；缩放、平移、双击复位、蒙版、框选都可用。
5. 种子徽标：有图且有真实种子时显示；点随机种子按钮只改左侧输入，不影响徽标；拿不到种子或无图时隐藏。
6. 无侧车降级：临时移除某张图的同名 `.json` 侧车，或让接口报错，再预览：至少显示宽高，无报错，无估算值；恢复后调用 `PreviewMeta.refresh()` 或重新预览可恢复完整信息。
7. 页内网格返回：点工具栏图库按钮进入网格再返回预览；空状态、棋盘格、信息栏仍正常。
8. 控制台自检：`PreviewMeta.update()` 返回 true；`PreviewMeta.refresh()` 重拉列表；`PreviewMeta.currentJob` 有图时返回当前 job 快照，无图时为 null。

## 五、已知边界

- 棋盘格铺满整个 `#imgMock`，所以比例与预览框不同的不透明图，上下或左右留白处也会看到棋盘格；图片内容区仍按 object-fit:contain 显示。
- 用时是实测口径，但批量生成时 `window.__imgStartMs` 记录的是最后一张的提交时刻，个别张可能没有有效用时（不显示该项，不会显示负数）。
- job 没有 `dest` 字段时无法定位侧车，此时只显示宽高。
- `studio-assets?kind=image` 列表最多返回 300 条，被截断的旧图可能匹配不到 meta，此时只显示宽高。
- 模块只改 `#imgInfo` 和 `#imgBadge` 的内容与显隐，不改其节点类型。
