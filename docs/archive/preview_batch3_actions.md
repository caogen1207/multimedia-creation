# 批次3：预览区结果操作条（preview_batch3_actions）

## 1. 交付文件与形态

| 文件 | 说明 |
| --- | --- |
| `workspace/preview_batch3_actions.js` | 批次3 全部前端逻辑，单个经典脚本 IIFE，无外部依赖；不改任何现有文件。 |
| `workspace/preview_batch3_actions.md` | 本说明文档（功能、插入位置、依赖、测试清单）。 |

模块形态：

- 整个 JS 是一个 `(function(){ 'use strict'; ... })();` IIFE，IIFE 外不新增全局 `const/let/function`。
- 注入 `<style id="pv3-style">` 与 `<div id="pv3-actions">`；面板内另新增 `#pv3Cur` 当前图片标签。
- 链式包装 `window.showImage`、`window.renderThumbStrip`（各自保存原函数并带 `__pv3Wrapped` 防重复包装），其它现有函数只读调用、不修改实现。
- 可选暴露 `window.PreviewActions`（保留已有对象属性后追加）：
  - `__pv3Batch3: true`
  - `refresh()`：刷新操作条显隐/按钮状态/当前图片标签
  - `updateActiveThumb()`：刷新缩略图高亮与当前标签
  - `getCurrentJob()` / `getCurrentMeta()`：返回当前预览 job 与合并后的侧车 meta
  - `resolveMeta(job)`：按 job.dest 查资产库侧车并合并 job 字段
- 记录当前 job 到 `window.__pv3CurrentJob`。
- 防重复注入：检测到 `window.PreviewActions.__pv3Batch3 === true` 时直接返回。
- 语法检查：`node --check workspace\preview_batch3_actions.js` 已通过。

## 2. 主 agent 插入位置与方法

1. 打开 `ui/studio.html`（原文件目前只有一对 `<script> ... </script>`）。
2. 找到文件末尾唯一的 `</script>` 标签。
3. 把 `workspace/preview_batch3_actions.js` **整段原样粘贴到 `</script>` 之前**（即原脚本最底部，所有原有函数/常量/`window.*` 定义之后）。
4. 不要包成 `<script type="module">`，不要放到原 `<script>` 之前或 `<head>` 中。
5. 批次1、批次2 的片段也各自粘到同一个 `</script>` 之前即可；先后顺序不影响运行：
   - 本模块对 `showImage` / `renderThumbStrip` 的包装**保存并调用上一个版本**，所以无论批次1/2 先包装还是后包装，两边都会按链式执行。
   - 若其它批次也使用 `window.PreviewActions`，本模块会保留已有字段后追加自己的字段，不会整体覆盖。
6. 重复粘贴安全（IIFE 开头有防重标记；`#pv3-actions`、`#pv3-style` 与事件监听也做了存在性检查）。

## 3. 界面与交互

### 3.1 操作条位置与外观

- 插入在预览区 `.stage` 内、`#imgInfo` 下方、`#imgThumbStrip` 上方：`<div id="pv3-actions" class="pv3-actions">`。
- 左侧 `#pv3Cur` 显示「当前：第 N 张 · 文件名」/「当前：文件名」/「当前：预览图」，title 为完整文件名或任务 id。
- 右侧 5 个按钮（都带 `title` 说明）：

| 按钮 | `data-pv3` | title 说明 |
| --- | --- | --- |
| 📋 复制提示词 | `copy-prompt` | 复制这张预览图的提示词（优先读图片参数记录；找不到时复制左侧提示词框内容） |
| 🖼️ 复制图片 | `copy-image` | 把当前预览图转成 PNG 复制到剪贴板，可直接粘贴到聊天或文档 |
| ♻️ 复用参数 | `reuse-params` | 把这张图的侧车参数填回左侧表单，方便微调后重生成；不会切换当前模式 |
| 🧷 作为参考图 | `use-ref` | 切到「图生图」模式，并把当前图加入参考素材 |
| ✏️ 编辑此图 | `use-edit` | 切到「图像编辑」模式，并把当前图加入参考素材 |

- **无图时整条操作条隐藏**（`#pv3-actions[hidden]{display:none!important}`）；`#imgMock` 下出现 `> img` 后自动显示。用 `MutationObserver` 监听 `#imgMock`（子节点变化 + `src` 属性）兜底。
- **busy / 防连点**：任一动作执行期间全局 `running=true`，所有动作按钮 `disabled`，被点击按钮加 `.busy` / `aria-busy="true"`，结束后恢复；按钮处理函数本身也有重入保护。
- **样式**：全部使用现有深色 CSS 变量（`--panel-2`、`--panel-3`、`--border`、`--border-2`、`--text-2`、`--text-3`、`--accent`、`--accent-soft`）；按钮 `flex-wrap:wrap` 自适应换行，≤720px 时当前标签独占一行，不会横向溢出。

