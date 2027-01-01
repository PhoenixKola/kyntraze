/** Input devices. Each device turns raw keys / mouse / pad into the sport's normalized Input (move, aim, held buttons, edge presses). Press edges accumulate until the sim consumes them, so a quick tap is never lost between ticks. */
import { isTouch } from '../../ui/touch';
import { AIM_RANGE, HELD, PRESS, type Input } from '../core/types';
import type { TouchPad } from './touch';

export type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'strike'
  | 'pass'
  | 'boost'
  | 'dash'
  | 'slide'
  | 'flick'
  | 'magnet'
  | 'abilityA'
  | 'abilityB'
  | 'signature'
  | 'form'
  | 'ping'
  | 'pause'
  | 'skip';
export type Bindings = Record<Action, string[]>;
export const DEFAULT_BINDINGS: Bindings = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  strike: ['Mouse0', 'KeyJ'],
  pass: ['KeyC', 'KeyK'],
  boost: ['ShiftLeft', 'ShiftRight'],
  dash: ['Space'],
  slide: ['Mouse2', 'KeyZ'],
  flick: ['KeyV'],
  magnet: ['KeyX'],
  abilityA: ['KeyQ'],
  abilityB: ['KeyE'],
  signature: ['KeyR'],
  form: ['KeyF'],
  ping: ['KeyG'],
  pause: ['Escape', 'KeyP'],
  skip: ['Enter'],
};
/** Shared-keyboard split for local 2P: P1 keeps WASD + mouse, P2 gets the arrow cluster and numpad-free keys. */
export const SPLIT_P1: Bindings = {
  ...DEFAULT_BINDINGS,
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  strike: ['Mouse0', 'KeyF'],
  pass: ['KeyC'],
  boost: ['ShiftLeft'],
  dash: ['Space'],
  slide: ['Mouse2', 'KeyZ'],
  flick: ['KeyV'],
  magnet: ['KeyX'],
  abilityA: ['KeyQ'],
  abilityB: ['KeyE'],
  signature: ['KeyR'],
  form: ['KeyT'],
  ping: ['KeyG'],
  skip: ['Enter'],
};
export const SPLIT_P2: Bindings = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  strike: ['Period'],
  pass: ['Comma'],
  boost: ['ShiftRight'],
  dash: ['Slash'],
  slide: ['KeyO'],
  flick: ['KeyN'],
  magnet: ['KeyJ'],
  abilityA: ['KeyK'],
  abilityB: ['KeyL'],
  signature: ['Semicolon'],
  form: ['Quote'],
  ping: ['KeyM'],
  pause: [],
  skip: [],
};
export const ACTION_LABEL: Record<Action, string> = {
  up: 'Move up',
  down: 'Move down',
  left: 'Move left',
  right: 'Move right',
  strike: 'Strike, hold to charge',
  pass: 'Pass',
  boost: 'Boost',
  dash: 'Dash, hold to fly',
  slide: 'Slide or dive',
  flick: 'Lift the core',
  magnet: 'Magnet and block (hold)',
  abilityA: 'Ability 1',
  abilityB: 'Ability 2',
  signature: 'Signature',
  form: 'Awaken',
  ping: 'Call to teammates',
  pause: 'Pause',
  skip: 'Skip replay',
};
export const keyLabel = (code: string) =>
  code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace('Mouse0', 'Left click')
    .replace('Mouse2', 'Right click')
    .replace('Arrow', `${'↑↓←→'.slice(0, 0)}`)
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'Shift')
    .replace('Space', 'Space')
    .replace('Escape', 'Esc')
    .replace('Semicolon', ';')
    .replace('Quote', "'");

/** what to press for the two abilities, the signature, the awakening, the team call, the lift, the magnet, the slide and the dash */
export type DockKeys = readonly [string, string, string, string, string, string, string, string, string];
export interface Device {
  id: string;
  kind: 'kbm' | 'pad';
  read(aimFrom: { x: number; y: number } | null, toWorld: (cx: number, cy: number) => { x: number; y: number }): Input;
  dispose(): void;
  connected(): boolean;
  keys(): DockKeys;
}

