#!/usr/bin/env node
/* 全本品控 QA: 数据穷举 + Playwright 全路径 + 双端截图 qa/full2-*.png
   借用 ~/workspace/yelaixiang 的 playwright-core。用法: node scripts/qa-full.mjs */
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

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const shot = async (page, name) => { await page.screenshot({ path: path.join(QA, name) }); console.log("  shot qa/" + name); };

/* ============ 数据层穷举 ============ */
const story = JSON.parse(fs.readFileSync(path.join(ROOT, "data/story.json"), "utf8"));
const N = story.nodes;
const ids = Object.keys(N);
const STARTS = ["p01", "c101", "c201", "c301", "c401", "c501", "c601"];
const chapOf = (i) => i.startsWith("c1") ? "第一章" : i.startsWith("c2") ? "第二章" : i.startsWith("c3") ? "第三章"
  : i.startsWith("c4") ? "第四章" : i.startsWith("c5") ? "第五章" : i.startsWith("c6") ? "终章" : "序章";
const reach = (from) => { const seen = new Set(), q = [...from];
  while (q.length) { const i = q.pop(); if (seen.has(i) || !N[i]) continue; seen.add(i);
    if (N[i].next && N[i].next !== "END") q.push(N[i].next);
    (N[i].choices || []).forEach((c) => q.push(c.next)); if (N[i].rescueChoice) q.push(N[i].rescueChoice.next); } return seen; };
const fromP01 = reach(["p01"]), fromStarts = reach(STARTS);
ok("数据 节点总数(动态)", ids.length > 0, "" + ids.length);
ok("数据 p01出发全可达", fromP01.size === ids.length, fromP01.size + "/" + ids.length);
ok("数据 章首出发全可达", fromStarts.size === ids.length, fromStarts.size + "/" + ids.length);
const endings = ids.filter((i) => N[i].ending).map((i) => N[i].ending.id).sort();
ok("数据 8结局齐", JSON.stringify(endings) === JSON.stringify(["all","gu","jiang","lin","shen","su","tang","xu"]), endings.join(","));
ok("数据 结局节点next=END", ids.filter((i) => N[i].ending).every((i) => N[i].next === "END"));
const counts = {};
for (const i of ids) { const c = chapOf(i); counts[c] ??= { n: 0, ch: 0, qte: 0 };
  counts[c].n++; if (N[i].choices) counts[c].ch++; if (N[i].qte) counts[c].qte++; }
console.log("  章节计数", JSON.stringify(counts));
ok("数据 章节节点(动态)", ["序章","第一章","第二章","第三章","第四章","第五章","终章"].every((c) => counts[c] && counts[c].n > 0), JSON.stringify(counts));
ok("数据 选择/QTE(动态,选择>=28)",
  ids.filter((i) => N[i].choices).length >= 28 && ids.filter((i) => N[i].qte).length > 0,
  `choices=${ids.filter((i) => N[i].choices).length} qte=${ids.filter((i) => N[i].qte).length}`);
const qteKinds = {}; ids.forEach((i) => { if (N[i].qte) qteKinds[N[i].qte.kind] = (qteKinds[N[i].qte.kind] || 0) + 1; });
console.log("  QTE类型", JSON.stringify(qteKinds));
ok("数据 链接无断裂", ids.every((i) => (!N[i].next || N[i].next === "END" || N[N[i].next]) &&
  (N[i].choices || []).every((c) => N[c.next]) && (!N[i].rescueChoice || N[N[i].rescueChoice.next])));
ok("数据 成人配音齐(动态)", ids.every((i) => fs.existsSync(path.join(ROOT, "assets/voice", i + ".mp3"))));
const clean = ids.filter((i) => N[i].tx_clean);
ok("数据 清水台词+配音齐(动态)", clean.length > 0 &&
  clean.every((i) => fs.existsSync(path.join(ROOT, "assets/voice", i + "_clean.mp3"))), "" + clean.length);
ok("数据 背景图齐", [...new Set(ids.map((i) => N[i].bg).filter(Boolean))]
  .every((b) => fs.existsSync(path.join(ROOT, "assets/bg", b + ".jpg"))));
