#!/usr/bin/env python3
"""v17 抖音女拳网红线：第八集后、第九集旅行前插入。
碰瓷剪辑带节奏→热搜网暴→旧女主按认识名单反应→三分支应对→完整视频反转翻车。
幂等：重跑先删 v17* 节点再插入。输出 qa/v17-voice-todo.json。"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, "data/story.json")
d = json.load(open(P, encoding="utf-8"))
N = d["nodes"]
for k in [k for k in N if k.startswith("v17")]:
    del N[k]
d["characters"]["fist"] = {"age": 29, "color": "#9333ea", "name": "王美玲"}
d["chapter"] = "全本（十集事件分集）v17"

SP = {"zhang": "章韦碣", "shen": "沈清晏", "lin": "林晚晴", "jiang": "姜星遥",
      "su": "苏小满", "gu": "顾令仪", "tang": "唐小棠", "lu": "陆天骄",
      "buddy": "陈大炮", "fist": "王美玲", "sys": "", "none": "", "net": "网友"}
def add(i, who, tx, nxt=None, bg="restaurant", expr="normal", **kw):
    n = {"who": who if who != "net" else "sys", "sp": SP[who], "tx": tx,
         "bg": bg, "expr": expr}
    if nxt: n["next"] = nxt
    n.update(kw); N[i] = n; return n

# ---- 开场：咖啡馆日常碰瓷 ----
add("v1701", "none", "旅行定下来前，先下楼买杯咖啡。", "v1702")
add("v1702", "buddy", "（电话里）哥，两杯冰美式，少冰！", "v1703", bg="living")
add("v1703", "zhang", "知道了。你先把袜子穿上。", "v1704", bg="living", expr="cool")
add("v1704", "none", "咖啡馆排队，前面还有两个人。", "v1705")
add("v1705", "fist", "家人们，今天探店，顺便聊聊下头男。", "v1706", expr="smug")
add("v1706", "none", "她举着手机，从侧面挤到队首。", "v1707")
add("v1707", "zhang", "美女，队尾在后面。", "v1708", expr="cool")
add("v1708", "fist", "你推我干嘛？", "v1709", expr="angry", tone="flustered")
add("v1709", "zhang", "我离你一米。", "v1710", expr="cool")
add("v1710", "fist", "家人们谁懂啊，他还瞪我！", "v1711", expr="angry", tone="flustered")
add("v1711", "none", "店员探头。后面排队的人，默默举起手机。", "v1712")
add("v1712", "fist", "男的插队还理直气壮，典中典。", "v1713", expr="smug")
add("v1713", "zhang", "镜头转一下，队在我后面。", "v1714", expr="cool")
add("v1714", "fist", "抛开事实不谈，你态度就有问题！", "v1715", expr="angry", tone="flustered")
add("v1715", "buddy", "哥，我在直播间看见你了！", "v1716", bg="living", expr="shock")
# 选择1
add("v1716", "zhang", "镜头怼脸，怎么处理？", None, expr="cool", choices=[
    {"label": "买完咖啡，走人", "next": "v1717", "hint": "冷处理", "memory": "fist_cold1",
     "stats": {"hot": 2}, "add": {"style_cold": 1}, "set": {"fist_cold": 1}},
    {"label": "当众把队形讲清", "next": "v1721", "hint": "正面刚", "memory": "fist_fight1",
     "stats": {"hot": 3}, "add": {"style_tease": 1}, "set": {"fist_fight": 1}},
    {"label": "对镜头比个耶", "next": "v1725", "hint": "反向整活", "memory": "fist_meme1",
     "stats": {"hot": 3}, "add": {"style_flirt": 1}, "set": {"fist_meme": 1}},
])
# 冷处理支
add("v1717", "zhang", "两杯冰美式，少冰。", "v1718", expr="cool")
add("v1718", "fist", "他心虚了！他不敢看镜头！", "v1719", expr="smug")
add("v1719", "zhang", "谢谢。借过。", "v1720", expr="cool")
add("v1720", "none", "他拎着咖啡走了。她对着背影，讲了三分钟。", "v1729")
# 正面刚支
add("v1721", "zhang", "我排第三，她刚进来。", "v1722", expr="cool")
add("v1722", "net", "弹幕：好像是这么回事？", "v1723")
add("v1723", "fist", "孝子别洗了！他急了他急了！", "v1724", expr="angry", tone="flustered")
add("v1724", "zhang", "急的是插队的人。", "v1729", expr="cool")
# 整活支
add("v1725", "zhang", "（比耶）家人们，咖啡少冰。", "v1726", expr="smug")
add("v1726", "net", "弹幕：哈哈哈哈这哥们谁？", "v1727")
add("v1727", "fist", "你蹭我流量？破防了吧！", "v1728", expr="angry", tone="flustered")
add("v1728", "zhang", "蹭到了。谢谢老板。", "v1729", expr="cool")
# 发酵：剪辑小作文热搜
add("v1729", "none", "当晚八点，一条视频冲上同城热搜。", "v1730", bg="living", fx="shock")
add("v1730", "buddy", "哥！你被挂了！", "v1731", bg="living", expr="shock")
add("v1731", "none", "标题：《咖啡馆下头男，推搡女生还嘴硬》", "v1732", bg="living")
add("v1732", "zhang", "推搡？视频剪得挺有想象力。", "v1733", bg="living", expr="cool")
add("v1733", "fist", "小作文我写好了，集美们评评理。", "v1734", bg="living", expr="cry", tone="soft")
add("v1734", "net", "评论：退退退！这种男的挂他！", "v1735", bg="living")
add("v1735", "net", "评论：前排，心疼姐姐。", "v1736", bg="living")
add("v1736", "buddy", "哥，私信都爆了，全是骂你的。", "v1737", bg="living", expr="shock")
add("v1737", "zhang", "先吃饭。手机一条接一条。", "v1738", bg="living", expr="cool")
# 旧女主反应链：沈(必)→顾(必)→唐(必)→林(必)→姜(条件)→苏(条件)
add("v1738", "shen", "热搜我看了。公关在压。", "v1739", bg="office", expr="cool", tone="cold")
add("v1739", "zhang", "不用压。清者自清。", "v1740", bg="living", expr="cool")
add("v1740", "shen", "清者自清，是给没钱的人说的。", "v1741", bg="office", expr="cool", tone="cold")
add("v1741", "gu", "视频已存证。律师函拟好了。", "v1742", bg="office", expr="cool", tone="cold")
add("v1742", "gu", "第一条：删帖。第二条：道歉。", "v1743", bg="office", expr="cool", tone="cold")
add("v1743", "zhang", "顾律师，你比我还急。", "v1744", bg="living", expr="smug")
add("v1744", "gu", "只谈生意。你的名誉，是资产。", "v1745", bg="office", expr="cool", tone="cold")
add("v1745", "tang", "我下场了！评论区对喷三百楼！", "v1746", bg="living", expr="angry", tone="flustered")
add("v1746", "tang", "她剪掉排队那段！我去找原视频！", "v1747", bg="living", expr="smug")
add("v1747", "zhang", "小棠，喝口茶，别上头。", "v1748", bg="living", expr="cool")
add("v1748", "lin", "少看手机。血压会上去。", "v1749", bg="living", expr="normal", tone="soft")
add("v1749", "lin", "汤熬好了。明天送去，不给网暴的人。", "v1750", bg="living", expr="smug", tone="soft")
# 姜条件
add("v1750", "none", "手机又震了一下。", "v1751", bg="living", routes=[
    {"if": {"flag": "met_jiang"}, "next": "v1751"},
    {"if": {"flag": "met_su"}, "next": "v1754"},
    {"if": {"default": True}, "next": "v1757"}])
add("v1751", "jiang", "如何呢，又能怎。", "v1752", bg="living", expr="cool")
add("v1752", "jiang", "我转发了。配文：排队是美德。", "v1753", bg="living", expr="smug")
add("v1753", "zhang", "你粉丝比她多十倍。", "v1754", bg="living", expr="cool", routes=[
    {"if": {"flag": "met_su"}, "next": "v1754"},
    {"if": {"default": True}, "next": "v1757"}])
# 苏条件
add("v1754", "su", "家人们，今天不卖货，澄清个事。", "v1755", bg="living", expr="normal")
add("v1755", "su", "这哥们我认识，插队？他懒得插。", "v1756", bg="living", expr="smug")
add("v1756", "net", "弹幕：榜一哥风评被害哈哈哈", "v1757", bg="living")
# 选择2 应对策略
add("v1757", "buddy", "哥，她开直播了，在线十万！", "v1758", bg="living", expr="shock")
add("v1758", "fist", "今晚直播间，咱们把话说清！", "v1759", bg="living", expr="smug")
add("v1759", "zhang", "怎么接这波流量？", None, bg="living", expr="cool", choices=[
    {"label": "关手机，等证据", "next": "v1760", "hint": "冷处理", "memory": "fist_cold2",
     "stats": {"hot": 2}, "add": {"style_cold": 1}, "set": {"fist_strategy": "cold"}},
    {"label": "连麦，当面对线", "next": "v1765", "hint": "正面刚", "memory": "fist_fight2",
     "stats": {"hot": 4}, "add": {"style_tease": 1}, "set": {"fist_strategy": "fight"}},
    {"label": "开直播，卖咖啡豆", "next": "v1770", "hint": "反向整活", "memory": "fist_meme2",
     "stats": {"hot": 4}, "add": {"style_flirt": 1}, "set": {"fist_strategy": "meme"}},
])
# 冷处理：网暴升级→监控到位
add("v1760", "none", "他关了手机，陪大炮打了两局游戏。", "v1761", bg="living")
add("v1761", "fist", "他躲了！这就是心虚！", "v1762", bg="living", expr="smug")
add("v1762", "buddy", "哥，热搜第三了，你还睡得着？", "v1763", bg="living", expr="shock")
add("v1763", "zhang", "睡得着。监控比嘴靠谱。", "v1764", bg="living", expr="cool")
add("v1764", "shen", "咖啡馆监控，拿到了。", "v1775", bg="office", expr="cool", tone="cold")
# 正面刚：连麦对线
add("v1765", "zhang", "连麦吧。队形，一次说清。", "v1766", bg="living", expr="cool")
add("v1766", "fist", "连就连！谁怕谁啊！", "v1767", bg="living", expr="angry", tone="flustered")
add("v1767", "fist", "你就说，你推没推我？", "v1768", bg="living", expr="angry", tone="flustered")
add("v1768", "zhang", "谈事实。监控在路上。", "v1769", bg="living", expr="cool")
add("v1769", "net", "弹幕：她下播了？？？", "v1775", bg="living")
# 整活：直播带货
add("v1770", "zhang", "家人们，咖啡馆的豆子，上链接。", "v1771", bg="living", expr="smug")
add("v1771", "buddy", "哥！在线人数破五万了！", "v1772", bg="living", expr="shock")
add("v1772", "net", "弹幕：下单了，支持排队哥！", "v1773", bg="living")
add("v1773", "fist", "他蹭我热度带货！集美们冲他！", "v1774", bg="living", expr="angry", tone="flustered")
add("v1774", "zhang", "冲进直播间也行，记得排队。", "v1775", bg="living", expr="cool")
# 反转：完整视频+恰烂钱被扒
add("v1775", "none", "第二天中午，唐小棠找到的原视频发了出来。", "v1776", bg="living", fx="sparkle", txByFlag={"flag": "fist_strategy", "map": {"cold": "第二天中午，沈清晏调的监控发了出来。", "fight": "第二天中午，连麦录屏被逐帧扒了出来。", "meme": "第二天中午，带货直播间人数碾压了她。"}, "default": "第二天中午，唐小棠找到的原视频发了出来。", "voiceMap": {"cold": "v1775_cold", "fight": "v1775_fight", "meme": "v1775_meme"}})
add("v1776", "net", "评论：她插队还倒打一耙？", "v1777", bg="living")
add("v1777", "net", "评论：剪辑鬼才，退退退的是她吧。", "v1778", bg="living")
add("v1778", "buddy", "哥！她以前碰瓷过三家店！", "v1779", bg="living", expr="shock")
add("v1779", "none", "MCN剧本流出：挑对立，恰烂钱，一条八万。", "v1780", bg="living")
add("v1780", "fist", "合同签了三年……我不敢不发。", "v1781", bg="living", expr="cry", tone="soft")
add("v1781", "gu", "律师函第二条，道歉置顶七天。", "v1782", bg="office", expr="cool", tone="cold")
add("v1782", "fist", "（直播里）对不起……我删帖，我道歉。", "v1783", bg="living", expr="cry", tone="soft")
add("v1783", "none", "品牌解约，掉粉四十万，账号限流七天。", "v1784", bg="living")
add("v1784", "lu", "这波热度，我陆天骄也要蹭！", "v1785", bg="banquet", expr="smug")
add("v1785", "net", "评论：这谁？保安服挺合身。", "v1786", bg="living")
add("v1786", "lu", "……我先撤了。", "v1787", bg="banquet", expr="shock")
# 收尾日常
add("v1787", "tang", "赢了！茶馆今晚我请客！", "v1788", bg="restaurant", expr="smug")
add("v1788", "shen", "热搜撤了。咖啡，记我账上。", "v1789", bg="office", expr="cool", tone="cold")
add("v1789", "zhang", "排队买的，格外香。", "v1790", bg="living", expr="cool")
add("v1790", "buddy", "哥，旅行去哪，明天真得定了！", "c801", bg="living")

# 接入：v14g4 系列原指向 c801 改指向 v1701
for i in ["v14g4c3", "v14g4t3", "v14g4f3"]:
    if N[i].get("next") == "c801": N[i]["next"] = "v1701"
for r in N["v14g4"].get("routes", []):
    if r.get("next") == "c801": r["next"] = "v1701"
if N["v14g4"].get("next") == "c801": N["v14g4"]["next"] = "v1701"

json.dump(d, open(P, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
todo = sorted(k for k in N if k.startswith("v17"))
json.dump(todo, open(os.path.join(ROOT, "qa/v17-voice-todo.json"), "w"), ensure_ascii=False)
print("nodes", len(N), "v17", len(todo))
