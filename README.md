<div align="center">

<img src="assets/banner.svg" alt="BOSS直聘求职者端 · 批量跟进（复聊）" width="100%" />

# BOSS直聘求职者端 · 批量跟进（复聊）

**一个面向 BOSS 直聘求职者端消息页的 Tampermonkey 用户脚本：按条件扫描历史会话 → 逐个打开并发送跟进话术，内置随机节奏与风控自动停止。**

简体中文 | [English](README_EN.md)

<!-- 主徽章 -->
<p>
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Firefox-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Platform">
  <img src="https://img.shields.io/badge/Tampermonkey-1.2.0-00a6a7?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/releases"><img src="https://img.shields.io/github/v/tag/xxxlsls/boss-geek-batch-followup?style=for-the-badge&label=release&color=00a6a7" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xxxlsls/boss-geek-batch-followup?style=for-the-badge&color=3DA639" alt="License"></a>
  <img src="https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge" alt="PRs Welcome">
</p>

<!-- 统计徽章 -->
<p>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/stargazers"><img src="https://img.shields.io/github/stars/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Stars"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/forks"><img src="https://img.shields.io/github/forks/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Forks"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/issues"><img src="https://img.shields.io/github/issues/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Issues"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/pulls"><img src="https://img.shields.io/github/issues-pr/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="PRs"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/commits/main"><img src="https://img.shields.io/github/last-commit/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=git" alt="Last Commit"></a>
  <img src="https://img.shields.io/github/languages/top/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=javascript&logoColor=black" alt="Top Language">
</p>

<!-- 语言切换 -->
<p>
  <a href="README.md"><img src="https://img.shields.io/badge/简体中文-当前语言-00a6a7?style=flat-square" alt="简体中文"></a>
  <a href="README_EN.md"><img src="https://img.shields.io/badge/English-Switch-1f6feb?style=flat-square" alt="English"></a>
</p>

</div>

## 📖 项目简介

`boss-geek-batch-followup` 是一个运行在浏览器端（Tampermonkey）的单文件用户脚本，作用于 BOSS 直聘求职者端消息页 `https://www.zhipin.com/web/geek/chat*`。

它把「翻聊天列表 → 判断哪些会话该跟进 → 逐个打开 → 填话术 → 发送」这条重复链路自动化：

- 自动滚动虚拟列表，把全部历史会话收集完整；
- 支持按「已读 / 送达状态、最后一条消息时间、对话轮数、对方是否已回复」组合筛选；
- 对命中的会话逐个发送跟进话术，自带随机间隔、批次休息、单次上限与冷却期；
- 页面出现风控提示（频繁、验证、上限等）时立即停止并在面板中记录日志。

> 仅用于学习与个人效率提升，请合理控制发送频率并遵守平台规则。

## ✨ 功能特性

| 特性 | 说明 |
|---|---|
| 🧭 **虚拟列表全量扫描** | 消息列表任一时刻仅渲染约 40 条。脚本按步长滚动并逐步收集渲染窗口内的会话，处理分页加载、页脚「没有更多」与列表重排 |
| 🎯 **多维筛选** | 状态（已读 / 送达 / 全部）× 静默时长（刚刚 / x 分钟前 / x 小时前 / x 天前 / 昨天 / 前天 / 时间 / 日期）× 对话轮数 |
| 💬 **对话轮数统计** | 逐条打开候选会话，只读统计聊天气泡（我方 / 对方条数、最后一条方向）；结果按「时间\|状态\|末条预览」签名缓存 14 天 |
| ✍️ **话术自动保存** | 面板输入即存 `localStorage`，单条 ≤ 500 字，空话术会被拦截 |
| ⏱️ **随机节奏** | 每次发送间隔默认 8–15 秒随机；每成功发送 8 条休息 30–60 秒 |
| 🛑 **风控自动停止** | 监测操作前后新增的弹窗与 toast 文本，命中关键词（频繁 / 上限 / 验证 / 异常 / 失败等）立即停止并写日志 |
| 🧊 **冷却保护** | 同一会话 20 小时内不重复跟进，冷却记录自动清理 30 天前的数据 |
| ✅ **发送校验** | 点击发送后确认「输入框清空 + 发送按钮失活」；未确认成功则清空输入框，避免切换会话时误发 |
| 📊 **实时日志** | 面板内带时间戳日志、进度提示与候选名单预览（前 20 条逐条列出） |
| 🧪 **调试入口** | 页面暴露 `window.__fy2`，含 `dryInput` 试跑（只填话术、不点发送） |

## 🔄 工作流程

