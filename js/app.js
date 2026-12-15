"use strict";
/* 《我越拒绝，她们越爱我》全本引擎（序章+六章）— 纯静态，素材缺失自动占位兜底
   章节首节点 p01/c101/c201/c301/c401/c501/c601；节点可带 chapter / ending{id,title,sub,cg}；
   终章末节点 next="END"。新章节数据未合并时章节入口显示「即将开放」，合并后自动生效。 */
const STORY = window.STORY || { nodes: {}, characters: {}, start: "p01"};
const NODES = STORY.nodes, CHARS = STORY.characters || {};
const $ = (id) => document.getElementById(id);
const SAVE_MAIN = "meinv.save.main", SAVE_BAK = "meinv.save.bak", PREFS = "meinv.prefs", GALLERY_KEY = "meinv.gallery";

const CHAPTERS = [
{ id: "p01", no: "序", short: "序章", title: "序章《严肃躺平》"},
{ id: "c101", no: "一", short: "第一章", title: "第一章《相亲修罗场》"},
{ id: "c201", no: "二", short: "第二章", title: "第二章《拍卖会一个亿》"},
{ id: "c301", no: "三", short: "第三章", title: "第三章《酒吧之夜》"},
{ id: "c401", no: "四", short: "第四章", title: "第四章《旅游艳遇》"},
{ id: "c501", no: "五", short: "第五章", title: "第五章《豪门晚宴》"},
{ id: "c601", no: "终", short: "终章", title: "终章《六人求婚》"},
];
const ENDINGS = [
{ id: "shen", title: "沈清晏结局"}, { id: "lin", title: "林晚晴结局"},
{ id: "jiang", title: "姜星遥结局"}, { id: "su", title: "苏小满结局"},
{ id: "gu", title: "顾令仪结局"}, { id: "tang", title: "唐小棠结局"},
{ id: "xu", title: "许曼柔结局"}, { id: "all", title: "全都要结局"},
];
/* 新 who 角色兜底名/色（characters 数据合并后以数据为准） */
const CHAR_FALLBACK = {
gold: { name: "金主", color: "#b7791f"}, bro: { name: "兄弟", color: "#2f855a"},
auctioneer: { name: "拍卖师", color: "#553c9a"}, chairman: { name: "董事长", color: "#4a5568"},
singer: { name: "歌手", color: "#d53f8c"}, tourist: { name: "游客", color: "#dd6b20"},
husband: { name: "丈夫", color: "#718096"}, elder: { name: "长辈", color: "#975a16"},
sys: { name: "系统", color: "#b83280"},
};
function charInfo(key) { return CHARS[key] || CHAR_FALLBACK[key] || { name: key, color: "#8e2a5c"};}

const EXPR_LABEL = { normal: "日常", love: "心动", shy: "害羞", angry: "生气", shock: "震惊", smug: "得意", cry: "哭哭", cool: "推眼镜", gap: "反差", dress: "礼服", swim: "泳装", bar: "酒吧", wedding: "婚纱", pregnant: "孕期"};
const EXPR_FACE = { normal: "🙂", love: "😍", shy: "🥺", angry: "😤", shock: "😱", smug: "😏", cry: "😭", cool: "😎", gap: "🫣", dress: "👗", swim: "🏖️", bar: "🍸", wedding: "👰", pregnant: "🤰"};
const STAT_META = [
["favor", "💗 六人好感", (v) => fmtFavor(v), (v) => Math.min(100, v / 400)],
["xiuluo", "🔥 修罗场", (v) => v + "%", (v) => Math.min(100, v)],
["hot", "📈 热搜热度", (v) => "" + v, (v) => Math.min(100, v)],
["ren", "🧍 含人量", () => "999%", () => 100],
["lu", "💔 情敌破防", (v) => v + "%", (v) => Math.min(100, v)],
["wall", "🧱 挖墙角进度", (v) => v + "%", (v) => Math.min(100, v)],
["asset", "💰 资产曝光度", (v) => v + "/7", (v) => Math.min(100, v / 7 * 100)],
];
function fmtFavor(v) { return v >= 10000? (v / 10000).toFixed(1) + "万": "" + v;}
function emptyStats() { return { favor: 0, xiuluo: 0, hot: 0, lu: 0, asset: 0, wall: 0};}

const state = {
nodeId: null, stats: emptyStats(), adult: true, muted: false,
backlog: [], prevChar: null, finished: false, inGame: false,
typing: false, fullText: "", qte: null, cgOpen: false, cgClose: null, choicesOpen: false, suppressTapUntil: 0,
reduced: false, skipping: false, read: new Set(), currentWasRead: false,
chapter: null, chapterIdx: 0, chapterStart: "p01", ending: null, overlay: null,
};

/* ---------- 章节推断 ---------- */
function chapterNameOf(node) { // node.chapter 出现时取其名（字符串为主，容忍数字/对象）
const c = node && node.chapter;
if (!c && c !== 0) return null;
if (typeof c === "string") return c.trim() || null;
if (typeof c === "number" && CHAPTERS[c]) return CHAPTERS[c].title;
if (typeof c === "object") return c.title || c.name || null;
return null;
}
function chapterIdxFor(id, node) {
const exact = CHAPTERS.findIndex((ch) => ch.id === id);
if (exact >= 0) return exact;
const m = /^c([1-6])\d\d$/.exec(id || ""); // c1xx..c6xx
if (m) return Number(m[1]);
const name = chapterNameOf(node);
if (name) {
const byName = CHAPTERS.findIndex((ch) => name.includes(ch.short) || ch.title.includes(name));
if (byName >= 0) return byName;
}
return -1;
}
function currentChapterIdx() {
if (typeof state.chapterIdx === "number" && state.chapterIdx >= 0) return state.chapterIdx;
const idx = chapterIdxFor(state.nodeId, NODES[state.nodeId]);
return idx >= 0 ? idx : 0;
}
function chapterShortLabel() {
const name = state.chapter || CHAPTERS[currentChapterIdx()].title;
const m = /^[^《]+/.exec(name);
return (m ? m[0] : name).trim() || CHAPTERS[currentChapterIdx()].short;
}
let chapterToastTimer = null;
function showChapterToast(title) {
const el = $("chapterToast");
$("chapterToastTitle").textContent = title;
el.classList.remove("hidden");
el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
clearTimeout(chapterToastTimer);
chapterToastTimer = setTimeout(() => el.classList.add("hidden"), state.reduced ? 900 : 2450);
}

