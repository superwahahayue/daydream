#!/usr/bin/env node
/* 评审整改验收（模拟测试，非真人）：收件箱/存档损坏恢复/回调/救场封顶/触摸只发一次/过期选项/backlog纯文本
   用法: node scripts/qa-review.mjs  截图 qa/review-*.png */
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
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function newPage(viewport, isMobile) {
  const page = await browser.newPage({ viewport, hasTouch: !!isMobile, isMobile: !!isMobile });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE); await page.waitForTimeout(900);
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await page.waitForTimeout(900);
  return page;
}
const pc = await newPage({ width: 1280, height: 800 }, false);
/* 继续游戏首位 */
await pc.evaluate(() => { localStorage.setItem("meinv.save.main", JSON.stringify({ v: 3, nodeId: "c117", stats: {}, adult: true, read: [], backlog: [], chapterIdx: 1 })); });
await pc.reload(); await pc.waitForTimeout(700);
ok("有存档继续游戏首位且可见", await pc.evaluate(() => {
  const c = document.getElementById("btnContinue"), st = document.getElementById("btnStart");
  return !c.classList.contains("hidden") && c.getBoundingClientRect().top < st.getBoundingClientRect().top;
}));
await pc.evaluate(() => localStorage.clear()); await pc.reload(); await pc.waitForTimeout(700);
await pc.click("#btnStart"); await pc.waitForTimeout(600);
await pc.evaluate(() => { MEINV.setIntroCards(false); });
/* 会议室背景 + HUD */
await pc.evaluate(() => MEINV.goto("o01")); await pc.waitForTimeout(900);
ok("晨会会议室背景", await pc.evaluate(() => document.getElementById("bgLayer").className.includes("bg-office")));
await pc.screenshot({ path: path.join(QA, "review-pc-office-hud.png") });
ok("HUD目标+当前角色+好感", await pc.evaluate(() =>
  document.getElementById("hudGoal").textContent.length > 2 &&
  document.getElementById("hudCurrent").textContent.length > 0 &&
  document.getElementById("hudFavor") !== null));
/* 老板三选 flag + 第一次拒绝动作 */
await pc.evaluate(() => MEINV.goto("o08")); await pc.waitForTimeout(1600);
await pc.evaluate(() => document.querySelectorAll("#choices .choice-btn")[2].click());
await pc.waitForTimeout(700);
ok("老板辞职信flag", await pc.evaluate(() => MEINV.state.flags.boss === "resign" && MEINV.state.nodeId === "o15"));
await pc.evaluate(() => MEINV.goto("o30")); await pc.waitForTimeout(1600);
const o30labels = await pc.evaluate(() => [...document.querySelectorAll("#choices .choice-btn")].map((b) => b.textContent));
ok("o30第一次拒绝三动作", o30labels.length === 3 && o30labels.join().includes("扣桌上") && o30labels.join().includes("躺平小人"), o30labels.join("|"));
await pc.evaluate(() => document.querySelectorAll("#choices .choice-btn")[0].click());
await pc.waitForTimeout(700);
ok("翻面拒绝进r01+flag", await pc.evaluate(() => MEINV.state.nodeId === "r01" && MEINV.state.flags.refusal === "flip"));
/* 收件箱 v7：私聊跟随每集当晚，只登记已到达段，不连排不剧透 */
await pc.evaluate(() => MEINV.goto("m02")); await pc.waitForTimeout(900);
const inboxInfo = await pc.evaluate(() => [...document.querySelectorAll(".inbox-row")].map((b) => b.dataset.chatId));
ok("收件箱只含已到达的沈清晏一段", inboxInfo.length === 1 && inboxInfo[0] === "m02", inboxInfo.join(","));
await pc.screenshot({ path: path.join(QA, "review-pc-inbox.png") });
await pc.evaluate(() => document.querySelector('.inbox-row[data-chat-id="m02"]').click());
await pc.waitForSelector(".chat-reply-btn", { timeout: 30000 });
const favorBefore = await pc.evaluate(() => MEINV.state.stats.favor);
await pc.evaluate(() => document.querySelector(".chat-reply-btn").click());
await pc.waitForSelector(".chat-done-btn", { timeout: 30000 });
const chatState = await pc.evaluate(() => ({ done: MEINV.state.inbox.done.m02, pending: MEINV.state.inbox.pending.length,
  first: MEINV.state.inbox.firstReplyWho, favor: MEINV.state.stats.favor }));
