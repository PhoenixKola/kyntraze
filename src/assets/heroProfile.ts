/** Render profile of a hero registered after B64: which clips its sheet sets carry, how each sim act (HeroCast.act) maps onto a clip and its release
 * frame, and how many transformation stages exist (read from the canonical registry, never a fixed pair). The animator below is pure and unit-testable
 * (no Phaser); the Phaser side loads one manifest set per stage through the shared resolver. The four shipped heroes keep their own animators
 * (HeroAnimator, KaiAnimator). */
import { activeRegistry, animFolder, animManifest } from '../characters/resolve';
import { facingFromInput, facingFromVector, type Facing } from './kaiAnimation';
import { outfitCovers, skinRoot } from './skin';
import type { HeroAnimInput } from './heroAnimation';
import { flightClip } from './flightClips';
import { assertClip, assertClipHeader, clipGeometry, type ClipInfo } from '../presentation/clipContract';

export interface ProfileClip extends ClipInfo {
  events: Record<string, number>;
}
export interface ProfileManifest {
  direction: Facing;
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  root_motion: { baked: boolean };
  animations: Record<string, ProfileClip>;
}
export type ProfileSet = Record<Facing, ProfileManifest>;
/** how one act plays: the clip, the time (s into the act) of its release frame for a form, and an optional looping hold between `hold` and `hold_end` that lasts until `holdTo` */
export interface ActPlan {
  clip: string;
  releaseAt: (form: number) => number;
  holdTo?: (form: number) => number /** the act keeps its clip while the hero moves (else a moving hero keeps running) */;
  whileMoving?: boolean;
}
export interface HeroRenderProfile {
  hero: string;
  /** every clip name a manifest may carry (all are loaded when present) and the ones that MUST exist */ clips: readonly string[];
  required: readonly string[];
  acts: Record<string, ActPlan>;
  /** additive effect images under art/fx/<hero>/ */ fx: readonly string[];
  /** the hero's own hit spark (one of `fx`), drawn on every enemy hit; a registered hero never borrows another hero's hit art */ hitFx: string;
  /** a one-shot clip played when Overdrive starts (optional) */ fuseClip?: string;
  /** the folder under art/fx/ holding `fx` (default: the hero id) */ fxRoot?: string;
  /** body presentation per stage (index = stage, the last entry covers higher stages): resting hover and idle bob in px at the base scale, and the
   *  afterimage colour; `flyLift` scales the shared flight lift. All optional: a hero without them stands on the ground with white afterimages. */
  stages?: { hover?: readonly number[]; bob?: readonly number[]; silhouette?: readonly number[] };
  flyLift?: number;
}
/** per-stage presentation value with the last entry standing for every higher stage */
export const stageValue = (xs: readonly number[] | undefined, stage: number, fallback: number) =>
  xs && xs.length ? xs[Math.min(Math.max(0, stage), xs.length - 1)] : fallback;
const PROFILES = new Map<string, HeroRenderProfile>();
export function registerRenderProfile(p: HeroRenderProfile) {
  if (PROFILES.has(p.hero)) throw new Error(`render profile for "${p.hero}" is already registered`);
  for (const r of p.required)
    if (!p.clips.includes(r)) throw new Error(`render profile "${p.hero}": required clip ${r} is not in the clip list`);
  if (!p.fx.includes(p.hitFx)) throw new Error(`render profile "${p.hero}": hitFx ${p.hitFx} is not in the fx list`);
  for (const a of ['Idle', 'Run', 'Hurt', 'Death', 'Transform', 'Dash'])
    if (!p.required.includes(a)) throw new Error(`render profile "${p.hero}": ${a} is a required clip`);
  PROFILES.set(p.hero, p);
}
export const profileFxUrl = (p: HeroRenderProfile, n: string) => `/art/fx/${p.fxRoot ?? p.hero}/${n}.png`;
export const renderProfileOf = (hero: string): HeroRenderProfile | undefined => PROFILES.get(hero);
/** stages of a registered hero straight from the registry: 0 base, 1..n transformations */
export const stageCount = (hero: string) => activeRegistry().forms(hero).length;
export const profileRoot = (hero: string, stage: number) => {
  const root = `/art/${animFolder(hero, stage, 'rush')}`;
  return outfitCovers(hero, stage) ? skinRoot(root) : root;
};
export const profileManifestUrl = (hero: string, dir: Facing, stage: number) => `/${animManifest(hero, stage, dir, 'rush')}`;
export const profileSheetUrl = (hero: string, dir: Facing, clip: ProfileClip, stage: number) =>
  `${profileRoot(hero, stage)}/${dir}/${clip.sheet}`;
