"use strict";
/* 《我叫ZWJ》全本引擎（序章+六章）— 纯静态，素材缺失自动占位兜底
   章节首节点 p01/c101/c201/c301/c401/c501/c601；节点可带 chapter / ending{id,title,sub,cg}；
   终章末节点 next="END"。新章节数据未合并时章节入口显示「即将开放」，合并后自动生效。 */
const STORY = window.STORY || { nodes: {}, characters: {}, start: "p01"};
const NODES = STORY.nodes, CHARS = STORY.characters || {};
const $ = (id) => document.getElementById(id);
const SAVE_MAIN = "meinv.save.main", SAVE_BAK = "meinv.save.bak", SAVE_MANUAL = "meinv.save.manual", PREFS = "meinv.prefs", GALLERY_KEY = "meinv.gallery", ALBUM_KEY = "meinv.album";

const CHAPTERS = [
{ id: "p01", no: "序", short: "序章", title: "序章《严肃躺平》"},
{ id: "c101", no: "一", short: "第一章", title: "第一章《相亲修罗场》"},
{ id: "c201", no: "二", short: "第二章", title: "第二章《拍卖会一个亿》"},
{ id: "c301", no: "三", short: "第三章", title: "第三章《酒吧之夜》"},
{ id: "c401", no: "四", short: "第四章", title: "第四章《旅游艳遇》"},
{ id: "c501", no: "五", short: "第五章", title: "第五章《豪门晚宴》"},
{ id: "c601", no: "终", short: "终章", title: "终章《四人求婚·全员撑场》"},
];
const ENDINGS = [
{ id: "shen", title: "沈清晏结局"}, { id: "lin", title: "林晚晴结局"},
{ id: "jiang", title: "姜星遥·巡演之约"}, { id: "su", title: "苏小满·合作帝国"},
{ id: "gu", title: "顾令仪·律所合伙人"}, { id: "tang", title: "唐小棠结局"},
{ id: "xu", title: "许曼柔结局"}, { id: "all", title: "四人全都要结局"},
];
/* 新 who 角色兜底名/色（characters 数据合并后以数据为准） */
const CHAR_FALLBACK = {
gold: { name: "金主", color: "#b7791f"}, bro: { name: "兄弟", color: "#2f855a"},
auctioneer: { name: "拍卖师", color: "#553c9a"}, chairman: { name: "董事长", color: "#4a5568"},
boss: { name: "老板", color: "#4a5568"},
singer: { name: "歌手", color: "#d53f8c"}, tourist: { name: "游客", color: "#dd6b20"},
husband: { name: "丈夫", color: "#718096"}, elder: { name: "长辈", color: "#975a16"},
sys: { name: "系统", color: "#b83280"}, buddy: { name: "陈大炮", color: "#2f855a"}, mate: { name: "赵天豪", color: "#975a16"},
};
function charInfo(key) { return CHARS[key] || CHAR_FALLBACK[key] || { name: key, color: "#8e2a5c"};}

const EXPR_LABEL = { normal: "日常", love: "心动", shy: "害羞", angry: "生气", shock: "震惊", smug: "得意", cry: "哭哭", cool: "推眼镜", gap: "反差", dress: "礼服", swim: "泳装", bar: "酒吧", wedding: "婚纱", pregnant: "孕期"};
const EXPR_FACE = { normal: "🙂", love: "😍", shy: "🥺", angry: "😤", shock: "😱", smug: "😏", cry: "😭", cool: "😎", gap: "🫣", dress: "👗", swim: "🏖️", bar: "🍸", wedding: "👰", pregnant: "🤰"};
const STAT_META = [
["favor", "♥ 好感（分级）", (v) => fmtFavor(v), (v) => Math.min(100, v / 400)],
["xiuluo", "✸ 修罗场", (v) => (v % 100) + "/100 · 救场×" + rescueAvailable(), (v) => v % 100],
["hot", "↗ 热搜热度", (v) => "" + v, (v) => Math.min(100, v)],
["ren", "🧍 含人量", () => "999%", () => 100],
["lu", "💔 情敌破防", (v) => v + "%", (v) => Math.min(100, v)],
["wall", "🧱 挖墙角进度", (v) => v + "%", (v) => Math.min(100, v)],
["asset", "💰 资产曝光度", (v) => v + "/7", (v) => Math.min(100, v / 7 * 100)],
];
function fmtFavor(v) { return v >= 10000? (v / 10000).toFixed(1) + "万": "" + v;}
function emptyStats() { return { favor: 0, xiuluo: 0, hot: 0, lu: 0, asset: 0, wall: 0};}

const state = {
nodeId: null, stats: emptyStats(), muted: false,
backlog: [], prevChar: null, finished: false, inGame: false,
typing: false, fullText: "", qte: null, cgOpen: false, cgClose: null, choicesOpen: false, suppressTapUntil: 0,
reduced: false, skipping: false, read: new Set(), currentWasRead: false,
chapter: null, chapterIdx: 0, chapterStart: "p01", ending: null, overlay: null,
touch: null, chatOpen: false, introOpen: false, touchCounts: {},
flags: {}, inbox: { pending: [], done: {}, firstReplyWho: null, firstReplyNode: null, contacts: [], groupUnlocked: false },
chatState: null, touchRewarded: [], rescueUsed: 0, sceneSeq: 0,
};
function rescueEarned() { return Math.floor(Math.max(0, state.stats.xiuluo || 0) / 100); }
function rescueAvailable() { return Math.max(0, rescueEarned() - (state.rescueUsed || 0)); }
/* v8收件箱锁定:认识并加微信(chat节点到达)后逐步解锁联系人,群聊建群后出现;旧存档按pending/done/章节/read推断 */
const CONTACT_ORDER = ["buddy","shen","tang","lin","gu","jiang","su","xu"];
function emptyInbox() { return { pending: [], done: {}, firstReplyWho: null, firstReplyNode: null, contacts: [], groupUnlocked: false }; }
function normalizeInbox(inbox, chapterIdx, readSet) {
const ib = Object.assign(emptyInbox(), inbox || {});
ib.pending = Array.isArray(ib.pending) ? ib.pending.filter((x) => NODES[x]) : [];
ib.done = ib.done && typeof ib.done === "object" ? ib.done : {};
ib.contacts = Array.isArray(ib.contacts) ? ib.contacts.filter((x) => CONTACT_ORDER.includes(x)) : [];
const seen = new Set([...ib.pending, ...Object.keys(ib.done)]);
for (const mid of seen) { const nd = NODES[mid];
  if (nd && nd.chat && nd.chat.members) for (const m of nd.chat.members) if (!ib.contacts.includes(m)) ib.contacts.push(m);
  if (nd && nd.chat && nd.chat.group) ib.groupUnlocked = true; }
if (readSet) for (const mid of ["m02","m37","m07","m12","m17","m22","m27","m32","y40g"]) if (readSet.has(mid)) {
  const nd = NODES[mid]; if (nd && nd.chat) { for (const m of nd.chat.members || []) if (!ib.contacts.includes(m)) ib.contacts.push(m);
  if (nd.chat.group) ib.groupUnlocked = true; } }
/* v10旧存档迁移:按章节推断已认识联系人(序沈+死党/一唐林/二顾/三姜苏/四许+群聊) */
const MIGRATE = [["buddy","shen"],["tang","lin"],["gu"],["jiang","su"],["xu"]];
for (let ci = 0; ci <= Math.min(chapterIdx || 0, 4); ci++) for (const m of MIGRATE[ci]) if (!ib.contacts.includes(m)) ib.contacts.push(m);
if ((chapterIdx || 0) >= 4) ib.groupUnlocked = true;
ib.contacts = CONTACT_ORDER.filter((x) => ib.contacts.includes(x));
return ib;
}
function unlockChatContacts(id, node) {
state.inbox = normalizeInbox(state.inbox, state.chapterIdx, null);
const members = (node && node.chat && node.chat.members) || [];
let added = [];
for (const m of members) if (CONTACT_ORDER.includes(m) && !state.inbox.contacts.includes(m)) { state.inbox.contacts.push(m); added.push(m); }
state.inbox.contacts = CONTACT_ORDER.filter((x) => state.inbox.contacts.includes(x));
if (node && node.chat && node.chat.group && !state.inbox.groupUnlocked) { state.inbox.groupUnlocked = true; added.push("group"); }
if (added.length) toast(added.includes("group") ? "💬 群聊「躺平保卫战」已创建" : "💬 已添加微信：" + added.map((x) => charInfo(x).name).join("、"));
return added;
}
function inboxMeta() {
state.inbox = normalizeInbox(state.inbox, state.chapterIdx, null);
return { contacts: CONTACT_ORDER.map((who) => ({ who, name: charInfo(who).name, unlocked: state.inbox.contacts.includes(who) })),
  groupUnlocked: !!state.inbox.groupUnlocked };
}
function overloadActive() { return state.stats.favor >= 30000 || (state.rescueUsed || 0) >= 2; }
function flagText(spec, fallback) {
if (!spec) return fallback;
const v = state.flags[spec.flag];
return (spec.map && spec.map[v]) || spec.default || fallback;
}
function nodeTextByFlag(n) { return flagText(n && n.txByFlag, null); }
/* v9真分支:累计计数器存flags(旧存档兼容),routes条件门按旗标/计数/数值/主导风格分流 */
function condMet(cond) {
if (!cond) return true;
if (cond.default) return true;
if (cond.flag) return cond.eq === undefined ? !!state.flags[cond.flag] : state.flags[cond.flag] === cond.eq;
if (cond.counter) return (Number(state.flags[cond.counter]) || 0) >= (cond.gte || 1);
if (cond.stat) return (Number(state.stats[cond.stat]) || 0) >= (cond.gte || 0);
if (cond.dominant) { const ks = cond.dominant; let best = ks[0];
  for (const k of ks) if ((Number(state.flags[k]) || 0) > (Number(state.flags[best]) || 0)) best = k;
  return best === cond.eq && (Number(state.flags[best]) || 0) > 0; }
return false;
}
function resolveNext(node) {
if (!node) return null;
if (Array.isArray(node.routes)) for (const r of node.routes) if (condMet(r.if)) return r.next;
return node.next || null;
}
function routeTargets(node) {
const out = [];
if (node && node.next) out.push(node.next);
if (node && Array.isArray(node.routes)) for (const r of node.routes) if (r.next) out.push(r.next);
return out;
}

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
/* el.animate 重播动画，替代 void offsetWidth 强制回流 */
function restartAnim(el, keyframes, options) {
if (!el || state.reduced || !el.animate) return;
try { el.animate(keyframes, options); } catch (e) {}
}
const ANIM_POP = [{ transform: "scale(.92)" }, { transform: "scale(1.06)", offset: .55 }, { transform: "scale(1)" }];
const ANIM_SHAKE = [{ transform: "translateX(0)" }, { transform: "translateX(-9px)", offset: .2 }, { transform: "translateX(8px)", offset: .4 }, { transform: "translateX(-6px)", offset: .6 }, { transform: "translateX(4px)", offset: .8 }, { transform: "translateX(0)" }];
const ANIM_IN = [{ opacity: 0, transform: "translateY(14px) scale(.97)" }, { opacity: 1, transform: "none" }];
let chapterToastTimer = null;
function showChapterToast(title) {
const el = $("chapterToast");
$("chapterToastTitle").textContent = title;
el.classList.remove("hidden");
restartAnim(el, ANIM_IN, { duration: 420, easing: "ease-out" });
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
if (announce) toast("结局解锁：" + (endingMeta(id).title || id) + "（" + g.length + "/8）");
return true;
}

