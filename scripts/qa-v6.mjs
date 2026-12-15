#!/usr/bin/env node
/* v6 剧情整改验收：打脸四拍/日常/触摸二段/微信撤回/终章过载/结局次日
   PC 1440x900 + 手机 390x844 截图 qa/v6-*.png。用法: node scripts/qa-v6.mjs */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"));
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT, rel), (e, d) => { if (e) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(rel)] || "application/octet-stream", "Accept-Ranges": "bytes" }); res.end(d); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${n} ${x}`); };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function newPage(vp, mobile) {
  const page = await browser.newPage({ viewport: vp, hasTouch: !!mobile, isMobile: !!mobile });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE); await page.waitForTimeout(900);
  await page.evaluate(() => { window.MEINV.setIntroCards(false); localStorage.clear(); });
  await page.click("#btnStart"); await page.waitForTimeout(700);
  return page;
}
const goto = async (page, id, wait = 900) => { await page.evaluate((i) => window.MEINV.goto(i), id); await page.waitForTimeout(wait); };
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, "qa", name) }).then(() => console.log("  shot qa/" + name));

for (const [tag, vp, mobile] of [["PC", { width: 1440, height: 900 }, false], ["手机", { width: 390, height: 844 }, true]]) {
  const page = await newPage(vp, mobile);
  const suf = mobile ? "mobile" : "pc";
  ok(`${tag} 成人版标识无开关`, await page.evaluate(() => !!document.getElementById("adultBadge") && !document.getElementById("adultToggle")));
  ok(`${tag} 无tx_clean`, await page.evaluate(() => Object.values(window.STORY.nodes).every((n) => !n.tx_clean)));
  // 打脸四拍 o18b
  await goto(page, "o18b");
  ok(`${tag} 打脸实锤节点`, await page.evaluate(() => window.MEINV.state.fullText.includes("收购本公司")));
  await shot(page, `v6-${suf}-slapface.png`);
  // 日常拉面 v6a108
  await goto(page, "v6a108");
  ok(`${tag} 朴素日常拉面`, await page.evaluate(() => window.MEINV.state.fullText.includes("吃腻米其林")));
  await shot(page, `v6-${suf}-daily.png`);
  // 触摸二段：姜星遥 chest 两次（第二次破防、无巴掌）
  const touch = await page.evaluate(() => {
    const M = window.MEINV; M.state.touchCounts = {};
    const s0 = M.touchStats.slaps;
    M.touchReact("jiang", "chest", 300, 300, true);
    const first = { line: M.touchStats.lastLine, stage: M.touchStats.lastStage, slaps: M.touchStats.slaps - s0 };
    M.touchReact("jiang", "chest", 300, 300, true);
    return { first, second: { line: M.touchStats.lastLine, stage: M.touchStats.lastStage, slaps: M.touchStats.slaps - s0 },
             bubble: document.getElementById("touchBubbleTx").textContent };
  });
  ok(`${tag} 触摸一摸嘴硬+巴掌`, touch.first.stage === 1 && touch.first.slaps === 1, JSON.stringify(touch.first));
  ok(`${tag} 触摸二段破防`, touch.second.stage === 2 && touch.second.line.includes("官宣") && touch.bubble.includes("官宣"), JSON.stringify(touch.second));
  await page.waitForTimeout(400); await shot(page, `v6-${suf}-touch2.png`);
  // 微信深夜撤回（指定沈清晏，2秒撤回）
  await page.evaluate(() => window.MeinvChat.open(
    { title: "沈清晏", members: ["shen"], steps: [{ from: "shen", type: "text", tx: "在吗？" }], recallEgg: "shen" }, () => {}));
  await page.waitForFunction(() => document.getElementById("chatList").textContent.includes("衬衫"), null, { timeout: 8000 }).catch(() => {});
  const sawEgg = await page.evaluate(() => document.getElementById("chatList").textContent.includes("衬衫"));
  await shot(page, `v6-${suf}-recall-before.png`);
  await page.waitForFunction(() => document.getElementById("chatList").textContent.includes("撤回了一条消息"), null, { timeout: 8000 }).catch(() => {});
  await page.waitForFunction(() => document.getElementById("chatList").textContent.includes("财报"), null, { timeout: 8000 }).catch(() => {});
  const recall = await page.evaluate(() => ({ tx: document.getElementById("chatList").textContent, who: window.MeinvChat.stats.lastRecallWho }));
  ok(`${tag} 微信撤回彩蛋`, sawEgg && recall.tx.includes("撤回了一条消息") && recall.tx.includes("财报") && recall.who === "shen", `who=${recall.who}`);
  await shot(page, `v6-${suf}-recall.png`);
  await page.evaluate(() => window.MeinvChat.close(true));
  // 终章过载 c656
  await page.evaluate(() => { window.MEINV.state.stats.favor = 30000; window.MEINV.state.rescueUsed = 0; });
  await goto(page, "c656", 1200);
  const over = await page.evaluate(() => [...document.querySelectorAll("#choices .choice-btn")].map((b) => ({ t: b.textContent, gold: b.classList.contains("overload") })));
  ok(`${tag} 终章过载金色全都要`, over.length === 8 && over[7].gold && over[7].t.includes("系统过载·真全都要"), JSON.stringify(over[7]));
  await shot(page, `v6-${suf}-overload.png`);
  // 结局次日 c663m -> END 结算徽章
  await goto(page, "c663", 800); await goto(page, "c663n1", 800);
  ok(`${tag} 结局关灯台词`, await page.evaluate(() => window.MEINV.state.fullText.includes("一个‘不’字都不许说")));
  await goto(page, "c663m", 800);
  ok(`${tag} 结局次日反差`, await page.evaluate(() => window.MEINV.state.fullText.includes("扶着腰")));
  await shot(page, `v6-${suf}-morning.png`);
  await page.evaluate(() => window.MEINV.goto("END")); await page.waitForTimeout(1000);
  const invite = await page.evaluate(() => document.getElementById("endingInvite").textContent);
  ok(`${tag} 请柬金徽章`, invite.includes("系统认证·人类魅力天花板"), invite.slice(-30));
  await shot(page, `v6-${suf}-ending.png`);
  await page.close();
}
ok("无pageerror", errors.length === 0, errors.join("; ").slice(0, 200));
console.log(`\nQA-V6 ${pass} PASS / ${fail} FAIL`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
