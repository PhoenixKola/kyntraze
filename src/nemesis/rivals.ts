/** B67: the rival registry. Three original opponents (Vaelor, Ilyra, Draeven), each with an independently authored move library. Rivals are never `published` hero packages and never reachable from a hero picker; `src/nemesis/validate.ts` checks every id, timing and geometry below at test time. */
import { type AiTuning, type Beat, type MoveCore, type MoveDef, type RivalDef, type RivalId, type Spawn, RIVAL_IDS } from './types';

const D = Math.PI / 180;
type L = Extract<Spawn, { k: 'lane' }>;
type C = Extract<Spawn, { k: 'circle' }>;
type S = Extract<Spawn, { k: 'shots' }>;
const lane = (len: number, w: number, o: Partial<L> = {}): Spawn => ({ k: 'lane', len, w, ...o });
const cone = (r: number, arcDeg: number, o: { off?: number; dm?: number; tag?: string } = {}): Spawn => ({ k: 'cone', r, arc: arcDeg * D, ...o });
const circ = (r: number, at: C['at'], o: Partial<C> = {}): Spawn => ({ k: 'circle', r, at, ...o });
const shots = (n: number, spreadDeg: number, speed: number, radius: number, ttl: number, o: Partial<S> = {}): Spawn => ({ k: 'shots', n, spread: spreadDeg * D, speed, radius, ttl, ...o });
const B = (at: number, delay: number, ...spawns: Spawn[]): Beat => ({ at, delay, spawns });
/** n circles spaced evenly around the rival at distance d (a ring of slams with safe lanes between them) */
const around = (n: number, d: number, r: number, off = 0): Spawn[] => Array.from({ length: n }, (_, i) => circ(r, 'self', { d, off: off + (i / n) * Math.PI * 2 }));

/** windup / active are derived from the beats (and a stance), so the timeline can never disagree with the telegraphs */
function derive(c: Omit<MoveCore, 'windup' | 'active'>): MoveCore {
  const ts = c.beats.map(b => b.at + b.delay), st = c.stance ? c.stance.at + c.stance.dur : 0, first = ts.length ? Math.min(...ts) : c.stance?.at ?? 0.3;
  const last = Math.max(ts.length ? Math.max(...ts) : 0, st, first);
  return { ...c, windup: Math.round(first * 100) / 100, active: Math.round(Math.max(0.05, last - first) * 100) / 100 };
}
const core = derive;
const over = (base: MoveCore, p: Partial<Omit<MoveCore, 'windup' | 'active'>>): Partial<MoveCore> => { const n = derive({ ...base, ...p }); return { ...p, windup: n.windup, active: n.active }; };
const mv = (id: string, role: MoveDef['role'], name: string, tip: string, from: MoveDef['from'], c: MoveCore, f1?: Partial<Omit<MoveCore, 'windup' | 'active'>>, f2?: Partial<Omit<MoveCore, 'windup' | 'active'>>, interrupt?: number): MoveDef => {
  const o1 = f1 ? over(c, f1) : undefined, o2 = f2 ? over({ ...c, ...(f1 ?? {}) } as MoveCore, f2) : undefined;
  return { id, role, name, tip, from, core: c, ...(o1 ? { f1: o1 } : {}), ...(o2 ? { f2: o2 } : {}), ...(interrupt ? { interrupt } : {}) };
};
const TUNE = (band: readonly [number, number], habitGain: number, weight: Record<string, number>, speed: number, stageSpeed: AiTuning['stageSpeed']): AiTuning => ({ band, habitGain, weight, speed, stageSpeed });

