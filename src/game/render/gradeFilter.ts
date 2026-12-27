/** Rush world feel: a single camera filter pass for the shockwave ripples and the screen grade planned in presentation/rush/screenGrade.ts.
 *  The pass is switched off entirely while the grade is neutral and no ripple is live, so a calm screen costs nothing. WebGL only. */
import Phaser from 'phaser';
import {
  NEUTRAL,
  RIPPLE_CAP,
  addRipple,
  easeGrade,
  planGrade,
  rippleAt,
  tickRipples,
  type Grade,
  type GradeIn,
  type Ripple,
  type RippleKind,
} from '../../presentation/rush/screenGrade';

const FRAG = [
  '#pragma phaserTemplate(shaderName)',
  '#pragma phaserTemplate(fragmentDefine)',
  'precision mediump float;',
  'uniform sampler2D uMainSampler;',
  'varying vec2 outTexCoord;',
  'uniform vec2 resolution;',
  'uniform vec4 rings[4]; uniform vec4 ringW;',
  'uniform float sat; uniform float edgeSat; uniform vec3 tint; uniform float tintK; uniform float vig; uniform vec3 vigC; uniform float bright;',
  '#pragma phaserTemplate(fragmentHeader)',
  'void main () {',
  '  vec2 px = outTexCoord * resolution; vec2 off = vec2(0.0); float ch = 0.0; vec2 cdir = vec2(0.0);',
  '  for (int i = 0; i < 4; i++) {',
  '    vec4 R = rings[i]; float w = i == 0 ? ringW.x : i == 1 ? ringW.y : i == 2 ? ringW.z : ringW.w;',
  '    if (R.w > 0.01) { vec2 d = px - R.xy; float l = max(0.001, length(d)); float x = (l - R.z) / w; float f = x * exp(-x * x * 1.6);',
  '      off += d / l * R.w * f; ch += abs(f) * R.w * 0.18; cdir += d / l * abs(f); }',
  '  }',
  '  vec2 uv = outTexCoord - off / resolution;',
  '  vec4 col = boundedSampler(uMainSampler, uv);',
  '  if (ch > 0.05) { vec2 cd = normalize(cdir + vec2(0.0001)) * ch / resolution; col.r = boundedSampler(uMainSampler, uv + cd).r; col.b = boundedSampler(uMainSampler, uv - cd).b; }',
  '  vec2 q = outTexCoord - 0.5; q.x *= resolution.x / resolution.y; float v = smoothstep(0.32, 0.92, length(q));',
  '  float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));',
  '  vec3 c = mix(vec3(lum), col.rgb, mix(sat, edgeSat, v));',
  '  c = mix(c, tint * (lum * 1.3 + 0.04), tintK);',
  '  c = mix(c, vigC * col.a, v * vig);',
  '  gl_FragColor = vec4(c * bright, col.a);',
  '}',
].join('\n');

class GradeController extends (
  Phaser as unknown as { Filters: { Controller: new (camera: unknown, node: string) => Record<string, unknown> } }
).Filters.Controller {
  rings = new Float32Array(16);
  ringW = [1, 1, 1, 1];
  g: Grade = NEUTRAL;
  constructor(camera: unknown) {
    super(camera, 'FilterGrade');
  }
}
const registered = new WeakSet<Phaser.Game>();
function registerGradeFilter(game: Phaser.Game): boolean {
  if (registered.has(game)) return true;
  const r = game.renderer as unknown as { renderNodes?: { addNodeConstructor: (n: string, c: unknown) => void } };
  if (!r.renderNodes) return false;
  const P = Phaser as unknown as {
    Class: new (d: Record<string, unknown>) => unknown;
    Renderer: { WebGL: { RenderNodes: { BaseFilterShader: new (...a: unknown[]) => unknown } } };
  };
  const Base = P.Renderer.WebGL.RenderNodes.BaseFilterShader as unknown as { call: (...a: unknown[]) => void };
  const Node = new P.Class({
    Extends: Base,
    initialize: function FilterGrade(this: unknown, manager: unknown) {
      Base.call(this, 'FilterGrade', manager, null, FRAG);
    },
    setupUniforms: function (
      this: { programManager: { setUniform: (n: string, v: unknown) => void } },
      c: GradeController,
      dc: { width: number; height: number },
    ) {
      const pm = this.programManager,
        g = c.g;
      pm.setUniform('resolution', [dc.width, dc.height]);
      pm.setUniform('rings[0]', c.rings);
      pm.setUniform('ringW', c.ringW);
      pm.setUniform('sat', g.sat);
      pm.setUniform('edgeSat', g.edgeSat);
      pm.setUniform('tint', g.tint);
      pm.setUniform('tintK', g.tintK);
      pm.setUniform('vig', g.vig);
      pm.setUniform('vigC', g.vigC);
      pm.setUniform('bright', g.bright);
    },
  });
  r.renderNodes.addNodeConstructor('FilterGrade', Node);
  registered.add(game);
  return true;
}

