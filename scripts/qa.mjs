#!/usr/bin/env node
/* Playwright QA: 标题/推进/选择/三种QTE/双人CG/许曼柔挖墙角/存档恢复/结算 + 390与桌面截图。
   借用 ~/workspace/yelaixiang 的 playwright-core。用法: node scripts/qa.mjs */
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
const nodeId = () => page.evaluate(() => window.MEINV.state.nodeId);
const gotoNode = async (id) => { await page.evaluate((i) => window.MEINV.goto(i), id); await page.waitForTimeout(150); };

await page.goto(BASE);
await page.waitForTimeout(600);
ok("标题屏标题", (await page.textContent("#titleScreen h1")).includes("我越拒绝"));
ok("年龄标注含许曼柔32/24-32", /许曼柔32/.test(await page.textContent(".age-note")) && /24–32/.test(await page.textContent(".age-note")));
ok("成人开关默认开", await page.isChecked("#adultToggle"));
await shot(page, "01-title-390.png");

await page.click("#btnStart");
await page.waitForTimeout(150);
ok("开始进入p01", (await nodeId()) === "p01");
// 打字中点按先补全（不推进），再点按推进（同步派发避免时序抖动）
const typeCheck = await page.evaluate(() => {
  window.MEINV.goto("p26");
  const wasTyping = window.MEINV.state.typing;
  document.getElementById("dialogue").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  return { wasTyping, node: window.MEINV.state.nodeId, text: document.getElementById("dialogueText").textContent };
});
ok("打字中点按补全不推进", typeCheck.wasTyping && typeCheck.node === "p26" && typeCheck.text.includes("魅力溢出系统启动"), JSON.stringify(typeCheck));
await page.evaluate(() => window.MEINV.goto("p01")); await page.waitForTimeout(700);
await page.click("#dialogue"); await page.waitForTimeout(300);
ok("点按推进到p02", (await nodeId()) === "p02", await nodeId());
await page.evaluate(() => window.MEINV.goto("p08")); await page.waitForTimeout(900);
await shot(page, "02-dialogue-390.png");

// 清水版：关成人开关后 q01 用 tx_clean
await page.click("#btnMenu"); await page.click("label:has(#adultToggleMenu)"); await page.click("#menuPanel .panel-close"); await page.waitForTimeout(200);
await gotoNode("q01"); await page.waitForTimeout(900);
ok("清水版台词", (await page.textContent("#dialogueText")).includes("坐这里就好"));
await page.click("#btnMenu"); await page.click("label:has(#adultToggleMenu)"); await page.click("#menuPanel .panel-close"); await page.waitForTimeout(200);
ok("成人版台词恢复", (await page.textContent("#dialogueText")).includes("从背后抱住我"));

// 选择
await gotoNode("p32");
await page.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
await shot(page, "03-choices-390.png");
await page.click("#choices .choice-btn:first-child"); await page.waitForTimeout(400);
ok("选择推进a01", (await nodeId()) === "a01", await nodeId());

// QTE swipe q02
await gotoNode("q02");
await page.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
await shot(page, "04-qte-swipe-390.png");
for (let i = 0; i < 6; i++) {
  if (!(await page.isVisible("#qteLayer"))) break;
  await page.mouse.move(60, 420); await page.mouse.down();
  await page.mouse.move(330, 420, { steps: 12 }); await page.mouse.up();
}
await page.waitForTimeout(1100);
ok("swipe QTE推进q03", (await nodeId()) === "q03", await nodeId());

// QTE tap q05
await gotoNode("q05");
await page.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
for (let i = 0; i < 16; i++) { if (!(await page.isVisible("#qteLayer"))) break; await page.mouse.click(195, 400); await page.waitForTimeout(60); }
await page.waitForTimeout(1100);
ok("tap QTE推进q06", (await nodeId()) === "q06", await nodeId());

// QTE hold q08
await gotoNode("q08");
await page.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
await page.mouse.move(195, 400); await page.mouse.down();
await page.waitForTimeout(2800); await page.mouse.up();
await page.waitForTimeout(1100);
ok("hold QTE推进q09(无穿透跳过)", (await nodeId()) === "q09", await nodeId());

