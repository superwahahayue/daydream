#!/usr/bin/env python3
"""v11 assemble: qa/v11/frag-*.json beats -> data/story.json (序章+七弧线+终章).
Beat list per chapter; choice beats expand branch beats; ending choice -> END.
Also writes qa/v11-voice-todo.json [{id,sp,tx,tone}] for all nodes + chat voices."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(p): return json.load(open(os.path.join(ROOT, p), encoding="utf-8"))
old = load("data/story.json")
CH = [  # key, fragfile, fragkey, startid, title
 ("prologue","qa/v11/frag-prologue-shen.json","prologue","p01","序章《辞职那天》"),
 ("shen","qa/v11/frag-prologue-shen.json","shen","c101","第一章《收购他的前公司》"),
 ("tang","qa/v11/frag-tang.json","tang","c201","第二章《同学聚会》"),
 ("lin","qa/v11/frag-lin.json","lin","c301","第三章《复查通知》"),
 ("gu","qa/v11/frag-gu.json","gu","c401","第四章《只谈生意》"),
 ("jiang","qa/v11/frag-jiang.json","jiang","c501","第五章《误入卡座》"),
 ("su","qa/v11/frag-su.json","su","c601","第六章《榜一掉马》"),
 ("xu","qa/v11/frag-xu-finale.json","xu","c701","第七章《隔壁民宿》"),
 ("finale","qa/v11/frag-xu-finale.json","finale","c801","终章《慢慢来的人》"),
]
nodes, voice_todo = {}, []
def nid_factory(start):
    if start == "p01":
        n = [0]
        def f():
            n[0] += 1; return f"p{n[0]:02d}" if n[0] < 100 else f"p{n[0]}"
        return f
    ch = start[1]; n = [0]
    def f():
        n[0] += 1; return f"c{ch}{n[0]:02d}" if n[0] < 100 else f"c{ch}{n[0]}"
    return f

def slow_stats(stats):
    # v11欲望铺垫:好感内部小步积累(999->3,1999->6,9999->12),不外显
    if not stats: return stats
    out=dict(stats)
    if "favor" in out:
        v=out["favor"]
        out["favor"]= 12 if v>=9999 else 6 if v>=1999 else 3 if v>=999 else max(1,round(v/200)) if v>0 else v
    return out
def clean_beat(b):
    out = {}
    for k in ("who","sp","tx","bg","expr","fx","dm","stats","tone","card","touch","qte","chapterCard","ending","double"):
        if k in b and b[k] not in (None, "", []): out[k] = b[k]
    if out.get("fx") not in (None,"hearts","shock","sparkle","shake","stamp"):
        bad = out.pop("fx"); out.setdefault("dm", bad if isinstance(bad, list) else [str(bad)])
    if isinstance(out.get("dm"), str): out["dm"] = [out["dm"]]
    out.setdefault("who","none"); out.setdefault("sp",""); out.setdefault("bg","living")
    if out["who"] not in ("none","sys") and not out.get("expr"): out["expr"]="normal"
    if "stats" in out: out["stats"]=slow_stats(out["stats"])
    if "card" in out:
        c = out["card"]; c.setdefault("title", f"{c.get('name','')} · {c.get('age','')}岁")
        c.setdefault("sub", f"{c.get('identity','')}。{c.get('relation','')}")
    return out

def fix_chat(chat, node_id):
    chat = json.loads(json.dumps(chat, ensure_ascii=False))
    seq = [0]
    def walk(steps):
        for st in steps or []:
            if st.get("type") == "voice":
                seq[0] += 1
                vid = node_id if seq[0] == 1 else f"{node_id}v{seq[0]}"
                st["voice"] = vid
                sp = {"shen":"沈清晏","lin":"林晚晴","jiang":"姜星遥","su":"苏小满","gu":"顾令仪",
                      "tang":"唐小棠","xu":"许曼柔","buddy":"陈大炮"}.get(st.get("from"), "")
                if vid != node_id:
                    voice_todo.append({"id":vid,"sp":sp,"tx":st.get("tx",""),"tone":None})
            if "reply" in st:
                for opt in st["reply"].get("options", []):
                    if opt.get("favor"): opt["favor"]=slow_stats({"favor":opt["favor"]})["favor"]
                    walk(opt.get("after"))
    walk(chat.get("steps"))
    return chat

chapter_starts = []
for key, fragfile, fragkey, start, title in CH:
    beats = load(fragfile)[fragkey]
    new_id = nid_factory(start)
    # flatten: assign ids to main beats and branch beats in order
    flat = []  # (id, beat, kind) kind: main/branch/choice/endingchoice
    for b in beats:
        if "choice_tx" in b or "ending_choice_tx" in b:
            cid = new_id(); flat.append((cid, b, "choice"))
            for opt in b["options"]:
                opt["_ids"] = []
                for bb in opt.get("branch", []):
                    bid = new_id(); opt["_ids"].append(bid); flat.append((bid, bb, "branch"))
        else:
            flat.append((new_id(), b, "main"))
    chapter_starts.append(flat[0][0])
    # main sequence ids in order (for next pointers)
    main_ids = [i for i, b, k in flat if k in ("main","choice")]
    next_main = {main_ids[i]: (main_ids[i+1] if i+1 < len(main_ids) else None) for i in range(len(main_ids))}
    for idx, (i, b, kind) in enumerate(flat):
        if kind == "choice":
            node = {"who": b.get("who","zhang"), "sp": b.get("sp","章韦碣"),
                    "tx": b.get("choice_tx") or b.get("ending_choice_tx"),
                    "bg": b.get("bg","living"), "expr": b.get("expr","cool"), "choices": []}
            converge = next_main.get(i)
            for oi, opt in enumerate(b["options"]):
                ids = opt.pop("_ids", [])
                c = {"label": opt["label"], "next": ids[0] if ids else (converge or "END")}
                if opt.get("hint"): c["hint"] = opt["hint"]
                if opt.get("memory"): c["memory"] = opt["memory"]
                if opt.get("stats"): c["stats"] = slow_stats(opt["stats"])
                add = {}
                if opt.get("style"): add[f"style_{opt['style']}"] = 1
                if add: c["add"] = add
                if opt.get("onlyIf"): c["onlyIf"] = opt["onlyIf"]
                node["choices"].append(c)
                # branch chain
                for bi, bid in enumerate(ids):
                    bb = [x for x in flat if x[0] == bid][0][1]
                    bn = clean_beat(bb)
                    bn["next"] = ids[bi+1] if bi+1 < len(ids) else (converge or "END")
                    nodes[bid] = bn
            nodes[i] = node
        elif kind == "main":
            node = clean_beat(b)
            if "chat" in b: node["chat"] = fix_chat(b["chat"], i)
            nxt = next_main.get(i)
            node["next"] = nxt if nxt else "NEXT_CHAPTER"
            nodes[i] = node
    # chapter meta on first node
    first = nodes[flat[0][0]]
    first["chapter"] = title
    if "chapterCard" not in first:
        first["chapterCard"] = {"title": title, "sub": "", "goal": ""}
    first["chapterCard"]["title"] = title
    print(key, len(beats), "beats ->", sum(1 for i,b,k in flat), "nodes, start", flat[0][0])
# link chapters
for i, sid in enumerate(chapter_starts):
    for n in nodes.values():
        if n.get("next") == "NEXT_CHAPTER":
            pass
# replace NEXT_CHAPTER in chapter order: nodes created sequentially; find per chapter last main
# simpler: any NEXT_CHAPTER -> next chapter start by scanning CH order ranges is ambiguous;
# we recorded during build? redo: last main of each chapter stored below via chapter_starts + order of insertion
order = list(nodes.keys())
bounds = [order.index(s) for s in chapter_starts] + [len(order)]
for ci in range(len(CH)):
    seg = order[bounds[ci]:bounds[ci+1]]
    for nid in seg:
        if nodes[nid].get("next") == "NEXT_CHAPTER":
            nodes[nid]["next"] = chapter_starts[ci+1] if ci+1 < len(CH) else "END"

# v11.1累计风格门:终章抉择前按主导风格进专属段(冷=迪化/挑逗=破防/反撩=反将)
_end_choice=[i for i,n in nodes.items() if n.get("choices") and len(n["choices"])==8][0]
_prev=[i for i,n in nodes.items() if n.get("next")==_end_choice][0]
_variants={
 "cold":[("none","","他一路冷处理，她们一路脑补。"),("shen","沈清晏","你越躲，我越确定。"),("zhang","章韦碣","我只是想躺平。")],
 "tease":[("none","","他一路挑逗，破防的是她们。"),("tang","唐小棠","你再逗我试试。"),("zhang","章韦碣","试试就试试。")],
 "flirt":[("none","","他一路反撩，最后被反将。"),("lin","林晚晴","今天，换我主动。"),("zhang","章韦碣","……行，你来。")],
}
_gate="c8gate"; _routes=[]
for _style,_beats in _variants.items():
    _ids=[]
    for _j,(_who,_sp,_tx) in enumerate(_beats):
        _id=f"c8g{_style}{_j+1}"; _ids.append(_id)
        nodes[_id]={"who":_who,"sp":_sp,"tx":_tx,"bg":"wedding","expr":"normal",
                    "next":_end_choice}
        # fix previous next
        if _j>0: nodes[_ids[_j-1]]["next"]=_id
    _routes.append({"if":{"dominant":["style_cold","style_tease","style_flirt"],"eq":f"style_{_style}"},"next":_ids[0]})
_routes.append({"if":{"default":True},"next":_end_choice})
nodes[_gate]={"who":"none","sp":"","tx":"走到今天这一步，不是一天两天。","bg":"wedding","routes":_routes,"next":_end_choice}
nodes[_prev]["next"]=_gate
story = {"title": "我叫ZWJ", "chapter": "全本（序章+七弧线+终章）v11", "start": "p01",
         "characters": old["characters"], "nodes": nodes}
json.dump(story, open(os.path.join(ROOT,"data/story.json"),"w",encoding="utf-8"), ensure_ascii=False, indent=1)
for nid, n in nodes.items():
    voice_todo.append({"id": nid, "sp": n.get("sp",""), "tx": n.get("tx",""), "tone": n.get("tone")})
json.dump(voice_todo, open(os.path.join(ROOT,"qa/v11-voice-todo.json"),"w",encoding="utf-8"), ensure_ascii=False)
print("total nodes", len(nodes), "voice jobs", len(voice_todo))