export class KeyboardMouse implements Device {
  id = 'kbm';
  kind = 'kbm' as const;
  private down = new Set<string>();
  private press = 0;
  private mouse: { cx: number; cy: number; moved: boolean } = { cx: 0, cy: 0, moved: false };
  constructor(
    private target: HTMLElement,
    private bind: () => Bindings,
    private onPause: () => void,
    private thumbs: TouchPad | null = null,
  ) {
    thumbs?.reset();
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
    target.addEventListener('mousedown', this.md);
    window.addEventListener('mouseup', this.mu);
    window.addEventListener('mousemove', this.mm);
    target.addEventListener('contextmenu', this.cm);
  }
  connected() {
    return true;
  }
  keys(): DockKeys {
    const b = this.bind();
    return [
      keyLabel(b.abilityA[0]),
      keyLabel(b.abilityB[0]),
      keyLabel(b.signature[0]),
      keyLabel(b.form[0]),
      keyLabel(b.ping[0]),
      keyLabel(b.flick[0]),
      keyLabel(b.magnet[0]),
      keyLabel(b.slide[0]),
      keyLabel(b.dash[0]),
    ];
  }
  private act(code: string, fn: (a: Action) => void) {
    const b = this.bind();
    for (const a of Object.keys(b) as Action[]) if (b[a].includes(code)) fn(a);
  }
  private bit(a: Action, up: boolean) {
    switch (a) {
      case 'strike':
        return up ? PRESS.STRIKE_UP : PRESS.STRIKE;
      case 'pass':
        return up ? 0 : PRESS.PASS;
      case 'dash':
        return up ? 0 : PRESS.DASH;
      case 'slide':
        return up ? 0 : PRESS.SLIDE;
      case 'flick':
        return up ? 0 : PRESS.FLICK;
      case 'abilityA':
        return up ? 0 : PRESS.A;
      case 'abilityB':
        return up ? 0 : PRESS.B;
      case 'signature':
        return up ? 0 : PRESS.SIG;
      case 'form':
        return up ? 0 : PRESS.FORM;
      case 'ping':
        return up ? 0 : PRESS.PING;
      case 'skip':
        return up ? 0 : PRESS.SKIP;
      default:
        return 0;
    }
  }
  private kd = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!this.target.isConnected) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    this.down.add(e.code);
    let used = false;
    this.act(e.code, a => {
      used = true;
      this.press |= this.bit(a, false);
      if (a === 'pause') this.onPause();
    });
    if (used && (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab')) e.preventDefault();
  };
  private ku = (e: KeyboardEvent) => {
    this.down.delete(e.code);
    this.act(e.code, a => {
      this.press |= this.bit(a, true);
    });
  };
  private md = (e: MouseEvent) => {
    if (isTouch() || e.button === 1 || !(e.target instanceof HTMLCanvasElement)) return;
    const code = `Mouse${e.button}`;
    this.down.add(code);
    this.mouse.cx = e.clientX;
    this.mouse.cy = e.clientY;
    this.mouse.moved = true;
    this.act(code, a => {
      this.press |= this.bit(a, false);
    });
    e.preventDefault();
  };
  private mu = (e: MouseEvent) => {
    const code = `Mouse${e.button}`;
    if (!this.down.delete(code)) return;
    this.act(code, a => {
      this.press |= this.bit(a, true);
    });
  };
  private mm = (e: MouseEvent) => {
    if (isTouch()) return;
    this.mouse.cx = e.clientX;
    this.mouse.cy = e.clientY;
    this.mouse.moved = true;
  };
  private cm = (e: Event) => {
    if (e.target instanceof HTMLCanvasElement) e.preventDefault();
  };
  private blur = () => {
    const had = this.held('strike');
    this.down.clear();
    if (had) this.press |= PRESS.STRIKE_UP;
  };
  private held(a: Action) {
    return this.bind()[a].some(c => this.down.has(c));
  }
  read(aimFrom: { x: number; y: number } | null, toWorld: (cx: number, cy: number) => { x: number; y: number }): Input {
    let mx = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0),
      my = (this.held('down') ? 1 : 0) - (this.held('up') ? 1 : 0);
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    let ax = 0,
      ay = 0;
    if (this.mouse.moved && aimFrom && !isTouch()) {
      const w = toWorld(this.mouse.cx, this.mouse.cy),
        dx = w.x - aimFrom.x,
        dy = w.y - aimFrom.y,
        d = Math.hypot(dx, dy);
      if (d > 12) {
        const m = Math.min(1, Math.max(0.04, d / AIM_RANGE));
        ax = (dx / d) * m;
        ay = (dy / d) * m;
      }
    }
    const press = this.press;
    this.press = 0;
    const held =
      (this.held('strike') ? HELD.STRIKE : 0) |
      (this.held('boost') ? HELD.BOOST : 0) |
      (this.held('magnet') ? HELD.MAGNET : 0) |
      (this.held('dash') ? HELD.FLY : 0);
    if (this.thumbs) {
      const t = this.thumbs.read();
      if (!mx && !my) [mx, my] = [t.mx, t.my];
      if (t.ax || t.ay) [ax, ay] = [t.ax, t.ay];
      return { mx, my, ax, ay, held: held | t.held, press: press | t.press };
    }
    return { mx, my, ax, ay, held, press };
  }
  /** Mouse is used for aim only once it has moved over the pitch, so keyboard-only play falls back to move/facing aim. */
  dispose() {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
    this.target.removeEventListener('mousedown', this.md);
    window.removeEventListener('mouseup', this.mu);
    window.removeEventListener('mousemove', this.mm);
    this.target.removeEventListener('contextmenu', this.cm);
  }
}