export const profileTextureKey = (hero: string, stage: number, dir: Facing, clip: string) => `rh-${hero}-s${stage}-${dir}-${clip}`;
export const PROFILE_REGISTRY_KEY = (hero: string, stage: number) => `rh-${hero}-s${stage}-manifests`;

export function parseProfileManifest(raw: unknown, dir: Facing, p: HeroRenderProfile, stage: number): ProfileManifest {
  const who = `${p.hero} stage ${stage} ${dir}`;
  assertClipHeader(raw, dir, 'hero', who);
  const m = raw as unknown as Partial<ProfileManifest>;
  for (const c of p.required) {
    if (c === 'Transform' && stage === 0) continue; /* the reveal plays on the sheet of the form being entered, never the base */
    assertClip(raw, c, 'hero', who, 'missing required clip');
  }
  if (stage > 0 && typeof m.animations!.Transform.events?.form_commit !== 'number')
    throw new Error(`hero manifest ${who}: Transform needs a form_commit event`);
  for (const [act, plan] of Object.entries(p.acts)) {
    const a = m.animations![plan.clip];
    if (!a) throw new Error(`hero manifest ${who}: act ${act} needs clip ${plan.clip}`);
    if (typeof a.events?.release !== 'number' || a.events.release < 1 || a.events.release >= a.frames)
      throw new Error(`hero manifest ${who}: ${plan.clip} needs a release event inside the clip`);
  }
  return m as ProfileManifest;
}
export const profileClipFrame = (m: ProfileManifest, clip: string) => clipGeometry(m, m.animations[clip]);

export interface ProfilePose {
  facing: Facing;
  clip: string;
  frame: number /** which stage's sheet set the frame belongs to */;
  stage: number;
  events: readonly ('form_start' | 'form_commit' | 'form_end' | 'fuse')[];
}
const FACING_DWELL = 0.12,
  DASH_REC = 0.12,
  DEATH_HOLD = 0.35;
const frameAt = (u: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, lo + Math.floor(Math.min(0.999999, Math.max(0, u)) * (hi - lo + 1))));

