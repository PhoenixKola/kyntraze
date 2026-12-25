import { useSyncExternalStore, type CSSProperties } from 'react';
import { PAINTED, formArtUrl } from '../presentation/forms/forms';
import { formReveal } from './revealStore';
import './formReveal.css';

/** Draws the current painted transformation (revealStore.ts). Never takes a click or a key. */
export function FormReveal() {
  const s = useSyncExternalStore(formReveal.subscribe, formReveal.get);
  if (!s) return null;
  const f = PAINTED[s.id],
    back = formArtUrl(s.id, 'back'),
    hero = formArtUrl(s.id, 'hero');
  return (
    <div
      key={s.n}
      className={`fr ${s.mode} t${f.tier} ${s.calm ? 'calm' : ''} ${s.leaving ? 'leaving' : ''}`}
      data-testid="form-reveal"
      data-form={s.id}
      data-mode={s.mode}
      style={
        {
          '--c': f.main,
          '--hot': f.hot,
          '--deep': f.deep,
          '--ex': f.eyes[0],
          '--ey': f.eyes[1],
          '--len': Math.max(...f.name.map(w => w.length)),
        } as CSSProperties
      }
    >
      <div className="fr-cut">
        <img className="fr-back" src={back} alt="" draggable={false} />
        <i className="fr-rays" />
        <img className={`fr-hero ${s.id}`} src={hero} alt="" draggable={false} />
        <i className="fr-shade" />
        <div className="fr-words" role="status">
          <small>
            <b>{f.who}</b>
            <span>{f.stage ? 'I'.repeat(f.stage) : 'FUSION'}</span>
          </small>
          <strong role="img" aria-label={f.name.join(' ')}>
            {f.name.map((w, i) => (
              <span key={w} aria-hidden="true" style={{ '--i': i } as CSSProperties}>
                <em>{w}</em>
              </span>
            ))}
          </strong>
          <p>{f.line}</p>
        </div>
      </div>
      <i className="fr-edge a" />
      <i className="fr-edge b" />
      <i className="fr-flash" />
    </div>
  );
}