ok("数据 结局CG8+双人CG2齐", ["shen","lin","jiang","su","gu","tang","xu","all"]
  .every((e) => fs.existsSync(path.join(ROOT, "assets/cg", "ending_" + e + ".jpg"))) &&
  fs.existsSync(path.join(ROOT, "assets/cg/double_onsen.jpg")) &&
  fs.existsSync(path.join(ROOT, "assets/cg/double_shen_gu.jpg")));
const whoSet = [...new Set(ids.map((i) => N[i].who).filter((w) => w && w !== "none"))];
const noBase = whoSet.filter((w) => !fs.existsSync(path.join(ROOT, "assets/char", w + ".jpg")));
console.log("  无基础立绘 who:", noBase.join(",") || "无");
ok("数据 角色基础立绘齐(系统除外需引擎处理)", noBase.every((w) => w === "sys"), noBase.join(","));

/* ============ 浏览器实测 ============ */
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(p, (err, data) => { if (err) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" }); res.end(data); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const watch = (page, tag) => { page.on("pageerror", (e) => errors.push(tag + " pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(tag + " console: " + m.text()); }); };
const nodeId = (page) => page.evaluate(() => window.MEINV.state.nodeId);
const gotoNode = async (page, id, wait = 900) => { await page.evaluate((i) => window.MEINV.goto(i), id); await page.waitForTimeout(wait); };
const settle = async (page) => { await page.waitForFunction(() =>
    document.getElementById("chapterToast").classList.contains("hidden"), null, { timeout: 4000 }).catch(() => {});
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll(".char-slot.show .char-card")];
    return cards.every((c) => parseFloat(getComputedStyle(c).opacity) > 0.98) &&
      !window.MEINV.state.typing; }, null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(300); };
const slotImg = (page, slot) => page.evaluate((s) => {
  const img = document.querySelector("#" + s + " img"); const ph = document.querySelector("#" + s + " .char-placeholder");
  return { src: img ? img.getAttribute("src") : null, alt: img ? img.alt : null, placeholder: !!ph }; }, slot);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

/* ---------- PC 1920 ---------- */
const pc = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
watch(pc, "pc");
await pc.goto(BASE); await pc.waitForTimeout(1200);
await pc.evaluate(() => { localStorage.clear(); }); await pc.reload(); await pc.waitForTimeout(1200);
ok("PC 标题屏", await pc.isVisible("#titleScreen") && (await pc.textContent("#titleScreen h1")).includes("我越拒绝"));
await shot(pc, "full2-pc-title.png");

// 图鉴打开（未解锁）
await pc.click("#btnTitleGallery"); await pc.waitForTimeout(600);
ok("PC 图鉴打开8卡未解锁", await pc.isVisible("#galleryScreen") &&
  (await pc.locator(".gallery-card").count()) === 8 &&
  (await pc.textContent("#galleryCount")).includes("0 / 8"));
await pc.click("#btnGalleryClose"); await pc.waitForTimeout(300);

// 章节选择逐章进入首节点
for (let idx = 0; idx < STARTS.length; idx++) {
  if (idx === 0) { await pc.click("#btnTitleChapters"); }
  else { await pc.click("#btnMenu"); await pc.waitForTimeout(250); await pc.click("#btnMenuChapters"); }
  await pc.waitForTimeout(450);
  if (idx === 0) ok("PC 章节选择7章无待开放", (await pc.locator(".chapter-row").count()) === 7 &&
    !(await pc.textContent("#chapterList")).includes("待开放"));
  await pc.locator(".chapter-row").nth(idx).click(); await pc.waitForTimeout(700);
  ok(`PC 章节选择进${STARTS[idx]}`, (await nodeId(pc)) === STARTS[idx], await nodeId(pc));
}

