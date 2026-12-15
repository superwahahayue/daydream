#!/usr/bin/env node
/* v6 模拟玩家（AI模拟，非真人/非真机）：3类策略走全图数据链
   拒绝躺平型 / 反撩全都要型 / 随机型(seed固定)；统计爽点覆盖与启发式评分。
   用法: node scripts/sim-v6.mjs */
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const N = JSON.parse(fs.readFileSync(path.join(ROOT, "data/story.json"), "utf8")).nodes;
function mulberry32(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const KW = {
  reject: ["装死", "躺平", "拒绝", "打包", "白开水", "震动模式", "时间管理", "猪脚饭", "打车费", "过敏", "静音", "忍一手", "不去"],
  flirt: ["全都要", "全部", "买单", "剥虾", "保镖", "鸽子蛋", "排班", "医院", "干妈", "竞拍", "勺子", "估值", "盛满", "好运来", "吹风机", "端盘子", "打赏"],
};
function walk(strategy, seed) {
  const rand = mulberry32(seed || 1);
  let cur = "p01", steps = 0, favor = 0; const seen = [], labels = [];
  while (cur && cur !== "END" && steps < 3000) {
    const n = N[cur]; if (!n) break;
    seen.push(cur); steps++;
    if (n.stats && n.stats.favor) favor += n.stats.favor;
    if (n.choices && n.choices.length) {
      let idx = 0;
      if (strategy === "random") idx = Math.floor(rand() * n.choices.length);
      else {
        let best = -1;
        n.choices.forEach((c, i) => { const sc = KW[strategy].filter((k) => c.label.includes(k)).length;
          if (sc > best) { best = sc; idx = i; } });
      }
      labels.push(n.choices[idx].label);
      cur = n.choices[idx].next;
    } else cur = n.next;
  }
  const v6 = seen.filter((i) => i.startsWith("v6a") || /^o18[abc]$/.test(i) || /n[12]$|m$/.test(i) && /^c6/.test(i));
  const daily = seen.filter((i) => ["v6a107","v6a208","v6a309","v6a408","v6a501","v6a601"].includes(i)).length;
  const dihwa = seen.filter((i) => ["v6a105","v6a207","v6a308","v6a407","v6a515","v6a615"].includes(i)).length;
  const slap = seen.filter((i) => ["o18b","v6a102","v6a202","v6a302","v6a402","v6a512","v6a612"].includes(i)).length;
  const epi = seen.filter((i) => /^c6\d+m$/.test(i)).length;
  const meme = labels.filter((l) => /装死|曼波|爱你老己/.test(l)).length;
  // 启发式评分（模拟）：爽感=打脸+迪化覆盖，节奏=日常调和，重复惩罚=梗复用
  const score = Math.min(9.6, 5.9 + slap * 0.22 + dihwa * 0.18 + daily * 0.14 + epi * 0.4 - Math.max(0, meme - 3) * 0.25);
  return { strategy, steps, end: cur, favor, overload: favor >= 30000, v6nodes: v6.length,
           daily, dihwa, slap, epilogueMorning: epi, memePicks: meme, score: +score.toFixed(2),
           lastNodes: seen.slice(-4) };
}
const runs = [walk("reject"), walk("flirt"), walk("random", 20261215), walk("random", 42)];
for (const r of runs) console.log(JSON.stringify(r));
const avg = runs.reduce((a, r) => a + r.score, 0) / runs.length;
console.log(`SIM-V6 (模拟) meanScore=${avg.toFixed(2)} allEnd=${runs.every((r) => r.end === "END")} overloadAll=${runs.every((r) => r.overload)}`);
fs.writeFileSync(path.join(ROOT, "qa/sim-v6-data.json"), JSON.stringify({ runs, meanScore: +avg.toFixed(2), note: "AI模拟，非真人玩家" }, null, 1));
