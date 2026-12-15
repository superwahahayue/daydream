#!/usr/bin/env python3
"""v13 剧情自然度整改：修 P0/P1 硬矛盾与不自然，见 qa/v13-naturalness-report.md。
只改台词/说话人/选择标签 + 少量插入过渡节点（v13* id），不删节点，旧存档兼容。
产出 qa/v13-voice-todo.json（改词+新增节点+聊天语音，供 gen_voices_v13 重录）。"""
import json, os, re, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data/story.json")
d = json.load(open(SRC, encoding="utf-8")); N = d["nodes"]
bak = os.path.join(ROOT, "qa/backup-pre-v13"); os.makedirs(bak, exist_ok=True)
for f in ["data/story.json", "data/story.js", "README.md", "index.html"]:
    p = os.path.join(ROOT, f)
    if os.path.exists(p): shutil.copy(p, os.path.join(bak, os.path.basename(f)))
changed = {}   # voice id -> {id,sp,tx,tone}
def set_tx(nid, tx, sp=None, who=None):
    n = N[nid]
    if sp is not None: n["sp"] = sp
    if who is not None: n["who"] = who
    if n["tx"] != tx:
        n["tx"] = tx
        changed[nid] = {"id": nid, "sp": n.get("sp", ""), "tx": tx, "tone": n.get("tone")}
def ins(nid, after, who, sp, tx, bg, expr="normal", routes=None):
    """在 after 之后插入新节点，after 原 next 成为新节点 next（或 routes 分流）。"""
    assert nid not in N, nid
    nxt = N[after].get("next")
    node = {"who": who, "sp": sp, "tx": tx, "bg": bg, "expr": expr, "next": nxt}
    if routes: node["routes"] = routes
    N[nid] = node; N[after]["next"] = nid
    changed[nid] = {"id": nid, "sp": sp, "tx": tx, "tone": None}
    return nid

# ---------- P0 硬矛盾 ----------
# 50亿来源统一：三年前卖公司套现（非家族信托/躺平攒）
set_tx("p58", "您三年前卖公司那笔款，季报送到了。")
set_tx("c486", "卖公司剩的。没花完。")
# 老板看过投屏还嘲讽4800 -> 改成酸话
set_tx("p108", "有钱了不起？还不是没工作。")
set_tx("p109", "他酸成这样了？")
# 竞业：二集沈只暂缓执行、条款待审；五集原公司股东索赔才成立
set_tx("c1157", "第五天，竞业条款复核。")
set_tx("c1158", "竞业不签，你哪儿也去不了！")
set_tx("c1160", "竞业条款，我收购后重新审。")
set_tx("c1161", "你疯了？为他改条款？")
set_tx("c1162", "条款不合理，就该改。")
set_tx("c1163", "复核期间，暂不执行。")
set_tx("c1164", "谢了。欠你一顿。")
set_tx("c1165", "记着。别想赖。")
set_tx("c3158", "原公司股东索赔？竞业八百万？")
set_tx("c412", "原公司股东索赔八百万，委托我。")
set_tx("c423", "案子能不能撤，看证据。")
set_tx("c491", "证据链断了。案子，我撤。")
set_tx("c472", "陆家资金链，撑不过八千万。")  # 保留，下一句交代动机
set_tx("c474", "只谈生意。提醒你，是顺手。")
# 房租统一涨三成 + 房东说话人
set_tx("c2122", "小棠，下月房租涨三成。")
set_tx("c2123", "三成？合同还没到期！")
for nid in ["c517", "c520", "c523"]:
    N[nid]["who"] = "elder"; N[nid]["sp"] = "房东"
    changed[nid] = {"id": nid, "sp": "房东", "tx": N[nid]["tx"], "tone": N[nid].get("tone")}
# 赵天豪身份跳变：八集MCN经理/经纪人改新人物名（who mate 立绘占位，名字分开）
for nid, tx in [("c762", None), ("c766", None), ("c789", None), ("c791", None), ("c795", None)]:
    N[nid]["sp"] = "刘经理" if nid != "c789" else "经纪人"
    if nid in ("c791", "c795"): N[nid]["sp"] = "经纪人"
    changed[nid] = {"id": nid, "sp": N[nid]["sp"], "tx": N[nid]["tx"], "tone": N[nid].get("tone")}
