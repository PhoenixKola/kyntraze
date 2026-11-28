/** The screen-space moments over the stage: the portrait cut-in, the verdict stamp and the timing meter. They read the controller; they decide nothing. */
import { useEffect, useRef, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { RULES } from '../core/rules';
import { portraitUrl } from '../presentation/views';
import type { BattleController } from '../presentation/BattleController';

const fx = (n: string) => `${ASSET_BASE}art/tactics/fx/${n}.webp`;

export function Overlays({ ctl }: { ctl: BattleController }) {
  const c = ctl.cutin, s = ctl.stamp, paused = ctl.paused ? 'paused' : '';
  return <div className={`tx-fx ${paused} ${ctl.settings.reduced ? 'calm' : ''}`} aria-live="polite">
    {c && <div key={c.n} className="tx-cutin" data-testid="tx-cutin" style={{ '--tint': c.tint, '--ms': `${c.ms}ms` } as CSSProperties}>
      <div className="band"><img className="speed" src={fx('fx_speed_a')} alt="" draggable={false}/></div>
      <img className="face" src={portraitUrl(c.hero ?? 'kai', c.form ?? 0)} alt="" draggable={false}/>
      <div className="words"><small>{c.sub}</small><b>{c.title}</b></div></div>}
    {s && <div key={s.n} className={`tx-stamp ${s.grade}`} data-testid="tx-stamp" data-grade={s.grade}>{s.grade !== 'miss' && <img src={fx(s.grade === 'perfect' ? 'fx_perfect_a' : 'fx_cue_ring_a')} alt="" draggable={false}/>}<b>{s.grade === 'miss' ? '✕ ' : ''}{s.title}</b><small>{s.sub}</small></div>}
  </div>;
}

/** The window drawn to scale: the good band, the perfect band inside it, and a needle driven by the same clock the press is graded on. */
export function TimingMeter({ ctl, kind }: { ctl: BattleController; kind: 'reaction' | 'attack' }) {
  const needle = useRef<HTMLElement>(null), p = ctl.prompt, scale = p?.scale ?? 1, w = RULES.window;
  const range = kind === 'reaction' ? w.total * scale : (w.attackClose + w.attackPerfect) * scale, centre = kind === 'reaction' ? (w.total * scale) / 2 : w.attackClose * scale;
  useEffect(() => { let raf = 0; const loop = () => { const q = ctl.prompt; if (needle.current) needle.current.style.left = `${Math.min(100, ((q?.live ? q.elapsed : 0) / range) * 100)}%`; raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [ctl, range]);
  const band = (width: number) => ({ left: `${((centre - width / 2) / range) * 100}%`, width: `${(width / range) * 100}%` });
  return <div className={`tx-meter ${p?.live ? 'live' : ''}`} data-testid="tx-meter" aria-hidden="true">
    {kind === 'reaction' && <span className="good" style={band(w.good * scale)}><i>GOOD</i></span>}
    <span className="perfect" style={band((kind === 'reaction' ? w.perfect : w.attackPerfect) * scale)}><i>PERFECT</i></span>
    <u ref={needle}/></div>;
}
