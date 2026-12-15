#!/usr/bin/env python3
"""v9 选择真分支重构（幂等：从 qa/backup-pre-v9/story.json 基线重建）。

- 39处非终章选择：每选项在原分支链末尾、汇合前插入3节点差异段
  （事件升级→差异反应→后果钩子），内容来自 qa/v9-frag-{a,b,c}.json。
- 每选项落 style/target 累计计数器、数值差异、memory 回调提示、hint 后果提示。
- 章节过渡门 routes：按主导风格（冷处理迪化/挑逗破防/反撩反将）分流专属事件。
- 累计解锁隐藏选项（onlyIf 计数器）；终章求婚顺序/陆天骄下场随累计变化。
输出 qa/v9-voice-todo.json、qa/branch-diff-v9.md。成人版固定，无 tx_clean。
"""
import json
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
base = json.loads((ROOT / "qa/backup-pre-v9/story.json").read_text(encoding="utf-8"))
N = base["nodes"]
frags = {}
for name in "abc":
    frags.update(json.loads((ROOT / f"qa/v9-frag-{name}.json").read_text(encoding="utf-8")))

def outs(n):
    return [c["next"] for c in n["choices"]] if n.get("choices") else ([n["next"]] if n.get("next") else [])

def convergence(starts):
    dists = []
    for s in starts:
        d = {s: 0}; q = deque([s])
        while q:
            x = q.popleft()
            for y in outs(N[x]):
                if y in N and y not in d:
                    d[y] = d[x] + 1; q.append(y)
        dists.append(d)
    common = set.intersection(*[set(d) for d in dists])
    return min(common, key=lambda x: max(d[x] for d in dists))

new_nodes = []
voice_todo = []

def add_node(nid, spec, bg, nxt):
    node = {"bg": spec.get("bg", bg), "sp": spec.get("sp", ""), "who": spec.get("who", "none"),
            "expr": spec.get("expr", "normal"), "tx": spec["tx"], "next": nxt}
    for k in ("tone", "fx", "dm", "stats", "txByFlag"):
        if spec.get(k):
            node[k] = spec[k]
    assert nid not in N, nid
    N[nid] = node
    new_nodes.append(nid)
    voice_todo.append(nid)
    if spec.get("txByFlag"):
        for fname in (spec["txByFlag"].get("voiceMap") or {}).values():
            voice_todo.append(fname)
    return nid

# ---------- 1. 每选项3节点差异段 + 计数器/数值/memory/hint ----------
branch_rows = []
for cid, node in list(N.items()):
    if not node.get("choices") or cid == "c656":
        continue
    assert cid in frags, f"missing frag {cid}"
    specs = frags[cid]
    assert len(specs) == len(node["choices"]), (cid, len(specs), len(node["choices"]))
    conv = convergence([c["next"] for c in node["choices"]])
    for idx, (choice, spec) in enumerate(zip(node["choices"], specs)):
        assert len(spec["nodes"]) == 3, (cid, idx)
        # 原分支链末节点（next==conv 者）；选项直达汇合则链为空
        chain = []
        cur = choice["next"]
        while cur != conv:
            chain.append(cur)
            cur = N[cur]["next"]
        ids = [f"x9{cid}{'abcd'[idx]}{beat+1}" for beat in range(3)]
        for beat, nspec in enumerate(spec["nodes"]):
            nxt = ids[beat + 1] if beat < 2 else conv
            add_node(ids[beat], nspec, node.get("bg", "living"), nxt)
        if chain:
            N[chain[-1]]["next"] = ids[0]
        else:
            choice["next"] = ids[0]
        style = spec.get("style", "other")
        target = spec.get("target", "none")
        add = {}
        if style in ("cold", "tease", "flirt"):
            add[f"style_{style}"] = 1
            if target not in ("none", "boss", "lu"):
                add[f"{style}_{target}"] = 1
        add[f"pick_{cid}_{idx}"] = 1
        choice["add"] = add
        if spec.get("stats"):
            st = dict(spec["stats"])
            if st.get("favor", 0) and st["favor"] < 100:
                st["favor"] = st["favor"] * 111  # 好感量级对齐全剧(999档)
            if "asset" in st:  # 资产曝光度分母/7,选择不直接加,转热搜
                st["hot"] = st.get("hot", 0) + st.pop("asset")
            choice["stats"] = st
        if spec.get("memory"):
            choice["memory"] = spec["memory"]
        if spec.get("hint"):
            choice["hint"] = spec["hint"]
        branch_rows.append((cid, idx, choice["label"], len(chain), len(chain) + 3, conv, style, target))

