#!/usr/bin/env python3
"""《我越拒绝，她们越爱我》序章批量配音：读 data/story.json 全部节点，
/opt/hatch/bin/tts speak 并行生成 assets/voice/<节点id>.mp3。
用法: python3 scripts/gen_voices.py [--force] [--check] [--workers N]
处理: 剥舞台提示括号内容；章韦碣/韦碣 TTS 文本替换为同音章韦杰/韦杰
(zhang wei jie) 保证读对，显示文本不变；4800->四千八、50亿->五十亿兜底；
英文句原样读。
响度归一：压缩+限幅削峰后 ffmpeg loudnorm 测量 input_i，线性增益至 -16 LUFS
(TP 上限 -1.5dB，增益钳制 +-12dB)，增益表写 docs/voice_gains.json。
双人段 w01-w13 耳语双声道：沈清晏台词偏左、顾令仪偏右，
ffmpeg pan=stereo|c0=1.0*c0|c1=0.35*c0 (左) / 反之 (右)，在压缩后、
loudnorm 测量前施加，故响度仍统一 -16 LUFS；其余节点单声道原样。
选角 (voice/speed，tone 变体见 TONE):
  旁白 TruthTeller/108  章韦碣 miles/100
  沈清晏 Karen(Regal Icicle steely queen)/96, gap/soft 88
  林晚晴 qvd_01406(Nurturing Meadow gentle)/96, gap 88, soft 92
  姜星遥 melody(Dynamic Sparkler confident)/104, gap/soft 92
  苏小满 lumi(Bubbly Pompom)/108, soft 100,
         gap qvd_03858(Elegant Pendant smooth 偏御姐但甜)/100 整句
  顾令仪 isabella(Soothing Ribbon polished)/94, gap 104, flustered 112, soft 88
  唐小棠 vdc_16748(Breezy Skateboard youthful)/106, gap 96, soft 100
  陆天骄 Argue(Intense Cymbal villain)/104
  前女友 rumi(Cheeky Bubble bright)/106
  系统 paloma(Lilting Swing light)/118
  许曼柔 vdc_6534(Measured Clock deep warm 成熟慵懒)/90, soft 84 耳语
"""
import json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(ROOT, "data/story.json")
VOICE_DIR = os.path.join(ROOT, "assets/voice")
GAINS_PATH = os.path.join(ROOT, "docs/voice_gains.json")
TTS = "/opt/hatch/bin/tts"
TARGET_LUFS = -16.0

VOICES = {
    "": ("TruthTeller", 108),
    "章韦碣": ("miles", 100),
    "沈清晏": ("Karen", 96),
    "林晚晴": ("qvd_01406", 96),
    "姜星遥": ("melody", 104),
    "苏小满": ("lumi", 108),
    "顾令仪": ("isabella", 94),
    "唐小棠": ("vdc_16748", 106),
    "陆天骄": ("Argue", 104),
    "前女友": ("rumi", 106),
    "系统": ("paloma", 118),
    "许曼柔": ("vdc_6534", 90),
    "相亲对象": ("rumi", 106),
    "干哥哥": ("Argue", 100),
    "拍卖师": ("paloma", 110),
    "董事长": ("TruthTeller", 96),
    "黄毛驻唱": ("Argue", 108),
    "外国游客": ("lumi", 96),
    "章母": ("qvd_01406", 92),
    "曼柔老公": ("miles", 88),
    "二舅妈": ("Karen", 100),
    "表哥": ("Argue", 102),
    "主持人": ("paloma", 112),
}
TONE = {
    ("沈清晏", "gap"): (None, 88), ("沈清晏", "soft"): (None, 88),
    ("林晚晴", "gap"): (None, 88), ("林晚晴", "soft"): (None, 92),
    ("姜星遥", "gap"): (None, 92), ("姜星遥", "soft"): (None, 92),
    ("苏小满", "gap"): ("qvd_03858", 100), ("苏小满", "soft"): (None, 100),
    ("顾令仪", "gap"): (None, 104), ("顾令仪", "flustered"): (None, 112),
    ("顾令仪", "soft"): (None, 88),
    ("唐小棠", "gap"): (None, 96), ("唐小棠", "soft"): (None, 100),
    ("许曼柔", "soft"): (None, 84),
    ("许曼柔", "gap"): (None, 86),
    ("林晚晴", "flustered"): (None, 100),
    ("姜星遥", "flustered"): (None, 110),
    ("沈清晏", "flustered"): (None, 100),
    ("唐小棠", "flustered"): (None, 112),
    ("苏小满", "flustered"): (None, 112),
}
STAGE_RE = re.compile("（[^）]*）|\\([^)]*\\)|【[^】]*】")

def tts_text(text):
    t = STAGE_RE.sub("", text)
    t = t.replace("章韦碣", "章韦杰").replace("韦碣", "韦杰")
    t = t.replace("4800", "四千八").replace("50亿", "五十亿")
    return re.sub(r"\s+", " ", t).strip()

def voice_for(node):
    sp = node.get("sp", "")
    voice, speed = VOICES.get(sp, VOICES[""])
    tv, ts = TONE.get((sp, node.get("tone")), (None, None))
    return (tv or voice), (ts or speed)

def pan_for(nid, node):
    # 序章冰山双姝 w段：沈左顾右；第四章温泉双人 c469-c478：林左姜右
    if re.fullmatch(r"w\d+", nid):
        if node.get("sp") == "沈清晏":
            return "pan=stereo|c0=1.0*c0|c1=0.35*c0"
        if node.get("sp") == "顾令仪":
            return "pan=stereo|c0=0.35*c0|c1=1.0*c0"
    if nid in {"c469","c472","c475","c477"} and node.get("sp") == "林晚晴":
        return "pan=stereo|c0=1.0*c0|c1=0.35*c0"
    if nid in {"c470","c473","c474","c478"} and node.get("sp") == "姜星遥":
        return "pan=stereo|c0=0.35*c0|c1=1.0*c0"
    return None

