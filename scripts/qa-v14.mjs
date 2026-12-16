#!/usr/bin/env node
/* v14 QA: 100人优化——style后果门分流/后三位伏笔/集名中立/终集条件日常/双端截图 */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"))); } catch { ({ chromium } = require("playwright-core")); }
const MIME = { ".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".json":"application/json", ".png":"image/png", ".jpg":"image/jpeg", ".mp3":"audio/mpeg" };
const server = http.createServer((req,res)=>{ const rel = decodeURIComponent(req.url.split("?")[0])==="/"?"index.html":decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT,rel),(e,d)=>{ if(e){res.writeHead(404);return res.end("nf");} res.writeHead(200,{"Content-Type":MIME[path.extname(rel)]||"application/octet-stream","Accept-Ranges":"bytes"}); res.end(d); }); });
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
let pass=0, fail=0; const ok=(n,c,x="")=>{c?pass++:fail++; console.log(`${c?"PASS":"FAIL"} ${n} ${x}`);};
const browser = await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});
const errors=[];
async function shot(viewport,name,mobile){
  const page = await browser.newPage({viewport,hasTouch:!!mobile,isMobile:!!mobile});
  page.on("pageerror",e=>errors.push(e.message)); page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto(BASE); await page.waitForTimeout(1500);
  await page.screenshot({path:path.join(ROOT,`qa/v14-${name}-title.png`)});
  return page;
}
const mob = await shot({width:390,height:844},"mob",true);
const pc = await shot({width:1440,height:900},"pc",false);
const checks = await mob.evaluate(()=>{
  const N=window.STORY.nodes; const out={};
  out.nodes=Object.keys(N).length;
  out.titles=Object.values(N).filter(n=>n.chapterCard).map(n=>n.chapterCard.title);
  out.gates=["v14g1","v14g2","v14g3","v14g4"].map(g=>(N[g].routes||[]).length);
  out.c464who=N.c464.who;
  out.meme={}; for(const w of ["豆浆","慢慢来"]) out.meme[w]=Object.values(N).filter(n=>n.tx.includes(w)).length;
  return out;
});
ok("节点1663",checks.nodes===1663,String(checks.nodes));
ok("集名路线中立",checks.titles.some(t=>t.includes("今晚去哪"))&&checks.titles.some(t=>t.includes("晚宴与后台"))&&checks.titles.some(t=>t.includes("远方来信")),checks.titles.join("/"));
ok("style后果门x4",checks.gates.every(x=>x===4),checks.gates.join(","));
ok("c464说话人修正",checks.c464who==="none");
ok("梗降频",checks.meme["豆浆"]<=13&&checks.meme["慢慢来"]<=3,JSON.stringify(checks.meme));
// 冷处理门分流: style_cold dominant -> v14g1c1; flirt -> v14g1f1
for(const [name,flags,want] of [["冷处理",{style_cold:5},"v14g1c1"],["反撩",{style_flirt:5},"v14g1f1"]]){
  const cur=await mob.evaluate((f)=>{window.MEINV.state.flags={...f};return window.MEINV.resolveNext(window.STORY.nodes.v14g1);},flags);
  ok("后果门分流 "+name,cur===want,`cur=${cur} want=${want}`);
}
// 后三位条件日常: met_xu -> v14x1; 无认识 -> c8167
for(const [name,flags,want] of [["认识许",{met_xu:1},"v14x1"],["未认识",{},"c8167"]]){
  const cur=await mob.evaluate((f)=>{window.MEINV.state.flags={...f};return window.MEINV.resolveNext(window.STORY.nodes.v14x0);},flags);
  ok("终集前日常 "+name,cur===want,`cur=${cur} want=${want}`);
}
await mob.evaluate(()=>window.MEINV.goto("v14g1c1")); await mob.waitForTimeout(700);
await mob.screenshot({path:path.join(ROOT,"qa/v14-mob-cold-gate.png")});
await pc.evaluate(()=>window.MEINV.goto("c601")); await pc.waitForTimeout(700);
await pc.screenshot({path:path.join(ROOT,"qa/v14-pc-ep7card.png")});
const overflow=await mob.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
ok("手机390无横向溢出",overflow);
ok("console无错误",errors.length===0,errors.slice(0,3).join(";"));
console.log(`qa-v14 ${pass}/${pass+fail}`);
await browser.close(); server.close();
process.exit(fail?1:0);