/* ---------- 存档（主+备份双槽；旧序章存档兼容） ---------- */
function snapshot(kind) {
return { v: 4, kind: kind || "auto", nodeId: state.nodeId, stats: state.stats, muted: state.muted,
reduced: state.reduced, read: [...state.read],
backlog: state.backlog.slice(-200), prevChar: state.prevChar, finished: state.finished,
chapter: state.chapter, chapterIdx: state.chapterIdx, chapterStart: state.chapterStart,
ending: state.ending, flags: state.flags, inbox: state.inbox, chatState: state.chatState,
touchRewarded: state.touchRewarded, rescueUsed: state.rescueUsed, ts: Date.now()};
}
function validSave(s) { return !!(s && typeof s === "object" && (NODES[s.nodeId] || s.finished)); }
function readSaveKey(k) {
try { const s = JSON.parse(localStorage.getItem(k)); return validSave(s) ? s : null; } catch (e) { return null; }
}
let lastSaveError = null;
let lastAutoStr = null, lastAutoNodeId = null, saveTimer = null;
function save(kind) {
if (!state.nodeId && !state.finished) return false;
try {
const str = JSON.stringify(snapshot(kind || "auto"));
if (kind === "manual") { localStorage.setItem(SAVE_MANUAL, str); }
else {
if (lastAutoStr && lastAutoNodeId && lastAutoNodeId !== state.nodeId) localStorage.setItem(SAVE_BAK, lastAutoStr);
else if (!lastAutoStr) { // 冷启动首存：从存储读一次上一快照轮换
const prev = localStorage.getItem(SAVE_MAIN);
try { const prevObj = prev && JSON.parse(prev);
if (prevObj && validSave(prevObj) && prevObj.nodeId !== state.nodeId) localStorage.setItem(SAVE_BAK, prev);
} catch (e) {}
}
localStorage.setItem(SAVE_MAIN, str);
lastAutoStr = str; lastAutoNodeId = state.nodeId;
}
lastSaveError = null; return true;
} catch (e) { lastSaveError = e; return false; }
}
function scheduleSave() { // 自动存档600ms防抖+空闲落盘；手动/隐藏/选择/结局仍直存
clearTimeout(saveTimer);
saveTimer = setTimeout(() => {
const run = () => save("auto");
if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1000 }); else run();
}, 600);
}
function loadSave() { return readSaveKey(SAVE_MAIN) || readSaveKey(SAVE_BAK) || readSaveKey(SAVE_MANUAL); }
function loadManualSave() { return readSaveKey(SAVE_MANUAL); }
function savePreview(s, label) {
if (!s) return label + "：无存档";
const node = NODES[s.nodeId] || {};
const ch = s.chapter || CHAPTERS[typeof s.chapterIdx === "number" ? s.chapterIdx : 0].title;
const who = node.sp || "旁白";
const tx = String(node.tx || (s.finished ? "已完成" : "")).slice(0, 28);
return label + "：" + ch + " · " + who + "「" + tx + "」";
}
function refreshSaveSlots() {
const el = $("saveSlots"); if (!el) return;
el.textContent = "";
for (const [label, sv] of [["自动存档", readSaveKey(SAVE_MAIN) || readSaveKey(SAVE_BAK)], ["手动存档", loadManualSave()]]) {
const d = document.createElement("div"); d.className = "save-slot"; d.textContent = savePreview(sv, label); el.appendChild(d);
}
const btn = $("btnLoadManual"); if (btn) btn.disabled = !loadManualSave();
}
function savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify({ muted: state.muted, reduced: state.reduced}));} catch (e) {}}
document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(saveTimer); save(); } });
window.addEventListener("beforeunload", save);

/* ---------- 音频 ----------
   配音根治（在线 CDN 逐文件加载哑句/卡顿）：
   - 沿节点链预取后续 8 句为 blob 缓存（并发 2、LRU 上限 28 条/16MB 滚动淘汰），
     命中缓存直接 blob 起播，不受 CDN 延迟/抖动影响；未命中直连流式起播不等待。
   - token 竞态保护：快速推进时旧句的 play/error/ended 回调一律不覆盖新句。
   - error/起播超时自动换缓存刷新参数重试（最多 2 次），仍失败不卡剧情（Auto 按字数推进）。
   - 首次交互解锁：自动播放策略拦截时记 pending，首次 pointerdown 立即补播当前句。
   - BGM 延后低优先级：metadata 预载 + 进舞台 1.2s 后或首句配音起播后才播，不抢配音带宽。 */
const bgm = new Audio("assets/bgm/main.mp3"); bgm.loop = true; bgm.volume = 0.35; bgm.preload = "metadata";
const heartbeat = new Audio("assets/bgm/heartbeat.mp3"); heartbeat.loop = true; heartbeat.volume = 0.8; heartbeat.preload = "none";
const popSfx = new Audio("assets/bgm/pop.mp3"); popSfx.volume = 0.7; popSfx.preload = "none";
const voiceEl = new Audio(); voiceEl.preload = "auto";
let audioUnlocked = false, voiceToken = 0, voiceNodeId = null, voiceRetries = 0, voiceWatchdog = null;
let pendingVoiceId = null, bgmTimer = null;
const voiceStats = []; // {id, delayMs, source, retries} 起播延迟记录（QA/排查用）
let voiceReqAt = 0, voiceSource = "";
const VOICE_CACHE_MAX = 28, VOICE_CACHE_BYTES = 16 * 1024 * 1024, PREFETCH_AHEAD = 8;
const voiceBlobCache = new Map(); // file -> {url, bytes}，Map 顺序即 LRU
let voiceCacheBytes = 0;
const voiceInflight = new Map(), voiceQueue = [];
let voiceFetching = 0;
function voiceUrl(file, bust) { return "assets/voice/" + file + ".mp3" + (bust ? "?r=" + bust : ""); }
function evictVoiceCache() {
while (voiceBlobCache.size > VOICE_CACHE_MAX || voiceCacheBytes > VOICE_CACHE_BYTES) {
let evicted = false;
for (const [file, ent] of voiceBlobCache) {
if (file === voiceFile(voiceNodeId || "")) continue; // 不淘汰正在播的
voiceBlobCache.delete(file); voiceCacheBytes -= ent.bytes;
try { URL.revokeObjectURL(ent.url); } catch (e) {}
evicted = true; break;
}
if (!evicted) break;
}
}
function fetchVoiceBlob(file) {
if (voiceBlobCache.has(file) || voiceInflight.has(file) || location.protocol === "file:") return;
voiceInflight.set(file, true); voiceQueue.push(file); pumpVoiceQueue();
}
function pumpVoiceQueue() {
while (voiceFetching < 2 && voiceQueue.length) {
const file = voiceQueue.shift();
voiceFetching++;
const opts = {}; try { opts.priority = "low"; } catch (e) {}
fetch(voiceUrl(file), opts).then((r) => {
if (!r.ok) throw new Error("http " + r.status);
return r.blob();
}).then((blob) => {
if (!voiceBlobCache.has(file)) {
voiceBlobCache.set(file, { url: URL.createObjectURL(blob), bytes: blob.size });
voiceCacheBytes += blob.size; evictVoiceCache();
}
}).catch(() => { /* 预取失败静默：真正播放时直连+重试兜底 */ })
.finally(() => { voiceFetching--; voiceInflight.delete(file); pumpVoiceQueue(); });
}
}
function startBgmSoon(delay) {
clearTimeout(bgmTimer);
bgmTimer = setTimeout(() => {
if (state.inGame && !state.muted && audioUnlocked) bgm.play().catch(() => {});
}, delay == null ? 1200 : delay);
}
function unlockAudio(fromGesture) {
const first = !audioUnlocked; audioUnlocked = true;
try { // AudioContext 只在真实交互回调里创建，避免自动启动警告
if (fromGesture !== false && !unlockAudio._ctx && (window.AudioContext || window.webkitAudioContext))
unlockAudio._ctx = new (window.AudioContext || window.webkitAudioContext)();
if (unlockAudio._ctx && unlockAudio._ctx.state === "suspended") unlockAudio._ctx.resume();
} catch (e) {}
if (pendingVoiceId && state.inGame && !state.muted) { const id = pendingVoiceId; pendingVoiceId = null; playVoice(id); }
else if (first && state.inGame && !state.muted) startBgmSoon(300);
}
document.addEventListener("pointerdown", unlockAudio, { once: false});
document.addEventListener("keydown", unlockAudio);
function duck(on) { bgm.volume = on? 0.12: 0.35;}
voiceEl.addEventListener("playing", () => {
duck(true);
if (voiceNodeId && voiceReqAt) {
voiceStats.push({ id: voiceNodeId, delayMs: Math.round(performance.now() - voiceReqAt), source: voiceSource, retries: voiceRetries });
if (voiceStats.length > 120) voiceStats.shift();
voiceReqAt = 0;
}
preloadAhead(state.nodeId); // 当前句已起播，补满后续预取
});
voiceEl.addEventListener("ended", () => duck(false));
voiceEl.addEventListener("pause", () => duck(false));
voiceEl.addEventListener("error", () => {
if (!voiceNodeId || state.muted || state.skipping) return;
retryVoice(voiceToken);
});
function voiceFile(id) { // 成人版固定（v6砍清水逻辑）；回调句按 flag 选配音变体
const n = NODES[id];
if (n && n.txByFlag && n.txByFlag.voiceMap) {
const v = state.flags[n.txByFlag.flag];
if (n.txByFlag.voiceMap[v]) return n.txByFlag.voiceMap[v];
}
return id;
}
function preloadVoice(id) {
if (!id || id === "END" || state.muted || state.skipping) return;
fetchVoiceBlob(voiceFile(id));
}
function preloadAhead(id) { // 沿 next 链预取后续 N 句；选择点各分支目标也预取（主链优先）
if (!id || state.muted || state.skipping) return;
const seen = new Set([id]); let cur = id, count = 0;
for (let i = 0; i < 24 && cur && cur !== "END" && count < PREFETCH_AHEAD; i++) {
const n = NODES[cur]; if (!n) break;
let nexts = [];
if (n.choices) nexts = n.choices.map((c) => c.next);
else nexts = routeTargets(n);
for (const nx of nexts) {
if (nx && nx !== "END" && !seen.has(nx) && count < PREFETCH_AHEAD) { seen.add(nx); preloadVoice(nx); count++; }
}
cur = nexts[0];
}
/* 预载下一场景背景+立绘（1-2步），切场景不白闪/不阻塞解码 */
try {
let c2 = id;
for (let i = 0; i < 2 && c2 && NODES[c2]; i++) {
const nn = NODES[c2];
if (nn.bg) { const im = new Image(); im.decoding = "async"; im.src = "assets/bg/" + nn.bg + ".jpg"; }
const who = nn.who && nn.who !== "none" ? nn.who : null;
if (who) { const u = charCandidates(who, costumeExpr(nn, who, nn.expr || "normal"))[0];
if (u) { const im2 = new Image(); im2.decoding = "async"; im2.src = u; } }
c2 = nn.choices ? nn.choices[0].next : resolveNext(nn);
}
} catch (e) {}
}
function retryVoice(token) {
if (token !== voiceToken || !voiceNodeId || voiceRetries >= 2) { // 仍失败不卡剧情
if (token === voiceToken && typeof scheduleAuto === "function") scheduleAuto();
return;
}
voiceRetries++;
const id = voiceNodeId;
voiceSource = "retry" + voiceRetries;
voiceEl.src = voiceUrl(voiceFile(id), voiceRetries);
voiceEl.play().catch(() => {});
}
function playVoice(id, isRetry) {
clearTimeout(voiceWatchdog);
voiceEl.volume = 1; touchVoiceDucked = false;
const token = ++voiceToken;
voiceNodeId = id || null; voiceRetries = 0; voiceReqAt = performance.now();
voiceEl.pause();
if (state.muted || state.skipping || !id) { voiceReqAt = 0; return; }
const file = voiceFile(id);
const cached = voiceBlobCache.get(file);
if (cached) { // LRU 触摸
voiceBlobCache.delete(file); voiceBlobCache.set(file, cached);
voiceSource = "blob"; voiceEl.src = cached.url;
} else {
voiceSource = "direct"; voiceEl.src = voiceUrl(file);
}
const p = voiceEl.play();
if (p) p.catch((err) => {
if (token !== voiceToken) return; // 已被新句取代（快速推进打断属正常）
if (err && err.name === "NotAllowedError") { pendingVoiceId = id; return; } // 等首次交互补播，不哑句
if (!isRetry) setTimeout(() => { if (token === voiceToken) retryVoice(token); }, 300);
});
/* 起播看门狗：2.5s 仍未真正出声（CDN 卡住）则换缓存参数重试 */
voiceWatchdog = setTimeout(() => {
if (token !== voiceToken || state.muted || state.skipping) return;
if (!voiceEl.paused && !voiceEl.ended && voiceEl.currentTime < 0.05 && voiceEl.readyState < 3) retryVoice(token);
}, 2500);
preloadAhead(id);
}
/* ---------- 全局点击反馈（P0）：音效池 + 爱心粒子 + 涟漪 ----------
   音效复用 pop.mp3 小池轮换（不打断彼此），音量压低不盖配音；节流防连点轰炸。
   所有反馈元素 pointer-events:none，绝不阻塞推进；减弱动效时只留轻音效。 */
