// ==UserScript==
// @name         BOSS直聘求职者端 · 批量跟进（复聊）
// @namespace    local.boss.geek.followup
// @version      1.3.0
// @description  求职者端消息页批量跟进：按筛选条件扫描历史会话 → 逐个打开会话 → 填入跟进话术 → 点「发送」，带随机间隔、单次上限与风控提示自动停止
// @match        https://www.zhipin.com/web/geek/chat*
// @run-at       document-idle
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/xxxlsls/boss-geek-batch-followup/main/boss-geek-batch-followup.user.js
// @updateURL    https://raw.githubusercontent.com/xxxlsls/boss-geek-batch-followup/main/boss-geek-batch-followup.user.js
// ==/UserScript==

(function () {
  'use strict';

  if (document.getElementById('fy2-panel')) return;

  // ================= 可调参数 =================
  const CFG = {
    mode: 'read',             // read=仅[已读]未回 | mine=我发最后一条([已读]+[送达]) | all=全部会话
    minAgeHours: 24,          // 最后一条消息距今至少多少小时（0=不限）
    maxAgeDays: 30,           // 最后一条消息距今最多多少天（只复聊最近一个月；0=不限）
    roundFilter: true,        // 对话轮数 < maxRounds 且 对方未回（需逐条打开会话数聊天气泡，结果缓存）
    maxRounds: 2,             // 轮数阈值（严格小于该值）
    roundMode: 'pair',        // pair=消息总条数÷2（一来一回=1轮） | mine=我方消息条数
    minDelayMs: 8000,         // 两次发送最小间隔
    maxDelayMs: 15000,        // 两次发送最大间隔
    batchSize: 8,             // 每成功发送 N 条休息一次
    batchRestMinMs: 30000,
    batchRestMaxMs: 60000,
    maxPerRun: 10,            // 单次运行最多发送多少条（0=不限）
    cooldownHours: 20,        // 同一会话多少小时内不重复跟进
    scanStep: 1800,           // 扫描时列表每次向下滚动像素（虚拟列表步长，勿超过 2600）
    scanWaitMs: 320,          // 每步滚动后等待虚拟列表渲染
    sendCheckMs: 4000,        // 点发送后等结果的最长时间
    maxMsgLen: 500,
    stopWords: ['频繁', '上限', '验证', '异常', '失败', '稍后', '重试', '登录', '限制', '禁言',
                '拉黑', '拒绝', '不足', '风险', '封禁', '冻结', '不可发送']
  };
  const DEFAULT_MSG = '您好，之前给您发过消息，想再跟进一下。我对这个岗位方向很感兴趣，方便时麻烦再看下我的简历和留言，期待您的回复～';
  const STORE_CFG = 'fy.followup.cfg.v1';
  const STORE_SENT = 'fy.followup.sent.v1';
  const STORE_ROUNDS = 'fy.followup.rounds.v1';

  const state = {
    scanning: false, running: false, stop: false, count: 0,
    scan: null,            // { items, targets, filterKey, at }
    sent: loadSent(),
    roundCache: loadRounds()
  };

  // ================= 基础工具 =================
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const hardNorm = s => (s || '').replace(/\s+/g, '');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => Math.round(a + Math.random() * (b - a));

  async function nap(ms) {
    const end = Date.now() + ms;
    while (!state.stop && Date.now() < end) await sleep(Math.min(120, end - Date.now()));
  }

  async function waitFor(fn, timeout, interval) {
    const end = Date.now() + timeout;
    do {
      if (state.stop) return false;
      try { if (fn()) return true; } catch (e) {}
      await sleep(interval || 120);
    } while (Date.now() < end);
    return false;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) !== 0;
  }

  function fireClick(el) {
    try { el.focus({ preventScroll: true }); } catch (e) {}
    const r = el.getBoundingClientRect();
    const base = { bubbles: true, cancelable: true, view: window, button: 0,
                   clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    const P = window.PointerEvent || MouseEvent;
    el.dispatchEvent(new P('pointerdown', base));
    el.dispatchEvent(new MouseEvent('mousedown', base));
    el.dispatchEvent(new P('pointerup', base));
    el.dispatchEvent(new MouseEvent('mouseup', base));
    el.click();
  }

  function loadSent() {
    try { return JSON.parse(localStorage.getItem(STORE_SENT) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveSent() {
    try { localStorage.setItem(STORE_SENT, JSON.stringify(state.sent)); } catch (e) {}
  }
  function inCooldown(key) {
    const t = state.sent[key];
    return !!t && (Date.now() - t) < CFG.cooldownHours * 3600000;
  }
  function markSent(key) {
    state.sent[key] = Date.now();
    // 清理 30 天前的记录
    const cut = Date.now() - 30 * 86400000;
    for (const k of Object.keys(state.sent)) if (state.sent[k] < cut) delete state.sent[k];
    saveSent();
  }

  // 对话轮数统计缓存：key -> { sig, my, fr, last, at }
  function loadRounds() {
    try { return JSON.parse(localStorage.getItem(STORE_ROUNDS) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveRounds() {
    try {
      const cache = state.roundCache || {};
      const cut = Date.now() - 14 * 86400000;
      for (const k of Object.keys(cache)) if (!cache[k] || cache[k].at < cut) delete cache[k];
      localStorage.setItem(STORE_ROUNDS, JSON.stringify(cache));
    } catch (e) {}
  }
  function itemSig(it) {
    return [it.time, it.status, it.lastMsg].join('|');
  }

  // ================= 时间解析 =================
  function parseAgeHours(t, now) {
    now = now || new Date();
    t = norm(t);
    if (!t) return null;
    if (/刚刚/.test(t)) return 0;
    let m = /^(\d+)\s*分钟前/.exec(t); if (m) return (+m[1]) / 60;
    m = /^(\d+)\s*小时前/.exec(t); if (m) return +m[1];
    m = /^(\d+)\s*天前/.exec(t); if (m) return +m[1] * 24;
    if (/^昨天/.test(t)) { const d = new Date(now); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0); return (now - d) / 3600000; }
    if (/^前天/.test(t)) { const d = new Date(now); d.setDate(d.getDate() - 2); d.setHours(0, 0, 0, 0); return (now - d) / 3600000; }
    m = /^(\d{1,2}):(\d{2})$/.exec(t);
    if (m) {
      const d = new Date(now); d.setHours(+m[1], +m[2], 0, 0);
      if (d.getTime() > now.getTime() + 60000) d.setDate(d.getDate() - 1); // 跨天显示的时间
      return (now - d) / 3600000;
    }
    m = /^(?:(\d{4})[年\-/.])?(\d{1,2})[月\-/.](\d{1,2})日?$/.exec(t);
    if (m) {
      const y = m[1] ? +m[1] : now.getFullYear();
      const d = new Date(y, +m[2] - 1, +m[3], 0, 0, 0, 0);
      if (!m[1] && d.getTime() > now.getTime() + 86400000) d.setFullYear(y - 1);
      return (now - d) / 3600000;
    }
    return null;
  }
  function fmtAge(h) {
    if (h == null) return '?';
    if (h < 1) return Math.round(h * 60) + ' 分钟';
    if (h < 48) return h.toFixed(1) + ' 小时';
    return (h / 24).toFixed(1) + ' 天';
  }

  // ================= 会话列表解析 =================
  function listBox() {
    return document.querySelector('.user-list-content');
  }

  function listMetrics() {
    const box = listBox();
    if (!box) return { pinned: 0, baseY: 0, rowH: 78 };
    const thead = box.querySelector('ul[role=thead]');
    const pinned = thead ? thead.querySelectorAll('li .friend-content').length : 0;
    const theadH = thead ? thead.getBoundingClientRect().height : 0;
    const sample = box.querySelector('ul[role=group] li');
    const rowH = sample ? sample.getBoundingClientRect().height : 78;
    return { pinned, baseY: pinned ? theadH + 6 : 0, rowH };
  }

  function parseItem(fc) {
    if (!fc || !fc.isConnected) return null;
    const q = s => fc.querySelector(s);
    const name = norm(q('.name-text') && q('.name-text').textContent);
    if (!name) return null;
    const nameBox = norm(q('.name-box') && q('.name-box').textContent) || name;
    const time = norm(q('.time') && q('.time').textContent);
    const stEl = q('.message-status');
    const stTxt = norm(stEl && stEl.textContent);
    const status = /已读/.test(stTxt) ? 'read' : /送达/.test(stTxt) ? 'delivered' : 'other';
    const lastMsg = norm(q('.last-msg-text') && q('.last-msg-text').textContent);
    return { key: nameBox, name, nameBox, time, status, lastMsg, ageHours: parseAgeHours(time), sig: [time, status, lastMsg].join('|') };
  }

  function renderedIndex(fc, m) {
    const box = listBox();
    const li = fc.closest('li');
    if (!box || !li) return null;
    const ul = li.parentElement;
    if (ul && ul.getAttribute('role') === 'thead') {
      const arr = [...ul.querySelectorAll('li .friend-content')];
      return arr.indexOf(fc);
    }
    const contentY = box.scrollTop + li.getBoundingClientRect().top - box.getBoundingClientRect().top;
    return m.pinned + Math.round((contentY - m.baseY) / m.rowH);
  }

  function collectRendered(map) {
    const box = listBox();
    if (!box) return;
    const m = listMetrics();
    for (const fc of box.querySelectorAll('li .friend-content')) {
      const it = parseItem(fc);
      if (!it) continue;
      it.idx = renderedIndex(fc, m);
      it.pinned = it.idx != null && it.idx < m.pinned;
      if (it.idx == null) continue;
      if (!map.has(it.key)) map.set(it.key, it);
    }
  }

  // 扫描整个会话列表（虚拟列表：每步只渲染约 40 条，滚动时逐步收集；翻页边界用小步补漏）
  async function scanList(onProgress) {
    const box = listBox();
    if (!box) throw new Error('未找到会话列表 .user-list-content，请确认当前在消息页');
    const footText = () => {
      const f = box.querySelector('[role=tfoot]');
      return norm(f && f.textContent);
    };
    box.scrollTop = 0;
    await sleep(520);
    const map = new Map();
    collectRendered(map);
    let lastReport = 0;
    let stall = 0;
    for (let step = 0; step < 1600 && !state.stop; step++) {
      const prevTop = box.scrollTop;
      box.scrollTop = prevTop + CFG.scanStep; // 超出底部时浏览器会夹到最大可滚动位置
      await sleep(CFG.scanWaitMs + 30);
      const moved = box.scrollTop - prevTop;
      collectRendered(map);
      if (onProgress && map.size - lastReport >= 200) { lastReport = map.size; onProgress(map.size); }

      // 只有实际位移明显小于步长，才说明到了当前已加载内容的底部（被夹住）
      const clamped = moved < CFG.scanStep - 100;
      if (!clamped) { stall = 0; continue; }

      // 列表底部有约 300px 的页脚留白，用 320px 容差判断是否真的到底
      const realBottom = () => box.scrollTop + box.clientHeight >= box.scrollHeight - 320;
      if (realBottom() && /没有更多/.test(footText())) { collectRendered(map); break; }

      if (realBottom()) {
        // 等下一页加载：scrollHeight 变化、页脚变为“没有更多了”或已经可以继续滚动
        const sh1 = box.scrollHeight;
        for (let i = 0; i < 16 && !state.stop; i++) {
          await sleep(400);
          if (box.scrollHeight !== sh1 || /没有更多/.test(footText())) break;
          if (!realBottom()) break;
        }
      }

      // 关键：新一页刚加载（或总高度已更新但滚动位置还停在旧底部）时，渲染窗口仍停在旧页末尾；
      // 先小步前移，把新页开头带入渲染窗口。直接按 1800px 大步走会跳过新页开头约 13 条。
      let nudged = 0;
      for (let k = 0; k < 2 && !state.stop; k++) {
        const t0 = box.scrollTop;
        box.scrollTop = t0 + 450;
        await sleep(340);
        const d = box.scrollTop - t0;
        collectRendered(map);
        if (d < 20) break;
        nudged += d;
      }
      if (nudged === 0) {
        if (realBottom() && /没有更多/.test(footText())) { collectRendered(map); break; }
        if (++stall >= 3) break;
        await sleep(600);
      } else {
        stall = 0;
      }
    }
    box.scrollTop = 0;
    await sleep(300);
    return [...map.values()];
  }

  // ================= 筛选 =================
  function filterKey() {
    return [CFG.mode, CFG.minAgeHours, CFG.maxAgeDays, CFG.roundFilter ? 1 : 0, CFG.maxRounds, CFG.roundMode].join('|');
  }

  function filterDesc() {
    const st = CFG.mode === 'read' ? '仅[已读]未回' : CFG.mode === 'mine' ? '我发最后一条' : '全部会话';
    const parts = [st];
    if (CFG.minAgeHours > 0) parts.push(`静默≥${CFG.minAgeHours}小时`);
    if (CFG.maxAgeDays > 0) parts.push(`最近≤${CFG.maxAgeDays}天`);
    if (CFG.roundFilter) parts.push(`轮数<${CFG.maxRounds}轮且对方未回`);
    return parts.join('，');
  }

  function filterItems(items) {
    return items.filter(it => {
      if (CFG.mode === 'read' && it.status !== 'read') return false;
      if (CFG.mode === 'mine' && it.status !== 'read' && it.status !== 'delivered') return false;
      if (CFG.minAgeHours > 0) {
        if (it.ageHours == null || it.ageHours < CFG.minAgeHours) return false;
      }
      if (CFG.maxAgeDays > 0) {
        if (it.ageHours == null || it.ageHours > CFG.maxAgeDays * 24) return false;
      }
      return true;
    }).sort((a, b) => a.idx - b.idx);
  }

  // ================= 对话轮数筛选（轮数 < N 且 对方未回） =================
  function roundsValue(r) {
    if (!r) return null;
    return CFG.roundMode === 'mine' ? r.my : (r.my + r.fr) / 2;
  }
  function fmtRounds(r) {
    const v = roundsValue(r);
    if (v == null) return '?';
    return (Number.isInteger(v) ? String(v) : v.toFixed(1)) + '轮(我' + r.my + '/对' + r.fr + ')';
  }
  function roundPass(it) {
    const r = it.rounds;
    if (!r) return false;
    if (r.last !== 'M') return false; // 对方未回：最后一条真实消息必须是我发的
    return roundsValue(r) < CFG.maxRounds;
  }

  // 读取聊天区的真实对话气泡：item-myself=M，item-friend=F；
  // 排除 item-system、PK/文章卡片（.articles-center）等非对话内容
  function realSeq() {
    const arr = [];
    for (const li of document.querySelectorAll('.chat-message li.message-item')) {
      if (li.classList.contains('item-system')) continue;
      const mc = li.querySelector('.message-content');
      if (!mc) continue;
      const hasBubble = !!(mc.querySelector(':scope > .text') || mc.querySelector(':scope > .figure > .text'));
      if (!hasBubble) continue;
      if (li.classList.contains('item-myself')) arr.push('M');
      else if (li.classList.contains('item-friend')) arr.push('F');
    }
    return arr.join('');
  }

  // 轻量打开会话（只为统计轮数，不碰输入框）
  async function openForCount(t) {
    const found = await locateItem(t);
    if (!found) return { ok: false, reason: '列表里找不到该会话' };
    const { fc, idx } = found;
    t.idx = idx;
    t.pinned = idx < listMetrics().pinned;
    try { fc.scrollIntoView({ block: 'center' }); } catch (e) {}
    await sleep(160);
    fireClick(fc);
    const match = () => {
      const h = hardNorm(chatHeaderText());
      return !!(h && hardNorm(t.name) && h.includes(hardNorm(t.name)) && realSeq().length > 0);
    };
    if (await waitFor(match, 4500, 120)) return { ok: true };
    // 首次点击可能被虚拟列表重绘吞掉，再点一次
    const again = await locateItem(t);
    if (again) {
      t.idx = again.idx;
      t.pinned = again.idx < listMetrics().pinned;
      fireClick(again.fc);
      if (await waitFor(match, 3500, 120)) return { ok: true };
    }
    return { ok: false, reason: '会话未切换或消息未加载' };
  }

  // 打开会话并数气泡；达到阈值即可提前结束（结果只会是“不符合”）
  async function measureRounds(t) {
    const opened = await openForCount(t);
    if (!opened.ok) return { ok: false, reason: opened.reason };
    const wantLastMine = t.status === 'read' || t.status === 'delivered';
    let prev = '', seq = '', stable = 0;
    for (let i = 0; i < 40 && !state.stop; i++) {
      await sleep(130);
      seq = realSeq();
      const my = (seq.match(/M/g) || []).length;
      const fr = (seq.match(/F/g) || []).length;
      const last = seq[seq.length - 1];
      // 列表显示最后一条是我发的，但聊天区最后是对方消息：多半还没渲染完，继续等
      if (seq && wantLastMine && last !== 'M') { stable = 0; prev = seq; continue; }
      if (CFG.roundMode === 'mine') { if (my >= CFG.maxRounds) break; }
      else if (my + fr >= CFG.maxRounds * 2) break;
      if (seq && seq === prev) { if (++stable >= 2) break; }
      else { stable = 0; prev = seq; }
    }
    if (!seq) return { ok: false, reason: '未读到对话气泡' };
    const my = (seq.match(/M/g) || []).length;
    const fr = (seq.match(/F/g) || []).length;
    const last = seq[seq.length - 1];
    if (wantLastMine && last !== 'M') return { ok: false, reason: '列表与聊天区最后一条消息方向不一致' };
    return { ok: true, my, fr, last };
  }

  // 对候选会话逐条统计轮数并过滤；结果按列表项 sig（时间|状态|末条预览）缓存
  async function applyRoundFilter(cands, logFn, progFn) {
    if (!CFG.roundFilter) return cands;
    state.roundCache = loadRounds();
    const cache = state.roundCache;
    let opened = 0, cached = 0, fail = 0, savedAt = 0;
    for (let i = 0; i < cands.length && !state.stop; i++) {
      const it = cands[i];
      const c = cache[it.key];
      if (c && c.sig === it.sig) {
        it.rounds = { my: c.my, fr: c.fr, last: c.last };
        cached++;
      } else {
        const r = await measureRounds(it);
        if (state.stop) break;
        if (!r.ok) {
          fail++; it.rounds = null;
          if (logFn) logFn(`轮数统计失败，已跳过：${it.nameBox}（${r.reason}）`, 'warn');
        } else {
          it.rounds = { my: r.my, fr: r.fr, last: r.last };
          cache[it.key] = { sig: it.sig, my: r.my, fr: r.fr, last: r.last, at: Date.now() };
          opened++;
          if (Date.now() - savedAt > 5000) { savedAt = Date.now(); saveRounds(); }
        }
      }
      if (progFn && ((i + 1) % 10 === 0 || i + 1 === cands.length)) progFn(i + 1, cands.length);
      if ((i + 1) % 5 === 0) await sleep(50);
    }
    saveRounds();
    if (state.stop) return null;
    const passed = cands.filter(roundPass);
    if (logFn) {
      logFn(`轮数筛选（${CFG.roundMode === 'mine' ? '我方消息条数' : '总条数÷2'} < ${CFG.maxRounds} 轮 且 对方未回）：参与 ${cands.length} 条，新打开统计 ${opened} 条，缓存命中 ${cached} 条，失败 ${fail} 条 → 符合 ${passed.length} 条`, 'ok');
    }
    return passed;
  }

  // 按索引定位会话项（虚拟列表）
  async function locateItem(t) {
    const box = listBox();
    if (!box) return null;
    const findNow = () => {
      const m = listMetrics();
      for (const fc of box.querySelectorAll('li .friend-content')) {
        const it = parseItem(fc);
        if (!it || it.key !== t.key) continue;
        const idx = renderedIndex(fc, m);
        if (idx == null) continue;
        return { fc, idx };
      }
      return null;
    };
    let r = findNow();
    if (r) return r;

    const yFor = idx => {
      const m = listMetrics();
      if (idx < m.pinned) return -1;
      return m.baseY + (idx - m.pinned) * m.rowH;
    };
    let y = yFor(t.idx);
    if (y >= 0) {
      box.scrollTop = Math.max(0, y - 140);
      await sleep(450);
      r = findNow();
      if (r) return r;
    }
    // 列表重排导致索引偏差时，在邻近位置尝试
    for (const d of [-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -8, 8, -10, 10, -12, 12, -15, 15]) {
      const m = listMetrics();
      const yy = yFor(Math.max(m.pinned, t.idx + d));
      if (yy < 0) continue;
      box.scrollTop = Math.max(0, yy - 140);
      await sleep(320);
      r = findNow();
      if (r) return r;
    }
    // 兜底：从顶部逐步滚到底
    box.scrollTop = 0;
    await sleep(450);
    let stuck = 0;
    for (let i = 0; i < 900 && !state.stop; i++) {
      r = findNow();
      if (r) return r;
      const sh = box.scrollHeight, ch = box.clientHeight;
      if (box.scrollTop + ch >= sh - 8) {
        const fs = norm(box.querySelector('[role=tfoot]') && box.querySelector('[role=tfoot]').textContent);
        if (/没有更多/.test(fs)) break;
        const prev = sh;
        await sleep(600);
        if (box.scrollHeight === prev) { if (++stuck >= 4) break; } else stuck = 0;
        continue;
      }
      box.scrollTop = Math.min(box.scrollTop + CFG.scanStep, sh);
      await sleep(280);
    }
    return null;
  }

  // ================= 弹窗 / 提示 =================
  function toastTexts() {
    const sel = '[class*="toast"], [class*="Toast"], [role="alert"], [class*="notice"], [class*="tips"]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#fy2-panel') || !isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.height < 14) continue;
      const t = norm(el.textContent);
      if (t && t.length <= 120) out.push(t);
    }
    return out;
  }

  function visibleDialogs() {
    const sel = '[role="dialog"], [class*="dialog"], [class*="Dialog"], [class*="modal"], [class*="Modal"], [class*="popup"], [class*="Popup"]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#fy2-panel') || !isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 160 || r.height < 60) continue;
      out.push(el);
    }
    return out;
  }

  function findStopWord(text) {
    const t = hardNorm(text);
    return CFG.stopWords.find(w => t.includes(w)) || null;
  }

  // ================= 聊天窗口操作 =================
  function chatHeaderText() {
    return norm(document.querySelector('.top-info-content .base-info') && document.querySelector('.top-info-content .base-info').textContent);
  }

  function getEditor() {
    const ed = document.querySelector('#chat-input');
    return ed && isVisible(ed) ? ed : null;
  }

  function getSendBtn() {
    const btn = document.querySelector('.editor-container button.btn-send') || document.querySelector('button.btn-send');
    return btn && isVisible(btn) ? btn : null;
  }

  function clearEditor(ed) {
    if (!ed) return;
    ed.focus();
    const range = document.createRange();
    range.selectNodeContents(ed);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try { document.execCommand('delete'); } catch (e) {}
    if (hardNorm(ed.innerText) !== '') {
      ed.textContent = '';
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    }
  }

  function setEditorText(ed, text) {
    clearEditor(ed);
    ed.focus();
    try { document.execCommand('insertText', false, text); } catch (e) {}
    if (hardNorm(ed.innerText) !== hardNorm(text)) {
      ed.textContent = text;
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
    return hardNorm(ed.innerText) === hardNorm(text);
  }

  async function openConversation(t) {
    const found = await locateItem(t);
    if (!found) return { ok: false, reason: '列表里找不到该会话' };
    const { fc, idx } = found;
    t.idx = idx;
    t.pinned = idx < listMetrics().pinned;
    try { fc.scrollIntoView({ block: 'center' }); } catch (e) {}
    await sleep(180);
    fireClick(fc);
    const opened = await waitFor(() => {
      const ed = getEditor();
      const head = hardNorm(chatHeaderText());
      const sel = fc.isConnected ? fc.classList.contains('selected') : true;
      return !!(ed && head && hardNorm(t.name) && head.includes(hardNorm(t.name)) && hardNorm(t.nameBox) && head.includes(hardNorm(t.nameBox).slice(0, 6)) && sel);
    }, 5000);
    if (!opened) {
      // 再点一次（首次点击可能只是滚动/被虚拟列表重绘吞掉）
      const again = await locateItem(t);
      if (again) { fireClick(again.fc); }
      const ok2 = await waitFor(() => {
        const ed = getEditor();
        const head = hardNorm(chatHeaderText());
        return !!(ed && head && head.includes(hardNorm(t.name)) && (again ? again.fc.classList.contains('selected') : true));
      }, 4500);
      if (!ok2) return { ok: false, reason: '会话未切换成功' };
      if (again) { t.idx = again.idx; t.pinned = again.idx < listMetrics().pinned; }
    }
    await sleep(300);
    return { ok: true };
  }

  // 单条跟进：打开会话 → 填话术 → 点发送 → 验证
  async function followOne(t, msg) {
    const beforeToast = new Set(toastTexts());
    const beforeDialogs = visibleDialogs();
    const beforeSet = new Set(beforeDialogs);

    const opened = await openConversation(t);
    if (!opened.ok) return { ok: false, stop: false, reason: opened.reason };

    // 新弹窗检查（切会话时偶发提示）
    const d0 = visibleDialogs().filter(d => !beforeSet.has(d) && !beforeDialogs.some(b => b.contains(d)));
    if (d0.length) {
      const txt = norm(d0.map(d => d.textContent).join(' '));
      return { ok: false, stop: true, message: '切会话时出现弹窗：' + txt.slice(0, 50) };
    }

    const ed = getEditor();
    if (!ed) return { ok: false, stop: false, reason: '找不到输入框' };
    if (!setEditorText(ed, msg)) { clearEditor(ed); return { ok: false, stop: false, reason: '话术写入输入框失败' }; }
    await sleep(450);

    const btn = getSendBtn();
    if (!btn || /disabled/.test(String(btn.className))) {
      clearEditor(ed);
      return { ok: false, stop: false, reason: '发送按钮未激活' };
    }

    const tToast = new Set(toastTexts());
    fireClick(btn);

    // 等输入框清空且发送按钮变回 disabled
    const accepted = await waitFor(() => {
      const curEd = getEditor();
      const curBtn = getSendBtn();
      const empty = !curEd || hardNorm(curEd.innerText) === '';
      const disabled = !curBtn || /disabled/.test(String(curBtn.className));
      return empty && disabled;
    }, CFG.sendCheckMs);

    await sleep(350);

    // 新弹窗
    const d1 = visibleDialogs().filter(d => !beforeSet.has(d) && !beforeDialogs.some(b => b.contains(d)));
    if (d1.length) {
      const txt = norm(d1.map(d => d.textContent).join(' '));
      const w = findStopWord(txt);
      if (w || !accepted) return { ok: accepted, stop: true, message: `弹窗提示「${w || '未知'}」：${txt.slice(0, 50)}` };
    }
    // 新提示（发送失败、频繁、上限、验证等）
    for (const txt of toastTexts()) {
      if (tToast.has(txt) || beforeToast.has(txt)) continue;
      const w = findStopWord(txt);
      if (w) {
        if (!accepted) clearEditor(getEditor());
        return { ok: accepted, stop: true, message: `页面提示「${w}」：${txt.slice(0, 50)}` };
      }
    }

    if (accepted) return { ok: true, stop: false, sentIdx: t.idx };

    // 未确认成功：清掉输入框残留，避免切换会话后误发
    clearEditor(getEditor());
    return { ok: false, stop: false, reason: '点发送后未确认成功（输入框未清空）' };
  }

  // 只做「打开 + 填话术 + 检查发送按钮是否激活」，随后清空输入框、不点发送（供试跑检查）
  async function dryInput(key) {
    const t = state.scan && state.scan.items.find(x => x.key === key);
    if (!t) return { ok: false, reason: 'target-not-in-scan' };
    const msg = getMsg() || DEFAULT_MSG;
    const opened = await openConversation(t);
    if (!opened.ok) return { ok: false, step: 'open', reason: opened.reason };
    const ed = getEditor();
    const written = setEditorText(ed, msg);
    await sleep(500);
    const btn = getSendBtn();
    const res = {
      ok: true, key, header: chatHeaderText(),
      written, editorText: norm(ed.innerText).slice(0, 60),
      btnText: btn ? norm(btn.textContent) : null,
      btnClass: btn ? String(btn.className) : null,
      btnEnabled: !!(btn && !/disabled/.test(String(btn.className))),
      sent: false
    };
    clearEditor(ed); // 不发送，清空
    await sleep(300);
    const curBtn = getSendBtn();
    res.afterClear = { editorText: norm(getEditor() ? getEditor().innerText : ''), btnDisabled: !curBtn || /disabled/.test(String(curBtn.className)) };
    return res;
  }

  // ================= 面板 =================
  const ui = buildPanel();

  function buildPanel() {
    const box = document.createElement('div');
    box.id = 'fy2-panel';
    box.innerHTML = `
      <style>
        #fy2-panel{position:fixed;right:16px;bottom:14px;width:330px;z-index:2147483001;background:#fff;color:#1f2329;border:1px solid #e5e6eb;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);font:12px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:10px 12px 9px;box-sizing:border-box;text-align:left}
        #fy2-panel *{box-sizing:border-box}
        #fy2-panel .fy-head{display:flex;align-items:center;justify-content:space-between;font-size:14px;font-weight:700;margin-bottom:6px}
        #fy2-panel .fy-head small{font-weight:500;color:#00a6a7;font-size:12px}
        #fy2-panel .fy-label{color:#4e5969;font-size:11px;margin:4px 0 2px}
        #fy2-panel textarea{width:100%;height:58px;resize:vertical;border:1px solid #d0d3d9;border-radius:6px;padding:5px 7px;font:12px/1.5 inherit;color:#1f2329;background:#fff;outline:none}
        #fy2-panel .fy-row{display:flex;align-items:center;gap:5px;margin:5px 0;flex-wrap:wrap}
        #fy2-panel select{height:26px;border:1px solid #d0d3d9;border-radius:6px;font-size:12px;color:#1f2329;background:#fff;max-width:132px}
        #fy2-panel select.fy-wide{flex:1 1 0;min-width:0;max-width:none;width:100%}
        #fy2-panel input{width:46px;height:26px;border:1px solid #d0d3d9;border-radius:6px;padding:0 5px;font-size:12px;color:#1f2329;background:#fff}
        #fy2-panel button{height:29px;padding:0 10px;border-radius:6px;border:1px solid #d0d3d9;background:#fff;color:#1f2329;font-size:12px;cursor:pointer}
        #fy2-panel button.fy-primary{background:#00a6a7;border-color:#00a6a7;color:#fff}
        #fy2-panel button:disabled{opacity:.45;cursor:not-allowed}
        #fy2-panel .fy-log{margin-top:6px;height:118px;overflow:auto;background:#f7f8fa;border-radius:8px;padding:5px 7px;font-size:11px;line-height:1.55;color:#4e5969;white-space:pre-wrap;word-break:break-all}
        #fy2-panel .fy-err{color:#e5484d}
        #fy2-panel .fy-warn{color:#d97706}
        #fy2-panel .fy-ok{color:#0a8f6c}
        #fy2-panel .fy-tip{color:#86909c;font-size:11px;margin-top:5px}
      </style>
      <div class="fy-head"><span>求职者端 · 批量跟进</span><small id="fy2-status">空闲</small></div>
      <div class="fy-label">跟进话术（必填，单条 ≤ ${CFG.maxMsgLen} 字，自动保存）</div>
      <textarea id="fy2-msg" spellcheck="false"></textarea>
      <div class="fy-row">
        <span>筛选</span>
        <select id="fy2-mode" class="fy-wide">
          <option value="read">仅 [已读] 未回</option>
          <option value="read+round" selected>仅 [已读] 未回 + 轮数&lt;2轮且对方未回</option>
          <option value="mine">我发最后一条（已读+送达）</option>
          <option value="mine+round">我发最后一条 + 轮数&lt;2轮且对方未回</option>
          <option value="all">全部会话（含对方回复）</option>
          <option value="all+round">全部会话 + 轮数&lt;2轮且对方未回</option>
        </select>
      </div>
      <div class="fy-row">
        <span>静默≥</span><input id="fy2-age" type="number" min="0" step="1"> 小时
        <span>最近≤</span><input id="fy2-maxage" type="number" min="0" step="1"> 天
        <span>轮数&lt;</span><input id="fy2-rounds" type="number" min="0.5" step="0.5"> 轮
        <select id="fy2-rmode" title="轮数口径">
          <option value="pair">一来一回=1轮</option>
          <option value="mine">我发条数=轮数</option>
        </select>
      </div>
      <div class="fy-row">
        <span>间隔</span><input id="fy2-min" type="number" min="0" step="1"> ~ <input id="fy2-max" type="number" min="0" step="1"> 秒
        <span>上限</span><input id="fy2-maxrun" type="number" min="0" step="1"> 条
      </div>
      <div class="fy-row">
        <button id="fy2-scan">扫描预览</button>
        <button id="fy2-start" class="fy-primary">开始跟进</button>
        <button id="fy2-stop" disabled>停止</button>
        <button id="fy2-clear">清空日志</button>
      </div>
      <div class="fy-log" id="fy2-log"></div>
      <div class="fy-tip">「筛选」选带「轮数&lt;N轮且对方未回」的项时，首次统计会逐条打开会话数聊天气泡（只读，结果缓存）；发送中请勿操作列表，同会话 ${CFG.cooldownHours} 小时内不重复跟进。</div>
    `;
    document.body.appendChild(box);

    const $ = id => box.querySelector('#' + id);
    const msgEl = $('fy2-msg'), modeEl = $('fy2-mode'), ageEl = $('fy2-age'), maxAgeEl = $('fy2-maxage');
    const roundsEl = $('fy2-rounds'), rmodeEl = $('fy2-rmode');
    const minEl = $('fy2-min'), maxEl = $('fy2-max'), maxRunEl = $('fy2-maxrun');
    const OPT_BASE = { read: '仅 [已读] 未回', mine: '我发最后一条（已读+送达）', all: '全部会话（含对方回复）' };
    const refreshRoundOpts = n => {
      for (const opt of modeEl.options) {
        if (opt.value.endsWith('+round')) {
          opt.textContent = OPT_BASE[opt.value.slice(0, -6)] + ' + 轮数<' + n + '轮且对方未回';
        }
      }
    };
    const setModeSel = (base, withRound) => {
      const v = (withRound ? base + '+round' : base);
      modeEl.value = [...modeEl.options].some(o => o.value === v) ? v : 'read+round';
    };

    // 读取本地配置
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_CFG) || '{}') || {}; } catch (e) {}
    msgEl.value = typeof saved.msg === 'string' && saved.msg ? saved.msg : DEFAULT_MSG;
    const savedBase = ['read', 'mine', 'all'].includes(saved.mode) ? saved.mode : 'read';
    const savedRound = typeof saved.roundFilter === 'boolean' ? saved.roundFilter : CFG.roundFilter;
    setModeSel(savedBase, savedRound);
    if (saved.minAgeHours != null) ageEl.value = saved.minAgeHours;
    if (saved.maxAgeDays != null) maxAgeEl.value = saved.maxAgeDays;
    if (saved.maxRounds != null) roundsEl.value = saved.maxRounds;
    if (saved.roundMode === 'mine' || saved.roundMode === 'pair') rmodeEl.value = saved.roundMode;
    if (saved.minDelayMs != null) minEl.value = saved.minDelayMs / 1000;
    if (saved.maxDelayMs != null) maxEl.value = saved.maxDelayMs / 1000;
    if (saved.maxPerRun != null) maxRunEl.value = saved.maxPerRun;
    if (!ageEl.value) ageEl.value = CFG.minAgeHours;
    if (!maxAgeEl.value) maxAgeEl.value = CFG.maxAgeDays;
    if (!roundsEl.value) roundsEl.value = CFG.maxRounds;
    if (!minEl.value) minEl.value = CFG.minDelayMs / 1000;
    if (!maxEl.value) maxEl.value = CFG.maxDelayMs / 1000;
    if (!maxRunEl.value) maxRunEl.value = CFG.maxPerRun;

    const syncCfg = () => {
      const mv = modeEl.value;
      const base = mv.split('+')[0];
      CFG.mode = ['read', 'mine', 'all'].includes(base) ? base : 'read';
      CFG.roundFilter = mv.endsWith('+round');
      CFG.minAgeHours = Math.max(0, parseFloat(ageEl.value) || 0);
      CFG.maxAgeDays = Math.max(0, parseFloat(maxAgeEl.value) || 0);
      CFG.maxRounds = Math.max(0.5, parseFloat(roundsEl.value) || 2);
      CFG.roundMode = rmodeEl.value === 'mine' ? 'mine' : 'pair';
      refreshRoundOpts(CFG.maxRounds);
      let a = Math.max(0, parseFloat(minEl.value) || 0) * 1000;
      let b = Math.max(0, parseFloat(maxEl.value) || 0) * 1000;
      if (b < a) { const t = a; a = b; b = t; }
      CFG.minDelayMs = a; CFG.maxDelayMs = b;
      CFG.maxPerRun = Math.max(0, parseInt(maxRunEl.value, 10) || 0);
      try {
        localStorage.setItem(STORE_CFG, JSON.stringify({
          msg: msgEl.value, mode: CFG.mode, minAgeHours: CFG.minAgeHours, maxAgeDays: CFG.maxAgeDays,
          roundFilter: CFG.roundFilter, maxRounds: CFG.maxRounds, roundMode: CFG.roundMode,
          minDelayMs: CFG.minDelayMs, maxDelayMs: CFG.maxDelayMs, maxPerRun: CFG.maxPerRun
        }));
      } catch (e) {}
    };
    [msgEl, modeEl, ageEl, maxAgeEl, roundsEl, rmodeEl, minEl, maxEl, maxRunEl].forEach(el => {
      el.addEventListener('input', syncCfg);
      el.addEventListener('change', syncCfg);
    });
    syncCfg();

    const logBox = $('fy2-log');
    const log = (msg, cls) => {
      const line = document.createElement('div');
      if (cls) line.className = 'fy-' + cls;
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      line.textContent = `[${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}] ${msg}`;
      logBox.appendChild(line);
      while (logBox.childElementCount > 160) logBox.removeChild(logBox.firstElementChild);
      logBox.scrollTop = logBox.scrollHeight;
    };
    const statusEl = $('fy2-status');
    return {
      log,
      setStatus(s, color) { statusEl.textContent = s; statusEl.style.color = color || '#00a6a7'; },
      setBusy(on, label) {
        $('fy2-scan').disabled = on;
        $('fy2-start').disabled = on;
        $('fy2-stop').disabled = !on;
        [msgEl, modeEl, ageEl, maxAgeEl, roundsEl, rmodeEl, minEl, maxEl, maxRunEl].forEach(el => { el.disabled = on; });
        statusEl.textContent = on ? (label || '运行中') : '空闲';
        statusEl.style.color = on ? '#00a6a7' : '#86909c';
      },
      onScan: fn => $('fy2-scan').addEventListener('click', fn),
      onStart: fn => $('fy2-start').addEventListener('click', fn),
      onStop: fn => $('fy2-stop').addEventListener('click', fn),
      onClear: fn => $('fy2-clear').addEventListener('click', fn),
      clear() { logBox.innerHTML = ''; }
    };
  }

  function getMsg() {
    const el = document.querySelector('#fy2-msg');
    if (!el) return '';
    return el.value.replace(/\s*\n+\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  // ================= 扫描预览 =================
  async function doScanPreview() {
    if (state.scanning || state.running) return;
    if (!listBox()) { ui.log('未找到会话列表：请先打开「消息」页并等待左侧会话列表加载完成', 'err'); return; }
    state.scanning = true; state.stop = false;
    ui.setBusy(true, '扫描中…');
    ui.log('开始扫描会话列表（会自动滚动加载全部会话，期间请勿操作列表）…', 'ok');
    try {
      const items = await scanList(n => ui.log(`已扫描 ${n} 条会话…`));
      if (state.stop) { ui.log('已手动停止扫描', 'warn'); return; }
      const baseAll = filterItems(items);
      let cands = baseAll.filter(t => !inCooldown(t.key));
      const cool = baseAll.length - cands.length;
      ui.log(`列表扫描完成：共 ${items.length} 条会话，基础筛选（${filterDesc()}）符合 ${baseAll.length} 条` + (cool > 0 ? `（其中 ${cool} 条在冷却期内已跳过）` : ''), 'ok');

      if (CFG.roundFilter && cands.length) {
        ui.setBusy(true, '统计轮数…');
        ui.log(`开始统计对话轮数：需逐条打开 ${cands.length} 条会话数聊天气泡（只读，不发消息；统计过的走缓存）…`);
        ui.log(`轮数口径：${CFG.roundMode === 'mine' ? '我方消息条数' : '双方消息总条数÷2（一来一回=1轮）'}；条件：轮数 < ${CFG.maxRounds} 且最后一条真实消息是我发的（对方未回）`);
        const passed = await applyRoundFilter(cands, (m, c) => ui.log(m, c), (done, total) => {
          if (done % 20 === 0 || done === total) ui.log(`统计轮数进度 ${done}/${total}…`);
        });
        if (state.stop || !passed) { ui.log('已手动停止扫描', 'warn'); return; }
        cands = passed;
      }
      const targets = cands;
      state.scan = { items, targets, filterKey: filterKey(), at: Date.now() };
      const stName = s => s === 'read' ? '已读' : s === 'delivered' ? '送达' : '对方';
      ui.log(`最终符合条件 ${targets.length} 条` + (CFG.roundFilter ? '（含轮数+对方未回筛选）' : ''), 'ok');
      targets.slice(0, 20).forEach((t, i) => ui.log(`${i + 1}. [${stName(t.status)}] ${t.time} ${t.nameBox}（约 ${fmtAge(t.ageHours)}前${t.rounds ? '｜' + fmtRounds(t.rounds) : ''}）`));
      if (targets.length > 20) ui.log(`…其余 ${targets.length - 20} 条未列出`);
      if (!targets.length) ui.log('没有符合条件的会话：可放宽静默时长、轮数阈值或切换筛选条件', 'warn');
      else ui.log('核对无误后点「开始跟进」', 'ok');
    } catch (e) {
      ui.log('扫描出错：' + (e && e.message ? e.message : e), 'err');
    } finally {
      state.scanning = false; state.stop = false;
      ui.setBusy(false);
    }
  }

  // ================= 开始跟进 =================
  async function runFollowup() {
    if (state.running || state.scanning) return;
    const msg = getMsg();
    if (!msg) { ui.log('话术为空：先在文本框里填写跟进话术', 'err'); return; }
    if (msg.length > CFG.maxMsgLen) { ui.log(`话术 ${msg.length} 字，超过 ${CFG.maxMsgLen} 字上限，请精简`, 'err'); return; }
    if (!listBox()) { ui.log('未找到会话列表：请先打开「消息」页并等待左侧会话列表加载完成', 'err'); return; }

    state.running = true; state.stop = false; state.count = 0;
    state.sent = loadSent();
    ui.setBusy(true, '运行中…');
    try {
      let sc = state.scan;
      if (!sc || sc.filterKey !== filterKey() || Date.now() - sc.at > 180000) {
        ui.log('先扫描会话列表（会自动滚动加载全部会话）…');
        const items = await scanList(n => ui.log(`已扫描 ${n} 条会话…`));
        if (state.stop) { ui.log('已手动停止', 'warn'); return; }
        let cands = filterItems(items).filter(t => !inCooldown(t.key));
        ui.log(`列表扫描完成：共 ${items.length} 条会话，基础+冷却筛选后 ${cands.length} 条（${filterDesc()}）`);
        if (CFG.roundFilter && cands.length) {
          ui.setBusy(true, '统计轮数…');
          ui.log(`开始统计对话轮数：需逐条打开 ${cands.length} 条会话数聊天气泡（只读，不发消息；统计过的走缓存）…`);
          const passed = await applyRoundFilter(cands, (m, c) => ui.log(m, c), (done, total) => {
            if (done % 20 === 0 || done === total) ui.log(`统计轮数进度 ${done}/${total}…`);
          });
          if (state.stop || !passed) { ui.log('已手动停止', 'warn'); return; }
          cands = passed;
          ui.setBusy(true, '运行中…');
        }
        sc = { items, targets: cands, filterKey: filterKey(), at: Date.now() };
        state.scan = sc;
        ui.log(`扫描完成：共 ${items.length} 条会话，符合条件 ${sc.targets.length} 条`);
      }

      state.sent = loadSent();
      let queue = sc.targets.filter(t => !inCooldown(t.key));
      const cool = sc.targets.length - queue.length;
      if (cool > 0) ui.log(`其中 ${cool} 条在冷却期内（${CFG.cooldownHours} 小时内已跟过），跳过`);
      if (CFG.maxPerRun > 0 && queue.length > CFG.maxPerRun) {
        ui.log(`本次按上限只处理前 ${CFG.maxPerRun} 条（符合条件共 ${queue.length} 条）`);
        queue = queue.slice(0, CFG.maxPerRun);
      }
      if (!queue.length) { ui.log('没有需要发送的会话', 'warn'); return; }
      ui.log(`准备发送 ${queue.length} 条，话术：${msg.slice(0, 36)}${msg.length > 36 ? '…' : ''}`);

      for (let i = 0; i < queue.length; i++) {
        if (state.stop) break;
        const t = queue[i];
        ui.log(`(${i + 1}/${queue.length}) 打开会话：${t.nameBox}`);
        const res = await followOne(t, msg);
        if (res.stop) {
          ui.log(`已停止：${res.message}${res.ok ? '（本条已发送成功）' : ''}`, 'err');
          break;
        }
        if (res.ok) {
          state.count++;
          markSent(t.key);
          // 该会话移到列表最前，原本排在它前面的普通会话索引各 +1
          const sentIdx = res.sentIdx;
          const shift = arr => arr.forEach(u => { if (!u.pinned && u.idx < sentIdx) u.idx += 1; });
          shift(queue.slice(i + 1));
          shift(sc.targets);
          ui.log(`#${state.count} 已发送：${t.nameBox}`, 'ok');
        } else {
          ui.log(`跳过：${t.nameBox}（${res.reason || '未确认发送成功'}）`, 'warn');
        }
        if (i < queue.length - 1 && !state.stop) {
          if (CFG.batchSize > 0 && state.count > 0 && state.count % CFG.batchSize === 0) {
            const rest = rand(CFG.batchRestMinMs, CFG.batchRestMaxMs);
            ui.log(`已连续发送 ${state.count} 条，休息 ${(rest / 1000).toFixed(1)} 秒…`, 'warn');
            await nap(rest);
          } else {
            await nap(rand(CFG.minDelayMs, CFG.maxDelayMs));
          }
        }
      }
    } catch (e) {
      ui.log('执行出错：' + (e && e.message ? e.message : e), 'err');
      console.error('[批量跟进]', e);
    } finally {
      state.running = false; state.stop = false;
      ui.setBusy(false);
      ui.log(`结束：本次成功发送 ${state.count} 条`, 'ok');
    }
  }

  ui.onScan(() => doScanPreview());
  ui.onStart(() => runFollowup());
  ui.onStop(() => {
    if (state.running || state.scanning) {
      state.stop = true;
      ui.setStatus('停止中…', '#d97706');
    }
  });
  ui.onClear(() => ui.clear());
  ui.log('已就绪：打开「消息」页，先点「扫描预览」核对名单', 'ok');

  // 调试入口
  window.__fy2 = {
    CFG, state, getMsg, scanPreview: doScanPreview, run: runFollowup, dryInput,
    scanRaw: scanList, filterItems, realSeq, measureRounds, applyRoundFilter, roundPass, fmtRounds,
    setMsg(text) {
      const el = document.querySelector('#fy2-msg');
      if (el) { el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })); }
      return getMsg();
    },
    stop() { state.stop = true; }
  };
})();