### 3.2 复制提示词

- 取值优先级：当前图侧车 `meta.imgPrompt` → 当前 job 字段 `job.prompt` → 左侧 `#imgPrompt` 当前值。
- 优先 `navigator.clipboard.writeText`；不可用或失败时降级为临时 `textarea` + `document.execCommand('copy')`。
- 成功 `showToast('已复制提示词')`；内容为空时 toast「当前没有可复制的提示词」。

### 3.3 复制图片

- 取当前 `#imgMock > img`，等待图片加载完成，用 `naturalWidth × naturalHeight` 绘制到离屏 canvas，以 `canvas.toBlob('image/png')` 生成 PNG blob（保留透明通道）。
- 通过 `navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])` 写入剪贴板。
- 成功 `showToast('已复制图片（PNG）')`。
- 浏览器不支持（无 `navigator.clipboard.write` 或 `ClipboardItem`）或写入被拒：toast 提示不支持/失败并建议「右键图片另存为」。
- canvas 转换失败时兜底：若原图 blob 本身就是 `image/png` 则直接使用原 blob，否则 toast「图片转换 PNG 失败」。

### 3.4 复用参数（不切模式）

- 先解析当前图的侧车 meta（带缓存；必要时强制刷新），按字段存在性回填左侧表单，**不切换模式页签**：
  - `imgPrompt`、`imgNeg`、`imgCheckpointPath`（侧车带时）、`imgOrientSel`、`imgMpSel`、`imgW`、`imgH`、`imgSteps`、`imgCfg`、`imgSched`、`imgSeed`、`imgMode`、`imgTransparent`、`imgCustomOn`。
  - 字段缺失 / `null` / `undefined` 跳过；select 仅当目标 option 存在时才赋值；`imgPrompt` 不拿空串覆盖。
- 事件派发（让现有自动保存与尺寸联动生效）：
  - 普通输入/文本域/范围/下拉/开关：`input` + `change`（`#panel-image` 上原有的委托监听会触发 `saveCfg`、`syncBackendConfig`、`schedulePendingSync`，并调用 `recalc` / 更新 `.val`）。
  - `imgW`、`imgH`：**只派发 `change`**（避免 `#imgW` 自身的 `input` 监听抢先强行打开「自定义尺寸」）；`imgCustomOn` 最后回填并派发 `input` + `change`，由原有 `change` 监听统一设置 `imgCustom`、行样式与 `syncSizeUi()`。
  - `imgOrientSel` / `imgMpSel` 在宽高之前设置，`imgCheckpointPath` 在 `imgMode` 之前设置（防止原 change 监听覆盖 `imgMode`）。
  - 全部完成后调用 `window.syncSizeUi()`、`window.recalc()`、`window.studioRefreshPathViews()` 刷新界面。
- 完成 toast：`已复用参数（未切模式）`。
- 没有侧车且 job 也没有可用字段时 toast「没找到这张图的参数记录（侧车 JSON），无法复用」。

### 3.5 作为参考图 / 编辑此图

- 先取当前 `#imgMock > img` 元素，再 `await window.__switchImgMode('i2i')`（作为参考图）或 `await window.__switchImgMode('edit')`（编辑此图）；同模式时原函数本身会立即 resolve，所以这里始终调用它。
- 切换完成后等待一个宏任务，让切模式后的 `applyCfg` / 参考图网格落定；检查参考图数量（`window.imgRefList` 或 `#imgRefGrid .ref-tile`）≥10 时提示「参考图已满 10 张」。
- 读取当前预览图 `src`（blob URL）→ `fetch(src, {credentials:'same-origin'})` → `blob()` → `new File([blob], 文件名, {type})`（扩展名按 blob type：png/jpg/webp；文件名优先取当前 `job.dest` 词干并清洗非法字符；`File` 构造失败时给 blob 定义 `name`）。
- 调用 `window.uploadImgRefFile(file, -1)` 加入当前模式参考图（原函数内部负责上传与刷新网格）。
- 成功（参考图数量增加）toast「已把当前图加入「图生图 / 图像编辑」参考素材」；原函数上传失败时会自行 alert，本模块不重复提示。
- 当前图 blob 拿不到、图片为空、缺少 `__switchImgMode` 或 `uploadImgRefFile`：给出中文友好 toast。

### 3.6 批量缩略图点击切换与高亮

