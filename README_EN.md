<div align="center">

<img src="assets/banner-en.svg" alt="BOSS Zhipin Batch Follow-up" width="100%" />

# BOSS Zhipin Batch Follow-up (Job-Seeker Side)

**A Tampermonkey userscript for the BOSS Zhipin job-seeker chat page: scan historical conversations by conditions → open each one and send a follow-up message, with randomized pacing and risk-control auto-stop built in.**

[简体中文](README.md) | English

<!-- Primary badges -->
<p>
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Firefox-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Platform">
  <img src="https://img.shields.io/badge/Tampermonkey-1.2.0-00a6a7?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/releases"><img src="https://img.shields.io/github/v/tag/xxxlsls/boss-geek-batch-followup?style=for-the-badge&label=release&color=00a6a7" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xxxlsls/boss-geek-batch-followup?style=for-the-badge&color=3DA639" alt="License"></a>
  <img src="https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge" alt="PRs Welcome">
</p>

<!-- Stats badges -->
<p>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/stargazers"><img src="https://img.shields.io/github/stars/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Stars"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/forks"><img src="https://img.shields.io/github/forks/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Forks"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/issues"><img src="https://img.shields.io/github/issues/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="Issues"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/pulls"><img src="https://img.shields.io/github/issues-pr/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=github" alt="PRs"></a>
  <a href="https://github.com/xxxlsls/boss-geek-batch-followup/commits/main"><img src="https://img.shields.io/github/last-commit/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=git" alt="Last Commit"></a>
  <img src="https://img.shields.io/github/languages/top/xxxlsls/boss-geek-batch-followup?style=flat-square&logo=javascript&logoColor=black" alt="Top Language">
</p>

<!-- Language switch -->
<p>
  <a href="README.md"><img src="https://img.shields.io/badge/简体中文-Switch-1f6feb?style=flat-square" alt="简体中文"></a>
  <a href="README_EN.md"><img src="https://img.shields.io/badge/English-Current-00a6a7?style=flat-square" alt="English"></a>
</p>

</div>

## 📖 Introduction

`boss-geek-batch-followup` is a single-file browser userscript (Tampermonkey) for the BOSS Zhipin job-seeker chat page at `https://www.zhipin.com/web/geek/chat*`.

It automates the repetitive loop of *scroll the chat list → decide which conversations need a follow-up → open each one → type the message → hit send*:

- Auto-scrolls the virtualized conversation list so the entire history is collected;
- Filters by read/delivered status, time since the last message, conversation rounds, and whether the other side has replied;
- Sends a follow-up message to every matched conversation with randomized delays, batch rests, a per-run cap, and a cooldown window;
- Stops immediately and logs to the panel when the page shows a risk-control hint (rate limit, verification, etc.).

> For learning and personal productivity only. Keep the sending rate reasonable and follow the platform's rules.

## ✨ Features

| Feature | Description |
|---|---|
| 🧭 **Full virtual-list scan** | The chat list only renders ~40 rows at a time. The script scrolls in steps and collects every rendered row, handling page loading, the "no more" footer and list re-ordering |
| 🎯 **Multi-dimensional filters** | Status (read / delivered / all) × silence age (just now / x min / x hours / x days / yesterday / day before / time / date) × conversation rounds |
| 💬 **Round counting** | Opens each candidate conversation read-only and counts real chat bubbles (my / their counts, direction of the last message); results are cached for 14 days keyed by `time\|status\|last-message` signature |
| ✍️ **Auto-saved message** | Typing in the panel persists to `localStorage`; max 500 characters; empty messages are rejected |
| ⏱️ **Randomized pacing** | 8–15 s random delay between sends (default); a 30–60 s rest after every 8 successful sends |
| 🛑 **Risk-control auto-stop** | Watches for new dialogs/toasts after each action and stops the whole run when a keyword matches (频繁 / 上限 / 验证 / 异常 / 失败 etc.) |
| 🧊 **Cooldown guard** | The same conversation is never followed up twice within 20 hours; send records older than 30 days are pruned |
| ✅ **Send verification** | After clicking send, confirms the input is cleared and the send button is disabled again; on uncertainty the input is cleared to avoid mis-sending during conversation switches |
| 📊 **Live log** | Timestamped log, progress updates and a preview of the first 20 matched conversations |
| 🧪 **Debug hooks** | Exposes `window.__fy2` on the page, including `dryInput` (fill without sending) for dry runs |

