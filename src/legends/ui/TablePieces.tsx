/** The furniture of the duel table: player medallions with their energy, the history strip, the one big turn button and the aiming arrow. */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { isPainted, PAINTED_HEROES } from '../../characters/painted';
import { CARD } from '../content/cards';
import { ART } from '../content/artList';
import { RULES, type Side, type ViewPlayer } from '../core/types';
import { SH, SW } from '../presentation/layout';
import { YOU, type Feed } from '../presentation/controller';
import { CardArt } from './Card';
import { artUrl, lgArt } from './Kit';
import { arrow, type Pt } from './tableMath';

export const tableArt = (name: string) => artUrl(`table/${name}`);
/** each hero brings its own table; a hero without a painting plays on the first one */
export const tableOf = (hero: string) => `table_${isPainted(hero) ? hero : PAINTED_HEROES[0]}`;
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

type Seat = Pick<ViewPlayer, 'core' | 'energy' | 'maxEnergy' | 'reserve' | 'handCount' | 'deckCount'>;
/** One player: portrait, Core number in the socket, a ring of remaining Core, energy crystals and reserve. */
export function Medallion({
  side,
  seat,
  name,
  face,
  token,
  threat,
  lethal,
}: {
  side: Side;
  seat: Seat;
  name: string;
  face: { url: string; at: string; zoom: string };
  token: 'ready' | 'spent' | null;
  threat: number;
  lethal: boolean;
}) {
  const you = side === YOU,
    core = Math.max(0, seat.core),
    many = Math.max(6, seat.maxEnergy);
  return (
    <div
      role="group"
      className={`lg-player ${you ? 'you' : 'them'}`}
      data-testid={`lg-player-${side}`}
      aria-label={`${you ? 'You' : 'Opponent'}: Core ${core}, energy ${seat.energy} of ${seat.maxEnergy}, reserve ${seat.reserve}, ${seat.handCount} cards in hand, ${seat.deckCount} in deck`}
    >
      <div className="lg-plate">
        <strong>
          <span>{name}</span>
          {token && (
            <img
              className={`token ${token}`}
              src={tableArt('tb_attack')}
              alt=""
              title={token === 'spent' ? 'Attack token spent' : 'Holds the attack token'}
              draggable={false}
            />
          )}
        </strong>
        <span className={`lg-life ${core <= 8 ? 'low' : ''}`} title={`Core health ${core} of ${RULES.core}`}>
          <img src={lgArt('rs_core')} alt="" draggable={false} />
          <span className="bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (core / RULES.core) * 100)}%` }} />
            {threat > 0 && (
              <u
                style={{
                  left: `${Math.min(100, (Math.max(0, core - threat) / RULES.core) * 100)}%`,
                  width: `${(Math.min(threat, core) / RULES.core) * 100}%`,
                }}
              />
            )}
          </span>
          <b>
            {core}
            <small>/{RULES.core}</small>
          </b>
        </span>
        <span className="lg-energy" title="Energy">
          <b data-testid={`lg-energy-${side}`}>
            {seat.energy}/{seat.maxEnergy}
          </b>
          <span className="gems">
            {seq(many).map(i => (
              <u key={i} className={i < seat.energy ? 'on' : i < seat.maxEnergy ? '' : 'none'} style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
        </span>
        <span className="lg-reserve" title="Reserve energy: Techniques only">
          RESERVE
          <span className="gems">
            {seq(RULES.reserveMax).map(i => (
              <u key={i} className={i < seat.reserve ? 'on' : ''} />
            ))}
          </span>
        </span>
      </div>
      <b className={`lg-core ${core <= 8 ? 'low' : ''}`} data-testid={`lg-core-${side}`}>
        <i
          className="face"
          aria-hidden="true"
          style={{ backgroundImage: `url(${face.url})`, backgroundPosition: face.at, backgroundSize: face.zoom }}
        />
        <i className="life" aria-hidden="true" style={{ '--life': Math.min(1, core / RULES.core) } as CSSProperties} />
        <img src={tableArt(you ? 'tb_ring' : 'tb_ring_foe')} alt="" draggable={false} />
        <span key={core}>{core}</span>
        {threat > 0 && (
          <em className={lethal ? 'lethal' : ''}>
            −{threat}
            {lethal ? ' LETHAL' : ''}
          </em>
        )}
      </b>
    </div>
  );
}

const GLYPH: Record<Feed['kind'], string> = { play: '', attack: '⚔', pass: '»', grow: '✦', round: '', arrive: '!' };
/** What has happened, newest first, as small pictures. Pointing at one tells the whole step; pressing any opens the full log. */
export function History({ feed, log, onOpen }: { feed: readonly Feed[]; log: readonly string[]; onOpen: () => void }) {
  const [tip, setTip] = useState<number | null>(null),
    list = feed
      .filter(f => f.kind !== 'pass')
      .slice(-6)
      .reverse(),
    shown = list.find(f => f.key === tip);
  return (
    <div className="lg-feed" data-testid="lg-feed">
      {list.map(f => (
        <button
          key={f.key}
          type="button"
          className={`${f.side === YOU ? 'you' : 'them'} ${f.kind}`}
          onClick={onOpen}
          onMouseEnter={() => setTip(f.key)}
          onMouseLeave={() => setTip(null)}
          onFocus={() => setTip(f.key)}
          onBlur={() => setTip(null)}
          aria-label={[f.text, ...f.more].join('. ')}
        >
          {f.card ? <CardArt card={f.card} /> : f.kind === 'round' ? <b>{f.text.match(/\d+/)?.[0]}</b> : null}
          {GLYPH[f.kind] && (
            <i aria-hidden="true" className={f.card ? '' : 'solo'}>
              {GLYPH[f.kind]}
            </i>
          )}
        </button>
      ))}
      {log.length > 0 && (
        <button type="button" className="all" onClick={onOpen} data-testid="lg-history-open" aria-label="Full duel log">
          LOG
        </button>
      )}
      {shown && (
        <div className={`lg-feed-tip ${shown.side === YOU ? 'you' : 'them'}`} style={{ '--n': list.indexOf(shown) } as CSSProperties}>
          <b>{shown.text}</b>
          {shown.more.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </div>
      )}
      <ul className="lg-sr" aria-live="polite" data-testid="lg-log">
        {log.slice(-5).map((l, i) => (
          <li key={log.length - 5 + i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

export type TurnMode = 'pass' | 'end' | 'answer' | 'play' | 'attack' | 'block' | 'grow' | 'choose' | 'wait';
/** The one button that moves the duel on. Its colour and words always say what pressing it does now. */
export function TurnButton({
  mode,
  title,
  cost,
  note,
  onClick,
  testId,
  label,
  hotkey,
  disabled,
}: {
  mode: TurnMode;
  title: string;
  cost?: number;
  note?: string;
  onClick?: () => void;
  testId: string;
  label: string;
  hotkey?: string;
  disabled?: boolean;
}) {
  const long = Math.max(...title.split(' ').map(w => w.length)),
    rows = title.split(' ').length;
  return (
    <button
      type="button"
      className={`lg-turn ${mode}`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      aria-label={label}
      title={label}
      {...(mode === 'wait' ? {} : { 'data-pad-default': true })}
    >
      <i className="glass" aria-hidden="true" />
      <img src={tableArt('tb_turn')} alt="" draggable={false} />
      <span className="words" style={{ '--fs': Math.min(26, 128 / Math.max(5, long), rows > 2 ? 17 : 26) } as CSSProperties}>
        <b>{title}</b>
        {cost !== undefined && (
          <em className="cost">
            {cost}
            <img src={tableArt('tb_gem')} alt="" draggable={false} />
          </em>
        )}
        {note && <small>{note}</small>}
      </span>
      {hotkey && !disabled && <kbd>{hotkey}</kbd>}
    </button>
  );
}

/** A small round action beside the turn button. */
export function RoundAction({
  art,
  pic,
  sign,
  hint,
  count,
  text,
  hotkey,
  tone,
  onClick,
  testId,
  cancel,
}: {
  art?: string;
  /** a round picture set into the ring, instead of a finished medal */ pic?: string;
  sign?: 'cross' | 'skip';
  hint?: string;
  /** how often it can still be used */ count?: number;
  text: string;
  hotkey?: string;
  tone: string;
  onClick: () => void;
  testId: string;
  cancel?: boolean;
}) {
  return (
    <button
      type="button"
      className={`lg-act ${tone}`}
      onClick={onClick}
      data-testid={testId}
      title={`${hint ?? text.charAt(0) + text.slice(1).toLowerCase()}${hotkey ? ` (${hotkey})` : ''}`}
      {...(cancel ? { 'data-pad-cancel': true } : {})}
    >
      {art && <img src={tableArt(art)} alt="" draggable={false} />}
      {(pic || sign) && (
        <i className={`coin ${sign ?? ''}`} aria-hidden="true">
          {pic && <img src={pic} alt="" draggable={false} />}
        </i>
      )}
      {count !== undefined && <em>{count}</em>}
      <span>
        {text}
        {hotkey && !art && <kbd>{hotkey === 'Esc' ? 'ESC' : hotkey}</kbd>}
      </span>
    </button>
  );
}

/** The arrow that follows the pointer while a target is being chosen. It locks onto a legal target and is drawn without re-rendering the table. */
export function Aim({
  from,
  legal,
  tone,
  stage,
}: {
  from: Pt;
  legal: Readonly<Record<string, Pt>>;
  tone: string;
  stage: RefObject<HTMLElement | null>;
}) {
  const body = useRef<SVGPathElement>(null),
    live = useRef({ from, legal });
  live.current = { from, legal };
  useEffect(() => {
    let frame = 0,
      last: { x: number; y: number } | null = null;
    const draw = () => {
      frame = 0;
      const el = stage.current,
        r = el?.getBoundingClientRect();
      if (!r || !last || !body.current) return;
      const over = document.elementFromPoint(last.x, last.y)?.closest<HTMLElement>('[data-drop]')?.dataset.drop,
        lock = over ? live.current.legal[over] : undefined;
      const to = lock ?? { x: ((last.x - r.left) / r.width) * SW, y: ((last.y - r.top) / r.height) * SH };
      body.current.setAttribute('d', arrow(live.current.from, to, 18));
      body.current.classList.toggle('lock', !!lock);
    };
    const move = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      frame ||= requestAnimationFrame(draw);
    };
    window.addEventListener('pointermove', move);
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
    };
  }, [stage]);
  return (
    <svg className={`lg-aim ${tone}`} viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true" data-testid="lg-aim">
      <path ref={body} />
    </svg>
  );
}

/** the portrait of a seat: a champion's face, an adventure boss, or the encounter's own unit */
export const faceOf = (hero: string | null, boss?: string | null, unit?: string | null) =>
  boss
    ? { url: artUrl(boss), at: '50% 14%', zoom: '190%' }
    : hero && isPainted(hero)
      ? { url: tableArt(`pt_${hero}`), at: '50% 40%', zoom: '104%' }
      : {
          url: artUrl(
            `cards/${unit ? (CARD[unit].base ?? unit) : hero && ART.has(`${hero}_champion`) ? `${hero}_champion` : 'n_sovereign'}`,
          ),
          at: '50% 18%',
          zoom: '150%',
        };
