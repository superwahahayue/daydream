#!/usr/bin/env python3
"""Validate the story graph in data/story.json (序章 + 六章全本).

Checks: start exists, every next/choice target exists (or END), all nodes
reachable from p01 or any chapter start (c101..c601), enum fields in range
(who/bg/expr incl. new chapter values), chapter/ending field shape, the 8
endings, choice/QTE structure, stats keys, tx_clean clean-voice files, and
adult age labels; tx_clean must be absent (v6 adult-only). Chapter starts not merged yet -> warning only, not error.
Exit 1 on any error.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "data" / "story.json").read_text(encoding="utf-8"))
nodes = data["nodes"]
errors, warnings = [], []

WHO = {"zhang", "shen", "lin", "jiang", "su", "gu", "tang", "lu", "ex", "xu", "none", "sys",
       # 六章新增
       "gold", "bro", "auctioneer", "chairman", "singer", "tourist", "husband", "elder",
       # 序章重构：老板（与拍卖行董事长 chairman 分开，立绘复用 chairman 图为 boss.jpg）
       "boss", "buddy", "mate", "fist"}
EXPR = {"normal", "love", "shy", "angry", "shock", "smug", "cry", "cool", "gap",
        # 六章新增：礼服/泳装/酒吧/婚纱/孕期
        "dress", "swim", "bar", "wedding", "pregnant"}
BG = {"living", "breakfast", "door", "door_night", "office",
      # 六章新增
      "restaurant", "auction", "bar", "beach", "onsen", "banquet", "wedding"}
FX = {"hearts", "shock", "sparkle", "shake", "stamp"}
STATS = {"favor", "xiuluo", "hot", "lu", "asset", "wall"}
QTE = {"tap", "hold", "swipe", "touch"}
CHAPTER_STARTS = ["p01", "c101", "c201", "c301", "c401", "c501", "c601", "c701", "c801", "c901"]
ENDING_IDS = {"shen", "lin", "jiang", "su", "gu", "tang", "xu", "all"}
KNOWN_FIELDS = {"bg", "chapter", "choices", "dm", "double", "ending", "expr", "fx",
                "next", "qte", "sp", "stats", "tone", "tx", "who",
                # 前端互动/介绍层字段（touch/chat/card/chapterCard/intro/sysTip）
                "touch", "chat", "card", "introCard", "chapterCard", "intro",
                "narration", "bridge", "sysTip", "system", "tip", "cg",
                # 评审整改：flag 回调 / 救场选择
                "txByFlag", "rescueChoice", "routes"}
# 必须标成年年龄的角色（六位大小姐 + 许曼柔 + 男主）
AGE_REQUIRED = {"shen", "lin", "jiang", "su", "gu", "tang", "zhang", "xu"}
# 六章新增角色：有 characters 条目时建议标年龄
AGE_SUGGESTED = {"gold", "bro", "auctioneer", "chairman", "singer", "tourist",
                 "husband", "elder", "buddy", "mate"}

start = data.get("start")
if start not in nodes:
    errors.append(f"start {start!r} not in nodes")

missing_chapters = [c for c in CHAPTER_STARTS if c not in nodes]
if missing_chapters:
    warnings.append(f"chapter starts not merged yet: {missing_chapters} "
                    "(engine shows 即将开放 until merged)")

ending_nodes = {}  # ending id -> [node ids]
for nid, n in nodes.items():
    if not isinstance(n, dict):
        errors.append(f"{nid}: node is not an object")
        continue
    unknown = set(n) - KNOWN_FIELDS
    if unknown:
        warnings.append(f"{nid}: unknown fields {sorted(unknown)} (typo?)")
    if not n.get("tx") or not isinstance(n.get("tx"), str):
        errors.append(f"{nid}: missing tx")
    if "tx_clean" in n:  # v6 砍清水版：只保留成人版 tx
        errors.append(f"{nid}: tx_clean present (clean mode removed in v6)")
    if n.get("who", "none") not in WHO:
        errors.append(f"{nid}: bad who {n.get('who')!r}")
    if n.get("expr") and n["expr"] not in EXPR:
        errors.append(f"{nid}: bad expr {n['expr']!r}")
    if n.get("bg") and n["bg"] not in BG:
        errors.append(f"{nid}: bad bg {n['bg']!r}")
    if n.get("fx") and n["fx"] not in FX:
        errors.append(f"{nid}: bad fx {n['fx']!r}")
    if "sp" in n and not isinstance(n["sp"], str):
        errors.append(f"{nid}: bad sp {n['sp']!r}")
    if "dm" in n and (not isinstance(n["dm"], list)
                      or not all(isinstance(x, str) for x in n["dm"])):
        errors.append(f"{nid}: bad dm {n['dm']!r}")
    for k, v in (n.get("stats") or {}).items():
        if k not in STATS:
            errors.append(f"{nid}: bad stats key {k!r}")
        if not isinstance(v, (int, float)) or isinstance(v, bool):
            errors.append(f"{nid}: bad stats value {k}={v!r}")
    # chapter 字段：章节名（字符串）为主，容忍 0-6 数字 / {title|name}
    if "chapter" in n:
        c = n["chapter"]
        ok = (isinstance(c, str) and bool(c.strip())) or \
             (isinstance(c, int) and not isinstance(c, bool) and 0 <= c <= 8) or \
             (isinstance(c, dict) and bool(c.get("title") or c.get("name")))
        if not ok:
            errors.append(f"{nid}: bad chapter {c!r}")
    # ending 字段：{id,title,sub,cg?}，id 必须是 8 结局之一
    if "ending" in n:
        e = n["ending"]
        if not isinstance(e, dict) or e.get("id") not in ENDING_IDS:
            errors.append(f"{nid}: bad ending {e!r} (id must be one of {sorted(ENDING_IDS)})")
        else:
            ending_nodes.setdefault(e["id"], []).append(nid)
            if not e.get("title") or not isinstance(e.get("title"), str):
                errors.append(f"{nid}: ending missing title {e!r}")
            if not e.get("sub") or not isinstance(e.get("sub"), str):
                errors.append(f"{nid}: ending missing sub {e!r}")
            if "cg" in e and (not isinstance(e["cg"], str) or not e["cg"]):
                errors.append(f"{nid}: bad ending.cg {e['cg']!r}")
            targets_e = [n.get("next")] + [c.get("next") for c in n.get("choices") or []]
            if "END" not in targets_e:
                warnings.append(f"{nid}: ending node does not lead to END "
                                "(epilogue nodes before END are ok)")
    dbl = n.get("double")
    if dbl:
        if not isinstance(dbl, dict) or not dbl.get("pair") \
                or len(dbl.get("members") or []) != 2:
            errors.append(f"{nid}: bad double {dbl!r}")
        for m in (dbl.get("members") or []) if isinstance(dbl, dict) else []:
            if m not in WHO:
                errors.append(f"{nid}: double member bad {m!r}")
        if isinstance(dbl, dict) and "cg" in dbl and not isinstance(dbl["cg"], str):
            errors.append(f"{nid}: bad double.cg {dbl['cg']!r}")
    q = n.get("qte")
    if q and (not isinstance(q, dict) or q.get("kind") not in QTE
              or not q.get("label")):
        errors.append(f"{nid}: bad qte {q!r}")
    choices = n.get("choices")
    if choices is not None:
        if not isinstance(choices, list) or not choices:
            errors.append(f"{nid}: bad choices {choices!r}")
            choices = []
        if len(choices) > 3:
            warnings.append(f"{nid}: {len(choices)} choices (keyboard 1-8 supported)")
        labels = [c.get("label") for c in choices if isinstance(c, dict)]
        if len(labels) != len(set(labels)):
            warnings.append(f"{nid}: duplicate choice labels {labels}")
    targets = []
    if n.get("next"):
        targets.append(n["next"])
    for r in n.get("routes") or []:
        if not isinstance(r, dict) or not r.get("next"):
            errors.append(f"{nid}: bad route {r!r}")
        else:
            targets.append(r["next"])
    if isinstance(n.get("rescueChoice"), dict) and n["rescueChoice"].get("next"):
        targets.append(n["rescueChoice"]["next"])
    for c in choices or []:
        if not isinstance(c, dict) or not c.get("label") or not c.get("next"):
            errors.append(f"{nid}: choice missing label/next {c!r}")
            continue
        targets.append(c.get("next"))
    if not targets:
        errors.append(f"{nid}: no next and no choices (dead end)")
    if n.get("next") and choices:
        warnings.append(f"{nid}: has both next and choices")
    for t in targets:
        if t != "END" and t not in nodes:
            errors.append(f"{nid}: link to missing node {t!r}")

# reachability: from p01 and every merged chapter start
seeds = [c for c in CHAPTER_STARTS if c in nodes]
if start in nodes and start not in seeds:
    seeds.append(start)
seen, stack = set(), list(seeds)
while stack:
    cur = stack.pop()
    if cur in seen or cur == "END" or cur not in nodes:
        continue
    seen.add(cur)
    n = nodes[cur]
    if n.get("next"):
        stack.append(n["next"])
    for r in n.get("routes") or []:
        if isinstance(r, dict) and r.get("next"):
            stack.append(r["next"])
    rc = n.get("rescueChoice")
    if isinstance(rc, dict) and rc.get("next"):
        stack.append(rc["next"])
    for c in n.get("choices") or []:
        if isinstance(c, dict) and c.get("next"):
            stack.append(c["next"])
unreachable = sorted(set(nodes) - seen)
if unreachable:
    errors.append(f"unreachable nodes: {unreachable}")
end_from = [nid for nid, n in nodes.items()
            if n.get("next") == "END"
            or any(isinstance(c, dict) and c.get("next") == "END"
                   for c in n.get("choices") or [])]
if not end_from:
    # 章节未合并齐时 END 本就可能不存在，只警告；全合并后必须有 END
    (warnings if missing_chapters else errors).append(
        "END is not reachable (no node points to END)")

# 8 结局覆盖：终章合并后应齐全，未合并齐只警告
missing_endings = sorted(ENDING_IDS - set(ending_nodes))
if missing_endings:
    warnings.append(f"endings not in data yet: {missing_endings} "
                    f"(found {sorted(ending_nodes)})")
for eid, nids in ending_nodes.items():
    if len(nids) > 1:
        warnings.append(f"ending {eid!r} on multiple nodes: {nids}")

# 年龄标注：标了的必须成年；核心角色必须标；新角色建议标
for key, ch in (data.get("characters") or {}).items():
    age = ch.get("age")
    if age is not None and (not isinstance(age, int) or isinstance(age, bool)
                            or age < 18):
        errors.append(f"character {key}: age <18 or bad ({age!r})")
    if key in AGE_REQUIRED and age is None:
        errors.append(f"character {key}: age missing (adult label required)")
    if key in AGE_SUGGESTED and age is None:
        warnings.append(f"character {key}: no age label (suggested for new cast)")

for nid, n in nodes.items():
    spec = n.get("txByFlag")
    if spec is not None:
        if not isinstance(spec, dict) or not spec.get("flag") or not isinstance(spec.get("map"), dict):
            errors.append(f"{nid}: bad txByFlag {spec!r}")
        else:
            for val, fname in (spec.get("voiceMap") or {}).items():
                pth = ROOT / "assets" / "voice" / f"{fname}.mp3"
                if not (pth.exists() and pth.stat().st_size > 0):
                    errors.append(f"{nid}: txByFlag voice missing {fname}.mp3")
    for c in n.get("choices") or []:
        if isinstance(c, dict):
            if "set" in c and not isinstance(c["set"], dict):
                errors.append(f"{nid}: bad choice set {c!r}")
            if "add" in c and not isinstance(c["add"], dict):
                errors.append(f"{nid}: bad choice add {c!r}")
            for k in (c.get("stats") or {}):
                if k not in STATS:
                    errors.append(f"{nid}: bad choice stats key {k!r}")
            if "labelByFlag" in c and not (isinstance(c["labelByFlag"], dict)
                                           and c["labelByFlag"].get("flag")):
                errors.append(f"{nid}: bad choice labelByFlag {c!r}")

print(f"nodes={len(nodes)} reachable={len(seen)} END-from={end_from}")
print(f"chapters present={[c for c in CHAPTER_STARTS if c in nodes]} "
      f"missing={missing_chapters}")
print(f"endings found={sorted(ending_nodes)} missing={missing_endings}")
print(f"choices={sum(1 for n in nodes.values() if n.get('choices'))} "
      f"qte={sum(1 for n in nodes.values() if n.get('qte'))} "
      f"tx_clean={sum(1 for n in nodes.values() if n.get('tx_clean'))} (must be 0)")
for w in warnings:
    print("WARN:", w)
for e in errors:
    print("ERROR:", e)
print("VALIDATE", "FAIL" if errors else "OK")
sys.exit(1 if errors else 0)