```mermaid
flowchart LR
    A["打开消息页<br/>zhipin.com/web/geek/chat"] --> B["扫描预览"]
    B --> C["滚动加载全部会话<br/>虚拟列表全量收集"]
    C --> D["基础筛选<br/>已读/送达状态 · 静默时长 · 冷却期"]
    D --> E{"开启轮数筛选?"}
    E -- "是" --> F["逐条打开会话<br/>只读统计聊天气泡"]
    F --> G["保留：轮数低于阈值 且 对方未回"]
    E -- "否" --> H["生成目标队列"]
    G --> H
    H --> I["开始跟进<br/>打开会话 → 填入话术 → 点击发送 → 校验"]
    I --> J{"检测到风控弹窗 / 提示?"}
    J -- "是" --> K["立即停止并记录日志"]
    J -- "否" --> L["随机间隔 / 批次休息"]
    L --> I
```

## 📦 安装

### 方式一：一键安装（推荐）

1. 为浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 扩展（Chrome / Edge / Firefox 均可）；
2. 点击下方按钮，Tampermonkey 会自动弹出安装页；
3. 点击「安装」完成。

<p align="center">
  <a href="https://raw.githubusercontent.com/xxxlsls/boss-geek-batch-followup/main/boss-geek-batch-followup.user.js">
    <img src="https://img.shields.io/badge/INSTALL-Tampermonkey-00a6a7?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install with Tampermonkey">
  </a>
</p>

### 方式二：手动安装

1. 下载仓库中的 [`boss-geek-batch-followup.user.js`](boss-geek-batch-followup.user.js)；
2. 打开 Tampermonkey 管理面板 → 「添加新脚本」；
3. 用脚本内容覆盖编辑器后保存（`Ctrl+S`）。

