#!/usr/bin/env python3
"""《我越拒绝，她们越爱我》程序化原创 BGM + SFX（无采样、无版权素材）。
用法: python3 scripts/gen_bgm_sfx.py
输出 assets/bgm/: main.mp3 甜宠轻快循环（32小节@112bpm 约68.6s，整小节渲染
+ 音符尾巴/混响环绕回卷，无缝循环；loudnorm 约 -22 LUFS，低于配音 -16）
heartbeat.mp3 心跳 / pop.mp3 好感爆心 / danmaku.mp3 弹幕提示（峰值归一）。
编曲: 尤克里里感拨弦琶音 + 钢琴旋律 + 柔和贝斯 + 轻打击（shaker/hat/kick）。
"""
import os, subprocess, re, json
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets/bgm")
SR = 44100
rng = np.random.default_rng(20261215)

def f(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)

class Track:
    def __init__(self, dur, wrap=False):
        self.x = np.zeros((int(dur * SR), 2))
        self.wrap = wrap
    def add(self, sig, t, pan=0.0, gain=1.0):
        i = int(t * SR)
        N = len(self.x)
        l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
        if self.wrap:
            idx = (i + np.arange(len(sig))) % N
            np.add.at(self.x[:, 0], idx, sig * gain * l * 1.414)
            np.add.at(self.x[:, 1], idx, sig * gain * r * 1.414)
            return
        n = min(len(sig), N - i)
        if n <= 0:
            return
        self.x[i:i + n, 0] += sig[:n] * gain * l * 1.414
        self.x[i:i + n, 1] += sig[:n] * gain * r * 1.414
    def wrap_reverb(self):
        y = self.x.copy()
        for dly, g, flip in [(0.107, .22, True), (0.163, .16, True), (0.251, .10, False)]:
            d = int(dly * SR)
            src = y[:, ::-1] if flip else y
            y = y + g * np.roll(src, d, axis=0) + g * g * np.roll(src, 2 * d, axis=0)
        return y

def pluck(midi, dur, vel=1.0):
    """尤克里里感拨弦：亮起音、快衰减、轻微双弦失谐。"""
    t = np.arange(int(dur * SR)) / SR
    fr = f(midi)
    s = np.zeros_like(t)
    for cents, a in [(-3, .5), (3, .5)]:
        ph = 2 * np.pi * fr * 2 ** (cents / 1200) * t
        s += a * (np.sin(ph) + .42 * np.sin(2 * ph) + .18 * np.sin(3 * ph) + .06 * np.sin(4 * ph))
    env = np.exp(-t * 6.5) * (1 - np.exp(-t * 500))
    return s * env * vel

def piano(midi, dur, vel=1.0):
    t = np.arange(int(dur * SR)) / SR
    fr = f(midi)
    s = sum(np.sin(2 * np.pi * fr * h * t) * a for h, a in [(1, 1), (2, .4), (3, .15), (4, .06)])
    env = np.exp(-t * 2.6) * (1 - np.exp(-t * 220))
    return s * env * vel

def bass(midi, dur, vel=1.0):
    t = np.arange(int(dur * SR)) / SR
    fr = f(midi)
    s = np.sin(2 * np.pi * fr * t) + .3 * np.sin(4 * np.pi * fr * t)
    env = np.exp(-t * 2.2) * (1 - np.exp(-t * 90))
    return s * env * vel

def noise(dur, hp=0):
    s = rng.standard_normal(int(dur * SR))
    if hp:
        a = np.exp(-2 * np.pi * hp / SR)
        y = np.zeros_like(s)
        prev = py = 0.0
        for i, v in enumerate(s):
            py = a * (py + v - prev)
            prev = v
            y[i] = py
        s = y
    return s

def shaker(vel=.10):
    t = np.arange(int(.09 * SR)) / SR
    return noise(.09, 6500) * np.exp(-t * 55) * vel

def kick(vel=.5):
    t = np.arange(int(.20 * SR)) / SR
    fr = 105 * np.exp(-t * 24) + 44
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 15) * vel

def clap(vel=.16):
    t = np.arange(int(.14 * SR)) / SR
    return noise(.14, 1600) * np.exp(-t * 30) * vel

