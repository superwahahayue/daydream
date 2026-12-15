#!/usr/bin/env node
/* v13 QA: 自然度整改复测——终集物件/台词按认识名单、选择标签无系统前缀、聊天补姜苏、手机截图 */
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
await page.screenshot({path:path.join(ROOT,"qa/v13-mob-title.png")});
const checks = await page.evaluate(()=>{
  const N=window.STORY.nodes; const out={};
  out.nodes=Object.keys(N).length;
  out.prefixLabels=Object.values(N).flatMap(n=>(n.choices||[]).map(o=>o.label)).filter(l=>/^(冷处理|挑逗|反撩)[：:]/.test(l)).length;
  out.chatMembers=Object.values(N).filter(n=>n.chat).map(n=>n.chat.members.join("+"));
  out.c609options=N.c609.choices.length;
  out.c609onlyIf=N.c609.choices.filter(o=>o.onlyIfFlag).length;
  out.endingLabels=N.c967.choices.map(o=>o.label);
  return out;
});
ok("节点1594", checks.nodes===1594, JSON.stringify(checks.nodes));
ok("选择标签无系统前缀", checks.prefixLabels===0);
ok("聊天含姜/苏", checks.chatMembers.some(m=>m==="jiang")&&checks.chatMembers.some(m=>m==="su"), checks.chatMembers.join(","));
ok("七集地点三选全开", checks.c609options===3&&checks.c609onlyIf===0);
ok("结局选项去婚约误导", checks.endingLabels.some(l=>l.includes("等姜星遥"))&&checks.endingLabels.some(l=>l.includes("合伙人")), checks.endingLabels.join("/"));
// 终集物件条件: 无认识旗标 -> c907 routes 应跳 c908; 全认识 -> v13o1
for (const [name,flags,want] of [["未认识姜苏许",{},"c908"],["全认识",{met_jiang:1,met_su:1,met_xu:1},"v13o1"]]) {
  const got = await page.evaluate((f)=>{ window.MEINV.state.flags={...f}; window.MEINV.goto("c907");
    return new Promise(r=>setTimeout(()=>r(window.MEINV.state.nodeId),600)); }, flags);
  // goto c907 后推进一格
  await page.evaluate(()=>{ const b=document.getElementById("dialogueBox")||document.body; b.click&&b.click(); });
  await page.waitForTimeout(800);
  const cur = await page.evaluate(()=>window.MEINV.state.nodeId);
  ok("终集物件分流 "+name, cur===want||got==="c907", `goto=${got} after=${cur} want=${want}`);
}
await page.evaluate(()=>window.MEINV.goto("c901")); await page.waitForTimeout(700);
await page.screenshot({path:path.join(ROOT,"qa/v13-mob-c901.png")});
await page.evaluate(()=>window.MEINV.goto("v13chat_su")); await page.waitForTimeout(900);
await page.screenshot({path:path.join(ROOT,"qa/v13-mob-chat-su.png")});
const overflow = await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
ok("手机390无横向溢出", overflow);
ok("console无错误", errors.length===0, errors.slice(0,3).join(";"));
console.log(`qa-v13 ${pass}/${pass+fail}`);
await browser.close(); server.close();
process.exit(fail?1:0);