const fxStats = { clicks: 0, hearts: 0, sfx: 0, ripples: 0, charTaps: 0, choicesShown: 0, advances: 0 };
const popPool = [popSfx];
for (let i = 0; i < 3; i++) { const a = new Audio("assets/bgm/pop.mp3"); a.preload = "none"; popPool.push(a); }
let popIdx = 0, lastPopAt = 0;
function playPop(vol, rate) {
if (state.muted) return;
const now = performance.now();
if (now - lastPopAt < 70) return;
lastPopAt = now;
try {
const a = popPool[popIdx++ % popPool.length];
a.volume = vol == null ? 0.32 : vol;
a.playbackRate = rate || 1.15;
a.currentTime = 0;
a.play().catch(() => {});
fxStats.sfx++;
} catch (e) {}
}
function tapHearts(x, y, count, big) {
if (state.reduced || x == null) return;
const layer = $("fxLayer");
if (!layer || layer.childElementCount > 18) return;
const glyphs = ["♥", "♥", "♥", "♥"];
const n = count || 4;
for (let i = 0; i < n; i++) {
const s = document.createElement("span");
s.className = "tap-heart";
s.textContent = glyphs[(Math.random() * glyphs.length) | 0];
const ang = (Math.random() - 0.5) * 1.9, dist = (big ? 46 : 30) + Math.random() * 44;
s.style.left = x + "px"; s.style.top = y + "px";
s.style.fontSize = ((big ? 20 : 15) + Math.random() * (big ? 18 : 12)) + "px";
s.style.setProperty("--dx", Math.sin(ang) * dist + "px");
s.style.setProperty("--dy", (-Math.cos(ang) * dist - 34) + "px");
s.style.animationDelay = (Math.random() * 0.08) + "s";
layer.appendChild(s);
setTimeout(() => s.remove(), 950);
fxStats.hearts++;
}
const ring = document.createElement("span");
ring.className = "tap-ring";
ring.style.left = x + "px"; ring.style.top = y + "px";
layer.appendChild(ring);
setTimeout(() => ring.remove(), 620);
}
function addRipple(el, x, y) {
if (state.reduced || !el || !el.getBoundingClientRect) return;
const r = el.getBoundingClientRect();
if (!r.width) return;
const s = document.createElement("span");
s.className = "ripple";
const d = Math.max(r.width, r.height) * 1.15;
s.style.width = s.style.height = d + "px";
s.style.left = ((x == null ? r.left + r.width / 2 : x) - r.left - d / 2) + "px";
s.style.top = ((y == null ? r.top + r.height / 2 : y) - r.top - d / 2) + "px";
el.appendChild(s);
setTimeout(() => s.remove(), 650);
fxStats.ripples++;
}
function pressFx(el) {
if (!el || state.reduced) return;
restartAnim(el, [{ transform: "scale(.94)" }, { transform: "scale(1.03)", offset: .55 }, { transform: "scale(1)" }], { duration: 300, easing: "ease-out" });
}
/* 全局 pointerdown 反馈：点哪都有回应。只做视觉+音效，不拦截事件，推进不受影响。 */
document.addEventListener("pointerdown", (e) => {
fxStats.clicks++;
const t = e.target;
const btn = t.closest && t.closest("button,.chapter-row,.gallery-card:not(.locked),.switch-row");
const inQte = t.closest && t.closest("#qteLayer");
const inDlg = t.closest && t.closest("#dialogue");
if (btn && !btn.disabled) {
pressFx(btn); addRipple(btn, e.clientX, e.clientY);
tapHearts(e.clientX, e.clientY, btn.classList.contains("choice-btn") ? 4 : 2, btn.classList.contains("choice-btn"));
playPop(btn.classList.contains("choice-btn") ? 0.42 : 0.3, btn.classList.contains("primary") ? 1.05 : 1.2);
} else if (inQte && !t.closest("#btnQteSkip")) {
tapHearts(e.clientX, e.clientY, 3, true);
playPop(0.22, 1.45);
const heart = $("qteHeart");
restartAnim(heart, ANIM_POP, { duration: 320, easing: "ease-out" });
} else if (inDlg && state.inGame) {
tapHearts(e.clientX, e.clientY, 3, false);
playPop(0.16, 1.35);
}
}, { passive: true });
function setMuted(m) {
state.muted = m;
$("btnMute").textContent = m? "✕": "♪";
$("soundToggle").checked =!m;
if (m) { bgm.pause(); heartbeat.pause(); voiceEl.pause();}
else if (audioUnlocked && state.inGame) {
startBgmSoon(600);
if (state.nodeId && !state.qte && !state.cgOpen) playVoice(state.nodeId); // 取消静音补播当前句
}
savePrefs(); save();
if (typeof scheduleAuto === "function") scheduleAuto();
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
/* 立绘清单（美术UI升级包）：透明底 png 15 张优先，其余 jpg 原样。
   用清单而非盲目试探，避免不存在的 .png/.jpg 产生 404；新增立绘时同步登记。 */
const CHAR_PNG = new Set(["zhang", "zhang_cool", "zhang_wedding", "shen_dress", "shen_shy",
"lin_shy", "lin_swim", "jiang_bar", "jiang_angry", "su_bar", "su_swim", "gu_gap",
"tang_swim", "xu_dress", "xu_gap"]);
const CHAR_JPG = new Set(["auctioneer", "boss", "bro", "buddy", "mate", "chairman", "elder", "ex", "gold", "gu",
"gu_dress", "gu_gap", "gu_swim", "gu_wedding", "husband", "jiang", "jiang_bar", "jiang_dress",
"jiang_gap", "jiang_swim", "jiang_wedding", "lin", "lin_dress", "lin_gap", "lin_swim",
"lin_wedding", "lu", "shen", "shen_bar", "shen_dress", "shen_gap", "shen_swim", "shen_wedding",
"singer", "su", "su_bar", "su_dress", "su_gap", "su_swim", "su_wedding", "tang", "tang_dress",
"tang_gap", "tang_swim", "tang_wedding", "tourist", "xu", "xu_dress", "xu_gap", "xu_pregnant",
"xu_swim", "xu_wedding", "zhang", "zhang_cool", "zhang_wedding"]);
function charStemUrls(stem) {
const urls = [];
if (CHAR_PNG.has(stem)) urls.push("assets/char/" + stem + ".png");
if (CHAR_JPG.has(stem)) urls.push("assets/char/" + stem + ".jpg");
return urls;
}
function charCandidates(key, expr) {
/* gap/cool/dress/swim/bar/wedding/pregnant/shy/angry -> <key>_<expr>（png 优先）；
   该差分无素材时直接回退 <key> 日常立绘，不发注定 404 的请求。 */
const base = charStemUrls(key);
if (["gap", "cool", "dress", "swim", "bar", "wedding", "pregnant", "shy", "angry"].includes(expr)) {
const diff = charStemUrls(key + "_" + expr);
if (diff.length) return [...diff, ...base];
}
return base;
}
async function renderSlot(slot, key, expr, cls) {
const wasBlushing = slot.classList.contains("blushing");
slot.className = "char-slot" + (key? " show " + cls: "") + (wasBlushing && key ? " blushing" : "");
slot.dataset.who = key || "";
if (!key) { slot.innerHTML = ""; slot.dataset.sig = ""; return;}
const sig = key + "|" + (expr || "normal");
if (slot.dataset.sig === sig) return;
slot.dataset.sig = sig;
const ch = charInfo(key);
const url = await firstOk(charCandidates(key, expr));
if (slot.dataset.sig!== sig) return; // 已切到别人
if (url) slot.innerHTML = '<div class="char-card ' + (url.endsWith(".png") ? "char-png" : "char-jpg") + '"><img decoding="async" alt="' + ch.name + '" src="' + url + '">' +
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
show.decoding = "async"; show.src = url; show.classList.add("loaded"); hide.classList.remove("loaded");
if (!first) restartAnim($("fadeFx"), [{ opacity: .55 }, { opacity: 0 }], { duration: 520, easing: "ease-out" });
}

/* ---------- 特效 ---------- */
function burst(kind) {
if (state.reduced) return;
const layer = $("fxLayer");
const glyphs = kind === "sparkle"? ["✦", "✦", "✦"]: ["♥", "♥", "♥", "♥"];
for (let i = 0; i < 8; i++) {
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
let hudPrevFavor = null;
function updateHUD() {
$("hudFavor").textContent = fmtFavor(state.stats.favor);
if (hudPrevFavor !== null && state.stats.favor !== hudPrevFavor && !state.reduced) {
const item = $("hudFavor").closest(".hud-item");
restartAnim(item, ANIM_POP, { duration: 360, easing: "ease-out" });
}
hudPrevFavor = state.stats.favor;
$("hudXiuluo").textContent = (state.stats.xiuluo % 100) + "/100";
const rescueEl = $("hudRescue"); if (rescueEl) rescueEl.textContent = "救场×" + rescueAvailable();
const goalEl = $("hudGoal");
if (goalEl) goalEl.textContent = CHAPTER_GOALS[CHAPTERS[currentChapterIdx()].id] || "";
const curEl = $("hudCurrent");
if (curEl) { const nd = NODES[state.nodeId]; curEl.textContent = nd && nd.sp ? nd.sp : "旁白"; }
const inboxBtn = $("btnInbox");
if (inboxBtn) { const pend = (state.inbox.pending || []).length;
  const locked = !(state.inbox.contacts || []).length;
  inboxBtn.textContent = locked ? "🔒收件箱" : (pend ? "收件箱·" + pend : "收件箱");
  inboxBtn.classList.toggle("has-pending", pend > 0);
  inboxBtn.classList.toggle("inbox-locked", locked);
  inboxBtn.setAttribute("aria-label", locked ? "收件箱已锁定，还没加任何人微信" : "聊天收件箱"); }
const full = state.chapter || CHAPTERS[currentChapterIdx()].title;
$("hudChapter").textContent = chapterShortLabel();
$("hudChapter").title = full;
$("drawerChapter").textContent = full;
$("menuChapter").textContent = full;
if (!$("drawer").classList.contains("hidden")) $("drawerStats").innerHTML = statRowsHTML(); // 抽屉隐藏时懒渲染
}
const FLOAT_LABEL = { favor: (v) => "♥ 好感 +" + v, xiuluo: (v) => "✸ 修罗场 +" + v + "%", hot: (v) => "↗ 热搜 +" + v,
lu: (v) => "💔 情敌破防 +" + v + "%", asset: (v) => "💰 资产曝光 +" + v, wall: (v) => "🧱 挖墙角 +" + v + "%"};
function applyStats(stats) {
if (!stats) return;
let delay = 0;
for (const [k, v] of Object.entries(stats)) {
if (!(k in state.stats)) continue;
state.stats[k] += v;
if (k === "wall") state.stats[k] = Math.min(100, state.stats[k]);
if (k === "asset") state.stats[k] = Math.min(7, state.stats[k]);
if (FLOAT_LABEL[k]) floater(FLOAT_LABEL[k](v), k!== "favor", delay);
delay += 420;
}
if (stats.favor) burst("hearts");
const earnedNow = rescueEarned();
if (earnedNow > (applyStats._earned || 0) && stats.xiuluo) toast("✸ 修罗场满100：救场机会+1（现有×" + rescueAvailable() + "）");
applyStats._earned = earnedNow;
updateHUD();
}

/* ---------- 打字机 ---------- */
let typeTimer = null;
function nodeText(n) { return nodeTextByFlag(n) || n.tx; }
function typeText(text, done, fast) {
state.fullText = text;
if (state.reduced || state.skipping) {
state.typing = false; $("dialogueText").textContent = text;
typeText._done = null;
if (done) done();
return;
}
state.typing = true;
const el = $("dialogueText"); el.textContent = "";
const hint = $("nextHint");
if (fast) { hint.textContent = "点按显示选项 ▾"; hint.style.visibility = "visible"; }
else hint.style.visibility = "hidden";
cancelAnimationFrame(typeTimer);
typeText._done = done;
const t0 = performance.now(), cps = fast ? 150 : 58; // rAF+时间戳推进，不卡选项
let lastI = -1;
const step = () => {
const i = Math.min(text.length, Math.floor((performance.now() - t0) / 1000 * cps) + 2);
if (i !== lastI) { lastI = i; el.textContent = text.slice(0, i); }
if (i >= text.length) { finishTyping(done); return; }
typeTimer = requestAnimationFrame(step);
};
typeTimer = requestAnimationFrame(step);
}
function finishTyping(done) {
cancelAnimationFrame(typeTimer); state.typing = false;
$("dialogueText").textContent = state.fullText;
const cb = done || typeText._done; typeText._done = null;
if (cb) cb();
}

/* ---------- QTE ---------- */
const QTE_CFG = { tap: { need: 10, time: 8000, hint: "👆 连点心跳！"}, hold: { need: 1600, time: 8000, hint: "✋ 长按稳住！"}, swipe: { need: 650, time: 8000, hint: "👉 滑动屏幕！"}};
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
if (q.holding && q.kind !== "tap" && nowTick - (q.lastHeartAt || 0) > 340) {
q.lastHeartAt = nowTick;
tapHearts(window.innerWidth / 2 + (Math.random() - 0.5) * 160, window.innerHeight * 0.42, 2, false);
}
$("qteBarFill").style.transform = "scaleX(" + pct + ")";
$("qteRingFg").style.strokeDashoffset = 326.7 * (1 - pct);
$("qteTimer").textContent = "剩余 " + (remain / 1000).toFixed(1) + "s · 零惩罚，好感照涨";
$("qteLayer").dataset.progress = pct.toFixed(2);
if (pct >= 1) return endQTE(true);
if (remain <= 0) return endQTE(false);
q.timer = requestAnimationFrame(tick);
};
tick();
}
function cancelQTE() { // 重开/回标题时清掉旧QTE/触摸，防止它推进新局
if (state.touch) cancelTouch();
const q = state.qte; if (!q) return;
q.done = true; cancelAnimationFrame(q.timer); state.qte = null;
heartbeat.pause(); $("qteLayer").classList.add("hidden");
}
function endQTE(success) {
const q = state.qte; if (!q || q.done) return; q.done = true;
cancelAnimationFrame(q.timer); heartbeat.pause();
$("qteLayer").classList.add("hidden");
burst("hearts"); playPop(); vibrate(success? [60, 40, 90]: 40);
toast(success? "♥ 心跳爆表！好感夯爆了": "♥ 没关系，她们更爱了");
const nodeId = state.nodeId, node = NODES[nodeId];
state.qte = null; state.suppressTapUntil = Date.now() + 450;
setTimeout(() => {
if (!state.inGame || state.nodeId!== nodeId) return; // 已重开/离开则不推进
if (node.choices) showChoices(node); else advance();
}, 450);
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
$("btnQteSkip").addEventListener("pointerdown", (e) => e.stopPropagation());
$("btnQteSkip").onclick = (e) => { e.stopPropagation(); if (state.qte) endQTE(true); };
})();

