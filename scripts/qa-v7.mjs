#!/usr/bin/env node
/* v7 序章故事化验收（AI 模拟，非真人）：3 类模拟玩家实际推进序章 p01->c101
   （爽文/恋爱/挑剔，不同选择与聊天策略）+ PC1920/手机390 代表截图 qa/v7-*.png
   输出 qa/v7-sim-log.json。用法: node scripts/qa-v7.mjs */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa"); fs.mkdirSync(QA, { recursive: true });
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"))); }
catch { ({ chromium } = require("playwright-core")); }
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT, rel), (err, data) => { if (err) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(rel)] || "application/octet-stream", "Accept-Ranges": "bytes" }); res.end(data); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];

const PERSONAS = [
  { id: "爽文玩家", viewport: { width: 1920, height: 1080 }, mobile: false,
    pick: (labels) => { const i = labels.findIndex((l) => /辞职信|回怼|不加|不拍|不签|下线|免了|算数/.test(l)); return i >= 0 ? i : 0; },
    chatLabel: "冷处理", laterFirst: 0 },
  { id: "恋爱玩家", viewport: { width: 390, height: 844 }, mobile: true,
    pick: (labels) => Math.min(1, labels.length - 1), chatLabel: "反撩", laterFirst: 0 },
  { id: "挑剔玩家", viewport: { width: 390, height: 844 }, mobile: true,
    pick: (labels) => labels.length - 1, chatLabel: "挑逗", laterFirst: 3 },
];

async function playPrologue(cfg) {
  const ctx = await browser.newContext({ viewport: cfg.viewport, hasTouch: cfg.mobile, isMobile: cfg.mobile });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(cfg.id + " " + e.message));
  await page.goto(BASE); await page.waitForTimeout(900);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(900);
  await page.click("#btnStart"); await page.waitForTimeout(700);
  const R = { persona: cfg.id, visited: [], choices: [], chatsReplied: [], chatsLater: [],
              touchSessions: 0, qteSessions: 0, stuck: null, ms: 0, favor: 0, pendingAtEnd: [] };
  const t0 = Date.now(); let lastNode = null, sameCount = 0, laterLeft = cfg.laterFirst;
  const deadline = Date.now() + 900000;
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => {
      const st = window.MEINV.state;
      const vis = (sel) => [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height > 0);
      return { node: st.nodeId, typing: st.typing, introOpen: st.introOpen, cgOpen: st.cgOpen,
        chatOpen: st.chatOpen, choicesOpen: st.choicesOpen, finished: st.finished,
        touch: !!st.touch, qte: st.qte ? st.qte.kind : null,
        inboxRows: vis(".inbox-row").map((b) => b.dataset.chatId),
        hasLater: !!document.querySelector(".inbox-later"),
        replyLabels: vis("#chatReply .chat-reply-btn").map((b) => (b.querySelector(".cr-label")?.textContent || "").trim()),
        choiceLabels: vis("#choices .choice-btn").map((b) => b.textContent.trim()) };
    });
    if (s.node === "c101") break;
    if (s.node && s.node !== lastNode) { R.visited.push(s.node); lastNode = s.node; sameCount = 0; }
    if (++sameCount > 2500) { R.stuck = s.node; break; }
    if (s.introOpen) { await page.click("#btnIntroGo").catch(() => {}); await sleep(350); continue; }
    if (s.cgOpen) { await page.click("#cgOverlay").catch(() => {}); await sleep(350); continue; }
    if (s.chatOpen && s.inboxRows.length) {
      // 群聊段优先回群聊；挑剔玩家前几段私聊稍后读
      const isGroup = s.inboxRows.includes("m37");
      if (!isGroup && laterLeft > 0) {
        laterLeft--; R.chatsLater.push(s.node);
        await page.evaluate(() => document.querySelector(".inbox-later").click());
      } else {
        const pickId = isGroup ? "m37" : s.inboxRows[0];
        R.chatsReplied.push(pickId);
        await page.evaluate((id) => document.querySelector(`.inbox-row[data-chat-id="${id}"]`).click(), pickId);
      }
      await sleep(500); continue;
    }
    if (s.chatOpen && s.replyLabels.length) {
      const done = s.replyLabels.length === 1 && s.replyLabels[0].includes("继续");
      const idx = done ? 0 : Math.max(0, s.replyLabels.findIndex((l) => l.includes(cfg.chatLabel)));
      await page.evaluate((i) => document.querySelectorAll("#chatReply .chat-reply-btn")[i].click(), idx);
      await sleep(600); continue;
    }
    if (s.chatOpen) { await sleep(350); continue; }
    if (s.touch) {
      R.touchSessions++;
      for (let g = 0; g < 30; g++) {
        const info = await page.evaluate(() => {
          const st = window.MEINV.state; if (!st.touch) return null;
          return { count: st.touch.count, need: st.touch.need,
            zones: [...document.querySelectorAll(".touch-zone")].map((el) => {
              const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }) };
        });
        if (!info || info.count >= info.need) break;
        for (const z of info.zones) { await page.mouse.click(z.x, z.y); await sleep(90); }
        await sleep(700);
      }
      await sleep(1200); continue;
    }
    if (s.qte) {
      R.qteSessions++;
      const cx = cfg.viewport.width / 2, cy = cfg.viewport.height * 0.42;
      if (s.qte === "tap") { for (let i = 0; i < 12; i++) { await page.mouse.click(cx, cy); await sleep(120); } }
      else if (s.qte === "hold") { await page.mouse.move(cx, cy); await page.mouse.down(); await sleep(2000); await page.mouse.up(); }
      else { await page.mouse.move(cx - 150, cy); await page.mouse.down();
        for (let i = 0; i < 3; i++) { await page.mouse.move(cx + 150, cy, { steps: 10 }); await page.mouse.move(cx - 150, cy, { steps: 10 }); }
        await page.mouse.up(); }
      await sleep(700); continue;
    }
    if (s.choicesOpen && s.choiceLabels.length) {
      const idx = cfg.pick(s.choiceLabels);
      R.choices.push({ node: s.node, pick: s.choiceLabels[idx] });
      await page.evaluate((i) => document.querySelectorAll("#choices .choice-btn")[i].click(), idx);
      await sleep(450); continue;
    }
    // 普通推进：点对话框（打字中先补完，再点推进）
    await page.mouse.click(cfg.viewport.width / 2, cfg.viewport.height * 0.86);
    await sleep(80);
  }
  R.ms = Date.now() - t0;
  const end = await page.evaluate(() => ({ node: MEINV.state.nodeId, favor: MEINV.state.stats.favor,
    pending: MEINV.state.inbox.pending, first: MEINV.state.inbox.firstReplyWho }));
  R.endNode = end.node; R.favor = end.favor; R.pendingAtEnd = end.pending; R.firstReplyWho = end.first;
  await ctx.close();
  return R;
}

