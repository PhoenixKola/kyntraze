import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { StoryBeat } from '../../b22/story';
import { ModalX } from './Chrome';
import { heroPainting } from '../../presentation/forms/heroArt';
import { ASSET_BASE } from '../assetBase';

interface Props {
  beat: StoryBeat;
  onDone: () => void;
  doneLabel?: string;
}
const ACC: Record<string, string> = {
  KAI: '#ffab4a',
  REN: '#ff4a5c',
  SORA: '#5eb6ff',
  VEX: '#a982ff',
  OATHKEEPER: '#e9c27a',
  NARRATOR: '#9fe6e0',
};
const artUrl = (a: string) => `${ASSET_BASE}${a.includes('/') ? a : `art/b22/${a}.jpg`}`;
/** a hero stands in the scene as the full painting of the form the beat asks for; anyone else brings a portrait */
const standing = (who: string, portrait?: string) => {
  const m = portrait?.match(/(\w+)-portrait-(?:f(\d)|base)/),
    art = heroPainting(m?.[1] ?? who.toLowerCase(), Number(m?.[2] ?? 0));
  return art
    ? { src: art.src, px: false }
    : portrait
      ? { src: `${ASSET_BASE}${portrait.includes('/') ? portrait : `art/b22/${portrait}.png`}`, px: true }
      : null;
};
const title = (s: string) =>
  s
    .replace(/[\p{L}’']+/gu, w => (/^[IVX]+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()))
    .replace(/(?<=[\p{L}’'] )(Of|The|And|In|A|To|Is)(?= )/gu, w => w.toLowerCase());
/** Story scene: full-bleed illustrated backdrop with slow parallax, speaker portraits that light up when they talk, a caption box. Advance with Enter / Space / click / pad A, step back with Left / Backspace, skip all with Esc / pad B. Reduced motion: no drift, no slide. Used for Vex's Trial and the Fracture Chronicles. */
export function StoryPanel({ beat, onDone, doneLabel = 'Continue' }: Props) {
  const [i, setI] = useState(0),
    last = i >= beat.lines.length - 1;
  const next = () => (last ? onDone() : setI(i + 1)),
    back = () => setI(n => Math.max(0, n - 1));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onDone();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        next();
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        back();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true); // capture: a scene owns Esc / Enter while it is open (the run behind it must not pause or react)
  });
  const line = beat.lines[i];
  const cast = useMemo(
    () => [...new Set(beat.lines.map(l => l.who))].map(who => ({ who, art: standing(who, beat.portraits?.[who]) })).filter(c => c.art),
    [beat],
  );
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const move = (e: React.PointerEvent<HTMLElement>) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  return (
    <main
      className={`sc ${reduced ? 'calm' : ''}`}
      data-testid="story-panel"
      role="dialog"
      aria-modal="true"
      aria-label={title(beat.title)}
      onClick={next}
      onPointerMove={move}
      style={{ '--c': ACC[line.who] ?? '#e0a24a' } as CSSProperties}
    >
      {beat.art && <div className="sc-bg" style={{ backgroundImage: `url(${artUrl(beat.art)})` }} aria-hidden="true" />}
      {cast.map((c, n) => (
        <div key={c.who} className={`sc-who ${n % 2 ? 'r' : 'l'} ${c.who === line.who ? '' : 'dim'}`} aria-hidden="true">
          <img
            className={c.art!.px ? 'px' : ''}
            src={c.art!.src}
            alt=""
            draggable={false}
            onError={e => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
      ))}
      <div className="sc-shade" aria-hidden="true" />
      <ModalX onClose={onDone} label="Skip story" />
      <header className="sc-head">
        <h2>{title(beat.title)}</h2>
        <small>{beat.place}</small>
      </header>
      <footer className="sc-foot">
        <div className={`sc-box ${line.who === 'NARRATOR' ? 'tells' : ''}`} aria-live="polite" key={i}>
          {line.who !== 'NARRATOR' && <b>{title(line.who)}</b>}
          <p>{line.text}</p>
        </div>
        <div className="sc-pips" role="img" aria-label={`${i + 1} of ${beat.lines.length}`}>
          {beat.lines.map((_, n) => (
            <i key={n} className={n <= i ? 'on' : ''} />
          ))}
        </div>
        <div className="sc-acts">
          <button
            type="button"
            className="b29-quiet"
            data-testid="story-back"
            disabled={i === 0}
            onClick={e => {
              e.stopPropagation();
              back();
            }}
          >
            Back
          </button>
          <button
            type="button"
            className="b29-quiet"
            data-testid="story-skip"
            data-pad-cancel
            onClick={e => {
              e.stopPropagation();
              onDone();
            }}
          >
            Skip
          </button>
          <button
            type="button"
            className="b29-cta"
            data-testid="story-next"
            data-pad-default
            onClick={e => {
              e.stopPropagation();
              next();
            }}
          >
            <b>{last ? doneLabel : 'Next'}</b>
          </button>
        </div>
      </footer>
    </main>
  );
}
