import type { GameState } from '../../../sim/GameState';
import { CONTOUR, EDGE_STATES, SKIN, edgePalette, formKey, type SkinMaterial } from '../contourFilter';
import { AuraTracker } from '../auraState';
import type { EntityRenderer } from '../EntityRenderer';

/** The aura and the lit edge around the hero. */
export class HeroRim {
  constructor(private readonly view: EntityRenderer) {}

  private contourT = 0;
  private readonly auraTrack = new AuraTracker();
  /** Activity sample (idle, run, dash, charge, release, settle) over sim state; it drives the contour's edge breathing. */
  updateAura(state: GameState, dt: number) {
    const p = state.player;
    this.auraSample = {
      smp: this.auraTrack.update(state, state.phase === 'running' ? dt : 0, Math.hypot(p.vx, p.vy) / Math.max(1, p.speed)),
    };
  }
  private auraSample: { smp: ReturnType<AuraTracker['update']> } = {
    smp: { phase: 'idle', k: 0.55, leanX: 0, leanY: 0, lean: 0, gather: 0, pulse: 0 },
  };
  /** B20: the transformation "stroke": a coloured outline hugging the body (Photoshop-style), part of the sprite instead of a floating aura. */
  updateStroke(state: GameState, dt: number, reduced: boolean) {
    const f = state.player.form,
      h = state.hero;
    const key = formKey(h, f);
    const surge = h === 'kai' && f === 0 && (state.hx.kk?.surge ?? 0) > 0;
    const pal = key ? edgePalette(key) : surge ? CONTOUR.surge : null,
      on = !!pal && !state.cinema && state.phase !== 'dead';
    // the edge follows what the fighter is really doing (AuraTracker over sim state): idle breathing, run, dash, charge gather, release wave, settle. Intensity is eased, never stepped, so it cannot strobe.
    const st = EDGE_STATES[this.auraSample.smp.phase],
      calm = reduced ? 0.6 : 1,
      run = state.phase === 'running' ? dt : 0;
    const target = on ? (surge ? 0.7 : 1) * st.power * calm : 0;
    this.edgePower += (target - this.edgePower) * Math.min(1, run * 9 + (on ? 0 : 1));
    this.edgeFlow += ((reduced ? 0.7 : st.flowMul) - this.edgeFlow) * Math.min(1, run * 6);
    this.contourT += run * this.edgeFlow;
    const split = this.view.legs.visible;
    const inc = this.view.combatFx.inc,
      skin = h === 'kai' && f === 3 ? inc.skin : 0; // C6: the Apex edge becomes the incarnation's one material while it owns the look
    // the other heroes' forms wear their own second skin: when a form takes hold (after its reveal) the material spreads from the chest with a short swell, and fades when the form ends
    const mat = h !== 'kai' && key ? SKIN[key] : undefined;
    if (key !== this.skinKey) {
      this.skinKey = key;
      this.skinT = 0;
    }
    if (mat) this.skinMat = mat;
    if (mat && on) this.skinT += run;
    const grow = Math.min(1, this.skinT / 0.85),
      swell = reduced ? 0 : Math.sin(Math.PI * Math.min(1, this.skinT / 1.2));
    const want = mat && on ? mat.k * (reduced ? 0.3 : 0.5) * (1 + 1.4 * swell) : 0; // strong while it takes hold, then thin enough that the painted body reads against its pieces
    this.heroSkin += (want - this.heroSkin) * Math.min(1, run * (want > this.heroSkin ? 12 : 3) + (mat || this.heroSkin > 0.01 ? 0 : 1));
    const m = this.skinMat,
      rev = mat ? grow * grow * (3 - 2 * grow) : 1;
    for (const c of this.view.contour) {
      if (skin > 0 || !m) {
        c.skin = skin;
        c.reveal = inc.reveal;
        c.veil2 = c.veil = [0.16, 0.22, 0.52];
        c.seam = [0.86, 0.9, 1];
        c.pat = [0.55 / 7, 1 / 7, 0.12, 0.045];
        c.pfx = [0, 0, 0, 12.5];
        c.body = 0.08;
        c.lineK = 0.35;
        continue;
      }
      c.skin = this.heroSkin;
      c.reveal = rev;
      c.veil = m.veil;
      c.veil2 = m.veil2;
      c.seam = m.seam;
      c.pat = m.pat;
      c.pfx = reduced ? [m.pfx[0], 0, m.pfx[2], m.pfx[3]] : m.pfx;
      c.body = m.body;
      c.lineK = m.lk;
    }
    for (const c of this.view.contour) {
      c.time = this.contourT;
      c.power = this.edgePower;
      if (pal) c.pal = skin > 0.3 ? CONTOUR.stillInc : pal;
      const kf = h === 'kai' ? (f === 2 ? [1.6, 1.7] : f === 3 ? [0.6, 1.0] : [1, 1]) : [1, 1];
      c.jagAdd = reduced ? 0 : st.jagAdd * kf[0];
      c.sparkAdd = reduced ? 0 : st.sparkAdd * kf[1];
      c.active = on || this.edgePower > 0.02;
    }
    for (const c of this.view.rim) c.outerStrength = on || split ? 0 : 1.6; // the thin pale readability rim is for untransformed runners only
  }
  private edgePower = 0;
  private edgeFlow = 1;
  private skinKey: string | null = null;
  private skinT = 0;
  private heroSkin = 0;
  private skinMat: SkinMaterial | null = null;
}