ok("聊天回复记录+奖励+pending清空", !!(chatState.done && chatState.done.rewarded) && chatState.pending === 0 && chatState.first === "shen" && chatState.favor > favorBefore, JSON.stringify(chatState));
await pc.evaluate(() => document.querySelector(".chat-done-btn").click());
await pc.waitForTimeout(800);
ok("回完进收购交割s802", await pc.evaluate(() => MEINV.state.nodeId === "s802"));
/* 稍后读：m07 不回，先推进，pending 保留可补回 */
await pc.evaluate(() => MEINV.goto("m07")); await pc.waitForTimeout(900);
await pc.evaluate(() => document.querySelector(".inbox-later").click());
await pc.waitForTimeout(700);
ok("稍后读进躺平创业s803+pending保留m07", await pc.evaluate(() => MEINV.state.nodeId === "s803" && MEINV.state.inbox.pending.join() === "m07"));
await pc.evaluate(() => MEINV.openInboxLater()); await pc.waitForTimeout(700);
ok("HUD收件箱补回列表含m07", await pc.evaluate(() => [...document.querySelectorAll(".inbox-row")].map((b) => b.dataset.chatId).join() === "m07"));
await pc.evaluate(() => document.querySelector(".inbox-later").click()); await pc.waitForTimeout(500);
/* 救场封顶 c156 */
await pc.evaluate(() => { MEINV.state.stats.xiuluo = 250; MEINV.state.rescueUsed = 0; MEINV.updateHUD(); MEINV.goto("c156"); });
await pc.waitForTimeout(1600);
const rescueInfo = await pc.evaluate(() => ({ labels: [...document.querySelectorAll("#choices .choice-btn")].map((b) => b.textContent),
  hud: document.getElementById("hudXiuluo").textContent, avail: MEINV.rescueAvailable() }));
ok("修罗场250=救场x2余50/100+c156救场选项", rescueInfo.avail === 2 && rescueInfo.hud === "50/100" && rescueInfo.labels.some((l) => l.includes("救场") && l.includes("沈清晏")), JSON.stringify(rescueInfo));
await pc.evaluate(() => [...document.querySelectorAll("#choices .choice-btn")].find((b) => b.textContent.includes("救场")).click());
await pc.waitForTimeout(700);
ok("救场消耗1次进c157", await pc.evaluate(() => MEINV.state.nodeId === "c157" && MEINV.rescueAvailable() === 1));
/* 回调文本 */
const callbacks = await pc.evaluate(async () => {
  const out = {};
  MEINV.state.flags.chop = "gold"; MEINV.goto("r03"); await new Promise((r) => setTimeout(r, 300));
  out.chop = MEINV.state.fullText;
  MEINV.state.flags.auction = "donate"; MEINV.goto("r04"); await new Promise((r) => setTimeout(r, 300));
  out.auction = MEINV.state.fullText;
  MEINV.state.flags.soup = "mantra"; MEINV.goto("r08"); await new Promise((r) => setTimeout(r, 300));
  out.soup = MEINV.state.fullText;
  MEINV.state.flags.boss = "resign"; MEINV.goto("r10"); await new Promise((r) => setTimeout(r, 300));
  out.boss = MEINV.state.fullText;
  return out;
});
ok("筷子/成交凭证/救场人/辞职回调", callbacks.chop.includes("筷子") && callbacks.auction.includes("慈善") && callbacks.soup.includes("唐小棠") && callbacks.boss.includes("还记得"), JSON.stringify(callbacks));
/* 过期选项拦截 */
await pc.evaluate(() => MEINV.goto("c117")); await pc.waitForTimeout(1600);
await pc.evaluate(() => { window._staleBtn = document.querySelector("#choices .choice-btn"); MEINV.goto("c201"); });
await pc.waitForTimeout(500);
await pc.evaluate(() => window._staleBtn.click()); await pc.waitForTimeout(600);
ok("showChoices过期回调拦截", await pc.evaluate(() => MEINV.state.nodeId === "c201"));
/* backlog 纯文本 */
await pc.evaluate(() => { MEINV.state.backlog.push({ sp: "<img src=x onerror=window._xss=1>", tx: "<b>注入</b>" }); document.getElementById("btnBacklog").click(); });
await pc.waitForTimeout(400);
ok("backlog纯文本防注入", await pc.evaluate(() => !window._xss && !document.querySelector("#backlogList img") && !document.querySelector("#backlogList b")));
await pc.evaluate(() => document.querySelector('[data-close="backlogPanel"]').click());
/* 触摸只发一次 */
const touchRes = await pc.evaluate(() => {
  MEINV.goto("o32"); const f0 = MEINV.state.stats.favor;
  MEINV.touchReact("jiang", "chest", 400, 300, false);
  const f1 = MEINV.state.stats.favor;
  // 绕过1s冷却模拟重复触摸：清冷却后同区再摸
  if (MEINV.state.touch) MEINV.state.touch.cooldowns = {};
  MEINV.touchReact("jiang", "chest", 400, 300, false);
  return { f0, f1, f2: MEINV.state.stats.favor, bubble: document.getElementById("touchBubbleTx").textContent };
});
ok("重复触摸只发一次数值+仍有台词", touchRes.f1 > touchRes.f0 && touchRes.f2 === touchRes.f1 && touchRes.bubble.length > 2, JSON.stringify(touchRes));
/* 已读全量 + 手动/自动槽 + 损坏恢复 */
await pc.evaluate(() => {
  MEINV.state.read = new Set(Array.from({ length: 900 }, (_, i) => "x" + i));
  MEINV.goto("c117"); MEINV.save(); MEINV.goto("c201"); MEINV.save();
  MEINV.manualSave();
});
const saveInfo = await pc.evaluate(() => ({
  main: JSON.parse(localStorage.getItem("meinv.save.main")),
  bak: JSON.parse(localStorage.getItem("meinv.save.bak")),
  manual: JSON.parse(localStorage.getItem("meinv.save.manual")),
}));
ok("已读全量900+主备快照+手动分离", saveInfo.main.read.length >= 900 && saveInfo.bak.nodeId === "c117" && saveInfo.manual.kind === "manual" && saveInfo.main.kind === "auto",
  `read=${saveInfo.main.read.length} bak=${saveInfo.bak.nodeId}`);
