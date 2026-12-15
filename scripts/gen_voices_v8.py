#!/usr/bin/env python3
"""v8改词配音:节点+聊天语音+回调变体,同声线快节奏(gen_voices配置)。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv
from concurrent.futures import ThreadPoolExecutor, as_completed
ROOT = gv.ROOT
todo = json.load(open(os.path.join(ROOT,"qa/v8-voice-todo.json"),encoding="utf-8"))
nodes = json.load(open(os.path.join(ROOT,"data/story.json"),encoding="utf-8"))["nodes"]
jobs = [(nid, nodes[nid], True) for nid in todo["nodes"] if nid in nodes]
for v in todo["chatVoices"] + todo["flagVoices"]:
    jobs.append((v["id"], {"sp":v["sp"],"tx":v["tx"],"tone":v.get("tone")}, True))
print("voice jobs", len(jobs), flush=True)
failed=[]
with ThreadPoolExecutor(max_workers=8) as ex:
    futs={ex.submit(gv.synth,j):j[0] for j in jobs}
    done=0
    for f in as_completed(futs):
        nid,status,info=f.result(); done+=1
        if status.startswith("FAIL"): failed.append((nid,status)); print("FAIL",nid,status,flush=True)
        if done%100==0: print(done,"/",len(jobs),flush=True)
print("done failed",failed)
sys.exit(1 if failed else 0)