/* ---------------------------------------------------------------- Vaelor */
const VAELOR: RivalDef = {
  id: 'vaelor', name: 'Vaelor', title: 'The Severed Blade', epithet: 'Former gate sentinel', fantasy: 'Precise, disciplined duelist. Punishes a predictable approach.',
  blurb: 'A gate sentinel who cut his own oath in two. He holds his distance, waits for a straight line and answers it.', lore: 'Vaelor kept the Seventh Gate until the Fracture opened it from inside. He severed the blade that bound him to the order and has fought without a master since. He asks only that you fight like someone who means it.',
  radius: 26, scale: 1.1, hp: 3000, arenaHome: ['gloam', 'ashen', 'aetherfall', 'paradox'], palette: { primary: '#26324a', secondary: '#c0793b', accent: '#e8c48c', glow: '#ff9a4d' }, crest: 'crest-vaelor',
  forms: ['Severed Sentinel', 'Severance Mantle', 'Crown of Severance'], companion: { id: 'kharos', name: 'Kharos', fusion: 'Severed Crown', cadence: 9 },
  lines: { first: 'The gate is closed. Convince me otherwise.', rematch: 'Again. Show me what you learned.', transform: 'The mantle falls. Now we are honest.', epic: 'Crown of Severance. Do not look away.', fusion: 'Kharos. Become the edge.', defeat: 'A clean cut. Well earned.', win: 'Rest. Then return.' },
  phaseAt: [0.7, 0.35], phaseTips: ['Keeps its distance and punishes a straight run at him.', 'Splits his blade: wider cuts and a blade lattice with real gaps.', 'Floating blades. His recoveries are the openings.'],
  ai: TUNE([150, 300], 0.65, { edge_chain: 1, threefold: 1.1, crosscut: 0.9, lattice: 0.85, recall: 0.8, rebuke: 0.7 }, 150, [1, 1.12, 1.25]),
  fusion: { build: 5, dur: 10, open: 2.6, moves: ['blade_wing', 'crown_cascade'] },
  moves: [
    mv('edge_chain', 'basic', 'Edge Chain', 'Two quick cuts. Step out of the first arc and the second misses.', 0, core({ range: [0, 150], recover: 0.55, cd: 2.2, dmg: 9, cap: 2, beats: [B(0, 0.5, cone(125, 70)), B(0.5, 0.45, cone(125, 70, { off: 0.18 }))], counters: ['melee'] }),
      { beats: [B(0, 0.45, cone(140, 75)), B(0.45, 0.42, cone(140, 75, { off: 0.2 })), B(0.9, 0.42, cone(160, 80, { off: -0.2 }))] }, { beats: [B(0, 0.4, cone(155, 80)), B(0.4, 0.38, cone(155, 80, { off: 0.22 })), B(0.8, 0.38, cone(175, 85, { off: -0.22 })), B(1.2, 0.5, lane(260, 40))], recover: 0.7 }),
    mv('threefold', 'offense', 'Threefold Sever', 'Three committed slashes; the diagonals between them are safe.', 0, core({ range: [0, 210], recover: 0.95, cd: 5, dmg: 18, cap: 3, open: 0.6, beats: [B(0, 0.8, cone(150, 48, { off: -0.55 })), B(0.7, 0.7, cone(150, 48, { off: 0.55 })), B(1.4, 0.7, cone(170, 56))], counters: ['melee', 'linear'] }),
      { beats: [B(0, 0.75, cone(175, 52, { off: -0.55 })), B(0.7, 0.65, cone(175, 52, { off: 0.55 })), B(1.4, 0.65, cone(195, 60))] }, { beats: [B(0, 0.7, cone(190, 52, { off: -0.6 })), B(0.65, 0.6, cone(190, 52, { off: 0.6 })), B(1.3, 0.6, cone(205, 60)), B(1.95, 0.6, lane(320, 44, { from: 'far', off: Math.PI }))] }),
    mv('crosscut', 'offense', 'Crosscut Lunge', 'A locked dash along one line. He is exposed when it ends.', 0, core({ range: [150, 440], recover: 0.85, cd: 5.5, dmg: 24, cap: 1, open: 0.9, root: { kind: 'dash', at: 0.62, dur: 0.22, dist: 290 }, beats: [B(0, 0.78, lane(310, 58))], counters: ['ranged'] }),
      { beats: [B(0, 0.75, lane(330, 58)), B(0.95, 0.55, lane(250, 48, { from: 'dest', off: Math.PI / 2 }))], root: { kind: 'dash', at: 0.6, dur: 0.22, dist: 310 } }, { beats: [B(0, 0.7, lane(350, 60)), B(0.9, 0.5, lane(280, 50, { from: 'dest', off: Math.PI / 2 })), B(0.9, 0.5, lane(280, 50, { from: 'dest', off: -Math.PI / 2 }))], root: { kind: 'dash', at: 0.55, dur: 0.22, dist: 340 } }),
    mv('rebuke', 'defense', "Sentinel's Rebuke", 'He braces. Hit him in front and he answers; wait it out or strike from a flank.', 0, core({ range: [0, 170], recover: 0.45, cd: 7, dmg: 20, cap: 1, stance: { at: 0.15, dur: 0.85, keep: 0.3, vs: 'melee', arc: 80 * D, once: true, counter: B(0, 0.4, cone(155, 120)) }, beats: [], counters: ['linear', 'melee'] }),
      { stance: { at: 0.15, dur: 1.0, keep: 0.25, vs: 'melee', arc: 90 * D, once: true, counter: B(0, 0.4, cone(165, 130), lane(260, 40)) } }, { stance: { at: 0.15, dur: 1.0, keep: 0.25, vs: 'any', arc: 90 * D, once: true, counter: B(0, 0.38, cone(185, 140), lane(300, 48)) } }),
    mv('lattice', 'offense', 'Blade Lattice', 'A fan of blade lines. Step into the gaps between them.', 0, core({ range: [160, 500], recover: 1.0, cd: 6.5, dmg: 14, cap: 2, open: 0.7, beats: [B(0, 1.0, ...[-0.6, -0.3, 0, 0.3, 0.6].map(o => lane(430, 36, { off: o })))], counters: ['ranged'] }),
      { beats: [B(0, 1.0, ...[-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72].map(o => lane(460, 34, { off: o }))), B(0.6, 0.9, ...[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map(o => lane(460, 34, { off: o })))] }, { beats: [B(0, 0.95, ...[-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72].map(o => lane(480, 34, { off: o }))), B(0.6, 0.9, ...[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map(o => lane(480, 34, { off: o }))), B(1.2, 0.9, ...[-0.66, -0.42, -0.18, 0.06, 0.3, 0.54].map(o => lane(480, 34, { off: o })))], recover: 1.1 }),
    mv('recall', 'offense', 'Recall Edge', 'The blade flies out, then returns along the same line.', 0, core({ range: [120, 450], recover: 0.8, cd: 5.5, dmg: 15, cap: 2, open: 0.5, beats: [B(0, 0.72, lane(390, 44)), B(0.9, 0.75, lane(390, 44, { from: 'far', off: Math.PI }))], counters: ['linear', 'ranged'] }),
      { beats: [B(0, 0.7, lane(410, 44)), B(0.9, 0.7, lane(410, 44, { from: 'far', off: Math.PI + 0.22 }))] }, { beats: [B(0, 0.68, lane(430, 46)), B(0.88, 0.68, lane(430, 46, { from: 'far', off: Math.PI + 0.22 })), B(1.3, 0.6, lane(430, 46, { from: 'far', off: Math.PI - 0.22 }))] }),
    mv('kharos_mark', 'assist', 'Kharos Mark', 'Kharos flanks and marks a zone. Wound Vaelor during the mark to break it.', 0, core({ range: [0, 620], recover: 0.35, cd: 9, dmg: 16, cap: 1, beats: [B(0, 1.2, circ(86, 'target', { tag: 'assist' }))] }),
      { beats: [B(0, 1.2, circ(86, 'target', { tag: 'assist' })), B(0.3, 1.2, circ(86, 'lead', { tag: 'assist' }))] }, { beats: [B(0, 1.15, circ(90, 'target', { tag: 'assist' })), B(0.3, 1.15, circ(90, 'lead', { tag: 'assist' })), B(0.6, 1.15, circ(90, 'side', { tag: 'assist' }))] }, 0.025),
    mv('final_severance', 'ultimate', 'Final Severance', 'A line, then a cross cut where you stood. Answer it with your own ultimate, or leave the line.', 1, core({ range: [120, 520], recover: 1.9, cd: 24, dmg: 30, cap: 2, open: 1.7, clash: { len: 540, w: 70, from: 0.5, to: 1.35 }, cue: 'Final Severance.', beats: [B(0, 1.45, lane(560, 72, { dm: 1 })), B(1.65, 0.95, lane(320, 64, { from: 'target', off: Math.PI / 2 }), lane(320, 64, { from: 'target', off: -Math.PI / 2 }))] }),
      undefined, { beats: [B(0, 1.4, lane(600, 80)), B(1.6, 0.9, lane(340, 66, { from: 'target', off: Math.PI / 2 }), lane(340, 66, { from: 'target', off: -Math.PI / 2 }), lane(340, 56, { from: 'target', off: Math.PI / 4 }))] }),
    mv('blade_wing', 'fusion', 'Blade-Wing Strike', 'Severed Crown: two wide wings of blades. The recovery is long.', 2, core({ range: [0, 520], recover: 0.9, cd: 4, dmg: 20, cap: 2, open: 0.8, beats: [B(0, 0.95, cone(210, 80, { off: -1.0 }), cone(210, 80, { off: 1.0 })), B(1.0, 0.75, cone(240, 60), lane(420, 54))] })),
    mv('crown_cascade', 'fusion', 'Crown Cascade', 'Falling crown blades in staggered rows with a clear lane.', 2, core({ range: [0, 520], recover: 1.2, cd: 5, dmg: 18, cap: 2, open: 1.0, beats: [B(0, 1.0, ...[-0.5, 0, 0.5].map(o => circ(70, 'ahead', { d: 200, off: o }))), B(0.55, 1.0, ...[-0.25, 0.25].map(o => circ(70, 'ahead', { d: 300, off: o }))), B(1.1, 1.0, circ(90, 'target'))] })),
  ],
};

/* ---------------------------------------------------------------- Ilyra */
const ILYRA: RivalDef = {
  id: 'ilyra', name: 'Ilyra', title: 'The Glass Oracle', epithet: 'Keeper of fractured possibilities', fantasy: 'Anticipates trajectories and sets traps.',
  blurb: 'She has seen this fight a thousand ways. Change your habit and her mirrors have to relearn you.', lore: 'Ilyra kept the Hall of Possibilities until the Fracture split every future into glass. She sets her traps where you will be, not where you are, and she is forgiving only of people who surprise her.',
  radius: 24, scale: 1.08, hp: 2900, arenaHome: ['gloam', 'ashen', 'aetherfall', 'paradox'], palette: { primary: '#b9d9d0', secondary: '#4c9d8a', accent: '#f1f4ef', glow: '#8fffe2' }, crest: 'crest-ilyra',
  forms: ['Veiled Oracle', 'Prism Veil', 'Thousand Reflections'], companion: { id: 'lumaeth', name: 'Lumaeth', fusion: 'Prism Ascendant', cadence: 9 },
  lines: { first: 'I have seen you arrive. I have not seen you win.', rematch: 'Your reflection improved. Let us compare.', transform: 'The veil refracts. Count the panels.', epic: 'A thousand reflections, one of them true.', fusion: 'Lumaeth, split the light.', defeat: 'That future I did not hold.', win: 'Now you know where you were.' },
  phaseAt: [0.7, 0.35], phaseTips: ['Fans of glass needles and mirror traps placed where you tend to stand.', 'Orbiting glass panels. Her traps change after you repeat ranged attacks.', 'Decoys appear: only the real attack origin damages.'],
  ai: TUNE([260, 420], 0.7, { glass_cut: 1, glass_needles: 1.15, refraction: 0.9, mirror_snare: 1, oracle_answer: 0.7, prism_cascade: 0.85 }, 140, [1, 1.1, 1.22]),
  fusion: { build: 5, dur: 10, open: 2.6, moves: ['prism_ascend', 'prism_pillars'] },
  moves: [
    mv('glass_cut', 'basic', 'Glass Cut', 'Two short sweeping cuts with her fan.', 0, core({ range: [0, 170], recover: 0.55, cd: 2.2, dmg: 8, cap: 2, beats: [B(0, 0.5, cone(115, 65)), B(0.5, 0.45, cone(115, 65, { off: -0.2 }))], counters: ['melee'] }),
      { beats: [B(0, 0.45, cone(130, 70)), B(0.45, 0.42, cone(130, 70, { off: -0.2 })), B(0.9, 0.42, cone(150, 75, { off: 0.2 }))] }, { beats: [B(0, 0.4, cone(145, 72)), B(0.4, 0.38, cone(145, 72, { off: -0.22 })), B(0.8, 0.38, cone(165, 80, { off: 0.22 })), B(1.2, 0.5, shots(3, 24, 260, 8, 1.6))], recover: 0.7 }),
    mv('glass_needles', 'offense', 'Glass Needles', 'A fan of needles with distinct paths. Walk between them.', 0, core({ range: [200, 560], recover: 0.8, cd: 4.6, dmg: 11, cap: 2, open: 0.5, beats: [B(0, 0.85, shots(5, 56, 250, 9, 2.4))], counters: ['ranged', 'linear'] }),
      { beats: [B(0, 0.8, shots(7, 70, 250, 9, 2.4)), B(0.5, 0.75, shots(6, 66, 250, 9, 2.4, { off: 0.1 }))] }, { beats: [B(0, 0.75, shots(7, 74, 255, 9, 2.4)), B(0.45, 0.7, shots(6, 70, 255, 9, 2.4, { off: 0.1 })), B(0.9, 0.7, shots(7, 74, 255, 9, 2.4))], recover: 0.9 }),
    mv('refraction', 'offense', 'Refraction Step', 'A marker shows where she lands. A burst follows the arrival.', 0, core({ range: [0, 520], recover: 0.7, cd: 6, dmg: 13, cap: 1, open: 0.6, root: { kind: 'blink', at: 0.65, dur: 0.12, dist: 240, off: 1.2 }, beats: [B(0.15, 0.5, circ(34, 'dest', { dm: 0, tag: 'marker' })), B(0.8, 0.55, circ(110, 'dest', { tag: 'burst' }))], counters: ['melee', 'linear'] }),
      { root: { kind: 'blink', at: 0.6, dur: 0.12, dist: 280, off: -1.3 }, beats: [B(0.15, 0.45, circ(34, 'dest', { dm: 0, tag: 'marker' })), B(0.75, 0.5, circ(125, 'dest', { tag: 'burst' }), cone(200, 40))] }),
    mv('mirror_snare', 'offense', 'Mirror Snare', 'Limited zones where you were heading. Step off the glass.', 0, core({ range: [120, 600], recover: 0.8, cd: 6.5, dmg: 16, cap: 1, open: 0.5, beats: [B(0, 1.15, circ(72, 'lead'), circ(72, 'target'))], counters: ['ranged', 'dash'] }),
      { beats: [B(0, 1.1, circ(76, 'lead'), circ(76, 'target'), circ(76, 'side'))] }, { beats: [B(0, 1.05, circ(80, 'lead'), circ(80, 'target'), circ(80, 'side')), B(0.5, 1.0, circ(100, 'lead'))] }),
    mv('oracle_answer', 'defense', "Oracle's Answer", 'A brief ward against the first committed projectile. Everything else still lands.', 0, core({ range: [0, 700], recover: 0.4, cd: 8, dmg: 12, cap: 1, stance: { at: 0.1, dur: 0.8, keep: 0.2, vs: 'proj', once: true, counter: B(0, 0.5, shots(3, 30, 270, 8, 1.6)) }, beats: [], counters: ['ranged'] }),
      { stance: { at: 0.1, dur: 0.95, keep: 0.2, vs: 'proj', once: true, counter: B(0, 0.45, shots(5, 50, 270, 8, 1.8)) } }),
    mv('prism_cascade', 'offense', 'Prism Cascade', 'A rotating beam. Watch its direction and run past the sweep.', 0, core({ range: [160, 520], recover: 1.0, cd: 7, dmg: 12, cap: 3, open: 0.8, beats: Array.from({ length: 7 }, (_, i) => B(i * 0.28, 0.75, lane(460, 42, { off: -0.9 + i * 0.3 }))), counters: ['melee', 'linear'] }),
      { beats: Array.from({ length: 9 }, (_, i) => B(i * 0.26, 0.72, lane(480, 42, { off: -1.1 + i * 0.28 }))) }, { beats: [...Array.from({ length: 9 }, (_, i) => B(i * 0.26, 0.7, lane(500, 44, { off: -1.1 + i * 0.28 }))), ...Array.from({ length: 5 }, (_, i) => B(2.3 + i * 0.3, 0.7, lane(500, 44, { off: 0.9 - i * 0.45 })))], recover: 1.1 }),
    mv('lumaeth_wave', 'assist', 'Lumaeth Wave', 'Lumaeth projects a refracting wave. Wound Ilyra during the cue to break it.', 0, core({ range: [0, 620], recover: 0.35, cd: 9, dmg: 14, cap: 1, beats: [B(0, 1.15, cone(320, 36, { tag: 'assist' }))] }),
      { beats: [B(0, 1.15, cone(340, 36, { tag: 'assist' }), cone(340, 36, { off: 0.6, tag: 'assist' }), cone(340, 36, { off: -0.6, tag: 'assist' }))] }, undefined, 0.025),
    mv('hall_of_reflections', 'ultimate', 'Hall of Reflections', 'Hollow decoys and one real source. Only the solid line hurts. Answer with your ultimate or leave it.', 1, core({ range: [160, 540], recover: 1.9, cd: 24, dmg: 28, cap: 2, open: 1.7, clash: { len: 560, w: 80, from: 0.55, to: 1.4 }, cue: 'Hall of Reflections.', beats: [B(0, 1.5, lane(560, 74), lane(520, 60, { off: 0.7, dm: 0, tag: 'decoy' }), lane(520, 60, { off: -0.7, dm: 0, tag: 'decoy' })), B(1.7, 1.0, circ(120, 'target'), circ(100, 'lead'))] }),
      undefined, { beats: [B(0, 1.45, lane(600, 80), lane(540, 64, { off: 0.7, dm: 0, tag: 'decoy' }), lane(540, 64, { off: -0.7, dm: 0, tag: 'decoy' })), B(1.65, 0.95, circ(130, 'target'), circ(110, 'lead'), circ(110, 'side'))] }),
    mv('prism_ascend', 'fusion', 'Prism Ascent', 'Prism Ascendant: a moving prism pattern with stable boundaries.', 2, core({ range: [0, 560], recover: 0.9, cd: 4, dmg: 18, cap: 2, open: 0.8, beats: [B(0, 1.0, lane(520, 56, { off: -0.5 }), lane(520, 56, { off: 0.5 })), B(1.05, 0.85, lane(540, 60), shots(5, 60, 250, 9, 2.2))] })),
    mv('prism_pillars', 'fusion', 'Prism Pillars', 'Rising pillars of light in staggered rows.', 2, core({ range: [0, 560], recover: 1.2, cd: 5, dmg: 16, cap: 2, open: 1.0, beats: [B(0, 1.0, ...[-0.55, 0, 0.55].map(o => circ(66, 'ahead', { d: 210, off: o }))), B(0.55, 1.0, ...[-0.28, 0.28].map(o => circ(66, 'ahead', { d: 310, off: o }))), B(1.1, 1.0, circ(96, 'target'))] })),
  ],
};

/* ---------------------------------------------------------------- Draeven */
const DRAEVEN: RivalDef = {
  id: 'draeven', name: 'Draeven', title: 'The Ruin Shepherd', epithet: 'Exiled protector', fantasy: 'Heavy close-range pressure and terrain control.',
  blurb: 'He walks you into a corner and lets the chain do the talking. Every heavy blow leaves him open.', lore: 'Draeven guarded a siege-city until its relics turned on him. He wears what they left, chains and rust and a heart of cold green fire, and he drives everything toward the wall. He will not move for you; you move for him.',
  radius: 30, scale: 1.2, hp: 3400, arenaHome: ['gloam', 'ashen', 'aetherfall', 'paradox'], palette: { primary: '#4a3c33', secondary: '#7a4f33', accent: '#c9bda6', glow: '#43e39a' }, crest: 'crest-draeven',
  forms: ['Exiled Shepherd', 'Ruinbound', 'Bastion of Ruin'], companion: { id: 'tharok', name: 'Tharok', fusion: 'Ruin Incarnate', cadence: 9 },
  lines: { first: 'Stay in the light. The wall behind you is mine.', rematch: 'The chain remembers.', transform: 'Ruinbound. Step back or be buried.', epic: 'Bastion of Ruin. Hold the line.', fusion: 'Tharok. Break the world.', defeat: 'The wall holds you. Go.', win: 'Rest against the stone.' },
  phaseAt: [0.7, 0.35], phaseTips: ['Slow, heavy and close. He forces you back, then commits.', 'Chain appendages widen his arcs; every heavy blow leaves a long opening.', 'Spectral armour: Last Bastion has three slams with safe lanes.'],
  ai: TUNE([60, 220], 0.6, { chain_lash: 1, chain_sweep: 1.15, siege_step: 0.9, shatter_ground: 1, bulwark_stand: 0.7, ruin_anchor: 0.8 }, 120, [1, 1.12, 1.24]),
  fusion: { build: 5, dur: 10, open: 3, moves: ['ruin_charge', 'ruin_quake'] },
  moves: [
    mv('chain_lash', 'basic', 'Chain Lash', 'Two heavy swings that keep you from circling him.', 0, core({ range: [0, 180], recover: 0.65, cd: 2.4, dmg: 11, cap: 2, beats: [B(0, 0.58, cone(150, 85)), B(0.6, 0.52, cone(150, 85, { off: -0.25 }))], counters: ['melee'] }),
      { beats: [B(0, 0.55, cone(165, 90)), B(0.55, 0.5, cone(165, 90, { off: -0.25 })), B(1.05, 0.55, circ(110, 'self'))] }, { beats: [B(0, 0.5, cone(180, 95)), B(0.5, 0.48, cone(180, 95, { off: -0.25 })), B(1.0, 0.52, circ(130, 'self')), B(1.5, 0.55, cone(200, 100, { off: 0.2 }))], recover: 0.8 }),
    mv('chain_sweep', 'offense', 'Chain Sweep', 'A wide arc. Retreat out of its reach or slip behind the swing.', 0, core({ range: [0, 230], recover: 1.0, cd: 5, dmg: 22, cap: 2, open: 0.8, beats: [B(0, 0.95, cone(205, 150)), B(1.0, 0.8, cone(205, 150, { off: Math.PI }))], counters: ['melee', 'linear'] }),
      { beats: [B(0, 0.9, cone(230, 160)), B(0.95, 0.75, cone(230, 160, { off: Math.PI }))] }, { beats: [B(0, 0.85, cone(255, 170)), B(0.9, 0.7, cone(255, 170, { off: Math.PI })), B(1.7, 0.7, circ(160, 'self'))], recover: 1.1 }),
    mv('siege_step', 'offense', 'Siege Step', 'A braced start, a heavy rush, a long recoil.', 0, core({ range: [140, 460], recover: 1.35, cd: 6.5, dmg: 28, cap: 1, open: 1.3, root: { kind: 'dash', at: 0.85, dur: 0.35, dist: 300 }, beats: [B(0, 1.0, lane(320, 96))], counters: ['ranged', 'dash'] }),
      { beats: [B(0, 0.95, lane(340, 100)), B(1.4, 0.65, circ(120, 'dest'))], root: { kind: 'dash', at: 0.8, dur: 0.35, dist: 330 } }, { beats: [B(0, 0.9, lane(370, 106)), B(1.35, 0.6, circ(140, 'dest'))], root: { kind: 'dash', at: 0.75, dur: 0.35, dist: 360 } }),
    mv('shatter_ground', 'offense', 'Shatter Ground', 'Cracks show first; the shock lands after the delay.', 0, core({ range: [0, 520], recover: 0.9, cd: 6, dmg: 20, cap: 2, open: 0.6, beats: [B(0, 0.85, circ(62, 'target')), B(0.35, 0.85, circ(62, 'lead')), B(0.7, 0.85, circ(104, 'target'))], counters: ['ranged', 'dash'] }),
      { beats: [B(0, 0.8, circ(66, 'target'), circ(66, 'side')), B(0.35, 0.8, circ(66, 'lead')), B(0.7, 0.8, circ(112, 'target'))] }, { beats: [B(0, 0.75, circ(70, 'target'), circ(70, 'side')), B(0.35, 0.75, circ(70, 'lead'), circ(70, 'side', { off: Math.PI })), B(0.7, 0.75, circ(124, 'target'))] }),
    mv('bulwark_stand', 'defense', 'Bulwark Stand', 'He guards his front. Come from the flank or wait for the shove.', 0, core({ range: [0, 200], recover: 0.55, cd: 7.5, dmg: 16, cap: 1, stance: { at: 0.15, dur: 1.0, keep: 0.2, vs: 'any', arc: 70 * D, once: true, counter: B(0, 0.45, cone(170, 100)) }, beats: [], counters: ['melee', 'linear'] }),
      { stance: { at: 0.15, dur: 1.1, keep: 0.18, vs: 'any', arc: 75 * D, once: true, counter: B(0, 0.45, cone(190, 110), circ(110, 'self')) } }),
    mv('ruin_anchor', 'offense', 'Ruin Anchor', 'A bounded pull zone. You can always walk out of it.', 0, core({ range: [0, 420], recover: 0.9, cd: 7.5, dmg: 18, cap: 2, open: 0.7, beats: [B(0, 0.9, circ(190, 'self', { pull: 140, tag: 'pull' })), B(1.2, 0.7, circ(100, 'self'))], counters: ['ranged', 'dash'] }),
      { beats: [B(0, 0.9, circ(200, 'self', { pull: 150, tag: 'pull' })), B(1.3, 0.65, circ(120, 'self'), cone(220, 90))] }, { beats: [B(0, 0.85, circ(215, 'self', { pull: 160, tag: 'pull' })), B(1.3, 0.6, circ(140, 'self'), cone(240, 100)), B(1.9, 0.6, circ(100, 'target'))], recover: 1.1 }),
    mv('tharok_charge', 'assist', 'Tharok Charge', 'Tharok rams down a visible lane. Wound Draeven during the cue to break it.', 0, core({ range: [0, 620], recover: 0.35, cd: 9, dmg: 16, cap: 1, beats: [B(0, 1.2, lane(540, 76, { off: Math.PI / 2, tag: 'assist' }))] }),
      { beats: [B(0, 1.2, lane(560, 80, { off: Math.PI / 2, tag: 'assist' })), B(0.4, 1.2, lane(560, 80, { off: -Math.PI / 2, tag: 'assist' }))] }, undefined, 0.025),
    mv('last_bastion', 'ultimate', 'Last Bastion', 'Three escalating slams. The lanes between the slams are safe. Answer with your ultimate or use them.', 1, core({ range: [0, 380], recover: 2.0, cd: 26, dmg: 30, cap: 3, open: 2.0, clash: { len: 380, w: 120, from: 0.6, to: 1.5 }, cue: 'Last Bastion.', beats: [B(0, 1.2, circ(140, 'self')), B(1.5, 1.0, ...around(6, 200, 86)), B(3.0, 1.0, ...around(8, 290, 90, 0.2))] }),
      undefined, { beats: [B(0, 1.15, circ(160, 'self')), B(1.5, 1.0, ...around(6, 210, 92)), B(3.0, 1.0, ...around(8, 300, 96, 0.2)), B(4.5, 1.0, ...around(10, 380, 96, 0.1))] }),
    mv('ruin_charge', 'fusion', 'Ruin Charge', 'Ruin Incarnate: a committed charge with a long recovery.', 2, core({ range: [0, 560], recover: 1.4, cd: 4, dmg: 28, cap: 1, open: 1.4, root: { kind: 'dash', at: 0.9, dur: 0.4, dist: 380 }, beats: [B(0, 1.05, lane(400, 120))] })),
    mv('ruin_quake', 'fusion', 'Ruin Quake', 'Armour breaks open: expanding slams with spaced lanes.', 2, core({ range: [0, 560], recover: 1.3, cd: 5, dmg: 22, cap: 2, open: 1.2, beats: [B(0, 1.1, circ(150, 'self')), B(1.4, 1.0, ...around(7, 240, 90))] })),
  ],
};

export const RIVALS: Readonly<Record<RivalId, RivalDef>> = { vaelor: VAELOR, ilyra: ILYRA, draeven: DRAEVEN };
export const rivalOf = (id: string): RivalDef | undefined => (RIVAL_IDS as readonly string[]).includes(id) ? RIVALS[id as RivalId] : undefined;
export const isRivalId = (v: unknown): v is RivalId => typeof v === 'string' && (RIVAL_IDS as readonly string[]).includes(v);
export const moveIndex = (r: RivalDef, id: string) => r.moves.findIndex(m => m.id === id);
