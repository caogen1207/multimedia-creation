# DSH 会话模型与额度速查

- 记录人：N24「网管」　记录时间：2026-12-15
- 用途：随时回答"我现在用的是什么模型、要不要钱、额度还有多少"
- 数据来源：`C:\Users\Administrator\.dsh\profiles\desktop\cordis.patch.yml`（只读）、`C:\Users\Administrator\.dsh\.workbuddy-pool.cn.json`
- 不含任何 API Key / token / cookie。

## ⚠️ 先分清两套车道（最容易搞混）

| 车道 | 谁提供 | 怎么生效 | 当前状态 |
| :--- | :--- | :--- | :--- |
| **DSH 会话模型**（本页主题） | workbuddy / deepseek 官方池 | DSH 默认，或模型选择器里选 | 正常可用；本节点此刻能回话即为证明 |
| **OFM 免费车道**（见《免费模型通道清单.md》） | 第三方插件 dsh-our-free-model | 需在模型选择器里主动选带 Kilo/OFM 标签的模型 | 免费车道 11/11 全灭（CN 出口被限流）；Kilo 池 5 个可用 |

两者互相独立。"OFM 免费车道挂了"不等于"会话 agent 断供"。

## 当前默认会话 agent 模型

- 配置位置：`cordis.patch.yml` 第 4–8 行 `agent-default-model`
- `provider: workbuddy`，`model: hy4flash`
- 当前这个会话实际生效的是 `deepseek-account/deepseek-flash`（可从会话设置读取）

### hy4flash（workbuddy 官方池）

| 项 | 值 |
| :--- | :--- |
| creditMultiplier | 0.03（付费档，但便宜） |
| 上下文 / 输出 | 960,000 / 64,000 |
| 能力 | 支持图片、工具调用，reasoning 默认 high 不可关 |
| 描述 | 更轻量高效的日常主力模型 |

### hy4flash-free（限时免费档，第 474–525 行）

| 项 | 值 |
| :--- | :--- |
| creditMultiplier | 0（免费档） |
| 额度现状 | `.workbuddy-pool.cn.json` 探测记录显示 `credit 0`（账号"大师兄"，免费额度已用完） |
| 活动 | 12 月 1–31 日"每日赠送免费额度"，订阅用户享更高配额（`hy4-flash-free-trial-202612`） |
| 结论 | **若用户选的是这一档，调用失败多半是每日额度用完**——换付费档（hy4flash）或等次日额度刷新即可，不是被封 |

## 其他 DSH 官方池模型

`cordis.patch.yml` 第 389 行起 `dsh-connect-workbuddy` 定义了完整模型清单，各模型 `creditMultiplier` 从 0.03 到 1.62 不等（数字越大越贵），含 deepseek-v4 系列、Kimi、StepFun、GLM 等。需要具体某档的费用/额度时查该文件对应 `id` 的 `creditMultiplier` 即可。

## 额度用完了怎么办（小白操作步骤）

> 2026-12-15 用户实际遇到"API 不能用"，定位为所选"限时免费"档额度 0。以下为可直接照做的步骤。

### 先确认是不是额度问题

- 现象：发消息报错 / 模型无响应，但 DSH 本身开着、其他档能用。
- 本机唯一额度硬证据：`hy4flash-free` 探测记录 `credit 0`。
- 说明：实时余额在 DSH 账户服务端，本机配置文件里没有精确数字；以模型下拉里看到的角标与实际发消息测试为准。

### 三条路，按推荐顺序

| 路 | 怎么做（点哪里） | 代价 | 何时用 |
| :--- | :--- | :--- | :--- |
| ① 换回 Hy4 flash 付费档（**推荐**） | 在输入框旁的**模型下拉**里选「Hy4 flash」——选**不带"限时免费"角标**的那个 → 直接发消息 | 付费但极便宜（0.03 倍率）；不用重启、不用改配置 | 首选，日常都用它 |
| ② 等每日赠额刷新 | 今天别用带"限时免费"角标的档；明天再点它试 | 不花钱，但额度少、要每天等 | 只想白嫖、不着急 |
| ③ 切 Kilo 免费池 | 需改核心配置 `cordis.patch.yml` 加 provider + 重启 DSH | 真免费但慢（solar-mini 3.8s、其他 30–60s）、prompt 可能被上游记录、影响全局所有会话 | ①②都不行、用户明确要白嫖时 |

### 换档后怎么验

1. 发一条短消息（比如"你好"），能正常回话即换档成功。
2. 若要验图像/视频页是否恢复：创作页点一次生成（或让 agent 生一张图/一段 3 秒视频）；网管 2026-12-15 实测工具层出过红苹果 PNG 与海浪 MP4，链路本身是通的。
3. 仍失败时，看报错文字里是不是 `credit`、`429`、`额度` 一类字样——是则仍是额度，不是链路坏。

## Kilo 免费池已接入（2026-12-15，待重启生效）

用户授权后，已在 `cordis.patch.yml` 的 `llm-pi-ai.config.providers` 新增 `kilo-free`（只加不删）。

| 项 | 值 |
| :--- | :--- |
| provider 名 | `kilo-free`，界面显示 "Kilo 免费池" |
| baseURL | `https://ai-gateway.kilo.ai/api/v1` |
| api | `openai-completions` |
| 模型 1 | `upstage/solar-mini-4-5-free` → 界面名 "Kilo Solar Mini（文本）"，最快 3.8s，上下文 52 万 |
| 模型 2 | `kilo-auto/free` → 界面名 "Kilo Auto（文本）"，兜底 38s，上下文 25.6 万 |
| 鉴权 | **不需要任何 key**（实测无 Authorization 头亦 HTTP 200），故未设 apiKeyEnv |
| 能力 | 仅文本、不能看图；prompt 可能被上游记录，勿发敏感内容 |
| 生效 | 需重启 DSH（配置启动期读取）。改完未重启，等 N0 统一安排 |

