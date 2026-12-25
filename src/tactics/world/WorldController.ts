/** What passes between the exploration screen (React) and its scene: the things standing in the area, the player's movement intent, and what the player walked up to or chose. No Phaser, no DOM. */
import type { AreaId } from '../campaign/steps';

export type ThingKind = 'npc' | 'marker' | 'part' | 'rest' | 'gate';
export interface Thing {
  id: string;
  kind: ThingKind;
  /** npc id, encounter id or part id */ ref: string;
  x: number;
  y: number;
  label: string;
  verb: string;
  /** texture path under art/tactics */ art?: string;
  /** drawn height in map pixels */ height?: number;
  /** the art is a strip: draw its first frame, anchored at the feet */ frame?: { fw: number; fh: number; ox: number; oy: number };
  state?: 'story' | 'trial' | 'cleared' | 'offer' | 'turnin';
}
export interface WorldView {
  area: AreaId;
  things: Thing[];
  leader: string;
  follower: string | null /** where the current objective stands, if it is in this area */;
  goal: string | null;
}
export class WorldController {
  /** movement intent from keys, -1..1 */ input = { x: 0, y: 0 };
  frozen = false;
  ready = false;
  version = 0;
  pos: [number, number] = [-1, -1];
  near: string | null = null;
  /** set by the UI: walk to this thing, then use it */ request: string | null = null;
  private listeners = new Set<() => void>();
  constructor(
    public view: WorldView,
    start: [number, number],
    public reduced: boolean,
    private readonly hooks: { onInteract: (t: Thing) => void; onRest?: (x: number, y: number) => void },
  ) {
    this.pos = start;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.version;
  private touch() {
    this.version++;
    for (const l of this.listeners) l();
  }
  setView(v: WorldView) {
    this.view = v;
    this.touch();
  }
  setNear(id: string | null) {
    if (id === this.near) return;
    this.near = id;
    this.touch();
  }
  setReady() {
    this.ready = true;
    this.touch();
  }
  thing(id: string | null): Thing | null {
    return id ? (this.view.things.find(t => t.id === id) ?? null) : null;
  }
  /** the player pressed the action button */
  act() {
    const t = this.thing(this.near);
    if (t && !this.frozen) this.hooks.onInteract(t);
  }
  use(t: Thing) {
    if (!this.frozen) this.hooks.onInteract(t);
  }
  /** the party came to a stop: a safe moment to remember where it stands */
  stopped(x: number, y: number) {
    this.pos = [x, y];
    this.hooks.onRest?.(x, y);
  }
}