// 截图节点（对人对服装对背景断言 src）
const pcShots = [
  ["c110", "full2-pc-ch1-blinddate.png", "slotCenter", "zhang.jpg", "restaurant"],
  ["c223", "full2-pc-auction-dress.png", "slotCenter", "shen_dress.jpg", "auction"],
  ["c331", "full2-pc-bar.png", "slotCenter", "jiang_bar.jpg", "bar"],
  ["c416", "full2-pc-beach-swim.png", "slotCenter", "shen_swim.jpg", "beach"],
  ["c537", "full2-pc-banquet.png", "slotCenter", "tang_dress.jpg", "banquet"],
  ["c611", "full2-pc-wedding.png", "slotCenter", "shen_wedding.jpg", "wedding"],
];
for (const [id, name, slot, srcPart, bg] of pcShots) {
  await gotoNode(pc, id, 400); await settle(pc);
  const bgSrc = await pc.evaluate(() => [...document.querySelectorAll("#bgLayer img.loaded")].map((i) => i.getAttribute("src")).join(","));
  ok(`PC ${id} 背景=${bg}`, bgSrc.includes(bg + ".jpg"), bgSrc);
  if (slot) { const s = await slotImg(pc, slot);
    ok(`PC ${id} 立绘=${srcPart}无占位`, !!s.src && s.src.includes(srcPart) && !s.placeholder, JSON.stringify(s)); }
  ok(`PC ${id} 无横向溢出`, await overflow(pc));
  await shot(pc, name);
}
// 酒吧姜星遥 bar 装 / 婚礼求婚 c656 八选项
await gotoNode(pc, "c331", 400); await settle(pc);
console.log("  c331 slot", JSON.stringify(await slotImg(pc, "slotCenter")), await pc.textContent("#dialogueText"));
await gotoNode(pc, "c656", 400);
await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 6000 }); await pc.waitForTimeout(700);
ok("PC 终章8选项", (await pc.locator("#choices .choice-btn").count()) === 8);
const chBox = await pc.evaluate(() => { const r = document.getElementById("choices").getBoundingClientRect();
  const d = document.getElementById("dialogue").getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, dlgTop: d.top }; });
ok("PC 8选项全在屏内不压对话框", chBox.top >= 0 && chBox.bottom <= chBox.dlgTop + 2, JSON.stringify(chBox));
await shot(pc, "full2-pc-wedding-choice8.png");

// 键盘 8 = 全都要 -> c6106 ... 走到全员结局 c6112 -> END 结算
await pc.keyboard.press("Digit8"); await pc.waitForTimeout(800);
ok("PC 键盘8选全都要到c6106", (await nodeId(pc)) === "c6106", await nodeId(pc));
for (let i = 0; i < 12 && !(await pc.isVisible("#endingScreen")); i++) {
  await pc.waitForTimeout(650); await pc.click("#dialogue"); await pc.waitForTimeout(350);
  if (await pc.evaluate(() => window.MEINV.state.typing)) { await pc.click("#dialogue"); await pc.waitForTimeout(350); }
}
ok("PC 全员结局结算屏", await pc.isVisible("#endingScreen") &&
  (await pc.textContent("#endingTitle")).includes("全员结局"), await pc.textContent("#endingTitle"));
await pc.waitForTimeout(900); await settle(pc).catch(() => {});
await shot(pc, "full2-pc-ending-all.png");
ok("PC 全员结局CG已加载非占位", await pc.evaluate(() => {
  const img = document.getElementById("endingCg");
  return !img.classList.contains("hidden") && img.src.includes("ending_all") && img.naturalWidth > 0; }));
ok("PC 图鉴解锁all", await pc.evaluate(() => JSON.parse(localStorage.getItem("meinv.gallery") || "[]").includes("all")));
await pc.click("#btnEndingGallery"); await pc.waitForTimeout(900);
ok("PC 结算进图鉴见全员解锁", (await pc.textContent("#galleryCount")).includes("1 / 8") &&
  (await pc.textContent("#galleryGrid")).includes("全员结局"));
await shot(pc, "full2-pc-gallery.png");
await pc.click("#btnGalleryClose"); await pc.waitForTimeout(300);

