/** Study a foe: what it is about to do and to whom, how to stop it, what it is weak to and what every mark on it means. Opens on the foe being aimed at and follows it. */
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENEMIES, STATUSES } from '../content';
import { forecast } from '../core/engine';
import { guardFactor } from '../core/turns';
import type { BattleController } from '../presentation/BattleController';
import { Key } from './CommandFan';
import { ico } from './Plates';

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : (xs[0] ?? ''));

export function Study({
  ctl,
  id,
  open,
  pad,
  onToggle,
}: {
  ctl: BattleController;
  id: string | undefined;
  open: boolean;
  pad: boolean;
  onToggle: () => void;
}) {
  const s = ctl.state,
    a = s.actors.find(x => x.id === id && x.side === 'enemy' && !x.ko);
  if (!a) return null;
  const key = <Key hot="I" pad="view" usingPad={pad} />;
  if (!open)
    return (
      <button type="button" className="tb-study-open" onClick={onToggle} data-testid="tx-study-open">
        {key} Study {a.name}
      </button>
    );
  const d = ENEMIES[a.defId],
    move = a.intent ? ABILITIES[a.intent.ability] : null,
    blows = forecast(s, a.id),
    name = (x: string) => s.actors.find(q => q.id === x)?.name ?? '',
    turn = ctl.display.queue.findIndex(q => q.actor === a.id),
    through = guardFactor(s, a),
    parts = s.actors.some(q => q.partOf === a.id && !q.ko);
  const answer = !move?.hits.length
    ? null
    : move.reaction?.length
      ? move.reaction.length > 1
        ? 'Can be dodged or parried.'
        : `Can only be ${move.reaction[0] === 'dodge' ? 'dodged' : 'parried'}.`
      : 'Cannot be dodged or parried.';
  return (
    <aside className="tb-study" data-testid="tx-study" aria-live="polite">
      <header>
        <span className="tx-face" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/chip/${d.art}.webp)` }} />
        <div>
          <b>{a.name}</b>
          <small>
            {Math.ceil(a.hp)} of {a.maxHp} HP
          </small>
        </div>
        <button type="button" onClick={onToggle} data-testid="tx-study-close" aria-label="Close the study">
          {key}
        </button>
      </header>
      <section className={move?.tags.includes('heavy') ? 'heavy' : ''}>
        {a.stagger ? (
          <p>
            <b>Staggered.</b> It loses its next turn.
          </p>
        ) : move ? (
          <>
            <h4>
              <img src={ico(move.icon)} alt="" />
              {move.name}
              {turn > 0 && <small>{turn === 1 ? 'next to act' : `in ${turn} turns`}</small>}
            </h4>
            <p>{move.text}</p>
            {blows.map(b => (
              <p key={b.id} className={b.lethal ? 'ko' : ''} data-testid={`tx-study-hit-${b.id}`}>
                <b>
                  {name(b.id)}: {b.total}
                </b>{' '}
                damage{b.lethal ? ', enough to fall' : ''}
              </p>
            ))}
            {answer && <p>{answer}</p>}
          </>
        ) : (
          <p>It has not decided on a move.</p>
        )}
      </section>
      <dl>
        <dt>Weak to</dt>
        <dd className="weak">{list(d.weak) || 'nothing'}</dd>
        {d.resist.length > 0 && (
          <>
            <dt>Resists</dt>
            <dd>{list(d.resist)}</dd>
          </>
        )}
        {a.brk && (
          <>
            <dt>Break</dt>
            <dd>
              {a.brk.exposed
                ? 'Broken: it takes extra damage now.'
                : a.brk.resist > 0
                  ? 'Recovering: it cannot be broken yet.'
                  : `${Math.ceil(a.brk.cur)} more stops ${move ? move.name : 'its move'}${d.boss ? '' : ' and costs it a turn'}.`}
            </dd>
          </>
        )}
        {through < 1 && (
          <>
            <dt>{parts ? 'Shield' : 'Armour'}</dt>
            <dd>
              {through <= 0 ? 'No damage gets through' : `Only ${Math.round(through * 100)}% of damage gets through`}
              {parts ? ' while its other parts stand.' : ' until it is broken.'}
            </dd>
          </>
        )}
        {a.statuses.map(x => (
          <div key={x.id}>
            <dt>
              {STATUSES[x.id].name} {STATUSES[x.id].kind === 'mark' ? `×${x.stacks}` : ''}
            </dt>
            <dd>{STATUSES[x.id].text}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