/* ---------- 结局图鉴（meinv.gallery = 已解锁 id 数组） ---------- */
function loadGallery() {
try {
const a = JSON.parse(localStorage.getItem(GALLERY_KEY));
return Array.isArray(a) ? a.filter((id) => ENDINGS.some((e) => e.id === id)) : [];
} catch (e) { return [];}
}
function endingMeta(id) { // 优先剧情数据里 ending 节点的 title/sub/cg，缺失用兜底名
for (const n of Object.values(NODES)) {
if (n.ending && n.ending.id === id) return Object.assign({}, ENDINGS.find((e) => e.id === id), n.ending);
}
return ENDINGS.find((e) => e.id === id) || { id, title: id};
}
function unlockEnding(id, announce) {
if (!id || !ENDINGS.some((e) => e.id === id)) return false;
const g = loadGallery();
if (g.includes(id)) return false;
g.push(id);
try { localStorage.setItem(GALLERY_KEY, JSON.stringify(g));} catch (e) {}
if (announce) toast("🏆 结局解锁：" + (endingMeta(id).title || id) + "（" + g.length + "/8）");
return true;
}

/* ---------- 存档（主+备份双槽；旧序章存档兼容） ---------- */
function snapshot() {
return { v: 3, nodeId: state.nodeId, stats: state.stats, adult: state.adult, muted: state.muted,
reduced: state.reduced, read: [...state.read].slice(-600),
backlog: state.backlog.slice(-200), prevChar: state.prevChar, finished: state.finished,
chapter: state.chapter, chapterIdx: state.chapterIdx, chapterStart: state.chapterStart,
ending: state.ending, ts: Date.now()};
}
function save() {
if (!state.nodeId &&!state.finished) return;
try {
const s = JSON.stringify(snapshot());
localStorage.setItem(SAVE_MAIN, s);
localStorage.setItem(SAVE_BAK, s);
} catch (e) { /* 存储不可用时静默 */}
}
function loadSave() {
for (const k of [SAVE_MAIN, SAVE_BAK]) {
try { const s = JSON.parse(localStorage.getItem(k)); if (s && (NODES[s.nodeId] || s.finished)) return s;} catch (e) {}
}
return null;
}
function savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify({ adult: state.adult, muted: state.muted, reduced: state.reduced}));} catch (e) {}}
document.addEventListener("visibilitychange", () => { if (document.hidden) save();});
window.addEventListener("beforeunload", save);

/* ---------- 音频 ---------- */
const bgm = new Audio("assets/bgm/main.mp3"); bgm.loop = true; bgm.volume = 0.35; bgm.preload = "auto";
const heartbeat = new Audio("assets/bgm/heartbeat.mp3"); heartbeat.loop = true; heartbeat.volume = 0.8;
const popSfx = new Audio("assets/bgm/pop.mp3"); popSfx.volume = 0.7;
const voiceEl = new Audio(); voiceEl.preload = "auto";
let audioUnlocked = false, voiceToken = 0;
const voiceCache = {};
function unlockAudio() {
if (audioUnlocked) return; audioUnlocked = true;
if (state.inGame &&!state.muted) bgm.play().catch(() => {});
}
document.addEventListener("pointerdown", unlockAudio, { once: false});
function duck(on) { bgm.volume = on? 0.12: 0.35;}
voiceEl.addEventListener("playing", () => duck(true));
voiceEl.addEventListener("ended", () => duck(false));
voiceEl.addEventListener("pause", () => duck(false));
function voiceFile(id) { // 清水模式必须播清水录音，不能只换文字
const n = NODES[id];
return (!state.adult && n && n.tx_clean)? id + "_clean": id;
}
function preloadVoice(id) {
if (!id || id === "END" || state.muted) return;
const f = voiceFile(id);
if (voiceCache[f]) return;
const a = new Audio("assets/voice/" + f + ".mp3"); a.preload = "auto"; voiceCache[f] = a;
}
function preloadAhead(id) {
let cur = id;
for (let i = 0; i < 3 && cur && cur!== "END"; i++) {
preloadVoice(cur);
const n = NODES[cur]; if (!n) break;
cur = n.next || (n.choices && n.choices[0] && n.choices[0].next);
}
}
function playVoice(id, retry) {
const token = ++voiceToken;
voiceEl.pause();
if (state.muted || state.skipping ||!id) return;
voiceEl.src = "assets/voice/" + voiceFile(id) + ".mp3";
const p = voiceEl.play();
if (p) p.catch(() => {
if (!retry && token === voiceToken && audioUnlocked) setTimeout(() => { if (token === voiceToken) playVoice(id, true);}, 350);
});
}
function playPop() { if (state.muted) return; try { popSfx.currentTime = 0; popSfx.play().catch(() => {});} catch (e) {}}
function setMuted(m) {
state.muted = m;
$("btnMute").textContent = m? "🔇": "🔊";
$("soundToggle").checked =!m;
if (m) { bgm.pause(); heartbeat.pause(); voiceEl.pause();}
else if (audioUnlocked && state.inGame) bgm.play().catch(() => {});
savePrefs(); save();
}