# 游艇线赵天豪船员 -> 陈大炮转述（c8126 上下文查）
# 报告乌龙：同名章伟杰 vs 章韦碣，交代是急诊登记听错+报告不该外泄的自责
set_tx("c353", "急诊登记把名字听错了。")
set_tx("c354", "报告是隔壁床章伟杰的，串了。")
set_tx("c355", "乌龙，是我没核对。抱歉。")
# 丝瓜汤收件人漂移：食谱给沈，他顺手多煮一碗送林，交代转手
set_tx("c394", "食谱是给沈总的。他多煮了一碗。")
set_tx("c395", "第一碗给沈总，咸了。")
set_tx("c398", "第二天，沈总没来，汤淡了。")
set_tx("c399", "别浪费。夜班那位，送过去吧。")
# 姜躲狗仔又当众清唱：交代包厢清唱不露面/帘后唱
set_tx("c645", "姜小姐，帘子后面唱一首？")
set_tx("c647", "她没摘帽，站在帘子后面。")
set_tx("c648", "清唱一首。唱完，我从后门走。")
# 八集时间线：四天直播史加倒叙标记，晚宴在四天后
set_tx("c714", "四天前，他第一次点进她直播间。")
set_tx("c754", "四天后，品牌晚宴开席。")
set_tx("c710", "品牌晚宴的邀请，四天后。")
# 外套零铺垫（演唱会线 c7103 选项）：改成不依赖外套
for o in N["c7103"]["choices"]:
    if "外套" in o["label"]: o["label"] = "票根先欠着，慢慢还"
set_tx("c9118", "接机牌写小点。别上热搜。")
set_tx("c9119", "写小点。字还是大。")
# 苏结局榜一回调（艺术展线无榜一）：改通用
set_tx("c9126", "合作官宣，弹幕都炸了！")
# 终集物件按认识名单动态出现（routes 分流）
set_tx("c902", "在场的人都到了，灯火通明。")
set_tx("c905", "桌上摆着几样小东西，都是这阵子的。")
set_tx("c907", "一份合同，压在茶壶边上。")
set_tx("c908", "他看了一眼，笑了笑。")
ins("v13o1", "c907", "sys", "", "话筒模型，是巡演后台留下的。", "banquet",
    routes=[{"if": {"flag": "met_jiang"}, "next": "v13o2"}, {"if": {"default": True}, "next": "c908"}])
# 上面 ins 把 c907.next 指向 v13o1、v13o1.next=c908；但 routes 决定去向，需 v13o2/v13o3 链
N["v13o2"] = {"who": "sys", "sp": "", "tx": "直播间的牌子，苏小满寄来的。", "bg": "banquet", "expr": "normal", "next": "c908",
              "routes": [{"if": {"flag": "met_xu"}, "next": "v13o3"}, {"if": {"default": True}, "next": "c908"}]}
N["v13o3"] = {"who": "sys", "sp": "", "tx": "一枝茉莉，海岛的风带过来的。", "bg": "banquet", "expr": "normal", "next": "c908",
              "routes": [{"if": {"flag": "met_xu"}, "next": "c908"}, {"if": {"default": True}, "next": "c908"}]}
# 修正：v13o1 本身只在 met_jiang 时显示 -> 用 c907 的 routes 控制
N["c907"]["routes"] = [{"if": {"flag": "met_jiang"}, "next": "v13o1"},
                       {"if": {"flag": "met_su"}, "next": "v13o2"},
                       {"if": {"flag": "met_xu"}, "next": "v13o3"},
                       {"if": {"default": True}, "next": "c908"}]
N["v13o1"]["routes"] = [{"if": {"flag": "met_su"}, "next": "v13o2"},
                        {"if": {"flag": "met_xu"}, "next": "v13o3"},
                        {"if": {"default": True}, "next": "c908"}]
for nid in ["v13o2", "v13o3"]:
    changed[nid] = {"id": nid, "sp": "", "tx": N[nid]["tx"], "tone": None}
# 终集已认识者台词（姜/苏/许条件出现，许不求婚递茉莉，姜苏撑场）
ins("v13f1", "c935", "jiang", "姜星遥", "巡演间隙，我回来撑个场。", "banquet", "cool",
    routes=[{"if": {"flag": "met_su"}, "next": "v13f2"}, {"if": {"flag": "met_xu"}, "next": "v13f3"}, {"if": {"default": True}, "next": "c936"}])