# ---------- 2. 章节过渡门：主导风格专属事件 ----------
# (门节点, 默认去向, bg, {style: [(sp,who,expr,tone,tx), x3]})
GATES = [
    ("p56", "c101", "living", {
        "cold": [("", "none", "normal", None, "深夜，七个头像同时亮起。又同时熄灭。"),
                 ("沈清晏", "shen", "gap", "soft", "他越不回，我越睡不着。迪化了。"),
                 ("系统", "sys", "normal", None, "叮！冷处理路线：全员脑补进度+1。")],
        "tease": [("唐小棠", "tang", "love", "gap", "韦碣哥哥今天逗我三次！我记小本本了！"),
                  ("", "none", "normal", None, "小本本第一页：他挑逗我，等于喜欢我。"),
                  ("系统", "sys", "normal", None, "叮！挑逗路线：破防倒计时开启。")],
        "flirt": [("顾令仪", "gu", "gap", "flustered", "反撩我？合同里没这条。我先脸红为敬。"),
                  ("", "none", "normal", None, "律师连夜起草《反反撩条款》，写到一半撕了。"),
                  ("系统", "sys", "normal", None, "叮！反撩路线：她们开始反将你。")],
    }),
    ("m42", "c201", "door_night", {
        "cold": [("沈清晏", "shen", "gap", "soft", "相亲局你越冷，我越确定：你在守身。"),
                 ("", "none", "normal", None, "她把相亲餐厅买了。理由：封存案发现场。"),
                 ("系统", "sys", "normal", None, "叮！迪化线：沈清晏提前破防。")],
        "tease": [("林晚晴", "lin", "love", "soft", "总逗我。心跳报告我都替你藏好了。"),
                  ("", "none", "normal", None, "报告结论栏，她亲手写：心动过速，归我管。"),
                  ("系统", "sys", "normal", None, "叮！挑逗线：林晚晴专属事件提前。")],
        "flirt": [("姜星遥", "jiang", "shock", "flustered", "反撩我？明天热搜我亲自买。"),
                  ("", "none", "normal", None, "热搜词条：#他反撩我#，她小号点赞三连。"),
                  ("系统", "sys", "normal", None, "叮！反撩线：姜星遥开始反将。")],
    }),
    ("m47", "c301", "door_night", {
        "cold": [("顾令仪", "gu", "gap", "soft", "拍卖会你越喊停，我越想查到底。"),
                 ("", "none", "normal", None, "她查到信托一角，合上电脑：守口如瓶。"),
                 ("系统", "sys", "normal", None, "叮！迪化线：资产秘密有人替你守。")],
        "tease": [("苏小满", "su", "love", "gap", "哥哥总逗我，直播间都磕疯了。"),
                  ("", "none", "normal", None, "弹幕刷屏：榜一逗主播，天经地义。"),
                  ("系统", "sys", "normal", None, "叮！挑逗线：苏小满提前上头。")],
        "flirt": [("沈清晏", "shen", "shock", "flustered", "反撩总裁？明天董事会，你坐我旁边。"),
                  ("", "none", "normal", None, "座位牌连夜重做：章韦碣，董事长旁。"),
                  ("系统", "sys", "normal", None, "叮！反撩线：沈清晏当众站队。")],
    }),
    ("m52", "c401", "door_night", {
        "cold": [("姜星遥", "jiang", "gap", "soft", "酒吧你越低调，粉丝越磕。没救了。"),
                 ("", "none", "normal", None, "超话连夜建好：冷处理夫妇，置顶。"),
                 ("系统", "sys", "normal", None, "叮！迪化线：全网替你脑补。")],
        "tease": [("许曼柔", "xu", "love", "soft", "总逗姐姐。汤都炖出心跳声了。"),
                  ("", "none", "normal", None, "她摘下婚戒擦了擦，又戴回去。快了。"),
                  ("系统", "sys", "normal", None, "叮！挑逗线：许曼柔心意提前。")],
        "flirt": [("林晚晴", "lin", "shock", "flustered", "反撩医生？海岛体检，我亲自做。"),
                  ("", "none", "normal", None, "体检表加了一项：心跳，测一整天。"),
                  ("系统", "sys", "normal", None, "叮！反撩线：林晚晴反将一军。")],
    }),
    ("m57", "c501", "door_night", {
        "cold": [("", "none", "normal", None, "海岛回来，七个人同时改了微信备注。"),
                 ("唐小棠", "tang", "love", "gap", "备注：我未来老公，冷处理专用。"),
                 ("系统", "sys", "normal", None, "叮！迪化线：晚宴站位已内定。")],
        "tease": [("沈清晏", "shen", "gap", "soft", "逗了我一路。晚宴上，我先表白。"),
                  ("", "none", "normal", None, "她把退婚协议和表白稿，放进同一文件袋。"),
                  ("系统", "sys", "normal", None, "叮！挑逗线：沈清晏抢先表白。")],
        "flirt": [("顾令仪", "gu", "shock", "flustered", "反撩律师？晚宴我替你挡酒挡亲戚。"),
                  ("", "none", "normal", None, "她备好三套话术：护夫专用，滴水不漏。"),
                  ("系统", "sys", "normal", None, "叮！反撩线：顾令仪晚宴救场。")],
    }),
]
gate_rows = []
for gate, default_next, bg, styles in GATES:
    routes = []
    for style in ("cold", "tease", "flirt"):
        ids = [f"g9{gate}{style}{i+1}" for i in range(3)]
        for i, (sp, who, expr, tone, tx) in enumerate(styles[style]):
            add_node(ids[i], {"sp": sp, "who": who, "expr": expr, "tone": tone, "tx": tx,
                              "fx": "hearts" if i == 2 else None},
                     bg, ids[i + 1] if i < 2 else default_next)
        routes.append({"if": {"dominant": ["style_cold", "style_tease", "style_flirt"],
                              "eq": f"style_{style}"}, "next": ids[0]})
        gate_rows.append((gate, style, ids[0], default_next))
    routes.append({"if": {"default": True}, "next": default_next})
    N[gate]["routes"] = routes

