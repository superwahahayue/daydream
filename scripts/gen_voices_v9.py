#!/usr/bin/env python3
"""v9分支新节点配音:同声线快节奏(gen_voices配置),含txByFlag变体。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv
from concurrent.futures import ThreadPoolExecutor, as_completed
ROOT = gv.ROOT
todo = json.load(open(os.path.join(ROOT, "qa/v9-voice-todo.json"), encoding="utf-8"))
nodes = json.load(open(os.path.join(ROOT, "data/story.json"), encoding="utf-8"))["nodes"]
jobs = []
for nid in todo:
    if nid in nodes:
        jobs.append((nid, nodes[nid], True))
    else:  # txByFlag 变体:找父节点取 sp/tone 与变体台词
        for n in nodes.values():
            spec = n.get("txByFlag") or {}
            for val, fname in (spec.get("voiceMap") or {}).items():
                if fname == nid:
                    jobs.append((nid, {"sp": n.get("sp", ""), "tx": spec["map"][val],
                                       "tone": n.get("tone")}, True))
print("voice jobs", len(jobs), flush=True)
failed = []
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(gv.synth, j): j[0] for j in jobs}
    done = 0
    for f in as_completed(futs):
        nid, status, info = f.result(); done += 1
        if status.startswith("FAIL"):
            failed.append((nid, status)); print("FAIL", nid, status, flush=True)
        if done % 100 == 0:
            print(done, "/", len(jobs), flush=True)
print("done failed", failed)
sys.exit(1 if failed else 0)
