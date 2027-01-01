import { useEffect, useState } from 'react';
import { HEROES } from '../../content/heroes';
import { heroPainting } from '../../presentation/forms/heroArt';
import { ASSET_BASE } from '../assetBase';
import { byTouch } from '../../ui/touch';
import { nice } from './b29/Kit';
import type { ArenaId } from '../../content/arenas';
import { UNLOCK_BY_ID, CONTRACT_BY_ID, type BoonId, type ContractId, type UnlockId } from '../../content/meta';
const CLASSIC_TIP = 'The Fracture Warden arrives at 8:00. The Null Seraph waits at 15:00.';
const allTips = () => [
  'Keep moving: your fists fire on their own when something is in range.',
  `Fill the DRIVE bar to 65 % and ${byTouch('tap the form button', 'press F')} to transform.`,
  'Dash makes you briefly untouchable. Use it to cross a swarm.',
  'Pick up the teal shards: they are your experience.',
  byTouch(
    'Tap the wings to fly while transformed; tap them again to land with a slam.',
    'Press Left Alt once to fly (Ctrl in co-op) while transformed; press it again to land with a slam.',
  ),
  'Elites wear a gold health bar. Break their guard, then punish the recovery.',
  CLASSIC_TIP,
  `Overdrive fills while you fight transformed. ${byTouch('Tap its button', 'Press G')} when it is ready.`,
  'Lore: the Nexus holds still between runs, but the world outside never does.',
];
let introPlayed = false;
/** Shown over the arena until the scene reports ready, so players never see a half-built screen. */
interface RunAnim {
  url: string;
  w: number;
  h: number;
  frames: number;
  fps: number;
}
/** The chosen runner's real run cycle (the game's own east-facing sheet) plays on the right while the arena builds. */
function useRunAnim(hero: string): RunAnim | null {
  const [a, setA] = useState<RunAnim | null>(null);
  useEffect(() => {
    let off = false;
    const base = `/art/${hero}/east`;
    fetch(`${base}/manifest.json`)
      .then(r => r.json())
      .then(m => {
        const c = m.animations.Run;
        if (!off)
          setA({
            url: `${base}/${c.sheet}`,
            w: c.frame_width ?? m.frame_width,
            h: c.frame_height ?? m.frame_height,
            frames: c.frames,
            fps: c.fps,
          });
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [hero]);
  return a;
}
export function LoadingScreen({
  progress,
  arena = 'The Gloam Circuit',
  hero = 'kai',
  arenaId = 'gloam',
  boon = null,
  contract = null,
  seed = 0,
  partner = null,
  objective,
  classic = true,
}: {
  /** the campaign run, whose bosses come at fixed times */ classic?: boolean;
  objective?: string;
  progress: number;
  arena?: string;
  hero?: string;
  arenaId?: ArenaId;
  boon?: BoonId | null;
  contract?: ContractId | null;
  seed?: number;
  partner?: string | null;
}) {
  const run = useRunAnim(hero),
    pRun = useRunAnim(partner ?? hero);
  const [intro] = useState(() => {
    const first = !introPlayed;
    introPlayed = true;
    return first;
  });
  const [TIPS] = useState(allTips);
  const [ti, setTi] = useState(() => Math.floor(Math.random() * TIPS.length));
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTi(t => (t + 1) % TIPS.length), 4200);
    return () => window.clearInterval(id);
  }, [TIPS.length]);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setShown(s => s + (progress - s) * 0.18);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);
  const pct = Math.round(Math.min(1, shown) * 100),
    tips = classic ? TIPS : TIPS.filter(t => t !== CLASSIC_TIP),
    tip = tips[ti % tips.length],
    p = Math.min(1, shown);
  const cast = [hero, ...(partner ? [partner] : [])],
    tone = (h: string) => HEROES.find(x => x.id === h)?.accent ?? '#5fe6e0';
  const sprite = (r: RunAnim | null) =>
    r && (
      <i
        style={
          {
            '--w': r.w,
            '--h': r.h,
            '--n': r.frames,
            '--d': `${r.frames / r.fps}s`,
            backgroundImage: `url(${r.url})`,
          } as React.CSSProperties
        }
      />
    );
  return (
    <div
      className={`loading-screen lz ${intro ? 'intro' : ''}`}
      data-testid="loading-screen"
      role="progressbar"
      aria-label="Loading"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ '--p': p, '--c1': tone(hero), '--c2': tone(partner ?? hero) } as React.CSSProperties}
    >
      <div className="lz-bg" style={{ backgroundImage: `url(${ASSET_BASE}art/menu/arena-${arenaId}.webp)` }} aria-hidden="true" />
      <div className={`lz-cast ${partner ? 'duo' : ''}`} aria-hidden="true">
        {cast.map((h, i) => {
          const art = heroPainting(h);
          return art && <img key={i} src={art.src} alt="" draggable={false} />;
        })}
      </div>
      <div className="lz-shade" aria-hidden="true" />
      <div className="lz-body">
        <p className="lz-kicker">Deploying to</p>
        <h1>{arena}</h1>
        <ul className="lz-facts" aria-label="Run summary">
          <li>{cast.map(nice).join(' and ')}</li>
          {boon && UNLOCK_BY_ID[`boon_${boon}` as UnlockId] && <li>{UNLOCK_BY_ID[`boon_${boon}` as UnlockId].name}</li>}
          {contract && <li>{CONTRACT_BY_ID[contract].name}</li>}
          {seed > 0 && <li>Seed {seed}</li>}
        </ul>
        {objective && (
          <p className="lz-obj" data-testid="loading-objective">
            <em>Objective</em>
            {objective}
          </p>
        )}
      </div>
      <div className="lz-foot">
        <div className="lz-rail">
          <i style={{ width: `${pct}%` }} />
          <span className="lz-run" aria-hidden="true">
            {sprite(run)}
            {partner && sprite(pRun)}
          </span>
        </div>
        <b className="lz-pct">{pct}%</b>
        <p className="lz-tip" key={ti}>
          <em>{tip.startsWith('Lore') ? 'Lore' : 'Tip'}</em>
          {tip.replace(/^Lore: t/, 'T')}
        </p>
      </div>
    </div>
  );
}