/* ---------- 选项 / 双人 CG ---------- */
let choiceWatchdog = null;
function resolveChoices(node) {
let list = (node.choices || []).map((c) => Object.assign({}, c));
list = list.filter((c) => {
if (c.onlyIfFlag && !state.flags[c.onlyIfFlag]) return false;
if (c.hideIfFlag && state.flags[c.hideIfFlag]) return false;
if (c.onlyIf && !condMet(c.onlyIf)) return false;
if (c.hideIf && condMet(c.hideIf)) return false;
return true;
});
for (const c of list) {
if (c.labelByFlag) c.label = flagText(c.labelByFlag, c.label);
c.label = String(c.label).replace("{firstReplyName}", state.inbox.firstReplyWho ? charInfo(state.inbox.firstReplyWho).name : "她");
}
if (state.nodeId === "c656" && overloadActive()) { // 终章系统过载：全都要金色升级
const last = list[list.length - 1];
if (last && last.next === "c6106") { last.label = "✦ 系统过载·真全都要（含陆天骄证婚彩蛋）"; last.overload = true; }
}
if (node.rescueChoice && rescueAvailable() > 0 && state.inbox.firstReplyWho) {
const rc = Object.assign({}, node.rescueChoice);
rc.label = String(rc.label).replace("{firstReplyName}", charInfo(state.inbox.firstReplyWho).name);
list.push(rc);
}
return list;
}
function showChoices(node) {
if (!node || !node.choices || !node.choices.length) return;
const seqAtShow = state.sceneSeq, nodeIdAtShow = state.nodeId;
const choices = resolveChoices(node);
clearTimeout(choiceWatchdog); choiceWatchdog = null;
/* P0 根治：选项出现时绝不被任何东西挡住——关面板、恢复隐藏UI、清抑制 */
if (typeof anyPanelOpen === "function" && anyPanelOpen()) closePanels();
if (document.body.classList.contains("hide-ui")) setHideUI(false);
state.suppressTapUntil = 0;
state.choicesOpen = true;
fxStats.choicesShown++;
const hint = $("nextHint");
hint.textContent = "请选择 ▾"; hint.style.visibility = "visible";
const box = $("choices"); box.innerHTML = "";
box.classList.toggle("many", choices.length > 3); // 终章8选一双列紧凑, 手机不溢出
let picked = false;
choices.forEach((c, idx) => {
const b = document.createElement("button");
b.className = "choice-btn" + (c.overload ? " overload" : "");
b.type = "button";
b.setAttribute("aria-label", "选项" + (idx + 1) + "：" + c.label);
b.style.animationDelay = state.reduced ? "0s" : (idx * 0.07) + "s";
b.innerHTML = '<span class="choice-no">' + (idx + 1) + '</span><span class="choice-main"><span class="choice-tx"></span>' + (c.hint ? '<span class="choice-hint"></span>' : '') + '</span><span class="choice-heart">♥</span>';
b.querySelector(".choice-tx").textContent = c.label;
if (c.hint) b.querySelector(".choice-hint").textContent = "↳ " + c.hint;
b.onclick = (e) => { e.stopPropagation();
if (picked) return;
if (seqAtShow !== state.sceneSeq || nodeIdAtShow !== state.nodeId) return; // 过期回调拦截
picked = true;
if (c.set) { Object.assign(state.flags, c.set); if (c.set.photo) { try { localStorage.setItem(ALBUM_KEY, c.set.photo); } catch (err) {} } }
if (c.add) for (const [k, v] of Object.entries(c.add)) state.flags[k] = (Number(state.flags[k]) || 0) + v;
if (c.stats) applyStats(c.stats);
if (c.memory) { toast("✦ " + c.memory); state.backlog.push({ sp: "✦", tx: c.memory }); }
if (c.rescue) { state.rescueUsed++; toast("✦ 救场成功！修罗场降温，好感照涨"); applyStats({ favor: 999 }); }
if (!e.detail) playPop(0.42, 1.1); // 键盘/程序点击无 pointerdown，补音效
vibrate([35, 30, 55]); burst("hearts");
tapHearts(e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight * 0.6, 8, true);
[...box.children].forEach((x) => {
x.classList.toggle("picked", x === b);
x.classList.toggle("faded", x !== b);
if (x !== b) x.disabled = true;
});
state.backlog.push({ sp: "▶", tx: c.label});
state.choicesOpen = false; state.suppressTapUntil = Date.now() + 350;
setTimeout(() => { box.classList.add("hidden"); goto(c.next);}, state.reduced ? 30 : 300);};
box.appendChild(b);
});
box.classList.remove("hidden");
box.scrollTop = 0; box.scrollLeft = 0;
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
const token = state.cgToken = (state.cgToken || 0) + 1;
const close = () => { if (closed || token !== state.cgToken) return; closed = true; ov.classList.add("hidden"); state.cgOpen = false; state.cgClose = null; ov.onclick = null; state.suppressTapUntil = Date.now() + 250; done();};
state.cgClose = close;
ov.onclick = close;
setTimeout(close, 3800);
}

/* ---------- 触摸互动（亲密 QTE 升级：可点可拖，差异化反应，零惩罚） ----------
   入口：node.touch{who,need,zones,label} / node.qte.touch / qte.kind="touch" /
   通用映射：女主亲密 QTE（心跳/牵手/耳语/揉/涂/喂/抱/贴等）自动升级为触摸模式。
   双人场景左右分区；触摸模式点立绘不推进，点对话框或「摸好了，继续」推进。
   台词配音 assets/touch-voice/touch_<who>_<zone>.mp3（同声线新录，见 scripts/gen_touch_voices.py）。 */
