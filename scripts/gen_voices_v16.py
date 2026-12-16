#!/usr/bin/env python3
"""v16配音对齐修复重录: qa/v16-rerecord.json 节点(当前story.json台词) + qa/v16-chat-voice-todo.json 聊天语音条。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv
from concurrent.futures import ThreadPoolExecutor, as_completed
nodes = json.load(open(os.path.join(gv.ROOT, "data/story.json"), encoding="utf-8"))["nodes"]
ids = json.load(open(os.path.join(gv.ROOT, "qa/v16-rerecord.json"), encoding="utf-8"))
jobs = [(i, nodes[i], True) for i in ids]
chat = json.load(open(os.path.join(gv.ROOT, "qa/v16-chat-voice-todo.json"), encoding="utf-8"))
jobs += [(t["id"], {"sp": t["sp"], "tx": t["tx"], "tone": t.get("tone")}, True) for t in chat]
if "--only" in sys.argv:
    only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    jobs = [j for j in jobs if j[0] in only]
print("voice jobs", len(jobs), flush=True)
failed = []
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(gv.synth, j): j[0] for j in jobs}
    done = 0
    for f in as_completed(futs):
        nid, status, info = f.result(); done += 1
        if status.startswith("FAIL"):
            failed.append((nid, status)); print("FAIL", nid, status, flush=True)
        if done % 50 == 0: print(done, "/", len(jobs), flush=True)
print("done failed", failed)
sys.exit(1 if failed else 0)