const logs = [];
for (const cfg of PERSONAS) {
  const R = await playPrologue(cfg);
  logs.push(R);
  console.log(`${R.persona}: visited=${R.visited.length} choices=${R.choices.length} chats=${R.chatsReplied.join(",")} later=${R.chatsLater.join(",")} touch=${R.touchSessions} qte=${R.qteSessions} end=${R.endNode} stuck=${R.stuck} ${(R.ms / 1000).toFixed(0)}s`);
  ok(`${R.persona} 序章推进到c101`, R.endNode === "c101" && !R.stuck);
  ok(`${R.persona} 每集拒绝选择都点到`, ["o08", "o30", "v201", "v301", "v401", "v501", "v601", "v701"]
    .every((n) => R.choices.some((c) => c.node === n)), R.choices.map((c) => c.node).join(","));
  ok(`${R.persona} 群聊m37只在结尾回一次`, R.chatsReplied.filter((x) => x === "m37").length === 1 &&
     R.visited.indexOf("m37") > R.visited.indexOf("p48"));
}

/* ---------- 截图：PC1920 + 手机390 ---------- */
const SHOTS = [["title", null], ["resign", "o19"], ["ep1-shen", "o30"], ["ep2-lin", "o35"],
  ["ep3-jiang", "o43"], ["ep4-su", "o50"], ["ep5-gu", "o57"], ["ep6-tang", "o64"],
  ["ep7-xu", "o71"], ["finale-breakfast", "p32"], ["finale-xiuluo", "p48"]];
for (const [tag, vp, mob] of [["pc", { width: 1920, height: 1080 }, false], ["mob", { width: 390, height: 844 }, true]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: mob, isMobile: mob });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(tag + " " + e.message));
  await page.goto(BASE); await page.waitForTimeout(1100);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(QA, `v7-${tag}-title.png`) });
  await page.click("#btnStart"); await page.waitForTimeout(700);
  await page.evaluate(() => MEINV.setIntroCards(false));
  for (const [name, node] of SHOTS.slice(1)) {
    await page.evaluate((n) => { MEINV.state.prevChar = null; MEINV.goto(n); }, node);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(QA, `v7-${tag}-${name}.png`) });
  }
  // 聊天：收件箱 + 私聊内页
  await page.evaluate(() => { MEINV.state.inbox = { pending: [], done: {}, firstReplyWho: null, firstReplyNode: null }; MEINV.goto("m02"); });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(QA, `v7-${tag}-chat-inbox.png`) });
  await page.evaluate(() => document.querySelector('.inbox-row[data-chat-id="m02"]').click());
  await page.waitForSelector(".chat-reply-btn", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(QA, `v7-${tag}-chat.png`) });
  await ctx.close();
  console.log(`shots v7-${tag}-* done`);
}
ok("无pageerror", errors.length === 0, errors.join(" | "));
fs.writeFileSync(path.join(QA, "v7-sim-log.json"), JSON.stringify(logs, null, 1));
console.log(`\nqa-v7: ${pass} pass, ${fail} fail (AI模拟，非真人)`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
