"use strict";
/* 《杰哥不要啊》微信聊天系统（独立模块）
   数据驱动，节点字段 node.chat 触发，结束回主线：
   node.chat = {
     title: "苏小满", group: false, members: ["su"],
     steps: [
       { from:"su", type:"text", tx:"榜一大哥！" },
       { from:"su", type:"sticker", tx:"🥺💗" },
       { from:"su", type:"voice", voice:"v13su1", dur:2 },        // voice=配音节点id或路径
       { from:"su", type:"image", img:"assets/char/su_bar.png", tx:"自拍" },
       { from:"su", type:"recall", tx:"其实我昨晚梦到你了" },   // 先上屏再撤回
       { from:"sys", type:"system", tx:"对方正在输入…" },
       { reply: { options: [                                      // 玩家回复=选项，点了才发
           { label:"拒绝", tx:"别闹，我躺平了。", favor:520,
             after:[ {from:"su",type:"text",tx:"拒绝我？更爱了！"} ] },
           { label:"敷衍", tx:"嗯。", favor:520, after:[...] },
           { label:"反撩", tx:"想我了？", favor:999, after:[...] },
       ] } },
     ]
   }
   群聊 group:true + members 七女主，消息带头像昵称，@章韦碣 高亮。
   也可 node.chat = "demo-su" | "demo-group" 用示例数据。
   API: MeinvChat.open(specOrKey, onDone) / close(silent) / DEMO / stats */