N["c935"]["routes"] = [{"if": {"flag": "met_jiang"}, "next": "v13f1"},
                       {"if": {"flag": "met_su"}, "next": "v13f2"},
                       {"if": {"flag": "met_xu"}, "next": "v13f3"},
                       {"if": {"default": True}, "next": "c936"}]
N["v13f2"] = {"who": "su", "sp": "苏小满", "tx": "家人们，今晚不卖货，看热闹。", "bg": "banquet", "expr": "normal", "next": "c936",
              "routes": [{"if": {"flag": "met_xu"}, "next": "v13f3"}, {"if": {"default": True}, "next": "c936"}]}
N["v13f3"] = {"who": "xu", "sp": "许曼柔", "tx": "我不抢。我把茉莉，放在这儿。", "bg": "banquet", "expr": "shy", "next": "c936"}
for nid in ["v13f2", "v13f3"]:
    changed[nid] = {"id": nid, "sp": N[nid]["sp"], "tx": N[nid]["tx"], "tone": None}
set_tx("c936", "哥，今晚这场面，名流都看着！")
set_tx("c914", "群聊首建，在场的人都在群里。")
# 结局选项去婚约误导：姜=等巡演归来，苏=合作，顾=合伙人（非全员沦陷）
for o in N["c967"]["choices"]:
    if "姜星遥" in o["label"]: o["label"] = "巡演归来 · 等姜星遥"; o["hint"] = "唱完巡演，回来再慢慢说"
    if "苏小满" in o["label"]: o["label"] = "合作官宣 · 和苏小满做大工作室"; o["hint"] = "先谈合作，别的慢慢来"
    if "顾令仪" in o["label"]: o["label"] = "条文终身 · 和顾令仪做合伙人"; o["hint"] = "只谈生意，也谈一辈子生意"
    if "全都要" in o["label"]: o["label"] = "慢慢来 · 四个人一起过日子"
set_tx("c9129", "谈恋爱伤流量。这话，先留着。")
set_tx("c9130", "先把工作室做大。别的，慢慢来。")
set_tx("c9135", "合伙人协议，第一条，终身有效。")
set_tx("c9137", "顾律师签终身，条文都软了！")
set_tx("c9140", "私人问题，今晚可以答一句。")
set_tx("c9141", "那问一句，合伙人做一辈子？")
set_tx("c9142", "……签了。别让我亏。")
# 许怀孕交代时间跨度（海岛之后数月、关系确认过）
set_tx("c9107", "海岛回来这几个月……我去查过了。")
set_tx("c9154", "小家伙的事……回头慢慢说。")
set_tx("c889", "这鱼腥味……胃里翻得厉害。")
set_tx("c894", "她把检查单，悄悄收进口袋。")

# ---------- P1 不自然 ----------
# 系统旁白跳出来解释剧情/宣布心动 -> 改具体画面
meta = {
 "c609": "今晚去哪玩？想好了再说。", "c830": "旅行去哪？定了就不改了。",
 "c713": "今晚去哪？另一张邀请，只能过期了。", "c701": "第八集，合同先到了桌上。",
 "c5100": "夜色里，日子照常往前。", "c6207": "邀约还摊在桌上，没收。",
 "c7144": "旅行去哪，明天再定。", "c8167": "哥，明晚见，自求多福。",
 "c2151": "茶香里，她多看了他一眼。", "c899": "她站在院门口，看了很久。",
 "c7135": "陈大炮把自拍，存成了表情包。", "c6187": "他把手机扣在桌上，装睡到底。",
 "c5103": "夜里，邀约一条接一条。", "c967": "慢慢来的人，今晚要给一个答案了。",
 "c9gate": "走到今天，不是一天两天。", "c9gcold1": "他不追不赶，她们反而停不下来。",
 "c760": "苏小满，镜头外比镜头里还利落。", "c838": "许曼柔，民宿老板娘，话不多。",
 "c680": "苏小满，直播一姐，嘴比镜头快。", "c623": "姜星遥，顶流歌手，巡演在即。",
 "c441": "名流们交头接耳，声音压得很低。", "c464": "全场安静，锤子悬在半空。",
 "c826": None,
}
for nid, tx in meta.items():
    if tx and nid in N: set_tx(nid, tx)
