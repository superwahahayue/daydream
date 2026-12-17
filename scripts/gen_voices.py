#!/usr/bin/env python3
"""《我叫ZWJ》成人版批量配音 v2（提速 + 抑扬顿挫）：
读 data/story.json 全部节点，/opt/hatch/bin/tts speak 并行生成
assets/voice/<节点id>.mp3（不含 *_clean 清水版，那是另一套资产）。
用法: python3 scripts/gen_voices.py [--force] [--check] [--workers N]
      [--only id1,id2,...]   只重录指定节点（失败重试用，隐含 --force）
处理: 剥舞台提示括号内容；章韦碣/韦碣 TTS 文本替换为同音章韦杰/韦杰
(zhang wei jie) 保证读对，显示文本不变；4800->四千八、50亿->五十亿兜底；
英文句原样读。tts 工具无情绪/风格参数（--help 已查，只有
--voice/--speed/--language/--format），抑扬顿挫靠 expressive() 的
TTS 文本标点加工 + tone 速度档位拉开，显示台词一字不动。
响度归一：压缩+限幅削峰后 ffmpeg loudnorm 测量 input_i，线性增益至 -16 LUFS
(TP 上限 -1.5dB，增益钳制 +-12dB)，增益表写 docs/voice_gains.json。
双人段 w01-w13 耳语双声道：沈清晏台词偏左、顾令仪偏右，
ffmpeg pan=stereo|c0=1.0*c0|c1=0.35*c0 (左) / 反之 (右)，在压缩后、
loudnorm 测量前施加，故响度仍统一 -16 LUFS；其余节点单声道原样。
第四章温泉 c469-c478：林晚晴偏左、姜星遥偏右（见 pan_for）。
编码 libmp3lame -b:a 80k（v1 实测约 80kbps；脚本 v1 虽写 128k 但产物为 80k，
故 v2 显式 80k 保持同码率/体积，双声道耳语句同为 80k 总码率与 v1 一致）。

v2 定版 speed（2026-12-15，用户反馈太慢、要抑扬顿挫、节奏快一点；
每角色抽 2 句 + 各 tone 抽样试录，用时长/字数核对：对白约 4.3-5.5 字/秒、
旁白约 4.9-5.3 字/秒、soft 耳语约 3.9-4.9 字/秒仍明显慢于 flustered
约 5.8-6.3 字/秒。整体较 v1 +20~25%，已快的系统 118->135 封顶防赶）:
  旁白 TruthTeller 108->132  章韦碣 miles 100->122
  沈清晏 Karen 96->118, gap 88->108, soft 88->110, cold (新增)112, flustered 100->124
  林晚晴 qvd_01406 96->118, gap 88->108, soft 92->112, flustered 100->124
  姜星遥 melody 104->126, gap/soft 92->112, flustered 110->132
  苏小满 lumi 108->130, soft 100->118, flustered 112->132,
         gap qvd_03858(御姐音) 100->118 整句
  顾令仪 isabella 94->116, gap 104->124, flustered 112->134, soft 88->110, cold (新增)112
  唐小棠 vdc_16748 106->128, gap 96->114, soft 100->118, flustered 112->132
  陆天骄 Argue 104->126  前女友 rumi 106->128  系统 paloma 118->135(封顶)
  许曼柔 vdc_6534 90->110, soft 84->102(耳语感保留), gap 86->104
  相亲对象 rumi 106->128, soft (新增)118  干哥哥 Argue 100->122
  拍卖师 paloma 110->128  董事长 TruthTeller 96->116  黄毛驻唱 Argue 108->130
  外国游客 lumi 96->116  章母 qvd_01406 92->112  曼柔老公 miles 88->108
  二舅妈 Karen 100->122  表哥 Argue 102->124  主持人 paloma 112->132
voice id 全部沿用 v1，不换人。v1 旧配音备份在 qa/backup-voice-v1/。
"""
import json, os, random, re, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(ROOT, "data/story.json")
VOICE_DIR = os.path.join(ROOT, "assets/voice")
GAINS_PATH = os.path.join(ROOT, "docs/voice_gains.json")
TTS = "/opt/hatch/bin/tts"
TARGET_LUFS = -16.0