// 许曼柔 + 挖墙角
await gotoNode("x02"); await page.waitForTimeout(800);
await shot(page, "05-xu-390.png");
ok("许曼柔立绘槽显示", (await page.innerHTML("#slotCenter")).includes("许曼柔"));
await gotoNode("x06");
await page.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
ok("挖墙角HUD 20%", (await page.textContent("#hudWall")) === "20%", await page.textContent("#hudWall"));
for (let i = 0; i < 16; i++) { if (!(await page.isVisible("#qteLayer"))) break; await page.mouse.click(195, 400); await page.waitForTimeout(60); }
await page.waitForTimeout(1100);
ok("许曼柔tap QTE推进x07", (await nodeId()) === "x07", await nodeId());

// 双人同框 + 全都要 CG
await gotoNode("w05");
await page.waitForSelector("#qteLayer:not(.hidden)", { timeout: 5000 });
await shot(page, "06-double-qte-390.png");
ok("双人左右同框", (await page.innerHTML("#slotLeft")).includes("沈清晏") && (await page.innerHTML("#slotRight")).includes("顾令仪"));
await page.mouse.move(195, 400); await page.mouse.down();
await page.waitForTimeout(2800); await page.mouse.up();
await page.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
ok("双人QTE后出三选项", (await page.locator("#choices .choice-btn").count()) === 3);
await page.click("#choices .choice-btn:nth-child(3)");
await page.waitForSelector("#cgOverlay:not(.hidden)", { timeout: 5000 });
await page.waitForTimeout(500);
await shot(page, "07-double-cg-390.png");
ok("全都要触发双人CG", (await page.textContent("#cgCaption")).includes("冰山双姝"));
if (await page.isVisible("#cgOverlay")) await page.click("#cgOverlay");
await page.waitForTimeout(800);
ok("CG跳过/自动关闭到w10台词", (await nodeId()) === "w10" && (await page.textContent("#dialogueText")).length > 0);

// 验孕棒乌龙三选一 z06
await gotoNode("z06");
await page.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 5000 });
ok("验孕棒三选一", (await page.locator("#choices .choice-btn").count()) === 3);
await shot(page, "06b-pregnancy-choice-390.png");
await page.click("#choices .choice-btn:first-child"); await page.waitForTimeout(400);
ok("验孕棒选择推进z07", (await nodeId()) === "z07", await nodeId());

// 存档恢复（关成人开关后刷新）
await gotoNode("p20"); await page.waitForTimeout(500);
const favorBefore = await page.evaluate(() => window.MEINV.state.stats.favor);
await page.click("#btnMenu"); await page.click("label:has(#adultToggleMenu)"); await page.click("#menuPanel .panel-close"); await page.waitForTimeout(300);
await page.reload(); await page.waitForTimeout(700);
ok("刷新后继续按钮可见", await page.isVisible("#btnContinue"));
await page.click("#btnContinue"); await page.waitForTimeout(700);
ok("存档恢复节点p20", (await nodeId()) === "p20", await nodeId());
ok("存档恢复数值", (await page.evaluate(() => window.MEINV.state.stats.favor)) === favorBefore);
ok("存档恢复成人开关=关", !(await page.isChecked("#adultToggle")));
await shot(page, "08-restored-390.png");

// 结算
await page.evaluate(() => { window.MEINV.state.adult = true; window.MEINV.goto("p56"); });
await page.waitForTimeout(1200);
await page.click("#dialogue"); await page.waitForTimeout(300);
if (!(await page.isVisible("#endingScreen"))) { await page.click("#dialogue"); await page.waitForTimeout(700); }
ok("结算卡显示", await page.isVisible("#endingScreen"));
const ending = await page.textContent("#endingScreen");
ok("结算含挖墙角/预告/夯爆了", ending.includes("挖墙角进度") && ending.includes("六人求婚") && ending.includes("夯爆了"));
await shot(page, "09-ending-390.png");
await page.click("#btnAgain"); await page.waitForTimeout(500);
ok("再玩一次回p01", (await nodeId()) === "p01");

// 桌面
const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
desk.on("pageerror", (e) => errors.push("desk pageerror: " + e.message));
await desk.goto(BASE); await desk.waitForTimeout(600);
await shot(desk, "10-title-desktop.png");
await desk.click("#btnStart"); await desk.waitForTimeout(400);
await desk.evaluate(() => window.MEINV.goto("q14")); await desk.waitForTimeout(1000);
await shot(desk, "11-dialogue-desktop.png");
ok("桌面舞台居中", await desk.evaluate(() => { const r = document.getElementById("stage").getBoundingClientRect(); return Math.abs(r.left - (1280 - r.width) / 2) < 2; }));

ok("无页面JS错误", errors.length === 0, errors.join(" | "));
await browser.close(); server.close();
console.log(`\nQA ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