/* ---------- 立绘 / 背景（缺图占位） ---------- */
const imgCache = {}; // url -> true/false
function tryLoad(url) {
if (url in imgCache) return Promise.resolve(imgCache[url]? url: null);
return new Promise((res) => {
const im = new Image();
im.onload = () => { imgCache[url] = true; res(url);};
im.onerror = () => { imgCache[url] = false; res(null);};
im.src = url;
});
}
async function firstOk(urls) { for (const u of urls) { const r = await tryLoad(u); if (r) return r;} return null;}
function charCandidates(key, expr) {
/* dress/swim/bar/wedding/gap/cool -> <key>_<expr>.jpg|.png（jpg 优先，如 zhang_cool）；
   pregnant -> xu_pregnant.jpg|.png（即 <key>_pregnant）；均回退 <key>.jpg / <key>.png */
const base = ["assets/char/" + key + ".jpg", "assets/char/" + key + ".png"];
if (["gap", "cool", "dress", "swim", "bar", "wedding", "pregnant"].includes(expr)) {
return ["assets/char/" + key + "_" + expr + ".jpg", "assets/char/" + key + "_" + expr + ".png", ...base];
}
return base;
}
async function renderSlot(slot, key, expr, cls) {
slot.className = "char-slot" + (key? " show " + cls: "");
if (!key) { slot.innerHTML = ""; slot.dataset.sig = ""; return;}
const sig = key + "|" + (expr || "normal");
if (slot.dataset.sig === sig) return;
slot.dataset.sig = sig;
const ch = charInfo(key);
const url = await firstOk(charCandidates(key, expr));
if (slot.dataset.sig!== sig) return; // 已切到别人
if (url) slot.innerHTML = '<div class="char-card"><img alt="' + ch.name + '" src="' + url + '">' +
'<span class="char-name">' + ch.name + "</span></div>";
else {
const c = ch.color || "#8e2a5c";
slot.innerHTML = '<div class="char-card"><div class="char-placeholder" style="background:linear-gradient(165deg,' + c + 'dd,' + c + '66 60%,#1c0b2ecc)">' +
'<div class="ph-face">' + (EXPR_FACE[expr] || "🙂") + '</div><div class="ph-name">' + ch.name + "</div>" +
'<div class="ph-expr">' + (EXPR_LABEL[expr] || "日常") + (ch.age? " · " + ch.age + "岁": "") + '</div>' +
'<div class="ph-note">立绘素材待接入</div></div></div>';
}
}
let bgSig = "", bgFlip = false;
async function renderBg(bg) {
if (!bg || bg === bgSig) return;
const first = !bgSig; bgSig = bg;
$("bgLayer").className = "bg-" + bg;
const url = await firstOk(["assets/bg/" + bg + ".jpg"]);
if (bgSig!== bg) return;
if (!url) { // 新背景图未到位：露渐变兜底，别留上一章的图
$("bgImg").classList.remove("loaded"); $("bgImg2").classList.remove("loaded"); return;
}
bgFlip = !bgFlip;
const show = $(bgFlip? "bgImg": "bgImg2"), hide = $(bgFlip? "bgImg2": "bgImg");
show.src = url; show.classList.add("loaded"); hide.classList.remove("loaded");
if (!first &&!state.reduced) { const f = $("fadeFx"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");}
}

/* ---------- 特效 ---------- */
function burst(kind) {
if (state.reduced) return;
const layer = $("fxLayer");
const glyphs = kind === "sparkle"? ["✨", "⭐", "💫"]: ["💗", "💖", "💕", "❤️"];
for (let i = 0; i < 12; i++) {
const s = document.createElement("span");
s.className = kind === "sparkle"? "fx-spark": "fx-heart";
s.textContent = glyphs[i % glyphs.length];
s.style.left = 8 + Math.random() * 84 + "%";
s.style.bottom = 22 + Math.random() * 30 + "%";
s.style.fontSize = 18 + Math.random() * 30 + "px";
s.style.animationDelay = Math.random() * 0.35 + "s";
layer.appendChild(s); setTimeout(() => s.remove(), 2100);
}
}
function floater(text, small, delay) {
setTimeout(() => {
const f = document.createElement("div");
f.className = "floater" + (small? " small": "");
f.textContent = text;
f.style.top = 21 + Math.random() * 6 + "%"; // 避开QTE提示/立绘脸部
$("floaters").appendChild(f); setTimeout(() => f.remove(), 1700);
}, delay || 0);
}
function danmaku(list) {
if (state.reduced) return;
(list || []).forEach((t, i) => setTimeout(() => {
const d = document.createElement("div");
d.className = "dm"; d.textContent = t;
d.style.top = (i % 4) * 24 + Math.random() * 8 + "%";
d.style.animationDuration = 6.5 + Math.random() * 2.5 + "s";
$("danmaku").appendChild(d); setTimeout(() => d.remove(), 9500);
}, i * 650));
}
function toast(t) {
const el = $("toast"); el.textContent = t; el.classList.remove("hidden");
clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
}
function vibrate(p) { try { navigator.vibrate && navigator.vibrate(p);} catch (e) {}}

/* ---------- HUD / 数值 ---------- */
function statRowsHTML() {
return STAT_META.map(([k, name, fmt, pct]) => {
const v = k === "ren"? 999: (state.stats[k] || 0);
return '<div class="stat-row"><span class="stat-name">' + name + '</span><div class="stat-bar"><div class="stat-fill" style="width:' +
Math.max(0, Math.min(100, pct(v))) + '%"></div></div><span class="stat-val">' + fmt(v) + "</span></div>";
}).join("");
}
function updateHUD() {
$("hudFavor").textContent = fmtFavor(state.stats.favor);
$("hudXiuluo").textContent = state.stats.xiuluo + "%";
$("hudWall").textContent = state.stats.wall + "%";
const full = state.chapter || CHAPTERS[currentChapterIdx()].title;
$("hudChapter").textContent = chapterShortLabel();
$("hudChapter").title = full;
$("drawerChapter").textContent = full;
$("menuChapter").textContent = full;
$("drawerStats").innerHTML = statRowsHTML();
}
const FLOAT_LABEL = { favor: (v) => "💗 好感 +" + v, xiuluo: (v) => "🔥 修罗场 +" + v + "%", hot: (v) => "📈 热搜 +" + v,
lu: (v) => "💔 情敌破防 +" + v + "%", asset: (v) => "💰 资产曝光 +" + v, wall: (v) => "🧱 挖墙角 +" + v + "%"};
function applyStats(stats) {
if (!stats) return;
let delay = 0;
for (const [k, v] of Object.entries(stats)) {
if (!(k in state.stats)) continue;
state.stats[k] += v;
if (FLOAT_LABEL[k]) floater(FLOAT_LABEL[k](v), k!== "favor", delay);
delay += 420;
}
if (stats.favor) burst("hearts");
updateHUD();
}

/* ---------- 打字机 ---------- */
let typeTimer = null;
function nodeText(n) { return (!state.adult && n.tx_clean)? n.tx_clean: n.tx;}
function typeText(text, done) {
state.fullText = text;
if (state.reduced || state.skipping) {
state.typing = false; $("dialogueText").textContent = text;
if (done) done();
return;
}
state.typing = true;
const el = $("dialogueText"); el.textContent = "";
$("nextHint").style.visibility = "hidden";
let i = 0; clearInterval(typeTimer);
typeTimer = setInterval(() => {
i += 2; el.textContent = text.slice(0, i);
if (i >= text.length) finishTyping(done);
}, 26);
typeText._done = done;
}
function finishTyping(done) {
clearInterval(typeTimer); state.typing = false;
$("dialogueText").textContent = state.fullText;
const cb = done || typeText._done; typeText._done = null;
if (cb) cb();
}

/* ---------- QTE ---------- */
const QTE_CFG = { tap: { need: 12, time: 8000, hint: "👆 连点心跳！"}, hold: { need: 2200, time: 8000, hint: "✋ 长按稳住！"}, swipe: { need: 900, time: 8000, hint: "👉 滑动屏幕！"}};
function startQTE(node) {
const cfg = QTE_CFG[node.qte.kind] || QTE_CFG.tap;
const q = state.qte = { kind: node.qte.kind, need: cfg.need, got: 0, deadline: Date.now() + cfg.time, holding: false, lastX: null, lastY: null, done: false};
$("qteLayer").classList.remove("hidden");
$("qteHint").textContent = node.qte.label + " · " + cfg.hint;
if (!state.muted) { heartbeat.currentTime = 0; heartbeat.play().catch(() => {});}
vibrate([40, 60, 40]);
const tick = () => {
if (q.done) return;
const nowTick = Date.now(); if (q.kind === "hold" && q.holding) q.got += nowTick - q.lastTick; q.lastTick = nowTick;
const remain = Math.max(0, q.deadline - Date.now());
const pct = Math.min(1, q.got / q.need);
$("qteBarFill").style.width = pct * 100 + "%";
$("qteRingFg").style.strokeDashoffset = 326.7 * (1 - pct);
$("qteTimer").textContent = "剩余 " + (remain / 1000).toFixed(1) + "s · 零惩罚，好感照涨";
$("qteLayer").dataset.progress = pct.toFixed(2);
if (pct >= 1) return endQTE(true);
if (remain <= 0) return endQTE(false);
q.timer = setTimeout(tick, 50);
};
tick();
}
function cancelQTE() { // 重开/回标题时清掉旧QTE，防止它推进新局
const q = state.qte; if (!q) return;
q.done = true; clearTimeout(q.timer); state.qte = null;
heartbeat.pause(); $("qteLayer").classList.add("hidden");
}
function endQTE(success) {
const q = state.qte; if (!q || q.done) return; q.done = true;
clearTimeout(q.timer); heartbeat.pause();
$("qteLayer").classList.add("hidden");
burst("hearts"); playPop(); vibrate(success? [60, 40, 90]: 40);
toast(success? "💗 心跳爆表！好感夯爆了": "💗 没关系，她们更爱了");
const nodeId = state.nodeId, node = NODES[nodeId];
state.qte = null; state.suppressTapUntil = Date.now() + 1600;
setTimeout(() => {
if (!state.inGame || state.nodeId!== nodeId) return; // 已重开/离开则不推进
if (node.choices) showChoices(node); else advance();
}, 650);
}
(function bindQTE() {
const layer = $("qteLayer");
layer.addEventListener("pointerdown", (e) => {
e.preventDefault();
try { layer.setPointerCapture(e.pointerId); } catch (err) {}
const q = state.qte; if (!q) return;
q.holding = true; q.lastX = e.clientX; q.lastY = e.clientY;
if (q.kind === "tap") { q.got += 1; vibrate(18); burst("hearts");}
});
layer.addEventListener("pointermove", (e) => {
const q = state.qte; if (!q ||!q.holding || q.kind!== "swipe") return;
if (q.lastX!= null) q.got += Math.abs(e.clientX - q.lastX) + Math.abs(e.clientY - q.lastY);
q.lastX = e.clientX; q.lastY = e.clientY;
});
const up = () => { if (state.qte) state.qte.holding = false;};
layer.addEventListener("pointerup", up); layer.addEventListener("pointercancel", up);
})();

/* ---------- 选项 / 双人 CG ---------- */
function showChoices(node) {
state.choicesOpen = true;
const box = $("choices"); box.innerHTML = "";
box.classList.toggle("many", node.choices.length > 3); // 终章8选一双列紧凑, 手机不溢出
node.choices.forEach((c, idx) => {
const b = document.createElement("button");
b.className = "choice-btn";
b.innerHTML = '<span class="choice-no">' + (idx + 1) + "</span>";
b.appendChild(document.createTextNode(c.label));
b.onclick = (e) => { e.stopPropagation();
if (b.classList.contains("picked")) return;
playPop(); vibrate([35, 30, 55]); burst("hearts");
[...box.children].forEach((x) => { x.classList.toggle("picked", x === b); x.classList.toggle("faded", x!== b);});
state.backlog.push({ sp: "▶", tx: c.label});
state.choicesOpen = false; state.suppressTapUntil = Date.now() + 700;
setTimeout(() => { box.classList.add("hidden"); goto(c.next);}, state.reduced? 30: 280);};
box.appendChild(b);
});
box.classList.remove("hidden");
}
function showCG(node, done) {
state.cgOpen = true;
const ov = $("cgOverlay"), img = $("cgImg"), fb = $("cgFallback");
const pair = node.double.pair || (node.double.members || []).map((k) => charInfo(k).name).join(" × ") || "双人";
ov.classList.remove("hidden"); img.classList.add("hidden"); fb.classList.add("hidden");
$("cgCaption").textContent = node.double.caption || ("💞 " + pair + " 💞");
fb.querySelector(".cg-pair").textContent = pair;
const members = node.double.members || [];
const cgCandidates = [node.double.cg,
members.length === 2 ? "assets/cg/double_" + members[0] + "_" + members[1] + ".jpg" : null,
members.length === 2 ? "assets/cg/double_" + members[1] + "_" + members[0] + ".jpg" : null,
].filter(Boolean);
firstOk(cgCandidates).then((url) => {
if (url) { img.src = url; img.classList.remove("hidden");} else fb.classList.remove("hidden");
});
burst("hearts"); vibrate([60, 50, 120]);
let closed = false;
const close = () => { if (closed) return; closed = true; ov.classList.add("hidden"); state.cgOpen = false; state.cgClose = null; ov.onclick = null; state.suppressTapUntil = Date.now() + 500; done();};
state.cgClose = close;
ov.onclick = close;
setTimeout(close, 3800);
}

/* ---------- 节点推进 ---------- */
function speakerColor(n) {
const ch = n.who && n.who !== "none" ? charInfo(n.who) : null;
if (ch && ch.color) return "linear-gradient(90deg," + ch.color + ",#ff7a3d)";
return "";
}
const HEROINES = ["shen","lin","jiang","su","gu","tang","xu"];
const BG_COSTUME = { auction: "dress", banquet: "dress", wedding: "wedding", beach: "swim", onsen: "swim", bar: "bar" };
function costumeExpr(node, who, expr) { // 场景服装优先于情绪expr: 晚宴礼服/婚礼婚纱/海岛泳装, 孕期保留, 许曼柔温泉岸上不下水保留原expr
if (!HEROINES.includes(who) || expr === "pregnant") return expr;
if (node.bg === "onsen" && who === "xu") return expr;
return BG_COSTUME[node.bg] || expr;
}
function renderChars(node) {
$("stage").dataset.mode = (node.double && node.double.members)? "double": "single";
const zoom = node.qte? " zoom": "";
const L = $("slotLeft"), C = $("slotCenter"), R = $("slotRight");
if (node.double && node.double.members) {
const [a, b] = node.double.members;
const memberExpr = ["gap", "dress", "swim", "bar", "wedding", "pregnant"].includes(node.expr) ? node.expr : "love";
renderSlot(L, a, costumeExpr(node, a, memberExpr), "focus" + zoom);
renderSlot(R, b, costumeExpr(node, b, memberExpr), "focus" + zoom);
if (node.who && node.who!== "none") renderSlot(C, node.who, node.expr, "focus" + zoom);
else renderSlot(C, null);
state.prevChar = b;
return;
}
const who = node.who && node.who!== "none" && node.who!== "sys"? node.who: null; // sys 系统无立绘, 按旁白处理不出占位卡
if (who) {
renderSlot(C, who, costumeExpr(node, who, node.expr || "normal"), "focus" + zoom);
if (state.prevChar && state.prevChar!== who) renderSlot(L, state.prevChar, costumeExpr(node, state.prevChar, "normal"), "dim");
else renderSlot(L, null);
renderSlot(R, null);
state.prevChar = who;
} else {
if (state.prevChar) renderSlot(C, state.prevChar, costumeExpr(node, state.prevChar, node.expr || "normal"), "dim" + zoom);
else renderSlot(C, null);
renderSlot(L, null); renderSlot(R, null);
}
}
function enter(id, fresh) {
const node = NODES[id]; if (!node) return;
state.nodeId = id; state.finished = false;
/* 章节跟踪：node.chapter 出现时更新并存档；章节切换时大标题 toast */
const prevChapter = state.chapter, prevIdx = state.chapterIdx;
const idx = chapterIdxFor(id, node);
if (idx >= 0) { state.chapterIdx = idx; state.chapterStart = CHAPTERS[idx].id;}
const named = chapterNameOf(node);
if (named) state.chapter = named;
else if (idx >= 0) state.chapter = CHAPTERS[idx].title;
else if (!state.chapter) state.chapter = CHAPTERS[state.chapterIdx || 0].title;
if (idx >= 0 && idx !== prevIdx) state.ending = null; // 进新章清掉上一章结局
if (node.ending && node.ending.id) {
state.ending = node.ending;
unlockEnding(node.ending.id, !!fresh);
}
if (fresh && state.chapter && state.chapter !== prevChapter) showChapterToast(state.chapter);
state.currentWasRead = state.read.has(id);
if (fresh) state.read.add(id);
if (state.skipping && (node.choices || node.qte || node.ending || (idx >= 0 && idx !== prevIdx) || (node.double && node.double.all) ||!state.currentWasRead)) stopSkip(true);
const dlg = $("dialogue"); dlg.classList.remove("dlg-in"); void dlg.offsetWidth; dlg.classList.add("dlg-in");
$("choices").classList.add("hidden"); state.choicesOpen = false;
renderBg(node.bg);
renderChars(node);
const tag = $("speakerTag");
tag.textContent = node.sp || "旁白";
tag.className = node.sp? "": "narration";
tag.style.background = node.sp? speakerColor(node): "";
if (fresh) {
applyStats(node.stats);
state.backlog.push({ sp: node.sp || "旁白", tx: nodeText(node)});
if (node.fx === "hearts") burst("hearts");
if (node.fx === "sparkle") burst("sparkle");
if ((node.fx === "shake" || node.fx === "shock") &&!state.reduced) { $("stage").classList.remove("shake"); void $("stage").offsetWidth; $("stage").classList.add("shake"); vibrate(50);}
if (node.fx === "stamp") { const s = $("stamp"); s.classList.remove("hidden"); burst("hearts"); vibrate([70, 40, 70]); setTimeout(() => s.classList.add("hidden"), 1800);}
danmaku(node.dm);
}
updateHUD(); save(); preloadAhead(id);
const begin = () => {
playVoice(id);
typeText(nodeText(node), () => {
if (node.qte) startQTE(node);
else if (node.choices) showChoices(node);
else $("nextHint").style.visibility = "visible";
});
};
if (fresh && node.double && node.double.all) showCG(node, begin);
else begin();
}
function goto(id) { if (id === "END") return showEnding(); enter(id, true);}
function advance() {
const node = NODES[state.nodeId]; if (!node) return;
if (node.choices) { showChoices(node); return;}
if (node.next) goto(node.next);
}
function onStageTap(e) {
if (!state.inGame || state.overlay || state.cgOpen || state.qte || state.choicesOpen || Date.now() < state.suppressTapUntil) return;
if (e.target.closest("button,aside,#hud,#choices")) return;
unlockAudio();
if (state.skipping) { stopSkip(); return;}
if (state.typing) { finishTyping(); return;}
advance();
}
$("stage").addEventListener("click", onStageTap);
/* ---------- 快进已读 ---------- */
let skipTimer = null;
function stopSkip(silent) {
if (!state.skipping) return;
state.skipping = false; clearInterval(skipTimer); skipTimer = null;
$("skipBadge").classList.add("hidden"); $("btnSkip").classList.remove("on");
if (!silent) toast("⏩ 快进已停止");
}
function startSkip() {
if (!state.inGame || state.qte || state.choicesOpen || state.cgOpen) { toast("现在不能快进"); return;}
const node = NODES[state.nodeId];
if (!node || node.choices || node.qte) { toast("当前节点需手动操作"); return;}
if (!state.currentWasRead) { toast("⏩ 当前未读，快进只跳已读剧情"); return;}
state.skipping = true; voiceEl.pause();
$("skipBadge").classList.remove("hidden"); $("btnSkip").classList.add("on");
toast("⏩ 快进已读中（F 停止）");
clearInterval(skipTimer);
skipTimer = setInterval(() => {
if (!state.skipping) return;
const n = NODES[state.nodeId];
if (!n || state.qte || state.choicesOpen || state.cgOpen || n.choices || n.qte ||!state.currentWasRead) { stopSkip(true); return;}
if (state.typing) { finishTyping(); return;}
if (n.next) goto(n.next); else stopSkip(true);
}, 110);
}
function toggleSkip() { state.skipping? stopSkip(): startSkip();}

/* ---------- 章节选择 / 结局图鉴 ---------- */
function openOverlay(kind) { // kind: "chapter" | "gallery"；底层屏（标题/结算/游戏）保持原样，返回即恢复
closePanels();
state.overlay = kind;
if (kind === "chapter") renderChapterList(); else renderGallery();
$("chapterScreen").classList.toggle("hidden", kind !== "chapter");
$("galleryScreen").classList.toggle("hidden", kind !== "gallery");
$(kind === "chapter" ? "chapterScreen" : "galleryScreen").scrollTop = 0;
}
function closeOverlay() {
state.overlay = null;
$("chapterScreen").classList.add("hidden");
$("galleryScreen").classList.add("hidden");
}
function renderChapterList() {
const cur = currentChapterIdx();
$("chapterList").innerHTML = CHAPTERS.map((ch, i) => {
const open = !!NODES[ch.id];
const isCur = i === cur && (state.inGame || state.finished);
return '<button class="chapter-row' + (isCur ? " current" : "") + (open ? "" : " locked") +
'" data-chapter="' + ch.id + '"><span class="ch-no">' + ch.no + '</span><span class="ch-main">' +
'<span class="ch-title">' + ch.title + '</span><span class="ch-sub">' +
(open ? (isCur ? "当前章节 · 点按重玩本章" : "从本章开始 · 数值重置") : "合并后自动开放") +
'</span></span><span class="ch-badge">' + (open ? (isCur ? "当前" : "开始") : "待开放") + "</span></button>";
}).join("");
$("chapterList").querySelectorAll(".chapter-row").forEach((b) => {
b.onclick = () => startChapter(b.dataset.chapter);
});
}
function renderGallery() {
const unlocked = loadGallery();
$("galleryCount").textContent = "已解锁 " + unlocked.length + " / " + ENDINGS.length +
(unlocked.length === ENDINGS.length ? " · 八结局全收集，夯爆了！" : " · 到达结局节点自动解锁");
$("galleryGrid").innerHTML = ENDINGS.map((e) => {
const has = unlocked.includes(e.id);
const meta = endingMeta(e.id);
return '<div class="gallery-card' + (has ? "" : " locked") + '" data-ending="' + e.id + '">' +
'<div class="gallery-thumb">' + (has
? '<span class="g-heart">💞</span><span class="g-note">结局 CG · 素材待接入</span>'
: '<span class="g-heart">?</span><span class="g-note">未解锁</span>') + "</div>" +
'<div class="gallery-title">' + (has ? (meta.title || e.title) : "???") + "</div>" +
'<div class="gallery-sub">' + (has ? (meta.sub || "") : "尚未到达的结局") + "</div></div>";
}).join("");
ENDINGS.forEach((e) => { // 已解锁才露 CG：ending.cg 优先，其次 assets/cg/ending_<id>.jpg
if (!unlocked.includes(e.id)) return;
const meta = endingMeta(e.id);
firstOk([meta.cg, "assets/cg/ending_" + e.id + ".jpg"].filter(Boolean)).then((url) => {
if (!url) return;
const card = $("galleryGrid").querySelector('[data-ending="' + e.id + '"] .gallery-thumb');
if (card) card.innerHTML = '<img alt="' + (meta.title || e.title) + '" src="' + url + '">';
});
});
}

/* ---------- 面板 / 存档 ---------- */
const PANELS = ["drawer", "menuPanel", "backlogPanel"];
function anyPanelOpen() { return PANELS.some((id) =>!$(id).classList.contains("hidden"));}
function closePanels() { PANELS.forEach((id) => $(id).classList.add("hidden"));}
function togglePanel(id) {
const willOpen = $(id).classList.contains("hidden");
closePanels();
if (willOpen) $(id).classList.remove("hidden");
return willOpen;
}
function openBacklog() {
$("backlogList").innerHTML = state.backlog.map((b) =>
'<p><span class="bl-sp">' + b.sp + "</span> " + b.tx + "</p>").join("") || "<p>暂无记录</p>";
if (togglePanel("backlogPanel")) { const p = $("backlogPanel"); p.scrollTop = p.scrollHeight;}
}
function manualSave() {
if (!state.inGame &&!state.finished) { toast("还没开始游戏"); return;}
save(); vibrate(30); toast("💾 已手动存档");
}

/* ---------- 键盘快捷键 ---------- */
document.addEventListener("keydown", (e) => {
if (e.metaKey || e.ctrlKey || e.altKey) return;
const tag = (e.target && e.target.tagName) || "";
if (tag === "INPUT" || tag === "TEXTAREA") return;
const code = e.code;
if (code === "Escape") {
e.preventDefault();
if (state.overlay) closeOverlay();
else if (state.cgOpen && state.cgClose) state.cgClose();
else if (anyPanelOpen()) closePanels();
else if (state.skipping) stopSkip();
else if (state.inGame) togglePanel("menuPanel");
return;
}
if (code === "KeyM") { setMuted(!state.muted); toast(state.muted? "🔇 已静音": "🔊 声音开"); return;}
if (state.overlay) return; // 章节/图鉴屏打开时空格等不推进、不开局
if (!state.inGame) {
if ((code === "Space" || code === "Enter") &&!$("titleScreen").classList.contains("hidden")) {
e.preventDefault(); const sv = loadSave(); sv? startGame(sv): startGame(null);
}
return;
}
if (code === "KeyS") { manualSave(); return;}
if (code === "KeyH" || code === "KeyB") { openBacklog(); return;}
if (code === "KeyF") { toggleSkip(); return;}
if (state.choicesOpen && ["Digit1","Digit2","Digit3","Digit4","Digit5","Digit6","Digit7","Digit8"].includes(code)) {
const btn = $("choices").children[Number(code.slice(-1)) - 1];
if (btn) btn.click();
return;
}
if (code === "Space" || code === "Enter" || code === "ArrowRight" || code === "ArrowDown") {
e.preventDefault();
if (e.repeat && code!== "Space") return;
unlockAudio();
if (state.cgOpen && state.cgClose) { state.cgClose(); return;}
if (anyPanelOpen()) { if (code === "Space" || code === "Enter") closePanels(); return;}
if (state.qte) {
if (code === "Space" &&!e.repeat) {
const q = state.qte; q.holding = true;
if (q.kind === "tap") { q.got += 1; vibrate(18); burst("hearts");}
}
return;
}
if (state.choicesOpen) return;
if (state.skipping) { stopSkip(); return;}
if (state.typing) finishTyping(); else advance();
}
});
document.addEventListener("keyup", (e) => {
if (e.code === "Space" && state.qte) state.qte.holding = false;
});

/* ---------- 结算 ---------- */
function showEnding() {
stopSkip(true);
$("chapterToast").classList.add("hidden");
state.finished = true; state.inGame = false;
const ending = state.ending && state.ending.id ? endingMeta(state.ending.id) : null;
if (ending) unlockEnding(ending.id, false);
save();
const idx = currentChapterIdx();
$("endingKicker").textContent = ending ? "结局达成" : (CHAPTERS[idx].short + "完");
$("endingTitle").textContent = ending ? (ending.title || "结局") :
(idx === 0 ? "六人好感 · 夯爆了" : CHAPTERS[idx].title + " · 完");
const sub = $("endingSub");
sub.textContent = ending ? (ending.sub || "") : "";
sub.classList.toggle("hidden", !(ending && ending.sub));
const cgWrap = $("endingCgWrap"), cgImg = $("endingCg"), cgFb = $("endingCgFallback");
cgWrap.classList.toggle("hidden", !ending);
if (ending) {
cgImg.classList.add("hidden"); cgFb.classList.remove("hidden");
firstOk([ending.cg, "assets/cg/ending_" + ending.id + ".jpg"].filter(Boolean)).then((url) => {
if (!url || !state.finished) return;
cgImg.src = url; cgImg.alt = ending.title || "";
cgImg.classList.remove("hidden"); cgFb.classList.add("hidden");
});
}
$("endingPreviewWrap").classList.toggle("hidden", !!ending || idx !== 0);
$("endingFavor").innerHTML = "六人好感合计 <b>" + fmtFavor(state.stats.favor) + "</b> · 含人量 999%";
voiceEl.pause(); heartbeat.pause();
$("endingStats").innerHTML = statRowsHTML();
const next = CHAPTERS[idx + 1];
$("btnNextChapter").classList.toggle("hidden", !next); // 终章无下一章
if (next) $("btnNextChapter").textContent = "下一章 · " + next.title;
$("endingScreen").scrollTop = 0;
$("endingScreen").classList.remove("hidden");
burst("hearts"); playPop(); vibrate([80, 60, 140]);
}

/* ---------- 开局 / 继续 / 章节开始 / 重玩本章 ---------- */
function enterStage() {
stopSkip(true); cancelQTE(); closePanels(); closeOverlay();
unlockAudio();
$("titleScreen").classList.add("hidden");
$("endingScreen").classList.add("hidden");
$("hud").classList.remove("hidden");
$("dialogue").classList.remove("hidden");
state.inGame = true;
if (!state.muted) bgm.play().catch(() => {});
}
function startChapter(chapterId) { // 从任意章开始：重置数值，保留成人/静音/减弱动效/已读
const idx = CHAPTERS.findIndex((ch) => ch.id === chapterId);
const id = idx >= 0 ? CHAPTERS[idx].id : chapterId;
if (!NODES[id]) { toast("📖 " + (idx >= 0 ? CHAPTERS[idx].title : id) + " 数据待合并，合并后自动开放"); return false;}
enterStage();
state.stats = emptyStats(); state.backlog = []; state.prevChar = null; state.finished = false;
state.ending = null; state.chapter = null; // 让 enter 触发章节大标题
state.chapterIdx = idx >= 0 ? idx : 0; state.chapterStart = id;
state.currentWasRead = state.read.has(id);
updateHUD(); enter(id, true);
return true;
}
function startGame(restore) {
if (!restore) return startChapter(STORY.start || "p01");
enterStage();
state.nodeId = restore.nodeId; state.stats = Object.assign(emptyStats(), restore.stats);
state.adult = restore.adult!== false; state.backlog = restore.backlog || [];
state.prevChar = restore.prevChar || null;
state.read = new Set(restore.read || []);
state.chapter = restore.chapter || null; // 旧存档无此字段：下面按 nodeId 推断
state.ending = restore.ending || null;
const idx = typeof restore.chapterIdx === "number" ? restore.chapterIdx
: chapterIdxFor(restore.nodeId, NODES[restore.nodeId]);
state.chapterIdx = idx >= 0 ? idx : 0;
state.chapterStart = restore.chapterStart || CHAPTERS[state.chapterIdx].id;
if (!state.chapter) state.chapter = CHAPTERS[state.chapterIdx].title;
if (typeof restore.reduced === "boolean") setReduced(restore.reduced, true);
syncAdultUI(); setMuted(!!restore.muted);
if (restore.finished) { updateHUD(); showEnding(); return;} // 旧 finished 存档 -> 结算屏，可点下一章
enter(restore.nodeId, false);
}
function backToTitle() {
stopSkip(true); cancelQTE(); closePanels(); closeOverlay();
$("chapterToast").classList.add("hidden");
save(); state.inGame = false;
voiceEl.pause(); heartbeat.pause();
$("menuPanel").classList.add("hidden");
$("endingScreen").classList.add("hidden");
$("hud").classList.add("hidden"); $("dialogue").classList.add("hidden");
$("choices").classList.add("hidden"); $("qteLayer").classList.add("hidden");
$("titleScreen").classList.remove("hidden");
refreshContinue();
}
function refreshContinue() { $("btnContinue").classList.toggle("hidden",!loadSave());}

/* ---------- 减弱动效 ---------- */
function setReduced(on, silent) {
state.reduced = !!on;
document.body.classList.toggle("reduced", state.reduced);
$("reducedToggle").checked = state.reduced;
savePrefs(); save();
if (!silent) toast(state.reduced? "🌙 减弱动效：开（粒子/转场关）": "✨ 减弱动效：关");
}

/* ---------- UI 绑定 ---------- */
function syncAdultUI() { $("adultToggle").checked = state.adult; $("adultToggleMenu").checked = state.adult;}
function setAdult(on) {
state.adult = on; syncAdultUI(); savePrefs(); save();
const node = NODES[state.nodeId];
if (state.inGame && node &&!state.qte &&!state.cgOpen) { // 立即刷新当前台词+配音
state.fullText = nodeText(node);
if (state.typing) finishTyping(); // 触发 QTE/选项，不能清掉回调
else {
$("dialogueText").textContent = state.fullText;
if (!node.choices) $("nextHint").style.visibility = "visible";
}
playVoice(state.nodeId); // 按成人/清水模式重播当前句
preloadAhead(state.nodeId);
}
toast(on? "成人内容：开": "成人内容：关（清水版）");
}
$("adultToggle").addEventListener("change", (e) => setAdult(e.target.checked));
$("adultToggleMenu").addEventListener("change", (e) => setAdult(e.target.checked));
$("soundToggle").addEventListener("change", (e) => setMuted(!e.target.checked));
$("reducedToggle").addEventListener("change", (e) => setReduced(e.target.checked));
$("btnSave").onclick = () => manualSave();
$("btnSkip").onclick = (e) => { e.stopPropagation(); unlockAudio(); toggleSkip();};
$("btnMute").onclick = () => setMuted(!state.muted);
$("btnStart").onclick = () => startGame(null);
$("btnContinue").onclick = () => { const s = loadSave(); if (s) startGame(s);};
$("btnTitleChapters").onclick = () => openOverlay("chapter");
$("btnTitleGallery").onclick = () => openOverlay("gallery");
$("btnMenuChapters").onclick = () => openOverlay("chapter");
$("btnMenuGallery").onclick = () => openOverlay("gallery");
$("btnChapterClose").onclick = closeOverlay;
$("btnGalleryClose").onclick = closeOverlay;
$("btnNextChapter").onclick = () => {
const next = CHAPTERS[currentChapterIdx() + 1];
if (next) startChapter(next.id);
};
$("btnEndingChapters").onclick = () => openOverlay("chapter");
$("btnEndingGallery").onclick = () => openOverlay("gallery");
$("btnAgain").onclick = () => startChapter(CHAPTERS[currentChapterIdx()].id);
$("btnEndingTitle").onclick = backToTitle;
$("btnRestart").onclick = () => { $("menuPanel").classList.add("hidden"); startChapter(CHAPTERS[currentChapterIdx()].id);};
$("btnTitle").onclick = backToTitle;
$("btnReplay").onclick = (e) => { e.stopPropagation(); unlockAudio(); playVoice(state.nodeId);};
$("btnDrawer").onclick = () => { updateHUD(); togglePanel("drawer");};
$("btnMenu").onclick = () => togglePanel("menuPanel");
$("btnBacklog").onclick = openBacklog;
document.querySelectorAll(".panel-close").forEach((b) => b.onclick = () => $(b.dataset.close).classList.add("hidden"));
document.addEventListener("click", (e) => {
const b = e.target.closest && e.target.closest("button");
if (b) setTimeout(() => b.blur(), 0);
});

/* ---------- 初始化 ---------- */
function makeParticles(layer, count) {
for (let i = 0; i < count; i++) {
const p = document.createElement("span");
const kind = i % 5;
if (kind === 3 || kind === 4) { // 爱心 / 金粉
p.className = "particle heart" + (kind === 4? " gold": "");
p.textContent = kind === 4? "✦": "♥";
p.style.fontSize = 10 + Math.random() * 15 + "px";
} else {
p.className = "particle";
const s = 4 + Math.random() * 9;
p.style.width = p.style.height = s + "px";
}
p.style.left = Math.random() * 100 + "%";
p.style.setProperty("--sway", (Math.random() * 56 - 28) + "px");
p.style.animationDuration = 8 + Math.random() * 9 + "s";
p.style.animationDelay = -Math.random() * 14 + "s";
layer.appendChild(p);
}
}
(function init() {
const wide = window.innerWidth >= 900;
makeParticles($("particles"), wide? 22: 14);
makeParticles($("titleParticles"), wide? 18: 12);
// 对话框/HUD 高度变量：选项、立绘、面板据此避让
const syncVars = () => {
const st = $("stage").style;
st.setProperty("--dlgH", $("dialogue").offsetHeight + "px");
st.setProperty("--hudH", ($("hud").offsetHeight || 64) + "px");
};
if (window.ResizeObserver) { new ResizeObserver(syncVars).observe($("dialogue")); new ResizeObserver(syncVars).observe($("hud"));}
window.addEventListener("resize", syncVars); syncVars();
// 海报
firstOk(["assets/poster.jpg"]).then((url) => { if (url) { const im = $("posterImg"); im.src = url; im.classList.add("loaded");}});
// 偏好：存档优先，其次 prefs
const s = loadSave();
let prefReduced = null;
try { const p = JSON.parse(localStorage.getItem(PREFS));
if (p) { if (!s) { state.adult = p.adult!== false; state.muted =!!p.muted;} if (typeof p.reduced === "boolean") prefReduced = p.reduced;}
} catch (e) {}
if (s) { state.adult = s.adult!== false; state.muted =!!s.muted;
state.read = new Set(s.read || []);
state.chapter = s.chapter || null; state.ending = s.ending || null;
const sIdx = typeof s.chapterIdx === "number" ? s.chapterIdx : chapterIdxFor(s.nodeId, NODES[s.nodeId]);
state.chapterIdx = sIdx >= 0 ? sIdx : 0;
state.chapterStart = s.chapterStart || CHAPTERS[state.chapterIdx].id;
if (!state.chapter) state.chapter = CHAPTERS[state.chapterIdx].title;
if (typeof s.reduced === "boolean") prefReduced = s.reduced;}
if (prefReduced === null) prefReduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
setReduced(prefReduced, true);
syncAdultUI(); setMuted(state.muted); updateHUD(); refreshContinue();
})();

window.MEINV = { state, goto, enter, startGame, startChapter, openOverlay, closeOverlay,
loadGallery, unlockEnding, CHAPTERS, ENDINGS, toggleSkip, stopSkip, manualSave, setReduced, version: "full-chapters-1"};