VOICES = {
    "": ("TruthTeller", 132),
    "章韦碣": ("miles", 122),
    "沈清晏": ("Karen", 118),
    "林晚晴": ("qvd_01406", 118),
    "姜星遥": ("melody", 126),
    "苏小满": ("lumi", 130),
    "顾令仪": ("isabella", 116),
    "唐小棠": ("vdc_16748", 128),
    "陆天骄": ("Argue", 126),
    "前女友": ("rumi", 128),
    "系统": ("paloma", 135),
    "许曼柔": ("vdc_6534", 110),
    "相亲对象": ("rumi", 128),
    "干哥哥": ("Argue", 122),
    "拍卖师": ("paloma", 128),
    "董事长": ("TruthTeller", 116),
    "老板": ("Argue", 126),  # 序章老板（2026-12-15 模拟整改补入，与陆天骄同档破防快语）
    "黄毛驻唱": ("Argue", 130),
    "外国游客": ("lumi", 116),
    "章母": ("qvd_01406", 112),
    "曼柔老公": ("miles", 108),
    "二舅妈": ("Karen", 122),
    "表哥": ("Argue", 124),
    "主持人": ("paloma", 132),
    "陈大炮": ("miles", 140),  # v10死党新声线:男声快嘴(章韦碣122/曼柔老公108,大炮140拉开)
    "赵天豪": ("Argue", 118),  # v10老同学炫富慢傲
    # v16配音对齐审计: 以下配角此前不在表内, 回退旁白TruthTeller声线错配, 补齐
    "会长": ("TruthTeller", 116), "沈伯父": ("miles", 100),
    "家属": ("Argue", 128), "曼柔前夫": ("miles", 108),
    "房东": ("Argue", 116), "客户经理": ("paloma", 124),
    "银行行长": ("TruthTeller", 112), "刘经理": ("Argue", 120),
    "经纪人": ("rumi", 122), "船员": ("miles", 118),
    "歌手": ("Argue", 124), "菜摊大妈": ("Karen", 126),
    "老太太": ("qvd_01406", 104), "老茶客": ("TruthTeller", 108),
    "王美玲": ("lady_macbeth", 134), "网友": ("vdc_2783", 136),  # v17抖音女拳网红新声线
}
TONE = {
    ("沈清晏", "gap"): (None, 108), ("沈清晏", "soft"): (None, 110),
    ("沈清晏", "cold"): (None, 112), ("沈清晏", "flustered"): (None, 124),
    ("林晚晴", "gap"): (None, 108), ("林晚晴", "soft"): (None, 112),
    ("林晚晴", "flustered"): (None, 124),
    ("姜星遥", "gap"): (None, 112), ("姜星遥", "soft"): (None, 112),
    ("姜星遥", "flustered"): (None, 132),
    ("苏小满", "gap"): ("qvd_03858", 118), ("苏小满", "soft"): (None, 118),
    ("苏小满", "flustered"): (None, 132),
    ("顾令仪", "gap"): (None, 124), ("顾令仪", "flustered"): (None, 134),
    ("顾令仪", "soft"): (None, 110), ("顾令仪", "cold"): (None, 112),
    ("唐小棠", "gap"): (None, 114), ("唐小棠", "soft"): (None, 118),
    ("唐小棠", "flustered"): (None, 132),
    ("许曼柔", "soft"): (None, 102),
    ("许曼柔", "gap"): (None, 104),
    ("相亲对象", "soft"): (None, 118),
}
STAGE_RE = re.compile("（[^）]*）|\\([^)]*\\)|【[^】]*】")
# 撒娇语气词（吧/啊太通用不拉长，避免读怪）
PARTICLE_RE = re.compile(r"(嘛|呀|呢|啦|哦|哟)([。！])")
# 甜妹/撒娇向角色：普通句也给语气词加～；沈/顾保持冰山反差不加
SWEET = {"林晚晴", "姜星遥", "苏小满", "唐小棠", "许曼柔", "相亲对象", "前女友"}
# 喊话向角色：句中已有！时句尾。升级！收尾；章韦碣死鱼眼/沈顾冰山不升级
SHOUTY = {"姜星遥", "苏小满", "唐小棠", "陆天骄", "拍卖师", "主持人",
          "黄毛驻唱", "相亲对象", "前女友", "二舅妈", "表哥", "干哥哥", "陈大炮", "赵天豪", "王美玲", "网友"}


