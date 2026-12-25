/** B22 contour energy: a custom Phaser 4 filter that traces the CURRENT rendered silhouette with a crisp, flowing multi-tone edge (dark outer line, saturated body colour, travelling hot highlights and short attached sparks). One shader, per-form palettes; no trails, no floating pieces. */
import Phaser from 'phaser';

const FRAG = [
  '#pragma phaserTemplate(shaderName)',
  '#pragma phaserTemplate(fragmentDefine)',
  'precision mediump float;',
  'uniform sampler2D uMainSampler;',
  'varying vec2 outTexCoord;',
  'uniform vec2 resolution; uniform float time; uniform float flow; uniform float power; uniform float jag; uniform float sparks;',
  'uniform vec3 c1; uniform vec3 c2; uniform vec3 c3;',
  'uniform float skin; uniform float reveal; uniform vec3 veil; uniform vec3 seam;',
  'uniform vec3 veil2; uniform vec4 pat; uniform vec4 pfx; uniform vec2 ctr; uniform float body; uniform float lineK;',
  '#pragma phaserTemplate(fragmentHeader)',
  'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'float aa(vec2 o) { return boundedSampler(uMainSampler, outTexCoord + o / resolution).a; }',
  'float ring(float r) { float m = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; m = max(m, aa(vec2(cos(a), sin(a)) * r)); } return m; }',
  'float ring12(float r) { float m = 0.0; for (int i = 0; i < 12; i++) { float a = float(i) * 0.523599 + 0.26; m = max(m, aa(vec2(cos(a), sin(a)) * r)); } return m; }',
  'void main () {',
  '  vec4 col = boundedSampler(uMainSampler, outTexCoord);',
  '  float n1 = max(ring(1.0), ring(2.0)), n2 = max(ring(3.0), ring(4.0)), n3 = max(ring(5.0), ring(6.5));',
  '  vec2 px = outTexCoord * resolution;',
  '  float u = px.y * 0.045 + px.x * 0.02;',
  '  float w1 = 0.5 + 0.5 * sin(u * 6.2831 - time * flow);',
  '  float w2 = 0.5 + 0.5 * sin(u * (17.0 + jag * 14.0) + time * flow * 1.7 + 2.0 * sin(time * 0.7));',
  '  float hot = smoothstep(0.72, 0.98, w1 * w2 * 1.35 + 0.1 * jag * hash(floor(px / 3.0) + floor(time * 14.0)));',
  '  float inner = (col.a > 0.5 && min(min(aa(vec2(2.0, 0.0)), aa(vec2(-2.0, 0.0))), min(aa(vec2(0.0, 2.0)), aa(vec2(0.0, -2.0)))) < 0.5) ? 1.0 : 0.0;',
  '  vec3 base = mix(c2, c3, hot);',
  '  vec4 outc = col;',
  '  if (col.a < 0.5) {',
  '    if (n1 > 0.5) { vec3 e = mix(c1, base, 0.45 + 0.55 * w1); e = mix(e, c3, hot * 0.8); outc = vec4(e * power, power); }',
  '    else if (n2 > 0.5) { vec3 e = mix(c1, c2, w1) * (0.7 + 0.5 * hot); outc = vec4(e * 0.85 * power, 0.85 * power); }',
  '    else if (n3 > 0.5) { float h = hash(floor(px / 3.0) + floor(time * 9.0)); float on = step(1.0 - 0.09 * sparks, h) * step(0.5, w2); float glow = 0.3 * (0.5 + 0.5 * w1); vec3 e = mix(c1 * glow, c3, on); float al = max(glow * 0.6, on * 0.95) * power; outc = vec4(e * power * max(on, 0.6), al); }',
  '  } else if (inner > 0.5) { outc = vec4(mix(col.rgb, base, 0.55 * power) * col.a, col.a); }',
  // Target C6 skin: a translucent second skin hugging the live silhouette (ink veil out to ~12 px, platinum seam on the true edge, sparse flowing refraction lines), revealed from the sternum outward
  '  if (skin > 0.01) {',
  '    vec2 q = (outTexCoord - ctr) * vec2(resolution.x / resolution.y, 1.0); float rv = smoothstep(reveal + 0.06, reveal - 0.06, length(q) * 1.6);',
  // the second skin's material (SkinMaterial): pat = pattern scale, speed and width/sharpness; pfx = (wobble, twinkle density, pattern mode, veil reach in px); veil2 shimmers against veil; veil2 shimmers against veil
  '    vec3 vv = mix(veil, veil2, 0.5 + 0.5 * sin(px.y * 0.07 + px.x * 0.03 + time * 1.3));',
  '    if (col.a < 0.5) {',
  '      float d = n1 > 0.5 ? 1.5 : n2 > 0.5 ? 3.5 : n3 > 0.5 ? 5.8 : ring12(8.0) > 0.5 ? 8.0 : ring12(10.0) > 0.5 ? 10.0 : ring12(12.5) > 0.5 ? 12.5 : (pfx.w > 13.0 && ring12(15.0) > 0.5) ? 15.0 : (pfx.w > 16.0 && ring12(18.0) > 0.5) ? 18.0 : 99.0;',
  // mode 0 (pfx.z) is Kai's incarnation: thin hard refraction lines. Modes 1-3 are soft painterly shapes: 1 spiral arms around the chest, 2 rising noise wisps (flame, smoke), 3 directional glints (glass, silk); pat = (x scale, y scale, speed, sharpness)',
  'float lines;',
  'if (pfx.z < 0.5) { float ph = dot(px, pat.xy) + pfx.x * hash(vec2(floor(px.x / 4.0), 7.0)); lines = step(abs(fract(ph - time * pat.z) - 0.5), pat.w) * smoothstep(2.5, 4.5, d) * smoothstep(pfx.w - 1.5, 7.0, d); }',
  'else { float sh; if (pfx.z < 1.5) { sh = pow(0.5 + 0.5 * cos(6.2831 * (length(q * vec2(1.0, 1.6)) * pat.x * 60.0 + atan(q.y, q.x) * pat.y - time * pat.z)), pat.w); }',
  '  else if (pfx.z < 2.5) { vec2 wp = vec2(px.x * pat.x, px.y * pat.y + time * pat.z); float nz = 0.65 * vn(wp) + 0.35 * vn(wp * 2.3 + 5.1); sh = smoothstep(0.5, 0.5 + 1.0 / pat.w, nz); }',
  '  else { sh = pow(0.5 + 0.5 * cos(6.2831 * (dot(px, pat.xy) + pfx.x * vn(px * 0.08) - time * pat.z)), pat.w); }',
  '  lines = sh * smoothstep(1.0, 3.0, d) * smoothstep(pfx.w, 4.0, d); }',
  'float band = smoothstep(pfx.w + 1.0, 3.0, d);',
  'float tw = pfx.y > 0.0 ? step(1.0 - 0.012 * pfx.y, hash(floor(px / 2.0) + floor(time * 5.0))) * smoothstep(1.0, 2.5, d) * smoothstep(7.0, 4.0, d) : 0.0;',
  '      vec3 vc = mix(vv, seam, smoothstep(5.0, 1.0, d) * 0.55 + lines * 0.7 + tw); float va = skin * rv * (band * (0.42 + 0.1 * w1) + lines * lineK + tw * 0.8);',
  '      outc = vec4(outc.rgb + vc * va * (1.0 - outc.a), outc.a + va * (1.0 - outc.a));',
  '    } else { float sk = skin * rv; if (inner > 0.5) outc = vec4(mix(outc.rgb, seam * col.a, 0.45 * sk), outc.a); else outc = vec4(mix(outc.rgb, vv * col.a, body * sk), outc.a); }',
  '  }',
  '  gl_FragColor = outc;',
  '}',
].join('\n');

