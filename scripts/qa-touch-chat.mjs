#!/usr/bin/env node
/* 触摸互动 + 故事介绍层 + 微信聊天 验收
   截图 qa/touch-pc.png / touch-mobile.png / chat-pc.png / chat-mobile.png / chat-group.png
         qa/intro-pc.png / intro-mobile.png
   用法: node scripts/qa-touch-chat.mjs */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa");
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"))); }
catch { ({ chromium } = require("playwright-core")); }
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT, rel), (err, data) => {
    if (err) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(rel)] || "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [], notFound = [];
function watch(page, tag) {
  page.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(tag + " console: " + m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) notFound.push(tag + " " + r.status() + " " + r.url()); });
}
const shot = async (page, name) => { await page.screenshot({ path: path.join(QA, name) }); console.log("  shot qa/" + name); };
async function startGame(page) {
  await page.goto(BASE); await page.waitForTimeout(1100);
  await page.click("#btnStart"); await page.waitForTimeout(800);
  if (await page.evaluate(() => window.MEINV.state.introOpen)) {
    await page.click("#btnIntroGo"); await page.waitForTimeout(600);
  }
}
async function clickZone(page, who, zone) {
  const el = page.locator(`.touch-zone[data-who="${who}"][data-zone="${zone}"]`).first();
  const bb = await el.boundingBox();
  if (!bb) return false;
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  return true;
}

