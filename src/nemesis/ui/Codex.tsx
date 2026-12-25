import { useEffect, useRef } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { RIVALS } from '../rivals';
import { FEATS, FEAT_INFO, crestsOf, recordOf, type NemesisProfile } from '../ledger';
import type { RivalId } from '../types';

const ROLE: Record<string, string> = {
  basic: 'Basic',
  offense: 'Offence',
  defense: 'Defence',
  assist: 'Companion assist',
  ultimate: 'Ultimate',
  fusion: 'Fusion',
};
/** Rival codex: the lore and forms are always readable; the move notes, counters and the fusion write-up open with the first defeat (display only, never a power-up). */
export function RivalCodex({ id, nem, all, onClose }: { id: RivalId; nem: NemesisProfile; all: boolean; onClose: () => void }) {
  const r = RIVALS[id],
    rec = recordOf(nem, id),
    c = crestsOf(nem, id),
    open = c.codex || all,
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  const style = {
    '--rv-p': r.palette.primary,
    '--rv-s': r.palette.secondary,
    '--rv-a': r.palette.accent,
    '--rv-g': r.palette.glow,
  } as React.CSSProperties;
  return (
    <div
      className="rv-codex"
      role="dialog"
      aria-modal="true"
      aria-label={`${r.name} codex`}
      data-testid="rival-codex"
      style={style}
      ref={ref}
      tabIndex={-1}
    >
      <div className="rvc-art">
        <img src={`${ASSET_BASE}art/rivals/${id}/keyart.webp`} alt="" draggable={false} />
        <i className="rvc-fade" />
      </div>
      <div className="rvc-body">
        <header>
          <img className="rvc-crest" src={`${ASSET_BASE}art/rivals/${id}/crest.webp`} alt="" draggable={false} />
          <div>
            <h2>{r.name}</h2>
            <p>{r.title}</p>
          </div>
          <button type="button" className="rvc-x" onClick={onClose} data-testid="codex-close" aria-label="Close codex">
            ✕
          </button>
        </header>
        <p className="rvc-lore">{r.lore}</p>
        <h3>Forms</h3>
        <ol className="rvc-forms">
          {r.forms.map((f, i) => (
            <li key={f}>
              <img src={`${ASSET_BASE}art/rivals/${id}/portrait${i}.webp`} alt="" draggable={false} />
              <b>{f}</b>
              <small>{r.phaseTips[i]}</small>
            </li>
          ))}
        </ol>
        <h3>{r.companion.name}</h3>
        <p className="rvc-line">
          Bonded companion. It acts only through a telegraphed assist, can be interrupted, and fuses with {r.name.split(',')[0]} once, late
          in the second transformation.
        </p>
        <h3>Techniques {open ? '' : '· sealed'}</h3>
        {open ? (
          <ul className="rvc-moves">
            {r.moves.map(m => (
              <li key={m.id}>
                <b>{m.name}</b>
                <em>{ROLE[m.role]}</em>
                <span>{m.tip}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rvc-locked">Defeat {r.name.split(',')[0]} once to open the technique notes and counters.</p>
        )}
        <h3>Feats</h3>
        <ul className="rvc-feats">
          {FEATS.map(f => (
            <li key={f} className={rec.feats[f] ? 'on' : ''}>
              <b>
                {rec.feats[f] ? '◆' : '◇'} {FEAT_INFO[f].name}
              </b>
              <span>{FEAT_INFO[f].rule}</span>
            </li>
          ))}
        </ul>
        <p className="rvc-rec">
          Defeated {rec.wins[0] + rec.wins[1]} · Veteran crest {c.crest ? 'earned' : 'not yet'} · Banner{' '}
          {c.banner ? 'earned' : 'needs three feats'}
        </p>
      </div>
    </div>
  );
}