// 单人结局：键盘1 选沈清晏
await pc.click("#btnEndingChapters"); await pc.waitForTimeout(450);
await pc.locator(".chapter-row").nth(6).click(); await pc.waitForTimeout(600);
await gotoNode(pc, "c656", 400);
await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 6000 }); await pc.waitForTimeout(500);
await pc.keyboard.press("Digit1"); await pc.waitForTimeout(800);
ok("PC 键盘1选沈清晏到c657", (await nodeId(pc)) === "c657", await nodeId(pc));
for (let i = 0; i < 14 && !(await pc.isVisible("#endingScreen")); i++) {
  await pc.waitForTimeout(650); await pc.click("#dialogue"); await pc.waitForTimeout(350);
  if (await pc.evaluate(() => window.MEINV.state.typing)) { await pc.click("#dialogue"); await pc.waitForTimeout(350); }
}
ok("PC 单人结局沈清晏结算", await pc.isVisible("#endingScreen") &&
  (await pc.textContent("#endingTitle")).includes("沈清晏"), await pc.textContent("#endingTitle"));
ok("PC 图鉴解锁shen共2", await pc.evaluate(() => {
  const g = JSON.parse(localStorage.getItem("meinv.gallery") || "[]");
  return g.includes("shen") && g.length === 2; }));

await pc.evaluate(() => window.MEINV.startChapter("c601")); await pc.waitForTimeout(700);
// 键盘 2-7 抽查（终章选项映射）
const keyMap = [["Digit2","c664"],["Digit3","c671"],["Digit4","c678"],["Digit5","c685"],["Digit6","c692"],["Digit7","c699"]];
for (const [key, target] of keyMap) {
  await gotoNode(pc, "c656", 350);
  await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 6000 }); await pc.waitForTimeout(350);
  await pc.keyboard.press(key); await pc.waitForTimeout(700);
  ok(`PC 键盘${key.slice(-1)}->${target}`, (await nodeId(pc)) === target, await nodeId(pc));
}

// 双人温泉 CG：c471 hold QTE 完成 -> 选全都要 -> CG
await gotoNode(pc, "c471", 400);
await pc.waitForSelector("#qteLayer:not(.hidden)", { timeout: 6000 }); await pc.waitForTimeout(500);
const dbl = { l: await slotImg(pc, "slotLeft"), r: await slotImg(pc, "slotRight") };
ok("PC 温泉双人左右立绘林/姜泳装", !!dbl.l.src && dbl.l.src.includes("lin_swim") && !!dbl.r.src && dbl.r.src.includes("jiang_swim"),
  JSON.stringify(dbl));
await shot(pc, "full2-pc-onsen-double-qte.png");
await pc.mouse.move(960, 470); await pc.mouse.down(); await pc.waitForTimeout(2900); await pc.mouse.up();
await pc.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 6000 }); await pc.waitForTimeout(400);
ok("PC 温泉hold QTE完成出三选项", (await pc.locator("#choices .choice-btn").count()) === 3);
await pc.locator("#choices .choice-btn").nth(2).click();
await pc.waitForSelector("#cgOverlay:not(.hidden)", { timeout: 6000 }); await pc.waitForTimeout(900);
ok("PC 双人温泉CG图加载", await pc.evaluate(() => {
  const img = document.getElementById("cgImg");
  return !img.classList.contains("hidden") && img.src.includes("double_onsen") && img.naturalWidth > 0; }));
await shot(pc, "full2-pc-onsen-cg.png");
if (await pc.isVisible("#cgOverlay")) await pc.click("#cgOverlay");
await pc.waitForTimeout(700);
ok("PC CG关闭到c476", (await nodeId(pc)) === "c476", await nodeId(pc));

await gotoNode(pc, "c602", 400); await settle(pc);
ok("PC 系统节点无占位卡", await pc.evaluate(() => !document.querySelector(".char-placeholder")));
// QTE 超时（零惩罚推进）：tap 节点等满8s
const qteTimeoutNode = ids.find((i) => N[i].qte && N[i].qte.kind === "tap" && i.startsWith("c1"));
await gotoNode(pc, qteTimeoutNode, 400);
await pc.waitForSelector("#qteLayer:not(.hidden)", { timeout: 6000 });
const t0 = Date.now();
await pc.waitForFunction((from) => window.MEINV.state.nodeId !== from, qteTimeoutNode, { timeout: 14000 });
ok(`PC QTE超时零惩罚推进(${qteTimeoutNode})`, (await nodeId(pc)) === N[qteTimeoutNode].next,
  `${await nodeId(pc)} after ${Date.now() - t0}ms toast=${await pc.textContent("#toast")}`);

