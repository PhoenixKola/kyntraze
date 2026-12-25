/** Transformations: one frame shared by all nine (the stage dims, the new contour ignites on the body, the form commits on one flash), and a bespoke gathering and break for each form. A form already revealed in this battle uses the short repeat. */
import { HEROES } from '../content';
import type { BattleScene } from './BattleScene';
import { revealOf } from './choreo';
import { REVEAL_SOUND } from './sound';
import type { Ctx, Pt } from './moves';
import type { HeroView } from './views';
import { formIdOf } from '../../presentation/forms/forms';

interface Stage {
  sc: BattleScene;
  h: HeroView;
  x: number;
  y: number;
  chest: Pt;
  tint: number;
  held: Phaser.GameObjects.Sprite[];
}
/** an effect that lives until the reveal ends */
function keep(
  s: Stage,
  key: string,
  x: number,
  y: number,
  from: number,
  to: number,
  ms: number,
  o: { depth?: number; a?: number; tint?: number; rot?: number; oy?: number; flat?: number; ease?: string } = {},
) {
  const im = s.sc.fx.img(key, x, y, { w: from, a: 0, depth: o.depth ?? 23, tint: o.tint, rot: o.rot, oy: o.oy });
  if (o.flat) im.scaleY *= o.flat;
  const k = to / from;
  s.held.push(im);
  void s.sc.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: o.a ?? 0.95 }, ms, o.ease ?? 'Back.easeOut');
  return im;
}
const later = (s: Stage, ms: number, fn: () => void) =>
  s.sc.time.delayedCall(s.sc.T(ms), () => {
    if (s.h.spr.active) fn();
  });
const column = (s: Stage, x: number, w: number, ms: number, depth: number, tint = s.tint) => {
  void s.sc.fx.pulse('tf/fx_column', x, s.y + 12, { w0: w * 0.6, w1: w * 1.25, ms, a: 0.9, tint, oy: 0.96, depth, ease: 'Sine.easeIn' });
};