安装完成后打开 [BOSS 直聘消息页](https://www.zhipin.com/web/geek/chat)，右下角会出现「求职者端 · 批量跟进」悬浮面板。

> 脚本内置 `@downloadURL` / `@updateURL` 指向本仓库 `main` 分支，后续版本更新时 Tampermonkey 会自动检查更新。

## 🚀 使用指南

### 快速开始

1. 登录 BOSS 直聘并进入消息页 `https://www.zhipin.com/web/geek/chat`，等待左侧会话列表加载完成；
2. 在面板中填写「跟进话术」（必填，自动保存）；
3. 选择「筛选」模式，按需调整静默时长、轮数阈值、间隔与单次上限；
4. 点击「扫描预览」，在日志中核对候选名单（前 20 条会逐条列出）；
5. 确认无误后点击「开始跟进」，运行中可随时「停止」；
6. 结束后查看日志汇总「本次成功发送 N 条」。

### 筛选模式

| 模式 | 说明 |
|---|---|
| 仅 [已读] 未回 | 最后一条是我发的，且对方已读未回 |
| 仅 [已读] 未回 + 轮数筛选 | 在上者基础上叠加：轮数低于阈值 且 最后一条真实消息是我发的 |
| 我发最后一条（已读+送达） | 最后一条是我发的，状态为已读或送达 |
| 我发最后一条 + 轮数筛选 | 同上叠加轮数条件 |
| 全部会话（含对方回复） | 不做状态过滤 |
| 全部会话 + 轮数筛选 | 全部会话叠加轮数条件 |

### 面板参数

| 参数 | 默认值 | 说明 |
|---|---|---|
| 跟进话术 | 内置默认话术 | 必填，单条 ≤ 500 字，输入即自动保存 |
| 静默 ≥ | 24 小时 | 最后一条消息距今至少 N 小时；填 0 不限 |
| 轮数 < | 2 轮 | 严格小于；仅对带「+轮数」的筛选模式生效 |
| 轮数口径 | 一来一回 = 1 轮 | 另一种口径为「我发条数 = 轮数」 |
| 间隔 | 8 ~ 15 秒 | 两次发送之间的随机间隔 |
| 上限 | 10 条 | 单次运行最多发送条数；填 0 不限 |

### 内置保护机制（脚本顶部 `CFG`）

| 参数 | 默认值 | 说明 |
|---|---|---|
| `batchSize` | 8 | 每成功发送 N 条后进入批次休息 |
| `batchRestMinMs` ~ `batchRestMaxMs` | 30000 ~ 60000 | 批次休息随机时长（毫秒） |
| `cooldownHours` | 20 | 同一会话冷却小时数 |
| `maxMsgLen` | 500 | 跟进话术最大字数 |
| `stopWords` | 频繁 / 上限 / 验证 / 异常 / 失败 / 稍后 / 重试 / 登录 / 限制 / 禁言 / 拉黑 / 拒绝 / 不足 / 风险 / 封禁 / 冻结 / 不可发送 | 新弹窗或 toast 命中任一关键词 → 立即停止并记录日志 |
| `scanStep` / `scanWaitMs` | 1800px / 320ms | 虚拟列表扫描步长与渲染等待 |
| `sendCheckMs` | 4000 | 点击发送后等待结果的最长时间 |

> 数值可在脚本顶部 `CFG` 对象中直接修改；面板可调项（筛选、静默、轮数、间隔、上限）以面板为准，并持久化到 `localStorage`。

### 本地存储（localStorage）

| Key | 内容 |
|---|---|
| `fy.followup.cfg.v1` | 面板配置（话术、筛选模式、静默时长、轮数、间隔、上限） |
| `fy.followup.sent.v1` | 已发送记录（冷却判断，自动清理 30 天前记录） |
| `fy.followup.rounds.v1` | 轮数统计缓存（按签名命中，自动清理 14 天前缓存） |

## 🧠 工作原理

- **虚拟列表扫描** — 消息列表是虚拟列表，任一时刻只渲染约 40 条。脚本按 1800px 步长向下滚动，每步收集当前渲染窗口内的 `.friend-content`，通过「滚动位置 + 行高」推算真实索引；到达底部时等待分页加载，再用小步前移把新页开头带入渲染窗口，避免漏项。
- **会话定位** — 发送 / 统计前按索引将目标会话滚入视口，并触发完整指针事件序列（`pointerdown → mousedown → pointerup → mouseup → click`）；首次点击被虚拟列表重绘吞掉时会自动二次点击。
- **轮数统计** — 只读读取 `.chat-message li.message-item` 中的真实对话气泡（排除系统消息与卡片），统计我方 `M` / 对方 `F` 条数与最后一条方向；达到阈值即提前结束（结果只会是「不符合」）。
- **话术写入** — 优先用 `document.execCommand('insertText')` 模拟真实输入；失败时回退为写入 `textContent` 并派发 `InputEvent`。发送后校验输入框清空且发送按钮失活，未确认成功则清空输入框，避免切换会话时误发。
- **风控感知** — 每次操作前后对比页面新增的弹窗与 toast 文本，命中 `stopWords` 立即停止本轮。

## 🛠️ 调试入口

脚本在页面暴露 `window.__fy2`，便于在控制台试跑与排查：

| 方法 / 属性 | 说明 |
|---|---|
| `__fy2.CFG` / `__fy2.state` | 当前配置与运行状态 |
| `__fy2.setMsg(text)` | 设置面板话术并返回实际生效内容 |
| `__fy2.scanPreview()` | 触发「扫描预览」 |
| `__fy2.run()` | 触发「开始跟进」 |
| `__fy2.dryInput(key)` | 试跑单条会话：打开会话 → 填入话术 → 检查发送按钮，不点击发送，随后清空输入框 |
| `__fy2.stop()` | 请求停止当前任务 |
| `__fy2.scanRaw(onProgress)` | 原始列表扫描，返回会话数组 |
| `__fy2.filterItems(items)` / `__fy2.roundPass(item)` | 基础筛选 / 轮数条件判断 |
| `__fy2.realSeq()` / `__fy2.measureRounds(t)` | 读取当前会话气泡序列 / 统计单个会话轮数 |

```js
// 控制台示例
window.__fy2.setMsg('您好，之前给您发过消息，想再跟进一下……');
window.__fy2.scanPreview();
// 扫描完成后可取任意候选 key 做一次「只填不发」试跑
```

## 📁 目录结构

```
boss-geek-batch-followup/
├── boss-geek-batch-followup.user.js   # 用户脚本（单文件，无外部依赖）
├── assets/
│   ├── banner.svg                     # 中文 README 横幅
│   └── banner-en.svg                  # 英文 README 横幅
├── README.md                          # 简体中文文档
├── README_EN.md                       # English documentation
├── LICENSE                            # MIT License
└── .gitignore
```

## ⚠️ 注意事项

- 仅在 `https://www.zhipin.com/web/geek/chat*` 页面生效，请在消息页使用；
- 若平台前端改版（DOM 结构 / 类名变化），选择器可能失效，需要同步更新脚本；
- 发送期间请不要手动操作会话列表或输入框；
- 「扫描预览」阶段会逐条打开候选会话（只读、不发送），属于正常现象；
- 首次统计轮数可能较慢（每条会话需打开并读取气泡），结果会被缓存。

## 🤝 贡献与反馈

- Bug 反馈 / 功能建议请提 [Issue](https://github.com/xxxlsls/boss-geek-batch-followup/issues)；
- 欢迎 PR：修复选择器、适配改版、补充筛选条件等。

## 📄 License

本项目基于 [MIT License](LICENSE) 开源。
