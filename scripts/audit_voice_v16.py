#!/usr/bin/env python3
"""v16 配音对齐全量审计: 台词 vs 配音文件/录制记录/时长/声线/聊天语音条。"""
import hashlib, json, os, re, subprocess, sys, datetime
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv

ROOT = gv.ROOT
nodes = json.load(open(os.path.join(ROOT, "data/story.json"), encoding="utf-8"))["nodes"]
vdir = os.path.join(ROOT, "assets/voice")
files = {f[:-4] for f in os.listdir(vdir) if f.endswith(".mp3")}
report = {}
report["nodes"] = len(nodes)
report["voice_files"] = len(files)
report["missing"] = sorted(set(nodes) - files)
report["orphan_count"] = len(files - set(nodes))
report["orphan_sample"] = sorted(files - set(nodes))[:40]

chat_refs = []
def walk_chat(obj, nid):
    if isinstance(obj, dict):
        if obj.get("type") == "voice":
            chat_refs.append({"node": nid, "from": obj.get("from"),
                              "voice": obj.get("voice"), "dur": obj.get("dur"),
                              "tx": obj.get("tx", "")})
        for v in obj.values():
            walk_chat(v, nid)
    elif isinstance(obj, list):
        for v in obj:
            walk_chat(v, nid)
for nid, n in nodes.items():
    if "chat" in n:
        walk_chat(n["chat"], nid)
for r in chat_refs:
    r["file_exists"] = r["voice"] in files
    vn = nodes.get(r["voice"])
    r["voice_node_tx"] = vn["tx"] if vn else None
    r["voice_node_sp"] = vn.get("sp", "") if vn else None
report["chat_voice_refs"] = chat_refs

batches = ["v6", "v7", "v8", "v9", "v10", "v11", "v12", "v13", "v14", "v15"]
last_rec = {}
for b in batches:
    p = os.path.join(ROOT, "qa/%s-voice-todo.json" % b)
    if not os.path.exists(p):
        continue
    todo = json.load(open(p, encoding="utf-8"))
    if isinstance(todo, dict):
        todo = todo.get("todo", [])
    for t in todo:
        if isinstance(t, dict) and "id" in t:
            last_rec[t["id"]] = {"batch": b, "tx": t.get("tx"), "sp": t.get("sp"),
                                 "tone": t.get("tone")}
p = os.path.join(ROOT, "qa/v12-voice-copied.json")
report["v12_copied"] = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else []

stale, sp_mismatch, tone_mismatch, no_record = [], [], [], []
for nid, n in nodes.items():
    rec = last_rec.get(nid)
    if rec is None:
        no_record.append(nid)
        continue
    if rec["tx"] is not None and rec["tx"] != n["tx"]:
        stale.append({"id": nid, "batch": rec["batch"], "recorded_tx": rec["tx"],
                      "current_tx": n["tx"], "sp": n.get("sp", "")})
    if rec["sp"] is not None and rec["sp"] != n.get("sp", ""):
        sp_mismatch.append({"id": nid, "batch": rec["batch"],
                            "recorded_sp": rec["sp"], "current_sp": n.get("sp", "")})
    if rec.get("tone") != n.get("tone"):
        tone_mismatch.append({"id": nid, "batch": rec["batch"],
                              "recorded_tone": rec.get("tone"),
                              "current_tone": n.get("tone")})
report["stale_tx_vs_last_record"] = stale
report["sp_mismatch_vs_last_record"] = sp_mismatch
report["tone_mismatch_vs_last_record"] = tone_mismatch
report["no_todo_record_count"] = len(no_record)
report["no_todo_record_sample"] = no_record[:40]

gains_path = os.path.join(ROOT, "docs/voice_gains.json")
gains = json.load(open(gains_path, encoding="utf-8")) if os.path.exists(gains_path) else {}
gains_stale = []
for nid in no_record:
    g = gains.get(nid)
    if g and g.get("tts_text") is not None:
        cur = gv.tts_text(nodes[nid]["tx"], nodes[nid].get("sp", ""), nodes[nid].get("tone"))
        if g["tts_text"] != cur:
            gains_stale.append({"id": nid, "recorded_tts": g["tts_text"], "current_tts": cur})
report["gains_stale_no_todo"] = gains_stale
report["gains_entries"] = len(gains)

fallback = Counter(n.get("sp", "") for n in nodes.values() if n.get("sp", "") not in gv.VOICES)
report["sp_fallback_to_narrator"] = dict(fallback)
report["sp_fallback_nodes"] = [nid for nid, n in nodes.items() if n.get("sp", "") not in gv.VOICES]

def probe(nid):
    p = os.path.join(vdir, nid + ".mp3")
    if not os.path.exists(p):
        return nid, None, None
    h = hashlib.md5(open(p, "rb").read()).hexdigest()
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", p], capture_output=True, text=True)
    try:
        d = float(r.stdout.strip())
    except ValueError:
        d = 0.0
    return nid, d, h

targets = list(nodes) + [r["voice"] for r in chat_refs if r["voice"] not in nodes]
with ThreadPoolExecutor(max_workers=16) as ex:
    probed = list(ex.map(probe, targets))
dur = {nid: d for nid, d, h in probed}
hashes = defaultdict(list)
for nid, d, h in probed:
    if h:
        hashes[h].append(nid)
report["duplicate_audio_groups"] = [
    {"ids": sorted(g), "txs": [nodes[i]["tx"] if i in nodes else "(chat)" for i in sorted(g)]}
    for g in hashes.values() if len(g) > 1]

rows = []
for nid, n in nodes.items():
    d = dur.get(nid)
    tts = gv.tts_text(n["tx"], n.get("sp", ""), n.get("tone"))
    chars = len(re.sub(r"[，。！？、；：…—·～\s\"'“”‘’（）()【】\[\]]", "", tts))
    rows.append({"id": nid, "sp": n.get("sp", ""), "tx": n["tx"], "chars": chars,
                 "dur": round(d, 2) if d else None,
                 "cps": round(chars / d, 2) if d else 0})
report["total_duration_s"] = round(sum(d for d in dur.values() if d), 1)
report["cps_outliers_fast"] = sorted([r for r in rows if r["cps"] > 8], key=lambda r: -r["cps"])
report["cps_outliers_slow"] = sorted([r for r in rows if 0 < r["cps"] < 2.2], key=lambda r: r["cps"])
report["zero_or_missing_dur"] = [r["id"] for r in rows if not r["dur"]]
for r in chat_refs:
    r["actual_dur"] = round(dur.get(r["voice"]) or 0, 2)

mt = Counter()
for nid in nodes:
    p = os.path.join(vdir, nid + ".mp3")
    if os.path.exists(p):
        mt[datetime.datetime.fromtimestamp(os.path.getmtime(p)).strftime("%m-%d %H")] += 1
report["file_mtime_by_hour"] = dict(sorted(mt.items()))

json.dump(report, open(os.path.join(ROOT, "qa/v16-voice-audit.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
json.dump(rows, open(os.path.join(ROOT, "qa/v16-voice-rows.json"), "w", encoding="utf-8"),
          ensure_ascii=False)
print(json.dumps({k: (len(v) if isinstance(v, (list, dict)) else v)
                  for k, v in report.items()}, ensure_ascii=False, indent=1))
