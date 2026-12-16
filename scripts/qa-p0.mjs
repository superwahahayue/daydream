#!/usr/bin/env node
/* P0 整改验收：选择点全遍历（动态读 story，不写死数量）+ 首页重做 + 全局点击反馈
   PC 1920x1080 + 手机 390x844；资产模拟 CDN 延迟（voice 400ms / 图片 250ms）
   截图 qa/p0-pc-title.png / p0-mobile-title.png / p0-pc-choice.png / p0-mobile-choice.png
   用法: node scripts/qa-p0.mjs */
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
    res.writeHead(200, { "Content-Type": MIME[path.extname(rel)] || "application/octet-stream", "Accept-Ranges": "bytes" });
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
async function cdnDelay(page) {
  await page.route("**/assets/**", async (route) => {
    const url = route.request().url();
    const delay = url.includes("/voice/") ? 400 : 250;
    await new Promise((r) => setTimeout(r, delay));
    route.continue().catch(() => {});
  });
}
const shot = async (page, name) => { await page.screenshot({ path: path.join(QA, name) }); console.log("  shot qa/" + name); };

async function runViewport(tag, viewport, isMobile) {
  const page = await browser.newPage({ viewport, hasTouch: isMobile, isMobile });
  watch(page, tag);
  await cdnDelay(page);
  await page.goto(BASE);
  await page.waitForTimeout(2400); // 等海报(CDN延迟)+入场动画
  /* ---- 首页 ---- */
  const title = await page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null;
      const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    return {
      poster: document.querySelectorAll(".poster-collage img.loaded").length + "/" + document.querySelector("#titleContent h1").textContent,
      h1: r("#titleContent h1"), start: r("#btnStart"), chapters: r("#btnTitleChapters"),
      chips: document.querySelectorAll(".h-chip").length,
      adult: !!document.getElementById("adultBadge") && !document.getElementById("adultToggle"),
      vw: innerWidth, vh: innerHeight,
    };
  });
  ok(`${tag} 首页拼贴+新标题`, title.poster.startsWith("8/") && title.poster.includes("杰哥不要啊"), title.poster);
  ok(`${tag} 成人版固定标识(无清水开关)`, title.adult === true);
  ok(`${tag} 七女主+死党chips`, title.chips === 8, `chips=${title.chips}`);
  ok(`${tag} 标题/按钮不溢出`, [title.h1, title.start, title.chapters].every((b) => b && b.l >= -1 && b.r <= title.vw + 1 && b.t >= -1 && b.b <= title.vh + 1),
    JSON.stringify({ h1: title.h1, start: title.start }));
  ok(`${tag} 标题不压按钮`, title.h1.b <= title.start.t + 1);
  await shot(page, isMobile ? "p0-mobile-title.png" : "p0-pc-title.png");
  /* 首页按钮反馈：按下章节按钮时应有涟漪+爱心+音效计数 */
  const fx0 = await page.evaluate(() => ({ ...window.MEINV.fxStats }));
  const chBox = await page.locator("#btnTitleChapters").boundingBox();
  await page.mouse.move(chBox.x + chBox.width / 2, chBox.y + chBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(120);
  const rippleCount = await page.evaluate(() => document.querySelectorAll(".ripple").length);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const fx1 = await page.evaluate(() => ({ ...window.MEINV.fxStats }));
  ok(`${tag} 按钮点击反馈(涟漪/爱心/音效)`, rippleCount > 0 && fx1.hearts > fx0.hearts && fx1.sfx > fx0.sfx,
    `ripple=${rippleCount} hearts ${fx0.hearts}->${fx1.hearts} sfx ${fx0.sfx}->${fx1.sfx}`);
  ok(`${tag} 章节屏打开`, await page.evaluate(() => !document.getElementById("chapterScreen").classList.contains("hidden")));
  await page.click("#btnChapterClose");
  await page.waitForTimeout(350);
  /* ---- 开始游戏 + 对话推进/立绘点击反馈 ---- */
  await page.click("#btnStart");
  await page.waitForTimeout(900);
  // 章节介绍卡出现则点继续
  if (await page.evaluate(() => window.MEINV.state.introOpen)) {
    ok(`${tag} 章节介绍卡出现`, true);
    await page.click("#btnIntroGo");
    await page.waitForTimeout(600);
  }
  const fx2 = await page.evaluate(() => ({ ...window.MEINV.fxStats, node: window.MEINV.state.nodeId }));
  // 点立绘区域（画面中部偏上）推进
  await page.mouse.click(viewport.width / 2, viewport.height * 0.34);
  await page.waitForTimeout(600);
  const fx3 = await page.evaluate(() => ({ ...window.MEINV.fxStats, node: window.MEINV.state.nodeId }));
  ok(`${tag} 立绘/舞台点击反馈+推进`, fx3.hearts > fx2.hearts && (fx3.charTaps > fx2.charTaps || fx3.advances > fx2.advances),
    `node ${fx2.node}->${fx3.node} charTaps ${fx2.charTaps}->${fx3.charTaps} hearts ${fx2.hearts}->${fx3.hearts}`);
  /* ---- 全部选择点动态遍历 ---- */
  const choiceNodes = await page.evaluate(() =>
    Object.entries(window.STORY.nodes)
      .filter(([, n]) => n.choices && n.choices.length)
      .map(([id, n]) => ({ id, qte: !!n.qte, nexts: n.choices.map((c) => c.next), labels: n.choices.map((c) => c.label) })));
  console.log(`  ${tag} 动态发现选择点 ${choiceNodes.length} 个`);
  let traversed = 0;
  for (let i = 0; i < choiceNodes.length; i++) {
    const cn = choiceNodes[i];
    await page.evaluate((id) => window.MEINV.goto(id), cn.id);
    // QTE/触摸 选择点：触摸模式点「摸好了，继续」，经典 QTE 点跳过（鼠标真实点击）
    await page.waitForFunction(() =>
      !document.getElementById("qteLayer").classList.contains("hidden") ||
      !document.getElementById("touchLayer").classList.contains("hidden") ||
      window.MEINV.state.choicesOpen, null, { timeout: 9000 }).catch(() => {});
    const mode = await page.evaluate(() => ({
      touch: !document.getElementById("touchLayer").classList.contains("hidden"),
      qte: !document.getElementById("qteLayer").classList.contains("hidden"),
    }));
    if (mode.touch || mode.qte) {
      const sel = mode.touch ? "#btnTouchDone" : "#btnQteSkip";
      const bb = await page.locator(sel).boundingBox();
      if (bb) await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    }
    const appeared = await page.waitForFunction(() => {
      const box = document.getElementById("choices");
      return !box.classList.contains("hidden") && box.querySelectorAll(".choice-btn").length > 0 &&
        window.MEINV.state.choicesOpen;
    }, null, { timeout: 6000 }).then(() => true).catch(() => false);
    if (!appeared) { ok(`${tag} 选择点 ${cn.id} 选项出现`, false); continue; }
    await page.waitForTimeout(650); // 等入场动画落定再量几何
    const geom = await page.evaluate(() => [...document.querySelectorAll("#choices .choice-btn")].map((b) => {
      const r = b.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { h: r.height, w: r.width, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), iw: innerWidth, ih: innerHeight, inView: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
        topIsBtn: el === b || b.contains(el), topCls: el ? (el.id || el.className) : null };
    }));
    // v9隐藏选项按累计计数过滤:以当前可见选项为准
    const visNexts = await page.evaluate((id) => window.MEINV.resolveChoices(window.STORY.nodes[id]).map((c) => c.next), cn.id);
    const geomOk = geom.length === visNexts.length && geom.every((g) => g.inView && g.topIsBtn && g.h >= 48);
    // 轮换点击不同选项，验证分支目标
    const pick = i % visNexts.length;
    const box = await page.locator("#choices .choice-btn").nth(pick).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const landed = await page.waitForFunction((exp) => window.MEINV.state.nodeId === exp, visNexts[pick], { timeout: 5000 })
      .then(() => true).catch(() => false);
    if (geomOk && landed) traversed++;
    else ok(`${tag} 选择点 ${cn.id} 可见可点推进`, false,
      `geom=${JSON.stringify(geom)} pick=${pick} expect=${visNexts[pick]} landed=${landed} node=${await page.evaluate(() => window.MEINV.state.nodeId)}`);
  }
  ok(`${tag} 全部选择点遍历 (${choiceNodes.length}个)`, traversed === choiceNodes.length, `${traversed}/${choiceNodes.length}`);
  /* ---- 选择截图：选项最多的节点（终章8选） ---- */
  const maxNode = choiceNodes.reduce((a, b) => (b.nexts.length > a.nexts.length ? b : a), choiceNodes[0]);
  await page.evaluate((id) => window.MEINV.goto(id), maxNode.id);
  await page.waitForFunction(() => window.MEINV.state.choicesOpen, null, { timeout: 6000 });
  await page.waitForTimeout(1100);
  await shot(page, isMobile ? "p0-mobile-choice.png" : "p0-pc-choice.png");
  /* 隐藏UI在选择时被阻止 */
  await page.evaluate(() => window.MEINV.setHideUI(true));
  ok(`${tag} 选择时隐藏UI被阻止`, await page.evaluate(() => !document.body.classList.contains("hide-ui")));
  /* 键盘数字选选项 */
  await page.keyboard.press("Digit1");
  const kbLanded = await page.waitForFunction((exp) => window.MEINV.state.nodeId === exp, maxNode.nexts[0], { timeout: 5000 })
    .then(() => true).catch(() => false);
  ok(`${tag} 键盘1选选项推进`, kbLanded);
  await page.close();
  return choiceNodes.length;
}

