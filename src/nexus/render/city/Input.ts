import type { Pt } from '../../world/nav';
import type { Intent } from '../../world/sim';
import type { CityRuntime } from '../runtime';

const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

/** Keys, pad and clicks of the walk through the Nexus. */
export class CityInput {
  constructor(private readonly city: CityRuntime) {}

  keys = new Set<string>();
  private pad: Pt = [0, 0];
  private padSprint = false;
  kd = (e: KeyboardEvent) => {
    if (this.city.frozen || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName) && (e.key === ' ' || e.key === 'Enter')) return;
    if (MOVE_KEYS.has(e.code)) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };
  ku = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  blur = () => {
    this.keys.clear();
    this.pad = [0, 0];
    this.padSprint = false;
  };
  setPad(x: number, y: number, sprint: boolean) {
    this.pad = [x, y];
    this.padSprint = sprint;
  }
  intent(): Intent {
    const k = this.keys;
    let x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0),
      y = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    if (!x && !y) {
      x = this.pad[0];
      y = this.pad[1];
    }
    return { x, y, sprint: k.has('ShiftLeft') || k.has('ShiftRight') || this.padSprint };
  }
}