# 选择标签去系统前缀
for n in N.values():
    for o in n.get("choices", []):
        o["label"] = re.sub(r"^(冷处理|挑逗|反撩)[：:]", "", o["label"])
        if o.get("hint") and ("长分支" in o["hint"] or "隐藏" in o["hint"]):
            o["hint"] = "签完就走，透透气"
# 六集 c590 与七集重复问：六集改成陈大炮提议、他没定，七集才是真选（旗标仍由c590预选->改为c590只提议不锁，c609三选全开）
for o in N["c609"]["choices"]:
    o.pop("onlyIfFlag", None)
set_tx("c590", "周末去哪玩？先想想。")
set_tx("c602", "哥，周末三张局，你挑一张！")
set_tx("c607", "先吃晚饭。局的事，饭后说。")
# 宅家三位轮番上门 -> 沈借厨房保留，唐改电话、林改微信（不到场）
set_tx("c6131", "水管忽然咕噜咕噜，开始漏水。")
set_tx("c6132", "（电话）开门……不对，你家水管又漏了？")
set_tx("c6133", "唐小棠，你耳朵是雷达？")
set_tx("c6134", "老街的水管，我闭眼都能修。先关总阀！")
set_tx("c6135", "电话那头，她指挥得比现场还急。")
set_tx("c6136", "茶馆老板娘，远程水管工。")
set_tx("c6143", "哥，厨房一个，电话一个，微信一个。")
# 九集远程救场加电话链条
set_tx("c850", "（电话）先关总阀，听见没！")
set_tx("c863", "（电话）财产分割第三条，白纸黑字。")
set_tx("c892", "（微信）干呕要重视，回来做检查。")
# 注资危机回收：五集拍卖后沈家资金链
ins("v13s1", "c4105", "shen", "沈清晏", "注资取消的窟窿，股权补上了。", "auction", "cool")
ins("v13s2", "v13s1", "zhang", "章韦碣", "那婚约，就更不用谈了。", "auction")
# 冷处理真实后果：二集冷处理后沈隔天没来蹭豆浆的交代（c1100 前插入仅冷线？无条件改旁白为她隔了一天）
set_tx("c199", "隔了一天，她才又出现。")
set_tx("c1101", "顺路。豆浆，蹭一口。")
# 聊天补姜/苏（绑事件）：八集尾苏聊天、九集前姜聊天（条件：认识才出现，用 routes 跳过）
# 苏聊天插入 c776 后
su_chat = {"who": "sys", "sp": "", "tx": "当晚，苏小满发来消息。", "bg": "living", "expr": "normal", "next": N["c776"]["next"],
  "chat": {"group": False, "members": ["su"], "steps": [
    {"from": "sys", "tx": "当晚 23:41", "type": "system"},
    {"from": "su", "tx": "家人们都睡了，就你还在线。", "type": "text"},
    {"from": "su", "tx": "工作室的牌子，明天挂。", "type": "text"},
    {"from": "su", "tx": "（语音）双排还来不来？就一局。", "type": "voice", "voice": "v13su1", "dur": 4},
    {"reply": {"options": [
      {"label": "就一局", "tx": "就一局。打完睡觉。", "favor": 2, "after": [{"from": "su", "tx": "辅助跟紧我，别乱跑哦。", "type": "text"}]},
      {"label": "逗她", "tx": "老板亲自带我上分？", "favor": 3, "after": [{"from": "su", "tx": "老板带飞，家人们作证！", "type": "text"}]},
      {"label": "反撩", "tx": "输了，你请我吃夜宵。", "favor": 3, "after": [{"from": "su", "tx": "……行。输了算我的。", "type": "text"}]}]}}]}}
