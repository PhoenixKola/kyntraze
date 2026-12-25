import { ASSET_BASE } from '../assetBase';
import type { BossHud } from '../../bridge/UiSnapshot';
import { pct } from './HudParts';

export const CLASSIC_BOSS = new Set(['warden', 'seraph']);
export const bossArt = (n: string) =>
  `${ASSET_BASE}art/bosses/fx/${n.startsWith('emblem-') && !CLASSIC_BOSS.has(n.slice(7)) ? 'emblem-warden' : n}.png`;
/** Boss nameplate + health bar, top-centre under the clock (never over Kai, the ability tiles or the floor warnings). Phase tick sits at the phase-change threshold. */
export function RivalPlate({ b, r }: { b: BossHud; r: NonNullable<BossHud['rival']> }) {
  const frac = b.hp / b.maxHp,
    intro = b.intro > 0,
    st = ['BASE', 'FORM I', 'FORM II'][Math.min(2, r.stage)];
  const state = r.fused
    ? 'FUSED'
    : r.compState === 'windup'
      ? 'ASSIST'
      : r.compState === 'assist'
        ? 'ASSIST'
        : r.compState === 'gone' || r.compState === 'merge'
          ? 'MERGED'
          : '';
  const style = {
    '--rv-p': r.palette.primary,
    '--rv-s': r.palette.secondary,
    '--rv-a': r.palette.accent,
    '--rv-g': r.palette.glow,
  } as React.CSSProperties;
  return (
    <>
      {intro && (
        <div className="boss-warning rival-warning" data-testid="boss-warning" role="alert" style={style}>
          <b>RIVAL</b>
          <span>{b.name}</span>
          <em>{r.title}</em>
        </div>
      )}
      <div
        className={`rival-plate ${b.id} s${r.stage} ${b.exposed ? 'open' : ''} ${b.invuln ? 'prot' : ''} ${r.fused ? 'fused' : ''} ${r.clash ? 'clash' : ''}`}
        style={style}
        data-testid="rival-plate"
        role="progressbar"
        aria-label={`${b.name} health`}
        aria-valuenow={Math.ceil(b.hp)}
        aria-valuemax={b.maxHp}
      >
        <div className="rv-crest" aria-hidden="true">
          <img src={`${ASSET_BASE}art/rivals/${b.id}/crest.webp`} alt="" draggable={false} />
        </div>
        <div className="rv-main">
          <div className="rv-name">
            <b>{b.name.toUpperCase()}</b>
            <span>{r.title}</span>
            <em className={`tier ${r.tier}`}>{r.training ? 'TRAINING' : r.tier.toUpperCase()}</em>
          </div>
          <div className="rv-track">
            <i className="trail" style={{ width: pct(frac * 100) }} />
            <i className="fill" style={{ width: pct(frac * 100) }} />
            {r.phaseAt.map((f, i) => (
              <span key={i} className={`tick ${r.stage > i ? 'done' : ''}`} style={{ left: pct(f * 100) }} />
            ))}
          </div>
          <div className="rv-foot">
            <span role="img" className="pips" aria-label={`Form ${r.stage}`}>
              {[0, 1, 2].map(i => (
                <u key={i} className={r.stage >= i ? 'on' : ''} />
              ))}
            </span>
            <em className="stage">{st}</em>
            {state && (
              <em className="comp">
                {r.companion.toUpperCase()} {state}
              </em>
            )}
            {b.exposed && !b.invuln && <em className="open-tag">OPEN</em>}
            {b.invuln && !intro && <em className="prot-tag">REVEAL</em>}
          </div>
        </div>
      </div>
      {r.cue && (
        <div className="rv-cue" data-testid="rival-cue" role="status" style={style}>
          {r.cue}
        </div>
      )}
      {r.caption && (
        <div className="rv-caption" key={r.caption.n} data-testid="rival-caption" role="status" style={style}>
          <b>{r.caption.who}</b>
          {r.caption.text}
        </div>
      )}
    </>
  );
}
export function BossBar({ b }: { b: BossHud }) {
  if (b.rival) return <RivalPlate b={b} r={b.rival} />;
  const frac = b.hp / b.maxHp,
    intro = b.intro > 0;
  return (
    <>
      {intro && (
        <div className="boss-warning" data-testid="boss-warning" role="alert">
          <img src={bossArt('warning-glyph')} alt="" draggable={false} />
          <b>WARNING</b>
          <span>{b.name}</span>
        </div>
      )}
      <div
        className={`boss-bar ${b.id} ${b.phase === 2 ? 'p2' : ''} ${b.exposed ? 'exposed' : ''} ${b.invuln ? 'shielded' : ''}`}
        data-testid="boss-bar"
        role="progressbar"
        aria-label={`${b.name} health`}
        aria-valuenow={Math.ceil(b.hp)}
        aria-valuemax={b.maxHp}
      >
        <div className="boss-name">
          <b>{b.name.toUpperCase()}</b>
          <em>{b.phase === 2 ? 'PHASE II' : 'PHASE I'}</em>
          <u>{b.invuln ? (intro ? '' : 'SHIELDED') : b.exposed ? 'EXPOSED' : ''}</u>
        </div>
        <div className="boss-plate">
          <img className="boss-emblem" src={bossArt(`emblem-${b.id}`)} alt="" draggable={false} />
          <div className="boss-track">
            <i className="trail" style={{ width: pct(frac * 100) }} />
            <i className="fill" style={{ width: pct(frac * 100) }} />
            <span className="tick" style={{ left: '50%' }} />
          </div>
        </div>
        {b.parts.length > 0 && (
          <div className="boss-parts" data-testid="boss-parts">
            {b.parts.map(p => (
              <span key={p.id} className={`bp bp-${p.role}`} title={p.role}>
                <em>{p.role.toUpperCase()}</em>
                <i style={{ width: pct((p.hp / p.maxHp) * 100) }} />
              </span>
            ))}
            {b.shielded && <u>CORE SHIELDED</u>}
          </div>
        )}
      </div>
    </>
  );
}
