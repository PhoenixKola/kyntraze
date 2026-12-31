/** The goal collection: short films of goals, packed small and kept in their own store so a full collection can never crowd out the profile. */
import { STORES, profileKey, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import { recordOr as rec } from '../../core/valid';
import { isArena } from '../content/progression';
import { PADS } from '../core/geometry';
import { HERO_IDS, type Ev, type HeroId, type MatchCfg, type Team } from '../core/types';
import { blend, goalFirst, inFront, type CoreV, type PV, type RView } from '../presentation/snapshot';

export const MAX_GOALS = 12,
  CLIP_FPS = 15;
const SECONDS = 4.2,
  MAX_FRAMES = Math.ceil(SECONDS * CLIP_FPS) + 1;
export type GoalEv = Extract<Ev, { t: 'goal' }>;
interface Cast {
  hero: HeroId;
  team: Team;
  name: string;
}
export interface GoalClip {
  id: string;
  at: number;
  arena: string;
  scorer: number;
  team: Team;
  own: boolean;
  /** km/h as shown, and the match clock */ speed: number;
  time: number;
  score: [number, number];
  cast: Cast[];
  /** two cores in the picture */ twin: boolean;
  /** 2 since the arena has two floors; older films were made on the small pitch */ v?: 2;
  film: string;
}
export interface GoalBook {
  v: 1;
  goals: GoalClip[];
}

// ------------------------------------------------------------------ film
const ABILS = ['', 'solar_drive', 'comet_feint', 'ember_pounce', 'gravity_drive'],
  /** numbers for each athlete and each core, by the version of the film */ PLAYER = [16, 21],
  CORE = [8, 10],
  /** the pitch has grown by this much since the first films */ GREW = 1.5;
const packCore = (c: CoreV) => [
    c.x,
    c.y,
    c.vx,
    c.vy,
    c.z,
    c.spin * 50,
    c.heat ? HERO_IDS.indexOf(c.heat) + 1 : 0,
    c.fin ? 1 : 0,
    c.alt * 1000,
    c.deck,
  ],
  packPlayer = (p: PV) => [
    p.active ? p.x : -4000,
    p.y,
    p.vx,
    p.vy,
    p.fx * 1000,
    p.fy * 1000,
    p.form,
    p.windT,
    p.contactT,
    p.strikeKind,
    (p.charging ? 1 : 0) | (p.boosting ? 2 : 0),
    p.dashT,
    p.stagger * 1000,
    p.abilT,
    Math.max(0, ABILS.indexOf(p.abilKind)),
    Math.atan2(p.abilDy, p.abilDx) * 1000,
    p.alt * 1000,
    p.air,
    p.slideT,
    p.ko,
    p.sonic,
  ];
const clamp16 = (v: number) => Math.max(-32768, Math.min(32767, Math.round(Number.isFinite(v) ? v : 0)));
function toText(nums: number[]): string {
  const a = Int16Array.from(nums, clamp16),
    b = new Uint8Array(a.buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
  return btoa(s);
}
function fromText(t: string): Int16Array {
  const s = atob(t),
    b = new Uint8Array(s.length & ~1);
  for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
  return new Int16Array(b.buffer);
}
/** The last seconds before the ball went in. `shots` are the frames the match kept for its own replay, 30 a second. */
export function makeClip(id: string, ev: GoalEv, cfg: MatchCfg, shots: RView[], score: [number, number]): GoalClip | null {
  const step = Math.round(30 / CLIP_FPS),
    want = shots.slice(-Math.round(SECONDS * 30)),
    from = (want.length - 1) % step,
    frames = want.filter((_, i) => i % step === from).slice(-MAX_FRAMES);
  if (frames.length < 8) return null;
  const spare = !!goalFirst(frames[frames.length - 1]).other,
    twin = !!frames[0].spare;
  return {
    id,
    at: Date.now(),
    arena: cfg.arena,
    scorer: ev.scorer,
    team: ev.team,
    own: ev.own,
    speed: Math.round(ev.speed / 10),
    time: ev.time,
    score,
    cast: cfg.seats.map(s => ({ hero: s.hero, team: s.team, name: s.name })),
    twin,
    v: 2,
    film: toText(
      frames.flatMap(f => {
        const v = inFront(f, spare);
        return [...packCore(v.core), ...(twin ? packCore(v.spare!) : []), ...v.players.flatMap(packPlayer)];
      }),
    ),
  };
}
const kind = (c: GoalClip) => (c.v === 2 ? 1 : 0),
  width = (c: GoalClip) => CORE[kind(c)] * (c.twin ? 2 : 1) + PLAYER[kind(c)] * c.cast.length;
export function filmOf(c: GoalClip): RView[] {
  const a = fromText(c.film),
    w = width(c),
    k = kind(c),
    grow = k ? 1 : GREW,
    out: RView[] = [];
  const core = (o: number): CoreV => ({
    x: a[o] * grow,
    y: a[o + 1] * grow,
    vx: a[o + 2],
    vy: a[o + 3],
    z: a[o + 4],
    spin: a[o + 5] / 50,
    heat: HERO_IDS[a[o + 6] - 1] ?? '',
    fin: a[o + 7] === 1,
    heatP: -1,
    holder: -1,
    lively: false,
    loose: false,
    alt: k ? a[o + 8] / 1000 : 0,
    deck: k ? a[o + 9] : 0,
    skyT: 0,
  });
  for (let o = 0, n = 0; o + w <= a.length; o += w, n++) {
    let q = o + CORE[k] * (c.twin ? 2 : 1);
    const players = c.cast.map((s, idx): PV => {
      const [
        x,
        y,
        vx,
        vy,
        fx,
        fy,
        form,
        windT,
        contactT,
        strikeKind,
        bits,
        dashT,
        stagger,
        abilT,
        abil,
        dir,
        alt = 0,
        air = 0,
        slideT = 0,
        ko = 0,
        sonic = 0,
      ] = a.subarray(q, q + PLAYER[k]);
      q += PLAYER[k];
      return {
        idx,
        team: s.team,
        hero: s.hero,
        name: s.name,
        human: false,
        form,
        formT: form ? 9999 : 0,
        x: x * grow,
        y: y * grow,
        vx,
        vy,
        fx: fx / 1000,
        fy: fy / 1000,
        aimX: fx / 1000,
        aimY: fy / 1000,
        energy: 100,
        boosting: !!(bits & 2),
        charging: !!(bits & 1),
        charge: 0,
        windT,
        contactT,
        strikeKind,
        dashT,
        stagger: stagger / 1000,
        abilT,
        abilKind: ABILS[abil] ?? '',
        abilDx: Math.cos(dir / 1000),
        abilDy: Math.sin(dir / 1000),
        resonance: 0,
        formReady: 0,
        tier: form,
        active: x > -3000,
        abCd: [0, 0],
        sigCd: 0,
        strikeCd: 0,
        dashCd: 0,
        buf: 0,
        bufT: 0,
        disconnected: false,
        lastPing: 0,
        pingAge: 0,
        magT: 0,
        magArm: 0,
        fakeT: 0,
        fin: 0,
        alt: alt / 1000,
        air,
        slideT,
        ko,
        sonic,
        slideAgo: 999,
        flyPaid: false,
        heldT: 0,
        airT: 0,
        climb: 0,
        holdT: 0,
        rush: 0,
        fadeT: 0,
        slideCd: 0,
        slideV: 0,
        slideDx: 0,
        slideDy: 0,
        wallT: 0,
        wallX: 0,
        wallY: 0,
        koImm: 0,
        resetCd: 0,
        recover: 0,
        chain: 0,
        chainSeen: 0,
        chainT: 0,
      };
    });
    out.push({
      tick: n * (60 / CLIP_FPS),
      phase: 'replay',
      phaseT: 0,
      clock: 0,
      ot: false,
      score: c.score,
      players,
      core: core(o),
      ...(c.twin ? { spare: core(o + CORE[k]) } : null),
      pads: PADS.map(() => 0),
      zones: [],
      fields: [],
      fams: [],
      so: null,
      winner: -1,
      endReason: '',
    });
  }
  return out;
}
export const frameAt = (film: RView[], seconds: number): RView => {
  const at = Math.max(0, Math.min(film.length - 1, seconds * CLIP_FPS)),
    i = Math.floor(at);
  return blend(film[i], film[Math.min(film.length - 1, i + 1)], at - i);
};

// ------------------------------------------------------------------ store
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min);
function readClip(x: unknown): GoalClip | null {
  const r = rec(x),
    cast = (Array.isArray(r.cast) ? r.cast : []).slice(0, 6).map(rec),
    score = Array.isArray(r.score) ? r.score : [];
  if (typeof r.id !== 'string' || typeof r.film !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(r.film) || !cast.length) return null;
  if (cast.some(c => !(HERO_IDS as unknown[]).includes(c.hero))) return null;
  const clip: GoalClip = {
    id: r.id.slice(0, 40),
    at: num(r.at, 0, 4e12),
    arena: isArena(r.arena) ? r.arena : 'aetherfall',
    scorer: Math.round(num(r.scorer, -1, cast.length - 1)),
    team: r.team === 1 ? 1 : 0,
    own: r.own === true,
    speed: Math.round(num(r.speed, 0, 999)),
    time: num(r.time, 0, 9999),
    score: [Math.round(num(score[0], 0, 99)), Math.round(num(score[1], 0, 99))],
    cast: cast.map(c => ({ hero: c.hero as HeroId, team: c.team === 1 ? 1 : 0, name: String(c.name ?? '').slice(0, 24) })),
    twin: r.twin === true,
    ...(r.v === 2 ? { v: 2 as const } : null),
    film: r.film,
  };
  const n = Math.floor((r.film.length * 3) / 4 / 2 / width(clip));
  return n >= 2 && n <= MAX_FRAMES + 1 ? clip : null;
}
const slot = saveSlot<GoalBook>({
  limit: 1_200_000,
  aside: null,
  parse: text => {
    const r = rec(JSON.parse(text));
    if (r.v !== 1 || !Array.isArray(r.goals)) return null;
    return {
      v: 1,
      goals: r.goals
        .map(readClip)
        .filter(c => c !== null)
        .slice(0, MAX_GOALS),
    };
  },
});
const key = () => profileKey(STORES.arenaGoals);
export const loadGoals = (kv: KV): GoalClip[] => slot.load(kv, key()).value?.goals ?? [];
export const writeGoals = (kv: KV, goals: GoalClip[]): boolean => slot.write(kv, { v: 1, goals: goals.slice(0, MAX_GOALS) }, key());
export const clearGoals = (kv: KV) => slot.clear(kv, key());