interface Form {
  gather: (s: Stage) => void;
  burst: (s: Stage) => void /** how dark the stage goes */;
  dim: number;
  ms: number;
}
const FORMS: Record<string, Form[]> = {
  kai: [
    null as unknown as Form,
    {
      dim: 0.55,
      ms: 800, // Flarebound: pillars of solar flame close in a ring
      gather: s => {
        keep(s, 'kk/sigil', s.x, s.y + 6, 80, 340, 500, { depth: 21 });
        [-150, 130, -95, 85, -45, 40].forEach((dx, i) =>
          later(s, i * 100, () => {
            void s.sc.fx.pulse('kk/pillar', s.x + dx, s.y + (i % 2 ? 22 : -6), {
              w0: 40,
              w1: 105,
              ms: 520,
              a: 0.95,
              oy: 0.95,
              depth: i % 2 ? 27 : 23,
              ease: 'Sine.easeIn',
            });
            s.sc.screen.shake(90, 0.003);
          }),
        );
      },
      burst: s => {
        keep(s, 'kk/erupt', s.x + 4, s.y + 14, 200, 460, 380, { oy: 0.95, depth: 23 });
        column(s, s.x, 190, 700, 27, 0xffb050);
      },
    },
    {
      dim: 0.6,
      ms: 950, // Cometheart: comets fall into him and the dragon coils up behind
      gather: s => {
        [0, 1, 2].forEach(i =>
          later(s, i * 190, () => {
            void s.sc.fx
              .fly('ko/comet_orb', { x: s.x + 330 - i * 220, y: -60 }, s.chest, 330, { w: 110 - i * 12, rotate: false })
              .then(() => {
                void s.sc.fx.pulse('ko/comet_burst', s.chest.x, s.chest.y, { w0: 70, w1: 210, ms: 300 });
                s.sc.screen.shake(110, 0.005);
              });
          }),
        );
        later(s, 330, () => {
          const d = keep(s, 'ko/comet_dragon', s.x - 10, s.y - 120, 90, 420, 620, { depth: 22 });
          void s.sc.tw(d, { y: s.y - 175, angle: 8 }, 1300, 'Sine.easeInOut');
        });
      },
      burst: s => {
        keep(s, 'b32/ki_ring', s.x, s.y + 6, 200, 520, 420, { depth: 21 });
        void s.sc.fx.pulse('ko/comet_burst', s.chest.x, s.chest.y, { w0: 160, w1: 540, ms: 560, depth: 27 });
        column(s, s.x, 210, 760, 24, 0xffd060);
      },
    },
    {
      dim: 0.84,
      ms: 1100, // Stillfire Apex: the stage goes silent; silver cuts open one by one, then one ring
      gather: s => {
        keep(s, 'b32/ks_sigil', s.x, s.y + 6, 120, 330, 900, { depth: 21, ease: 'Sine.easeOut' });
        [-0.9, 0.5, -0.2, 1.2, -1.4].forEach((r, i) =>
          later(s, 190 + i * 150, () => {
            void s.sc.fx.pulse('b32/ks_cut', s.chest.x + (i % 2 ? 40 : -40), s.chest.y + (i - 2) * 20, {
              w0: 120,
              w1: 520,
              ms: 340,
              rot: r,
              depth: 27,
              ease: 'Cubic.easeOut',
            });
          }),
        );
        later(s, 760, () => s.sc.fx.motes(s.chest, s.tint, 30, 'in', 340));
      },
      burst: s => {
        void s.sc.fx.pulse('ko/still_burst', s.chest.x, s.chest.y, { w0: 150, w1: 520, ms: 640, depth: 23 });
        void s.sc.fx.pulse('tf/fx_cue_ring', s.chest.x, s.chest.y, {
          w0: 90,
          w1: 900,
          ms: 760,
          tint: s.tint,
          depth: 29,
          ease: 'Cubic.easeOut',
        });
        keep(s, 'b32/ks_shards', s.x, s.y - 90, 110, 300, 500, { depth: 23 });
      },
    },
  ],
  ren: [
    null as unknown as Form,
    {
      dim: 0.55,
      ms: 850, // Crimson Ascendant: the ground cracks under the pressure and shoves the field back
      gather: s => {
        keep(s, 'ren/rs_fissure', s.x, s.y + 8, 90, 380, 700, { depth: 21 });
        [0, 1, 2].forEach(i =>
          later(s, i * 230, () => {
            void s.sc.fx.pulse('tf/fx_shock', s.x, s.y + 6, {
              w0: 80,
              w1: 420 + i * 160,
              ms: 420,
              a: 0.85,
              tint: s.tint,
              depth: 22,
              flat: 0.28,
            });
            void s.sc.fx.pulse('tf/fx_dust', s.x, s.y + 14, { w0: 160, w1: 330, ms: 450, a: 0.65, oy: 0.92, depth: 27 });
            s.sc.screen.shake(150, 0.004 + i * 0.002);
          }),
        );
      },
      burst: s => {
        keep(s, 'fox/activation', s.x, s.y - 120, 140, 430, 420, { depth: 22 });
        void s.sc.fx.pulse('fox/nova_core', s.chest.x, s.chest.y, { w0: 140, w1: 470, ms: 520, depth: 27 });
        for (const f of s.sc.foes.values())
          if (!f.ko) void s.sc.tw(f.spr, { x: f.bx + 26 }, 110).then(() => s.sc.tw(f.spr, { x: f.bx }, 260));
      },
    },
    {
      dim: 0.68,
      ms: 1000, // Ashen Eclipse: embers spiral in, a black sun rises, the ember fox roars out of it
      gather: s => {
        keep(s, 'b33/af_core', s.x + 6, s.y - 140, 60, 340, 850, { depth: 21, ease: 'Sine.easeOut' });
        for (let i = 0; i < 8; i++)
          later(s, i * 85, () => {
            const a = i * 2.4,
              m = s.sc.fx.img('b33/af_cinders', s.chest.x + Math.cos(a) * 220, s.chest.y + Math.sin(a) * 130, {
                w: 110,
                a: 0,
                depth: i % 2 ? 27 : 23,
              });
            void s.sc.tw(m, { x: s.chest.x, y: s.chest.y, alpha: 0.9, angle: 140 }, 430, 'Cubic.easeIn').then(() => m.destroy());
          });
      },
      burst: s => {
        keep(s, 'b33/ef_head', s.x - 14, s.y - 180, 150, 430, 380, { depth: 22, a: 1 });
        keep(s, 'b33/af_erupt', s.x, s.y + 16, 180, 400, 360, { oy: 0.92, depth: 27 });
      },
    },
  ],
  sora: [
    null as unknown as Form,
    {
      dim: 0.55,
      ms: 850, // Azure Sovereign: crystal closes around her, then shatters outward
      gather: s => {
        keep(s, 'phx/mark_sigil', s.x, s.y + 6, 80, 320, 500, { depth: 21 });
        later(s, 220, () => keep(s, 'phx/prison_form', s.x + 4, s.y - 84, 330, 190, 480, { depth: 27, a: 0.9, ease: 'Cubic.easeIn' }));
        [-1, 1, -1, 1].forEach((d, i) =>
          later(s, i * 140, () => {
            void s.sc.fx.fly('sora/sm_needle', { x: s.chest.x + d * 300, y: s.chest.y - 120 + i * 60 }, s.chest, 260, { w: 120 });
          }),
        );
      },
      burst: s => {
        for (const o of s.held) if (o.texture.key.startsWith('phx/prison_form')) o.setAlpha(0);
        void s.sc.fx.pulse('phx/prison_shatter', s.chest.x, s.chest.y, { w0: 180, w1: 520, ms: 520, depth: 28 });
        keep(s, 'phx/activation', s.x, s.y - 120, 140, 420, 400, { depth: 22 });
        column(s, s.x, 180, 700, 24, 0x7ac8ff);
      },
    },
    {
      dim: 0.62,
      ms: 1000, // Eventide Seraph: feathers fall into a constellation and the phoenix unfurls
      gather: s => {
        keep(s, 'b34/sf_diagram', s.x, s.y - 160, 100, 430, 800, { depth: 21, a: 0.85, ease: 'Sine.easeOut' });
        for (let i = 0; i < 9; i++)
          later(s, i * 80, () => {
            void s.sc.fx.fly('b34/sf_feather', { x: s.chest.x + (i % 2 ? 1 : -1) * (70 + i * 22), y: -30 }, s.chest, 380, { w: 100 });
          });
      },
      burst: s => {
        const p = s.sc.fx.img('b34/ph_front', s.x + 4, s.y - 130, { w: 470, a: 0, depth: 22 }),
          k = p.scaleX;
        p.setScale(k * 0.12, k * 0.75);
        s.held.push(p);
        void s.sc.tw(p, { alpha: 1, scaleX: k, scaleY: k, y: s.y - 175 }, 520, 'Back.easeOut');
        keep(s, 'b34/sf_nova', s.x, s.y + 4, 160, 540, 460, { depth: 21 });
      },
    },
  ],
  astra: [
    null as unknown as Form,
    {
      dim: 0.6,
      ms: 900, // Astral Dominion: crescents fall into orbit around her and a ring of stars closes
      gather: s => {
        keep(s, 'ax/well_ring', s.x, s.y - 90, 100, 360, 700, { depth: 21 });
        [0, 1, 2, 3].forEach(i =>
          later(s, i * 140, () => {
            const a = i * 1.57 + 0.4;
            void s.sc.fx.fly('ax/orbit_blade', { x: s.chest.x + Math.cos(a) * 260, y: s.chest.y + Math.sin(a) * 140 - 60 }, s.chest, 300, {
              w: 80,
            });
          }),
        );
      },
      burst: s => {
        keep(s, 'ax/x_halo_burst', s.x, s.y - 100, 140, 420, 380, { depth: 22 });
        column(s, s.x, 170, 700, 24, 0x9fe0d8);
      },
    },
    {
      dim: 0.82,
      ms: 1100, // Singularity Empress: the world is drawn into a core above her and the throne opens
      gather: s => {
        keep(s, 'ax/well_core', s.x + 4, s.y - 170, 60, 330, 900, { depth: 22, a: 0.9 });
        keep(s, 'ax/x_shockwave', s.x, s.y + 6, 90, 420, 800, { depth: 21 });
        [-1, 1, -1, 1, 0].forEach((d, i) =>
          later(s, i * 120, () => {
            void s.sc.fx.fly('ax/shard', { x: s.chest.x + d * (180 + i * 30), y: -20 }, { x: s.x, y: s.y - 170 }, 360, { w: 70 });
          }),
        );
      },
      burst: s => {
        void s.sc.fx.pulse('ax/x_halo_burst', s.chest.x, s.chest.y, { w0: 180, w1: 560, ms: 620, depth: 23 });
        void s.sc.fx.pulse('ax/crush_ring', s.chest.x, s.chest.y, { w0: 120, w1: 520, ms: 520, depth: 28 });
        keep(s, 'ax/x_pillar', s.x, s.y + 12, 120, 240, 360, { oy: 0.95, depth: 27 });
      },
    },
  ],
  vex: [
    null as unknown as Form,
    {
      dim: 0.62,
      ms: 850, // Riftbound: a rift tears open behind him and he steps out of it changed
      gather: s => {
        const gate = keep(s, 'vg/r_portal', s.x - 6, s.y - 100, 190, 230, 520, { depth: 22 }),
          k = gate.scaleX;
        gate.scaleX = k * 0.04;
        void s.sc.tw(gate, { scaleX: k }, 600, 'Back.easeOut');
        [0, 1, 2, 3].forEach(i =>
          later(s, 150 + i * 150, () => {
            void s.sc.fx.pulse('b32/vv_tear', s.chest.x + (i % 2 ? 90 : -90), s.chest.y + (i - 1.5) * 40, {
              w0: 40,
              w1: 150,
              ms: 360,
              depth: 27,
            });
            s.sc.screen.shake(70, 0.003);
          }),
        );
        keep(s, 'vg/r_ground', s.x, s.y + 6, 90, 330, 600, { depth: 21 });
      },
      burst: s => {
        keep(s, 'vg/g1_activation', s.x, s.y - 110, 140, 400, 380, { depth: 22 });
        for (const r of [-0.6, 0.7])
          void s.sc.fx.pulse('vg/r_slash', s.chest.x, s.chest.y, { w0: 200, w1: 620, ms: 360, rot: r, depth: 28 });
      },
    },
    {
      dim: 0.86,
      ms: 1100, // Voidheart Exile: reflections of Vex converge from the dark into one
      gather: s => {
        keep(s, 'vg/v_ground', s.x, s.y + 6, 90, 360, 800, { depth: 21 });
        keep(s, 'vg/v_core', s.x + 6, s.y - 120, 60, 330, 900, { depth: 22, a: 0.9 });
        [
          [-250, 0],
          [240, 0],
          [-150, -70],
          [160, -60],
          [-340, 20],
          [330, 20],
        ].forEach(([dx, dy], i) =>
          later(s, i * 105, () => {
            const g = s.sc.fx.copyOf(s.h, s.x + dx, s.y + dy, 0xcab8ff, 0);
            g.setDepth(27).setFlipX(dx > 0);
            void s.sc
              .tw(g, { alpha: 0.7 }, 130)
              .then(() => s.sc.tw(g, { x: s.x, y: s.y, alpha: 0 }, 360, 'Cubic.easeIn'))
              .then(() => g.destroy());
          }),
        );
      },
      burst: s => {
        void s.sc.fx.pulse('vg/v_erupt', s.chest.x, s.chest.y, { w0: 180, w1: 520, ms: 620, depth: 23 });
        void s.sc.fx.pulse('vg/v_implode', s.chest.x, s.chest.y, { w0: 620, w1: 130, ms: 420, depth: 28 });
        keep(s, 'vg/v_reveal_flash', s.x, s.y - 100, 150, 380, 320, { depth: 22 });
      },
    },
  ],
};