// 成人/清水切换台词（找 tx_clean 节点）
const cleanNode = clean.find((i) => N[i].tx !== N[i].tx_clean);
await gotoNode(pc, cleanNode, 400); await settle(pc);
const adultTx = await pc.textContent("#dialogueText");
await pc.click("#btnMenu"); await pc.waitForTimeout(250);
await pc.click("label:has(#adultToggleMenu)"); await pc.waitForTimeout(400);
const cleanTx = await pc.textContent("#dialogueText");
ok("PC 成人->清水台词切换", adultTx === N[cleanNode].tx && cleanTx === N[cleanNode].tx_clean,
  `${cleanNode} adult=${adultTx.slice(0,24)} clean=${cleanTx.slice(0,24)}`);
await pc.click("label:has(#adultToggleMenu)"); await pc.waitForTimeout(400);
ok("PC 清水->成人台词恢复", (await pc.textContent("#dialogueText")) === N[cleanNode].tx);
await pc.click("#menuPanel .panel-close"); await pc.waitForTimeout(250);

// 快进已读：走 p01-p04 标已读，重开 F 快进停未读
await pc.evaluate(() => window.MEINV.startChapter("p01")); await pc.waitForTimeout(600);
for (let i = 0; i < 3; i++) { await pc.waitForTimeout(900); await pc.keyboard.press("Space"); await pc.waitForTimeout(250); }
await pc.evaluate(() => window.MEINV.startChapter("p01")); await pc.waitForTimeout(600);
await pc.keyboard.press("KeyF"); await pc.waitForTimeout(2200);
ok("PC 快进已读停在未读", await pc.evaluate(() => !window.MEINV.state.skipping) &&
  ["p04","p05"].includes(await nodeId(pc)), await nodeId(pc));

// 连点不串句：快速连点 dialogue，节点单调推进且台词与节点一致
await pc.evaluate(() => window.MEINV.startChapter("c101")); await pc.waitForTimeout(700);
const seq = [];
for (let i = 0; i < 14; i++) { await pc.click("#dialogue", { timeout: 2000 }).catch(() => {});
  await pc.waitForTimeout(90); seq.push(await nodeId(pc)); }
await pc.waitForTimeout(1200);
const finalId = await nodeId(pc);
const finalTx = await pc.textContent("#dialogueText");
ok("PC 连点不串句(终台词=节点台词)", finalTx === N[finalId].tx || finalTx === (N[finalId].tx_clean || ""),
  `${finalId} seq=${seq.join(">")}`);

// 存档恢复
await gotoNode(pc, "c350", 500); await pc.waitForTimeout(400);
await pc.keyboard.press("KeyS"); await pc.waitForTimeout(300);
await pc.reload(); await pc.waitForTimeout(1000);
ok("PC 刷新后继续按钮", await pc.isVisible("#btnContinue"));
await pc.click("#btnContinue"); await pc.waitForTimeout(800);
ok("PC 存档恢复c350", (await nodeId(pc)) === "c350", await nodeId(pc));

// 旧序章 finished 存档 -> 结算 -> 下一章 c101
await pc.close();
// 旧存档须在页面加载前就存在(真实场景), 用新context+initScript注入, 避免beforeunload覆盖
const oldCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await oldCtx.addInitScript(() => { if (!localStorage.getItem("meinv.save.main"))
  localStorage.setItem("meinv.save.main", JSON.stringify({
    nodeId: "p56", finished: true, adult: true, muted: false, stats: { favor: 9999 }, backlog: [], read: [] })); });
const oldPage = await oldCtx.newPage(); watch(oldPage, "old");
await oldPage.goto(BASE); await oldPage.waitForTimeout(1000);
ok("PC 旧finished存档继续按钮", await oldPage.isVisible("#btnContinue"));
await oldPage.click("#btnContinue"); await oldPage.waitForTimeout(800);
ok("PC 旧finished存档进结算屏", await oldPage.isVisible("#endingScreen"));
ok("PC 旧存档下一章按钮可见", await oldPage.isVisible("#btnNextChapter"));
await oldPage.click("#btnNextChapter"); await oldPage.waitForTimeout(800);
ok("PC 旧存档下一章到c101", (await nodeId(oldPage)) === "c101", await nodeId(oldPage));
await oldCtx.close();

