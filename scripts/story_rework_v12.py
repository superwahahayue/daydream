#!/usr/bin/env python3
"""v12 assemble: qa/v12/frag-{a,b,c}.json -> data/story.json (10集事件分集).
Voice reuse: same (sp,tx,tone) as v11 node/chat-voice -> copy old mp3 to new id.
Writes qa/v12-voice-todo.json (only new lines), qa/v12-voice-copied.json,
qa/v12-deletions.txt (v11 voice ids not used in v12)."""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(p): return json.load(open(os.path.join(ROOT, p), encoding="utf-8"))
old = load("qa/backup-pre-v12/story.json")
EPS = [  # epkey, fragfile, startid, title
 ("ep1","qa/v12/frag-a.json","p01","第一集《辞职那天》"),
 ("ep2","qa/v12/frag-a.json","c101","第二集《交割周》"),
 ("ep3","qa/v12/frag-a.json","c201","第三集《老街的茶》"),
 ("ep4","qa/v12/frag-b.json","c301","第四集《一碗丝瓜汤》"),
 ("ep5","qa/v12/frag-b.json","c401","第五集《拍卖行里没有爱情》"),
 ("ep6","qa/v12/frag-b.json","c501","第六集《躺平创业》"),
 ("ep7","qa/v12/frag-c.json","c601","第七集《误入卡座》"),
 ("ep8","qa/v12/frag-c.json","c701","第八集《榜一掉马》"),
 ("ep9","qa/v12/frag-c.json","c801","第九集《海岛来信》"),
 ("ep10","qa/v12/frag-c.json","c901","终集《慢慢来的人》"),
]
# old voice index (sp,tx,tone)->old id, only if mp3 exists
VOICE = os.path.join(ROOT, "assets/voice")
old_idx = {}
for nid, n in old["nodes"].items():
    if os.path.exists(os.path.join(VOICE, nid + ".mp3")):
        old_idx.setdefault((n.get("sp",""), n.get("tx",""), n.get("tone")), nid)
    ch = n.get("chat") or {}
    def walk(steps):
        for st in steps or []:
            if st.get("type") == "voice" and st.get("voice"):
                vid = st["voice"]
                if os.path.exists(os.path.join(VOICE, vid + ".mp3")):
                    sp = {"shen":"沈清晏","lin":"林晚晴","jiang":"姜星遥","su":"苏小满","gu":"顾令仪",
                          "tang":"唐小棠","xu":"许曼柔","buddy":"陈大炮"}.get(st.get("from"), "")
                    old_idx.setdefault((sp, st.get("tx",""), None), vid)
            if "reply" in st:
                for o in st["reply"].get("options", []): walk(o.get("after"))
    walk(ch.get("steps"))
old_voice_ids = set()
for nid, n in old["nodes"].items():
    if os.path.exists(os.path.join(VOICE, nid + ".mp3")): old_voice_ids.add(nid)
    ch = n.get("chat") or {}
    def walk2(steps):
        for st in steps or []:
            if st.get("type") == "voice" and st.get("voice"): old_voice_ids.add(st["voice"])
            if "reply" in st:
                for o in st["reply"].get("options", []): walk2(o.get("after"))
    walk2(ch.get("steps"))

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
    if not stats: return stats
    out = dict(stats)
    if "favor" in out:
        v = out["favor"]
        out["favor"] = 12 if v >= 9999 else 6 if v >= 1999 else 3 if v >= 999 else max(1, round(v/200)) if v > 12 else v
    return out

