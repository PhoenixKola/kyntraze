/** The growth ceremony: ten short authored sequences (five companions x Stage II / III). Anticipation (the old body gathers light), silhouette reveal (the grown body rises dark, rim-lit), colour and celebration (a motif unique to the companion, larger at Stage III). Skipping commits the same result; reduced effects use a calm crossfade with no flashes. */
import { cssHex } from '../../core/format';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { type BondStage, bondOfCompanion } from '../model';
import { famPalette } from '../../content/familiars';
import { FamSprite } from './FamSprite';

const TOTAL = 6.2;
const rng = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** draws one frame of a companion's motif; t = seconds since the celebration began (negative while it gathers), s = stage 2 or 3 */
function motif(g: CanvasRenderingContext2D, id: string, s: number, t: number, w: number, h: number, a: string, e: string) {
  const cx = w / 2,
    cy = h * 0.5,
    big = s === 3,
    u = Math.max(0, Math.min(1, t / 2.4)),
    fade = 1 - Math.max(0, (t - 2.6) / 1.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = Math.max(0, fade);
  if (id === 'dragon') {
    const n = big ? 54 : 34;
    for (let i = 0; i < n; i++) {
      const k = i / n,
        ang = k * 12.6 + t * 2.2,
        r = 40 + 130 * u * (0.4 + k),
        x = cx + Math.cos(ang) * r,
        y = cy + 40 - k * 190 * u + Math.sin(ang) * r * 0.3;
      g.fillStyle = i % 2 ? a : e;
      g.beginPath();
      g.arc(x, y, 2.5 + 3 * (1 - k), 0, 6.3);
      g.fill();
    }
    if (big) {
      g.strokeStyle = e;
      g.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const an = -Math.PI / 2 + (i - 4) * 0.2,
          r0 = 70 * u;
        g.beginPath();
        g.moveTo(cx + Math.cos(an) * r0, cy - 90 + Math.sin(an) * r0 * 0.4);
        g.lineTo(cx + Math.cos(an) * (r0 + 34), cy - 90 + Math.sin(an) * (r0 + 34) * 0.7);
        g.stroke();
      }
    }
  } else if (id === 'fox') {
    const tails = big ? 9 : 3;
    g.lineCap = 'round';
    for (let i = 0; i < tails; i++) {
      const an = Math.PI * (0.15 + 0.7 * (i / (tails - 1))) + Math.PI,
        r = 60 + 150 * u;
      g.strokeStyle = i % 2 ? a : e;
      g.lineWidth = 7 * (1 - u * 0.4);
      g.beginPath();
      g.arc(cx, cy + 50, r, an - 0.28 * u - 0.1, an + 0.1);
      g.stroke();
      for (let k = 0; k < 6; k++) {
        const aa = an + (rng(i * 9 + k) - 0.5) * 0.4,
          rr = r + 8 + rng(i + k) * 24;
        g.fillStyle = e;
        g.beginPath();
        g.arc(cx + Math.cos(aa) * rr, cy + 50 + Math.sin(aa) * rr - t * 14, 2.4, 0, 6.3);
        g.fill();
      }
    }
  } else if (id === 'phoenix') {
    const n = big ? 40 : 24;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * 6.283 + rng(i) * 0.3,
        r = 30 + (170 + rng(i + 3) * 60) * u,
        x = cx + Math.cos(an) * r,
        y = cy + Math.sin(an) * r * 0.62 - t * 22;
      g.save();
      g.translate(x, y);
      g.rotate(an + 1.4);
      g.fillStyle = i % 2 ? a : e;
      g.beginPath();
      g.ellipse(0, 0, 4, 15 * (1 - u * 0.3), 0, 0, 6.3);
      g.fill();
      g.restore();
    }
    if (big)
      for (let i = 0; i < 12; i++) {
        const an = i * 0.52 + t * 0.4,
          r = 120 + 20 * Math.sin(t * 3 + i);
        g.fillStyle = e;
        g.fillRect(cx + Math.cos(an) * r - 1.5, cy - 40 + Math.sin(an) * r * 0.5 - 6, 3, 12);
        g.fillRect(cx + Math.cos(an) * r - 6, cy - 40 + Math.sin(an) * r * 0.5 - 1.5, 12, 3);
      }
  } else if (id === 'guardian') {
    const n = big ? 22 : 14;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * 6.283,
        from = 260 * (1 - u) + 120,
        r = from,
        x = cx + Math.cos(an) * r,
        y = cy + Math.sin(an) * r * 0.55;
      g.save();
      g.translate(x, y);
      g.rotate(an + Math.PI / 2);
      g.fillStyle = i % 2 ? a : e;
      g.beginPath();
      g.moveTo(0, -16);
      g.lineTo(7, 10);
      g.lineTo(-7, 10);
      g.closePath();
      g.fill();
      g.restore();
    }
    if (big) {
      g.strokeStyle = e;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(cx, cy - 8, 52 * u, 64 * u, 0, 0, 6.3);
      g.stroke();
      g.fillStyle = a;
      g.beginPath();
      g.arc(cx, cy - 8, 8 * u, 0, 6.3);
      g.fill();
    }
  } else {
    const rings = big ? 4 : 2;
    for (let k = 0; k < rings; k++) {
      const r = 70 + k * 36 + 80 * u,
        tilt = 0.32 + k * 0.1;
      g.strokeStyle = k % 2 ? a : e;
      g.lineWidth = 2.4;
      g.beginPath();
      g.ellipse(cx, cy, r, r * tilt, 0.2 * k, 0, big && k === 3 ? 5.2 : 6.3);
      g.stroke();
      const an = t * (1.4 + k * 0.3) + k * 2,
        x = cx + Math.cos(an) * r,
        y = cy + Math.sin(an) * r * tilt;
      g.fillStyle = e;
      g.beginPath();
      g.arc(x, y, 8, 0.6, 5.7);
      g.arc(x + 3, y, 7, 5.5, 0.8, true);
      g.fill();
    }
  }
  g.restore();
}
export function Ceremony({
  companion,
  hero,
  stage,
  form,
  reduced,
  onDone,
}: {
  companion: string;
  hero: string;
  stage: 2 | 3;
  form: number;
  reduced: boolean;
  onDone: () => void;
}) {
  const cv = useRef<HTMLCanvasElement>(null),
    [phase, setPhase] = useState<'gather' | 'silhouette' | 'reveal' | 'party'>('gather'),
    done = useRef(false),
    def = bondOfCompanion(companion),
    pal = famPalette(hero, form),
    a = cssHex(pal.accent),
    e = cssHex(pal.edge);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the ceremony plays once from what it opened with
  useEffect(() => {
    let raf = 0,
      t0 = performance.now();
    const c = cv.current!,
      g = c.getContext('2d')!,
      W = c.width,
      H = c.height,
      calm = reduced;
    const tick = (now: number) => {
      const t = ((now - t0) / 1000) * (calm ? 3 : 1),
        ph = t < 1.8 ? 'gather' : t < 2.7 ? 'silhouette' : t < 3.7 ? 'reveal' : 'party';
      setPhase(p => (p === ph ? p : ph));
      g.clearRect(0, 0, W, H);
      const glow = ph === 'gather' ? Math.min(1, t / 1.8) : 1;
      const gr = g.createRadialGradient(W / 2, H * 0.52, 10, W / 2, H * 0.52, 260 * (0.6 + 0.4 * glow));
      gr.addColorStop(0, `${a}${calm ? '55' : 'aa'}`);
      gr.addColorStop(1, `${a}00`);
      g.fillStyle = gr;
      g.globalAlpha = 0.5 * glow;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      if (!calm) {
        if (t < 2.7) {
          for (let i = 0; i < 26; i++) {
            const k = (t * 0.7 + i / 26) % 1,
              an = i * 2.4,
              r = 280 * (1 - k);
            g.fillStyle = i % 2 ? a : e;
            g.globalAlpha = k * 0.8;
            g.beginPath();
            g.arc(W / 2 + Math.cos(an) * r, H * 0.52 + Math.sin(an) * r * 0.6, 2.4, 0, 6.3);
            g.fill();
          }
          g.globalAlpha = 1;
        }
        if (t > 2.7) motif(g, companion, stage, t - 2.7, W, H, a, e);
      }
      if (t >= TOTAL * (calm ? 0.34 : 1)) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: finish guards itself against a second call
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        finish();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  const st = def?.stages[stage - 1];
  return (
    <div
      className={`bd-cer ph-${phase} ${reduced ? 'calm' : ''}`}
      style={{ '--ac': a, '--ed': e } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`${st?.title ?? 'Growth'} ceremony`}
      data-testid="bond-ceremony"
    >
      <canvas ref={cv} width={760} height={460} aria-hidden="true" />
      <div className="bd-cer-old" aria-hidden="true">
        <FamSprite companion={companion} hero={hero} stage={(stage - 1) as BondStage} form={form} width={250} fit={0.5} reduced={reduced} />
      </div>
      <div className="bd-cer-new" aria-hidden="true">
        <FamSprite
          companion={companion}
          hero={hero}
          stage={stage}
          form={form}
          pose={phase === 'party' ? 'happy' : 'idle'}
          width={340}
          fit={0.62}
          reduced={reduced}
        />
      </div>
      <p className="bd-cer-cap" role="status" aria-live="polite">
        {phase === 'gather' ? (
          'The bond gathers…'
        ) : phase === 'party' ? (
          <>
            <small>Stage {stage === 2 ? 'II' : 'III'}</small>
            <b>{st?.title}</b>
          </>
        ) : (
          <>&nbsp;</>
        )}
      </p>
      <button type="button" className="bd-btn" onClick={finish} data-testid="ceremony-skip" autoFocus>
        Skip
      </button>
    </div>
  );
}