/* ================= PC：介绍层 + 触摸（姜星遥巴掌）+ 聊天 ================= */
{
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  watch(page, "pc");
  await page.goto(BASE); await page.waitForTimeout(1100);
  await page.click("#btnStart"); await page.waitForTimeout(900);
  ok("PC 章节介绍卡", await page.evaluate(() =>
    window.MEINV.state.introOpen && document.getElementById("introTitle").textContent.includes("序章")));
  await shot(page, "intro-pc.png");
  await page.click("#btnIntroGo"); await page.waitForTimeout(600);
  // 女主登场卡（通用渲染）
  await page.evaluate(() => window.MEINV.showIntro(
    { kind: "heroine", kicker: "💗 女主登场 💗", who: "jiang", title: "姜星遥", sub: "傲娇明星 · 巡演优先，暧昧未定", bg: "bar" }, () => {}));
  await page.waitForTimeout(900);
  ok("PC 女主登场卡", await page.evaluate(() =>
    !document.getElementById("introPortraitWrap").classList.contains("hidden") &&
    document.getElementById("introTitle").textContent === "姜星遥"));
  await page.click("#btnIntroSkip"); await page.waitForTimeout(400);
  // 旁白串场
  await page.evaluate(() => window.MEINV.showIntro(
    { kind: "narration", kicker: "✦ 旁白 ✦", title: "转折", text: "他越拒绝，她们越爱他。修罗场，才刚刚开始。" }, () => {}));
  await page.waitForTimeout(1600);
  ok("PC 旁白打字串场", await page.evaluate(() =>
    document.getElementById("introSub").textContent.length >= 10));
  await page.keyboard.press("Space"); await page.waitForTimeout(400);

  /* 触摸：跳到姜星遥亲密 QTE 节点（动态找 prevChar 场景：用 node.touch 注入式 goto c365 酒吧喂酒前先设 prevChar） */
  await page.evaluate(() => { window.MEINV.state.prevChar = "jiang"; window.MEINV.goto("c365"); });
  const touchOn = await page.waitForFunction(() => !!window.MEINV.state.touch, null, { timeout: 8000 })
    .then(() => true).catch(() => false);
  ok("PC 亲密QTE升级触摸模式", touchOn);
  await page.waitForTimeout(900);
  await shot(page, "touch-pc.png");
  const before = await page.evaluate(() => ({
    favor: window.MEINV.state.stats.favor, slaps: window.MEINV.touchStats.slaps,
    hearts: window.MEINV.fxStats.hearts }));
  await clickZone(page, "jiang", "chest"); // 姜星遥摸胸 -> 巴掌
  await page.waitForTimeout(500);
  const afterSlap = await page.evaluate(() => ({
    favor: window.MEINV.state.stats.favor, slaps: window.MEINV.touchStats.slaps,
    hearts: window.MEINV.fxStats.hearts, line: window.MEINV.touchStats.lastLine,
    bubble: document.getElementById("touchBubbleTx").textContent,
    blush: document.querySelector(".char-slot.blushing") !== null,
    print: document.querySelector(".slap-print") !== null }));
  ok("PC 姜星遥巴掌特效+台词", afterSlap.slaps === before.slaps + 1 && afterSlap.bubble.includes("啪"),
    JSON.stringify(afterSlap));
  ok("PC 巴掌好感照涨(零惩罚)", afterSlap.favor > before.favor, `${before.favor}->${afterSlap.favor}`);
  ok("PC 脸红叠加", afterSlap.blush);
  // 拖动摸：head -> waist 轨迹
  const head = await page.locator('.touch-zone[data-zone="head"]').first().boundingBox();
  const waist = await page.locator('.touch-zone[data-zone="waist"]').first().boundingBox();
  const touchesBefore = await page.evaluate(() => window.MEINV.touchStats.touches);
  const nodeBefore = await page.evaluate(() => window.MEINV.state.nodeId);
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2);
  await page.mouse.down();
  await page.mouse.move(waist.x + waist.width / 2, waist.y + waist.height / 2, { steps: 14 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const touchesAfter = await page.evaluate(() => window.MEINV.touchStats.touches);
  ok("PC 拖动触摸轨迹反馈", touchesAfter > touchesBefore, `${touchesBefore}->${touchesAfter}`);
  // 完成推进（拖动可能已摸够自动完成；否则点完成按钮）
  if (await page.evaluate(() => !!window.MEINV.state.touch)) {
    const doneBox = await page.locator("#btnTouchDone").boundingBox();
    if (doneBox) await page.mouse.click(doneBox.x + doneBox.width / 2, doneBox.y + doneBox.height / 2);
  }
  const advanced = await page.waitForFunction((n) => window.MEINV.state.nodeId !== n, nodeBefore, { timeout: 6000 })
    .then(() => true).catch(() => false);
  ok("PC 触摸完成推进剧情", advanced);

  /* 聊天私聊 */
  await page.evaluate(() => window.MeinvChat.open("demo-su", () => { window.__chatDone = true; }));
  await page.waitForFunction(() => document.querySelectorAll("#chatList .chat-row").length >= 3, null, { timeout: 12000 });
  await page.waitForTimeout(800);
  await shot(page, "chat-pc.png");
  const voiceBtn = page.locator(".voice-bubble").first();
  if (await voiceBtn.count()) { await voiceBtn.click(); await page.waitForTimeout(500); }
  ok("PC 聊天语音条可点", await page.evaluate(() => window.MeinvChat.stats.voicePlays >= 1));
  // 等回复选项出现（撤回梗后）
  await page.waitForFunction(() => document.querySelectorAll(".chat-reply-btn").length >= 3, null, { timeout: 20000 });
  ok("PC 聊天撤回梗", await page.evaluate(() =>
    [...document.querySelectorAll(".chat-system")].some((e) => e.textContent.includes("撤回"))));
  const favorBefore = await page.evaluate(() => window.MEINV.state.stats.favor);
  await page.locator(".chat-reply-btn").first().click(); // 拒绝
  await page.waitForTimeout(2600);
  const chatState = await page.evaluate(() => ({
    favor: window.MEINV.state.stats.favor,
    mine: document.querySelectorAll("#chatList .chat-row.mine").length,
    replies: window.MeinvChat.stats.replies }));
  ok("PC 聊天回复选项上屏+好感涨", chatState.mine >= 1 && chatState.favor > favorBefore && chatState.replies >= 1,
    JSON.stringify(chatState));
  await page.evaluate(() => window.MeinvChat.close(true));
  await page.close();
}

/* ================= 手机：介绍 + 双人触摸 + 群聊 ================= */
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  watch(page, "mobile");
  await page.goto(BASE); await page.waitForTimeout(1100);
  await page.click("#btnStart"); await page.waitForTimeout(900);
  await shot(page, "intro-mobile.png");
  if (await page.evaluate(() => window.MEINV.state.introOpen)) {
    await page.click("#btnIntroGo"); await page.waitForTimeout(600);
  }
  // 双人触摸 c471（林晚晴+姜星遥温泉）左右分区，v10序章不再双人
  await page.evaluate(() => window.MEINV.goto("c471"));
  const touchOn = await page.waitForFunction(() => !!window.MEINV.state.touch, null, { timeout: 9000 })
    .then(() => true).catch(() => false);
  ok("手机 双人触摸模式", touchOn);
  await page.waitForTimeout(900);
  const zoneInfo = await page.evaluate(() => ({
    zones: document.querySelectorAll(".touch-zone").length,
    whos: [...new Set([...document.querySelectorAll(".touch-zone")].map((e) => e.dataset.who))],
    inView: [...document.querySelectorAll(".touch-zone")].every((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= -70 && r.right <= innerWidth + 70 && r.top >= 0 && r.bottom <= innerHeight;
    }) }));
  ok("手机 双人左右触摸区", zoneInfo.zones >= 6 && zoneInfo.whos.length === 2, JSON.stringify(zoneInfo));
  await shot(page, "touch-mobile.png");
  const favorBefore = await page.evaluate(() => window.MEINV.state.stats.favor);
  await clickZone(page, "lin", "face");
  await page.waitForTimeout(500);
  await clickZone(page, "jiang", "face");
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({
    favor: window.MEINV.state.stats.favor, line: window.MEINV.touchStats.lastLine,
    count: window.MEINV.state.touch ? window.MEINV.state.touch.count : -1 }));
  ok("手机 双人触摸差异台词+好感", after.favor > favorBefore && after.count >= 2, JSON.stringify(after));
  // 点对话框完成 -> 出选项（w05 带 choices）
  await page.mouse.click(195, 705);
  const choicesOn = await page.waitForFunction(() => window.MEINV.state.choicesOpen, null, { timeout: 8000 })
    .then(() => true).catch(() => false);
  ok("手机 点对话框完成触摸出选项", choicesOn);
  /* 群聊 */
  await page.evaluate(() => window.MeinvChat.open("demo-group", () => {}));
  await page.waitForFunction(() => document.querySelectorAll("#chatList .chat-row").length >= 5, null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await shot(page, "chat-group.png");
  const groupInfo = await page.evaluate(() => ({
    names: document.querySelectorAll("#chatList .chat-name").length,
    at: document.querySelectorAll("#chatList .chat-at").length,
    avatars: document.querySelectorAll("#chatList .chat-avatar").length }));
  ok("手机 群聊头像昵称@高亮", groupInfo.names >= 4 && groupInfo.at >= 1 && groupInfo.avatars >= 5,
    JSON.stringify(groupInfo));
  await page.waitForFunction(() => document.querySelectorAll(".chat-reply-btn").length >= 3, null, { timeout: 25000 });
  await page.locator(".chat-reply-btn").nth(2).click(); // 反撩全场
  await page.waitForTimeout(3200);
  ok("手机 群聊回复差异化", await page.evaluate(() =>
    document.querySelectorAll("#chatList .chat-row.mine").length >= 1));
  await shot(page, "chat-mobile.png");
  await page.evaluate(() => window.MeinvChat.close(true));
  await page.close();
}

ok("无console/page错误", errors.length === 0, errors.slice(0, 5).join(" | "));
ok("无404", notFound.length === 0, notFound.slice(0, 5).join(" | "));
console.log(`\nQA-TOUCH-CHAT: ${pass} PASS / ${fail} FAIL`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
