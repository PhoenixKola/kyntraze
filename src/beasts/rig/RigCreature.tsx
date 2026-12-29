/** A battling creature drawn as a skinned mesh: its picture bends at authored joints (tail, legs, wings, head) for idle, attack, cast, hurt and down.
 *  One shared WebGL2 context renders every creature and each one copies its frame into a plain 2D canvas, so remounting per beat costs nothing and
 *  never runs into the browser's context limit. Falls back to the plain picture without a rig, WebGL2 or motion. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import RIGS from '../content/rigs.json';
import { SPECIES_BY_ID } from '../content/species';
import { motionOf, type Motion } from '../content/motion';
import type { StageAction } from '../ui/stageAction';
import { buildMesh, buildRig, skin, solve, type Landmarks, type Mesh, type Rig } from './skin';
import { pose } from './clips';

const PAD_X = 0.1,
  PAD_TOP = 0.12,
  MAX_H = 640,
  GL_W = 1400,
  GL_H = 1024;
/** P06: live meshes kept on the GPU at once (a battle shows at most 6 species; the Sanctuary 4); the least recently drawn beyond this is freed */
export const MAX_BUILT = 12;
const images = new Map<string, Promise<HTMLImageElement>>(),
  decoded = new Map<string, HTMLImageElement>();
/** in-flight picture loads (each cancels itself) and queued idle jobs; both are stopped when the last lease is returned */
const pending = new Set<() => void>(),
  queued = new Set<{ stop: () => void }>();
// a load publishes only into the cache generation that started it; a failed load is forgotten so the next mount retries
const load = (url: string): Promise<HTMLImageElement> => {
  let p = images.get(url);
  if (p) return p;
  const g = gen;
  p = new Promise<HTMLImageElement>((ok, no) => {
    const im = new Image();
    im.decoding = 'async';
    const settle = () => {
      pending.delete(cancel);
      im.onload = im.onerror = null;
    };
    const cancel = () => {
      settle();
      im.src = '';
      no(new Error(`creature art released: ${url}`));
    };
    im.onload = () => {
      settle();
      if (g === gen && images.get(url) === p) decoded.set(url, im);
      ok(im);
    };
    im.onerror = () => {
      settle();
      if (images.get(url) === p) images.delete(url);
      no(new Error(`creature art failed: ${url}`));
    };
    pending.add(cancel);
    im.src = url;
  });
  images.set(url, p);
  return p;
};
export const hasRig = (species: string) => !!(RIGS as Record<string, unknown>)[SPECIES_BY_ID[species]?.art ?? species];

interface Built {
  rig: Rig;
  mesh: Mesh;
  out: Float32Array;
  tex: WebGLTexture;
  vao: WebGLVertexArrayObject;
  pos: WebGLBuffer;
  uv: WebGLBuffer;
  idx: WebGLBuffer;
}
interface Shared {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  size: WebGLUniformLocation;
  off: WebGLUniformLocation;
  built: Map<string, Built>;
  lost: boolean;
}
let shared: Shared | null | undefined;

const VS = `#version 300 es
in vec2 p; in vec2 t; uniform vec2 size; uniform vec2 off; out vec2 uv;
void main() { vec2 q = (p + off) / size; gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0); uv = t; }`;
const FS = `#version 300 es
precision mediump float; uniform sampler2D img; in vec2 uv; out vec4 o; void main() { o = texture(img, uv); }`;

function free(gl: WebGL2RenderingContext, b: Built) {
  gl.deleteTexture(b.tex);
  gl.deleteVertexArray(b.vao);
  gl.deleteBuffer(b.pos);
  gl.deleteBuffer(b.uv);
  gl.deleteBuffer(b.idx);
}
/** P06 ownership: every host that draws creatures (the Beasts screens, the Nexus Sanctuary) holds a lease; when the last lease is returned the
 *  meshes, textures, program and context are released and the decoded pictures dropped, so leaving those places frees their GPU and image memory */
let leases = 0,
  gen = 0;
