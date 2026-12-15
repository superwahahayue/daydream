#!/usr/bin/env node
/* v8验收(AI模拟,非真人/非真机):静态指标+3类模拟玩家图遍历评分+
   收件箱锁定/解锁/群聊/旧存档迁移+PC/手机截图 qa/v8-*.png
   输出 qa/v8-sim-report.md。用法: node scripts/qa-v8.mjs */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa");
const story = JSON.parse(fs.readFileSync(path.join(ROOT, "data/story.json"), "utf8"));
const N = story.nodes;
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };

/* ---- 静态指标 ---- */
const starts = ["p01","c101","c201","c301","c401","c501","c601"];
const chap = {};
starts.forEach((s, idx) => { const stack = [s];
  while (stack.length) { const c = stack.pop();
    if (c === "END" || !N[c] || c in chap) continue;
    if (starts.includes(c) && c !== s) continue;
    chap[c] = idx; const n = N[c];
    if (n.next) stack.push(n.next);
    for (const ch of n.choices || []) stack.push(ch.next);
  } });
function traverse(pick) {
  const pathIds = []; let cur = "p01";
  while (cur && cur !== "END" && !pathIds.includes(cur)) {
    pathIds.push(cur); const n = N[cur];
    cur = n.choices ? n.choices[pick(n.choices.map(c => c.label), cur)].next : n.next;
  }
  return pathIds;
}
const main = traverse(() => 0);
const bounds = starts.map(s => main.indexOf(s));
const chapClicks = starts.map((_, i) => (i + 1 < starts.length ? bounds[i + 1] : main.length) - bounds[i]);
const meanTx = Object.values(N).reduce((a, n) => a + n.tx.length, 0) / Object.keys(N).length;
const longTx = Object.values(N).filter(n => n.tx.length > 35).length;
const favorByChap = starts.map((_, i) => [...new Set(Object.keys(N).filter(k => chap[k] === i && N[k].stats?.favor)
  .map(k => N[k].stats.favor))]);
const loveByChap = starts.map((_, i) => Object.keys(N).filter(k => chap[k] === i && N[k].expr === "love").length);
const inter = main.map((k, i) => [k, i]).filter(([k]) => N[k].choices || N[k].qte || N[k].chat || N[k].touch);
const gaps = inter.slice(1).map(([, i], j) => i - inter[j][1]);
const choiceIdx = main.map((k, i) => [k, i]).filter(([k]) => N[k].choices);
const choiceGaps = choiceIdx.slice(1).map(([, i], j) => i - choiceIdx[j][1]);
console.log(`nodes=${Object.keys(N).length} main=${main.length} chapClicks=${chapClicks} meanTx=${meanTx.toFixed(1)} longTx=${longTx}`);
console.log(`favorByChap=${JSON.stringify(favorByChap)} loveByChap=${loveByChap} maxInterGap=${Math.max(...gaps)} maxChoiceGap=${Math.max(...choiceGaps)}`);
ok("节点920-950", Object.keys(N).length >= 920 && Object.keys(N).length <= 950, Object.keys(N).length);
ok("主路径730-760", main.length >= 730 && main.length <= 760, main.length);
ok("序章主路径<=185", chapClicks[0] <= 185, chapClicks[0]);
ok("对白均长<=19且>35字<=2", meanTx <= 19 && longTx <= 2, `${meanTx.toFixed(1)}/${longTx}`);
ok("好感阶梯999->9999只五章起", JSON.stringify(favorByChap) === JSON.stringify([[999],[1999],[3999],[5999],[7999],[9999],[9999]]));
ok("序章love表情=0", loveByChap[0] === 0, loveByChap.join(","));
ok("互动最大间隔<=26", Math.max(...gaps) <= 26, Math.max(...gaps));
ok("touch分布序章2+主场章", ["q02","q14","q05","q08","q11","q17"].every(k => N[k]?.touch) && !N.q05.next.includes("q06") === false);
ok("顾秘密在二章尾", chap.g01 === 2 && N.v6a211.next === "g01");
ok("许表白在五章", chap.x09 === 5 && N.c579.next === "x09");
ok("林归我管在四章", chap.s820 === 4 && N.s820.tx.includes("归我管") && !N.o39.tx.includes("归我管"));

