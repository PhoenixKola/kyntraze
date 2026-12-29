/** The practice room: the damage meter beside the fight, and the page where form, targets and build are chosen. */
import type { CSSProperties } from 'react';
import type { RoomView } from '../../bridge/roomView';
import { CATEGORIES, type UpgradeCategory } from '../../content/upgrades';
import type { RoomCmd, Targets } from '../../sim/practiceRoom';
import { Sheet } from '../../ui/Frame';
import { ASSET_BASE } from '../assetBase';
import { nice } from './b29/Kit';
import './practiceRoom.css';

const whole = (n: number) => Math.round(n).toLocaleString('en-US');
const TARGETS: [Targets, string][] = [
  ['one', 'One target'],
  ['group', 'Group of six'],
  ['walkers', 'Three that attack'],
];
const blurred = (run: () => void) => () => {
  (document.activeElement as HTMLElement | null)?.blur?.();
  run();
};
export function PracticeMeter({
  v,
  onSetup,
  onReset,
  onLeave,
}: {
  v: RoomView;
  onSetup: () => void;
  onReset: () => void;
  onLeave: () => void;
}) {
  const gain = v.before && v.seconds >= 3 ? Math.round((v.average / v.before - 1) * 100) : null;
  return (
    <aside className="ma-dojo pr-meter" data-testid="practice-meter" aria-label="Damage meter">
      <header>
        <div>
          <small>Practice room</small>
          <h3>{v.forms[v.form]}</h3>
        </div>
      </header>
      <p className="pr-now">
        <b data-testid="practice-dps">{whole(v.now)}</b>
        <span>damage per second</span>
      </p>
      <dl className="pr-facts">
        <div>
          <dt>Average</dt>
          <dd>{whole(v.average)}</dd>
        </div>
        <div>
          <dt>Best 5 s</dt>
          <dd>{v.best ? whole(v.best) : '–'}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{whole(v.total)}</dd>
        </div>
      </dl>
      {v.before !== null && (
        <p className="pr-before">
          Before the change {whole(v.before)}
          {gain !== null && (
            <b className={gain < 0 ? 'down' : 'up'}>
              {gain > 0 ? '+' : ''}
              {gain}%
            </b>
          )}
        </p>
      )}
      <ul className="pr-rows">
        {v.rows.length === 0 && <li className="none">Hit a target to see what the damage comes from.</li>}
        {v.rows.map(r => (
          <li key={r.id} style={{ '--p': r.part } as CSSProperties}>
            <span>{r.name}</span>
            <b>{Math.round(r.part * 100)}%</b>
          </li>
        ))}
      </ul>
      <div className="ma-dacts">
        <button type="button" className="ms-opt on" onClick={blurred(onSetup)} data-testid="practice-setup-open">
          Set up <kbd>T</kbd>
        </button>
        <button type="button" className="ms-opt" onClick={blurred(onReset)} data-testid="practice-reset">
          Reset
        </button>
        <button type="button" className="ms-opt" onClick={onLeave} data-testid="practice-leave">
          Leave
        </button>
      </div>
    </aside>
  );
}
const Choice = ({
  on,
  first,
  onClick,
  testId,
  children,
}: {
  on: boolean;
  first?: boolean;
  onClick: () => void;
  testId?: string;
  children: string;
}) => (
  <button
    {...(first ? { 'data-pad-default': '' } : {})}
    type="button"
    className="pr-choice"
    aria-pressed={on}
    onClick={onClick}
    data-testid={testId}
  >
    {children}
  </button>
);
export function PracticeSetup({
  v,
  hero,
  send,
  onClose,
  onLeave,
}: {
  v: RoomView;
  hero: string;
  send: (c: RoomCmd) => void;
  onClose: () => void;
  onLeave: () => void;
}) {
  const set = v.setup;
  if (!set) return null;
  const groups = Object.keys(CATEGORIES) as UpgradeCategory[];
  return (
    <Sheet
      title="Practice setup"
      kicker={hero}
      size="xl"
      className="pr-setup"
      testId="practice-setup"
      closeTestId="practice-setup-x"
      closeLabel="Back to the room"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="kz-b" onClick={onLeave}>
            Leave the room
          </button>
          <button type="button" className="kz-b" onClick={() => send({ do: 'clear' })} data-testid="practice-clear">
            Clear the build
          </button>
          <button type="button" className="kz-b primary" onClick={onClose} data-testid="practice-go">
            Practise
          </button>
        </>
      }
    >
      <div className="pr-cols">
        <div className="pr-side">
          <section>
            <h3>Form</h3>
            <div className="pr-line">
              {v.forms.map((f, i) => (
                <Choice
                  key={f}
                  first={i === 0}
                  on={v.form === i}
                  onClick={() => send({ do: 'form', form: i })}
                  testId={`practice-form-${i}`}
                >
                  {f}
                </Choice>
              ))}
            </div>
          </section>
          <section>
            <h3>Targets</h3>
            <div className="pr-line">
              {TARGETS.map(([id, say]) => (
                <Choice
                  key={id}
                  on={v.targets === id}
                  onClick={() => send({ do: 'targets', targets: id })}
                  testId={`practice-targets-${id}`}
                >
                  {say}
                </Choice>
              ))}
            </div>
          </section>
          <section>
            <h3>Cooldowns</h3>
            <div className="pr-line">
              <Choice on={!v.free} onClick={() => send({ do: 'free', on: false })}>
                As in a run
              </Choice>
              <Choice on={v.free} onClick={() => send({ do: 'free', on: true })} testId="practice-free">
                None
              </Choice>
            </div>
          </section>
          <section>
            <h3>Paths</h3>
            {set.paths.map(p => (
              <div key={p.slot} className="pr-path">
                <kbd>{p.slot.toUpperCase()}</kbd>
                {p.picks.map(b => (
                  <button
                    key={b.id}
                    type="button"
                    className="pr-pick"
                    aria-pressed={b.on}
                    onClick={() => send({ do: 'branch', id: b.id })}
                    data-testid={`practice-path-${b.id}`}
                  >
                    <b>{b.name}</b>
                    <small>{b.gain}</small>
                    <em>{b.cost}</em>
                  </button>
                ))}
              </div>
            ))}
          </section>
          {set.legends.length > 0 && (
            <section>
              <h3>Legends</h3>
              <div className="pr-legends">
                {set.legends.map(l => (
                  <button
                    key={l.id}
                    type="button"
                    className="pr-pick legend"
                    aria-pressed={l.on}
                    onClick={() => send({ do: 'legend', id: l.id })}
                    data-testid={`practice-legend-${l.id}`}
                  >
                    <b>{l.name}</b>
                    <small>{l.effect}</small>
                    <em>Brings {l.needs.map(nice).join(', ')}</em>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
        <div className="pr-cards">
          {groups.map(g => {
            const cards = set.cards.filter(c => c.category === g);
            return (
              <section key={g} style={{ '--c': CATEGORIES[g].color } as CSSProperties}>
                <h3>{nice(cards[0]?.catName ?? CATEGORIES[g].name)}</h3>
                {cards.map(c => (
                  <div key={c.id} className={`pr-card ${c.stack ? 'on' : ''}`} title={c.blurb}>
                    <img src={`${ASSET_BASE}ui/upgrades/${c.id}.png`} alt="" draggable={false} />
                    <span>
                      <b>{nice(c.name)}</b>
                      <small>
                        {c.label} {c.before}
                      </small>
                    </span>
                    <button
                      type="button"
                      aria-label={`One less ${nice(c.name)}`}
                      disabled={!c.stack}
                      onClick={() => send({ do: 'card', id: c.id, stacks: c.stack - 1 })}
                      data-testid={`practice-less-${c.id}`}
                    >
                      −
                    </button>
                    <output>
                      {c.stack}/{c.max}
                    </output>
                    <button
                      type="button"
                      aria-label={`One more ${nice(c.name)}`}
                      disabled={c.stack >= c.max}
                      onClick={() => send({ do: 'card', id: c.id, stacks: c.stack + 1 })}
                      data-testid={`practice-more-${c.id}`}
                    >
                      +
                    </button>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
