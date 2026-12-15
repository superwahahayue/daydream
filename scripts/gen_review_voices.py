#!/usr/bin/env python3
"""评审整改新增/改动台词配音：同声线快节奏（复用 gen_voices 的 voice_for/synth）。
含 txByFlag 变体配音文件（如 o32_flip.mp3）。章韦碣由 tts_text 同音替换读 zhāng wéi jié。"""
import json, sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import gen_voices as gv

ROOT = Path(__file__).resolve().parent.parent
nodes = json.loads((ROOT / "data/story.json").read_text(encoding="utf-8"))["nodes"]
CHANGED = ["c117", "c1b01", "c2b01", "c2b02", "c2c01", "c2c02", "c2c03",
           "c487", "c488", "c490"]
jobs = []
for nid in CHANGED:
    jobs.append((nid, nodes[nid], True))
for nid, node in nodes.items():
    if nid.startswith("r"):
        base = dict(node)
        spec0 = node.get("txByFlag") or {}
        if spec0.get("map"):
            base["tx"] = next(iter(spec0["map"].values()))  # 无 flag 跳章兜底配音
        jobs.append((nid, base, True))
    spec = node.get("txByFlag") or {}
    for val, tx in (spec.get("map") or {}).items():
        fname = (spec.get("voiceMap") or {}).get(val)
        if fname and fname != nid:
            pseudo = dict(node); pseudo["tx"] = tx
            jobs.append((fname, pseudo, True))
print("jobs:", len(jobs), [j[0] for j in jobs])
failed = []
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(gv.synth, j): j[0] for j in jobs}
    for fut in as_completed(futs):
        nid, status, info = fut.result()
        print(nid, status, info.get("duration_s", ""), flush=True)
        if status.startswith("FAIL"):
            failed.append(nid)
print("failed:", failed)
sys.exit(1 if failed else 0)