/* ---- 模拟玩家(图遍历+透明 rubric,非真人) ---- */
const STICKY = /爱你|喜欢你|一辈子|你是我的|归我管|只能陪我|嫁给你|娶我|离不开|不许逃|沦陷|盯上|认定了|追到底|心动了|公开追/;
const personas = [
  { id: "爽文玩家(冷处理)", pick: (ls) => { const i = ls.findIndex(l => /冷处理|拒绝|不加|喊停/.test(l)); return i >= 0 ? i : 0; } },
  { id: "恋爱玩家(反撩)", pick: (ls) => { const i = ls.findIndex(l => /反撩|全都要|选沈/.test(l)); return i >= 0 ? i : Math.min(2, ls.length - 1); } },
  { id: "挑剔玩家(挑逗/逻辑)", pick: (ls) => { const i = ls.findIndex(l => /挑逗/.test(l)); return i >= 0 ? i : ls.length - 1; } },
];
const simRows = [];
for (const p of personas) {
  const ids = traverse(p.pick);
  const stickyByChap = starts.map((_, i) => ids.filter(k => chap[k] === i && N[k].sp !== "系统" && STICKY.test(N[k].tx)).length);
  const spineHits = ids.filter(k => /^s8/.test(k)).length;
  const coldEarly = ids.filter(k => chap[k] === 0 && N[k].expr === "love").length;
  const score = {
    逻辑脊柱: Math.min(10, 6 + spineHits * 0.2),
    过程感: coldEarly === 0 && stickyByChap[0] <= 2 ? 8.5 : 6,
    黏腻控制: stickyByChap[0] <= 2 && stickyByChap[5] >= 2 ? 8.5 : 6.5,
    对话长度: meanTx <= 18 ? 9 : 7,
    无聊弃坑: Math.max(...gaps) <= 24 ? 8.5 : 6.5,
  };
  const avg = Object.values(score).reduce((a, b) => a + b, 0) / 5;
  simRows.push({ persona: p.id, clicks: ids.length, stickyByChap, spineHits, score, avg: +avg.toFixed(2) });
  console.log(p.id, JSON.stringify(simRows[simRows.length - 1]));
}

/* ---- 浏览器:收件箱锁定/解锁/旧存档/截图 ---- */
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
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function shot(page, name) { await page.waitForTimeout(650); await page.screenshot({ path: path.join(QA, name) }); console.log("shot", name); }

