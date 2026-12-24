/** The picture of one living card, composed per pixel: a deep background, the frame, and the figure standing in front of it and out over its top edge.
 *  Card units: 122 x 166 around 0,0, y up. Output is premultiplied. */
export const QUAD = { w: 300, h: 320, /** the card's middle inside the quad, from its top */ cy: 190 } as const;
export const CARD_SHADER = `
precision highp float;
uniform sampler2D uArt, uLiv, uFrame, uBack;
uniform vec3 uFit, uPop;
uniform vec2 uTurn, uShow;
uniform vec3 uTeam;
uniform vec4 uGlow, uFlat, uAura, uShell, uMarks;
uniform float uHas, uT, uLife, uGone, uDim, uAlpha, uSeed, uShine;
varying vec2 outTexCoord;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .55 + ns(p * 2.1 + 7.) * .3 + ns(p * 4.3 + 3.) * .15; }
float rr(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float mask(vec2 f, float bias) {
  vec2 uv = (f - uFit.yz) / uFit.x + .5;
  vec2 q = clamp(uv, .004, .996); float off = length(uv - q);
  if (uHas < .5 || off > .14 || (bias < 1. && off > 0.)) return 0.;
  return texture2D(uLiv, vec2(.504 + q.x * .492, q.y), bias).r * (1. - off / .14);
}
float star(vec2 p, float r) { p = abs(p); return max(0., 1. - (p.x * p.y * 9. / r + (p.x + p.y) * .6) / r); }
vec4 over(vec4 a, vec4 b) { return a + b * (1. - a.a); }
void main() {
  vec2 s = vec2((outTexCoord.x - .5) * ${QUAD.w}., outTexCoord.y * ${QUAD.h}. - ${QUAD.h - QUAD.cy}.);
  float cy = cos(uTurn.x), sy = sin(uTurn.x), cp = cos(uTurn.y), sp = sin(uTurn.y);
  vec3 ax = vec3(cy, 0., -sy), ay = vec3(sy * sp, cp, cy * sp), n = cross(ax, ay), dir = vec3(s, -560.);
  float dn = dot(dir, n), on = 560. * n.z;
  vec3 P = vec3(0., 0., 560.) + dir * (-on / dn); vec2 c = vec2(dot(P, ax), dot(P, ay));
  if (rr(c, vec2(132., 170.), 20.) > 0.) discard;
  vec4 o = vec4(0.);
  if (n.z < 0.) {
    c.x = -c.x; float d = rr(c, vec2(60., 83.), 7.);
    o = texture2D(uBack, clamp(c / vec2(122., 166.) + .5, 0., 1.)) * (1. - smoothstep(-.6, .6, d)) * uShow.x; o.rgb *= .75 + .5 * abs(n.z);
  } else {
    P = vec3(0., 0., 560.) + dir * ((-24. - on) / dn); vec2 g = vec2(dot(P, ax), dot(P, ay));
    P = vec3(0., 0., 560.) + dir * ((16. - on) / dn); vec2 f = vec2(dot(P, ax), dot(P, ay));
    float foot = -64.; f = (f - vec2(0., -20.) - uPop.yz) / uPop.x + vec2(0., -20.);
    float hh = clamp((f.y - foot) / 160., 0., 1.);
    f.x -= sin(uT * 1.1 + f.y * .012) * 2.2 * hh * hh * uLife; f.y = foot + (f.y - foot) / (1. + .016 * sin(uT * 1.7) * uLife);
    f += vec2(sin(f.y * .085 + uT * 2.5), cos(f.x * .08 + uT * 2.1)) * .6 * hh * uLife;
    float win = 1. - smoothstep(-.8, .8, rr(c, vec2(56., 78.), 9.)), rise = mix(1., .25, step(.5, 1. - uLife));
    float lick = fb(vec2(c.x * .045, c.y * .03 - uT * 1.5) + uSeed), aura = 0.;
    if (uAura.a > 0. && uHas > .5) aura = clamp(mask(f - vec2((lick - .5) * 20., 5. + 16. * lick * rise), 3.6) * 1.15, 0., 1.) * (.45 + .85 * lick) * uAura.a;
    if (uShow.x > 0.) {
      vec3 bg = uHas > .5 ? texture2D(uLiv, vec2(clamp(g.x / 184. + .5, .01, .99) * .5, clamp(g.y / 184. + .5, .01, .99))).rgb * .9 : texture2D(uArt, clamp(g / 172. + .5, .002, .998)).rgb;
      bg *= 1. - .5 * mask(f + vec2(6., -8.), 2.6); bg += uAura.rgb * aura * .8;
      o = vec4(bg, 1.) * win;
      vec4 fr = texture2D(uFrame, clamp(c / vec2(199.5, 204.8) + .5, 0., 1.)); float lum = dot(fr.rgb, vec3(.33));
      fr.rgb *= 1.18 + .55 * sin(uTurn.x * 5. + c.x * .03) * .5 + .8 * exp(-pow((c.x * .8 + c.y * .5 - uShine) / 13., 2.)) * lum;
      fr.rgb *= 1. - .4 * mask(f + vec2(4., -6.), 2.); fr.rgb = mix(fr.rgb, fr.rgb * (.55 + uAura.rgb * .8), min(1., uAura.a) * .35);
      o = over(fr, o); float line = rr(c, vec2(60.5, 82.5), 9.), lit = exp(-line * line / 5.) * .55 + exp(-abs(line) / 7.) * .3 * step(0., line); o.rgb += uTeam * lit * (1. - .8 * uDim); o.a = max(o.a, min(1., lit * .8));
      float halo = aura * (1. - o.a) * smoothstep(100., 62., abs(c.x)) * smoothstep(-84., -40., c.y); o += vec4(uAura.rgb * halo, halo * .5) * .85;
      o *= uShow.x;
    } else { float halo = aura * .9; o += vec4(uAura.rgb * halo, halo * .4); }
    if (uHas > .5 && uShow.y > 0.) {
      float m = mask(f, -.5), free = 1. - uShow.x;
      m *= max(free, mix(win, 1., smoothstep(-52., -36., c.y)) * mix(1. - smoothstep(76., 92., abs(c.x)), 1., smoothstep(1.02, 1.1, uPop.x))) * uShow.y;
      vec3 a = texture2D(uArt, (f - uFit.yz) / uFit.x + .5, -.5).rgb;
      a += (uAura.rgb * .8 + .25) * max(0., m - mask(f + vec2(-1.6, 2.6), .6)) * .55 * (.4 + min(1., uAura.a));
      a = mix(a, uFlat.rgb, uFlat.a); o = over(vec4(a, 1.) * m, o);
    }
    if (uShow.x > 0.) {
      float low = win * uShow.x; o.rgb *= mix(1., mix(.42, 1., smoothstep(-80., -44., c.y)), low);
      float dd = c.x * .8 + c.y * .5; o.rgb += exp(-pow((dd - uShine) / 16., 2.)) * .22 * o.a;
      if (uMarks.x > 0.) { float e = fb(vec2(c.x * .06, c.y * .045 - uT * 1.3) + 9.), b = smoothstep(.5 + (c.y + 84.) / 78., .8 + (c.y + 84.) / 78., e + .24 * uMarks.x) * low; o.rgb += vec3(1., .22 + .3 * e * e, .04) * b * .6; }
      if (uMarks.y > 0.) for (int i = 0; i < 3; i++) { float k = float(i); if (k < uMarks.y) { float a = uT * .9 + k * 2.1; vec2 q = c - vec2(cos(a) * 62., 34. + sin(a * 1.3 + k) * 34.); float v = star(q, 13. + 3. * sin(uT * 4. + k)); o.rgb += vec3(.62, .88, 1.) * v; o.a = max(o.a, v * .7); } }
      if (uMarks.z > 0.) { float d = rr(c, vec2(66., 88.), 12.), a = abs(fract((c.x + c.y * sign(c.x)) / 13. + uT * .25) - .5) * 2., l = (exp(-pow(abs(d) - 2.6 * smoothstep(.95, .2, a), 2.) / .7) + .35 * exp(-abs(d) / 5.)); o.rgb += vec3(.66, .34, 1.) * l * (.5 + .15 * uMarks.z); o.a = max(o.a, l * .6); }
      if (uMarks.w > 0.) { float w = fract(uT * .45), y = c.y - 74. + w * 150., l = exp(-pow((y + c.x * c.x * .006) / 3.2, 2.)) * low * (1. - w); o.rgb += vec3(1., .74, .26) * l * (.45 + .15 * uMarks.w); o.rgb *= 1. - .16 * low; }
      if (uShell.x > 0.) {
        float d = rr(c, vec2(66., 88.), 15.); vec2 q = mod(c + vec2(0., uT * 3.), vec2(16., 27.7)) - vec2(8., 13.85), r = mod(c + vec2(8., 13.85 + uT * 3.), vec2(16., 27.7)) - vec2(8., 13.85); vec2 z = dot(q, q) < dot(r, r) ? abs(q) : abs(r);
        float hex = smoothstep(6.2, 7.8, max(z.x, dot(z, vec2(.5, .866)))), sweep = exp(-pow((fract(uT * .22) * 300. - 150. - c.y + c.x * .3) / 26., 2.)), v = (exp(-abs(d) / 1.5) * .9 + step(d, 0.) * (hex * (.13 + .5 * sweep) + .05 + smoothstep(-26., 0., d) * .22)) * uShell.x;
        o.rgb = o.rgb * (1. - .1 * step(d, 0.) * uShell.x) + vec3(1., .8, .36) * v; o.a = max(o.a, min(1., v));
      }
      if (uShell.y > 0.) { float d = rr(c, vec2(63., 85.), 13.), e = .5 + .5 * sin(atan(c.y, c.x) * 3. - uT * 1.6), v = (exp(-pow((d - 7.) / 1.5, 2.)) * (.25 + e) + exp(-abs(d - 7.) / 5.) * .16) * uShell.y; o.rgb += vec3(.36, .82, 1.) * v; o.a = max(o.a, min(1., v)); }
      if (uShell.z != 0.) { float d = rr(c, vec2(63., 85.), 13.), y = c.y * sign(uShell.z), arc = smoothstep(18., 52., y), v = (exp(-pow((d - 6.) / 2.4, 2.)) + .35 * exp(-abs(d - 3.) / 6.)) * arc, tick = .6 + .4 * smoothstep(.0, .25, abs(fract(c.x / 21. + .5) - .5));
        o.rgb = o.rgb * (1. - .6 * v) + mix(vec3(.55, .68, .95), vec3(1.), exp(-pow((d - 6.) / 1.1, 2.))) * v * tick * (.85 + .15 * sin(uT * 2. + c.x * .08)); o.a = max(o.a, min(1., v)); }
    }
    float grey = dot(o.rgb, vec3(.3, .55, .15)); o.rgb = mix(o.rgb, grey * vec3(.5, .56, .72), uDim);
  }
  vec3 lit = o.rgb + uGlow.rgb * o.a * uGlow.a * (.25 + 1.1 * dot(o.rgb, vec3(.35, .5, .15)));
  o.rgb = mix(lit, uGlow.rgb * o.a, .75 * smoothstep(.72, 1., uGlow.a));
  if (uGone > 0.) {
    float k = fb(c * .055 + uSeed) * .62 + clamp((c.y + 86.) / 190., 0., 1.) * .62, t = uGone * 1.32 - .06, keep = smoothstep(t - .015, t + .015, k), hot = 1. - smoothstep(t, t + .13, k);
    o.rgb += vec3(1., .46 + .4 * (1. - hot), .12) * hot * 1.35 * o.a; o *= keep;
  }
  gl_FragColor = o * uAlpha;
}`;
