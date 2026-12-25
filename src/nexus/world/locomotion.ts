/** City locomotion for one actor: which clip and which frame to show, from actual velocity, facing and contact timing. Renderer-independent, no clocks of its own.
 *  The stepping cycle advances with distance travelled (stride matching), so feet never slide whatever the speed; idle, settle, turn and greet keep their own clocks. */
import type { Dir } from '../content';
import type { Pt } from './nav';

export type LocoState = 'idle' | 'start' | 'walk' | 'run' | 'settle' | 'turn' | 'greet';
export interface ClipInfo {
  frames: number;
  fps: number;
}
/** What the actor has to draw with: Walk and Greet are optional (a hero without them steps with Run at stride-matched rate and greets from Idle). */
export interface ClipSet {
  Idle: ClipInfo;
  Run: ClipInfo;
  Walk?: ClipInfo | null;
  Greet?: ClipInfo | null;
}
export interface Pose {
  clip: 'Idle' | 'Run' | 'Walk' | 'Greet';
  frame: number;
  state: LocoState;
}

/** world units one full cycle covers: Walk 8 frames, Run 8 frames (two steps each) */
export const STRIDE = { Walk: 200, Run: 236 } as const;
const MOVE = 14,
  SETTLE = 0.22,
  TURN = 0.12,
  START = 0.16;

export class Locomotion {
  state: LocoState = 'idle';
  private t = 0;
  private phase = 0;
  private last: Pt | null = null;
  private face: Dir | null = null;
  private greetLen = 0;
  /** play the greet gesture once (from rest); it never interrupts walking */
  greet(set: ClipSet) {
    if (this.state === 'walk' || this.state === 'run' || this.state === 'start') return;
    this.state = 'greet';
    this.t = 0;
    this.greetLen = set.Greet ? Math.min(set.Greet.frames / set.Greet.fps, 1.4) : 0.9;
  }
  /** clear held motion (overlay, travel, blur): the next update starts from rest at `at` */
  reset(at?: Pt) {
    this.state = 'idle';
    this.t = 0;
    this.phase = 0;
    this.last = at ?? null;
  }
  update(dt: number, pos: Pt, face: Dir, speed: number, sprint: boolean, set: ClipSet | null): Pose {
    const moved = this.last ? Math.hypot(pos[0] - this.last[0], pos[1] - this.last[1]) : 0;
    this.last = [pos[0], pos[1]];
    const turned = this.face !== null && this.face !== face;
    this.face = face;
    this.t += dt;
    const gait: 'Walk' | 'Run' = sprint || !set?.Walk ? 'Run' : 'Walk',
      moving = speed > MOVE;
    if (moving) {
      if (this.state === 'idle' || this.state === 'settle' || this.state === 'turn' || this.state === 'greet') {
        this.state = 'start';
        this.t = 0;
        this.phase = 0;
      } else if (this.state === 'start' && this.t > START) this.state = gait === 'Run' && sprint ? 'run' : 'walk';
      else if (this.state === 'walk' && gait === 'Run' && sprint) this.state = 'run';
      else if (this.state === 'run' && !sprint) this.state = 'walk';
      this.phase = (this.phase + moved / STRIDE[gait]) % 1;
    } else if (this.state === 'start' || this.state === 'walk' || this.state === 'run') {
      this.state = 'settle';
      this.t = 0;
    } else if (this.state === 'settle' && this.t > SETTLE) {
      this.state = 'idle';
      this.t = 0;
    } else if (this.state === 'greet' && this.t > this.greetLen) {
      this.state = 'idle';
      this.t = 0;
    } else if (this.state === 'idle' && turned) {
      this.state = 'turn';
      this.t = 0;
    } else if (this.state === 'turn' && this.t > TURN) {
      this.state = 'idle';
      this.t = 0;
    }
    if (!set) return { clip: 'Idle', frame: 0, state: this.state };
    const cyc = (c: ClipInfo) => Math.floor(this.phase * c.frames) % c.frames;
    switch (this.state) {
      case 'start':
      case 'walk':
      case 'run': {
        const c = set[gait]!;
        return { clip: gait, frame: cyc(c), state: this.state };
      }
      // settle: finish on the nearest contact frame (0 or half way) of the gait the actor was using, then rest
      case 'settle': {
        const c = set.Walk ?? set.Run,
          half = c.frames / 2,
          f = Math.floor(this.phase * c.frames);
        return { clip: set.Walk ? 'Walk' : 'Run', frame: f < half / 2 || f >= c.frames - half / 2 ? 0 : half, state: this.state };
      }
      case 'greet':
        if (set.Greet)
          return { clip: 'Greet', frame: Math.min(set.Greet.frames - 1, Math.floor(this.t * set.Greet.fps)), state: this.state };
        break;
      case 'turn':
        return { clip: 'Idle', frame: 0, state: this.state };
    }
    return { clip: 'Idle', frame: Math.floor(this.t * set.Idle.fps) % set.Idle.frames, state: this.state };
  }
}
