"""KYNTRAZE Rush intensity layers: for each looping arena / boss cue an extra stem of the SAME length, tempo and harmony (drive percussion + a pulse line), so the game can fade it in as the fight heats up.
  python art/audio/music/compose_layers.py [cue ...]  ->  public/audio/music/<cue>_hi.ogg  (+ manifest.json entries)
The stem starts on bar 0 like its base cue and loops on the same sample count; the MusicDirector starts it at the base track's offset."""
import json, os, sys
import numpy as np
from engine import *
from compose_b16 import clock, chord_at, OUT


def gloam_hi():
    bpm = 126; spb, at = clock(bpm); bars = 32; m = Mix(bars * 4 * spb, tail=2.0)
    roots = [28, 24, 26, 23]
    for b in range(bars):
        r = roots[(b // 2) % 4]
        for s in range(16): m.add('drum', hat(0.16 + 0.1 * (s % 4 == 2), open_=(s % 8 == 6)), at(b, s * .25), 1, pan=-.3 if s % 2 else .3)
        m.add('drum', snare(.55), at(b, 1), 1); m.add('drum', snare(.55), at(b, 3), 1)
        if b % 4 == 3: [m.add('drum', snare(.3 + .06 * k), at(b, 3 + k * .25), 1) for k in range(4)]
        for s in range(8): m.add('main', bass_pluck(r + 12 + (7 if s % 4 == 3 else 0), spb * .45, 1400), at(b, s * .5 + .25), .42)
        for s in range(4): m.add('main', pluck(r + 36 + (3, 7, 10, 7)[s], .18, 6000), at(b, s + .5), .22, pan=-.5 + s * .33, send=.2)
    m.pump([at(b, k) for b in range(bars) for k in (0, 1, 2, 3)], .25, .14)
    return m.render(rev_sec=1.4, rev_decay=3.0, rev_gain=.22, target_rms_db=-23), dict(bpm=bpm, bars=bars, layer_of='gloam')


def ashen_hi():
    bpm = 96; spb, at = clock(bpm); bars = 32; m = Mix(bars * 4 * spb, tail=3.0)
    roots = [26, 27, 26, 24]
    for b in range(bars):
        r = roots[(b // 2) % 4]
        for s in range(8): m.add('drum', taiko(66 if s % 2 else 58, .55 + .25 * (s % 4 == 0)), at(b, s * .5), 1, pan=-.25 if s % 2 else .25)
        for s in range(16): m.add('drum', shaker(.1 + .06 * (s % 2)), at(b, s * .25), 1, pan=.45)
        if b % 2 == 1: [m.add('drum', tom(120 - 10 * k, .55, 5), at(b, 3 + k * .25), 1, pan=-.3 + .2 * k) for k in range(4)]
        for s in range(16): m.add('main', bass_pluck(r + 12 + (12 if s % 8 == 7 else 0), spb * .22, 900), at(b, s * .25), .3 if s % 4 else .42)
        if b % 4 == 0: m.add('main', metal(.3, 520), at(b, 2.5), 1, pan=-.4, send=.35)
    return m.render(rev_sec=2.4, rev_decay=1.8, rev_gain=.35, target_rms_db=-23), dict(bpm=bpm, bars=bars, layer_of='ashen')


def warden_hi():
    bpm = 88; spb, at = clock(bpm); bars = 24; m = Mix(bars * 4 * spb, tail=2.5)
    roots = [26, 26, 22, 21]
    for b in range(bars):
        r = roots[(b // 2) % 4]
        m.add('drum', kick(.95, 40), at(b, .75), 1); m.add('drum', kick(.95, 40), at(b, 2.75), 1)
        for s in range(16): m.add('drum', hat(.14 + .08 * (s % 4 == 2)), at(b, s * .25), 1, pan=.3)
        for k in range(6): m.add('drum', taiko(54 + 4 * k, .3 + .08 * k), at(b, 3.5 + k / 12), 1, pan=-.2 + .08 * k) if b % 2 == 1 else None
        for s in range(8): m.add('main', sub(r - 12 + (12 if s % 2 else 0), spb * .45, 2.0), at(b, s * .5), .38)
        m.add('main', brass(r + 24, .4 * spb, 3200), at(b, 3.5), .38, send=.25)
    return m.render(rev_sec=1.8, rev_decay=2.4, rev_gain=.3, target_rms_db=-22.5), dict(bpm=bpm, bars=bars, layer_of='warden')


def seraph_hi():
    bpm = 112; spb, at = clock(bpm); bars = 32; m = Mix(bars * 4 * spb, tail=3.0)
    prog = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67]]
    for b in range(bars):
        c = prog[(b // 2) % 4]
        m.add('drum', kick(.8, 46), at(b), 1); m.add('drum', kick(.7, 46), at(b, 1.5), 1); m.add('drum', kick(.8, 46), at(b, 2), 1)
        m.add('drum', clap(.5), at(b, 1), 1); m.add('drum', clap(.5), at(b, 3), 1)
        for s in range(16): m.add('drum', hat(.12 + .08 * (s % 2)), at(b, s * .25), 1, pan=-.35)
        for s in range(16): m.add('main', glass(c[(s * 3) % 4] + 36, .5, .12 + .04 * (s % 4 == 0)), at(b, s * .25), 1, pan=.5 - s * .06, send=.35)
    m.pump([at(b, k) for b in range(bars) for k in (0, 2)], .25, .18)
    return m.render(rev_sec=2.6, rev_decay=1.6, rev_gain=.4, target_rms_db=-23.5), dict(bpm=bpm, bars=bars, layer_of='seraph')


def stinger_transform():   # a rising shimmer into a bright hit: the moment a form opens
    m = Mix(2.6, tail=2.0, loop=False)
    m.add('main', riser(0.9, 400, 9000, .5, True), 0, 1, send=.3)
    for k, n_ in enumerate((62, 69, 74, 78, 81)): m.add('main', glass(n_ + 12, 1.6, .45), 0.9 + k * .04, 1, pan=-.4 + k * .2, send=.6)
    m.add('main', brass(50, 1.2, 3400, .02), 0.9, .7, send=.4); m.add('main', brass(57, 1.2, 3400, .02), 0.9, .55, send=.4)
    m.add('drum', taiko(62, 1.0), 0.9, 1); m.add('main', impact(.7), 0.9, .7)
    return m.render(rev_sec=2.4, rev_decay=1.7, rev_gain=.5, target_rms_db=-17), dict(loop=False)


def stinger_ult():   # a held breath, the motif's first three notes in brass, then a low boom
    m = Mix(3.0, tail=2.2, loop=False)
    m.add('pad', choir(62, 1.1, att=.3, rel=.4, bright=1800), 0, .7, send=.5)
    for k, (p, d) in enumerate(((62, .22), (65, .22), (69, .6))): m.add('main', brass(p, d, 3000, .02), .55 + k * .2, .8, send=.35)
    m.add('main', riser(1.1, 300, 6000, .35, False), .2, 1)
    m.add('drum', taiko(48, 1.2), 1.3, 1); m.add('main', impact(1.0), 1.3, .9); m.add('main', sub(26, 1.2, 2.4), 1.3, .7)
    return m.render(rev_sec=3.0, rev_decay=1.4, rev_gain=.55, target_rms_db=-16.5), dict(loop=False)


def stinger_surge():   # the rift surges: a short tom roll and a tense brass swell (swarm, elite pack, champion, rift storm)
    m = Mix(2.2, tail=1.6, loop=False)
    for k in range(8): m.add('drum', tom(150 - 9 * k, .4 + .07 * k, 5.5), k * .07, 1, pan=-.4 + .1 * k)
    m.add('main', brass(50, 1.1, 2400, .15), .5, .7, send=.35); m.add('main', brass(56, 1.1, 2400, .15), .5, .55, send=.35)
    m.add('drum', taiko(56, 1.0), .56, 1)
    return m.render(rev_sec=2.0, rev_decay=2.0, rev_gain=.45, target_rms_db=-18), dict(loop=False)


CUES = dict(gloam_hi=gloam_hi, ashen_hi=ashen_hi, warden_hi=warden_hi, seraph_hi=seraph_hi, stinger_transform=stinger_transform, stinger_ult=stinger_ult, stinger_surge=stinger_surge)
if __name__ == '__main__':
    mf = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'manifest.json')
    man = json.load(open(mf)) if os.path.exists(mf) else {}
    for name in (sys.argv[1:] or CUES):
        y, info = CUES[name](); p = os.path.join(OUT, name + '.ogg'); write_ogg(y, p)
        info.update(seconds=round(y.shape[1] / SR, 2), samples=int(y.shape[1]), peak_dBFS=round(float(20 * np.log10(np.max(np.abs(y)))), 2), rms_dBFS=round(float(20 * np.log10(np.sqrt(np.mean(y ** 2)))), 2), bytes=os.path.getsize(p))
        man[name] = info; print(name, info, flush=True)
    json.dump(man, open(mf, 'w'), indent=1)