N["v13chat_su"] = su_chat; N["c776"]["next"] = "v13chat_su"
changed["v13chat_su"] = {"id": "v13chat_su", "sp": "", "tx": su_chat["tx"], "tone": None}
changed["v13su1"] = {"id": "v13su1", "sp": "苏小满", "tx": "（语音）双排还来不来？就一局。", "tone": None}
# 姜聊天插入 c662 后（酒吧线认识后）
jiang_chat = {"who": "sys", "sp": "", "tx": "散场后，姜星遥发来消息。", "bg": "bar", "expr": "normal", "next": N["c662"]["next"],
  "chat": {"group": False, "members": ["jiang"], "steps": [
    {"from": "sys", "tx": "当晚 23:58", "type": "system"},
    {"from": "jiang", "tx": "外套我带走了。洗完还你。", "type": "text"},
    {"from": "jiang", "tx": "别跟人说今晚见过我。", "type": "text"},
    {"from": "jiang", "tx": "（语音）巡演第一站……你来不来，随便你。", "type": "voice", "voice": "v13jiang1", "dur": 5},
    {"reply": {"options": [
      {"label": "知道了", "tx": "知道了。外套不急。", "favor": 2, "after": [{"from": "jiang", "tx": "……嗯。别多想。", "type": "text"}]},
      {"label": "逗她", "tx": "随便我？那我可真去了。", "favor": 3, "after": [{"from": "jiang", "tx": "爱来不来。票我留一张。", "type": "text"}]},
      {"label": "反撩", "tx": "唱给我听的那首，再唱一遍？", "favor": 3, "after": [{"from": "jiang", "tx": "如何呢，又能怎。……下次吧。", "type": "text"}]}]}}]}}
N["v13chat_jiang"] = jiang_chat; N["c662"]["next"] = "v13chat_jiang"
changed["v13chat_jiang"] = {"id": "v13chat_jiang", "sp": "", "tx": jiang_chat["tx"], "tone": None}
changed["v13jiang1"] = {"id": "v13jiang1", "sp": "姜星遥", "tx": "（语音）巡演第一站……你来不来，随便你。", "tone": None}
# 聊天回复标签去模板（冷处理/挑逗/反撩 -> 具体话）
label_map = {"冷处理": "就这么回", "挑逗": "逗她一句", "反撩": "撩回去", "冷处理：装睡": "装睡"}
for n in N.values():
    if "chat" in n:
        for s in n["chat"]["steps"]:
            if "reply" in s:
                for o in s["reply"]["options"]:
                    o["label"] = label_map.get(o["label"], o["label"])
# 梗降频：砍价/豆浆/慢慢来 若干处换说法
set_tx("c6181", "明早买菜，你陪我去。")
set_tx("c6194", "沈清晏约明早买菜，去吗？")
set_tx("c804", "买菜砍价成功，省了八块。")
set_tx("c816", "沈清晏的消息，还没发完。")
set_tx("c909", "豆浆我买的，趁热。")
set_tx("c983", "豆浆我包了。你们慢慢过。")
set_tx("c994", "豆浆我包了。老街我常来。")
set_tx("c9116", "庆功的豆浆，我请。")
set_tx("c9127", "庆功宴，我订好了。")
set_tx("c9138", "豆浆我包了。合伙愉快。")
# 落选者秒祝福 -> 加情绪落差（沈结局唐/林先沉默）
set_tx("c972", "……茶我包了。续杯，一辈子。")
set_tx("c973", "汤也包了。……养生先行。")
set_tx("c984", "茶也包了。……老街管够。")
set_tx("c975", "明早买菜，你陪我去。")
# 唐定位 c372 交代
set_tx("c372", "你刚发朋友圈定位了，我顺路。")
# 沈七天太快：退婚后吹头发改散场门口等车
set_tx("c1236", "我送你。车在门口。")
set_tx("c1237", "屋檐下，她披着他的外套。")
set_tx("c1238", "今晚的事，别说出去。")
# 林凌晨值班室降速：改门外递汤
set_tx("c305", "……汤放门口吧。夜班还没完。")
set_tx("c3150", "汤放门口。我一会儿拿。")
set_tx("c3151", "放好了。趁热喝。")
set_tx("c8126", "那岛民宿老板娘，人可好了。", sp="船员", who="buddy")
set_tx("c8122", "海风吹着，茶香混着汤香。")
set_tx("c8128", "远处海岛，慢慢变小了。")
set_tx("c7108", "票根欠着，巡演完慢慢还。")
set_tx("c7111", "她把票根夹进歌词本，放进行李箱。")
# 版本标记
d["chapter"] = "全本（十集事件分集）v13"
json.dump(d, open(SRC, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump(list(changed.values()), open(os.path.join(ROOT, "qa/v13-voice-todo.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("nodes", len(N), "changed voice", len(changed))
