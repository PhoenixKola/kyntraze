/** A companion drawn from its real pose sheet (CSS sprite animation, no canvas): used by the sanctuary, the ceremony and the previews. Stage I sheets have 12 frames, Stage II / III have 16 (greeting, happy, rest, turn). */
import { useEffect, useState, type CSSProperties } from 'react';
import type { BondStage } from '../model';
import { bodyManifest, bodyRows, bodyUrl, FAM_EXTRA } from '../assets';
import { famPalette } from '../../content/familiars';

interface Man {
  fw: number;
  fh: number;
  cols: number;
  rows: number;
}
let manP: Promise<Record<string, Man>> | null = null;
let manV: Record<string, Man> | null = null;
export const U = (p: string) => `${import.meta.env.BASE_URL ?? '/'}${p.replace(/^\//, '')}`;
function useFamManifest(): Record<string, Man> | null {
  const [m, set] = useState<Record<string, Man> | null>(manV);
  useEffect(() => {
    if (manV) return;
    manP ??= fetch(U('art/fam/manifest.json'))
      .then(r => r.json())
      .catch(() => ({}));
    let live = true;
    void manP.then(v => {
      manV = v;
      if (live) set(v);
    });
    return () => {
      live = false;
    };
  }, []);
  return m;
}
/** transparent margin under the body in each sheet's idle frame, as a fraction of frame height (measured from the shipped sheets), so a contact shadow lands under the feet rather than under the empty frame */
const FEET: Record<string, number> = {
  dragon: 0.211,
  fox: 0.223,
  phoenix: 0.224,
  guardian: 0.25,
  orvath: 0.23,
  dragon_s2: 0.152,
  dragon_s3: 0.036,
  fox_s2: 0.104,
  fox_s3: 0.099,
  guardian_s2: 0.115,
  guardian_s3: 0.156,
  phoenix_s2: 0.007,
  phoenix_s3: 0.056,
  orvath_s2: 0.135,
  orvath_s3: 0.109,
};
export type Pose = 'idle' | 'move' | 'windup' | 'strike' | 'recover' | 'hit' | 'greet' | 'happy' | 'rest' | 'turn';
const FRAMES = (pose: Pose, stage: BondStage): number[] => {
  switch (pose) {
    case 'move':
      return [4, 5, 6, 7];
    case 'windup':
      return [8];
    case 'strike':
      return [9];
    case 'recover':
      return [10];
    case 'hit':
      return [11];
    case 'greet':
      return stage > 1 ? [FAM_EXTRA.greet] : [0, 1];
    case 'happy':
      return stage > 1 ? [FAM_EXTRA.happy] : [9];
    case 'rest':
      return stage > 1 ? [FAM_EXTRA.rest] : [10];
    case 'turn':
      return stage > 1 ? [FAM_EXTRA.turn] : [0];
    default:
      return [0, 1, 2, 3];
  }
};
export function FamSprite({
  companion,
  hero,
  stage,
  form,
  pose = 'idle',
  width = 220,
  fit,
  flip = false,
  reduced = false,
  className = '',
  ground = false,
}: {
  companion: string;
  hero: string;
  stage: BondStage;
  form: number;
  pose?: Pose;
  width?: number;
  /** draw a contact shadow under the body, inside the sprite's own box */ ground?: boolean;
  /** shrink to this fraction of the nearest size-container's height (and 90% of its width) */ fit?: number;
  flip?: boolean;
  reduced?: boolean;
  className?: string;
}) {
  const man = useFamManifest(),
    m = man?.[bodyManifest(companion, stage)],
    seq = FRAMES(pose, stage),
    [t, setT] = useState(0);
  useEffect(() => {
    setT(0);
    if (reduced || seq.length < 2) return;
    const id = window.setInterval(() => setT(n => n + 1), pose === 'move' ? 90 : 170);
    return () => window.clearInterval(id);
  }, [pose, stage, reduced, seq.length]);
  if (!m) return <span className={`bd-spr ${className}`} style={{ width, height: width * 0.75 }} aria-hidden="true" />;
  const fr = seq[t % seq.length],
    cols = m.cols,
    rows = bodyRows(stage),
    c = fr % cols,
    r = Math.floor(fr / cols),
    h = (width * m.fh) / m.fw,
    pal = famPalette(hero, form);
  const ratio = m.fw / m.fh,
    style = {
      width: fit ? `min(${width}px, 90cqw, calc(${fit * 100}cqh * ${ratio}))` : width,
      ...(fit ? { aspectRatio: `${m.fw} / ${m.fh}` } : { height: h }),
      backgroundImage: `url(${U(bodyUrl(companion, stage, form))})`,
      backgroundSize: `${cols * 100}% ${rows * 100}%`,
      backgroundPosition: `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`,
      transform: flip ? 'scaleX(-1)' : undefined,
      '--sg': `#${pal.accent.toString(16).padStart(6, '0')}`,
    } as unknown as CSSProperties;
  const spr = <span className={`bd-spr ${className}`} style={style} role="img" aria-label="" />;
  if (!ground) return spr;
  const feet = FEET[bodyManifest(companion, stage)] ?? 0.15;
  return (
    <span className="bd-figure" data-feet={feet}>
      <span className="bd-ground" style={{ bottom: `${Math.max(0, feet - 0.03) * 100}%` }} aria-hidden="true" />
      {spr}
    </span>
  );
}
