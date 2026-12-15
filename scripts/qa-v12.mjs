#!/usr/bin/env node
/* v12 QA: 十集章节卡/选择/聊天截图 + 主路径推进 + 收件箱解锁节奏 */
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
const errors=[]; const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
page.on("pageerror",e=>errors.push(e.message)); page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
await page.goto(BASE); await page.waitForTimeout(1500);
await page.screenshot({path:path.join(ROOT,"qa/v12-mob-title.png")});
const starts=["p01","c101","c201","c301","c401","c501","c601","c701","c801","c901"];
for (const s of starts){
  await page.evaluate(id=>window.MEINV.goto(id),s); await page.waitForTimeout(700);
  const t = await page.evaluate(()=>({node:window.MEINV.state.nodeId, intro:window.MEINV.state.introOpen,
    title:(document.getElementById("introTitle")||{}).textContent||""}));
  ok("章节卡 "+s, t.node===s, JSON.stringify(t));
  if (["p01","c101","c501","c901"].includes(s)) await page.screenshot({path:path.join(ROOT,`qa/v12-mob-${s}.png`)});
  // dismiss intro
  await page.evaluate(()=>{const b=[...document.querySelectorAll("button")].find(x=>/继续/.test(x.textContent)&&x.offsetParent); if(b)b.click();});
  await page.waitForTimeout(300);
}
// inbox locked at start, unlock after shen chat
const chatId = await page.evaluate(()=>Object.keys(window.STORY.nodes).find(id=>window.STORY.nodes[id].chat && (window.STORY.nodes[id].chat.members||[]).includes("shen")));
await page.evaluate(id=>window.MEINV.goto(id),chatId); await page.waitForTimeout(800);
const inbox = await page.evaluate(()=>window.MEINV.state.inbox.contacts);
ok("沈聊天解锁联系人", inbox.includes("shen"), JSON.stringify(inbox));
await page.screenshot({path:path.join(ROOT,"qa/v12-mob-chat.png")});
// choice visible
const choiceId = await page.evaluate(()=>Object.keys(window.STORY.nodes).find(id=>window.STORY.nodes[id].choices));
await page.evaluate(id=>window.MEINV.goto(id),choiceId);
await page.waitForFunction(()=>window.MEINV.state.choicesOpen,null,{timeout:9000}).catch(()=>{});
ok("选择可点", await page.evaluate(()=>window.MEINV.state.choicesOpen));
await page.screenshot({path:path.join(ROOT,"qa/v12-mob-choice.png")});
const overflow = await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
ok("手机无横向溢出", overflow);
ok("无console错误", errors.length===0, errors.slice(0,3).join("|"));
console.log(`QA-V11: ${pass} PASS / ${fail} FAIL`);
await browser.close(); server.close(); process.exit(fail?1:0);