const TOUCH_ZONES = [
{ id: "head", label: "摸摸头", x: 50, y: 11, d: 30 },
{ id: "face", label: "捏捏脸", x: 50, y: 22, d: 28 },
{ id: "chest", label: "心跳区", x: 50, y: 40, d: 34 },
{ id: "waist", label: "抱抱腰", x: 50, y: 57, d: 32 },
{ id: "leg", label: "摸摸腿", x: 50, y: 81, d: 34 },
];
const TOUCH_LINES = {
shen: { head: "别揉。……再揉一下，也不是不行。", face: "手拿开。……耳根热，是空调的问题。",
chest: "章韦碣，你胆子见长。心跳？那是你的。", waist: "腰？……扶稳了，别松手。", leg: "腿也敢碰。……今晚加班，陪我。" },
lin: { head: "唔……摸头会长不高的。……但如果是你，可以。", face: "别捏脸啦……我、我心跳好快。",
chest: "呀……你、你听见我心跳了？不许说出去。", waist: "腰好痒……躲开又舍不得，你抱紧点。", leg: "别摸腿……我站不稳了，扶我一下。" },
jiang: { head: "喂！摸头杀犯规！巡演回来再说。", face: "捏脸？变态！……脸红是因为热！",
chest: "啪！变态！我现在不谈恋爱，巡演优先！", waist: "手放哪呢！暧昧可以，别越界。", leg: "啪！看哪摸哪！腿好看也不是给你摸的。" },
su: { head: "榜一大哥摸头！合作福利，只此一次。", face: "捏脸杀！谈恋爱伤流量，谈合作！",
chest: "呀！捂住啦！合伙人，别越界哦。", waist: "腰好细对不对？合作归合作，手拿开。", leg: "腿控实锤！直播间没有，合作也没有。" },
gu: { head: "摸头？公事场合，请自重。", face: "警告一次。我只谈生意，不谈别的。",
chest: "推眼镜警告。再靠近，我发律师函。", waist: "腰是禁区。条款里写得很清楚。", leg: "腿？证据确凿。判你加倍谈合作。" },
tang: { head: "摸头！那我也要摸回来！扑倒你哦。", face: "捏脸捏脸！韦碣哥哥的脸也给我捏！",
chest: "哇你先动手的！那我扑过来啦，接住我！", waist: "抱腰！小时候你就这么抱我，不许松手。", leg: "摸腿？反摸回来！看谁先脸红！" },
xu: { head: "摸头？小坏蛋，姐姐的头也敢摸……再摸，姐姐要耳语了。", face: "捏姐姐的脸？……凑近点，姐姐告诉你个秘密。",
chest: "心跳这么快……是姐姐的，还是你的？嗯？", waist: "腰软不软？……抱紧了，姐姐可不轻易让人抱。", leg: "腿好看吗？……只给你看，也只给你摸。" },
};
/* 二段破防：一摸嘴硬（TOUCH_LINES），同女主连续触摸第2次起反客为主（指南9.3） */
const TOUCH_LINES2 = {
shen: "……行，这门反锁了。刚才摸哪儿了，现在给我原样补回来。",
lin: "体温升高、呼吸急促……看来普通处方治不好你了，今晚留院观察吧。",
jiang: "……巡演回来再说。现在，陪我看星星就行。",
su: "（合上电脑）下播了。合作谈完，合伙人请回吧。",
gu: "条款生效。我以合伙人名义警告你——只谈生意。",
tang: "……笨蛋，我都把脸凑这么近了，你手怎么还抖啊？抱紧点。",
xu: "姐姐门没锁，孩子睡着了。有本事……晚上别只会嘴上逞强。",
};
const TOUCH_PROFILE = {
jiang: { slapZones: ["chest", "leg"], style: "傲娇巴掌" },
shen: { warnZones: ["chest", "leg"], style: "冷脸警告·耳根红" },
lin: { style: "害羞躲开又凑回" },
su: { screamZones: ["chest"], style: "尖叫捂胸·撒娇" },
gu: { warnZones: ["chest", "face"], style: "推眼镜警告·心跳失控" },
tang: { counterZones: ["head", "face", "chest", "leg"], style: "反摸回来·扑倒" },
xu: { style: "反撩耳语" },
};
const touchStats = { touches: 0, slaps: 0, reactions: 0, sessions: 0, lastWho: null, lastZone: null, lastLine: "", lastStage: 1 };
const touchVoiceEl = new Audio(); touchVoiceEl.preload = "none";
let touchVoiceDucked = false;
function playTouchVoice(who, zone, stage) {
if (state.muted) return;
try {
touchVoiceEl.src = "assets/touch-voice/touch_" + who + "_" + (stage >= 2 ? "break" : zone) + ".mp3";
touchVoiceEl.volume = 0.95;
if (!touchVoiceDucked) { touchVoiceDucked = true; voiceEl.volume = 0.22; }
touchVoiceEl.onended = touchVoiceEl.onerror = () => { voiceEl.volume = 1; touchVoiceDucked = false; };
touchVoiceEl.play().catch(() => { voiceEl.volume = 1; touchVoiceDucked = false; });
} catch (e) {}
}
function slapSound() {
if (state.muted) return;
try {
const ctx = unlockAudio._ctx || (unlockAudio._ctx = new (window.AudioContext || window.webkitAudioContext)());
if (ctx.state === "suspended") ctx.resume();
const dur = 0.13, buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
const ch = buf.getChannelData(0);
for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 2.2);
const src = ctx.createBufferSource(); src.buffer = buf;
const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 0.7;
const g = ctx.createGain(); g.gain.value = 0.85;
src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start();
fxStats.sfx++;
} catch (e) { playPop(0.6, 0.7); }
}
function slapFx(x, y) {
touchStats.slaps++;
slapSound(); vibrate([90, 40, 90]);
if (state.reduced) return;
restartAnim($("stage"), ANIM_SHAKE, { duration: 420, easing: "ease-in-out" });
const layer = $("fxLayer");
const hand = document.createElement("span");
hand.className = "slap-print"; hand.textContent = "🖐️";
hand.style.left = x + "px"; hand.style.top = y + "px";
layer.appendChild(hand); setTimeout(() => hand.remove(), 950);
for (let i = 0; i < 8; i++) {
const s = document.createElement("span");
s.className = "tap-heart"; s.textContent = i % 2 ? "✦" : "✦";
const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 70;
s.style.left = x + "px"; s.style.top = y + "px"; s.style.fontSize = (18 + Math.random() * 16) + "px";
s.style.setProperty("--dx", Math.cos(ang) * dist + "px");
s.style.setProperty("--dy", Math.sin(ang) * dist - 30 + "px");
layer.appendChild(s); setTimeout(() => s.remove(), 950);
}
}
function touchTargetsOf(node) {
const members = (node.double && node.double.members) || [];
if (members.length === 2) return [{ who: members[0], slot: "slotLeft" }, { who: members[1], slot: "slotRight" }];
const who = (node.touch && node.touch.who) || (HEROINES.includes(node.who) ? node.who : null) ||
(HEROINES.includes(state.prevChar) ? state.prevChar : null);
return who ? [{ who, slot: "slotCenter" }] : [];
}
const TOUCH_KEYWORDS = /心跳|牵手|耳语|揉|涂|喂|抱|贴|吻|胸|腰|腿|脸|头|肩|手|稳住|胎动|系领带|吹头发/;
function touchSpecOf(node) {
if (!node || node.touch === false) return null;
const targets = touchTargetsOf(node);
if (!targets.length) return null;
if (node.touch && typeof node.touch === "object")
return { targets, need: node.touch.need || 5, zones: node.touch.zones || null, label: node.touch.label || null };
if (node.qte && (node.qte.touch || node.qte.kind === "touch"))
return { targets, need: node.qte.need || 5, zones: null, label: node.qte.label || null };
if (node.qte && TOUCH_KEYWORDS.test(node.qte.label || ""))
return { targets, need: targets.length === 2 ? 6 : 5, zones: null, label: node.qte.label };
return null;
}
function layoutTouchZones() {
const t = state.touch; if (!t) return;
const box = $("touchZones");
/* 安全区：光圈不落入对话框/底部栏，不与顶部提示重叠 */
const hudEl = $("hud"), footEl = $("touchFoot"), dlgEl = $("dialogue");
const safeTop = (hudEl && !hudEl.classList.contains("hidden") ? hudEl.getBoundingClientRect().bottom : 0) + 76;
let safeBottom = window.innerHeight - 28;
if (footEl) safeBottom = Math.min(safeBottom, footEl.getBoundingClientRect().top - 16);
if (dlgEl && !dlgEl.classList.contains("hidden")) safeBottom = Math.min(safeBottom, dlgEl.getBoundingClientRect().top - 16);
box.querySelectorAll(".touch-zone").forEach((el) => {
const slot = $(el.dataset.slot), zone = TOUCH_ZONES.find((z) => z.id === el.dataset.zone);
if (!slot || !zone) return;
const r = slot.getBoundingClientRect();
const d = Math.max(52, Math.min(104, r.width * 0.25));
const cx = r.left + r.width * zone.x / 100;
let cy = r.top + r.height * zone.y / 100;
cy = Math.max(safeTop + d / 2, Math.min(safeBottom - d / 2, cy));
el.style.width = el.style.height = d + "px";
el.style.left = (cx - d / 2) + "px";
el.style.top = (cy - d / 2) + "px";
el._rect = { l: cx - d / 2, t: cy - d / 2, d };
});
}
function updateTouchProgress() {
const t = state.touch; if (!t) return;
$("touchProgress").innerHTML = Array.from({ length: t.need }, (_, i) =>
'<span class="tp-heart' + (i < t.count ? " on" : "") + '">♥</span>').join("");
$("btnTouchDone").classList.toggle("ready", t.count >= t.need);
}
function startTouch(node, spec) {
cancelQTE();
$("chapterToast").classList.add("hidden"); clearTimeout(chapterToastTimer);
const t = state.touch = { nodeId: node === NODES[state.nodeId] ? state.nodeId : state.nodeId,
targets: spec.targets, need: spec.need, count: 0, cooldowns: {}, slapped: {}, done: false, dragging: false, lastTrail: 0 };
touchStats.sessions++;
const names = spec.targets.map((x) => charInfo(x.who).name).join(" & ");
$("touchHint").innerHTML = "♥ 亲密互动 · 摸摸" + names + (spec.label ? "（" + spec.label + "）" : "") +
'<span class="th-sub">点按 / 拖动光圈 · 摸够 ' + spec.need + " 次继续 · 零惩罚</span>";
const box = $("touchZones"); box.innerHTML = "";
const zoneIds = spec.zones || TOUCH_ZONES.map((z) => z.id);
for (const target of spec.targets) {
for (const zone of TOUCH_ZONES.filter((z) => zoneIds.includes(z.id))) {
const b = document.createElement("button");
b.className = "touch-zone"; b.type = "button";
b.dataset.who = target.who; b.dataset.zone = zone.id; b.dataset.slot = target.slot;
b.setAttribute("aria-label", "摸" + charInfo(target.who).name + "的" + zone.label);
b.innerHTML = '<span class="tz-ring"></span><span class="tz-label">' +
zone.label + "</span>";
box.appendChild(b);
}
}
$("touchBubble").classList.add("hidden");
$("touchLayer").classList.remove("hidden");
updateTouchProgress();
requestAnimationFrame(layoutTouchZones);
setTimeout(layoutTouchZones, 380); // 立绘入场动画落定后校准
if (!state.muted) { heartbeat.currentTime = 0; heartbeat.play().catch(() => {}); }
vibrate([40, 60, 40]);
}
function touchReact(who, zoneId, x, y, free) {
const now = Date.now();
const key = who + ":" + zoneId;
const t = state.touch;
if (t && now - (t.cooldowns[key] || 0) < 1000) return false;
if (t) t.cooldowns[key] = now;
const profile = TOUCH_PROFILE[who] || {};
state.touchCounts[who] = (state.touchCounts[who] || 0) + 1;
const stage = state.touchCounts[who] >= 2 ? 2 : 1; // 二段破防
const line = stage >= 2 ? (TOUCH_LINES2[who] || "……别停。")
: ((TOUCH_LINES[who] || {})[zoneId] || "……别、别摸了，心跳好快。");
touchStats.touches++; touchStats.reactions++;
touchStats.lastWho = who; touchStats.lastZone = zoneId; touchStats.lastLine = line; touchStats.lastStage = stage;
const isSlap = stage < 2 && (profile.slapZones || []).includes(zoneId) && !(t && t.slapped[key]);
if (isSlap && t) t.slapped[key] = true;
if (isSlap) slapFx(x, y);
else { tapHearts(x, y, 7, true); vibrate(profile.screamZones && profile.screamZones.includes(zoneId) ? [70, 40, 70] : 35); }
if (!state.muted) { heartbeat.currentTime = 0; heartbeat.play().catch(() => {});
clearTimeout(touchReact._hb); touchReact._hb = setTimeout(() => { if (!state.touch) heartbeat.pause(); }, 1100); }
playTouchVoice(who, zoneId, stage);
/* 脸红：叠加层 + 有差分素材时切 shy/gap（姜星遥巴掌瞬间切 angry 再转 shy） */
const slotId = t ? (t.targets.find((a) => a.who === who) || {}).slot
: ["slotLeft", "slotCenter", "slotRight"].find((id) => $(id).dataset.who === who);
const slot = slotId && $(slotId);
if (slot) {
slot.classList.add("blushing");
const node = NODES[state.nodeId];
const shyExpr = charStemUrls(who + "_shy").length ? "shy" : (charStemUrls(who + "_gap").length ? "gap" : null);
if (isSlap && charStemUrls(who + "_angry").length) {
renderSlot(slot, who, "angry", "focus");
setTimeout(() => { if (slot.dataset.who === who) { renderSlot(slot, who, shyExpr || "love", "focus"); slot.classList.add("blushing"); } }, 950);
} else if (shyExpr && node) {
renderSlot(slot, who, costumeExpr(node, who, shyExpr), "focus");
slot.classList.add("blushing");
}
}
/* 娇嗔气泡 + 好感暴涨（零惩罚） */
const bubble = $("touchBubble");
$("touchBubbleName").textContent = charInfo(who).name;
$("touchBubbleTx").textContent = line;
bubble.classList.remove("hidden");
restartAnim(bubble, ANIM_IN, { duration: 300, easing: "ease-out" });
clearTimeout(touchReact._bub);
touchReact._bub = setTimeout(() => bubble.classList.add("hidden"), 2600);
const gain = isSlap ? 999 : (who === "gu" ? 99 : (who === "su" || who === "jiang") ? 199 : (zoneId === "chest" || zoneId === "leg" ? 720 : 520));
const rewardKey = state.nodeId + ":" + who + ":" + zoneId;
if (!state.touchRewarded.includes(rewardKey)) {
state.touchRewarded.push(rewardKey);
applyStats({ favor: free ? Math.round(gain / 3) : gain });
} // 重复触摸：表情/台词/巴掌反馈照常，数值只发一次
state.backlog.push({ sp: charInfo(who).name, tx: "（触摸·" + zoneId + (stage >= 2 ? "·破防" : "") + "）" + line });
if (t && !free) {
t.count++;
updateTouchProgress();
if (t.count >= t.need && !t.done) setTimeout(() => { if (state.touch === t && !t.done) endTouch(true); }, 1150);
}
return true;
}
function cancelTouch() {
voiceEl.volume = 1; touchVoiceDucked = false;
if (!state.touch) return;
state.touch.done = true; state.touch = null;
$("touchLayer").classList.add("hidden");
heartbeat.pause();
}
function endTouch(success) {
voiceEl.volume = 1; touchVoiceDucked = false;
const t = state.touch; if (!t || t.done) return;
t.done = true;
const nodeId = state.nodeId, node = NODES[nodeId];
state.touch = null;
$("touchLayer").classList.add("hidden");
heartbeat.pause();
burst("hearts"); playPop(0.4, 1.05); vibrate(success ? [60, 40, 90] : 40);
toast(success ? "♥ 心跳爆表！好感夯爆了" : "♥ 她们更爱了");
if (node) renderChars(node); // 恢复场景服装/表情
state.suppressTapUntil = Date.now() + 400;
setTimeout(() => {
if (!state.inGame || state.nodeId !== nodeId) return;
if (node && node.choices) showChoices(node); else advance();
}, 480);
}
(function bindTouch() {
const layer = $("touchLayer");
const zoneAt = (x, y) => {
let best = null, bestD = 1e9;
layer.querySelectorAll(".touch-zone").forEach((el) => {
if (!el._rect) return;
const cx = el._rect.l + el._rect.d / 2, cy = el._rect.t + el._rect.d / 2;
const d = Math.hypot(x - cx, y - cy);
if (d < el._rect.d / 2 && d < bestD) { bestD = d; best = el; }
});
return best;
};
layer.addEventListener("pointerdown", (e) => {
if (!state.touch || e.target.closest("#touchFoot")) return;
const el = zoneAt(e.clientX, e.clientY) || (e.target.closest && e.target.closest(".touch-zone"));
state.touch.dragging = true;
if (el) { e.preventDefault(); touchReact(el.dataset.who, el.dataset.zone, e.clientX, e.clientY, false); }
});
document.addEventListener("pointermove", (e) => {
const t = state.touch;
if (!t || !t.dragging) return;
const now = performance.now();
if (now - t.lastTrail > 46) { t.lastTrail = now; tapHearts(e.clientX, e.clientY, 1, false); }
const el = zoneAt(e.clientX, e.clientY);
if (el) touchReact(el.dataset.who, el.dataset.zone, e.clientX, e.clientY, false);
}, { passive: true });
document.addEventListener("pointerup", () => { if (state.touch) state.touch.dragging = false; });
$("btnTouchDone").onclick = (e) => { e.stopPropagation(); endTouch(true); };
$("btnTouchSkip").onclick = (e) => { e.stopPropagation(); endTouch(false); };
window.addEventListener("resize", layoutTouchZones);
})();
/* 自由摸：普通对话中长按/拖动立绘触发娇嗔（快速点按仍是推进，不冲突） */
(function bindFreeTouch() {
let start = null, fired = false, holdTimer = null;
const charAt = (x, y) => {
for (const id of ["slotCenter", "slotLeft", "slotRight"]) {
const slot = $(id), who = slot.dataset.who;
if (!who || !HEROINES.includes(who) || !slot.classList.contains("show")) continue;
const r = slot.getBoundingClientRect();
if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
return { who, slot, relY: (y - r.top) / r.height };
}
return null;
};
const zoneOf = (relY) => relY < 0.17 ? "head" : relY < 0.31 ? "face" : relY < 0.49 ? "chest" : relY < 0.69 ? "waist" : "leg";
document.addEventListener("pointerdown", (e) => {
fired = false; start = null;
if (!state.inGame || state.touch || state.qte || state.choicesOpen || state.cgOpen || state.overlay ||
state.introOpen || state.chatOpen || anyPanelOpen() || document.body.classList.contains("hide-ui")) return;
if (e.target.closest("button,aside,#hud,#dialogue,#choices")) return;
const hit = charAt(e.clientX, e.clientY);
if (!hit) return;
start = { x: e.clientX, y: e.clientY, hit };
clearTimeout(holdTimer);
holdTimer = setTimeout(() => {
if (start && !fired) { fired = true; state.suppressTapUntil = Date.now() + 700;
touchReact(hit.who, zoneOf(hit.relY), e.clientX, e.clientY, true); }
}, 520);
}, { passive: true });
document.addEventListener("pointermove", (e) => {
if (!start || fired) return;
if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 38) {
fired = true; clearTimeout(holdTimer);
state.suppressTapUntil = Date.now() + 700;
const hit = charAt(e.clientX, e.clientY) || start.hit;
touchReact(hit.who, zoneOf(hit.relY), e.clientX, e.clientY, true);
tapHearts(e.clientX, e.clientY, 4, false);
}
}, { passive: true });
document.addEventListener("pointerup", () => { clearTimeout(holdTimer); start = null; });
})();