# ---------- 3. 累计解锁隐藏选项 ----------
# (choice节点, 条件, label, hint, memory, stats, [(sp,who,expr,tone,tx)x3])
HIDDEN = [
    ("c264", {"counter": "style_cold", "gte": 4}, "✦隐藏：座位拍卖，一块起拍",
     "冷处理攒出来的专属解法", "她记住了：你把修罗场拍成了生意",
     {"favor": 1999, "xiuluo": 20, "hot": 10},
     [("章韦碣", "zhang", "cool", None, "我身边座位，一块起拍。价高者坐。"),
      ("沈清晏", "shen", "shock", "cold", "一千万。谁跟我抢，收购谁。"),
      ("", "none", "normal", None, "拍卖师愣住：今晚第二场拍卖，开始。")]),
    ("c350", {"counter": "style_flirt", "gte": 4}, "✦隐藏：反撩全场，酒杯排成心形",
     "反撩攒出来的专属解法", "她记住了：你反撩时眼里有光",
     {"favor": 1999, "xiuluo": 25, "hot": 15},
     [("章韦碣", "zhang", "cool", None, "六杯酒排成心形。谁的心跳最快，谁赢。"),
      ("姜星遥", "jiang", "shock", "flustered", "我心跳一百八！这局我赢定了！"),
      ("", "none", "normal", None, "全酒吧举起手机。热搜预定。")]),
    ("c487", {"counter": "style_tease", "gte": 5}, "✦隐藏：挑逗站位，躺她们中间",
     "挑逗攒出来的专属站位", "她记住了：合照里你躺得理直气壮",
     {"favor": 1999, "xiuluo": 20},
     [("章韦碣", "zhang", "cool", None, "站什么站。躺中间，你们围一圈。"),
      ("唐小棠", "tang", "love", "gap", "韦碣哥哥躺好！我枕你胳膊边边！"),
      ("", "none", "normal", None, "快门连闪。这张合照，封神了。")]),
    ("c549", {"counter": "style_cold", "gte": 8}, "✦隐藏：冷处理：一人一碗，排队领汤",
     "冷处理攒出来的救场法", "章母记住了：儿子冷着脸把汤分匀了",
     {"favor": 2999, "xiuluo": 15},
     [("章韦碣", "zhang", "cool", None, "都坐好。一人一碗，排队领汤。"),
      ("章母", "elder", "shock", None, "哎哟，我儿这气场，随我！"),
      ("", "none", "normal", None, "六碗汤整整齐齐。修罗场秒变食堂。")]),
    ("c633", {"counter": "style_flirt", "gte": 8}, "✦隐藏：反撩全场：先求婚的人先抱",
     "反撩攒出来的终局解法", "她记住了：你把求婚变成了拥抱排队",
     {"favor": 3999, "xiuluo": 30, "hot": 20},
     [("章韦碣", "zhang", "cool", None, "别抢。先求婚的人，先抱。排队。"),
      ("苏小满", "su", "love", "gap", "我先我先！哥哥抱抱排队我第一！"),
      ("", "none", "normal", None, "全国直播：七位新娘排队求抱。弹幕疯了。")]),
]
for cid, cond, label, hint, memory, stats, lines in HIDDEN:
    node = N[cid]
    conv = convergence([c["next"] for c in node["choices"]])
    ids = [f"h9{cid}{i+1}" for i in range(3)]
    for i, (sp, who, expr, tone, tx) in enumerate(lines):
        add_node(ids[i], {"sp": sp, "who": who, "expr": expr, "tone": tone, "tx": tx,
                          "fx": "sparkle" if i == 2 else None},
                 node.get("bg", "living"), ids[i + 1] if i < 2 else conv)
    node["choices"].append({
        "label": label, "next": ids[0], "onlyIf": cond, "hint": hint,
        "memory": memory, "stats": stats,
        "add": {"hidden_pick": 1},
    })

