import { bossFxKey } from '../bossAssets';
import { drawnByClassic } from '../realmWorld';
import { DANGER, teleBurst, teleCircle, teleCone, teleLane, teleLayers, type TeleLook } from '../teleDraw';
import type { Enemy, GameState } from '../../../sim/GameState';
import { BOSSES, SERAPH, WARDEN } from '../../../content/bosses';
import type { BossKind } from '../../../content/enemies';
import type { BossRenderer } from '../bossRenderer';

const SPIRAL_ARMS = SERAPH.spiral.arms;

const VOLLEY_LANE = 18;

/** Where an attack will land and what it leaves on the floor. */
export class BossWarnings {
  constructor(private readonly view: BossRenderer) {}

  /** Lines, lanes and rings that are not hazards: they follow the boss's own timeline (aim lock included) so the drawing is what will be fired. */
  drawAttackTele(state: GameState, e: Enemy, ai: NonNullable<Enemy['ai']>, feetY: number, k: BossKind, reduced: boolean) {
    if (e.mode !== 'windup') return;
    this.view.teles++;
    const aim = Math.atan2(e.aimY, e.aimX),
      atk = ai.atk,
      T = teleLayers(this.view.scene),
      ws = BOSSES[k as 'warden' | 'seraph'].windupScale[ai.phase - 1];
    const look = (total: number, locked: boolean): TeleLook => ({
      c: DANGER,
      prog: 1 - e.modeT / total,
      fired: false,
      flash: 0,
      clock: state.time,
      left: locked ? e.modeT : undefined,
      alpha: locked ? 1 : 0.55,
      reduced,
    });
    if (k === 'warden' && atk === 'rush') {
      const tot = (ai.step === 0 ? WARDEN.rush.windup : WARDEN.rush.second) * ws,
        locked = e.modeT <= tot * (1 - WARDEN.rush.trackFraction);
      teleLane(T, e.x, feetY, aim, WARDEN.rush.speed * WARDEN.rush.strike + e.radius, WARDEN.rush.laneWidth, {
        ...look(tot, locked),
        tip: true,
      });
    } else if (k === 'seraph' && (atk === 'volley' || atk === 'blink_volley')) {
      const n = atk === 'blink_volley' ? SERAPH.blink.count : SERAPH.volley.count[ai.phase - 1],
        off = ai.step === 1 ? SERAPH.volley.spread / 2 : 0,
        tot = atk === 'blink_volley' ? SERAPH.blink.volleyWindup : SERAPH.volley.windup * ws;
      const L = look(tot, ai.step === 1 || atk === 'blink_volley' || e.modeT <= tot * (1 - SERAPH.volley.trackFraction));
      for (let i = 0; i < n; i++)
        teleLane(T, e.x, e.y - 10, aim + (i - (n - 1) / 2) * SERAPH.volley.spread + off, 430, VOLLEY_LANE, {
          ...L,
          alpha: L.alpha! * 0.85,
          thin: true,
          tip: true,
        });
    } else if (k === 'seraph' && atk === 'ring') {
      teleBurst(
        T,
        e.x,
        feetY,
        150,
        [ai.gap + 0.7, ai.gap - 0.7, ai.gap + Math.PI],
        SERAPH.ring.gapHalf,
        look(ai.step === 0 ? SERAPH.ring.windup * ws : SERAPH.ring.second, true),
      );
    } else if (k === 'seraph' && atk === 'spiral') {
      const L = look(SERAPH.spiral.windup * ws, true);
      teleBurst(T, e.x, feetY, 130, [], 0, L);
      for (let a = 0; a < SPIRAL_ARMS; a++)
        teleLane(T, e.x, e.y - 10, ai.gap + a * ((Math.PI * 2) / SPIRAL_ARMS), 260, VOLLEY_LANE, {
          ...L,
          alpha: 0.8,
          thin: true,
          tip: true,
        });
    }
  }

  /** Every pending boss hazard: circle = ring that fills to its edge exactly when it fires; cone = sector filling from the apex; sigil = marker. Edge of the drawing == edge of the hit test (R, plus Kai's foot disc). */
  drawHazards(state: GameState, reduced: boolean) {
    const T = teleLayers(this.view.scene);
    for (const h of state.hazards) {
      if (h.fired || h.owner === 0 || !drawnByClassic(state, h)) continue; // owner 0: the arena's own hazards, drawn by ArenaHazardView; B22 hazards (lanes, realm arenas, new bosses) are drawn by the B22 overlay
      this.view.teles++;
      const prog = Math.max(0, Math.min(1, 1 - h.delay / h.total)),
        L: TeleLook = { c: DANGER, prog, fired: false, flash: 0, clock: state.time, left: h.delay, reduced };
      if (h.shape === 'circle') teleCircle(T, h.x, h.y, h.r, L);
      else if (h.shape === 'cone') teleCone(T, h.x, h.y, h.ang, h.arc, h.r, L);
      else {
        const w = this.view.texW(bossFxKey('blink-sigil'));
        this.view
          .img(bossFxKey('blink-sigil'))
          .setPosition(Math.round(h.x), Math.round(h.y))
          .setScale(((h.r * 2) / w) * (1.7 - 0.7 * prog))
          .setAlpha(0.35 + 0.5 * prog);
      }
    }
  }
}