/* ---------- 手机 390 ---------- */
const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
watch(mob, "mob");
await mob.goto(BASE); await mob.waitForTimeout(1200);
await mob.evaluate(() => localStorage.clear()); await mob.reload(); await mob.waitForTimeout(1200);
ok("手机 标题屏", await mob.isVisible("#titleScreen"));
await shot(mob, "full2-mob-title.png");
await mob.tap("#btnTitleChapters"); await mob.waitForTimeout(600);
ok("手机 章节选择7章", await mob.isVisible("#chapterScreen") && (await mob.locator(".chapter-row").count()) === 7);
await shot(mob, "full2-mob-chapters.png");
await mob.locator(".chapter-row").nth(1).tap(); await mob.waitForTimeout(800);
ok("手机 章节选择进c101", (await nodeId(mob)) === "c101", await nodeId(mob));
await gotoNode(mob, "c110", 400); await settle(mob);
await shot(mob, "full2-mob-blinddate.png");
ok("手机 相亲章无溢出", await overflow(mob));
ok("手机 HUD菜单按钮在屏内", await mob.evaluate(() =>
  document.getElementById("btnMenu").getBoundingClientRect().right <= innerWidth));
await gotoNode(mob, "c416", 400); await settle(mob);
const mobSwim = await slotImg(mob, "slotCenter");
ok("手机 泳装立绘shen_swim无占位", !!mobSwim.src && mobSwim.src.includes("shen_swim") && !mobSwim.placeholder,
  JSON.stringify(mobSwim));
await shot(mob, "full2-mob-swim.png");
// 终章8选项手机同屏
await gotoNode(mob, "c656", 400);
await mob.waitForSelector("#choices:not(.hidden) .choice-btn", { timeout: 6000 }); await mob.waitForTimeout(700);
const mobCh = await mob.evaluate(() => { const btns = [...document.querySelectorAll(".choice-btn")];
  const r = document.getElementById("choices").getBoundingClientRect();
  const d = document.getElementById("dialogue").getBoundingClientRect();
  return { n: btns.length, top: r.top, bottom: r.bottom, dlgTop: d.top,
    minH: Math.min(...btns.map((b) => b.getBoundingClientRect().height)) }; });
ok("手机 8选项全在屏内不压对话框", mobCh.n === 8 && mobCh.top >= 0 && mobCh.bottom <= mobCh.dlgTop + 2,
  JSON.stringify(mobCh));
await shot(mob, "full2-mob-choice8.png");
// 图鉴 + 结算（全都要）
await mob.tap("#choices .choice-btn:nth-child(8)"); await mob.waitForTimeout(800);
ok("手机 点全都要到c6106", (await nodeId(mob)) === "c6106", await nodeId(mob));
for (let i = 0; i < 12 && !(await mob.isVisible("#endingScreen")); i++) {
  await mob.waitForTimeout(650); await mob.tap("#dialogue"); await mob.waitForTimeout(350);
  if (await mob.evaluate(() => window.MEINV.state.typing)) { await mob.tap("#dialogue"); await mob.waitForTimeout(350); }
}
ok("手机 全员结局结算", await mob.isVisible("#endingScreen") &&
  (await mob.textContent("#endingTitle")).includes("全员结局"));
await mob.waitForTimeout(900);
await shot(mob, "full2-mob-ending-all.png");
await mob.tap("#btnEndingGallery"); await mob.waitForTimeout(900);
ok("手机 图鉴解锁1/8", (await mob.textContent("#galleryCount")).includes("1 / 8"));
await shot(mob, "full2-mob-gallery.png");
ok("手机 无横向溢出(图鉴)", await overflow(mob));
await mob.close();

ok("无页面JS错误", errors.length === 0, errors.join(" | "));
await browser.close(); server.close();
console.log(`\nQA-FULL ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