def expressive(t, sp, tone):
    """TTS 文本情绪标点加工（不改显示台词）。保守原则：只动标点，
    不增删实词；～/…… 抽样实测不明显拉长时长，只作语调/停顿提示。"""
    if not re.search(r"[一-鿿]", t):  # 纯英文句原样
        return t
    t = re.sub(r"！{3,}", "！！", t)
    t = re.sub(r"？{3,}", "？？", t)
    # 句首语气词后加停顿：哼你 -> 哼，你
    t = re.sub(r"^(哼|哎呀|天哪|哟)(?=[一-鿿])", r"\1，", t)
    if tone == "flustered":
        # 破防收尾：句中已有感叹/结巴顿号时，句尾。升级！（喊出来）
        if t.endswith("。") and ("！" in t or "、" in t):
            t = t[:-1] + "！"
    elif tone in ("soft", "gap"):
        if tone == "gap":
            t = re.sub(r"好不好嘛。$", "好不好嘛～？", t)  # 撒娇反问
        t = PARTICLE_RE.sub(r"\1～\2", t, count=2)  # 语气词拉长感
        # 气息停顿：长句且无省略号时，首句后加……（耳语换气）
        if "……" not in t and len(t) > 18 and "。" in t[:-1]:
            t = t.replace("。", "。……", 1)
    elif tone == "cold":
        if len(t) <= 10 and t.endswith("。"):
            t = t[:-1] + "！"  # 竞价/命令短句：五百万！
        elif "？" in t[:-1] and len(t) <= 22:  # 问号后还有话才加停顿
            t = t.replace("？", "？……", 1)  # 连珠炮质问加一处压迫停顿
            if t.endswith("。"):
                t = t[:-1] + "！"
    elif sp == "":
        # 旁白包袱句：末句短促（<=7字、无逗号冒号、非心跳操作提示）升级！
        parts = [p for p in t.split("。") if p]
        if (len(parts) >= 2 and len(parts[-1]) <= 7
                and "，" not in parts[-1] and "：" not in parts[-1]
                and "心跳" not in parts[-1] and t.endswith("。")):
            t = t[:-1] + "！"
    else:
        if sp in SWEET:
            t = PARTICLE_RE.sub(r"\1～\2", t, count=1)
        if sp in SHOUTY and "！" in t and t.endswith("。") and len(t) <= 34:
            t = t[:-1] + "！"
    return t