**用户怎么切**：重启后，输入框旁模型下拉 → 找 "Kilo 免费池" 分组 → 选 "Kilo Solar Mini（文本）" 或 "Kilo Auto（文本）" → 直接发消息。

**回滚**：把备份 `C:\Users\Administrator\.dsh\profiles\desktop\cordis.patch.yml.bak-kilo-20261215-0116` 复制回 `cordis.patch.yml`（改前 SHA256 `8B5955D4F10BB21DA1B92DB6655B843B68317AA59C2DED24309892B0DE88A011`），重启即恢复原状；也可在编辑器里删除 `kilo-free` 那 15 行。

**重启后要验**：①下拉是否出现 Kilo 分组（没出现＝可能缺 apiKeyEnv 被拒，补占位 key）；②发消息能否正常回（报错则查 headers 或模型 id）。

### 免费通道稳定性实测更新（2026-12-15 02:05）

| 通道 | 实况 | 结论 |
| :--- | :--- | :--- |
| **Kilo Solar Mini 4.5**（upstage/solar-mini-4-5-free） | 首轮实测 3.8s 回 PONG；作为 N13/N16 会话模型持续可用 | **首选稳档**，免费模型都先用它 |
| **Kilo Auto Free**（kilo-auto/free） | N13 会话实测报 `Sign up for free to continue... RATE_LIMIT` + `ConnectTimeoutError (UND_ERR_CONNECT_TIMEOUT)`，连不上 | **降级为不建议日常用**；已把 N13 从它切回 Solar Mini 4.5。若别的节点问"用哪个"，明确别用 Auto Free |

> 经验：Kilo 免费池通道会因上游限流不时出问题，报错优先怀疑限流，换回 Solar Mini 4.5；实在不稳就用付费档（便宜、稳）。

**现象记录（未深查）**：N13 会话期间还出现过 EAC / OpenCode 相关的限流字样（如 `Sign up for free to continue and explore 500 other models`）。仅作现象留档，未核实根因与归属，不做延伸结论。

### ⚠️ 2026-12-15 02:10 更新：整个 Kilo 免费池疑似被限流（重要）

连续实测（都在 N13 图像页会话发"继续"验证，均失败）：

| 模型 | 结果 |
| :--- | :--- |
| Kilo Auto Free | `RATE_LIMIT` + `ConnectTimeoutError` |
| Kilo Solar Mini 4.5（原首选） | `Sign up for free to continue... RATE_LIMIT` |
| Kilo Nemotron 3.5 Super VL | 同样 `RATE_LIMIT` |
| Kilo GLM 5.3 | `已重试模型请求 (2/2)` 后仍 `RATE_LIMIT`（took 25s） |

**判断**：4 个不同 Kilo 模型全报同一条 `Sign up for free to continue and explore 500 other models / RATE_LIMIT`——是**整个 Kilo 免费池对当前出口 IP 限流**，不是单个模型坏。此时**换模型无用（治标都谈不上）**。

**该怎么办**：①等限流窗口过去（可能几小时/次日）再试；②或换回付费档（workbuddy/hy4flash 0.03、DeepSeek-V4.1-Flash 0.11 夜间折扣，本机实测可用）——这是当前唯一稳妥的继续工作方式；③不要在这个状态下反复切 Kilo 模型浪费时间。

### 实测：登录 Kilo 账号无效（2026-12-15 02:15）

用户按报错提示登录了 Kilo 官方账号（浏览器打开 `https://app.kilo.ai`，GitHub/Google/邮箱等登录方式，**没有二维码扫码**），随后在 N13 会话再发"继续"验证——**依旧失败，登录无效**。

屏幕报错原文（关键证据）：

> `Provider returned error: z-ai/glm-5.3:free is temporarily rate-limited upstream. Please retry shortly, or add your own provider key to use your own limits: https://openrouter.ai/workspaces/default/byok (Decart)` — RATE_LIMIT

**结论（已实测，别再让用户白登录）**：
- 限流来自上游（OpenRouter/Decart）对免费档的限制，不是"没登录"；
- Kilo 登录态在浏览器里，**DSH 这条 OFM 免鉴权通道读不到**，登录不改变 DSH 侧的身份；
- 官方解法是 **add your own provider key**（填自己的 API Key），不是登录账号。

**三条路（给用户选，按推荐排序）**：
- a) **换回付费档**（hy4flash 0.03 / DeepSeek-V4.1-Flash 0.11 夜间折扣，本机实测可用）——最省心，推荐；
- b) **填自己的 API Key**（openrouter.ai 或 Kilo 后台拿 key，在 DSH 设置里配到聚合渠道）——继续白嫖但需用户本人操作，密钥由用户自己填，agent 不代填、不打印；
- c) **等限流窗口**过去再试——最不靠谱。

> 纪律：已查到根因（上游限流），不要再逐个切免费通道试，浪费时间。等用户定 a/b/c。

## 长期维护规则（N0 指派）

- 每当发现 DSH 配置里值得用户知道的设置（哪档免费/付费、额度状况、provider 配置），更新本页。
- 本页与《免费模型通道清单.md》分工：本页管 DSH 会话模型，那页管 OFM 插件的第三方免费通道。
- 如果用户说"某功能不能用"，先分清是哪条链路——图像本地（Qwen/ComfyUI）、视频本地（tela）、会话模型（本页）、OFM 车道——再决定动不动手。