# ---------- 4. 终章：求婚顺序/婚礼细节/陆天骄下场随累计变化 ----------
FINALE = {
    "cold": [("", "none", "normal", None, "冷处理了一路，她们脑补了一路。"),
             ("沈清晏", "shen", "gap", "soft", "你越冷，我越确定。这辈子就你了。"),
             ("陆天骄", "lu", "shock", None, "章爷冷处理封神！我站岗都站出敬意！")],
    "tease": [("", "none", "normal", None, "挑逗了一路，她们破防了一路。"),
              ("唐小棠", "tang", "love", "gap", "韦碣哥哥逗我十年！今天我先求婚！"),
              ("陆天骄", "lu", "shock", None, "章爷挑逗封神！我大喇叭都喊哑了！")],
    "flirt": [("", "none", "normal", None, "反撩了一路，她们反将了一路。"),
              ("顾令仪", "gu", "gap", "flustered", "反撩我？婚礼条款，我写了三百页。"),
              ("陆天骄", "lu", "shock", None, "章爷反撩封神！我证婚词背了三天！")],
}
routes = []
for style in ("cold", "tease", "flirt"):
    ids = [f"g9fin{style}{i+1}" for i in range(3)]
    for i, (sp, who, expr, tone, tx) in enumerate(FINALE[style]):
        spec = {"sp": sp, "who": who, "expr": expr, "tone": tone, "tx": tx,
                "fx": "hearts" if i == 1 else None}
        if i == 0:  # 婚礼细节随 c640 选择回调
            spec["txByFlag"] = {
                "flag": "wedding",
                "map": {"chinese": tx + "丝瓜汤管够，中式大办。",
                        "island": tx + "整座岛包下，海岛婚礼。",
                        "simple": tx + "简单领证，爱你老己。"},
                "voiceMap": {"chinese": ids[0] + "_chinese", "island": ids[0] + "_island",
                             "simple": ids[0] + "_simple"},
            }
            spec["tx"] = tx + "婚礼细节，全按你选的来。"
        add_node(ids[i], spec, "wedding", ids[i + 1] if i < 2 else "c656")
    routes.append({"if": {"dominant": ["style_cold", "style_tease", "style_flirt"],
                          "eq": f"style_{style}"}, "next": ids[0]})