const isNeutral = (g: Grade) =>
  Math.abs(g.sat - 1) < 0.004 && Math.abs(g.edgeSat - 1) < 0.004 && g.tintK < 0.003 && g.vig < 0.004 && Math.abs(g.bright - 1) < 0.004;

/** Owns the camera's grade pass: call `ripple` from game events and `update` once per frame. */
export class ScreenGrade {
  private ctl: GradeController | null = null;
  private list: { add: (c: unknown) => void; remove: (c: unknown, force?: boolean) => void } | null = null;
  private cur: Grade = { ...NEUTRAL };
  /** the player's effect strength, 0..1 */ strength = 1;
  readonly ripples: Ripple[] = [];
  private t = 0;
  constructor(
    private readonly cam: Phaser.Cameras.Scene2D.Camera,
    game: Phaser.Game,
  ) {
    if (game.renderer.type !== Phaser.WEBGL || !registerGradeFilter(game)) return;
    const fl = (cam as unknown as { filters?: { external: { add: (c: unknown) => void; remove: (c: unknown, force?: boolean) => void } } })
      .filters;
    if (!fl) return;
    this.ctl = new GradeController(cam);
    this.list = fl.external;
    fl.external.add(this.ctl);
    this.ctl.active = false;
  }
  ripple(kind: RippleKind, x: number, y: number, reduced: boolean) {
    addRipple(this.ripples, kind, x, y, reduced);
  }
  /** QA: the live grade and ripple count. */
  debug() {
    return { grade: this.cur, ripples: this.ripples.length, active: !!this.ctl?.active };
  }
  update(i: Omit<GradeIn, 't'>, dt: number) {
    this.t += dt;
    tickRipples(this.ripples, dt);
    this.cur = easeGrade(this.cur, planGrade({ ...i, t: this.t }), dt, i.dead ? 2.5 : 5);
    const c = this.ctl;
    if (!c) return;
    const wv = this.cam.worldView,
      z = this.cam.zoom,
      sx = this.cam.width / Math.max(1, wv.width),
      sy = this.cam.height / Math.max(1, wv.height);
    c.rings.fill(0);
    for (let k = 0; k < RIPPLE_CAP && k < this.ripples.length; k++) {
      const r = this.ripples[k],
        a = rippleAt(r),
        o = k * 4;
      // filter space is screen pixels with y up (framebuffer)
      c.rings[o] = (r.x - wv.x) * sx;
      c.rings[o + 1] = this.cam.height - (r.y - wv.y) * sy;
      c.rings[o + 2] = a.rad * z;
      c.rings[o + 3] = a.amp * z * this.strength;
      c.ringW[k] = r.width * z;
    }
    c.g = this.cur;
    c.active = this.ripples.length > 0 || !isNeutral(this.cur);
  }
  destroy() {
    if (this.ctl) this.list?.remove(this.ctl, true);
    this.ctl = null;
    this.list = null;
    this.ripples.length = 0;
  }
}