- 包装 `window.renderThumbStrip(want, done)`：先调用原函数渲染，再执行 `enhanceStrip(want, done)`：
  - 遍历 `#imgThumbStrip .img-thumb`，按顺序对应 `want[i]` 与 `done.get(want[i])`；
  - 完成态 job 写入 `cell.__pv3Job` 和 `data-pv3-job` 属性；失败缩略图 `__pv3Job = null`；
  - 调用 `updateActiveThumb()` 与 `refreshBar()`。
- 点击切换：在 `#imgThumbStrip` 上只绑 **一个捕获阶段事件委托**（不逐个给缩略图重复绑定）：
  - `closest('.img-thumb')` 找到缩略图，取其 `__pv3Job`（失败缩略图没有 job，不响应）；
  - `stopPropagation()` + `stopImmediatePropagation()` 阻止原函数绑在缩略图上的 click 监听再次执行，避免同一次点击 `showImage` 被调两次；
  - 先 `rememberJob(job)` 立即切换“当前图片”标签与高亮，再调用一次 `window.showImage(job)`（此时它是最新包装链）。
- 高亮样式：`#imgThumbStrip .img-thumb.pv3-thumb-active{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 0 0 3px var(--accent-soft)}`。
- 切换后 `window.__pv3CurrentJob`、操作条 `#pv3Cur`、缩略图高亮、复制/复用读取的 meta 全部同步。

### 3.7 当前 job 与侧车 meta 跟踪

- 链式包装 `window.showImage(job)`：
  - `await` 调用保存的原函数；
  - 成功后 `rememberJob(job)`：更新 `currentJob`、`window.__pv3CurrentJob`、`currentMeta`（先取 `metaFromJob(job)` 兜底），刷新操作条与高亮，并异步解析侧车后再次刷新；
  - `showSeq` 序号防止快速连点多张缩略图时，较慢的旧请求返回后覆盖较新的当前 job。
- 侧车解析 `resolveMeta(job)`：
  - `job.dest` 存在时调用 `api('studio-assets?kind=image')`（没有 `window.api` 时退回 `fetch('/api/qwen-studio/studio-assets?kind=image', {credentials:'same-origin'})`），在 `items` 中按 `name === basename(job.dest)` 匹配，匹配不到再按词干（去扩展名）匹配；读取 `item.meta`（同名 `.json` 侧车内容）。
  - 结果与 `metaFromJob(job)` 合并：侧车字段优先；侧车空串不覆盖 job 的非空实值。
  - asset 列表 15 秒本地缓存；若 `job.dest` 在缓存中找不到，或缓存过期，会强制刷新一次（覆盖「生成完成后立刻点复用参数」的新图场景）。
  - 没有 `job.dest` 时**不猜侧车**，只用 job 字段（`prompt`、`negative_prompt`、`width`、`height`、`steps`、`guidance`、`scheduler`、`seed`、`transparent`、`image_mode`）。
- 侧车 meta 字段（资产库图片同名 `.json`）：`imgPrompt`、`imgNeg`、`imgW`、`imgH`、`imgSteps`、`imgCfg`、`imgSched`、`imgSeed`、`imgMode`、`imgTransparent`、`imgOrientSel`、`imgMpSel`、`imgCustomOn`、`imgCheckpointPath` 等。

## 4. 依赖的现有函数 / 接口（只读调用，不修改）

| 名称 | 用途 |
| --- | --- |
| `window.showImage(job)` | 包装；显示预览图后记录当前 job / meta（调用保存的原函数，支持与批次1/2 链式串联） |
| `window.renderThumbStrip(want, done)` | 包装；渲染后写入缩略图 job 映射并刷新高亮 |
| `window.uploadImgRefFile(file, -1)` | 「作为参考图 / 编辑此图」上传并加入当前模式参考图 |
| `window.showToast(msg)` | 操作结果提示（缺失时有内部兜底） |
| `window.api(path)` | 读取 `studio-assets?kind=image` 获取侧车 meta（缺失时 fetch 兜底） |
| `window.__switchImgMode(mode)` | 切到 `i2i` / `edit` 模式并等待配置加载完成 |
| `window.imgRefList` | 当前模式参考图数组（getter），用于判断 10 张上限 |
| `window.ClipboardItem` / `navigator.clipboard` | 复制图片到剪贴板 |
| `window.syncSizeUi()`、`window.recalc()`、`window.studioRefreshPathViews()` | 复用参数后刷新尺寸、估算与路径显示 |
| `#panel-image` 上原有 `input`/`change` 委托监听 | 复用参数时由事件派发自动触发保存与联动 |
| `GET /api/qwen-studio/studio-assets?kind=image` | 返回 `items[].name`（图片文件名）与 `items[].meta`（侧车 JSON），`showImage` 的 job 为 `api('state')` 轮询任务对象，完成态含 `id`、`status`、`dest`（资产库图片文件名）等 |
| DOM | `#imgMock`、`#imgInfo`、`#imgThumbStrip`、`#imgPrompt`、`#imgNeg`、`#imgCheckpointPath`、`#imgOrientSel`、`#imgMpSel`、`#imgW`、`#imgH`、`#imgSteps`、`#imgCfg`、`#imgSched`、`#imgSeed`、`#imgMode`、`#imgTransparent`、`#imgCustomOn`、`#imgRefGrid`、`#imgModes .seg.active` |