def bgm_main():
    bpm, bars = 112, 32
    beat = 60 / bpm
    tr = Track(bars * 4 * beat, wrap=True)
    # C 大调甜宠进行: C Am F G | C Am Dm G (根音, 和弦音)
    prog = [(48, [60, 64, 67]), (45, [57, 60, 64]), (41, [53, 57, 60]), (43, [55, 59, 62]),
            (48, [60, 64, 67]), (45, [57, 60, 64]), (50, [62, 65, 69]), (43, [55, 59, 62])]
    # 钢琴旋律（每小节 4 拍，None=休止），8 小节一句 x4，后半加花
    mel = [72, None, 76, 74, 72, None, 69, None, 65, 69, 72, None, 74, None, 71, None,
           72, None, 76, 79, 76, 74, 72, None, 74, 72, 69, None, 71, None, None, None]
    for bar in range(bars):
        root, chord = prog[bar % 8]
        t0 = bar * 4 * beat
        second = bar >= 16
        # 贝斯: 1、3 拍根音，4 拍五度走向
        tr.add(bass(root - 12, beat * 1.6, .55), t0, -.1)
        tr.add(bass(root - 12, beat * 1.2, .42), t0 + 2 * beat, -.1)
        tr.add(bass(root - 5, beat * .9, .36), t0 + 3 * beat, -.1)
        # 尤克里里琶音: 八分音符上下行
        arp = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12,
               chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[2] + 19]
        for i, n in enumerate(arp):
            tr.add(pluck(n, beat * .55, .20 if i % 2 else .26),
                   t0 + i * beat / 2, .25 if i % 2 else -.25)
        # 钢琴旋律
        for b in range(4):
            n = mel[(bar % 8) * 4 + b]
            if n:
                tr.add(piano(n + (12 if second and b == 0 else 0), beat * 1.8, .34),
                       t0 + b * beat, .12)
        # 轻打击: kick 1/3, clap 2/4, shaker 八分
        tr.add(kick(.34), t0, 0)
        tr.add(kick(.26), t0 + 2 * beat, 0)
        tr.add(clap(.10), t0 + beat, .15)
        tr.add(clap(.10), t0 + 3 * beat, -.15)
        for i in range(8):
            tr.add(shaker(.055 if i % 2 else .035), t0 + i * beat / 2, .3 if i % 2 else -.3)
    return tr.wrap_reverb()

def sfx_heartbeat():
    tr = Track(1.6)
    for t0, vel in [(0.05, .95), (0.32, .65), (0.85, .95), (1.12, .65)]:
        t = np.arange(int(.28 * SR)) / SR
        fr = 62 * np.exp(-t * 9) + 38
        sig = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 13) * vel
        tr.add(sig, t0, 0)
    return tr.x

def sfx_pop():
    tr = Track(0.7)
    t = np.arange(int(.22 * SR)) / SR
    fr = 520 * np.exp(-t * 7) + 180
    tr.add(np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 16) * .8, 0.0, 0)
    for i, n in enumerate([88, 91, 95, 100]):  # 好感爆心小琶音
        tr.add(piano(n, .45, .30), 0.06 + i * 0.07, -.3 + i * .2)
    return tr.x

def sfx_danmaku():
    tr = Track(0.45)
    for i, n in enumerate([91, 96]):  # 短促可爱双音提示
        tr.add(piano(n, .30, .42), i * 0.11, -.15 + i * .3)
    return tr.x

def write_mp3(x, path, target_lufs=None, peak_db=None):
    peak = np.max(np.abs(x)) or 1.0
    if peak_db is not None:
        x = x / peak * 10 ** (peak_db / 20)
    else:
        x = x / peak * 0.89
    raw = path + ".wav"
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    import wave
    with wave.open(raw, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    if target_lufs is not None:
        r = subprocess.run(["ffmpeg", "-i", raw, "-af",
                            "loudnorm=I=%s:TP=-1.5:LRA=11:print_format=json" % target_lufs,
                            "-f", "null", "-"], capture_output=True, text=True, timeout=180)
        m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
        info = json.loads(m.group(0))
        gain = max(-12.0, min(12.0, target_lufs - float(info["input_i"]),
                              -1.5 - float(info["input_tp"])))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw,
                        "-af", "volume=%.2fdB,alimiter=limit=0.84" % gain,
                        "-codec:a", "libmp3lame", "-b:a", "160k", path],
                       check=True, capture_output=True, text=True, timeout=180)
        print("%s input=%.1f LUFS gain=%+.1fdB" % (os.path.basename(path),
              float(info["input_i"]), gain))
    else:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw,
                        "-codec:a", "libmp3lame", "-b:a", "128k", path],
                       check=True, capture_output=True, text=True, timeout=180)
    os.remove(raw)

def main():
    os.makedirs(OUT, exist_ok=True)
    write_mp3(bgm_main(), os.path.join(OUT, "main.mp3"), target_lufs=-22.0)
    write_mp3(sfx_heartbeat(), os.path.join(OUT, "heartbeat.mp3"), peak_db=-4.0)
    write_mp3(sfx_pop(), os.path.join(OUT, "pop.mp3"), peak_db=-5.0)
    write_mp3(sfx_danmaku(), os.path.join(OUT, "danmaku.mp3"), peak_db=-8.0)
    print("done ->", OUT)

if __name__ == "__main__":
    main()
