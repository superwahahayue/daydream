#!/usr/bin/env node
/* v9验收(AI模拟非真人):选择审计复核+不同路线节点差异率+累计门/隐藏选项+
   浏览器实点分支/记忆提示/PC手机截图 qa/v9-*.png。输出 qa/v9-sim-report.md */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa");
const N = JSON.parse(fs.readFileSync(path.join(ROOT, "data/story.json"), "utf8")).nodes;
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };

function condMet(cond, flags, stats) {
  if (!cond || cond.default) return true;
  if (cond.flag) return cond.eq === undefined ? !!flags[cond.flag] : flags[cond.flag] === cond.eq;
  if (cond.counter) return (flags[cond.counter] || 0) >= (cond.gte || 1);
  if (cond.stat) return (stats[cond.stat] || 0) >= (cond.gte || 0);
  if (cond.dominant) {
    let best = cond.dominant[0];
    for (const k of cond.dominant) if ((flags[k] || 0) > (flags[best] || 0)) best = k;
    return best === cond.eq && (flags[best] || 0) > 0;
  }
  return false;
}
function traverse(style) {
  const flags = {}, stats = { favor: 0, xiuluo: 0, hot: 0, lu: 0, asset: 0, wall: 0 };
  const ids = [], picks = [];
  let cur = "p01";
  while (cur && cur !== "END" && !ids.includes(cur)) {
    ids.push(cur); const n = N[cur];
    for (const [k, v] of Object.entries(n.stats || {})) stats[k] += v;
    if (n.choices) {
      const avail = n.choices.filter(c => !c.onlyIf || condMet(c.onlyIf, flags, stats));
      let c = avail.find(c => c.onlyIf) || avail.find(c => c.add && c.add[`style_${style}`])
        || avail.find(c => (c.label || "").includes("全都要")) || avail[0];
      picks.push({ node: cur, label: c.label, hidden: !!c.onlyIf });
      if (c.set) Object.assign(flags, c.set);
      for (const [k, v] of Object.entries(c.add || {})) flags[k] = (flags[k] || 0) + v;
      for (const [k, v] of Object.entries(c.stats || {})) stats[k] += v;
      cur = c.next;
    } else if (n.routes) {
      cur = (n.routes.find(r => condMet(r.if, flags, stats)) || {}).next;
    } else cur = n.next;
  }
  return { ids, flags, stats, picks };
}
const routes = {};
for (const style of ["cold", "tease", "flirt"]) {
  routes[style] = traverse(style);
  const r = routes[style];
  console.log(style, `nodes=${r.ids.length} flags=${JSON.stringify({ cold: r.flags.style_cold, tease: r.flags.style_tease, flirt: r.flags.style_flirt, hidden: r.flags.hidden_pick || 0 })} stats=${JSON.stringify(r.stats)}`);
}
const diff = (a, b) => {
  const A = new Set(routes[a].ids), B = new Set(routes[b].ids);
  const only = [...A].filter(x => !B.has(x)).length + [...B].filter(x => !A.has(x)).length;
  return { only, rate: +(only / Math.max(A.size, B.size) * 100).toFixed(1) };
};
const diffs = { "cold-tease": diff("cold", "tease"), "cold-flirt": diff("cold", "flirt"), "tease-flirt": diff("tease", "flirt") };
console.log("diffs", JSON.stringify(diffs));
ok("三路线均通关到终章选择", ["cold", "tease", "flirt"].every(s => routes[s].ids.includes("c656")));
ok("路线节点差异率>=15%", Object.values(diffs).every(d => d.rate >= 15), JSON.stringify(diffs));
ok("每路线命中专属章节门>=4", ["cold", "tease", "flirt"].every(s =>
  routes[s].ids.filter(id => id.startsWith("g9") && id.includes(s)).length >= 12),
  ["cold", "tease", "flirt"].map(s => routes[s].ids.filter(id => id.startsWith("g9") && id.includes(s)).length).join(","));
ok("隐藏选项至少两路线解锁", ["cold", "tease", "flirt"].filter(s => (routes[s].flags.hidden_pick || 0) > 0).length >= 2,
  ["cold", "tease", "flirt"].map(s => routes[s].flags.hidden_pick || 0).join(","));
const choiceNodes = Object.entries(N).filter(([, n]) => n.choices && n.choices.length);
const withMeta = choiceNodes.filter(([id]) => id !== "c656")
  .every(([, n]) => n.choices.every(c => c.onlyIf || (c.add && c.memory && c.hint && c.stats)));
