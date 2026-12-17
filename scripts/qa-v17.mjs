#!/usr/bin/env node
/* v17 QA: 抖音女拳线分支/认识名单条件/立绘/双端截图 */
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
async function shot(viewport,mobile){
  const page = await browser.newPage({viewport,hasTouch:!!mobile,isMobile:!!mobile});
  page.on("pageerror",e=>errors.push(e.message)); page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto(BASE); await page.waitForTimeout(1500); return page;
}
const mob = await shot({width:390,height:844},true);
const pc = await shot({width:1440,height:900},false);
const checks = await mob.evaluate(()=>{
  const N=window.STORY.nodes; const out={};
  out.nodes=Object.keys(N).length;
  out.v17=Object.keys(N).filter(k=>k.startsWith("v17")).length;
  out.entry=N.v14g4c3.next; out.exit=N.v1790.next;
  out.choices=[N.v1716.choices.length,N.v1759.choices.length];
  out.fist=window.STORY.characters.fist;
  return out;
});
ok("节点1753",checks.nodes===1753,String(checks.nodes));
ok("v17新增90节点",checks.v17===90,String(checks.v17));
ok("接入第八集后",checks.entry==="v1701",checks.entry);
ok("出口回第九集",checks.exit==="c801",checks.exit);
ok("两处三分支选择",checks.choices.join()==="3,3",checks.choices.join());
ok("新角色王美玲29岁",checks.fist&&checks.fist.age===29,JSON.stringify(checks.fist));
for(const [name,flags,want] of [["认识姜苏",{met_jiang:1,met_su:1},"v1751"],["只认识苏",{met_su:1},"v1754"],["都不认识",{},"v1757"]]){
  const cur=await mob.evaluate((f)=>{window.MEINV.state.flags={...f};return window.MEINV.resolveNext(window.STORY.nodes.v1750);},flags);
  ok("旧女主条件反应 "+name,cur===want,`cur=${cur} want=${want}`);
}
await mob.click("#btnStart"); await mob.waitForTimeout(800); await mob.evaluate(()=>window.MEINV.goto("v1710")); await mob.waitForTimeout(900);
await mob.screenshot({path:path.join(ROOT,"qa/v17-mob-fist.png")});
const fistImg=await mob.evaluate(()=>{const img=document.querySelector(".char-slot.show img");return img?img.getAttribute("src"):"";});
ok("拳姐立绘加载",/fist\.jpg/.test(fistImg||""),fistImg);
await pc.click("#btnStart"); await pc.waitForTimeout(800); await pc.evaluate(()=>window.MEINV.goto("v1759")); await pc.waitForTimeout(900);
await pc.screenshot({path:path.join(ROOT,"qa/v17-pc-choice.png")});
const overflow=await mob.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
ok("手机390无横向溢出",overflow);
ok("console无错误",errors.length===0,errors.slice(0,3).join(";"));
console.log(`qa-v17 ${pass}/${pass+fail}`);
await browser.close(); server.close();
process.exit(fail?1:0);