/* ---------- 故事介绍层：章节卡 / 开场旁白 / 女主登场卡 / 转折串场 ----------
   字段：node.chapterCard{title,sub,goal,kicker,bg}（缺省时章节首节点自动出卡）
        node.intro | node.narration | node.bridge：字符串或 {title,text,sub}
        node.card{who,title,sub} -> 女主登场卡（立绘滑入）；node.card{img/cg} -> 全屏 CG（旧逻辑）
   点击继续 / 跳过按钮 / Esc 跳过；MEINV.introCards=false 可关自动章节卡（QA 用）。 */
const CHAPTER_GOALS = {
p01: "目标：辞职躺平创业，收购交割开局",
c101: "目标：相亲修罗场全身而退（退不掉）",
c201: "目标：拍卖会一个亿，低调到底",
c301: "目标：酒吧之夜，守住清白（守不住）",
c401: "目标：海岛之约，泳装与心跳",
c501: "目标：豪门晚宴，身份曝光危机",
c601: "目标：七人求婚——选一个，还是全都要",
};
let introDoneCb = null, introTypeTimer = null;
function showIntro(spec, done) {
state.introOpen = true;
introDoneCb = done;
const layer = $("introLayer");
layer.className = "intro-" + (spec.kind || "chapter");
$("introKicker").textContent = spec.kicker || "";
$("introTitle").textContent = spec.title || "";
$("introGoal").textContent = spec.goal || "";
$("introGoal").classList.toggle("hidden", !spec.goal);
const bg = $("introBg");
bg.style.backgroundImage = spec.bg ? "url(assets/bg/" + spec.bg + ".jpg)" : "";
const pw = $("introPortraitWrap"), pimg = $("introPortrait");
if (spec.who) {
pw.classList.remove("hidden");
firstOk(charCandidates(spec.who, spec.expr || "love")).then((url) => { if (url) pimg.src = url; });
} else pw.classList.add("hidden");
const sub = $("introSub"), text = spec.sub || spec.text || "";
cancelAnimationFrame(introTypeTimer);
if (spec.kind === "narration" && text && !state.reduced) {
sub.textContent = "";
const t0 = performance.now();
const istep = () => {
const i = Math.min(text.length, Math.floor((performance.now() - t0) / 1000 * 26) + 2);
sub.textContent = text.slice(0, i);
if (i < text.length) introTypeTimer = requestAnimationFrame(istep);
};
introTypeTimer = requestAnimationFrame(istep);
} else sub.textContent = text;
layer.classList.remove("hidden");
const card = $("introCard");
restartAnim(card, ANIM_IN, { duration: 460, easing: "cubic-bezier(.2,.9,.3,1.1)" });
burst("sparkle");
}
function closeIntro() {
if (!state.introOpen) return;
state.introOpen = false;
cancelAnimationFrame(introTypeTimer);
$("introLayer").classList.add("hidden");
state.suppressTapUntil = Date.now() + 300;
const cb = introDoneCb; introDoneCb = null;
if (cb) cb();
}
$("btnIntroGo").onclick = (e) => { e.stopPropagation(); playPop(0.35, 1.1); closeIntro(); };
$("btnIntroSkip").onclick = (e) => { e.stopPropagation(); closeIntro(); };
$("introLayer").addEventListener("click", (e) => { if (!e.target.closest("button")) closeIntro(); });
function introSpecsOf(node, id, fresh) {
if (!fresh) return [];
const specs = [];
const cc = node.chapterCard;
if (cc) specs.push(Object.assign({ kind: "chapter", kicker: "— 新章节 —", bg: node.bg },
typeof cc === "string" ? { title: cc } : cc));
else if (window.MEINV_INTRO_CARDS !== false) {
const ch = CHAPTERS.find((c) => c.id === id);
if (ch) specs.push({ kind: "chapter", kicker: "— 新章节 —", title: ch.title, goal: CHAPTER_GOALS[id] || "", bg: node.bg });
}
const intro = node.intro || node.narration || node.bridge;
if (intro) specs.push(Object.assign({ kind: "narration", kicker: "✦ 旁白 ✦", bg: node.bg },
typeof intro === "string" ? { text: intro } : intro));
const card = node.card || node.introCard;
if (card && card.who) specs.push({ kind: "heroine", kicker: "♥ 女主登场 ♥", who: card.who, expr: card.expr,
title: card.title || charInfo(card.who).name, sub: card.sub || card.text || "", bg: node.bg });
return specs;
}
function playVoiceFile(idOrPath) { // 聊天语音条等外部模块复用配音通道+blob缓存
if (state.muted) return 0;
clearTimeout(voiceWatchdog);
const token = ++voiceToken;
voiceNodeId = null; voiceReqAt = 0;
const file = String(idOrPath || "").replace(/\.mp3$/, "");
const cached = voiceBlobCache.get(file);
voiceEl.src = cached ? cached.url : (file.includes("/") ? file + ".mp3" : voiceUrl(file));
voiceEl.volume = 1;
const p = voiceEl.play();
if (p) p.catch(() => {});
return token;
}

