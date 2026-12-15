#!/usr/bin/env python3
"""清水版配音: 为所有带 tx_clean 的节点生成 assets/voice/<节点id>_clean.mp3。
选角/语速/双声道 pan/响度归一与 gen_voices.py 完全一致（复用其函数），
保证成人开关关时听到的也是清水台词，而不是成人版录音。
用法: python3 scripts/gen_clean_voices.py [--force] [--check] [--workers N]"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_voices as gv

ROOT = gv.ROOT
GAINS_PATH = os.path.join(ROOT, "docs", "voice_gains_clean.json")


def synth_clean(job):
    nid, node, force = job
    out = os.path.join(gv.VOICE_DIR, nid + "_clean.mp3")
    if not force and os.path.exists(out) and os.path.getsize(out) > 0:
        return nid, "skip-exists", {}
    voice, speed = gv.voice_for(node)
    pan = gv.pan_for(nid, node)
    text = gv.tts_text(node["tx_clean"])
    if not text:
        return nid, "FAIL empty-after-strip", {}
    os.makedirs(gv.VOICE_DIR, exist_ok=True)
    last = ""
    for attempt in range(3):
        with tempfile.TemporaryDirectory() as td:
            raw = os.path.join(td, "raw.mp3")
            r = subprocess.run([gv.TTS, "speak", "--text", text, "--voice", voice,
                                "--language", "zh", "--speed", str(speed),
                                "--output", raw],
                               capture_output=True, text=True, timeout=240)
            if r.returncode != 0 or not (os.path.exists(raw) and os.path.getsize(raw) > 0):
                last = "tts rc=%s %s" % (r.returncode, r.stderr.strip()[-200:])
                continue
            try:
                input_i, gain = gv.normalize(raw, out, pan)
            except Exception as e:
                last = "normalize: %s" % e
                continue
            dur = gv.probe_dur(out)
            if dur <= 0:
                last = "zero-duration output"
                continue
            return nid, ("ok" if attempt == 0 else "ok-retry%d" % attempt), {
                "sp": node.get("sp", ""), "tone": node.get("tone"),
                "voice": voice, "speed": speed, "pan": pan,
                "chars": len(text), "input_lufs": input_i, "gain_db": gain,
                "target_lufs": gv.TARGET_LUFS, "duration_s": round(dur, 2),
                "bytes": os.path.getsize(out)}
    return nid, "FAIL " + last, {}


def main():
    force = "--force" in sys.argv
    workers = 8
    if "--workers" in sys.argv:
        workers = int(sys.argv[sys.argv.index("--workers") + 1])
    with open(gv.SCRIPT, encoding="utf-8") as f:
        nodes = json.load(f)["nodes"]
    clean = {k: v for k, v in nodes.items() if v.get("tx_clean")}
    print("tx_clean nodes: %d" % len(clean), flush=True)
    if "--check" in sys.argv:
        bad, total = [], 0.0
        for nid in clean:
            p = os.path.join(gv.VOICE_DIR, nid + "_clean.mp3")
            if not (os.path.exists(p) and os.path.getsize(p) > 0):
                bad.append((nid, "missing"))
                continue
            d = gv.probe_dur(p)
            if d <= 0:
                bad.append((nid, "duration<=0"))
            total += d
        print("check: %d/%d ok, total_duration=%.1fs, bad=%s"
              % (len(clean) - len(bad), len(clean), total, bad))
        return 1 if bad else 0
    gains = {}
    if os.path.exists(GAINS_PATH) and not force:
        try:
            gains = json.load(open(GAINS_PATH, encoding="utf-8"))
        except Exception:
            gains = {}
    failed = []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(synth_clean, (nid, node, force)): nid
                for nid, node in clean.items()}
        for fut in as_completed(futs):
            nid, status, info = fut.result()
            print("%s_clean: %s%s" % (nid, status,
                  (" gain=%+.1fdB" % info["gain_db"]) if info else ""), flush=True)
            if info:
                gains[nid] = info
            if status.startswith("FAIL"):
                failed.append(nid)
    gains = {k: gains[k] for k in clean if k in gains}
    os.makedirs(os.path.dirname(GAINS_PATH), exist_ok=True)
    with open(GAINS_PATH, "w", encoding="utf-8") as f:
        json.dump(gains, f, ensure_ascii=False, indent=2, sort_keys=True)
    print("done: gains recorded %d -> %s; failed=%s" % (len(gains), GAINS_PATH, failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