export function acquireRigs(): () => void {
  leases++;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    leases = Math.max(0, leases - 1);
    if (!leases) releaseRigs();
  };
}
function releaseRigs() {
  gen++; // anything still in flight belongs to the released generation: stop it, and ignore whatever settles anyway
  for (const cancel of [...pending]) cancel();
  for (const j of queued) j.stop();
  queued.clear();
  const s = shared;
  shared = undefined;
  if (s) {
    if (!s.lost) {
      for (const b of s.built.values()) free(s.gl, b);
      s.gl.deleteProgram(s.prog);
      s.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    s.built.clear();
    s.canvas.width = s.canvas.height = 0;
  }
  images.clear();
  decoded.clear();
}
/** live counts for tests and the performance harness */
export const rigStats = () => ({
  leases,
  context: !!shared && !shared.lost,
  built: shared ? shared.built.size : 0,
  images: images.size,
  decoded: decoded.size,
  pending: pending.size,
  queued: queued.size,
});
if (import.meta.env.DEV) (globalThis as { __KYNT_RIG__?: typeof rigStats }).__KYNT_RIG__ = rigStats; // dev QA: lifecycle tests read the shared rig state after Beasts unmounts

function context(): Shared | null {
  // a lost context is not reused: its GL objects are gone, so the next use starts a fresh context (and rebuilds meshes on demand)
  if (shared?.lost) {
    shared.built.clear();
    shared = undefined;
  }
  if (shared !== undefined) return shared;
  const canvas = document.createElement('canvas');
  canvas.width = GL_W;
  canvas.height = GL_H;
  // no MSAA: the mesh edges sit inside each picture's transparent padding, and a multisampled 1400x1024 buffer was a large share of the first battle's set-up
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return (shared = null);
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!,
    vs = sh(gl.VERTEX_SHADER, VS),
    fs = sh(gl.FRAGMENT_SHADER, FS);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs); // the linked program keeps what it needs
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return (shared = null);
  // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
  gl.useProgram(prog);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const s: Shared = {
    canvas,
    gl,
    prog,
    size: gl.getUniformLocation(prog, 'size')!,
    off: gl.getUniformLocation(prog, 'off')!,
    built: new Map(),
    lost: false,
  };
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    s.lost = true;
  });
  return (shared = s);
}

/** `key` is the frame art, or `art|picture` for a body drawn with another picture (a rare colour) */
function prepare(s: Shared, key: string, im: HTMLImageElement): Built {
  const art = key.split('|')[0];
  let b = s.built.get(key);
  if (b) {
    s.built.delete(key);
    s.built.set(key, b);
    return b;
  } // most recently drawn last
  while (s.built.size >= MAX_BUILT) {
    const [k, old] = s.built.entries().next().value as [string, Built];
    free(s.gl, old);
    s.built.delete(k);
  }
  const gl = s.gl,
    rig = buildRig((RIGS as unknown as Record<string, Landmarks>)[art], im.naturalWidth, im.naturalHeight);
  const cols = 30,
    rows = 30,
    c = document.createElement('canvas');
  c.width = cols * 3;
  c.height = rows * 3;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0, c.width, c.height);
  const a = g.getImageData(0, 0, c.width, c.height).data;
  const filled = (u: number, v: number) => {
    const x = Math.min(c.width - 1, Math.floor(u * c.width)),
      y = Math.min(c.height - 1, Math.floor(v * c.height));
    return a[(y * c.width + x) * 4 + 3] > 12;
  };
  const mesh = buildMesh(rig, filled, cols, rows, 1),
    out = new Float32Array(mesh.rest);
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const pos = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW);
  const pl = gl.getAttribLocation(s.prog, 'p');
  gl.enableVertexAttribArray(pl);
  gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
  const uvb = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, uvb);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
  const tl = gl.getAttribLocation(s.prog, 't');
  gl.enableVertexAttribArray(tl);
  gl.vertexAttribPointer(tl, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.tris, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  b = { rig, mesh, out, tex, vao, pos, uv: uvb, idx: ib };
  s.built.set(key, b);
  return b;
}

const idle = (f: () => void) => {
  const w = window as unknown as {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    cancelIdleCallback?: (h: number) => void;
  };
  const job = { stop: () => {} };
  queued.add(job);
  const run = () => {
    if (queued.delete(job)) f();
  };
  if (w.requestIdleCallback) {
    const h = w.requestIdleCallback(run, { timeout: 1500 });
    job.stop = () => w.cancelIdleCallback?.(h);
  } else {
    const h = setTimeout(run, 30);
    job.stop = () => clearTimeout(h);
  }
  return job;
};
/** P04: the shared context, its shader and each creature's mesh and texture are built in idle time ahead of use (the context when Beasts opens,
 *  every battling species when a battle starts), one item per idle slot, so a battle's first frames and each switch-in do not stall on set-up */
export function prewarm(species: { id: string; url: string }[] = []): () => void {
  if (!leases) return () => {}; // no host owns the cache: nothing is loaded or built
  const g = gen,
    mine = new Set<{ stop: () => void }>();
  let live = true;
  const ok = () => live && g === gen && leases > 0; // work for a host that has left (or a released generation) never runs
  const later = (f: () => void) => {
    let j: { stop: () => void } | undefined;
    j = idle(() => {
      if (j) mine.delete(j);
      if (ok()) f();
    });
    if (queued.has(j)) mine.add(j);
  };
  if (shared === undefined) later(() => context());
  for (const sp of species) {
    const art = SPECIES_BY_ID[sp.id]?.art ?? sp.id;
    if (!hasRig(sp.id)) continue;
    load(sp.url).then(
      im => {
        if (ok())
          later(() => {
            const s = context();
            if (s && !s.built.has(art)) prepare(s, art, im);
          });
      },
      () => undefined,
    );
  }
  return () => {
    live = false;
    for (const j of mine) {
      j.stop();
      queued.delete(j);
    }
    mine.clear();
  };
}

