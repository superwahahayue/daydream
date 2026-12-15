#!/usr/bin/env node
/* 双端质感验收: 1920x1080 / 1366x768 / 390x844 / 360x800 / 844x390 截图(qa/dual-*.png)
   + 键盘快捷键实测 + 快进已读 + 减弱动效 + 触控尺寸/同屏断言。
   用法: node scripts/qa-dual.mjs */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa");
fs.mkdirSync(QA, { recursive: true });
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"))); }
catch { ({ chromium } = require("playwright-core")); }

const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const shot = async (page, name) => { await page.screenshot({ path: path.join(QA, name) }); console.log("  shot qa/" + name); };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const watch = (page, tag) => {
  page.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(tag + " console: " + m.text()); });
};
const settle = async (page) => { // 等入场动画落定再截图(无头机帧率低)
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll(".char-slot.show .char-card")];
    const dlg = document.getElementById("dialogue");
    return cards.every((c) => parseFloat(getComputedStyle(c).opacity) > 0.98) &&
      (dlg.classList.contains("hidden") || parseFloat(getComputedStyle(dlg).opacity) > 0.98);
  }, null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(250);
};
const nodeId = (page) => page.evaluate(() => window.MEINV.state.nodeId);
const gotoNode = async (page, id, wait = 1000) => { await page.evaluate((i) => window.MEINV.goto(i), id); await page.waitForTimeout(wait); };
const layout = (page) => page.evaluate(() => {
  const r = (id) => { const b = document.getElementById(id).getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
  return { vw: innerWidth, vh: innerHeight, stage: r("stage"), dlg: r("dialogue"),
    scrollW: document.documentElement.scrollWidth,
    bgFit: getComputedStyle(document.getElementById("bgImg")).objectFit,
    cardRadius: (() => { const c = document.querySelector(".char-card");
      return c ? getComputedStyle(c).borderRadius : null; })() };
});

/* ================= PC 1920x1080 ================= */
const pc = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
watch(pc, "pc");
await pc.goto(BASE); await pc.waitForTimeout(1100);
await shot(pc, "dual-1920-title.png");
let L = await layout(pc);
ok("1920 舞台全屏铺满", L.stage.w === 1920 && L.stage.h === 1080, JSON.stringify(L.stage));
ok("1920 标题开始按钮可见", await pc.isVisible("#btnStart"));

// 键盘: 回车开始 -> 空格补全/推进
await pc.keyboard.press("Enter"); await pc.waitForTimeout(400);
ok("键盘 Enter 开始序章 p01", (await nodeId(pc)) === "p01", await nodeId(pc));
await pc.waitForTimeout(900);
await pc.keyboard.press("Space"); await pc.waitForTimeout(250);
ok("键盘 Space 推进 p02", (await nodeId(pc)) === "p02", await nodeId(pc));
// 走过 p02..p05 标已读 (每节点: 等打字完再空格)
for (let i = 0; i < 4; i++) { await pc.waitForTimeout(1100); await pc.keyboard.press("Space"); await pc.waitForTimeout(200); }
ok("键盘连推到 p06", (await nodeId(pc)) === "p06", await nodeId(pc));
// S 存档 / H 回看 / Esc 关 / B 回看 / Esc 关 / M 静音
await pc.keyboard.press("KeyS"); await pc.waitForTimeout(200);
ok("键盘 S 手动存档 toast+落盘", (await pc.textContent("#toast")).includes("已手动存档") &&
  await pc.evaluate(() => !!localStorage.getItem("meinv.save.main")));
await pc.keyboard.press("KeyH"); await pc.waitForTimeout(300);
ok("键盘 H 打开回看", await pc.isVisible("#backlogPanel"));
await pc.keyboard.press("Escape"); await pc.waitForTimeout(200);
ok("键盘 Esc 关闭回看", !(await pc.isVisible("#backlogPanel")));
await pc.keyboard.press("KeyB"); await pc.waitForTimeout(300);
ok("键盘 B 打开回看", await pc.isVisible("#backlogPanel"));
await pc.keyboard.press("Escape"); await pc.waitForTimeout(200);
await pc.keyboard.press("KeyM"); await pc.waitForTimeout(200);
ok("键盘 M 静音", await pc.evaluate(() => window.MEINV.state.muted === true));
await pc.keyboard.press("KeyM"); await pc.waitForTimeout(200);
ok("键盘 M 取消静音", await pc.evaluate(() => window.MEINV.state.muted === false));
// Esc 开菜单 + 快捷键说明 + 减弱动效开关
await pc.keyboard.press("Escape"); await pc.waitForTimeout(350);
ok("键盘 Esc 打开菜单", await pc.isVisible("#menuPanel"));
await settle(pc); await shot(pc, "dual-1920-menu.png");
ok("菜单含快捷键说明", (await pc.textContent("#menuPanel")).includes("快进已读") &&
  (await pc.textContent("#menuPanel")).includes("手动存档"));
await pc.click("label:has(#reducedToggle)"); await pc.waitForTimeout(250);
ok("减弱动效开: body.reduced+粒子隐藏", await pc.evaluate(() =>
  document.body.classList.contains("reduced") &&
  getComputedStyle(document.getElementById("particles")).display === "none"));
await pc.keyboard.press("Escape"); await pc.waitForTimeout(200);
await gotoNode(pc, "p08", 350);
ok("减弱动效下打字即时完成", await pc.evaluate(() => window.MEINV.state.typing === false));
await pc.keyboard.press("Escape"); await pc.waitForTimeout(300);
await pc.click("label:has(#reducedToggle)"); await pc.waitForTimeout(200);
await pc.keyboard.press("Escape"); await pc.waitForTimeout(200);
ok("减弱动效关恢复", await pc.evaluate(() => !document.body.classList.contains("reduced")));
// 快进已读: 重开后 F 应跳过已读 p01..p06 停在未读 p07
await pc.evaluate(() => window.MEINV.startGame(null)); await pc.waitForTimeout(500);
await pc.keyboard.press("KeyF"); await pc.waitForTimeout(2600);
ok("键盘 F 快进已读停在未读 p07", (await nodeId(pc)) === "p07" &&
  await pc.evaluate(() => window.MEINV.state.skipping === false), await nodeId(pc));
// 未读节点按 F 不启动
await pc.keyboard.press("KeyF"); await pc.waitForTimeout(300);
ok("未读节点 F 不快进+提示", await pc.evaluate(() => window.MEINV.state.skipping === false) &&
  (await pc.textContent("#toast")).includes("未读"));

await gotoNode(pc, "p08", 2100); await settle(pc);
await shot(pc, "dual-1920-dialogue.png");
L = await layout(pc);
ok("1920 背景 cover", L.bgFit === "cover");
ok("1920 立绘卡圆角", !!L.cardRadius && parseFloat(L.cardRadius) >= 24, L.cardRadius);
ok("1920 对话框宽屏排版(>=1000宽,居中)", L.dlg.w >= 1000 && Math.abs(L.dlg.x - (1920 - L.dlg.w) / 2) < 3, JSON.stringify(L.dlg));
ok("1920 无横向溢出", L.scrollW <= 1920, "" + L.scrollW);

// 选项 + 数字键选择
await gotoNode(pc, "p32", 400);
await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await pc.waitForTimeout(650);
await shot(pc, "dual-1920-choices.png");
await pc.keyboard.press("Digit2"); await pc.waitForTimeout(800);
ok("键盘 2 选选项推进", (await nodeId(pc)) !== "p32", await nodeId(pc));

// 双人同框 QTE + 全都要 CG 后三人同框
await gotoNode(pc, "w05", 400);
await pc.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
await pc.waitForTimeout(700);
await shot(pc, "dual-1920-double-qte.png");
const slots = await pc.evaluate(() => ["slotLeft", "slotRight"].map((id) => {
  const b = document.getElementById(id).getBoundingClientRect(); return { x: b.x, w: b.width }; }));
ok("1920 双人左右槽位拉开", slots[0].x + slots[0].w < 960 && slots[1].x > 960, JSON.stringify(slots));
await pc.mouse.move(960, 470); await pc.mouse.down(); await pc.waitForTimeout(2800); await pc.mouse.up();
await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await pc.click("#choices .choice-btn:nth-child(3)");
await pc.waitForSelector("#cgOverlay:not(.hidden)", { timeout: 5000 });
await pc.waitForTimeout(600);
await shot(pc, "dual-1920-cg.png");
if (await pc.isVisible("#cgOverlay")) await pc.click("#cgOverlay");
await pc.waitForTimeout(1600);
await shot(pc, "dual-1920-double-dialogue.png");

// 结算
await gotoNode(pc, "p56", 1300);
await pc.click("#dialogue"); await pc.waitForTimeout(400);
if (!(await pc.isVisible("#endingScreen"))) { await pc.click("#dialogue"); await pc.waitForTimeout(600); }
ok("1920 结算卡显示", await pc.isVisible("#endingScreen"));
await pc.waitForTimeout(700);
await shot(pc, "dual-1920-ending.png");
await pc.close();

/* ================= PC 1366x768 ================= */
const lap = await browser.newPage({ viewport: { width: 1366, height: 768 } });
watch(lap, "lap");
await lap.goto(BASE); await lap.waitForTimeout(1100);
await shot(lap, "dual-1366-title.png");
await lap.click("#btnStart"); await lap.waitForTimeout(400);
await gotoNode(lap, "p08", 2100); await settle(lap);
await shot(lap, "dual-1366-dialogue.png");
L = await layout(lap);
ok("1366 舞台全屏+对话框在屏内", L.stage.w === 1366 && L.dlg.bottom <= 768 && L.dlg.w >= 900, JSON.stringify(L.dlg));
ok("1366 无横向溢出", L.scrollW <= 1366, "" + L.scrollW);
await lap.close();

/* ================= 手机 390x844 ================= */
const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
watch(mob, "mob");
await mob.goto(BASE); await mob.waitForTimeout(1100);
await shot(mob, "dual-390-title.png");
const titleBtnH = await mob.evaluate(() => document.getElementById("btnStart").getBoundingClientRect().height);
ok("390 标题按钮>=44px", titleBtnH >= 44, "" + titleBtnH);
await mob.tap("#btnStart"); await mob.waitForTimeout(500);
await gotoNode(mob, "p08", 2100); await settle(mob);
await shot(mob, "dual-390-dialogue.png");
const hudBtns = await mob.evaluate(() => [...document.querySelectorAll(".hud-btn")]
  .map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
ok("390 HUD按钮触控>=44px", hudBtns.every((v) => v >= 44), JSON.stringify(hudBtns));
const dlgTools = await mob.evaluate(() => ["btnReplay", "btnSkip"]
  .map((id) => document.getElementById(id).getBoundingClientRect().height));
ok("390 配音/快进按钮>=44px", dlgTools.every((v) => v >= 44), JSON.stringify(dlgTools));
// 选项与对话同屏
await gotoNode(mob, "p32", 400);
await mob.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await mob.waitForTimeout(650);
await shot(mob, "dual-390-choices.png");
const sameScreen = await mob.evaluate(() => {
  const c = document.getElementById("choices").getBoundingClientRect();
  const d = document.getElementById("dialogue").getBoundingClientRect();
  const btns = [...document.querySelectorAll(".choice-btn")].map((b) => b.getBoundingClientRect().height);
  return { cTop: c.top, cBottom: c.bottom, dTop: d.top, dBottom: d.bottom, btns, vh: innerHeight };
});
ok("390 对话+选项同屏不重叠", sameScreen.cTop >= 0 && sameScreen.cBottom <= sameScreen.dTop + 2 &&
  sameScreen.dBottom <= sameScreen.vh, JSON.stringify(sameScreen));
ok("390 选项按钮>=44px", sameScreen.btns.every((v) => v >= 44), JSON.stringify(sameScreen.btns));
await mob.tap("#choices .choice-btn:first-child"); await mob.waitForTimeout(800);
ok("390 触控选择推进 a01", (await nodeId(mob)) === "a01", await nodeId(mob));
await mob.close();

/* ================= 手机 360x800 ================= */
const mob2 = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
watch(mob2, "mob2");
await mob2.goto(BASE); await mob2.waitForTimeout(1000);
await mob2.tap("#btnStart"); await mob2.waitForTimeout(400);
await gotoNode(mob2, "z06", 400);
await mob2.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await mob2.waitForTimeout(650);
await shot(mob2, "dual-360-choices.png");
L = await layout(mob2);
ok("360 无横向溢出+对话框在屏内", L.scrollW <= 360 && L.dlg.right <= 360 && L.dlg.bottom <= 800, JSON.stringify(L));
const hudFit = await mob2.evaluate(() => {
  const b = document.getElementById("hudBar").getBoundingClientRect();
  return { right: b.right, w: b.width };
});
ok("360 HUD不溢出", hudFit.right <= 360, JSON.stringify(hudFit));
await gotoNode(mob2, "x02", 1900);
await shot(mob2, "dual-360-dialogue.png");
await mob2.close();

/* ================= 横屏手机 844x390 ================= */
const land = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
watch(land, "land");
await land.goto(BASE); await land.waitForTimeout(1100);
await shot(land, "dual-844x390-title.png");
ok("横屏手机标题开始按钮可见可点", await land.isVisible("#btnStart"));
await land.tap("#btnStart"); await land.waitForTimeout(500);
await gotoNode(land, "p08", 2000);
await shot(land, "dual-844x390-dialogue.png");
L = await layout(land);
ok("横屏手机对话框在屏内", L.dlg.bottom <= 390 && L.dlg.y >= 0, JSON.stringify(L.dlg));
await gotoNode(land, "p32", 400);
await land.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await land.waitForTimeout(650);
await shot(land, "dual-844x390-choices.png");
const landSame = await land.evaluate(() => {
  const c = document.getElementById("choices").getBoundingClientRect();
  const d = document.getElementById("dialogue").getBoundingClientRect();
  return { cTop: c.top, cBottom: c.bottom, dTop: d.top, dBottom: d.bottom };
});
ok("横屏手机对话+选项同屏", landSame.cTop >= 40 && landSame.cBottom <= landSame.dTop + 2 &&
  landSame.dBottom <= 390, JSON.stringify(landSame));
await land.close();

/* ================= prefers-reduced-motion ================= */
const rmCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
const rm = await rmCtx.newPage(); watch(rm, "rm");
await rm.goto(BASE); await rm.waitForTimeout(800);
ok("prefers-reduced-motion 默认减弱动效", await rm.evaluate(() => document.body.classList.contains("reduced")));
await rmCtx.close();

ok("无页面JS错误", errors.length === 0, errors.join(" | "));
await browser.close(); server.close();
console.log(`\nQA-DUAL ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