routes.append({"if": {"default": True}, "next": "c656"})
N["c655"]["routes"] = routes

# 陆天骄下场：情敌破防累计够高 -> 忠犬证婚专属段（r10 后）
lu_ids = ["g9lu1", "g9lu2", "g9lu3"]
lu_lines = [("陆天骄", "lu", "shock", None, "破防值爆表！我陆天骄，彻底服了！"),
            ("陆天骄", "lu", "normal", None, "以后谁敢抢章爷新娘，先过我这关！"),
            ("", "none", "normal", None, "保安制服笔挺。他站成了婚礼的门神。")]
for i, (sp, who, expr, tone, tx) in enumerate(lu_lines):
    add_node(lu_ids[i], {"sp": sp, "who": who, "expr": expr, "tone": tone, "tx": tx},
             "wedding", lu_ids[i + 1] if i < 2 else "c654")
N["r10"]["routes"] = [
    {"if": {"stat": "lu", "gte": 300}, "next": lu_ids[0]},
    {"if": {"default": True}, "next": "c654"},
]

# ---------- 写出 ----------
(ROOT / "data/story.json").write_text(
    json.dumps(base, ensure_ascii=False, indent=1), encoding="utf-8")
(ROOT / "qa/v9-voice-todo.json").write_text(
    json.dumps(sorted(set(voice_todo)), ensure_ascii=False, indent=1), encoding="utf-8")

with open(ROOT / "qa/branch-diff-v9.md", "w", encoding="utf-8") as f:
    f.write("# v9 分支差异数据\n\n")
    f.write(f"节点 944 → {len(N)}（新增 {len(new_nodes)}）；非终章选择 39 处、选项 {len(branch_rows)} 个，"
            f"每选项差异段 = 原分支 + 新增3节点。\n\n")
    f.write("|选择|选项|原差异|v9差异|汇合|风格|对象|\n|---|---|---:|---:|---|---|---|\n")
    for cid, idx, label, old, new, conv, style, target in branch_rows:
        f.write(f"|{cid}|{label}|{old}|{new}|{conv}|{style}|{target}|\n")
    f.write("\n## 章节门（主导风格分流）\n\n")
    for gate, style, first, default in gate_rows:
        f.write(f"- {gate} 主导{style} → {first}（3节点专属事件）→ {default}\n")
    f.write("\n## 累计解锁隐藏选项\n\n")
    for cid, cond, label, *_ in HIDDEN:
        f.write(f"- {cid} {cond} → {label}\n")
    f.write("\n终章 c655 按主导风格分流求婚顺序段（婚礼细节 txByFlag 回调 c640）；"
            "r10 情敌破防≥300 分流陆天骄忠犬证婚段。\n")

print(f"nodes={len(N)} new={len(new_nodes)} voice_todo={len(set(voice_todo))} "
      f"branch_options={len(branch_rows)} gates={len(gate_rows)} hidden={len(HIDDEN)}")
