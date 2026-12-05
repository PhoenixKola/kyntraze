"""ASTRA (B65) original sound effects: pure numpy synthesis (no samples) -> public/audio/astra/*.wav (44.1 kHz mono 16-bit) + loudness.json.
Palette: gravity = low sine drops, inward filtered-noise sweeps, glass/bell partials for the crescent blades, slow detuned choirs for ascension. Deterministic (seeded). python scripts/astra-synth.py"""
import json, os, wave
import numpy as np
SR = 44100; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'audio', 'astra'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(65)
def t_(d): return np.arange(int(d * SR)) / SR
def env(n, a=0.005, r=0.1, curve=2.0):
    e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, int(r * SR)); e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr) ** curve; return e
def lp(x, k):
    k = max(1, int(k)); c = np.cumsum(np.insert(x, 0, 0.0)); o = (c[k:] - c[:-k]) / k; return np.concatenate([np.full(len(x) - len(o), o[0]), o])
def noise(d): return rng.standard_normal(int(d * SR))
def sweep(f0, f1, d, power=1.0):
    t = t_(d); u = (t / d) ** power; f = f0 + (f1 - f0) * u; return np.sin(2 * np.pi * np.cumsum(f) / SR)
def bell(f, d, partials=((1, 1), (2.76, .5), (5.4, .3), (8.9, .15)), decay=4.0):
    t = t_(d); return sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * decay * (1 + .3 * i)) for i, (k, a) in enumerate(partials))
def thump(f0, f1, d, decay=9): t = t_(d); f = f1 + (f0 - f1) * np.exp(-t * 18); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * decay)
def choir(f, d, detune=(0.994, 1.0, 1.006), vib=5.0):
    t = t_(d); return sum(np.sin(2 * np.pi * f * k * t + 0.4 * np.sin(2 * np.pi * vib * t + i)) + 0.4 * np.sin(2 * np.pi * f * 2 * k * t) for i, k in enumerate(detune)) / 3
def mix(*parts, n=None):
    n = n or max(len(p) for p in parts); o = np.zeros(n)
    for p in parts: o[:len(p)] += p[:n]
    return o
