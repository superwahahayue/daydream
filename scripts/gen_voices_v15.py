#!/usr/bin/env python3
"""v15改名配音: qa/v15-voice-todo.json [{id,sp,tx,tone}] 同声线快节奏。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv
from concurrent.futures import ThreadPoolExecutor, as_completed
todo = json.load(open(os.path.join(gv.ROOT, "qa/v15-voice-todo.json"), encoding="utf-8"))
if "--only" in sys.argv:
    only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    todo = [t for t in todo if t["id"] in only]
jobs = [(t["id"], {"sp": t["sp"], "tx": t["tx"], "tone": t.get("tone")}, True) for t in todo]
print("voice jobs", len(jobs), flush=True)
failed = []
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(gv.synth, j): j[0] for j in jobs}
    done = 0
    for f in as_completed(futs):
        nid, status, info = f.result(); done += 1
        if status.startswith("FAIL"):
            failed.append((nid, status)); print("FAIL", nid, status, flush=True)
        if done % 100 == 0: print(done, "/", len(jobs), flush=True)
print("done failed", failed)
sys.exit(1 if failed else 0)