## 5. 与批次1 / 批次2 的边界

- 不修改 `#imgInfo` 内容、真实信息栏、棋盘格、空状态（批次2 负责）；本模块只是把操作条插在 `#imgInfo` 与 `#imgThumbStrip` 之间。
- 不碰 `.stage-toolbar` 里的 ⤢ / ⤓ 按钮与全屏查看器（批次1 负责）。
- 只新增：`#pv3-actions`、`#pv3Cur`、`#pv3-style`、`.pv3-thumb-active`、`window.__pv3CurrentJob`、`window.PreviewActions`。
- 对 `showImage` / `renderThumbStrip` 采用「保存上一个版本 → 调用 → 增强」的链式包装，不假设只有自己包装；批次2 也包装 `showImage` 时二者都会执行。
- 未改动 `ui/studio.html`、`lib/`、git 或其它任何现有文件。

## 6. 测试清单

- [x] 语法：`node --check workspace\preview_batch3_actions.js` 通过。
- [ ] 无图时：刷新页面、尚未生成/选中图片时，预览区不显示操作条（`#pv3-actions` 为 `hidden`）。
- [ ] 有图时：单张生成成功或批量点击缩略图后操作条出现，5 个按钮可点击，悬停 title 说明清楚。
- [ ] 复制提示词：点击后剪贴板为当前图提示词（侧车优先 → job → 输入框），出现「已复制提示词」；切到另一张图再点，复制内容随当前图变化；空提示词有友好提示。
- [ ] 复制图片：点击后出现「已复制图片（PNG）」，粘贴到聊天/画图工具得到当前预览图的 PNG（透明图仍透明）；Clipboard API 不可用时 toast 提示不支持并建议右键另存。
- [ ] 复用参数：停留在当前模式（如文生图）点击，提示词、负向、宽高、步数、CFG、调度器、种子、模式、透明、方向/分辨率、自定义开关、checkpoint 被回填；**模式页签不变**；toast「已复用参数（未切模式）」；停顿等待自动保存后切走再切回（或刷新）参数仍在。
- [ ] 作为参考图：点击后页面切到「图生图」页签，参考素材网格新增当前图（image1），不会自动开始生图。
- [ ] 编辑此图：点击后切到「图像编辑」页签，参考素材网格新增当前图，上传成功（刷新后仍在）。
- [ ] 参考图已有 10 张时点击上述两个按钮：提示「参考图已满 10 张」，不切换/不重复添加。
- [ ] 批量缩略图：批量生成 2 张以上后缩略图条出现；点击第 2 张，大图切到第 2 张，仅第 2 张有高亮边框，操作条显示「当前：第 2 张 · 文件名」；复制提示词/复用参数读取第 2 张的数据；再点第 1 张，高亮与当前状态同步切换；失败缩略图点击无反应。
- [ ] 防连点：快速连点同一按钮只执行一次（busy 期间按钮禁用、样式变灰）；快速连点不同缩略图内容不串。
- [ ] 侧车刷新：新图生成完成后立即点「复用参数」，能读到新图侧车（缓存未命中会强制刷新）；无 `dest` 的 job 仅用 job 字段且不报错。
- [ ] 与批次1/2 联合：⤢/⤓ 与全屏查看器、`#imgInfo` 真实信息栏/棋盘格/空状态均正常；`showImage` 链式包装不互相跳过。
- [ ] 浏览器控制台无报错；小窗口宽度下操作条按钮自动换行、不横向溢出。

### 建议手工回归步骤

1. 打开 Web GUI 图像页，确认无图时操作条隐藏。
2. 生成 1 张图 → 操作条出现；生成批量 2 张图 → 缩略图条出现；点击缩略图验证大图切换、高亮、当前标签。
3. 选中带侧车的图，先手动改乱左侧参数 → 点「复用参数」→ 核对参数恢复、模式页签未变、toast 正确；等待自动保存后刷新页面确认参数仍保留。
4. 点「复制提示词」「复制图片」，在外部程序粘贴验证。
5. 分别点「作为参考图」「编辑此图」，确认切换模式 + 参考素材新增，且不自动生图；参考图满 10 张时验证提示。
