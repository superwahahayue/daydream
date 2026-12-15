#!/usr/bin/env python3
"""《我叫ZWJ》v7 序章故事化重构（幂等）：一条线性时间线，一天一集。
第1天吊老板+沈清晏，第2-7天林/姜/苏/顾/唐/许各一集（事件冲突->拒绝三选->上头钩子
->当晚私聊），第8-9天豪宅修罗场收束+群聊结尾一次。全部旧节点 id 保留（旧存档兼容），
新增 v201-v704 共24节点。改词/新增清单写 qa/v7-voice-todo.json（待配音）。
用法: python3 scripts/story_rework_v7.py && python3 scripts/embed_story.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/story.json"
data = json.loads(SRC.read_text(encoding="utf-8"))
N = data["nodes"]
changed, added = [], []


def set_tx(nid, tx):
    if N[nid]["tx"] != tx:
        N[nid]["tx"] = tx
        changed.append(nid)


def set_next(nid, nxt):
    N[nid]["next"] = nxt


def add(nid, node):
    if nid not in N:
        added.append(nid)
    N[nid] = node


def zhang(bg, tx, nxt=None, expr="normal"):
    return {"bg": bg, "expr": expr, "next": nxt, "sp": "章韦碣", "tx": tx, "who": "zhang"}


def her(bg, who, sp, tx, nxt, expr="gap", tone="gap", fx="hearts", stats=None, dm=None):
    n = {"bg": bg, "expr": expr, "fx": fx, "next": nxt, "sp": sp, "tx": tx, "who": who}
    if tone:
        n["tone"] = tone
    if stats:
        n["stats"] = stats
    if dm:
        n["dm"] = dm
    return n


def choice(bg, tx, options, who="zhang", sp="章韦碣", expr="shock"):
    return {"bg": bg, "choices": [{"label": a, "next": b} for a, b in options],
            "expr": expr, "sp": sp, "tx": tx, "who": who}


# ---------- 开场：第1天上午，第一人称冷开场（不剧透系统/七人） ----------
N["p01"]["chapterCard"] = {"goal": "目标：辞职躺平",
                           "sub": "第1天吊老板，之后一天认识一个她。越拒绝，她们越上头。",
                           "title": "序章《严肃躺平》"}
set_tx("p01", "我叫章韦碣。月薪四千八，账户五十亿。今天，我决定不装了。")
set_tx("i01", "周一早上八点五十九。晨会还有一分钟，老板已经在里面拍桌子了。")
N["i01"]["who"], N["i01"]["sp"] = "zhang", "章韦碣"
N["i01"]["choices"] = [{"label": "推门进去，听他骂完", "next": "o01"},
                       {"label": "门口站三秒，想想我的五十亿", "next": "i02"}]
for nid, tx in [("i02", "三年了。背锅、加班、扣绩效……我图啥？图他嗓门大？"),
                ("i03", "银行卡里躺着五十亿，密码我都快忘了。今天他再惹我，我就……"),
                ("i04", "门一推。晨会，开始了。")]:
    set_tx(nid, tx)
    N[nid]["who"], N[nid]["sp"] = "zhang", "章韦碣"
    N[nid].pop("dm", None)
set_next("i04", "o01")
set_tx("o01", "晨会。老板坐在主位，脸比锅底还黑。班味，冲天了。")
# o18b 删「收购协议」推送：收购只归沈清晏，消除因果冲突
set_tx("o18b", "我没废话，把手机投屏到会议室电视上。私人银行黑金页弹出：可用余额，五十亿。")
set_tx("o23", "刚走出公司大门，一排黑车停住。为首的女人下车，全场安静。")

# ---------- 第1集 沈清晏（第1天下午）-> 当晚私聊 m02 -> 第2天 ----------
set_next("o33", "m02")
set_next("m02", "o34")

# ---------- 第2集 林晚晴（第2天，医院） ----------
set_tx("o34", "第2天。沈清晏昨晚非说我脸色差，硬给我约了全身体检。医院走廊，林晚晴拿着报告冲出来。")
for nid in ["o34", "o35", "o36", "o37", "o38", "o39", "o40", "o41"]:
    N[nid]["bg"] = "door"
set_next("o37", "v201")
add("v201", choice("door", "她把微信二维码怼到我面前。怎么拒绝？",
                   [("不用，我壮得像头牛", "o38"),
                    ("汤可以喝，微信就算了", "v202"),
                    ("我只想回家躺平，真的", "v203")]))
add("v202", zhang("door", "汤我喝，微信就算了。我这人，不回消息的。"))
add("v203", zhang("door", "姐姐，我只想回家躺平。躺平的人，不需要照顾。"))
set_next("o38", "o39"); set_next("v202", "o39"); set_next("v203", "o39")
set_tx("o40", "护士跑过来小声说：报告拿错了，他健康得很。林晚晴，假装没听见。")
set_next("o40", "v204")
add("v204", her("door", "lin", "林晚晴",
                "报告拿错了……可汤我都炖上了。你不喝，我哭给你看。",
                "o41", stats={"favor": 9999}, dm=["报告拿错了", "汤都炖上了", "越拒绝越心疼"]))
set_next("o41", "m07"); set_next("m07", "o42")

# ---------- 第3集 姜星遥（第3天，商场活动） ----------
set_tx("o42", "第3天。林晚晴的汤还没喝完，商场大屏上姜星遥在办活动。我就路过买杯奶茶，被她一眼逮住。")
for nid in ["o42", "o43", "o44", "o45", "o46", "o47", "o48"]:
    N[nid]["bg"] = "banquet"
set_next("o45", "v301")
add("v301", choice("banquet", "她堵着后台门不让我走。怎么拒绝？",
                   [("合影不拍，微信不加", "o46"),
                    ("八千万？那你得给我开发票", "v302"),
                    ("转身就跑，奶茶都不要了", "v303")]))
add("v302", zhang("banquet", "八千万？那你得给我开张发票。抬头写：躺平专用。"))
add("v303", zhang("banquet", "我转身就跑，奶茶都不要了。跑得比她粉丝还快。"))
set_next("o46", "o47"); set_next("v302", "o47"); set_next("v303", "o47")
set_next("o47", "v304")
add("v304", her("banquet", "jiang", "姜星遥",
                "经纪人，别拦我。活动可以推，他不行。今天他必须给我个说法！",
                "o48", tone="flustered", stats={"favor": 9999, "hot": 20},
                dm=["活动都推了", "金主别跑", "傲娇破防"]))
set_next("o48", "m12"); set_next("m12", "o49")

# ---------- 第4集 苏小满（第4天周末，漫展） ----------
set_tx("o49", "第4天，周末。姜星遥昨晚直播提了我一句，热搜炸了。我戴口罩去漫展躲清净，苏小满正在直播。")
for nid in ["o49", "o50", "o51", "o52", "o53", "o54", "o55"]:
    N[nid]["bg"] = "banquet"
set_next("o52", "v401")
add("v401", choice("banquet", "直播镜头怼着我，弹幕全在起哄。怎么拒绝？",
                   [("不露脸，不见面，榜一已下线", "o53"),
                    ("榜一？榜一早退网了", "v402"),
                    ("压低帽子，装路人", "v403")]))
add("v402", zhang("banquet", "榜一？榜一早退网了。现在站你面前的，是路人甲。"))
add("v403", zhang("banquet", "我压低帽子装路人。可惜，这身躺平气质藏不住。"))
set_next("o53", "v404"); set_next("v402", "v404"); set_next("v403", "v404")
add("v404", {"bg": "banquet", "dm": ["弹幕炸了", "榜一别跑", "越拒绝越上头"],
             "expr": "normal", "fx": "sparkle", "next": "o54", "sp": "",
             "tx": "弹幕刷疯了：他越跑，她越爱。直播间人数，坐火箭往上窜。", "who": "none"})
set_next("o55", "m17"); set_next("m17", "o56")

# ---------- 第5集 顾令仪（第5天，律所） ----------
set_tx("o56", "第5天。苏小满把我挂上热搜，前公司趁机扣我辞职补偿，还发了竞业警告。我去律所找人，撞见顾令仪。")
for nid in ["o56", "o57", "o58", "o59", "o60", "o61", "o62"]:
    N[nid]["bg"] = "office"
set_next("o59", "v501")
add("v501", choice("office", "她把合同推到我面前，免费接案。怎么拒绝？",
                   [("查我？律师都这么闲吗", "o60"),
                    ("免费接案？顾律师，你图啥", "v502"),
                    ("合同不签，我只想躺平", "v503")]))
add("v502", zhang("office", "免费接案？顾律师，你图啥？图我月薪四千八？"))
add("v503", zhang("office", "合同我不签。我只想躺平，躺平的人不打官司。"))
set_next("o60", "o61"); set_next("v502", "o61"); set_next("v503", "o61")
set_next("o61", "v504")
add("v504", her("office", "gu", "顾令仪",
                "补偿金我帮你追，竞业警告我帮你打回去。条件只有一个：微信，通过一下。",
                "o62", tone="cold", stats={"favor": 9999},
                dm=["补偿金追回", "竞业警告打回", "条件是加微信"]))
set_next("o62", "m22"); set_next("m22", "o63")

# ---------- 第6集 唐小棠（第6天，老街） ----------
set_tx("o63", "第6天。顾令仪刚把补偿金追回来，我去老街买煎饼。街角一个姑娘冲过来，眼睛都红了。")
set_next("o66", "v601")
add("v601", choice("door", "她拽着我袖子不撒手。怎么拒绝？",
                   [("五岁的话，也算数？", "o67"),
                    ("婚约这事，咱从长计议", "v602"),
                    ("我现在只想躺平，真的", "v603")]))
add("v602", zhang("door", "小棠，婚约这事，咱得从长计议。先让我把煎饼吃完。"))
add("v603", zhang("door", "我现在只想躺平。真的，躺平的人不结婚。"))
set_next("o67", "o68"); set_next("v602", "o68"); set_next("v603", "o68")
set_next("o68", "v604")
add("v604", her("door", "tang", "唐小棠",
                "煎饼我给你买，二十年的账我慢慢跟你算。先加微信，不许跑！",
                "o69", stats={"favor": 9999}, dm=["煎饼她买", "二十年的账", "不许跑"]))
set_next("o69", "m27"); set_next("m27", "o70")

# ---------- 第7集 许曼柔（第7天，新住处） ----------
set_tx("o70", "第7天。我搬进新住处，想清净清净。第一晚门铃就响了，邻居姐姐端着一锅汤。")
set_next("o72", "v701")
add("v701", choice("door", "她端着汤站在门口，笑得温柔。怎么拒绝？",
                   [("谢谢姐姐，我一个人躺平就够了", "o73"),
                    ("汤我收下，人就免了", "v702"),
                    ("姐姐，我这人，不回消息的", "v703")]))
add("v702", zhang("door", "姐姐，汤我收下，人就免了。我一个人，挺好的。"))
add("v703", zhang("door", "姐姐，我这人，不回消息的。你别在我身上费心了。"))
set_next("o73", "o74"); set_next("v702", "o74"); set_next("v703", "o74")
set_next("o74", "v704")
add("v704", {"bg": "door", "dm": ["汤塞怀里了", "婚戒闪了一下", "这姐姐有故事"],
             "expr": "normal", "fx": "sparkle", "next": "o75", "sp": "",
             "tx": "她把汤塞我怀里，转身回家。婚戒在灯下闪了一下——这姐姐，有故事。", "who": "none"})
set_next("o75", "m32"); set_next("m32", "o76")

# ---------- 收束集：第8-9天豪宅修罗场 + 群聊结尾 ----------
set_tx("o76", "第8天。七个人，七个微信。我躺平的第一周，躺了个寂寞。")
set_tx("o77", "沈清晏说她家豪宅缺个生活管家，月薪十万，包吃包住。我一算，这不就是躺平还发工资吗？")
set_tx("p04", "结果一进门——六位大小姐，全在。说好的管家，原来是管她们六个。")
set_tx("x01", "当晚，门铃又响了。许曼柔端着一锅汤站在门口——她居然就住隔壁别墅。")
set_tx("p27", "第9天清晨。六份早餐，同时推到了我面前。修罗场，从早餐开始。")
set_tx("p36", "第9天下午，门铃响了。门外站着我的前女友，和一个自带出场音乐的男人。")
set_tx("o78", "打脸结束，第9天夜幕降临。六位大小姐，开始轮流进攻了。")
set_next("p55", "m01")
set_tx("m01", "当晚。手机震个不停。七人群聊，建好了。")
set_next("m01", "m37")
set_next("m37", "p56")
set_tx("p56", "序章结束。七个人全认识了，躺平是躺不成了。明天，相亲修罗场见。")
set_next("p56", "c101")

# ---------- 聊天：时间改到各集当晚 + 补微信来源（文本步，无配音文件） ----------
CHAT_META = {
    "m02": ("当晚 22:03", "微信是人事给的。别躲。"),
    "m07": ("第2天晚上 21:40", "电话是体检表上的。汤炖好了，不许不喝。"),
    "m12": ("第3天晚上 22:15", "号码是团队查到的。金主大人，跑不掉了。"),
    "m17": ("第4天晚上 21:05", "微信是漫展工作人员给的。榜一大哥，逮住你了。"),
    "m22": ("第5天晚上 22:30", "联系方式在合同里。章先生，通过一下。"),
    "m27": ("第6天晚上 20:50", "号码是同学群里问到的。韦碣哥哥，不许装没看见。"),
    "m32": ("第7天晚上 21:20", "微信是物业群里的。弟弟，汤趁热喝。"),
    "m37": ("第9天晚上 · 群聊「躺平保卫战」", None),
}
for mid, (when, source) in CHAT_META.items():
    steps = N[mid]["chat"]["steps"]
    if steps and steps[0].get("type") == "system":
        steps[0]["tx"] = when
    if source and not any(s.get("tx") == source for s in steps):
        who = N[mid]["chat"]["members"][0]
        steps.insert(2, {"from": who, "tx": source, "type": "text"})

SRC.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
todo_path = ROOT / "qa/v7-voice-todo.json"
if changed or added:
    todo_path.write_text(json.dumps({"changed": changed, "added": added},
                                     ensure_ascii=False, indent=1), encoding="utf-8")
print(f"nodes={len(N)} changed_tx={changed} added={added}")
