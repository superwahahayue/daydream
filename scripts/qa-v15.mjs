#!/usr/bin/env node
/* v15 QA: 改名《杰哥不要啊》全站一致/双端首页截图/无溢出 */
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
  await page.goto(BASE); await page.waitForTimeout(1600);
  await page.screenshot({path:path.join(ROOT,`qa/v15-${name}-title.png`)});
  return page;
}
const mob = await shot({width:390,height:844},"mob",true);
const pc = await shot({width:1440,height:900},"pc",false);
for (const [name,page] of [["mobile",mob],["pc",pc]]) {
  const c = await page.evaluate(()=>({
    docTitle: document.title,
    h1: document.querySelector("#titleContent h1")?.textContent.replace(/\s/g,""),
    slogan: document.querySelector(".title-slogan")?.textContent,
    storyTitle: window.STORY?.title,
    finalLine: window.STORY?.nodes?.c9156?.tx,
    bodyHasOld: document.body.innerText.includes("我叫ZWJ") || document.body.innerText.includes("ZWJ"),
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    h1Rect: (()=>{const r=document.querySelector("#titleContent h1").getBoundingClientRect();return {l:r.left,r:r.right,w:innerWidth};})(),
  }));
  console.log(name, JSON.stringify(c));
  ok(name+" document.title", c.docTitle.startsWith("杰哥不要啊"));
  ok(name+" h1五字", c.h1==="杰哥不要啊", c.h1);
  ok(name+" slogan保留", c.slogan.includes("我越拒绝，她们越爱我"));
  ok(name+" STORY.title", c.storyTitle==="杰哥不要啊");
  ok(name+" 终集台词", c.finalLine.startsWith("杰哥不要啊"));
  ok(name+" 无旧名残留", !c.bodyHasOld);
  ok(name+" 无横向溢出", !c.overflow && c.h1Rect.r<=c.h1Rect.w+1, JSON.stringify(c.h1Rect));
}
// 开始游戏可点推进
await mob.tap("#btnStart"); await mob.waitForTimeout(1200);
const started = await mob.evaluate(()=>!document.querySelector("#titleScreen")?.offsetParent || getComputedStyle(document.querySelector("#titleScreen")).display==="none" || document.querySelector("#introCard")?.offsetParent!==null);
ok("开始游戏推进", !!started);
await mob.screenshot({path:path.join(ROOT,"qa/v15-mob-start.png")});
ok("console无错误", errors.length===0, errors.join(" | ").slice(0,300));
console.log(`qa-v15 ${pass}/${pass+fail}`);
await browser.close(); server.close();
process.exit(fail?1:0);
