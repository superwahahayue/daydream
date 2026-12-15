#!/usr/bin/env python3
"""触摸互动台词配音：同声线（gen_voices.py VOICES/TONE flustered），speed=flustered×1.25，-16 LUFS。
输出 assets/touch-voice/touch_<who>_<zone>.mp3 + 二段破防 touch_<who>_break.mp3（v6指南9.3）。
用法: python3 scripts/gen_touch_voices.py [--force]"""
import os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "touch-voice")
TTS = "/opt/hatch/bin/tts"

# who -> (voice, flustered/soft speed) 沿用 gen_voices.py 定版表
VOICE = {
    "shen": ("Karen", 124), "lin": ("qvd_01406", 124), "jiang": ("melody", 132),
    "su": ("lumi", 132), "gu": ("isabella", 134), "tang": ("vdc_16748", 132),
    "xu": ("vdc_6534", 110),
}
LINES = {
    "shen": {
        "head": "别揉。……再揉一下，也不是不行。",
        "face": "手拿开。……耳根热，是空调的问题。",
        "chest": "章韦碣，你胆子见长。心跳？那是你的。",
        "waist": "腰？……扶稳了，别松手。",
        "leg": "腿也敢碰。……今晚加班，陪我。",
    },
    "lin": {
        "head": "唔……摸头会长不高的。……但如果是你，可以。",
        "face": "别捏脸啦……我、我心跳好快。",
        "chest": "呀……你、你听见我心跳了？不许说出去。",
        "waist": "腰好痒……躲开又舍不得，你抱紧点。",
        "leg": "别摸腿……我站不稳了，扶我一下。",
    },
    "jiang": {
        "head": "喂！摸头杀犯规！……再摸一次，就一次。",
        "face": "捏脸？变态！……脸红是因为热！",
        "chest": "啪！变态！……打疼你没有？谁让你先动手的。",
        "waist": "手放哪呢！……哼，抱就抱，轻点。",
        "leg": "啪！看哪摸哪！……腿好看也不是给你摸的……好吧，就一下。",
    },
    "su": {
        "head": "榜一大哥摸头！下播福利，只给你哦。",
        "face": "捏脸杀！再捏，我可要撒娇了哦。",
        "chest": "呀！捂住啦捂住啦……大哥，你心跳比我还快。",
        "waist": "腰好细对不对？……只给你抱，别人想都别想。",
        "leg": "腿控实锤！直播间没有的福利，你独一份。",
    },
    "gu": {
        "head": "摸头？……眼镜都歪了。你负责扶正。",
        "face": "警告一次。……心跳失控，不在合同条款里。",
        "chest": "推眼镜警告。……再靠近，我可要索赔了，赔一辈子。",
        "waist": "腰是禁区。……禁区对你，暂不设防。",
        "leg": "腿？……证据确凿，你对我图谋不轨。判你陪我。",
    },
    "tang": {
        "head": "摸头！那我也要摸回来！扑倒你哦。",
        "face": "捏脸捏脸！韦碣哥哥的脸也给我捏！",
        "chest": "哇你先动手的！那我扑过来啦，接住我！",
        "waist": "抱腰！小时候你就这么抱我，不许松手。",
        "leg": "摸腿？反摸回来！看谁先脸红！",
    },
    "xu": {
        "head": "摸头？小坏蛋，姐姐的头也敢摸……再摸，姐姐要耳语了。",
        "face": "捏姐姐的脸？……凑近点，姐姐告诉你个秘密。",
        "chest": "心跳这么快……是姐姐的，还是你的？嗯？",
        "waist": "腰软不软？……抱紧了，姐姐可不轻易让人抱。",
        "leg": "腿好看吗？……只给你看，也只给你摸。",
    },
}

# 二段破防台词（与 js/app.js TOUCH_LINES2 同步，同女主连续触摸第2次）
LINES2 = {
    "shen": "……行，这门反锁了。刚才摸哪儿了，现在给我原样补回来。",
    "lin": "体温升高、呼吸急促……看来普通处方治不好你了，今晚留院观察吧。",
    "jiang": "……不准停。再敢把手收回去，我就发微博官宣你是我的人。",
    "su": "好了，下播了。现在没人看，你想怎么闹都行。",
    "gu": "条款作废。我现在以私人名义起诉你蓄意撩拨——判你今晚归我。",
    "tang": "……笨蛋，我都把脸凑这么近了，你手怎么还抖啊？抱紧点。",
    "xu": "姐姐门没锁，孩子睡着了。有本事……晚上别只会嘴上逞强。",
}

def gen(job):
    who, zone, text = job
    out = os.path.join(OUT, f"touch_{who}_{zone}.mp3")
    if os.path.exists(out) and "--force" not in sys.argv:
        return f"skip {out}"
    voice, base_speed = VOICE[who]
    speed = min(200, round(base_speed * 1.25))
    with tempfile.TemporaryDirectory() as td:
        raw = os.path.join(td, "raw.mp3")
        r = subprocess.run([TTS, "speak", "--text", text.replace("章韦碣", "章韦杰"), "--voice", voice,
                            "--language", "zh", "--speed", str(speed),
                            "--output", raw], capture_output=True, text=True, timeout=180)
        if r.returncode != 0 or not os.path.exists(raw):
            return f"FAIL {who}/{zone}: {r.stderr[-300:]}"
        # -16 LUFS loudnorm 单遍 + TP -1.5
        r2 = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw,
                             "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                             "-codec:a", "libmp3lame", "-b:a", "96k", out],
                            capture_output=True, text=True, timeout=120)
        if r2.returncode != 0:
            return f"FAIL loudnorm {who}/{zone}: {r2.stderr[-300:]}"
    return f"ok touch_{who}_{zone}.mp3 speed={speed}"

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    jobs = [(who, zone, tx) for who, zones in LINES.items() for zone, tx in zones.items()] + [(who, "break", tx) for who, tx in LINES2.items()]
    with ThreadPoolExecutor(max_workers=7) as ex:
        for res in ex.map(gen, jobs):
            print(res, flush=True)
    print("done", len(jobs))