def clean_beat(b):
    out = {}
    for k in ("who","sp","tx","bg","expr","fx","dm","stats","tone","card","touch","qte","chapterCard","ending","double","cg"):
        if k in b and b[k] not in (None, "", []): out[k] = b[k]
    if out.get("fx") not in (None,"hearts","shock","sparkle","shake","stamp"):
        bad = out.pop("fx"); out.setdefault("dm", bad if isinstance(bad, list) else [str(bad)])
    if isinstance(out.get("dm"), str): out["dm"] = [out["dm"]]
    out.setdefault("who","none"); out.setdefault("sp",""); out.setdefault("bg","living")
    if out["who"] not in ("none","sys") and not out.get("expr"): out["expr"] = "normal"
    if "stats" in out: out["stats"] = slow_stats(out["stats"])
    if "card" in out:
        c = out["card"]; c.setdefault("title", f"{c.get('name','')} · {c.get('age','')}岁")
        c.setdefault("sub", f"{c.get('identity','')}。{c.get('relation','')}")
    return out

nodes, voice_todo, copied = {}, [], {}
def register_voice(nid, sp, tx, tone):
    src = old_idx.get((sp, tx, tone)) or old_idx.get((sp, tx, None))
    if src and src != nid:
        shutil.copyfile(os.path.join(VOICE, src + ".mp3"), os.path.join(VOICE, nid + ".mp3"))
        copied[nid] = src
    elif src == nid:
        copied[nid] = src
    else:
        voice_todo.append({"id": nid, "sp": sp, "tx": tx, "tone": tone})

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
                if vid != node_id: register_voice(vid, sp, st.get("tx",""), None)
            if "reply" in st:
                for opt in st["reply"].get("options", []):
                    if opt.get("favor"): opt["favor"] = slow_stats({"favor": opt["favor"]})["favor"]
                    walk(opt.get("after"))
    walk(chat.get("steps"))
    return chat

ep_starts = []
for key, fragfile, start, title in EPS:
    beats = load(fragfile)[key]
    new_id = nid_factory(start)
    # recursive flatten: assign ids depth-first, record tree
    def expand(beat_list):
        items = []  # (id, beat, kind, subitems per option)
        for b in beat_list:
            if "choice_tx" in b or "ending_choice_tx" in b:
                cid = new_id()
                subs = [expand(opt.get("branch", [])) for opt in b["options"]]
                items.append((cid, b, "choice", subs))
            else:
                items.append((new_id(), b, "main", None))
        return items
    tree = expand(beats)
    ep_starts.append(tree[0][0])
    count = [0]
    def emit(items, converge):
        for idx, (i, b, kind, subs) in enumerate(items):
            count[0] += 1
            nxt = items[idx+1][0] if idx+1 < len(items) else converge
            if kind == "choice":
                node = {"who": b.get("who","zhang"), "sp": b.get("sp","章韦碣"),
                        "tx": b.get("choice_tx") or b.get("ending_choice_tx"),
                        "bg": b.get("bg","living"), "expr": b.get("expr","cool"), "choices": []}
                for oi, opt in enumerate(b["options"]):
                    sub = subs[oi]
                    c = {"label": opt["label"], "next": sub[0][0] if sub else nxt}
                    if opt.get("hint"): c["hint"] = opt["hint"]
                    if opt.get("memory"): c["memory"] = opt["memory"]
                    if opt.get("stats"): c["stats"] = slow_stats(opt["stats"])
                    add = {}
                    if opt.get("style"): add[f"style_{opt['style']}"] = 1
                    if add: c["add"] = add
                    if opt.get("onlyIf"): c["onlyIf"] = opt["onlyIf"]
                    if opt.get("set"): c["set"] = opt["set"]
                    if opt.get("onlyIfFlag"): c["onlyIfFlag"] = opt["onlyIfFlag"]
                    if opt.get("hideIfFlag"): c["hideIfFlag"] = opt["hideIfFlag"]
                    node["choices"].append(c)
                    emit(sub, nxt)
                nodes[i] = node
            else:
                node = clean_beat(b)
                if "chat" in b: node["chat"] = fix_chat(b["chat"], i)
                node["next"] = nxt
                nodes[i] = node
    emit(tree, "NEXT_EP")
    first = nodes[tree[0][0]]
    first["chapter"] = title
    if "chapterCard" not in first:
        first["chapterCard"] = {"title": title, "sub": "", "goal": ""}
    first["chapterCard"]["title"] = title
    print(key, len(beats), "beats ->", count[0], "nodes, start", tree[0][0])