def normalize(src, dst, pan=None):
    comp = dst + ".comp.wav"
    af = ("acompressor=threshold=0.07:ratio=6:attack=3:release=140:makeup=2.5"
          ",alimiter=limit=0.35:level=false")
    if pan:
        af += "," + pan
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af", af, comp],
                   check=True, capture_output=True, text=True, timeout=120)
    try:
        r = subprocess.run(["ffmpeg", "-i", comp, "-af",
                            "loudnorm=I=%s:TP=-1.5:LRA=11:print_format=json" % TARGET_LUFS,
                            "-f", "null", "-"], capture_output=True, text=True, timeout=120)
        m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
        if not m:
            raise RuntimeError("loudnorm measure failed: " + r.stderr[-300:])
        info = json.loads(m.group(0))
        input_i, input_tp = float(info["input_i"]), float(info["input_tp"])
        gain = max(-12.0, min(12.0, TARGET_LUFS - input_i, -1.5 - input_tp))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", comp,
                        "-af", "volume=%.2fdB,alimiter=limit=0.84" % gain,
                        "-codec:a", "libmp3lame", "-b:a", "128k", dst],
                       check=True, capture_output=True, text=True, timeout=120)
        return input_i, round(gain, 2)
    finally:
        if os.path.exists(comp):
            os.remove(comp)

def probe_dur(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", path], capture_output=True, text=True, timeout=60)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0

def synth(job):
    nid, node, force = job
    out = os.path.join(VOICE_DIR, nid + ".mp3")
    if not force and os.path.exists(out) and os.path.getsize(out) > 0:
        return nid, "skip-exists", {}
    voice, speed = voice_for(node)
    pan = pan_for(nid, node)
    text = tts_text(node["tx"])
    if not text:
        return nid, "FAIL empty-after-strip", {}
    os.makedirs(VOICE_DIR, exist_ok=True)
    last = ""
    for attempt in range(3):
        with tempfile.TemporaryDirectory() as td:
            raw = os.path.join(td, "raw.mp3")
            r = subprocess.run([TTS, "speak", "--text", text, "--voice", voice,
                                "--language", "zh", "--speed", str(speed),
                                "--output", raw],
                               capture_output=True, text=True, timeout=240)
            if r.returncode != 0 or not (os.path.exists(raw) and os.path.getsize(raw) > 0):
                last = "tts rc=%s %s" % (r.returncode, r.stderr.strip()[-200:])
                continue
            try:
                input_i, gain = normalize(raw, out, pan)
            except Exception as e:
                last = "normalize: %s" % e
                continue
            dur = probe_dur(out)
            if dur <= 0:
                last = "zero-duration output"
                continue
            return nid, ("ok" if attempt == 0 else "ok-retry%d" % attempt), {
                "sp": node.get("sp", ""), "tone": node.get("tone"),
                "voice": voice, "speed": speed, "pan": pan,
                "chars": len(text), "input_lufs": input_i, "gain_db": gain,
                "target_lufs": TARGET_LUFS, "duration_s": round(dur, 2),
                "bytes": os.path.getsize(out)}
    return nid, "FAIL " + last, {}

def main():
    force = "--force" in sys.argv
    workers = 8
    if "--workers" in sys.argv:
        workers = int(sys.argv[sys.argv.index("--workers") + 1])
    with open(SCRIPT, encoding="utf-8") as f:
        nodes = json.load(f)["nodes"]
    print("nodes: %d" % len(nodes), flush=True)
    if "--check" in sys.argv:
        bad, total = [], 0.0
        for nid in nodes:
            p = os.path.join(VOICE_DIR, nid + ".mp3")
            if not (os.path.exists(p) and os.path.getsize(p) > 0):
                bad.append((nid, "missing"))
                continue
            d = probe_dur(p)
            if d <= 0:
                bad.append((nid, "duration<=0"))
            total += d
        print("check: %d/%d ok, total_duration=%.1fs, bad=%s"
              % (len(nodes) - len(bad), len(nodes), total, bad))
        return 1 if bad else 0
    gains = {}
    if os.path.exists(GAINS_PATH) and not force:
        try:
            gains = json.load(open(GAINS_PATH, encoding="utf-8"))
        except Exception:
            gains = {}
    failed, retried = [], []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(synth, (nid, node, force)): nid for nid, node in nodes.items()}
        for fut in as_completed(futs):
            nid, status, info = fut.result()
            print("%s: %s%s" % (nid, status,
                  (" gain=%+.1fdB" % info["gain_db"]) if info else ""), flush=True)
            if info:
                gains[nid] = info
            if status.startswith("FAIL"):
                failed.append(nid)
            elif "retry" in status:
                retried.append(nid)
    gains = {k: gains[k] for k in nodes if k in gains}
    os.makedirs(os.path.dirname(GAINS_PATH), exist_ok=True)
    with open(GAINS_PATH, "w", encoding="utf-8") as f:
        json.dump(gains, f, ensure_ascii=False, indent=2, sort_keys=True)
    print("done: gains recorded %d -> %s; failed=%s; retried_ok=%s"
          % (len(gains), GAINS_PATH, failed, retried))
    return 1 if failed else 0

if __name__ == "__main__":
    sys.exit(main())