(function () {
const NAMES = { shen: "沈清晏", lin: "林晚晴", jiang: "姜星遥", su: "苏小满",
  gu: "顾令仪", tang: "唐小棠", xu: "许曼柔", zhang: "章韦碣", buddy: "陈大炮", mate: "赵天豪" };
const SIGNS = { shen: "冷艳总裁", lin: "温柔医生", jiang: "傲娇明星", su: "甜妹主播",
  gu: "只谈生意", tang: "青梅竹马", xu: "成熟姐姐", zhang: "严肃躺平", buddy: "嘴贱仗义", mate: "炫富老同学" };
const stats = { opened: 0, messages: 0, replies: 0, voicePlays: 0, recalls: 0, lastRecallWho: null };
/* 深夜撤回彩蛋（指南9.4）：暧昧消息2秒撤回+嘴硬补句，章末随机1位女主 */
const RECALL_EGGS = {
  shen: ["刚洗完澡，你上次落在我这儿的衬衫还留着你的味道，什么时候来拿？", "发错了，我是问明天早上九点的财报。"],
  jiang: ["巡演第一排票给你留了，敢不来就拉黑你。", "刚猫踩键盘了，晚安！"],
  lin: ["今晚值班室只有我一个人，你失眠的话……可以过来我哄你睡。", "记得按时吃维生素。"],
  su: ["下播了，合作方案我改好了，合伙人看一下？", "刚才那条是粉丝发的。谈合作，不谈别的！"],
  gu: ["合伙条款第七页我改了。利润分成，你占大头。签字吗？", "发错文件了。那是草稿。只谈生意。"],
  tang: ["韦碣哥哥，我洗完澡穿了你小时候送我的那件睡衣，还合身。你想看吗？", "啊啊啊发错了！是发给我闺蜜的！你什么都没看见！"],
  xu: ["孩子睡了，姐姐刚洗完澡。阳台风大，你要不要过来……帮姐姐关窗？", "手滑。姐姐是说，明天记得来喝汤。"],
};
let root = null, listEl = null, replyEl = null, titleEl = null, subEl = null;
let queue = [], timer = null, onDoneCb = null, current = null, playingVoiceEl = null, currentOpts = {};

function build() {
  if (root) return;
  root = document.createElement("section");
  root.id = "chatScreen";
  root.className = "hidden";
  root.setAttribute("aria-label", "微信聊天");
  root.innerHTML =
    '<div id="chatPhone">' +
      '<header id="chatHead">' +
        '<button id="chatBack" aria-label="返回">‹</button>' +
        '<div id="chatHeadMain"><div id="chatTitle">聊天</div><div id="chatSub"></div></div>' +
        '<span id="chatHeadDots">···</span>' +
      "</header>" +
      '<div id="chatList"></div>' +
      '<div id="chatReply" class="hidden"></div>' +
      '<footer id="chatInput">' +
        '<span class="ci-icon">🎙️</span><span id="chatInputBox">点上方选项回复…</span>' +
        '<span class="ci-icon">😊</span><span class="ci-icon">＋</span>' +
      "</footer>" +
    "</div>";
  document.getElementById("stage").appendChild(root);
  listEl = root.querySelector("#chatList");
  replyEl = root.querySelector("#chatReply");
  titleEl = root.querySelector("#chatTitle");
  subEl = root.querySelector("#chatSub");
  root.querySelector("#chatBack").onclick = () => finish(false);
}
function avatar(who) {
  return '<img class="chat-avatar" alt="' + (NAMES[who] || who) + '" src="assets/char/' + who + '.jpg" ' +
    'onerror="this.style.visibility=\'hidden\'">';
}
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function scrollBottom() { requestAnimationFrame(() => { listEl.scrollTop = listEl.scrollHeight; }); }
function pop(vol, rate) { if (window.MEINV && MEINV.playPop) MEINV.playPop(vol, rate); }
function heartsAt(el, n) {
  if (!el || !window.MEINV) return;
  const r = el.getBoundingClientRect();
  // 复用主引擎爱心粒子（fxLayer 在 stage 坐标系）
  const layer = document.getElementById("fxLayer");
  if (!layer || (MEINV.state && MEINV.state.reduced)) return;
  for (let i = 0; i < (n || 4); i++) {
    const s = document.createElement("span");
    s.className = "tap-heart"; s.textContent = ["💗", "💖", "♥"][i % 3];
    s.style.left = (r.left + r.width / 2) + "px"; s.style.top = (r.top + r.height / 2) + "px";
    s.style.fontSize = (15 + Math.random() * 12) + "px";
    s.style.setProperty("--dx", ((Math.random() - 0.5) * 90) + "px");
    s.style.setProperty("--dy", (-40 - Math.random() * 50) + "px");
    layer.appendChild(s); setTimeout(() => s.remove(), 950);
    if (MEINV.fxStats) MEINV.fxStats.hearts++;
  }
}
function addSystem(tx) {
  const d = document.createElement("div");
  d.className = "chat-system"; d.textContent = tx;
  listEl.appendChild(d); scrollBottom();
  return d;
}
function addTyping(who) {
  const d = document.createElement("div");
  d.className = "chat-row other chat-typing-row";
  d.innerHTML = avatar(who) + '<div class="chat-col">' +
    (current.group ? '<div class="chat-name">' + esc(NAMES[who] || who) + "</div>" : "") +
    '<div class="chat-bubble typing"><span></span><span></span><span></span></div></div>';
  listEl.appendChild(d); scrollBottom();
  return d;
}
function bubbleHTML(msg) {
  const type = msg.type || "text";
  if (type === "sticker") return '<div class="chat-sticker">' + esc(msg.tx || "💗") + "</div>";
  if (type === "image") return '<div class="chat-bubble img-bubble"><img alt="' + esc(msg.tx || "自拍") +
    '" src="' + esc(msg.img || "") + '">' + (msg.tx ? '<span class="img-cap">' + esc(msg.tx) + "</span>" : "") + "</div>";
  if (type === "voice") {
    const dur = msg.dur || 3;
    const bars = Array.from({ length: 12 }, (_, i) =>
      '<i style="height:' + (5 + Math.round(Math.abs(Math.sin(i * 1.7)) * 13)) + 'px"></i>').join("");
    return '<button class="chat-bubble voice-bubble" data-voice="' + esc(msg.voice || "") + '" aria-label="播放语音">' +
      '<span class="vb-icon">🔊</span><span class="vb-wave">' + bars + '</span><span class="vb-dur">' + dur + '″</span></button>' +
      (msg.tx ? '<span class="vb-tx">' + esc(msg.tx) + "</span>" : "");
  }
  let tx = esc(msg.tx || "");
  tx = tx.replace(/@章韦碣/g, '<b class="chat-at">@章韦碣</b>');
  return '<div class="chat-bubble">' + tx + "</div>";
}
function addMessage(msg) {
  stats.messages++;
  const mine = msg.from === "zhang" || msg.from === "me";
  const row = document.createElement("div");
  row.className = "chat-row " + (mine ? "mine" : "other");
  const nameHTML = (!mine && current.group)
    ? '<div class="chat-name">' + esc(NAMES[msg.from] || msg.from) +
      (SIGNS[msg.from] ? ' <span class="chat-sign">' + esc(SIGNS[msg.from]) + "</span>" : "") + "</div>" : "";
  row.innerHTML = mine
    ? '<div class="chat-col">' + bubbleHTML(msg) + "</div>" + avatar("zhang")
    : avatar(msg.from) + '<div class="chat-col">' + nameHTML + bubbleHTML(msg) + "</div>";
  listEl.appendChild(row);
  scrollBottom();
  pop(mine ? 0.3 : 0.2, mine ? 1.25 : 1.45);
  const vb = row.querySelector(".voice-bubble");
  if (vb) vb.onclick = () => playVoiceBubble(vb);
  return row;
}
function playVoiceBubble(el) {
  const id = el.dataset.voice;
  if (!id) return;
  stats.voicePlays++;
  if (playingVoiceEl) playingVoiceEl.classList.remove("playing");
  playingVoiceEl = el;
  el.classList.add("playing");
  heartsAt(el, 3);
  if (window.MEINV && MEINV.playVoiceFile) MEINV.playVoiceFile(id);
  else { const a = new Audio("assets/voice/" + id + ".mp3?v=16"); a.play().catch(() => {}); }
  const dur = parseInt((el.querySelector(".vb-dur") || {}).textContent, 10) || 3;
  setTimeout(() => el.classList.remove("playing"), dur * 1000 + 400);
}
function showReply(options) {
  replyEl.innerHTML = '<div class="chat-reply-hint">💬 轮到你回复（怎么回，她都更上头）</div>';
  options.forEach((opt) => {
    const b = document.createElement("button");
    b.className = "chat-reply-btn";
    b.innerHTML = '<span class="cr-label">' + esc(opt.label || "回复") + '</span><span class="cr-tx">' + esc(opt.tx || "") + "</span>";
    b.onclick = () => {
      stats.replies++;
      replyEl.classList.add("hidden");
      replyEl.innerHTML = "";
      const row = addMessage({ from: "zhang", type: "text", tx: opt.tx });
      heartsAt(row, 5);
      let reward = opt.favor || 0;
      if (window.MEINV && currentOpts.nodeId) {
        const inbox = MEINV.state.inbox;
        const prev = inbox.done[currentOpts.nodeId];
        if (prev && prev.rewarded) reward = 0; // 补回/重开：奖励只发一次
        inbox.done[currentOpts.nodeId] = { label: opt.label || "", tx: opt.tx || "", rewarded: true, at: Date.now() };
        inbox.pending = inbox.pending.filter((x) => x !== currentOpts.nodeId);
        if (!inbox.firstReplyWho && current.members && current.members[0]) {
          inbox.firstReplyWho = current.members[0]; inbox.firstReplyNode = currentOpts.nodeId;
        }
        if (MEINV.save) MEINV.save();
        if (MEINV.updateHUD) MEINV.updateHUD();
      }
      if (reward && window.MEINV && MEINV.applyStats) MEINV.applyStats({ favor: reward });
      const after = (opt.after || []).slice();
      queue = after.concat(queue);
      timer = setTimeout(step, 620);
    };
    replyEl.appendChild(b);
  });
  replyEl.classList.remove("hidden");
  scrollBottom();
}
function step() {
  clearTimeout(timer);
  if (!current) return;
  const item = queue.shift();
  if (!item) { // 聊天结束：出继续按钮回主线
    replyEl.innerHTML = "";
    const b = document.createElement("button");
    b.className = "chat-reply-btn chat-done-btn";
    b.innerHTML = '<span class="cr-label">继续</span><span class="cr-tx">回到剧情 ▸</span>';
    b.onclick = () => finish(true);
    replyEl.appendChild(b);
    replyEl.classList.remove("hidden");
    scrollBottom();
    return;
  }
  if (item.reply) { showReply(item.reply.options || []); return; }
  const msg = Object.assign({}, item);
  if (msg.txByFlag && window.MEINV) {
    const v = MEINV.state.flags[msg.txByFlag.flag];
    if (msg.txByFlag.map && msg.txByFlag.map[v]) msg.tx = msg.txByFlag.map[v];
  }
  if (msg.type === "system" || msg.from === "sys") {
    addSystem(msg.tx || "");
    timer = setTimeout(step, msg.delay || 650);
    return;
  }
  if (msg.from === "zhang" || msg.from === "me") { // 数据里不该有自动玩家消息，容错上屏
    addMessage(msg);
    timer = setTimeout(step, msg.delay || 600);
    return;
  }
  const typing = addTyping(msg.from);
  subEl.textContent = (NAMES[msg.from] || "") + " 正在输入…";
  const wait = msg.delay || Math.min(1500, 620 + String(msg.tx || "").length * 34);
  timer = setTimeout(() => {
    typing.remove();
    subEl.textContent = current.group ? current.members.length + " 人群聊" : "微信 · 在线";
    const row = addMessage(msg);
    if (msg.type === "recall") {
      timer = setTimeout(() => {
        row.remove();
        stats.recalls++; stats.lastRecallWho = msg.from;
        addSystem('"' + (NAMES[msg.from] || msg.from) + '" 撤回了一条消息');
        pop(0.18, 0.9);
        timer = setTimeout(step, 780);
      }, msg.recallDelay || 1250);
    } else {
      timer = setTimeout(step, msg.afterDelay || 560);
    }
  }, wait);
}
function normalize(spec) {
  if (typeof spec === "string") spec = DEMO[spec] || DEMO["demo-su"];
  const s = Object.assign({}, spec);
  s.members = s.members || ["su"];
  s.group = !!s.group;
  s.title = s.title || (s.group ? "六位大小姐 + 许曼柔" : (NAMES[s.members[0]] || "聊天"));
  let steps = (s.steps || []).slice();
  if (!steps.length && s.messages) {
    steps = s.messages.slice();
    if (s.replies) steps.push({ reply: { options: s.replies } });
  }
  if (s.recallEgg) { // 章末深夜撤回：随机（或指定）1位女主，2秒撤回+嘴硬补句
    const whos = Object.keys(RECALL_EGGS);
    const who = RECALL_EGGS[s.recallEgg] ? s.recallEgg : whos[Math.floor(Math.random() * whos.length)];
    const egg = RECALL_EGGS[who];
    steps = steps.concat([
      { from: "sys", type: "system", tx: "深夜 23:59" },
      { from: who, type: "recall", tx: egg[0], recallDelay: 2000 },
      { from: who, type: "text", tx: egg[1] },
    ]);
    s.recallWho = who;
  }
  s.steps = steps;
  return s;
}
function open(spec, onDone, opts) {
  build();
  currentOpts = opts || {};
  current = normalize(spec);
  onDoneCb = onDone || null;
  stats.opened++;
  if (window.MEINV) MEINV.state.chatOpen = true;
  titleEl.textContent = current.title + (current.group ? "（" + (current.members.length + 1) + "）" : "");
  subEl.textContent = current.group ? current.members.length + " 人群聊" : "微信 · 在线";
  listEl.innerHTML = "";
  replyEl.innerHTML = ""; replyEl.classList.add("hidden");
  root.classList.remove("hidden");
  addSystem(current.group ? "群聊已创建 · 修罗场预警" : "你们已添加为好友，现在可以开始聊天了");
  queue = current.steps.slice();
  clearTimeout(timer);
  timer = setTimeout(step, 700);
}
function finish(completed) {
  clearTimeout(timer);
  queue = [];
  if (root) root.classList.add("hidden");
  if (window.MEINV) MEINV.state.chatOpen = false;
  current = null;
  const cb = onDoneCb; onDoneCb = null;
  if (cb) cb(completed);
}
function close(silent) { // 跳转打断时静默关闭，不回调推进
  clearTimeout(timer);
  queue = []; current = null; onDoneCb = null;
  if (root) root.classList.add("hidden");
  if (window.MEINV) MEINV.state.chatOpen = false;
}

function openInbox(items, onPick, meta) {
  build();
  current = { group: false, members: [], title: "收件箱" };
  onDoneCb = null; currentOpts = {};
  stats.opened++;
  if (window.MEINV) MEINV.state.chatOpen = true;
  titleEl.textContent = "收件箱（" + items.length + "）";
  subEl.textContent = items.length ? "先回谁，你说了算 · 其余稍后读" : "已加微信的联系人";
  listEl.innerHTML = ""; replyEl.innerHTML = ""; replyEl.classList.add("hidden");
  root.classList.remove("hidden");
  addSystem(items.length ? "有新消息。先回谁，你说了算；其余稍后读。" : "暂无未读。认识新朋友并加微信后，联系人会出现在这里。");
  if (meta && meta.contacts) {
    const cw = document.createElement("div"); cw.className = "inbox-contacts";
    meta.contacts.forEach((c) => {
      const d = document.createElement("div");
      d.className = "inbox-contact" + (c.unlocked ? "" : " locked");
      d.dataset.who = c.who; d.dataset.unlocked = c.unlocked ? "1" : "0";
      d.innerHTML = (c.unlocked ? avatar(c.who) : '<span class="inbox-lock-av">🔒</span>') +
        '<span class="inbox-contact-name"></span><span class="inbox-contact-state"></span>';
      d.querySelector(".inbox-contact-name").textContent = c.unlocked ? c.name : "？？？";
      d.querySelector(".inbox-contact-state").textContent = c.unlocked ? "已加微信" : "还没认识";
      cw.appendChild(d);
    });
    const g = document.createElement("div");
    g.className = "inbox-contact group" + (meta.groupUnlocked ? "" : " locked");
    g.dataset.who = "group"; g.dataset.unlocked = meta.groupUnlocked ? "1" : "0";
    g.innerHTML = (meta.groupUnlocked ? '<span class="inbox-group-av">群</span>' : '<span class="inbox-lock-av">🔒</span>') +
      '<span class="inbox-contact-name"></span><span class="inbox-contact-state"></span>';
    g.querySelector(".inbox-contact-name").textContent = meta.groupUnlocked ? "群聊「躺平保卫战」" : "？？？";
    g.querySelector(".inbox-contact-state").textContent = meta.groupUnlocked ? "已建群" : "建群后出现";
    cw.appendChild(g);
    listEl.appendChild(cw);
  }
  const wrap = document.createElement("div"); wrap.className = "inbox-list";
  items.forEach((it) => {
    const b = document.createElement("button"); b.className = "inbox-row"; b.type = "button";
    b.dataset.chatId = it.id;
    const av = it.group ? '<span class="inbox-group-av">群</span>' : avatar(it.who);
    b.innerHTML = av + '<span class="inbox-main"><span class="inbox-name"></span>' +
      '<span class="inbox-preview"></span></span>' +
      (it.pinned ? '<span class="inbox-pin">置顶</span>' : "") +
      (it.memory ? '<span class="inbox-mem">记得晨会</span>' : "") +
      '<span class="inbox-dot"></span>';
    b.querySelector(".inbox-name").textContent = it.title;
    b.querySelector(".inbox-preview").textContent = it.preview || "";
    b.onclick = () => { root.classList.add("hidden"); if (window.MEINV) MEINV.state.chatOpen = false; current = null; onPick(it.id); };
    wrap.appendChild(b);
  });
  const later = document.createElement("button");
  later.className = "chat-reply-btn inbox-later"; later.type = "button";
  later.innerHTML = '<span class="cr-label">' + (items.length ? "稍后读" : "返回剧情") + '</span><span class="cr-tx">先推进剧情，收件箱随时可打开补回 ▸</span>';
  later.onclick = () => { root.classList.add("hidden"); if (window.MEINV) MEINV.state.chatOpen = false; current = null; onPick(null); };
  listEl.appendChild(wrap); listEl.appendChild(later);
  requestAnimationFrame(() => { listEl.scrollTop = 0; });
}
const DEMO = {
  "demo-su": {
    title: "苏小满", members: ["su"],
    steps: [
      { from: "su", type: "text", tx: "榜一大哥！！下播第一件事就是找你🥺" },
      { from: "su", type: "sticker", tx: "🥺💗" },
      { from: "su", type: "voice", voice: "v13su1", dur: 2 },
      { from: "su", type: "image", img: "assets/char/su_bar.png", tx: "今晚的自拍，只发你一个人" },
      { from: "su", type: "recall", tx: "其实我昨晚梦到你了，梦里你牵我手了" },
      { reply: { options: [
        { label: "拒绝", tx: "别闹，我严肃躺平了。", favor: 520, after: [
          { from: "su", type: "text", tx: "拒绝我？？更爱了！！这含人量，夯爆了！" },
          { from: "su", type: "sticker", tx: "😍🔥" } ] },
        { label: "敷衍", tx: "嗯。", favor: 520, after: [
          { from: "su", type: "text", tx: "一个嗯字！高冷！家人们谁懂啊，他越敷衍我越上头！" } ] },
        { label: "反撩", tx: "自拍不错。真人更好看。", favor: 999, after: [
          { from: "su", type: "text", tx: "！！！大哥你撩我！心跳爆表了，今晚直播间要炸了💗" },
          { from: "su", type: "voice", voice: "v13su1", dur: 2 } ] },
      ] } },
      { from: "su", type: "text", tx: "对了，明天我生日直播，你必须来。榜一专座，给你留的。" },
      { reply: { options: [
        { label: "拒绝", tx: "不去，躺平。", favor: 520, after: [
          { from: "su", type: "text", tx: "躺平也行，我把直播间搬到你床边！" } ] },
        { label: "答应", tx: "行吧，就一会儿。", favor: 999, after: [
          { from: "su", type: "text", tx: "耶！！说好了，不许反悔，反悔我哭给你看🥺" } ] },
      ] } },
    ],
  },
  "demo-group": {
    title: "六位大小姐 + 许曼柔", group: true,
    members: ["shen", "lin", "jiang", "su", "gu", "tang", "xu"],
    steps: [
      { from: "shen", type: "text", tx: "@章韦碣 今晚陪我加班。其他人不许抢。" },
      { from: "jiang", type: "text", tx: "凭什么！他先答应陪我对台词的！" },
      { from: "lin", type: "text", tx: "韦碣身体要紧，今晚喝我炖的汤，早点休息。" },
      { from: "su", type: "text", tx: "家人们！修罗场直播中！榜一大哥被包围啦🔥" },
      { from: "gu", type: "text", tx: "合同第七条：他归我管。各位，请排队。" },
      { from: "tang", type: "text", tx: "韦碣哥哥小时候说过娶我的！你们都让开！" },
      { from: "xu", type: "text", tx: "小坏蛋，姐姐这儿有夜宵。@章韦碣 来不来？" },
      { from: "shen", type: "voice", voice: "c816v2", dur: 2 },
      { reply: { options: [
        { label: "拒绝全场", tx: "都别抢，我严肃躺平。", favor: 999, after: [
          { from: "jiang", type: "text", tx: "躺平？！那我躺你旁边！" },
          { from: "shen", type: "text", tx: "……那就一起躺。会议室沙发够大。" },
          { from: "xu", type: "text", tx: "姐姐带毯子。谁都不许走。" } ] },
        { label: "敷衍", tx: "嗯，你们聊。", favor: 720, after: [
          { from: "su", type: "text", tx: "他嗯了！他对我嗯的！你们听见没！" },
          { from: "gu", type: "text", tx: "记录在案。这个嗯，归我。" } ] },
        { label: "反撩全场", tx: "别吵了，今晚都陪我。", favor: 1314, after: [
          { from: "tang", type: "text", tx: "！！！韦碣哥哥开窍了！" },
          { from: "lin", type: "text", tx: "那……汤炖七份。心跳好快。" },
          { from: "jiang", type: "sticker", tx: "😳💗🔥" } ] },
      ] } },
    ],
  },
};
window.MeinvChat = { open, openInbox, close, DEMO, stats, NAMES, RECALL_EGGS };
})();