export async function reveal(sc: BattleScene, c: Ctx, h: HeroView) {
  const enter = c.aux.find(e => e.t === 'form' && e.op === 'enter'),
    form = enter && enter.t === 'form' ? enter.form : h.form;
  const spec = FORMS[h.hero]?.[form],
    r = revealOf(h.hero, form),
    snd = REVEAL_SOUND[h.hero]?.[form],
    name = HEROES[h.hero].forms[form].name;
  if (!spec || !snd) {
    h.setForm(form);
    return;
  }
  const again = sc.screen.seenBefore(`form:${h.id}:${form}`),
    calm = sc.reducedEffects,
    x = h.x,
    y = h.y;
  const s: Stage = { sc, h, x, y, chest: { x: x + 6, y: y - 76 }, tint: r.tint, held: [] };
  const undim = sc.screen.dim(calm ? 0.3 : spec.dim, 320),
    unduck = sc.screen.duck(0.35);
  h.spotlight = true;
  try {
    void sc.screen.focus(x + 130, y - 110, calm ? 1.05 : again ? 1.18 : 1.34, again ? 300 : 520);
    sc.say(snd.charge);
    sc.screen.edgePreview(h, null);
    if (!calm) {
      if (again) sc.fx.motes(s.chest, s.tint, 16, 'in', 280);
      else {
        spec.gather(s);
        sc.fx.motes(s.chest, s.tint, 22, 'in', spec.ms);
      }
    }
    const hold = again ? 320 : calm ? 500 : spec.ms;
    await sc.wait(hold * 0.45);
    sc.screen.edgePreview(h, form);
    h.boost = 0.7;
    sc.screen.shake(hold * 0.5, 0.0025);
    await sc.wait(hold * 0.45);
    const painted = formIdOf(h.hero, form);
    if (painted) await sc.screen.painting(painted, !again, again ? 560 : 1250);
    // commit: the body changes, lit from inside in the form's colour
    sc.screen.edgePreview(h, null);
    h.setForm(form);
    sc.fx.formShell(h, r.tint);
    h.boost = 1.4;
    sc.say(snd.burst);
    sc.screen.camFlash(calm ? 0 : 240, (r.tint >> 16) & 255, (r.tint >> 8) & 255, r.tint & 255, s.chest);
    sc.screen.shake(520, 0.011);
    sc.screen.hitstop(again ? 60 : 130);
    if (!calm) spec.burst(s);
    else column(s, x, 150, 500, 24);
    for (let i = 0; i < (again ? 1 : 3); i++)
      later(s, i * 130, () => {
        void sc.fx.pulse('tf/fx_shock', x, y + 4, {
          w0: 90,
          w1: 620 + i * 160,
          ms: 620,
          a: 0.85 - i * 0.2,
          tint: r.tint,
          depth: 22,
          flat: 0.3,
        });
      });
    sc.fx.motes(s.chest, s.tint, again ? 12 : 30, 'out', 800);
    if (again)
      sc.screen.float(x + 6, y - 196, name.toUpperCase(), { color: `#${r.tint.toString(16).padStart(6, '0')}`, size: 34, ms: 1200 });
    if (h.has('Transform')) {
      later(s, 180, () => sc.say(snd.commit));
      await h.play('Transform', { fps: again ? 30 : 18 });
    } else sc.say(snd.commit);
    h.idle();
    h.boost = Math.max(h.boost, 0.9);
    await sc.wait(again ? 90 : 340);
  } finally {
    for (const o of s.held) sc.tweens.add({ targets: o, alpha: 0, duration: sc.T(420), onComplete: () => o.destroy() });
    sc.screen.edgePreview(h, null);
    if (h.form !== form) h.setForm(form);
    undim();
    unduck();
    h.spotlight = false;
  }
}
