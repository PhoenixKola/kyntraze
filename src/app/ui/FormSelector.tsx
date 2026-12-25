import type { CSSProperties } from 'react';
import '../gallery.css';
import { ASSET_BASE } from '../assetBase';
import { galleryForm } from './formGallery';

interface Props {
  hero?: string;
  open: boolean;
  pick: number;
  choices: number[];
  left: number;
  max?: number;
  drive?: number;
  pad: boolean;
  reduced?: boolean;
  fallback: (form: number) => { name: string; portrait: string; accent: string };
  onHover: (f: number) => void;
  onChoose: (f: number) => void;
}
const Key = ({ k, pad }: { k: string; pad?: boolean }) => <kbd className={`keycap ${pad ? 'pad-key' : ''}`}>{k}</kbd>;
const PAD_KEY: Record<string, string> = { Q: 'X', E: 'RB', R: 'LB', V: 'RS', P: '' };

/** The Ascendant Gallery: the transform picker. Opens the instant F is pressed with several forms ready; the run is frozen while it is open.
 *  Keys: 1..N start a form, A / D (or arrows) move, F / Enter / Space confirm, Esc cancels; pad: D-PAD or stick, Y / A confirm, B cancels.
 *  Double-tap F = the remembered form. The rail is the sim's real remaining selector time. */
export function FormSelector({
  hero = 'kai',
  open,
  pick,
  choices,
  left,
  max = 4,
  drive,
  pad,
  reduced,
  fallback,
  onHover,
  onChoose,
}: Props) {
  if (!open) return null;
  const n = choices.length;
  return (
    <div
      className={`fg n${n} ${reduced ? 'calm' : ''}`}
      data-testid="form-selector"
      data-hero={hero}
      role="listbox"
      aria-label="Choose your form"
    >
      <div className="fg-veil" aria-hidden="true" />
      <header className="fg-head">
        <p className="fg-eyebrow">Ascend</p>
        <h2 className="fg-title">Choose your form</h2>
        {drive !== undefined && (
          <span className="fg-drive">
            Drive <b>{Math.floor(drive)}%</b>
          </span>
        )}
        <i className="fg-rail" aria-hidden="true">
          <u style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / max))})` }} />
        </i>
      </header>
      <div className="fg-stage">
        {choices.map((c, i) => {
          const g = galleryForm(hero, c, fallback(c)),
            on = c === pick;
          return (
            <button
              key={c}
              type="button"
              role="option"
              aria-selected={on}
              aria-label={`${i + 1}: ${g.name}, ${g.cost}`}
              className={`fg-form m-${g.motif} ${on ? 'on' : ''}`}
              data-testid={`form-opt-${c}`}
              style={{ '--e0': g.env[0], '--e1': g.env[1], '--e2': g.env[2], '--i': i } as CSSProperties}
              onMouseEnter={() => onHover(c)}
              onClick={() => onChoose(c)}
            >
              <span className="fg-env" aria-hidden="true" />
              <span className="fg-art" aria-hidden="true">
                {g.art ? (
                  <img src={`${ASSET_BASE}ui/gallery/${g.art}.webp`} alt="" draggable={false} />
                ) : (
                  <img className="fg-port" src={`${ASSET_BASE}${g.portrait}`} alt="" draggable={false} />
                )}
              </span>
              <span className="fg-seam" aria-hidden="true" />
              <span className="fg-info">
                <span className="fg-top">
                  <span className="fg-num">{i + 1}</span>
                  <b className="fg-name">{g.name}</b>
                  {on && <em className="fg-sel">Selected</em>}
                </span>
                <span className="fg-meta">
                  <span className="fg-cost">{g.cost}</span>
                  {g.line && <span className="fg-line">{g.line}</span>}
                </span>
                {g.moves.length > 0 && (
                  <span className="fg-moves">
                    {g.moves.map(m => (
                      <span key={m.key + m.name} className={`fg-move k-${m.key}`}>
                        <kbd>{m.key === 'P' ? 'Passive' : pad ? PAD_KEY[m.key] : m.key}</kbd>
                        {m.name}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <footer className="fg-hint">
        <span>
          <Key k={choices.map((_, i) => i + 1).join(' ')} />
          Pick
        </span>
        <span>
          <Key k={pad ? 'D-PAD' : 'A D'} pad={pad} />
          Move
        </span>
        <span>
          <Key k={pad ? 'Y' : 'F'} pad={pad} />
          Confirm
        </span>
        <span>
          <Key k={pad ? 'B' : 'Esc'} pad={pad} />
          Cancel
        </span>
      </footer>
    </div>
  );
}