order = list(nodes.keys())
bounds = [order.index(s) for s in ep_starts] + [len(order)]
for ci in range(len(EPS)):
    for nid in order[bounds[ci]:bounds[ci+1]]:
        if nodes[nid].get("next") == "NEXT_EP":
            nodes[nid]["next"] = ep_starts[ci+1] if ci+1 < len(EPS) else "END"

# style gates: before ep6 start? insert gate before finale ending choice (dominant style)
_end = [i for i,n in nodes.items() if n.get("choices") and len(n["choices"]) == 8]
if _end:
    _end_choice = _end[0]
    _prev = [i for i,n in nodes.items() if n.get("next") == _end_choice and not i.startswith("c9g")]
    _variants = {
     "cold":[("none","","他一路冷处理，她们一路脑补。"),("shen","沈清晏","你越躲，我越确定。"),("zhang","章韦碣","我只是想躺平。")],
     "tease":[("none","","他一路挑逗，破防的是她们。"),("tang","唐小棠","你再逗我试试。"),("zhang","章韦碣","试试就试试。")],
     "flirt":[("none","","他一路反撩，最后被反将。"),("lin","林晚晴","今天，换我主动。"),("zhang","章韦碣","……行，你来。")],
    }
    _routes = []
    for _style,_beats in _variants.items():
        _ids = []
        for _j,(_who,_sp,_tx) in enumerate(_beats):
            _id = f"c9g{_style}{_j+1}"; _ids.append(_id)
            nodes[_id] = {"who":_who,"sp":_sp,"tx":_tx,"bg":"banquet","expr":"normal","next":_end_choice}
            if _j > 0: nodes[_ids[_j-1]]["next"] = _id
        _routes.append({"if":{"dominant":["style_cold","style_tease","style_flirt"],"eq":f"style_{_style}"},"next":_ids[0]})
    _routes.append({"if":{"default":True},"next":_end_choice})
    nodes["c9gate"] = {"who":"none","sp":"","tx":"走到今天这一步，不是一天两天。","bg":"banquet","routes":_routes,"next":_end_choice}
    for p in _prev: nodes[p]["next"] = "c9gate"

story = {"title": "我叫ZWJ", "chapter": "全本（十集事件分集）v12", "start": "p01",
         "characters": old["characters"], "nodes": nodes}
json.dump(story, open(os.path.join(ROOT,"data/story.json"),"w",encoding="utf-8"), ensure_ascii=False, indent=1)
for nid, n in nodes.items():
    register_voice(nid, n.get("sp",""), n.get("tx",""), n.get("tone"))
json.dump(voice_todo, open(os.path.join(ROOT,"qa/v12-voice-todo.json"),"w",encoding="utf-8"), ensure_ascii=False)
json.dump(copied, open(os.path.join(ROOT,"qa/v12-voice-copied.json"),"w",encoding="utf-8"), ensure_ascii=False)
new_ids = set(nodes) | {t["id"] for t in voice_todo} | set(copied)
# chat voice ids
for n in nodes.values():
    ch = n.get("chat") or {}
    def walk3(steps):
        for st in steps or []:
            if st.get("type") == "voice" and st.get("voice"): new_ids.add(st["voice"])
            if "reply" in st:
                for o in st["reply"].get("options", []): walk3(o.get("after"))
    walk3(ch.get("steps"))
deletions = sorted(x for x in old_voice_ids if x not in new_ids)
open(os.path.join(ROOT,"qa/v12-deletions.txt"),"w").write("\n".join(f"assets/voice/{d}.mp3" for d in deletions) + "\n")
print("total nodes", len(nodes), "voice new", len(voice_todo), "copied", len(copied), "deletions", len(deletions))