/** Standard-mapping gamepad: left stick move, right stick aim, X strike, B pass, RT boost, A dash (hold: fly), LT slide, LB/RB abilities, Y signature, D-pad up awaken, Start pause. */
export class Pad implements Device {
  id: string;
  kind = 'pad' as const;
  private prev: boolean[] = [];
  private press = 0;
  private lost = false;
  constructor(
    private index: number,
    private onPause: () => void,
    private onLost: () => void,
  ) {
    this.id = `pad${index}`;
  }
  private pad() {
    return (navigator.getGamepads?.() ?? [])[this.index] ?? null;
  }
  connected() {
    return !!this.pad()?.connected;
  }
  keys(): DockKeys {
    return ['LB', 'RB', 'Y', '↑', '→', 'R3', 'L3', 'LT', 'A'];
  }
  read(): Input {
    const g = this.pad();
    if (!g) {
      if (!this.lost) {
        this.lost = true;
        this.onLost();
      }
      return { mx: 0, my: 0, ax: 0, ay: 0, held: 0, press: 0 };
    }
    this.lost = false;
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82),
      b = (i: number) => !!g.buttons[i]?.pressed;
    let mx = dz(g.axes[0] ?? 0),
      my = dz(g.axes[1] ?? 0);
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    const rx = g.axes[2] ?? 0,
      ry = g.axes[3] ?? 0;
    let ax = 0,
      ay = 0;
    if (Math.hypot(rx, ry) > 0.35) {
      const d = Math.hypot(rx, ry);
      ax = rx / d;
      ay = ry / d;
    }
    const edge = (i: number, bit: number) => {
      const now = b(i);
      if (now && !this.prev[i]) this.press |= bit;
      this.prev[i] = now;
      return now;
    };
    const strike = (() => {
      const now = b(2);
      if (now && !this.prev[2]) this.press |= PRESS.STRIKE;
      if (!now && this.prev[2]) this.press |= PRESS.STRIKE_UP;
      this.prev[2] = now;
      return now;
    })();
    edge(1, PRESS.PASS);
    edge(0, PRESS.DASH);
    edge(11, PRESS.FLICK);
    edge(4, PRESS.A);
    edge(5, PRESS.B);
    edge(3, PRESS.SIG);
    edge(6, PRESS.SLIDE);
    edge(12, PRESS.FORM);
    edge(15, PRESS.PING);
    edge(8, PRESS.SKIP);
    if (b(9) && !this.prev[9]) this.onPause();
    this.prev[9] = b(9);
    const press = this.press;
    this.press = 0;
    return {
      mx,
      my,
      ax,
      ay,
      held: (strike ? HELD.STRIKE : 0) | (b(7) ? HELD.BOOST : 0) | (b(10) ? HELD.MAGNET : 0) | (b(0) ? HELD.FLY : 0),
      press,
    };
  }
  dispose() {
    /* nothing to detach: polled */
  }
}
export const padsConnected = () => [...(navigator.getGamepads?.() ?? [])].filter((g): g is Gamepad => !!g && g.connected).map(g => g.index);