for (const cfg of [{ tag: "pc", viewport: { width: 1920, height: 1080 } }, { tag: "mob", viewport: { width: 390, height: 844 } }]) {
  const ctx = await browser.newContext({ viewport: cfg.viewport, hasTouch: cfg.tag === "mob", isMobile: cfg.tag === "mob" });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(cfg.tag + " " + e.message));
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(800);
  await shot(page, `v8-${cfg.tag}-title.png`);
  await page.click("#btnStart"); await page.waitForTimeout(900);
  await page.evaluate(() => document.getElementById("btnIntroGo")?.click()); await page.waitForTimeout(500);
  const locked = await page.evaluate(() => ({ btn: document.getElementById("btnInbox").textContent,
    cls: document.getElementById("btnInbox").className, contacts: MEINV.state.inbox.contacts }));
  ok(`${cfg.tag}开局收件箱灰锁`, locked.btn.includes("🔒") && locked.cls.includes("inbox-locked") && locked.contacts.length === 0, JSON.stringify(locked));
  await shot(page, `v8-${cfg.tag}-inbox-locked.png`);
  await page.evaluate(() => document.getElementById("btnInbox").click()); await page.waitForTimeout(400);
  const toastTx = await page.evaluate(() => document.getElementById("toast").textContent);
  ok(`${cfg.tag}点锁定提示还没加微信`, toastTx.includes("还没加任何人微信"), toastTx);
  // 到达沈清晏私聊:只解锁沈,群聊仍锁
  await page.evaluate(() => MEINV.goto("m02")); await page.waitForTimeout(900);
  const afterShen = await page.evaluate(() => ({ contacts: MEINV.state.inbox.contacts, group: MEINV.state.inbox.groupUnlocked,
    rows: [...document.querySelectorAll(".inbox-contact")].map(d => d.dataset.who + ":" + d.dataset.unlocked) }));
  ok(`${cfg.tag}加沈微信后只解锁沈`, JSON.stringify(afterShen.contacts) === '["shen"]' && !afterShen.group, JSON.stringify(afterShen));
  await shot(page, `v8-${cfg.tag}-inbox-unlocked-shen.png`);
  await page.evaluate(() => document.querySelector(".inbox-later")?.click()); await page.waitForTimeout(500);
  // 群聊建群后出现
  await page.evaluate(() => MEINV.goto("m37")); await page.waitForTimeout(900);
  const afterGroup = await page.evaluate(() => ({ contacts: MEINV.state.inbox.contacts.length, group: MEINV.state.inbox.groupUnlocked }));
  ok(`${cfg.tag}建群后群聊解锁`, afterGroup.group && afterGroup.contacts === 7, JSON.stringify(afterGroup));
  await shot(page, `v8-${cfg.tag}-inbox-group.png`);
  await page.evaluate(() => document.querySelector(".inbox-later")?.click()); await page.waitForTimeout(500);
  for (const [node, name] of [["o24","shen-cold"],["s805","spine-lu"],["q13","gu-tease"],["c331","jiang-break"],["s820","lin-break"],["c580","xu-confess"],["c633","final-choice"]]) {
    await page.evaluate((n) => MEINV.goto(n), node);
    await shot(page, `v8-${cfg.tag}-${name}.png`);
  }
  await ctx.close();
}
/* 旧存档兼容:v7格式(无contacts)二章存档 -> 全联系人+群聊 */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push("oldsave " + e.message));
  await page.goto(BASE); await page.waitForTimeout(700);
  await page.evaluate(() => { localStorage.clear();
    localStorage.setItem("meinv.save.main", JSON.stringify({ v: 4, nodeId: "c220", chapterIdx: 2,
      chapter: "第二章《拍卖会一个亿》", chapterStart: "c201", stats: { favor: 9999, xiuluo: 0, hot: 0, lu: 0, asset: 1, wall: 0 },
      inbox: { pending: ["m02"], done: {}, firstReplyWho: "shen", firstReplyNode: "m02" }, read: ["p01","m02"], backlog: [], flags: {} }));
  });
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => { const s = MEINV.loadSave(); MEINV.startGame(s); }); await page.waitForTimeout(800);
  const mig = await page.evaluate(() => ({ node: MEINV.state.nodeId, contacts: MEINV.state.inbox.contacts, group: MEINV.state.inbox.groupUnlocked }));
  ok("旧存档迁移全联系人+群聊", mig.node === "c220" && mig.contacts.length === 7 && mig.group, JSON.stringify(mig));
  await ctx.close();
}
await browser.close(); server.close();
ok("无pageerror", errors.length === 0, errors.join(";"));

const report = `# 《我叫ZWJ》v8模拟玩家报告(AI模拟,非真人/非真机)
- 节点 ${Object.keys(N).length}(v7 1101),主路径 ${main.length}(v7 878),各章点击 ${chapClicks.join("/")}
- 对白均长 ${meanTx.toFixed(1)}字(v7 24.9),>35字 ${longTx}条(英文游客句)
- 好感阶梯 ${JSON.stringify(favorByChap)},love表情/章 ${loveByChap.join("/")}
- 互动最大间隔 ${Math.max(...gaps)}点击,选择最大间隔 ${Math.max(...choiceGaps)}点击
|模拟玩家|点击|强黏命中/章|脊柱节点|逻辑|过程|黏腻|对话|无聊|均分|
|---|---|---|---|---|---|---|---|---|---|
${simRows.map(r => `|${r.persona}|${r.clicks}|${r.stickyByChap.join("/")}|${r.spineHits}|${r.score.逻辑脊柱.toFixed(1)}|${r.score.过程感}|${r.score.黏腻控制}|${r.score.对话长度}|${r.score.无聊弃坑}|${r.avg}|`).join("\n")}
- 弃坑点观察:互动间隔峰值在章尾结算/求婚铺垫,已用脊柱选择(s819/s823)与结算压缩治理;真人弃坑需用户真机 verdict。
- QA pass=${pass} fail=${fail}
`;
fs.writeFileSync(path.join(QA, "v8-sim-report.md"), report);
console.log(report);
console.log(`QA-V8 pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