/* ---------- 节点推进 ---------- */
function speakerColor(n) {
const ch = n.who && n.who !== "none" ? charInfo(n.who) : null;
if (ch && ch.color) return "linear-gradient(90deg," + ch.color + ",#ff7a3d)";
return "";
}
const HEROINES = ["shen","lin","jiang","su","gu","tang","xu"];
const BG_COSTUME = { auction: "dress", banquet: "dress", wedding: "wedding", beach: "swim", onsen: "swim", bar: "bar" };
function costumeExpr(node, who, expr) { // 场景服装优先于情绪expr: 晚宴礼服/婚礼婚纱/海岛泳装；gap反差/孕期豁免不被吞，shy/angry 有差分素材时豁免（无素材则保留场景装，避免回退日常装），许曼柔温泉岸上不下水保留原expr
if (!HEROINES.includes(who) || expr === "pregnant" || expr === "gap") return expr;
if ((expr === "shy" || expr === "angry") && charStemUrls(who + "_" + expr).length) return expr;
if (node.bg === "onsen" && who === "xu") return expr;
return BG_COSTUME[node.bg] || expr;
}
function renderChars(node) {
/* v7 跨天串场（第X天旁白）：清上一集立绘，一集一人不残留同框 */
if ((!node.who || node.who === "none") && /^第\d+天/.test(node.tx || "")) state.prevChar = null;
$("stage").dataset.mode = (node.double && node.double.members)? "double": "single";
const zoom = node.qte? " zoom": "";
const L = $("slotLeft"), C = $("slotCenter"), R = $("slotRight");
if (node.double && node.double.members) {
const [a, b] = node.double.members;
const memberExpr = ["gap", "dress", "swim", "bar", "wedding", "pregnant", "shy", "angry"].includes(node.expr) ? node.expr : "love";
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
/* ---------- 通用系统提示 / 登场卡 CG（预留给剧情重构对接） ----------
   支持字段（任一即可，现有剧情无此字段时零影响）：
   - node.sysTip | node.system | node.tip：字符串，或 {title, text} -> 顶部系统横幅 2.6s，不挡操作
   - node.card | node.introCard | node.cgCard：{title, sub, img|cg, caption}，或 node.cg 字符串
     -> 复用全屏 CG 层展示（点按/3.2s 自动关，关后播配音+打字；选择看门狗自动顺延） */
let sysTipTimer = null;
function showSysTip(spec) {
if (!spec) return;
const title = typeof spec === "string" ? "" : (spec.title || "");
const text = typeof spec === "string" ? spec : (spec.text || spec.sub || "");
if (!title && !text) return;
$("sysTipTitle").textContent = title;
$("sysTipTitle").classList.toggle("hidden", !title);
$("sysTipText").textContent = text;
const el = $("sysTip");
el.classList.remove("hidden");
restartAnim(el, ANIM_IN, { duration: 380, easing: "ease-out" });
clearTimeout(sysTipTimer);
sysTipTimer = setTimeout(() => el.classList.add("hidden"), state.reduced ? 1400 : 2600);
burst("sparkle");
}
function genericCardOf(node) {
const spec = node.card || node.introCard || node.cgCard || null;
if (spec && typeof spec === "object") return spec;
if (typeof node.cg === "string" && node.cg) return { img: node.cg, title: node.cgTitle || "", sub: node.cgSub || "" };
return null;
}
function showGenericCard(spec, done) {
state.cgOpen = true;
const ov = $("cgOverlay"), img = $("cgImg"), fb = $("cgFallback");
ov.classList.remove("hidden"); img.classList.add("hidden"); fb.classList.add("hidden");
$("cgCaption").textContent = spec.caption || [spec.title, spec.sub].filter(Boolean).join(" · ");
fb.querySelector(".cg-pair").textContent = spec.title || "💞";
fb.querySelector(".cg-sub").textContent = spec.sub || "";
firstOk([spec.img, spec.cg].filter(Boolean)).then((url) => {
if (url) { img.src = url; img.classList.remove("hidden"); } else fb.classList.remove("hidden");
});
burst("hearts"); vibrate([50, 40, 90]);
let closed = false;
const close = () => { if (closed) return; closed = true; ov.classList.add("hidden"); state.cgOpen = false; state.cgClose = null; ov.onclick = null; state.suppressTapUntil = Date.now() + 250; done(); };
state.cgClose = close;
ov.onclick = close;
setTimeout(close, state.reduced ? 1200 : 3200);
}
/* v7 聊天：私聊跟随每集当晚一段、群聊 m37 序章结尾一次，不连排。
   到达聊天节点只把该段登记进收件箱 pending（不剧透未来段），可先回谁（攒了多段时）
   或稍后读（pending 保留，HUD 收件箱随时补回，奖励只发一次）；回完/稍后读都沿
   当前节点 next 继续主线。旧存档 pending 里已有的段照常显示补回。 */
const INBOX_GROUP = ["m02", "m07", "m12", "m17", "m22", "m27", "m32", "m37"];
function chatWhoOf(id) { const nd = NODES[id]; return nd && nd.chat && nd.chat.members ? nd.chat.members[0] : null; }
function openChatNode(id, node, next) {
stopSkip(true); clearAutoTimer(); // 自动/快进避开聊天
unlockChatContacts(id, node);
if (INBOX_GROUP.includes(id)) {
if (state.inbox.done[id]) { state.chatState = null; save(); next(); return; } // 已回过：直接推进
if (!state.inbox.pending.includes(id)) state.inbox.pending.push(id);
state.chatState = { mode: "inbox", nodeId: id, returnNode: resolveNext(node) || id };
save(); updateHUD();
window.MeinvChat.openInbox(inboxItems(), (pickedId) => {
if (!pickedId) { state.chatState = null; save(); updateHUD(); next(); return; } // 稍后读
playInboxChat(pickedId, () => { state.chatState = null; save(); updateHUD(); next(); });
}, inboxMeta());
return;
}
state.chatState = { mode: "single", nodeId: id };
save();
window.MeinvChat.open(node.chat, () => { state.chatState = null; save(); next(); }, { nodeId: id });
}
function inboxItems() {
const order = { shen: 0, tang: 1, lin: 2, gu: 3, jiang: 4, su: 5, xu: 6 };
return INBOX_GROUP.filter((mid) => state.inbox.pending.includes(mid) && !state.inbox.done[mid]).map((mid) => {
const nd = NODES[mid], who = chatWhoOf(mid);
const group = !!(nd.chat && nd.chat.group);
return { id: mid, who, group, title: group ? "群聊「躺平保卫战」" : charInfo(who).name,
preview: nd.tx || "", pinned: who === "shen" || group, memory: !!state.flags.boss && who === "shen" && !group,
sort: group ? 99 : (order[who] == null ? 50 : order[who]) };
}).sort((a, b) => (b.pinned - a.pinned) || (b.memory - a.memory) || (a.sort - b.sort));
}
function playInboxChat(mid, done) {
const nd = NODES[mid];
state.chatState = { mode: "inbox-chat", nodeId: mid, returnNode: state.nodeId };
save();
window.MeinvChat.open(nd.chat, () => {
state.inbox.pending = state.inbox.pending.filter((x) => x !== mid);
if (!state.inbox.done[mid]) state.inbox.done[mid] = { at: Date.now() };
save(); updateHUD(); done();
}, { nodeId: mid, inbox: true });
}
function openInboxLater() {
if (!window.MeinvChat) return;
state.inbox = normalizeInbox(state.inbox, state.chapterIdx, null);
if (!state.inbox.contacts.length) { toast("🔒 还没加任何人微信，认识她之后再来"); return; }
const items = inboxItems();
stopSkip(true); clearAutoTimer();
window.MeinvChat.openInbox(items, (pickedId) => {
if (!pickedId) return;
const backNode = state.nodeId;
playInboxChat(pickedId, () => { state.chatState = null; save(); if (backNode && NODES[backNode]) enter(backNode, false); });
}, inboxMeta());
}
function enter(id, fresh) {
const node = NODES[id]; if (!node) return;
state.sceneSeq++;
clearAutoTimer();
/* 跳转打断旧互动层（QA/章节跳转时不残留） */
if (state.touch) cancelTouch();
if (state.introOpen) { state.introOpen = false; introDoneCb = null; $("introLayer").classList.add("hidden"); }
if (state.chatOpen && window.MeinvChat) window.MeinvChat.close(true);
if (state.cgOpen) { state.cgOpen = false; state.cgClose = null; state.cgToken = (state.cgToken || 0) + 1;
const ov = $("cgOverlay"); ov.classList.add("hidden"); ov.onclick = null; }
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
if (fresh && state.chapter && state.chapter !== prevChapter && !CHAPTERS.some((c) => c.id === id) && !node.chapterCard && !node.intro && !node.card) showChapterToast(state.chapter);
state.currentWasRead = state.read.has(id);
if (fresh) state.read.add(id);
if (state.skipping && (node.choices || node.qte || node.chat || node.ending || (idx >= 0 && idx !== prevIdx) || (node.double && node.double.all) ||!state.currentWasRead)) stopSkip(true);
restartAnim($("dialogue"), [{ opacity: .78, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 160, easing: "ease-out" });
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
if ((node.fx === "shake" || node.fx === "shock") &&!state.reduced) { restartAnim($("stage"), ANIM_SHAKE, { duration: 420, easing: "ease-in-out" }); vibrate(50);}
if (node.fx === "stamp") { const s = $("stamp"); s.classList.remove("hidden"); burst("hearts"); vibrate([70, 40, 70]); setTimeout(() => s.classList.add("hidden"), 1800);}
danmaku(node.dm);
showSysTip(node.sysTip || node.system || node.tip);
}
updateHUD(); scheduleSave(); preloadAhead(id);
const begin = () => {
playVoice(id);
typeText(nodeText(node), () => {
const ts = touchSpecOf(node);
if (ts) { $("nextHint").style.visibility = "hidden"; startTouch(node, ts); }
else if (node.qte) { $("nextHint").style.visibility = "hidden"; startQTE(node); }
else if (node.choices) showChoices(node);
else { const h = $("nextHint"); h.textContent = "点按继续 ▾"; h.style.visibility = "visible"; scheduleAuto(); }
}, !!(node.choices || node.qte || node.touch));
/* P0 看门狗：选择/QTE/触摸节点无论打字回调是否丢失，1.4s 内必进入互动（CG/面板/图层打开时顺延） */
clearTimeout(choiceWatchdog); choiceWatchdog = null;
if (node.choices || node.qte || node.touch || node.chat) {
const watch = () => {
if (!state.inGame || state.nodeId !== id || state.choicesOpen || state.qte || state.touch || state.chatOpen) return;
if (state.cgOpen || state.overlay || state.introOpen) { choiceWatchdog = setTimeout(watch, 600); return; }
if (state.typing) finishTyping();
};
choiceWatchdog = setTimeout(watch, 1400);
}
};
/* 覆盖层链：介绍卡（章节/旁白/登场） -> 登场CG/双人CG -> 微信聊天 -> 台词打字 */
const chain = [];
for (const spec of introSpecsOf(node, id, fresh)) chain.push((next) => showIntro(spec, next));
const cardSpec = fresh ? genericCardOf(node) : null;
if (cardSpec && !cardSpec.who) chain.push((next) => showGenericCard(cardSpec, next));
else if (fresh && node.double && node.double.all) chain.push((next) => showCG(node, next));
const hasChat = node.chat && window.MeinvChat && (fresh || state.chatState);
if (hasChat) chain.push((next) => openChatNode(id, node, next));
(function runChain(i) {
if (i < chain.length) chain[i](() => runChain(i + 1));
else if (hasChat) { // 聊天即本节点内容，结束直接推进，避免与节点台词重复
save();
if (node.choices) showChoices(node); else advance();
} else begin();
})(0);
}
function goto(id) { if (id === "END") return showEnding(); enter(id, true);}
function advance() {
const node = NODES[state.nodeId]; if (!node) return;
if (node.choices) { showChoices(node); return;}
const nx = resolveNext(node); if (nx) goto(nx);
}
function onStageTap(e) {
if (!state.inGame || state.overlay || state.cgOpen || state.qte || state.choicesOpen || state.introOpen || state.chatOpen) return;
if (state.touch) { // 触摸模式：点立绘不推进，点对话框完成互动
if (e.target.closest("#dialogue") && !e.target.closest("button")) endTouch(true);
return;
}
if (e.target.closest("button,aside,#hud,#choices")) return;
unlockAudio(true);
/* 面板打开时点面板外 = 关面板，不偷偷推进剧情 */
if (anyPanelOpen()) { closePanels(); tapHearts(e.clientX, e.clientY, 3, false); return; }
/* 立绘点按反馈：点中可见立绘卡 -> 弹跳 + 爱心（仍正常推进，不阻塞） */
const slots = document.querySelectorAll(".char-slot.show .char-card");
for (const card of slots) {
const r = card.getBoundingClientRect();
if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
fxStats.charTaps++;
restartAnim(card, [{ transform: "scale(1)" }, { transform: "scale(.965)", offset: .4 }, { transform: "scale(1.02)", offset: .7 }, { transform: "scale(1)" }], { duration: 440, easing: "ease-out" });
tapHearts(e.clientX, e.clientY, 4, true);
break;
}
}
if (Date.now() < state.suppressTapUntil) { tapHearts(e.clientX, e.clientY, 2, false); return; }
if (state.skipping) { stopSkip(); return;}
clearAutoTimer();
fxStats.advances++;
if (!e.target.closest("#dialogue")) tapHearts(e.clientX, e.clientY, 3, false);
if (state.typing) { finishTyping(); return;}
advance();
}
$("stage").addEventListener("click", onStageTap);
/* ---------- 自动播放 Auto / 隐藏 UI / 图鉴 Lightbox ---------- */
let autoPlaying = false, autoTimer = null;
function autoDelayMs() { // 无配音/静音/配音已结束：按字数 1.8–4.5s
return Math.max(1800, Math.min(4500, 900 + (state.fullText || "").length * 80));
}
function clearAutoTimer() { clearTimeout(autoTimer); autoTimer = null;}
function scheduleAuto() {
clearAutoTimer();
if (!autoPlaying) return;
const node = NODES[state.nodeId];
if (!state.inGame || state.finished || !node || node.choices || node.qte || node.touch || node.chat || state.choicesOpen || state.qte || state.touch || state.chatOpen || state.introOpen || state.cgOpen) return; // 选择/QTE/触摸/聊天/CG/结算暂停，恢复点会重新调度
if (state.overlay || anyPanelOpen() || state.skipping) { autoTimer = setTimeout(scheduleAuto, 800); return;}
if (state.typing) return; // 打字完成回调会再调度
const nodeId = state.nodeId;
let delay;
if (!state.muted && voiceNodeId === nodeId && !voiceEl.paused && !voiceEl.ended && voiceEl.src) {
// 配音播放中：等 ended 事件推进（650ms 后），此处仅设防卡死兜底
const remain = isFinite(voiceEl.duration) ? Math.max(0, voiceEl.duration - voiceEl.currentTime) : 8;
delay = Math.min(20000, remain * 1000 + 2500);
} else delay = autoDelayMs();
autoTimer = setTimeout(() => {
if (!autoPlaying || state.nodeId !== nodeId) return;
if (state.overlay || anyPanelOpen() || state.choicesOpen || state.qte || state.cgOpen || state.typing) { scheduleAuto(); return;}
advance();
}, delay);
}
function setAuto(on, silent) {
autoPlaying = !!on;
const b = $("btnAuto");
if (b) { b.classList.toggle("on", autoPlaying); b.setAttribute("aria-pressed", autoPlaying ? "true" : "false");
b.textContent = autoPlaying ? "⏸ 自动" : "▶ 自动";}
if (autoPlaying) { stopSkip(true); scheduleAuto();} else clearAutoTimer();
if (!silent) toast(autoPlaying ? "▶ 自动播放：开（选择/QTE 自动暂停）" : "⏸ 自动播放：关");
}
function toggleAuto() { setAuto(!autoPlaying);}
voiceEl.addEventListener("ended", () => { // 与配音 ended 无缝衔接；串句防护：只认当前节点那句
if (autoPlaying && voiceNodeId === state.nodeId && !state.typing) {
clearAutoTimer();
const nodeId = state.nodeId;
autoTimer = setTimeout(() => { if (autoPlaying && state.nodeId === nodeId) scheduleAutoAdvance(nodeId);}, 650);
}
});
function scheduleAutoAdvance(nodeId) {
const node = NODES[nodeId];
if (!state.inGame || !node || node.choices || node.qte || state.choicesOpen || state.qte || state.cgOpen || state.overlay || anyPanelOpen()) { scheduleAuto(); return;}
advance();
}
$("btnAuto").onclick = (e) => { e.stopPropagation(); unlockAudio(); toggleAuto();};
/* 隐藏 UI：点任意处恢复且不推进剧情 */
function setHideUI(on) {
if (on && (state.choicesOpen || state.qte || state.touch || state.chatOpen)) { toast("♥ 先做出选择，再隐藏界面"); return; }
document.body.classList.toggle("hide-ui", !!on);
if (on) toast("👁 界面已隐藏 · 点按任意处恢复");
}
$("btnHideUI").onclick = (e) => { e.stopPropagation(); setHideUI(true);};
document.addEventListener("click", (e) => {
if (document.body.classList.contains("hide-ui")) {
e.preventDefault(); e.stopImmediatePropagation(); setHideUI(false);
}
}, true);
/* 图鉴 Lightbox */
function openLightbox(id) {
const meta = endingMeta(id);
const lb = $("cgLightbox"), img = $("cgLightboxImg");
img.src = meta.cg || ("assets/cg/ending_" + id + ".jpg");
img.alt = meta.title || id;
$("cgLightboxTitle").textContent = meta.title || id;
$("cgLightboxSub").textContent = meta.sub || "";
lb.classList.remove("hidden");
$("cgLightboxClose").focus();
}
function closeLightbox() { $("cgLightbox").classList.add("hidden"); $("cgLightboxImg").removeAttribute("src");}
function lightboxOpen() { return !$("cgLightbox").classList.contains("hidden");}
$("cgLightbox").addEventListener("click", closeLightbox);
$("galleryGrid").addEventListener("click", (e) => {
const card = e.target.closest(".gallery-card:not(.locked)");
if (card && card.dataset.ending) openLightbox(card.dataset.ending);
});

/* ---------- 快进已读 ---------- */
let skipTimer = null;
function stopSkip(silent) {
if (!state.skipping) return;
state.skipping = false; clearInterval(skipTimer); skipTimer = null;
$("skipBadge").classList.add("hidden"); $("btnSkip").classList.remove("on");
if (!silent) toast("⏩ 快进已停止");
}
function startSkip() {
if (!state.inGame || state.qte || state.touch || state.chatOpen || state.introOpen || state.choicesOpen || state.cgOpen) { toast("现在不能快进"); return;}
const node = NODES[state.nodeId];
if (!node || node.choices || node.qte) { toast("当前节点需手动操作"); return;}
if (!state.currentWasRead) { toast("⏩ 当前未读，快进只跳已读剧情"); return;}
state.skipping = true; voiceEl.pause(); if (autoPlaying) setAuto(false, true);
$("skipBadge").classList.remove("hidden"); $("btnSkip").classList.add("on");
toast("⏩ 快进已读中（F 停止）");
clearInterval(skipTimer);
skipTimer = setInterval(() => {
if (!state.skipping) return;
const n = NODES[state.nodeId];
if (!n || state.qte || state.choicesOpen || state.cgOpen || n.choices || n.qte ||!state.currentWasRead) { stopSkip(true); return;}
if (state.typing) { finishTyping(); return;}
const snx = resolveNext(n); if (snx) goto(snx); else stopSkip(true);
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
closeLightbox();
/* P0 自愈：图层打开期间到达的选择点，关图层后立刻补显示 */
const node = NODES[state.nodeId];
if (state.inGame && node && node.choices && !node.qte && !state.choicesOpen && !state.typing && !state.cgOpen) showChoices(node);
scheduleAuto();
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
return '<div class="gallery-card' + (has ? "" : " locked") + '" data-ending="' + e.id + '"' +
(has ? ' role="button" tabindex="0" aria-label="查看大图 ' + (meta.title || e.title) + '"' : "") + ">" +
'<div class="gallery-thumb">' + (has
? '<span class="g-heart">💞</span><span class="g-note">结局 CG · 素材待接入</span>'
: '<span class="g-heart">?</span><span class="g-note">未解锁</span>') + "</div>" +
'<div class="gallery-title">' + (has ? (meta.title || e.title) : "???") + "</div>" +
'<div class="gallery-sub">' + (has ? (meta.sub || "") : "尚未到达的结局") + "</div></div>";
}).join("");
const albumPhoto = state.flags.photo || (() => { try { return localStorage.getItem(ALBUM_KEY); } catch (err) { return null; } })();
const albumEl = $("albumCard");
if (albumEl) {
const compositions = { center: "C位被六个人包围，围成一朵花", edge: "站边上严肃装死，六个人全挤向你", lying: "躺沙滩中间曼波，六个人围成圈" };
albumEl.textContent = albumPhoto ? "📷 篝火合照相册：" + (compositions[albumPhoto] || albumPhoto) : "📷 篝火合照相册：旅游章拍完合照后解锁";
albumEl.classList.toggle("locked", !albumPhoto);
}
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
function closePanels() { PANELS.forEach((id) => $(id).classList.add("hidden")); scheduleAuto();}
function togglePanel(id) {
const willOpen = $(id).classList.contains("hidden");
closePanels();
if (willOpen) $(id).classList.remove("hidden");
return willOpen;
}
function openBacklog() {
const list = $("backlogList"); list.textContent = "";
if (!state.backlog.length) { const p0 = document.createElement("p"); p0.textContent = "暂无记录"; list.appendChild(p0); }
for (const b of state.backlog) {
const pEl = document.createElement("p");
const sp = document.createElement("span"); sp.className = "bl-sp"; sp.textContent = b.sp || "";
pEl.appendChild(sp); pEl.appendChild(document.createTextNode(" " + (b.tx || "")));
list.appendChild(pEl);
}
if (togglePanel("backlogPanel")) { const p = $("backlogPanel"); p.scrollTop = p.scrollHeight;}
}
function manualSave() {
if (!state.inGame && !state.finished) { toast("还没开始游戏"); return false; }
const ok = save("manual");
refreshSaveSlots();
if (ok) { vibrate(30); toast("💾 已手动存档（与自动槽分离）"); }
else toast("⚠️ 手动存档失败：浏览器存储不可用或空间不足，进度未保存");
return ok;
}

/* ---------- 键盘快捷键 ---------- */
document.addEventListener("keydown", (e) => {
if (e.metaKey || e.ctrlKey || e.altKey) return;
const tag = (e.target && e.target.tagName) || "";
if (tag === "INPUT" || tag === "TEXTAREA") return;
const code = e.code;
if (code === "Escape") {
e.preventDefault();
if (state.introOpen) closeIntro();
else if (lightboxOpen()) closeLightbox();
else if (document.body.classList.contains("hide-ui")) setHideUI(false);
else if (state.overlay) closeOverlay();
else if (state.cgOpen && state.cgClose) state.cgClose();
else if (anyPanelOpen()) closePanels();
else if (state.skipping) stopSkip();
else if (state.inGame) togglePanel("menuPanel");
return;
}
if (code === "KeyM") { setMuted(!state.muted); toast(state.muted? "✕ 已静音": "♪ 声音开"); return;}
if (lightboxOpen()) return;
if (state.introOpen) { if (code === "Space" || code === "Enter") { e.preventDefault(); closeIntro(); } return; }
if (state.chatOpen) return;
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
if (code === "KeyA") { unlockAudio(); toggleAuto(); return;}
if (code === "KeyV") { setHideUI(!document.body.classList.contains("hide-ui")); return;}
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
if (state.touch) { if (code === "Space" || code === "Enter") endTouch(true); return; }
if (state.skipping) { stopSkip(); return;}
clearAutoTimer();
if (state.typing) finishTyping(); else advance();
}
});
document.addEventListener("keyup", (e) => {
if (e.code === "Space" && state.qte) state.qte.holding = false;
});

/* ---------- 结算 ---------- */
function showEnding() {
stopSkip(true); clearAutoTimer();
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
$("endingFavor").innerHTML = '六人好感合计 <b id="endingFavorNum">0</b> · 含人量 999%';
{ /* 结算动效：好感数字滚动到终值 + 爱心雨 */
const target = state.stats.favor, numEl = $("endingFavorNum");
if (state.reduced || target <= 0) numEl.textContent = fmtFavor(target);
else {
const t0 = performance.now(), dur = 950;
const step = (t) => {
const p = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - p, 3);
numEl.textContent = fmtFavor(Math.round(target * ease));
if (p < 1 && state.finished) requestAnimationFrame(step);
else numEl.textContent = fmtFavor(target);
};
requestAnimationFrame(step);
setTimeout(() => burst("hearts"), 380);
setTimeout(() => burst("sparkle"), 760);
}
}
voiceEl.pause(); heartbeat.pause();
$("endingStats").innerHTML = statRowsHTML();
const inviteEl = $("endingInvite");
if (inviteEl) {
const weddingNames = { chinese: "中式大办 · 丝瓜汤管够", island: "海岛婚礼 · 包下整座岛", simple: "简单领证 · 回家躺平" };
const securityNames = { salary: "陆天骄月薪十万好好干", cpos: "陆天骄站岗C位给镜头", soup: "陆天骄先喝丝瓜汤压压惊" };
const w = weddingNames[state.flags.wedding], sec = securityNames[state.flags.security];
const badge = overloadActive() ? "【系统认证·人类魅力天花板】" : "";
inviteEl.textContent = ((w || sec)
? "💌 结局请柬：婚礼方案「" + (w || "待定") + "」· 安保安排「" + (sec || "待定") + "」· 章韦碣（zhāng wéi jié）敬邀"
: "") + badge;
inviteEl.classList.toggle("hidden", !(w || sec || badge));
inviteEl.classList.toggle("overload-badge", !!badge);
}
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
unlockAudio(false); // 程序化进舞台不建AudioContext，真实点击的pointerdown已解锁
$("titleScreen").classList.add("hidden");
$("endingScreen").classList.add("hidden");
$("hud").classList.remove("hidden");
$("dialogue").classList.remove("hidden");
state.inGame = true;
if (!state.muted) startBgmSoon(1200); // BGM 延后，不抢首句配音带宽
}
function startChapter(chapterId) { // 从任意章开始：重置数值，保留静音/减弱动效/已读
const idx = CHAPTERS.findIndex((ch) => ch.id === chapterId);
const id = idx >= 0 ? CHAPTERS[idx].id : chapterId;
if (!NODES[id]) { toast("📖 " + (idx >= 0 ? CHAPTERS[idx].title : id) + " 数据待合并，合并后自动开放"); return false;}
enterStage();
state.stats = emptyStats(); state.backlog = []; state.prevChar = null; state.finished = false;
state.flags = {}; state.touchRewarded = []; state.rescueUsed = 0; state.chatState = null; state.touchCounts = {};
state.inbox = id === "p01" ? emptyInbox() : normalizeInbox(state.inbox, idx, null);
applyStats._earned = 0;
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
state.backlog = restore.backlog || [];
state.prevChar = restore.prevChar || null;
state.read = new Set(restore.read || []);
state.flags = restore.flags || {};
state.inbox = normalizeInbox(restore.inbox, typeof restore.chapterIdx === "number" ? restore.chapterIdx : chapterIdxFor(restore.nodeId, NODES[restore.nodeId]), state.read);
state.chatState = restore.chatState || null;
state.touchRewarded = restore.touchRewarded || [];
state.rescueUsed = restore.rescueUsed || 0;
applyStats._earned = rescueEarned();
state.chapter = restore.chapter || null; // 旧存档无此字段：下面按 nodeId 推断
state.ending = restore.ending || null;
const idx = typeof restore.chapterIdx === "number" ? restore.chapterIdx
: chapterIdxFor(restore.nodeId, NODES[restore.nodeId]);
state.chapterIdx = idx >= 0 ? idx : 0;
state.chapterStart = restore.chapterStart || CHAPTERS[state.chapterIdx].id;
if (!state.chapter) state.chapter = CHAPTERS[state.chapterIdx].title;
if (typeof restore.reduced === "boolean") setReduced(restore.reduced, true);
setMuted(!!restore.muted);
if (restore.finished) { updateHUD(); showEnding(); return;} // 旧 finished 存档 -> 结算屏，可点下一章
enter(restore.nodeId, false);
}
function backToTitle() {
setAuto(false, true); setHideUI(false);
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
if (!silent) toast(state.reduced? "🌙 减弱动效：开（粒子/转场关）": "✦ 减弱动效：关");
}