export class ProfileAnimator {
  facing: Facing = 'south';
  clip = 'Idle';
  stage = 0;
  private time = 0;
  private runTime = 0;
  private sinceTurn = 1;
  private hurtT = -1;
  private deathT = -1;
  private dashRec = -1;
  private dashWas = false;
  private dashProg = 0;
  private strikeT = -1;
  private lastStrike = -9;
  private actId = 0;
  private formPrev = 0;
  private cinemaOn = false;
  private cinemaT = 0;
  private cinemaCommit = 1;
  private cinemaDur = 1;
  private cinemaTo = 0;
  private fuseT = -1;
  private odPrev = false;
  private act: HeroActViewLike | null = null;
  private moveNow = false;
  private flyMode = false;
  private flyFrame = 0;
  private flyClock = 0;
  constructor(
    readonly profile: HeroRenderProfile,
    private readonly sets: readonly ProfileSet[],
  ) {}
  get dead() {
    return this.deathT >= 0;
  }
  private info(clip: string, stage = this.stage): ProfileClip {
    return this.sets[Math.min(stage, this.sets.length - 1)][this.facing].animations[clip];
  }
  private has(clip: string, stage = this.stage) {
    return !!this.sets[Math.min(stage, this.sets.length - 1)][this.facing].animations[clip];
  }
  deathPresented() {
    if (this.deathT < 0) return false;
    const d = this.info('Death');
    return this.deathT >= d.frames / d.fps + DEATH_HOLD;
  }
  private turn(f: Facing, force = false) {
    if (f !== this.facing && (force || this.sinceTurn >= FACING_DWELL)) {
      this.facing = f;
      this.sinceTurn = 0;
    }
  }
  update(i: HeroAnimInput & { od?: boolean }): ProfilePose {
    const events: ProfilePose['events'][number][] = [];
    const top = this.sets.length - 1,
      want = (f: number) => Math.min(f, top);
    if (!i.alive) {
      if (this.deathT < 0) {
        this.deathT = 0;
        this.hurtT = -1;
        this.dashRec = -1;
        this.strikeT = -1;
        this.cinemaOn = false;
        this.fuseT = -1;
        this.clip = 'Death';
        this.stage = want(i.form);
      } else this.deathT += i.dt;
      return this.pose(events);
    }
    if (this.deathT >= 0) {
      this.deathT = -1;
      this.clip = 'Idle';
      this.time = 0;
      this.stage = 0;
      this.formPrev = 0;
      this.cinemaOn = false;
    }
    this.sinceTurn += i.dt;
    this.moveNow = i.moving || i.dashing;
    this.act = i.act;
    if (i.cinema) {
      if (!this.cinemaOn) {
        this.cinemaOn = true;
        this.strikeT = -1;
        this.hurtT = -1;
        this.dashRec = -1;
        this.fuseT = -1;
        events.push('form_start');
      }
      this.cinemaTo = want((i.cinema as { to?: number }).to ?? i.form);
      this.cinemaT = i.cinema.t;
      this.cinemaDur = i.cinema.dur;
      this.cinemaCommit = i.cinema.commitAt;
      this.clip = 'Transform';
      this.stage = this.cinemaTo; // the target set's Transform clip shows the previous costume until its own form_commit frame
      this.formPrev = i.form;
      this.moveNow = false;
      return this.pose(events);
    }
    if (this.cinemaOn) {
      this.cinemaOn = false;
      this.clip = 'Idle';
      this.time = 0;
    }
    this.stage = want(i.form);
    if (i.form && !this.formPrev) events.push('form_commit');
    else if (!i.form && this.formPrev) events.push('form_end');
    this.formPrev = i.form;
    const od = !!i.od;
    if (od && !this.odPrev && this.profile.fuseClip && this.has(this.profile.fuseClip)) {
      this.fuseT = 0;
      events.push('fuse');
    }
    this.odPrev = od;
    if (this.fuseT >= 0) {
      const f = this.info(this.profile.fuseClip!);
      this.fuseT += i.dt;
      if (this.fuseT >= f.frames / f.fps) this.fuseT = -1;
    }
    if (i.hurt) {
      this.hurtT = 0;
      this.strikeT = -1;
      this.dashRec = -1;
    }
    if (i.dashing) {
      if (!this.dashWas) {
        this.hurtT = -1;
        this.strikeT = -1;
        this.turn(facingFromInput(this.facing, i.dashX, i.dashY), true);
      } else this.turn(facingFromInput(this.facing, i.dashX, i.dashY));
      this.dashRec = -1;
      this.dashProg = Math.min(1, Math.max(0, 1 - i.dashRemaining / 0.22));
    } else if (this.dashWas) this.dashRec = 0;
    this.dashWas = i.dashing;
    if (this.dashRec >= 0 && !i.dashing) {
      this.dashRec += i.dt;
      if (this.dashRec >= DASH_REC || (i.moving && this.dashRec >= 0.05)) this.dashRec = -1;
    }
    if (this.hurtT >= 0) {
      const h = this.info('Hurt');
      this.hurtT += i.dt;
      if (this.hurtT >= h.frames / h.fps || (this.moveNow && this.hurtT >= (h.events.interruptible_from ?? h.frames) / h.fps))
        this.hurtT = -1;
    }
    const busy = this.hurtT >= 0 || i.dashing || this.dashRec >= 0 || this.fuseT >= 0,
      a = i.act && !busy ? i.act : null,
      plan = a ? this.profile.acts[a.act] : undefined;
    if (a) {
      if (a.id !== this.actId) {
        this.actId = a.id;
        this.turn(a.face, true);
      }
    } else if (!busy) {
      if (i.strike.t > this.lastStrike + 1e-6) {
        this.lastStrike = i.strike.t;
        this.strikeT = 0;
        this.turn(facingFromVector(this.facing, i.strike.x, i.strike.y), true);
      } else if (this.strikeT >= 0) this.strikeT += i.dt;
      if (this.strikeT > 0.34) this.strikeT = -1;
      if (this.strikeT < 0 && i.moving) this.turn(facingFromInput(this.facing, i.inputX, i.inputY));
    } else this.strikeT = -1;
    if (a && i.moving && !(plan?.whileMoving ?? true)) this.turn(facingFromInput(this.facing, i.inputX, i.inputY));
    const runStep = (i.dt * Math.min(18, Math.max(10, (14 * i.runSpeed) / 250))) / 14;
    if (this.moveNow) this.runTime += runStep;
    else this.runTime = 0;
    this.flyMode = false;
    if (i.flight && i.flight.phase !== 'ground' && !busy && !a) {
      // P03: authored flight (Fly clips) when this stage's set has them; the single Fly loop stays the fallback
      const v = i.flight;
      this.flyClock += i.dt;
      if (v.airborne && i.moving && this.strikeT < 0) this.turn(facingFromInput(this.facing, i.inputX, i.inputY));
      const fc = flightClip(v, c => (this.has(c) ? this.info(c) : undefined), this.strikeT >= 0, this.flyClock);
      if (fc) {
        this.clip = fc.clip;
        this.flyFrame = fc.frame;
        this.flyMode = true;
        return this.pose(events);
      }
    }
    const next =
      this.hurtT >= 0
        ? 'Hurt'
        : this.fuseT >= 0
          ? this.profile.fuseClip!
          : i.dashing || this.dashRec >= 0
            ? 'Dash'
            : a && plan && this.has(plan.clip)
              ? plan.clip
              : this.strikeT >= 0 && !i.moving && this.has('Strike')
                ? 'Strike'
                : this.strikeT >= 0 && i.moving && this.has('RunStrike')
                  ? 'RunStrike'
                  : i.flying && this.has('Fly')
                    ? 'Fly'
                    : this.moveNow
                      ? 'Run'
                      : 'Idle';
    if (next !== this.clip) {
      const keep = (next === 'Run' && this.clip === 'RunStrike') || (next === 'RunStrike' && this.clip === 'Run');
      this.clip = next;
      if (!keep) this.time = 0;
    } // attacking on the move keeps the stride phase
    if (next === 'Run' || next === 'RunStrike') this.time += runStep;
    else if (next === 'Idle' || next === 'Fly') this.time += i.dt;
    return this.pose(events);
  }
  pose(events: ProfilePose['events'][number][] = []): ProfilePose {
    const a = this.info(this.clip),
      v = this.act,
      plan = v ? this.profile.acts[v.act] : undefined;
    let frame = 0;
    if (this.flyMode) frame = this.flyFrame;
    else if (this.clip === 'Dash') {
      const rec = a.events.recover_start ?? a.frames - 3;
      frame =
        this.dashRec >= 0
          ? Math.min(a.frames - 1, rec + Math.floor((this.dashRec / DASH_REC) * (a.frames - rec)))
          : Math.min(rec - 1, Math.floor(this.dashProg * rec));
    } else if (this.clip === 'Transform') {
      const commit = a.events.form_commit ?? 5,
        u = Math.min(1, this.cinemaT / Math.max(0.01, this.cinemaCommit));
      frame =
        this.cinemaT < this.cinemaCommit
          ? Math.min(commit - 1, Math.floor(Math.pow(u, 0.75) * commit))
          : Math.min(
              a.frames - 1,
              commit +
                Math.floor(
                  Math.min(0.999, (this.cinemaT - this.cinemaCommit) / Math.max(0.01, this.cinemaDur - this.cinemaCommit)) *
                    (a.frames - commit),
                ),
            );
    } else if (plan && v && this.clip === plan.clip) {
      const rel = a.events.release ?? Math.floor(a.frames / 2),
        tr = Math.max(0.05, plan.releaseAt(this.stage)),
        hs = a.events.hold,
        he = a.events.hold_end,
        holdTo = plan.holdTo?.(this.stage);
      if (v.t < tr) frame = Math.min(rel - 1, Math.floor(Math.min(0.999999, v.t / tr) * rel));
      else if (hs !== undefined && he !== undefined && holdTo !== undefined && v.t < holdTo)
        frame = Math.max(rel, hs + (Math.floor((v.t - tr) * a.fps) % (he - hs + 1)));
      else {
        const t0 = holdTo !== undefined && hs !== undefined ? holdTo : tr;
        frame = Math.min(a.frames - 1, rel + Math.floor(Math.min(0.999999, (v.t - t0) / Math.max(0.05, v.dur - t0)) * (a.frames - rel)));
      }
    } else if (this.clip === 'Strike') {
      const imp = a.events.impact ?? Math.floor(a.frames / 2);
      frame = frameAt(this.strikeT / 0.3, Math.max(0, imp - 3), Math.min(a.frames - 1, imp + 3));
    } else if (this.clip === this.profile.fuseClip && this.fuseT >= 0) frame = Math.min(a.frames - 1, Math.floor(this.fuseT * a.fps));
    else {
      const t = this.clip === 'Hurt' ? Math.max(0, this.hurtT) : this.clip === 'Death' ? Math.max(0, this.deathT) : this.time,
        raw = Math.floor(t * a.fps + 1e-6);
      frame = a.loop ? raw % a.frames : Math.min(a.frames - 1, raw);
    }
    return { facing: this.facing, clip: this.clip, frame, stage: this.stage, events };
  }
}
type HeroActViewLike = { id: number; act: string; t: number; dur: number; face: Facing; released: boolean; moving: boolean; form?: number };