/** draws one posed creature through the shared context into `ctx` (whose canvas is already sized); false when WebGL is gone */
function draw(ctx: CanvasRenderingContext2D, art: string, im: HTMLImageElement, angles: (rig: Rig) => Float32Array): boolean {
  const s = context();
  if (!s) return false;
  const gl = s.gl,
    b = prepare(s, art, im),
    w = ctx.canvas.width,
    h = ctx.canvas.height;
  skin(b.rig, b.mesh, solve(b.rig, angles(b.rig)), b.out);
  gl.bindBuffer(gl.ARRAY_BUFFER, b.pos);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.out);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(s.size, b.rig.w * (1 + 2 * PAD_X), b.rig.h * (1 + PAD_TOP));
  gl.uniform2f(s.off, b.rig.w * PAD_X, b.rig.h * PAD_TOP);
  gl.bindTexture(gl.TEXTURE_2D, b.tex);
  gl.bindVertexArray(b.vao);
  gl.drawElements(gl.TRIANGLES, b.mesh.tris.length, gl.UNSIGNED_SHORT, 0);
  gl.bindVertexArray(null);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(s.canvas, 0, GL_H - h, w, h, 0, 0, w, h);
  return !gl.isContextLost();
}

export function RigCreature({
  id,
  url,
  alt,
  facing,
  className,
  action,
  motion,
  still,
  style,
}: {
  id: string;
  url: string;
  alt: string;
  facing: 'left' | 'right';
  className: string;
  action: StageAction;
  motion: Motion;
  still: boolean;
  style?: React.CSSProperties;
}) {
  const art = SPECIES_BY_ID[id]?.art ?? id,
    ref = useRef<HTMLCanvasElement>(null);
  const [got, setGot] = useState<{ url: string; im: HTMLImageElement } | null>(() =>
      decoded.has(url) ? { url, im: decoded.get(url)! } : null,
    ),
    [failed, setFailed] = useState(false);
  const ready = got && got.url === url ? got.im : null; // a picture loaded for a previous url is never posed as this creature
  const act = useRef({ action, since: performance.now() });
  if (act.current.action !== action) act.current = { action, since: performance.now() };
  useEffect(() => acquireRigs(), []);
  useEffect(() => {
    setFailed(false);
    if (decoded.has(url)) {
      setGot({ url, im: decoded.get(url)! });
      return;
    }
    let live = true;
    load(url).then(
      im => {
        if (live) setGot({ url, im });
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [url]);
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv || !ready || still) return;
    const ctx = cv.getContext('2d');
    if (!ctx || !context()) {
      setFailed(true);
      return;
    }
    const k = Math.min(
      1,
      MAX_H / ready.naturalHeight,
      GL_W / (ready.naturalWidth * (1 + 2 * PAD_X)),
      GL_H / (ready.naturalHeight * (1 + PAD_TOP)),
    );
    cv.width = Math.round(ready.naturalWidth * (1 + 2 * PAD_X) * k);
    cv.height = Math.round(ready.naturalHeight * (1 + PAD_TOP) * k);
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const a = act.current;
      if (
        !draw(ctx, url.startsWith('blob:') ? `${art}|${url}` : art, ready, rig =>
          pose(rig, a.action, (now - a.since) / 1000, (now - t0) / 1000, motion),
        )
      ) {
        setFailed(true);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    frame(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [art, url, ready, still, motion]);
  const flip = facing === 'left' ? 'scaleX(-1)' : undefined;
  if (failed || still || !hasRig(id))
    return <img className={className} src={url} alt={alt} draggable={false} style={{ ...style, transform: flip }} />;
  return (
    <canvas
      ref={ref}
      className={`${className} rig`}
      role="img"
      aria-label={alt}
      data-rig={art}
      style={{ ...style, transform: flip, ...(ready ? {} : { visibility: 'hidden' }) }}
    />
  );
}

/** The same posed creature for a host outside the battle stage (the Nexus Sanctuary's visitors): poses `id` through the shared context into
 *  `cv`, sizing it on first use to at most `maxH` px tall plus the rig padding (the ground line stays the canvas bottom). False without a rig or
 *  WebGL2, so the caller keeps its still picture. Body motion follows the species' battle motion family. */
export function posedInto(
  cv: HTMLCanvasElement,
  id: string,
  im: HTMLImageElement,
  action: StageAction,
  since: number,
  clock: number,
  maxH = 260,
): boolean {
  if (!hasRig(id)) return false;
  const sp = SPECIES_BY_ID[id],
    art = sp?.art ?? id,
    ctx = cv.getContext('2d');
  if (!ctx || !context()) return false;
  const k = Math.min(1, maxH / im.naturalHeight),
    w = Math.round(im.naturalWidth * (1 + 2 * PAD_X) * k),
    h = Math.round(im.naturalHeight * (1 + PAD_TOP) * k);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  return draw(ctx, art, im, rig => pose(rig, action, since, clock, motionOf(id, sp?.family ?? id)));
}
export const RIG_PAD = { x: PAD_X, top: PAD_TOP } as const;