def tts_text(text, sp="", tone=None):
    t = STAGE_RE.sub("", text)
    t = t.replace("章韦碣", "章韦杰").replace("韦碣", "韦杰")
    t = t.replace("4800", "四千八").replace("50亿", "五十亿")
    t = re.sub(r"\s+", " ", t).strip()
    return expressive(t, sp, tone)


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
    if nid in {"c469", "c472", "c475", "c477"} and node.get("sp") == "林晚晴":
        return "pan=stereo|c0=1.0*c0|c1=0.35*c0"
    if nid in {"c470", "c473", "c474", "c478"} and node.get("sp") == "姜星遥":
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
                        # alimiter 必须 level=false，否则自动电平会把增益顶回去
                        # (v2 首批实测成品 -14.9 LUFS，已对成品统一 -0.55dB 校正至约 -16)
                        "-af", "volume=%.2fdB,alimiter=limit=0.84:level=false" % gain,
                        "-codec:a", "libmp3lame", "-b:a", "80k", dst],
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
    text = tts_text(node["tx"], node.get("sp", ""), node.get("tone"))
    if not text:
        return nid, "FAIL empty-after-strip", {}
    os.makedirs(VOICE_DIR, exist_ok=True)
    last = ""
    for attempt in range(4):
        if attempt:  # 限流/瞬时失败退避重试，不放弃整批
            time.sleep(attempt * 6 + random.uniform(0, 4))
        with tempfile.TemporaryDirectory() as td:
            raw = os.path.join(td, "raw.mp3")
            # tmp_out 必须与目标同文件系统才能 os.replace 原子覆盖
            # (/tmp 与 workspace 跨设备，v2 首跑因此全批失败、旧文件未被动)
            tmp_out = os.path.join(VOICE_DIR, ".tmp-%s.mp3" % nid)
            try:
                r = subprocess.run([TTS, "speak", "--text", text, "--voice", voice,
                                    "--language", "zh", "--speed", str(speed),
                                    "--output", raw],
                                   capture_output=True, text=True, timeout=240)
            except subprocess.TimeoutExpired:
                last = "tts timeout"
                continue
            if r.returncode != 0 or not (os.path.exists(raw) and os.path.getsize(raw) > 0):
                last = "tts rc=%s %s" % (r.returncode, r.stderr.strip()[-200:])
                continue
            try:
                input_i, gain = normalize(raw, tmp_out, pan)
            except Exception as e:
                last = "normalize: %s" % e
                continue
            dur = probe_dur(tmp_out)
            if dur <= 0:
                last = "zero-duration output"
                continue
            try:
                os.replace(tmp_out, out)  # 原子覆盖，失败不毁旧文件
            except OSError as e:
                last = "replace: %s" % e
                if os.path.exists(tmp_out):
                    os.remove(tmp_out)
                continue
            return nid, ("ok" if attempt == 0 else "ok-retry%d" % attempt), {
                "sp": node.get("sp", ""), "tone": node.get("tone"),
                "voice": voice, "speed": speed, "pan": pan,
                "chars": len(text), "tts_text": text,
                "input_lufs": input_i, "gain_db": gain,
                "target_lufs": TARGET_LUFS, "duration_s": round(dur, 2),
                "bytes": os.path.getsize(out)}
    return nid, "FAIL " + last, {}


def main():
    force = "--force" in sys.argv
    workers = 8
    if "--workers" in sys.argv:
        workers = int(sys.argv[sys.argv.index("--workers") + 1])
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
        force = True
    with open(SCRIPT, encoding="utf-8") as f:
        nodes = json.load(f)["nodes"]
    if only:
        unknown = only - set(nodes)
        if unknown:
            print("unknown node ids: %s" % sorted(unknown))
            return 2
        nodes = {k: v for k, v in nodes.items() if k in only}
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
    if os.path.exists(GAINS_PATH):
        try:
            gains = json.load(open(GAINS_PATH, encoding="utf-8"))
        except Exception:
            gains = {}
    if force and not only:
        gains = {}  # 全量重录：增益表从零记录，避免混入旧版数据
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
    with open(SCRIPT, encoding="utf-8") as f:
        all_nodes = json.load(f)["nodes"]
    gains = {k: gains[k] for k in all_nodes if k in gains}
    os.makedirs(os.path.dirname(GAINS_PATH), exist_ok=True)
    with open(GAINS_PATH, "w", encoding="utf-8") as f:
        json.dump(gains, f, ensure_ascii=False, indent=2, sort_keys=True)
    print("done: gains recorded %d -> %s; failed=%s; retried_ok=%s"
          % (len(gains), GAINS_PATH, sorted(failed), sorted(retried)))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
