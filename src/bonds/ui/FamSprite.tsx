/** A companion drawn from its real pose sheet (CSS sprite animation, no canvas): used by the sanctuary, the ceremony and the previews. Stage I sheets have 12 frames, Stage II / III have 16 (greeting, happy, rest, turn). */
import { useEffect, useState, type CSSProperties } from 'react';
import type { BondStage } from '../model';
import { bodyManifest, bodyRows, bodyUrl, FAM_EXTRA } from '../assets';
import { famPalette } from '../../content/familiars';

interface Man { fw: number; fh: number; cols: number; rows: number }
let manP: Promise<Record<string, Man>> | null = null; let manV: Record<string, Man> | null = null;
export const U = (p: string) => `${import.meta.env.BASE_URL ?? '/'}${p.replace(/^\//, '')}`;
export function useFamManifest(): Record<string, Man> | null {
  const [m, set] = useState<Record<string, Man> | null>(manV);
  useEffect(() => { if (manV) return; manP ??= fetch(U('art/fam/manifest.json')).then(r => r.json()).catch(() => ({})); let live = true; void manP.then(v => { manV = v; if (live) set(v); }); return () => { live = false; }; }, []);
  return m;
}
export type Pose = 'idle' | 'move' | 'windup' | 'strike' | 'recover' | 'hit' | 'greet' | 'happy' | 'rest' | 'turn';
const FRAMES = (pose: Pose, stage: BondStage): number[] => {
  switch (pose) {
    case 'move': return [4, 5, 6, 7]; case 'windup': return [8]; case 'strike': return [9]; case 'recover': return [10]; case 'hit': return [11];
    case 'greet': return stage > 1 ? [FAM_EXTRA.greet] : [0, 1]; case 'happy': return stage > 1 ? [FAM_EXTRA.happy] : [9]; case 'rest': return stage > 1 ? [FAM_EXTRA.rest] : [10]; case 'turn': return stage > 1 ? [FAM_EXTRA.turn] : [0];
    default: return [0, 1, 2, 3];
  }
};
export function FamSprite({ companion, hero, stage, form, pose = 'idle', width = 220, fit, flip = false, reduced = false, className = '' }: { companion: string; hero: string; stage: BondStage; form: number; pose?: Pose; width?: number; /** shrink to this fraction of the nearest size-container's height (and 90% of its width) */ fit?: number; flip?: boolean; reduced?: boolean; className?: string }) {
  const man = useFamManifest(), m = man?.[bodyManifest(companion, stage)], seq = FRAMES(pose, stage), [t, setT] = useState(0);
  useEffect(() => { setT(0); if (reduced || seq.length < 2) return; const id = window.setInterval(() => setT(n => n + 1), pose === 'move' ? 90 : 170); return () => window.clearInterval(id); }, [pose, stage, reduced, seq.length]);
  if (!m) return <span className={`bd-spr ${className}`} style={{ width, height: width * 0.75 }} aria-hidden="true"/>;
  const fr = seq[t % seq.length], cols = m.cols, rows = bodyRows(stage), c = fr % cols, r = Math.floor(fr / cols), h = width * m.fh / m.fw, pal = famPalette(hero, form);
  const ratio = m.fw / m.fh, style = { width: fit ? `min(${width}px, 90cqw, calc(${fit * 100}cqh * ${ratio}))` : width, ...(fit ? { aspectRatio: `${m.fw} / ${m.fh}` } : { height: h }), backgroundImage: `url(${U(bodyUrl(companion, stage, form))})`, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: `${cols > 1 ? c / (cols - 1) * 100 : 0}% ${rows > 1 ? r / (rows - 1) * 100 : 0}%`, transform: flip ? 'scaleX(-1)' : undefined, '--sg': `#${pal.accent.toString(16).padStart(6, '0')}` } as unknown as CSSProperties;
  return <span className={`bd-spr ${className}`} style={style} role="img" aria-label=""/>;
}