const pcCount = await runViewport("PC", { width: 1920, height: 1080 }, false);
const mobCount = await runViewport("手机", { width: 390, height: 844 }, true);

/* ---- 面板遮挡自愈 + QTE真实长按 + 系统提示/登场卡通用渲染 + 旧存档 ---- */
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  watch(page, "extra");
  await cdnDelay(page);
  await page.goto(BASE); await page.waitForTimeout(900);
  await page.click("#btnStart"); await page.waitForTimeout(700);
  // 面板打开期间到达选择点 -> 选项出现时自动关面板
  const firstChoice = await page.evaluate(() =>
    Object.entries(window.STORY.nodes).find(([, n]) => n.choices && !n.qte)?.[0]);
  await page.evaluate((id) => { window.MEINV.goto(id); document.getElementById("btnMenu").click(); }, firstChoice);
  const healed = await page.waitForFunction(() =>
    window.MEINV.state.choicesOpen && document.getElementById("menuPanel").classList.contains("hidden"),
    null, { timeout: 6000 }).then(() => true).catch(() => false);
  ok("面板遮挡选择点自愈", healed, `node=${firstChoice}`);
  // QTE 选择点真实长按完成（动态找 qte+choices 节点；无则跳过记 PASS 说明）
  const qteChoice = await page.evaluate(() =>
    Object.entries(window.STORY.nodes).find(([, n]) => n.choices && n.qte)?.[0] || null);
  if (qteChoice) {
    await page.evaluate((id) => window.MEINV.goto(id), qteChoice);
    await page.waitForFunction(() =>
      !document.getElementById("touchLayer").classList.contains("hidden") ||
      !document.getElementById("qteLayer").classList.contains("hidden"), null, { timeout: 9000 });
    await page.waitForTimeout(700);
    const isTouch = await page.evaluate(() => !!window.MEINV.state.touch);
    if (isTouch) {
      // 真实点触摸区完成进度
      for (let k = 0; k < 8; k++) {
        const zones = await page.locator(".touch-zone").all();
        if (!zones.length) break;
        const zb = await zones[k % zones.length].boundingBox();
        if (zb) await page.mouse.click(zb.x + zb.width / 2, zb.y + zb.height / 2);
        await page.waitForTimeout(420);
        if (await page.evaluate(() => window.MEINV.state.choicesOpen)) break;
      }
    } else {
      await page.mouse.move(195, 340); await page.mouse.down();
      await page.waitForTimeout(2600); await page.mouse.up();
    }
    const done = await page.waitForFunction(() => window.MEINV.state.choicesOpen, null, { timeout: 9000 })
      .then(() => true).catch(() => false);
    // toast 不再遮挡任一选项中心
    const noBlock = await page.evaluate(() => [...document.querySelectorAll("#choices .choice-btn")].every((b) => {
      const r = b.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return el === b || b.contains(el);
    }));
    ok(`QTE/触摸完成出选项 (${qteChoice})`, done);
    ok("toast不遮挡选项", noBlock);
  } else console.log("  (无 QTE+选择节点，跳过长按验证)");
  // 通用系统提示 / 登场卡渲染（预留字段）
  await page.evaluate(() => window.MEINV.showSysTip({ title: "沈清晏 登场", text: "冷艳总裁，只对你撒娇" }));
  await page.waitForTimeout(300);
  ok("系统提示横幅渲染", await page.evaluate(() =>
    !document.getElementById("sysTip").classList.contains("hidden") &&
    document.getElementById("sysTipTitle").textContent.includes("沈清晏")));
  await page.close();
}
{
  // 旧存档兼容：无 chapter 字段
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  watch(page, "save");
  await page.addInitScript(() => {
    localStorage.setItem("meinv.save.main", JSON.stringify({
      v: 2, nodeId: "c358", stats: { favor: 12345, xiuluo: 10, hot: 0, lu: 0, asset: 0, wall: 0 },
      adult: true, muted: true, backlog: [], prevChar: null, finished: false, read: [], ts: Date.now(),
    }));
  });
  await page.goto(BASE); await page.waitForTimeout(900);
  const hasContinue = await page.evaluate(() => !document.getElementById("btnContinue").classList.contains("hidden"));
  await page.click("#btnContinue"); await page.waitForTimeout(800);
  ok("旧存档继续恢复", hasContinue && await page.evaluate(() => window.MEINV.state.nodeId === "c358"));
  await page.close();
}

ok("无console/page错误", errors.length === 0, errors.slice(0, 5).join(" | "));
ok("无404", notFound.length === 0, notFound.slice(0, 5).join(" | "));
console.log(`\n选择点动态计数 PC=${pcCount} 手机=${mobCount}`);
console.log(`QA-P0: ${pass} PASS / ${fail} FAIL`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