## 🔄 Workflow

```mermaid
flowchart LR
    A["Open chat page<br/>zhipin.com/web/geek/chat"] --> B["Scan preview"]
    B --> C["Scroll & load all conversations<br/>full virtual-list collection"]
    C --> D["Base filter<br/>read/delivered status · silence age · cooldown"]
    D --> E{"Round filter on?"}
    E -- "Yes" --> F["Open each conversation<br/>read-only bubble counting"]
    F --> G["Keep: rounds below threshold AND no reply yet"]
    E -- "No" --> H["Build target queue"]
    G --> H
    H --> I["Start follow-up<br/>open → fill message → click send → verify"]
    I --> J{"Risk-control dialog / toast?"}
    J -- "Yes" --> K["Stop immediately & log"]
    J -- "No" --> L["Random delay / batch rest"]
    L --> I
```

## 📦 Installation

### Option 1: One-click install (recommended)

1. Install the [Tampermonkey](https://www.tampermonkey.net/) extension for Chrome / Edge / Firefox;
2. Click the button below — Tampermonkey will open the install page automatically;
3. Click **Install**.

<p align="center">
  <a href="https://raw.githubusercontent.com/xxxlsls/boss-geek-batch-followup/main/boss-geek-batch-followup.user.js">
    <img src="https://img.shields.io/badge/INSTALL-Tampermonkey-00a6a7?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install with Tampermonkey">
  </a>
</p>

### Option 2: Manual install

1. Download [`boss-geek-batch-followup.user.js`](boss-geek-batch-followup.user.js) from this repository;
2. Open the Tampermonkey dashboard → **Create a new script**;
3. Replace the editor content with the script and save (`Ctrl+S`).

After installation, open the [BOSS Zhipin chat page](https://www.zhipin.com/web/geek/chat). A floating panel titled **求职者端 · 批量跟进** appears in the bottom-right corner.

> `@downloadURL` / `@updateURL` point to the `main` branch of this repository, so Tampermonkey will pick up future version updates automatically.

## 🚀 Usage

### Quick start

1. Sign in to BOSS Zhipin, open `https://www.zhipin.com/web/geek/chat` and wait until the left conversation list has loaded;
2. Fill in the follow-up message in the panel (required, auto-saved);
3. Pick a **filter** mode and adjust silence age, round threshold, delay and per-run cap as needed;
4. Click **扫描预览 (Scan preview)** and review the candidate list in the log (the first 20 are listed one by one);
5. When satisfied, click **开始跟进 (Start)**; you can press **停止 (Stop)** at any time;
6. The log ends with a summary: *本次成功发送 N 条* (N messages sent successfully).

### Filter modes

| Mode | Description |
|---|---|
| 仅 [已读] 未回 | Last message is mine and was read with no reply |
| 仅 [已读] 未回 + 轮数筛选 | Same as above, plus: rounds below threshold and the last real message is mine |
| 我发最后一条（已读+送达） | Last message is mine, status read or delivered |
| 我发最后一条 + 轮数筛选 | Same as above with the round condition |
| 全部会话（含对方回复） | No status filter |
| 全部会话 + 轮数筛选 | All conversations with the round condition |

### Panel parameters

| Parameter | Default | Description |
|---|---|---|
| Follow-up message | Built-in default | Required, ≤ 500 chars, auto-saved on input |
| Silence ≥ | 24 hours | Last message must be at least N hours old; 0 disables |
| Rounds < | 2 | Strictly less than; only applies to filter modes with "+轮数" |
| Round counting | one round trip = 1 round | The other option counts my messages as rounds |
| Delay | 8 – 15 s | Random delay between two sends |
| Cap | 10 messages | Max messages per run; 0 means unlimited |

### Built-in protections (top-of-file `CFG`)

| Key | Default | Description |
|---|---|---|
| `batchSize` | 8 | Rest after every N successful sends |
| `batchRestMinMs` ~ `batchRestMaxMs` | 30000 ~ 60000 | Random batch rest duration (ms) |
| `cooldownHours` | 20 | Per-conversation cooldown in hours |
| `maxMsgLen` | 500 | Max characters of the follow-up message |
| `stopWords` | 频繁 / 上限 / 验证 / 异常 / 失败 / 稍后 / 重试 / 登录 / 限制 / 禁言 / 拉黑 / 拒绝 / 不足 / 风险 / 封禁 / 冻结 / 不可发送 | Any matching new dialog or toast stops the run and writes the log |
| `scanStep` / `scanWaitMs` | 1800px / 320ms | Virtual-list scroll step and render wait |
| `sendCheckMs` | 4000 | Max wait for send confirmation after clicking send |

> All values live in the `CFG` object at the top of the script; panel-adjustable options (filter, silence age, rounds, delay, cap) take precedence and are persisted to `localStorage`.

### Local storage (`localStorage`)

| Key | Content |
|---|---|
| `fy.followup.cfg.v1` | Panel config (message, filter mode, silence age, rounds, delay, cap) |
| `fy.followup.sent.v1` | Send records for cooldown checks; entries older than 30 days are pruned |
| `fy.followup.rounds.v1` | Round-count cache keyed by signature; entries older than 14 days are pruned |

## 🧠 How it works

- **Virtual-list scan** — The conversation list is virtualized and only renders ~40 rows at a time. The script scrolls down in 1800px steps, collects the `.friend-content` rows in the current render window and derives each row's real index from scroll position + row height. At the bottom it waits for the next page to load, then nudges forward in small steps so the beginning of the new page enters the render window without gaps.
- **Conversation locating** — Before sending or counting, the target row is scrolled into view by index and a full pointer event sequence is dispatched (`pointerdown → mousedown → pointerup → mouseup → click`). If the first click is swallowed by a virtual-list repaint, it clicks again automatically.
- **Round counting** — Reads `.chat-message li.message-item` bubbles read-only (ignoring system messages and cards) to count my `M` / their `F` messages and the direction of the last one. Counting stops early once the threshold is reached, since the result can only be "does not match".
- **Message input** — Uses `document.execCommand('insertText')` first to mimic real typing; falls back to writing `textContent` and dispatching an `InputEvent`. After sending it verifies that the input is cleared and the send button is disabled; on uncertainty the input is cleared to avoid mis-sending during a conversation switch.
- **Risk sensing** — Compares new dialogs and toasts before/after each action and stops the current run immediately when any `stopWords` keyword matches.

## 🛠️ Debug hooks

The script exposes `window.__fy2` on the page for console dry runs and troubleshooting:

| Method / property | Description |
|---|---|
| `__fy2.CFG` / `__fy2.state` | Current config and runtime state |
| `__fy2.setMsg(text)` | Sets the panel message and returns the effective content |
| `__fy2.scanPreview()` | Triggers **Scan preview** |
| `__fy2.run()` | Triggers **Start** |
| `__fy2.dryInput(key)` | Dry-runs one conversation: open → fill → check send button, never clicks send, then clears the input |
| `__fy2.stop()` | Requests the current task to stop |
| `__fy2.scanRaw(onProgress)` | Raw list scan, returns the conversation array |
| `__fy2.filterItems(items)` / `__fy2.roundPass(item)` | Base filter / round condition check |
| `__fy2.realSeq()` / `__fy2.measureRounds(t)` | Bubble sequence of the current chat / round count of one conversation |

```js
// Console example
window.__fy2.setMsg('Hello, just following up on my previous message...');
window.__fy2.scanPreview();
// After the scan, pick any candidate key for a fill-only dry run
```

## 📁 Repository layout

```
boss-geek-batch-followup/
├── boss-geek-batch-followup.user.js   # Userscript (single file, no external deps)
├── assets/
│   ├── banner.svg                     # Chinese README banner
│   └── banner-en.svg                  # English README banner
├── README.md                          # 简体中文文档
├── README_EN.md                       # English documentation
├── LICENSE                            # MIT License
└── .gitignore
```

## ⚠️ Notes

- Works only on `https://www.zhipin.com/web/geek/chat*`;
- If the site's front end changes (DOM structure / class names), selectors may break and the script needs updating;
- Do not touch the conversation list or the input box while a run is in progress;
- During **Scan preview** the script opens each candidate conversation read-only (no messages are sent) — this is expected;
- The first round-count run can be slow (each conversation is opened and read); results are cached afterwards.

## 🤝 Contributing

- Bugs and feature requests: please open an [Issue](https://github.com/xxxlsls/boss-geek-batch-followup/issues);
- PRs are welcome: selector fixes, layout adaptation, extra filter conditions, etc.

## 📄 License

Released under the [MIT License](LICENSE).