def at(sig, start, total): o = np.zeros(int(total * SR)); i = int(start * SR); o[i:i + len(sig)] += sig[:len(o) - i]; return o
S = {}
# crescent shards (auto)
S['shard_launch'] = lambda: mix(lp(noise(.16), 14) * env(int(.16 * SR), .002, .12) * .5, sweep(1900, 700, .16) * env(int(.16 * SR), .002, .1) * .35, bell(1560, .16, decay=14) * .25)
S['shard_hit'] = lambda: mix(bell(2100, .12, decay=18) * .6, noise(.05) * env(int(.05 * SR), .001, .04) * .25)
S['shard_finisher'] = lambda: mix(bell(880, .5, decay=5) * .6, bell(1320, .45, decay=6) * .35, thump(160, 55, .3) * .45, lp(noise(.3), 6) * env(int(.3 * SR), .001, .25) * .25)
# gravity crush
S['crush_charge'] = lambda: mix(sweep(520, 120, .55, 1.6) * env(int(.55 * SR), .02, .12) * .5, lp(noise(.55), 30) * np.linspace(0.1, 1, int(.55 * SR)) * .3, choir(110, .55) * np.linspace(0, 1, int(.55 * SR)) * .25)
S['crush_snap'] = lambda: mix(thump(190, 46, .5) * .85, bell(740, .4, decay=7) * .35, lp(noise(.25), 5) * env(int(.25 * SR), .001, .2) * .4, sweep(1500, 200, .2) * env(int(.2 * SR), .001, .18) * .25)
S['crush_slam'] = lambda: mix(thump(150, 34, .9, 6) * 1.0, lp(noise(.7), 12) * env(int(.7 * SR), .001, .6) * .5, bell(300, .7, decay=3) * .25)
S['crush_lift'] = lambda: mix(choir(262, .9) * env(int(.9 * SR), .15, .4) * .3, sweep(300, 900, .9, .7) * env(int(.9 * SR), .1, .4) * .15)
# orbit blades
S['orbit_start'] = lambda: mix(lp(noise(.5), 9) * np.sin(np.linspace(0, np.pi, int(.5 * SR))) * .45, sweep(300, 1100, .5, .8) * env(int(.5 * SR), .02, .2) * .25, bell(1240, .5, decay=4) * .25)
S['orbit_hit'] = lambda: mix(bell(1650, .14, decay=16) * .5, thump(420, 140, .09, 30) * .35)
S['orbit_release'] = lambda: mix(sweep(2200, 260, .45, 1.3) * env(int(.45 * SR), .002, .3) * .5, lp(noise(.45), 5) * env(int(.45 * SR), .002, .35) * .45, bell(980, .45, decay=5) * .25)
S['orbit_end'] = lambda: mix(sweep(1400, 380, .4, 1.0) * env(int(.4 * SR), .01, .3) * .35, lp(noise(.4), 12) * env(int(.4 * SR), .01, .35) * .3)
# event horizon
S['horizon_cast'] = lambda: mix(sweep(90, 210, .9, 1.4) * env(int(.9 * SR), .08, .35) * .6, choir(131, .9) * env(int(.9 * SR), .2, .4) * .3, lp(noise(.9), 40) * env(int(.9 * SR), .05, .5) * .22)
S['horizon_absorb'] = lambda: mix(sweep(1800, 220, .16, .8) * env(int(.16 * SR), .002, .12) * .45, bell(2500, .08, decay=30) * .25)
S['horizon_collapse'] = lambda: mix(sweep(900, 55, .6, .5) * env(int(.6 * SR), .005, .3) * .5, at(thump(170, 38, 1.0, 5) * 1.0, .45, 1.45), at(lp(noise(.8), 10) * env(int(.8 * SR), .001, .7) * .5, .45, 1.45), at(bell(520, 1.0, decay=3) * .3, .5, 1.45))
S['horizon_well'] = lambda: mix(choir(98, 1.2, vib=2.5) * env(int(1.2 * SR), .3, .5) * .4, lp(noise(1.2), 60) * env(int(1.2 * SR), .3, .5) * .12)
# worldbreaker (ultimate)
S['ult_cast'] = lambda: mix(sweep(120, 520, 1.1, 1.8) * env(int(1.1 * SR), .05, .4) * .5, choir(196, 1.1) * env(int(1.1 * SR), .25, .4) * .45, bell(1568, 1.0, decay=3) * .25)
S['ult_lift'] = lambda: mix(choir(330, .9, vib=3) * env(int(.9 * SR), .1, .4) * .35, sweep(500, 1400, .9, .8) * env(int(.9 * SR), .05, .4) * .2, lp(noise(.9), 8) * env(int(.9 * SR), .05, .5) * .2)
S['ult_slam'] = lambda: mix(thump(130, 28, 1.6, 4) * 1.1, lp(noise(1.2), 14) * env(int(1.2 * SR), .001, 1.0) * .65, at(bell(210, 1.5, decay=2.5) * .4, .02, 1.7), at(sweep(1800, 90, .5) * env(int(.5 * SR), .001, .4) * .35, 0, 1.7))
# Infinite Horizon (Orvath fuse)
S['od_start'] = lambda: mix(choir(165, 1.2, vib=4) * env(int(1.2 * SR), .1, .4) * .5, sweep(200, 880, 1.2, 1.5) * env(int(1.2 * SR), .05, .4) * .3, at(bell(1320, .9, decay=3.5) * .4, .5, 1.3), at(thump(150, 45, .5) * .6, .55, 1.3))
S['od_end'] = lambda: mix(sweep(900, 150, .7, .9) * env(int(.7 * SR), .01, .5) * .35, choir(165, .7) * env(int(.7 * SR), .02, .5) * .25)
S['coil_strike'] = lambda: mix(sweep(900, 260, .26, 1.0) * env(int(.26 * SR), .003, .2) * .4, lp(noise(.26), 7) * env(int(.26 * SR), .002, .22) * .35, bell(720, .3, decay=9) * .22)
S['coil_pulse'] = lambda: mix(bell(1100, .2, decay=10) * .35, thump(240, 90, .15, 20) * .3)
# ascension (form change)
S['ascend_charge'] = lambda: mix(choir(147, 1.5, vib=3) * np.linspace(.1, 1, int(1.5 * SR)) * .45, sweep(180, 1200, 1.5, 2.2) * np.linspace(.05, 1, int(1.5 * SR)) * .25, lp(noise(1.5), 30) * np.linspace(0, 1, int(1.5 * SR)) * .18)
S['ascend_break'] = lambda: mix(thump(200, 40, .8, 5) * 1.0, bell(990, 1.0, decay=3) * .4, lp(noise(.5), 9) * env(int(.5 * SR), .001, .45) * .45, sweep(2600, 200, .5) * env(int(.5 * SR), .001, .4) * .3)
S['ascend_commit'] = lambda: mix(choir(262, 1.6, vib=3.5) * env(int(1.6 * SR), .05, .8) * .45, choir(392, 1.6, vib=3.5) * env(int(1.6 * SR), .1, .8) * .3, bell(1046, 1.4, decay=2.5) * .35, bell(1568, 1.2, decay=3) * .25)
S['ascend_end'] = lambda: mix(sweep(700, 140, .8, .9) * env(int(.8 * SR), .01, .6) * .3, choir(196, .8) * env(int(.8 * SR), .02, .6) * .22)
S['hub_chime'] = lambda: mix(bell(784, 1.3, decay=2.5) * .45, at(bell(1175, 1.2, decay=2.5) * .35, .12, 1.3), at(bell(1568, 1.1, decay=3) * .28, .26, 1.3))
loud = {}
for name, fn in S.items():
    x = fn().astype(np.float64); x = x - np.mean(x); pk = np.max(np.abs(x)) or 1; x = x / pk * 0.62; x[:64] *= np.linspace(0, 1, 64); x[-96:] *= np.linspace(1, 0, 96)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    rms = float(np.sqrt(np.mean(x ** 2))); loud[name] = {'seconds': round(len(x) / SR, 2), 'peak_dBFS': round(20 * np.log10(np.max(np.abs(x))), 1), 'rms_dBFS': round(20 * np.log10(rms + 1e-9), 1), 'clipped_samples': 0}
json.dump(loud, open(os.path.join(OUT, 'loudness.json'), 'w'), indent=1); print(len(S), 'sounds')
