<div align="center">

<img src="assets/banner-en.svg" alt="BOSS Zhipin Batch Follow-up" width="100%" />

# BOSS Zhipin · Follow-up for job seekers

Filter chats by read status, elapsed time and message count. Check the shortlist before sending a follow-up.

[简体中文](README.md)　·　**English**

[![Userscript v1.2.0](https://img.shields.io/badge/Userscript-v1.2.0-117D79?style=flat-square&logo=javascript&logoColor=white)](https://github.com/xxxlsls/boss-geek-batch-followup/releases/tag/v1.2.0)
[![Tampermonkey Browser](https://img.shields.io/badge/Tampermonkey-Browser-3163A8?style=flat-square&logo=tampermonkey&logoColor=white)](https://www.tampermonkey.net/)
[![Storage localStorage](https://img.shields.io/badge/Storage-localStorage-565799?style=flat-square)](boss-geek-batch-followup.user.js)
[![License MIT](https://img.shields.io/badge/License-MIT-218255?style=flat-square&logo=opensourceinitiative&logoColor=white)](LICENSE)

[Install](#installation) · [First run](#first-run) · [Settings](#panel-parameters) · [Source](boss-geek-batch-followup.user.js)

</div>

## First run

After installation, open the [job-seeker inbox](https://www.zhipin.com/web/geek/chat). The panel uses Chinese labels.

| Control | What happens |
| --- | --- |
| **扫描预览** · Preview | Shows up to 20 matches in the log. Counting rounds may open chats. Preview sends no messages. |
| **开始跟进** · Start | Sends real messages. The script scans again if there is no preview, the filters changed or the preview is over three minutes old. |
| **停止** · Stop | Requests a stop. Messages already sent stay sent. |

> **Check the message and recipients first.** Use the script only for relevant follow-ups permitted by the platform. Detection of on-screen warnings is best effort.

## Installation

### Install with Tampermonkey

1. Install the [Tampermonkey](https://www.tampermonkey.net/) extension for Chrome / Edge / Firefox;
2. Click the button below — Tampermonkey will open the install page automatically;
3. Click **Install**.

<p align="center">
  <a href="https://raw.githubusercontent.com/xxxlsls/boss-geek-batch-followup/main/boss-geek-batch-followup.user.js">
    <img src="https://img.shields.io/badge/INSTALL-Tampermonkey-00a6a7?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install with Tampermonkey">
  </a>
</p>

### Manual installation

1. Download [`boss-geek-batch-followup.user.js`](boss-geek-batch-followup.user.js) from this repository;
2. Open the Tampermonkey dashboard → **Create a new script**;
3. Replace the editor content with the script and save (`Ctrl+S`).

After installation, open the [BOSS Zhipin chat page](https://www.zhipin.com/web/geek/chat). A floating panel titled **求职者端 · 批量跟进** appears in the bottom-right corner.

> `@downloadURL` / `@updateURL` point to the `main` branch of this repository, so Tampermonkey will pick up future version updates automatically.

## Usage

### Quick start

1. Sign in to BOSS Zhipin, open `https://www.zhipin.com/web/geek/chat` and wait until the left conversation list has loaded;
2. Fill in the follow-up message in the panel (required, auto-saved);
3. Pick a **filter** mode and adjust time since the last message, recent days (default 30), round threshold, delay and per-run cap as needed;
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

> Every mode is further bounded by a time window: `silence ≥ N hours` **and** `recent ≤ M days`. Defaults are `24 hours / 30 days`, so only conversations whose last message is within the last month and older than 24 hours are followed up. Set **最近 ≤** to `0` to remove the upper bound.

### Panel parameters

| Parameter | Default | Description |
|---|---|---|
| Follow-up message | Built-in default | Required, ≤ 500 chars, auto-saved on input |
| Silence ≥ | 24 hours | Last message must be at least N hours old; 0 disables |
| Recent ≤ | 30 days | Last message must be at most N days old (default: only the last month); 0 disables |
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

> All values live in the `CFG` object at the top of the script; panel-adjustable options (filter, time since the last message, recent days, rounds, delay, cap) take precedence and are persisted to `localStorage`.

### Local storage (`localStorage`)

The message and conversation metadata are stored in this browser profile. Clearing site data also clears cooldown records. Redact names and chat text before sharing logs.

| Key | Content |
|---|---|
| `fy.followup.cfg.v1` | Panel config (message, filter mode, time since the last message, recent days, rounds, delay, cap) |
| `fy.followup.sent.v1` | Send records for cooldown checks; entries older than 30 days are pruned |
| `fy.followup.rounds.v1` | Round-count cache keyed by signature; entries older than 14 days are pruned |

## Introduction

`boss-geek-batch-followup` is a single-file browser userscript (Tampermonkey) for the BOSS Zhipin job-seeker chat page at `https://www.zhipin.com/web/geek/chat*`.

It automates the repetitive loop of *scroll the chat list → decide which conversations need a follow-up → open each one → type the message → hit send*:

- Scrolls the virtualized list to collect conversations as they load.
- Filters by read/delivered status, time window (silence age + recent-days cap, default: only the last 30 days), conversation rounds, and whether the other side has replied;
- Sends a follow-up message to every matched conversation with randomized delays, batch rests, a per-run cap, and a cooldown window;
- Stops immediately and logs to the panel when the page shows a risk-control hint (rate limit, verification, etc.).

> For learning and personal productivity only. Keep the sending rate reasonable and follow the platform's rules.

## Features

| Feature | Description |
|---|---|
| 🧭 **Full virtual-list scan** | The chat list only renders ~40 rows at a time. The script scrolls in steps and collects every rendered row, handling page loading, the "no more" footer and list re-ordering |
| 🎯 **Multi-dimensional filters** | Status (read / delivered / all) × time window (silence age + recent-days cap, default: only the last 30 days) × conversation rounds |
| 💬 **Round counting** | Opens each candidate conversation read-only and counts real chat bubbles (my / their counts, direction of the last message); results are cached for 14 days keyed by `time\|status\|last-message` signature |
| ✍️ **Auto-saved message** | Typing in the panel persists to `localStorage`; max 500 characters; empty messages are rejected |
| ⏱️ **Randomized pacing** | 8–15 s random delay between sends (default); a 30–60 s rest after every 8 successful sends |
| 🛑 **Risk-control auto-stop** | Watches for new dialogs/toasts after each action and stops the whole run when a keyword matches (频繁 / 上限 / 验证 / 异常 / 失败 etc.) |
| 🧊 **Cooldown guard** | Skips a conversation for 20 hours after a recorded send in this browser; send records older than 30 days are pruned |
| ✅ **Send verification** | After clicking send, confirms the input is cleared and the send button is disabled again; on uncertainty the input is cleared to avoid mis-sending during conversation switches |
| 📊 **Live log** | Timestamped log, progress updates and a preview of the first 20 matched conversations |
| 🧪 **Debug hooks** | Exposes `window.__fy2` on the page, including `dryInput` (fill without sending) for dry runs |

## Workflow

```mermaid
flowchart TD
    A["Scan and filter chats"] --> B{"Count rounds?"}
    B -->|Yes| C["Open chats and count messages"]
    B -->|No| D["Preview matches"]
    C --> D
    D --> E{"Start a run?"}
    E -->|No| F["Finish without sending"]
    E -->|Yes| G["Recheck the queue and apply the cap"]
    G --> H{"Another eligible chat?"}
    H -->|No| I["Show summary"]
    H -->|Yes| J["Open chat, fill message, send and verify"]
    J --> K{"Stop requested or warning detected?"}
    K -->|Yes| I
    K -->|No| L["Wait before continuing"]
    L --> H
```

## How it works

- **Virtual-list scan** — The conversation list is virtualized and only renders ~40 rows at a time. The script scrolls down in 1800px steps, collects the `.friend-content` rows in the current render window and derives each row's real index from scroll position + row height. At the bottom it waits for the next page to load, then nudges forward in small steps so the beginning of the new page enters the render window without gaps.
- **Conversation locating** — Before sending or counting, the target row is scrolled into view by index and a full pointer event sequence is dispatched (`pointerdown → mousedown → pointerup → mouseup → click`). If the first click is swallowed by a virtual-list repaint, it clicks again automatically.
- **Round counting** — Reads `.chat-message li.message-item` bubbles read-only (ignoring system messages and cards) to count my `M` / their `F` messages and the direction of the last one. Counting stops early once the threshold is reached, since the result can only be "does not match".
- **Message input** — Uses `document.execCommand('insertText')` first to mimic real typing; falls back to writing `textContent` and dispatching an `InputEvent`. After sending it verifies that the input is cleared and the send button is disabled; on uncertainty the input is cleared to avoid mis-sending during a conversation switch.
- **Risk sensing** — Compares new dialogs and toasts before/after each action and stops the current run immediately when any `stopWords` keyword matches.

## Debug hooks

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

## Repository layout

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

## Notes

- Works only on `https://www.zhipin.com/web/geek/chat*`;
- If the site's front end changes (DOM structure / class names), selectors may break and the script needs updating;
- Do not touch the conversation list or the input box while a run is in progress;
- With round counting enabled, **Scan preview** may open candidate chats to count messages.
- The first round-count run can be slow (each conversation is opened and read); results are cached afterwards.

## Contributing

- Bugs and feature requests: please open an [Issue](https://github.com/xxxlsls/boss-geek-batch-followup/issues);
- PRs are welcome: selector fixes, layout adaptation, extra filter conditions, etc.

## License

Released under the [MIT License](LICENSE).