await pc.evaluate(() => { localStorage.setItem("meinv.save.main", "{损坏!!!"); MEINV.state.nodeId = null; MEINV.state.finished = false; }); // 模拟会话间损坏(防beforeunload覆盖)
await pc.reload(); await pc.waitForTimeout(800);
ok("main损坏从备份恢复继续", await pc.evaluate(() => !document.getElementById("btnContinue").classList.contains("hidden")));
await pc.click("#btnContinue"); await pc.waitForTimeout(900);
ok("恢复到备份节点c117", await pc.evaluate(() => MEINV.state.nodeId === "c117"));
/* 请柬 + 相册 */
await pc.evaluate(() => { MEINV.state.flags.wedding = "island"; MEINV.state.flags.security = "cpos"; MEINV.state.flags.photo = "center"; MEINV.goto("c663"); });
await pc.waitForTimeout(700);
await pc.evaluate(() => MEINV.goto("END")); await pc.waitForTimeout(900);
const invite = await pc.evaluate(() => document.getElementById("endingInvite").textContent);
ok("结局请柬呈现婚礼方案+安保", invite.includes("海岛婚礼") && invite.includes("C位"), invite);
await pc.screenshot({ path: path.join(QA, "review-pc-invite.png") });
await pc.evaluate(() => MEINV.openOverlay("gallery")); await pc.waitForTimeout(600);
ok("图鉴相册构图呈现", await pc.evaluate(() => document.getElementById("albumCard").textContent.includes("C位")));
/* 手机端 */
const mob = await newPage({ width: 390, height: 844 }, true);
await mob.click("#btnStart"); await mob.waitForTimeout(600);
await mob.evaluate(() => { MEINV.setIntroCards(false); MEINV.goto("m02"); });
await mob.waitForTimeout(900);
await mob.screenshot({ path: path.join(QA, "review-mobile-inbox.png") });
ok("手机收件箱只含已到达1行可点", await mob.evaluate(() => document.querySelectorAll(".inbox-row").length === 1));
await mob.evaluate(() => document.querySelector(".inbox-later").click());
await mob.waitForTimeout(700);
ok("手机稍后读进收购交割+收件箱待回1", await mob.evaluate(() => MEINV.state.nodeId === "s802" && MEINV.state.inbox.pending.length === 1));
await mob.screenshot({ path: path.join(QA, "review-mobile-hud.png") });
const keysFolded = await mob.evaluate(async () => {
  document.getElementById("btnMenu").click(); await new Promise((r) => setTimeout(r, 300));
  const d = document.querySelector(".keys-box");
  return d && d.tagName === "DETAILS" && !d.open;
});
ok("移动端快捷键折叠", keysFolded);
ok("无pageerror", errors.length === 0, errors.join(" | "));
console.log(`\nqa-review: ${pass} pass, ${fail} fail (模拟测试，非真人)`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