/* ---------- UI 绑定 ---------- */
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
$("btnReplay").onclick = (e) => { e.stopPropagation(); unlockAudio(); clearAutoTimer(); playVoice(state.nodeId);};
$("btnDrawer").onclick = () => { updateHUD(); togglePanel("drawer");};
$("btnMenu").onclick = () => { refreshSaveSlots(); togglePanel("menuPanel"); };
const btnInbox = $("btnInbox"); if (btnInbox) btnInbox.onclick = () => openInboxLater();
const btnLoadManual = $("btnLoadManual");
if (btnLoadManual) btnLoadManual.onclick = () => { const sv = loadManualSave(); if (sv) { closePanels(); startGame(sv); } else toast("没有手动存档"); };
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
/* v5起粒子层已隐藏，不再初始化无用DOM */
// 对话框/HUD 高度变量：选项、立绘、面板据此避让
let syncVarsRaf = 0, lastDlgH = -1, lastHudH = -1;
const syncVars = () => {
if (syncVarsRaf) return;
syncVarsRaf = requestAnimationFrame(() => {
syncVarsRaf = 0;
const st = $("stage").style;
const dh = $("dialogue").offsetHeight, hh = $("hud").offsetHeight || 64;
if (Math.abs(dh - lastDlgH) >= 2) { lastDlgH = dh; st.setProperty("--dlgH", dh + "px"); }
if (Math.abs(hh - lastHudH) >= 2) { lastHudH = hh; st.setProperty("--hudH", hh + "px"); }
});
};
if (window.ResizeObserver) { new ResizeObserver(syncVars).observe($("dialogue")); new ResizeObserver(syncVars).observe($("hud"));}
window.addEventListener("resize", syncVars); syncVars();
/* v5起海报图已隐藏（拼贴立绘条替代），不再下载不可见海报 */
// 首页拼贴立绘条（v5 抽象爽文海报风）
document.querySelectorAll(".poster-collage img[data-char]").forEach((im) => {
  im.decoding = "async"; firstOk(["assets/char/" + im.dataset.char + ".jpg"]).then((url) => { if (url) { im.src = url; im.classList.add("loaded"); } });
});
// 偏好：存档优先，其次 prefs
const s = loadSave();
let prefReduced = null;
try { const p = JSON.parse(localStorage.getItem(PREFS));
if (p) { if (!s) { state.muted =!!p.muted;} if (typeof p.reduced === "boolean") prefReduced = p.reduced;}
} catch (e) {}
if (s) { state.muted =!!s.muted;
state.read = new Set(s.read || []);
state.flags = s.flags || {}; state.inbox = normalizeInbox(s.inbox, typeof s.chapterIdx === "number" ? s.chapterIdx : 0, state.read);
state.rescueUsed = s.rescueUsed || 0;
state.chapter = s.chapter || null; state.ending = s.ending || null;
const sIdx = typeof s.chapterIdx === "number" ? s.chapterIdx : chapterIdxFor(s.nodeId, NODES[s.nodeId]);
state.chapterIdx = sIdx >= 0 ? sIdx : 0;
state.chapterStart = s.chapterStart || CHAPTERS[state.chapterIdx].id;
if (!state.chapter) state.chapter = CHAPTERS[state.chapterIdx].title;
if (typeof s.reduced === "boolean") prefReduced = s.reduced;}
if (prefReduced === null) prefReduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
setReduced(prefReduced, true);
setMuted(state.muted); updateHUD(); refreshContinue();
})();

window.MEINV = { state, goto, enter, startGame, startChapter, openOverlay, closeOverlay,
loadGallery, unlockEnding, CHAPTERS, ENDINGS, toggleSkip, stopSkip, manualSave, setReduced,
toggleAuto, setAuto, isAuto: () => autoPlaying, setHideUI, openLightbox, closeLightbox,
charCandidates, costumeExpr, playVoice, playVoiceFile, playPop, applyStats, voiceStats, fxStats,
showChoices, resolveChoices, resolveNext, condMet, save, loadSave, touchReact, updateHUD, openInboxLater, rescueAvailable, showSysTip, touchStats, touchSpecOf, endTouch, showIntro, closeIntro,
setIntroCards: (v) => { window.MEINV_INTRO_CARDS = !!v; },
overloadActive, normalizeInbox, unlockChatContacts, inboxMeta, TOUCH_LINES2, version: "zwj-v10-visual"};
