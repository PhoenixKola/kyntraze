/** The duel log: a round at a time, each step with its card, who did it, and under it what it changed. The latest is at the bottom, where the log opens. */
import { useLayoutEffect, useRef } from 'react';
import { CARD } from '../../content/cards';
import type { Side } from '../../core/types';
import { YOU, type DuelController } from '../../presentation/controller';
import type { Chapter, Fact, Step } from '../../presentation/tale';
import { CardArt } from '../Card';
import { Dialog, artUrl, lgArt } from '../Kit';
import { tableArt } from '../TablePieces';
import type { Duel } from './useDuel';

const side = (s: Side) => (s === YOU ? 'you' : 'them');
function Change({ f, onRead }: { f: Fact; onRead: (card: string) => void }) {
  const name = `${f.side === YOU ? 'Your' : 'Enemy'} ${f.card ? CARD[f.card].name : 'Core'}`,
    pic = f.card ? <CardArt card={f.card} /> : <img src={lgArt('rs_core')} alt="" draggable={false} />;
  return (
    <li className={`${side(f.side)} ${f.fate ?? ''}`}>
      {f.card ? (
        <button type="button" className="pic" onClick={() => onRead(f.card!)} aria-label={`Read ${CARD[f.card].name}`}>
          {pic}
        </button>
      ) : (
        <span className="pic">{pic}</span>
      )}
      <b>{name}</b>
      {f.to !== null && f.from !== null && f.from !== f.to && (
        <span className={`hp ${f.to < f.from ? 'less' : 'more'}`}>
          {f.from} <i aria-hidden="true">→</i>
          <span className="lg-sr"> to </span> {f.to}
          <small> health</small>
        </span>
      )}
      {f.notes.map(n => (
        <span key={n} className="note">
          {n}
        </span>
      ))}
      {f.fate && (
        <strong>
          {f.fate === 'falls' && <img src={tableArt('tb_skull')} alt="" draggable={false} />}
          {f.fate === 'falls' ? 'Destroyed' : 'Returned to hand'}
        </strong>
      )}
    </li>
  );
}
/** the picture of a step that is about no card */
function stepPicture(s: Told) {
  if (s.kind === 'pass') return s.both ? artUrl('ui/turns') : lgArt('ac_pass');
  if (s.title === 'Start of the round') return artUrl('relics/dial');
  return artUrl('ui/surge');
}
const WORD: [RegExp, () => string][] = [
  [/^Opponent drew|^Their hand/, () => lgArt('back_foe')],
  [/^You drew/, () => lgArt('back_you')],
  [/is lost$/, () => artUrl('relics/burn')],
  [/reserve$/, () => lgArt('rs_reserve')],
  [/Ward$/, () => lgArt('st_ward')],
  [/blocked/, () => lgArt('ac_block')],
  [/countered$|no target/, () => lgArt('ac_cancel')],
  [/deck/, () => artUrl('ui/deck')],
];
const wordPicture = (w: string) => (WORD.find(([re]) => re.test(w))?.[1] ?? (() => artUrl('ui/card')))();
/** Passes are told only where they matter: when both let the round end, or when it is your move because the other side just passed. */
type Told = Step & { both?: boolean };
function told(steps: Step[], over: boolean): Told[] {
  const kept = steps.filter(s => s.facts.length || s.words.length || s.on || (s.kind !== 'effect' && s.kind !== 'pass')),
    last = steps.at(-1);
  if (last?.kind !== 'pass') return kept;
  return [
    ...kept.filter(s => s !== last),
    over ? { ...last, title: 'Both sides passed and the round ended', card: null, both: true } : last,
  ];
}
function Line({ s, foe, onRead }: { s: Told; foe: string; onRead: (card: string) => void }) {
  const quiet = s.kind === 'pass' && !s.facts.length;
  return (
    <li className={`step ${side(s.side)} ${s.kind} ${quiet ? 'quiet' : ''} ${s.both ? 'both' : ''}`}>
      {s.card ? (
        <button type="button" className="pic" onClick={() => onRead(s.card!)} aria-label={`Read ${CARD[s.card].name}`}>
          <CardArt card={s.card} />
        </button>
      ) : (
        <span className="pic sign" aria-hidden="true">
          <img src={stepPicture(s)} alt="" draggable={false} />
        </span>
      )}
      <div>
        <p>
          {s.both ? (
            <span>{s.title}</span>
          ) : s.kind === 'effect' ? (
            <>
              {s.card && <b>{CARD[s.card].name}</b>} {s.title}
              {s.on && <span> {s.on}</span>}
            </>
          ) : (
            <>
              <em>{s.side === YOU ? 'You' : foe}</em> {s.title}
              {s.card && s.kind !== 'attack' && <b> {CARD[s.card].name}</b>}
              {s.on && <span> {s.kind === 'play' ? `on ${s.on}` : s.on}</span>}
            </>
          )}
        </p>
        {s.words.length > 0 && (
          <ul className="words">
            {s.words.map((w, i) => (
              <li key={i}>
                <img src={wordPicture(w)} alt="" draggable={false} />
                {w.replace(/^Opponent\b/, foe)}
              </li>
            ))}
          </ul>
        )}
        {s.facts.length > 0 && (
          <ul className="facts">
            {s.facts.map(f => (
              <Change key={f.id} f={f} onRead={onRead} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
const drawn = (c: Chapter, foe: string) =>
  [c.drew.length ? `You drew ${c.drew.map(x => CARD[x].name).join(' and ')}` : '', c.foeDrew ? `${foe} drew ${c.foeDrew}` : '']
    .filter(Boolean)
    .join('. ');
export function HistoryPanel({ duel, ctl }: { duel: Duel; ctl: DuelController }) {
  return duel.history ? <Open duel={duel} ctl={ctl} /> : null;
}
function Open({ duel, ctl }: { duel: Duel; ctl: DuelController }) {
  const list = useRef<HTMLDivElement>(null),
    read = (id: string) => duel.setLook({ id });
  useLayoutEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: 'end' });
  }, []);
  const rounds = ctl.tale.chapters.map((c, i, all) => ({ ...c, steps: told(c.steps, i < all.length - 1) })).filter(c => c.round > 0);
  return (
    <Dialog title="Duel log" size="l" onClose={() => duel.setHistory(false)} closeTestId="lg-history-x" testId="lg-history">
      <div className="lg-log" ref={list}>
        {!rounds.length && <p>Nothing has happened yet.</p>}
        {rounds.map(c => (
          <section key={c.round}>
            <h3>
              Round {c.round}
              <small>{c.token === YOU ? 'You could attack' : 'The opponent could attack'}</small>
            </h3>
            {drawn(c, ctl.foeName) && (
              <p className="drew">
                <img src={lgArt('back_you')} alt="" draggable={false} />
                {drawn(c, ctl.foeName)}
              </p>
            )}
            <ol>
              {c.steps.map(s => (
                <Line key={s.key} s={s} foe={ctl.foeName} onRead={read} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