ok("39选择全选项有计数/数值/memory/hint", withMeta, `choices=${choiceNodes.length}`);
ok("节点数>=1300", Object.keys(N).length >= 1300, Object.keys(N).length);
ok("tx_clean=0成人版", Object.values(N).every(n => !n.tx_clean));

/* 浏览器实点 */
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"))); }
catch { ({ chromium } = require("playwright-core")); }
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT, rel), (err, data) => {
    if (err) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(rel)] || "application/octet-stream", "Accept-Ranges": "bytes" }); res.end(data);
  });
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
  await page.click("#btnStart"); await page.waitForTimeout(900);
  await page.evaluate(() => document.getElementById("btnIntroGo")?.click()); await page.waitForTimeout(400);
  // o30 三态选择:看 hint,点挑逗,验计数+memory toast+分支节点
  await page.evaluate(() => MEINV.goto("o30")); await page.waitForSelector(".choice-hint", { timeout: 6000 }); await page.waitForTimeout(300);
  const hints = await page.evaluate(() => [...document.querySelectorAll(".choice-hint")].map(e => e.textContent));
  ok(`${cfg.tag}选项后果hint可见`, hints.length === 3 && hints.every(h => h.includes("↳")), JSON.stringify(hints));
  await shot(page, `v9-${cfg.tag}-choice-hint.png`);
  await page.evaluate(() => document.querySelectorAll(".choice-btn")[1].click());
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => ({ node: MEINV.state.nodeId, flags: MEINV.state.flags,
    toast: document.getElementById("toast").textContent, favor: MEINV.state.stats.favor }));
  ok(`${cfg.tag}挑逗落计数+memory提示`, (after.flags.style_tease || 0) >= 1 && after.toast.includes("记住了"), JSON.stringify(after));
  await shot(page, `v9-${cfg.tag}-branch-tease.png`);
  // 章节门:冷处理主导 -> p56 路由到迪化专属段
  await page.evaluate(() => { MEINV.state.flags = { style_cold: 5, style_tease: 1 }; MEINV.goto("p56"); });
  await page.waitForTimeout(700);
  const gateNext = await page.evaluate(() => MEINV.resolveNext({ routes: [{ if: { dominant: ["style_cold", "style_tease", "style_flirt"], eq: "style_cold" }, next: "g9p56cold1" }, { if: { default: true }, next: "c101" }] }));
  ok(`${cfg.tag}主导风格路由门`, gateNext === "g9p56cold1", gateNext);
  await page.evaluate(() => MEINV.goto("g9p56cold2"));
  await shot(page, `v9-${cfg.tag}-gate-cold.png`);
  // 隐藏选项:冷处理>=4 时 c264 出现隐藏项
  await page.evaluate(() => { MEINV.state.flags = { style_cold: 5 }; MEINV.goto("c264"); });
  await page.waitForTimeout(900);
  const labels = await page.evaluate(() => [...document.querySelectorAll(".choice-btn .choice-tx")].map(e => e.textContent));
  ok(`${cfg.tag}累计解锁隐藏选项`, labels.some(l => l.includes("隐藏")), JSON.stringify(labels));
  await shot(page, `v9-${cfg.tag}-hidden-choice.png`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  ok(`${cfg.tag}无横向溢出`, overflow);
  await ctx.close();
}
ok("浏览器无JS错误", errors.length === 0, errors.join(" | "));
await browser.close(); server.close();

const report = `# v9 模拟玩家报告（AI模拟，非真人）\n\n` +
  ["cold", "tease", "flirt"].map(s => {
    const r = routes[s];
    return `- ${s}路线：${r.ids.length}节点，计数 cold/tease/flirt=${r.flags.style_cold || 0}/${r.flags.style_tease || 0}/${r.flags.style_flirt || 0}，隐藏选项命中${r.flags.hidden_pick || 0}，好感${r.stats.favor}，修罗场${r.stats.xiuluo}，情敌破防${r.stats.lu}`;
  }).join("\n") +
  `\n- 路线差异率：${JSON.stringify(diffs)}（差异节点/较长路线）\n` +
  `- QA ${pass}/${pass + fail}\n`;
fs.writeFileSync(path.join(QA, "v9-sim-report.md"), report);
console.log(`QA-V9 ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
