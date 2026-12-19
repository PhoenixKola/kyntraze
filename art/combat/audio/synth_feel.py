"""Feel-pass combat sounds, synthesised from scratch with numpy (no samples).
  python art/combat/audio/synth_feel.py  ->  public/audio/combat/<new>.wav, merged into loudness.json
Hit variants so a stream of hits never repeats one waveform, kill crunches, and the perfect-dodge / counter cues."""
import json, os, wave
import numpy as np
from synth_b15 import SR, OUT, t_, env, lowpass, hp, tone, TARGET_PEAK

rng = np.random.default_rng(1818)

def noise(n): return rng.standard_normal(n)

def hit_light_b():   # drier, higher knuckle with a click on top
    s = 0.08; n = int(SR * s); t = t_(s); return (0.7 * hp(noise(n), 3200) * np.exp(-t * 70) + 0.55 * tone(520, 180, s) * np.exp(-t * 42) + 0.2 * np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 120)) * env(n, 0.0006, 0.02)
def hit_light_c():   # softer, rounder slap with a lower body
    s = 0.1; n = int(SR * s); t = t_(s); return (0.6 * hp(noise(n), 1800) * np.exp(-t * 48) + 0.7 * tone(340, 110, s) * np.exp(-t * 32)) * env(n, 0.0009, 0.025)
def hit_heavy_b():   # thud with a splintering crack tail
    s = 0.26; n = int(SR * s); t = t_(s); crack = hp(noise(n), 2600) * (np.exp(-t * 22) * (0.6 + 0.4 * (rng.random(n) > 0.85)))
    return (0.95 * tone(170, 44, s) * np.exp(-t * 14) + 0.6 * crack + 0.3 * lowpass(noise(n), 350) * np.exp(-t * 10)) * env(n, 0.0008, 0.05)

def crunch(f0, f1, s, grit, seed_shift):   # a kill: a crisp bone-crunch burst of grains over a falling body
    n = int(SR * s); t = t_(s); g = np.zeros(n)
    for k in range(grit):
        at = int(abs(rng.normal(0.012, 0.012)) * SR) + k * int(0.004 * SR); ln = int(rng.uniform(0.004, 0.012) * SR)
        if at + ln < n: g[at:at + ln] += hp(noise(ln), 1500 + 400 * ((k + seed_shift) % 4)) * np.hanning(ln) * rng.uniform(0.5, 1)
    return (0.8 * g * np.exp(-t * 18) + 0.7 * tone(f0, f1, s) * np.exp(-t * 20) + 0.25 * lowpass(noise(n), 600) * np.exp(-t * 25)) * env(n, 0.0006, 0.04)
def kill_crunch_a(): return crunch(260, 70, 0.18, 7, 0)
def kill_crunch_b(): return crunch(300, 90, 0.16, 6, 1)
def kill_crunch_c(): return crunch(220, 60, 0.2, 8, 2)
def kill_heavy():    # a big foe goes down: crunch + a low boom + a short glassy shatter
    s = 0.45; n = int(SR * s); t = t_(s); shard = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * (18 + i * 6)) for i, f in enumerate((1850, 2770, 3910)))
    return 0.8 * np.pad(crunch(240, 55, 0.22, 10, 3), (0, n - int(SR * 0.22))) + (0.9 * tone(95, 32, s) * np.exp(-t * 7) + 0.22 * shard * (t > 0.01)) * env(n, 0.001, 0.12)

def perfect_dodge():   # time bends: a reversed whoosh swelling into a bright suspended chime
    s = 0.6; n = int(SR * s); t = t_(s); u = t / s
    whoosh = hp(lowpass(noise(n), 5000), 700) * (np.minimum(1, t / 0.12) ** 2) * np.exp(-np.maximum(0, t - 0.12) * 14) * 0.6
    chime = sum(np.sin(2 * np.pi * f * (1 - 0.06 * u) * t) * a for f, a in ((880, 1), (1318.5, .6), (1760, .4))) * np.exp(-np.maximum(0, t - 0.1) * 5) * (t > 0.08) * 0.4
    sub = tone(140, 60, s) * np.exp(-t * 9) * 0.5
    return (whoosh + chime + sub) * env(n, 0.004, 0.15)
def counter_hit():   # the free counter lands: a sharp crack, a ringing strike and a deep punch
    s = 0.36; n = int(SR * s); t = t_(s); ring = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * (14 + i * 7)) for i, f in enumerate((660, 990, 1485, 2230)))
    return (1.0 * tone(190, 42, s) * np.exp(-t * 13) + 0.8 * hp(noise(n), 2200) * np.exp(-t * 40) + 0.35 * ring) * env(n, 0.0006, 0.06)

SOUNDS = dict(hit_light_b=hit_light_b, hit_light_c=hit_light_c, hit_heavy_b=hit_heavy_b, kill_crunch_a=kill_crunch_a, kill_crunch_b=kill_crunch_b,
              kill_crunch_c=kill_crunch_c, kill_heavy=kill_heavy, perfect_dodge=perfect_dodge, counter_hit=counter_hit)
if __name__ == "__main__":
    path = os.path.join(OUT, "loudness.json"); rep = json.load(open(path)) if os.path.exists(path) else {}
    for name, fn in SOUNDS.items():
        x = np.asarray(fn(), float); x -= x.mean(); x[-int(0.004 * SR):] *= np.linspace(1, 0, int(0.004 * SR)); x = x / np.max(np.abs(x)) * TARGET_PEAK
        pcm = np.round(x * 32767).astype(np.int16)
        with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        rep[name] = dict(seconds=round(len(pcm) / SR, 3), peak_dBFS=round(20 * np.log10(np.max(np.abs(x))), 2), rms_dBFS=round(20 * np.log10(np.sqrt(np.mean(x ** 2))), 2), clipped_samples=int(np.sum(np.abs(pcm) >= 32767)))
        print(name, rep[name])
    json.dump(rep, open(path, "w"), indent=1)
