/** The screen-space moments over the stage: the portrait cut-in and the verdict stamp. They read the controller; they decide nothing. */
import type { CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { portraitUrl } from '../presentation/views';
import type { BattleController } from '../presentation/BattleController';

const fx = (n: string) => `${ASSET_BASE}art/tactics/fx/${n}.webp`;

export function Overlays({ ctl }: { ctl: BattleController }) {
  const c = ctl.cutin,
    s = ctl.stamp,
    paused = ctl.paused ? 'paused' : '';
  return (
    <div className={`tx-fx ${paused} ${ctl.settings.reduced ? 'calm' : ''}`} aria-live="polite">
      {c && (
        <div key={c.n} className="tx-cutin" data-testid="tx-cutin" style={{ '--tint': c.tint, '--ms': `${c.ms}ms` } as CSSProperties}>
          <div className="band">
            <img className="speed" src={fx('fx_speed_a')} alt="" draggable={false} />
          </div>
          <img className="face" src={portraitUrl(c.hero ?? 'kai', c.form ?? 0)} alt="" draggable={false} />
          <div className="words">
            <small>{c.sub}</small>
            <b>{c.title}</b>
          </div>
        </div>
      )}
      {s && (
        <div key={s.n} className={`tx-stamp ${s.grade}`} data-testid="tx-stamp" data-grade={s.grade}>
          {s.grade !== 'miss' && <img src={fx(s.grade === 'perfect' ? 'fx_perfect_a' : 'fx_cue_ring_a')} alt="" draggable={false} />}
          <b>
            {s.grade === 'miss' ? '✕ ' : ''}
            {s.title}
          </b>
          <small>{s.sub}</small>
        </div>
      )}
    </div>
  );
}
