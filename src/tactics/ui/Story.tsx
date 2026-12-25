/** Story presentation: illustrated dialogue scenes (typed line by line, skippable, replayable), chapter title cards and the credits. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { CHAPTERS, CREDITS, type Line, type SceneDef } from '../campaign/story';
import { portraitUrl } from '../presentation/views';
import { Painting } from './Kit';
import { usePad } from './usePad';

const HEROES: Record<string, string> = { KAI: 'kai', REN: 'ren', SORA: 'sora', VEX: 'vex', ASTRA: 'astra' };
const KEEPERS: Record<string, string> = { MIRA: 'mira', OREN: 'oren', ILO: 'ilo', SEF: 'sef', BRAM: 'bram', HESTA: 'hesta' };
const speakerArt = (who: string): string | null =>
  HEROES[who] ? portraitUrl(HEROES[who], 0) : KEEPERS[who] ? `${ASSET_BASE}art/tactics/npc/portrait_${KEEPERS[who]}.webp` : null;
const sceneArt = (key: string) => `${ASSET_BASE}art/tactics/${key.startsWith('map_') ? `maps/${key.slice(4)}` : `story/${key}`}.webp`;
const pretty = (who: string) =>
  who === 'NARRATOR'
    ? ''
    : who
        .split(' ')
        .map(w => w[0] + w.slice(1).toLowerCase())
        .join(' ');

/** keys that move a story on, with the controller's confirm and cancel */
function useAdvance(next: () => void, skip: () => void) {
  const ref = useRef({ next, skip });
  ref.current = { next, skip };
  const press = useCallback((k: string) => {
    const key = k.toLowerCase();
    if (key === 'escape') ref.current.skip();
    else if (key === 'enter' || key === ' ' || key === 'e' || key === 'z' || key === 'arrowright') ref.current.next();
    else return false;
    return true;
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (press(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [press]);
  usePad(k => {
    press(k);
  }, 'Enter');
}

export function Dialogue({
  title,
  place,
  art,
  lines,
  reduced,
  onDone,
  field = false,
}: {
  title: string;
  place?: string;
  art?: string;
  lines: Line[];
  reduced: boolean;
  onDone: () => void /** a short talk over the map instead of a full illustrated scene */;
  field?: boolean;
}) {
  const [i, setI] = useState(0),
    [shown, setShown] = useState(0);
  const line = lines[Math.min(i, lines.length - 1)],
    full = shown >= line.text.length,
    face = speakerArt(line.who);
  useEffect(() => {
    setShown(reduced ? line.text.length : 0);
  }, [i, reduced, line.text]);
  useEffect(() => {
    if (full) return;
    const t = window.setTimeout(() => setShown(s => s + 2), 22);
    return () => window.clearTimeout(t);
  }, [shown, full]);
  const next = () => {
    if (!full) setShown(line.text.length);
    else if (i + 1 < lines.length) setI(i + 1);
    else onDone();
  };
  useAdvance(next, onDone);
  const right =
      line.who === 'REN' || line.who === 'VEX' || line.who === 'THE ANSWER' || (!!KEEPERS[line.who] && lines.some(l => HEROES[l.who])),
    hero = HEROES[line.who];
  return (
    <div
      className={`tm tm-scene ${field ? 'field' : ''} ${reduced ? 'still' : ''}`}
      data-testid="tx-story"
      role="dialog"
      aria-label={title}
      onClick={next}
    >
      {!field && art && (
        <div
          key={art}
          className={`art ${art.startsWith('map_') ? 'map' : ''}`}
          style={{ backgroundImage: `url(${sceneArt(art)})` }}
          aria-hidden="true"
        />
      )}
      {!field && (
        <header>
          <h2>{title}</h2>
          <p>{place}</p>
        </header>
      )}
      <div className={`cast ${right ? 'right' : ''}`} aria-hidden="true" key={line.who}>
        {hero ? <Painting hero={hero} /> : face && <img className="tm-npc" src={face} alt="" draggable={false} />}
      </div>
      <div
        className={`say ${line.who === 'NARRATOR' ? 'narrator' : ''} ${line.who === 'THE ANSWER' ? 'answer' : ''} ${right ? 'right' : ''} ${hero || face ? '' : 'alone'}`}
      >
        {pretty(line.who) && (
          <b className="who" key={line.who}>
            {pretty(line.who)}
          </b>
        )}
        <p aria-live="polite" data-testid="tx-line">
          <span>{line.text.slice(0, shown)}</span>
          <span className="ghost" aria-hidden="true">
            {line.text.slice(shown)}
          </span>
        </p>
        <footer>
          <span className="dots" aria-hidden="true">
            {lines.map((_, k) => (
              <i key={k} className={k <= i ? 'on' : ''} />
            ))}
          </span>
          <button
            type="button"
            className="kz-b"
            onClick={e => {
              e.stopPropagation();
              onDone();
            }}
            data-testid="tx-story-skip"
          >
            Skip <kbd>Esc</kbd>
          </button>
          <button
            type="button"
            className="kz-b primary"
            onClick={e => {
              e.stopPropagation();
              next();
            }}
            data-testid="tx-story-next"
          >
            {i + 1 < lines.length || !full ? 'Next' : 'Continue'}
          </button>
        </footer>
      </div>
    </div>
  );
}
export function SceneView({ scene, reduced, onDone }: { scene: SceneDef; reduced: boolean; onDone: () => void }) {
  return (
    <Dialogue
      key={scene.id}
      title={scene.title}
      place={scene.place}
      art={scene.art}
      lines={scene.lines}
      reduced={reduced}
      onDone={onDone}
    />
  );
}

export function ChapterCard({ n, onDone }: { n: number; onDone: () => void }) {
  const c = CHAPTERS[n - 1];
  useAdvance(onDone, onDone);
  return (
    <div className="tm tm-chapter" data-testid="tx-chapter" role="dialog" aria-label={`Chapter ${n}: ${c.name}`}>
      <div className="art" style={{ backgroundImage: `url(${sceneArt(c.art)})` }} aria-hidden="true" />
      <section>
        <small>
          Chapter {n} of {CHAPTERS.length}
        </small>
        <h1>{c.name}</h1>
        <p>{c.blurb}</p>
        <button type="button" className="kz-b primary" onClick={onDone} autoFocus data-testid="tx-chapter-go">
          Begin
        </button>
      </section>
    </div>
  );
}
export function Credits({ onDone, reduced }: { onDone: () => void; reduced: boolean }) {
  useAdvance(onDone, onDone);
  return (
    <div className={`tm tm-credits ${reduced ? 'still' : ''}`} data-testid="tx-credits" role="dialog" aria-label="Credits">
      <div className="art" style={{ backgroundImage: `url(${sceneArt('key_end2')})` }} aria-hidden="true" />
      <div className="roll">
        <div>
          {CREDITS.map(([head, names], i) => (
            <section key={i}>
              {head && <h3>{head}</h3>}
              {names.map(x => (
                <p key={x}>{x}</p>
              ))}
            </section>
          ))}
        </div>
      </div>
      <button type="button" className="kz-b primary" onClick={onDone} data-testid="tx-credits-done">
        Return to the sanctuary
      </button>
    </div>
  );
}
