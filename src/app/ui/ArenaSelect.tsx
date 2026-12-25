import { useRef, useState, type CSSProperties } from 'react';
import { ARENAS, ARENA_IDS, type ArenaId } from '../../content/arenas';
import { ASSET_BASE } from '../assetBase';
import { Cta, Frame } from './b29/Kit';
import '../arena-select.css';

export const arenaCardUrl = (id: ArenaId) => `${ASSET_BASE}${ARENAS[id].artDir}/card.png`;
const scenic = (id: ArenaId) => `art/menu/arena-${id}.webp`;
interface Props {
  selected: ArenaId;
  onSelect: (id: ArenaId) => void;
  onBack: () => void;
  allowed?: readonly ArenaId[] /** arenas the current mode cannot use stay visible; choosing one offers the mode that does (mode id, arena) */;
  onSwitchMode?: (mode: 'classic' | 'fracture_expedition', arena: ArenaId) => void;
}
const ACCENT: Record<ArenaId, string> = {
  gloam: '#5fe6e0',
  ashen: '#ff8a4a',
  aetherfall: '#ffd98a',
  paradox: '#c58bff',
  seam: '#8fe3ff',
  archive: '#b9a8d8',
};
const REALM = (id: ArenaId) => id === 'aetherfall' || id === 'paradox';
const cover = (n: number) => (n <= 4 ? 'Open ground' : n <= 7 ? 'Some cover' : 'Plenty of cover');
const preview = (id: ArenaId) => {
  const a = ARENAS[id];
  return `url(${arenaCardUrl(id)}), ${a.procedural ? `linear-gradient(160deg, ${a.palette!.sky}, ${a.palette!.floorB} 55%, ${a.palette!.accent})` : 'linear-gradient(#0b131d, #0b131d)'}`;
};

/** Arena choice: the inspected arena is the screen (its scenic art, name, hazard and rules), the destinations are a strip of illustrated cards beneath it. Selecting applies at once (and is saved); an arena the current mode cannot use is inspected first and only switches the mode when you say so. Arrow keys move focus and selection together inside the strip. */
export function ArenaSelect({ selected, onSelect, onBack, allowed, onSwitchMode }: Props) {
  const fits = (id: ArenaId) => !allowed || allowed.includes(id);
  const [peek, setPeek] = useState<ArenaId | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = peek ?? selected,
    cur = ARENAS[shown],
    hz = cur.hazard,
    accent = ACCENT[shown],
    ok = fits(shown),
    other = REALM(shown) ? ('fracture_expedition' as const) : ('classic' as const);
  const choose = (id: ArenaId) => {
    if (fits(id)) {
      setPeek(null);
      onSelect(id);
    } else setPeek(id);
  };
  const open = ARENA_IDS.filter(id => ARENAS[id].unlocked);
  const arrows = (e: React.KeyboardEvent) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : e.key === 'Home'
            ? -99
            : e.key === 'End'
              ? 99
              : 0;
    if (!d) return;
    const at = open.indexOf((document.activeElement as HTMLElement | null)?.dataset.arena as ArenaId),
      i = at < 0 ? open.indexOf(shown) : at,
      n = open[Math.max(0, Math.min(open.length - 1, i + d))];
    if (!n) return;
    e.preventDefault();
    choose(n);
    strip.current?.querySelector<HTMLElement>(`[data-arena="${n}"]`)?.focus();
  };
  const facts: [string, string][] = [
    ['Rhythm', `A strike roughly every ${hz.intervalStart}s, tightening to ${hz.intervalEnd}s as the run goes on`],
    ['Ground', cover(cur.solids.length)],
    ['Runs', REALM(shown) ? 'Fracture Expedition' : 'Classic, Endless, Boss Rush and challenges'],
  ];
  return (
    <Frame
      testId="arena-select"
      className="b29-arena"
      eyebrow="Projection chamber"
      title="Where does the fracture open?"
      onBack={onBack}
      accent={accent}
      bg={scenic(shown)}
      lit
      hints={[
        { key: '←→', pad: 'D-PAD', label: 'CHOOSE' },
        { key: 'ENTER', pad: 'A', label: 'CONFIRM' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
    >
      <section className="asx-detail" aria-live="polite" key={shown}>
        <div className="asx-text">
          <p className="asx-kind">
            {cur.difficulty === 'REALM' ? 'Expedition realm' : 'Classic arena'} · {cur.mood.map(m => m.toLowerCase()).join(', ')}
          </p>
          <h3>{cur.name}</h3>
          <p className="asx-blurb">{cur.blurb}</p>
          <div className="asx-haz">
            <b>{hz.name}</b>
            <span>{cur.hazardCue.replace(/^[A-Z ]+:\s*/, '').replace(/^./, c => c.toUpperCase())}</span>
          </div>
          <dl className="asx-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!ok && (
            <p className="asx-warn" role="status">
              This arena belongs to {other === 'classic' ? 'Classic runs' : 'Fracture Expedition'}. Switching changes your mode to{' '}
              {other === 'classic' ? 'Classic' : 'Fracture Expedition'}; your hero, boon and seed stay as they are.
            </p>
          )}
        </div>
      </section>
      <div className="asx-foot">
        <div className="asx-strip" role="radiogroup" aria-label="Arena" ref={strip} onKeyDown={arrows}>
          {ARENA_IDS.map(id => {
            const a = ARENAS[id],
              fit = fits(id),
              on = id === selected && fit,
              look = id === shown;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!a.unlocked}
                data-arena={id}
                data-testid={`arena-card-${id}`}
                data-fit={fit ? 'yes' : 'no'}
                data-pad-default={on ? '' : undefined}
                className={`asx-card ${on ? 'on' : ''} ${look ? 'look' : ''} ${a.unlocked ? '' : 'locked'} ${fit ? '' : 'other'}`}
                style={{ '--c': ACCENT[id] } as CSSProperties}
                onClick={() => choose(id)}
                onDoubleClick={() => {
                  if (fit) {
                    onSelect(id);
                    onBack();
                  }
                }}
              >
                <span className="asx-thumb" style={{ backgroundImage: preview(id) }} aria-hidden="true" />
                <span className="asx-shade" aria-hidden="true" />
                <span className="asx-name">
                  <b>{a.name}</b>
                  <span className="asx-state">
                    {!a.unlocked
                      ? 'Locked'
                      : !fit
                        ? REALM(id)
                          ? 'For Expedition runs'
                          : 'For Classic runs'
                        : on
                          ? 'Selected'
                          : a.mood
                              .slice(0, 2)
                              .map(m => m.charAt(0) + m.slice(1).toLowerCase())
                              .join(' · ')}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="asx-act">
          {ok ? (
            <Cta onClick={onBack} testId="arena-confirm" sub={cur.name}>
              Confirm
            </Cta>
          ) : (
            <Cta
              onClick={() => {
                setPeek(null);
                onSwitchMode?.(other, shown);
              }}
              testId="arena-switch"
              sub={`Switch to ${other === 'classic' ? 'Classic' : 'Fracture Expedition'}`}
            >
              Use this arena
            </Cta>
          )}
        </div>
      </div>
    </Frame>
  );
}