import { CONTOUR, type Palette } from '../../presentation/rush/edgePalette';
export * from '../../presentation/rush/edgePalette';

export class ContourController extends (
  Phaser as unknown as { Filters: { Controller: new (camera: unknown, node: string) => Record<string, unknown> } }
).Filters.Controller {
  power = 0;
  time = 0;
  pal: Palette = CONTOUR.flare;
  /** Target C6 Stillfire Dragon Incarnation: 0..1 second-skin strength, its reveal radius from the sternum (0 = a point, 1 = whole body) and its two colours */
  skin = 0;
  reveal = 1;
  veil = [0.16, 0.22, 0.52];
  seam = [0.86, 0.9, 1];
  /** the skin's material (SkinMaterial in edgePalette); the defaults are Kai's incarnation veil */
  veil2 = [0.16, 0.22, 0.52];
  pat = [0.55 / 7, 1 / 7, 0.12, 0.045];
  pfx = [0, 0, 0, 12.5];
  ctr = [0.5, 0.42];
  body = 0.08;
  lineK = 0.35;
  /** state-reactive extras (set by the renderer from real activity): faster flow, rougher edge, more attached sparks */
  jagAdd = 0;
  sparkAdd = 0;
  constructor(camera: unknown) {
    super(camera, 'FilterContour');
    (this as unknown as Record<string, unknown>).setPaddingOverride &&
      (this as unknown as { setPaddingOverride: (a: number, b: number, c: number, d: number) => void }).setPaddingOverride(
        -22,
        -22,
        22,
        22,
      );
  }
}
/** Per Phaser game: a recreated game (hero change, retry) registers its own renderer again. */
const registered = new WeakSet<Phaser.Game>();
export function registerContourFilter(game: Phaser.Game) {
  if (registered.has(game)) return;
  const r = game.renderer as unknown as { renderNodes?: { addNodeConstructor: (n: string, c: unknown) => void } };
  if (!r.renderNodes) return;
  const P = Phaser as unknown as {
    Class: new (d: Record<string, unknown>) => unknown;
    Renderer: { WebGL: { RenderNodes: { BaseFilterShader: new (...a: unknown[]) => unknown } } };
  };
  const Base = P.Renderer.WebGL.RenderNodes.BaseFilterShader as unknown as { call: (...a: unknown[]) => void };
  const Node = new P.Class({
    Extends: Base,
    initialize: function FilterContour(this: unknown, manager: unknown) {
      Base.call(this, 'FilterContour', manager, null, FRAG);
    },
    setupUniforms: function (
      this: { programManager: { setUniform: (n: string, v: unknown) => void } },
      c: ContourController,
      dc: { width: number; height: number },
    ) {
      const pm = this.programManager;
      pm.setUniform('resolution', [dc.width, dc.height]);
      pm.setUniform('time', c.time);
      pm.setUniform('flow', c.pal.flow);
      pm.setUniform('power', c.power);
      pm.setUniform('jag', Math.min(1.4, c.pal.jag + c.jagAdd));
      pm.setUniform('sparks', Math.min(1.4, c.pal.sparks + c.sparkAdd));
      pm.setUniform('c1', c.pal.c1);
      pm.setUniform('c2', c.pal.c2);
      pm.setUniform('c3', c.pal.c3);
      pm.setUniform('skin', c.skin);
      pm.setUniform('reveal', c.reveal);
      pm.setUniform('veil', c.veil);
      pm.setUniform('seam', c.seam);
      pm.setUniform('veil2', c.veil2);
      pm.setUniform('pat', c.pat);
      pm.setUniform('pfx', c.pfx);
      pm.setUniform('ctr', c.ctr);
      pm.setUniform('body', c.body);
      pm.setUniform('lineK', c.lineK);
    },
  });
  r.renderNodes.addNodeConstructor('FilterContour', Node);
  registered.add(game);
}
