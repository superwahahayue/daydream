#!/usr/bin/env node
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QA = path.join(ROOT, "qa");
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(process.env.HOME, "workspace/yelaixiang/node_modules/playwright-core"));
const MIME = { ".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".mp3":"audio/mpeg" };
const server = http.createServer((req,res)=>{
  const rel = decodeURIComponent(req.url.split("?")[0])==="/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]);
  fs.readFile(path.join(ROOT,rel),(e,d)=>{ if(e){res.writeHead(404);return res.end("nf");}
    res.writeHead(200,{"Content-Type":MIME[path.extname(rel)]||"application/octet-stream","Accept-Ranges":"bytes"}); res.end(d); });
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});
const errors=[];
async function shot(name, vp, act){
  const p = await browser.newPage({viewport:vp});
  p.on("pageerror",e=>errors.push(name+": "+e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(name+": "+m.text())});
  await p.goto(BASE); await p.waitForTimeout(1600);
  if(act) await act(p);
  await p.screenshot({path:path.join(QA,name)});
  const overflow = await p.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
  console.log(name, "overflowX=", overflow);
  await p.close();
}
await shot("v64-pc-title.png", {width:1920,height:1080});
await shot("v64-mobile-title.png", {width:390,height:844});
console.log("ERRORS:", JSON.stringify(errors));
await browser.close(); server.close();
