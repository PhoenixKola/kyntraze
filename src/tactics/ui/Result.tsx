/** The end of a battle as a scene: whoever won stands over it, the word lands, the numbers count up and the pay arrives. */
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sealed } from '../../ui/Frame';
import { Num } from '../../ui/Num';
import { useStaged } from '../../ui/Stages';
import { ENCOUNTERS } from '../content';
import type { Actor } from '../core/types';
import type { Result } from '../presentation/BattleController';
import { timingWords } from '../presentation/timing';
import type { Ending } from './BattleHud';
import { Painting, bg, foeScene, leadOf } from './Kit';
import { art } from './format';

/** the first confirm finishes the scene, the next one leaves it */
export const finishScene = () => {
  const el = document.querySelector('.tm-result:not([data-done])');
  el?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  return !!el;
};
export function ResultScene({
  result,
  encounter,
  name,
  party,
  endings,
  children,
}: {
  result: Result;
  encounter: string;
  name: string;
  party: Actor[];
  endings: Ending[];
  children: ReactNode;
}) {
  const staged = useStaged(2600),
    won = result.outcome === 'won',
    habit = timingWords(result.timing),
    star = [...party].sort((a, b) => Number(b.hp > 0) - Number(a.hp > 0) || b.form - a.form)[0];
  const facts: [string, number][] = [
    ['Turns', result.turns],
    ['Damage dealt', Math.round(result.damageDealt)],
    ['Damage taken', Math.round(result.damageTaken)],
    ['Perfect strikes', result.perfects],
  ];
  return createPortal(
    <div
      className={`tm tm-result ${result.outcome} ${star.defId}`}
      data-testid="tx-results"
      data-outcome={result.outcome}
      role="dialog"
      aria-label="Battle results"
      {...sealed}
      {...staged}
    >
      <div
        className="tm-bg"
        aria-hidden="true"
        style={bg(won ? art(`${ENCOUNTERS[encounter].arena}_bg.webp`) : foeScene(leadOf(encounter)))}
      />
      {won && <Painting hero={star.defId} form={star.form} />}
      <section>
        <header>
          <h2>{won ? 'Victory' : 'Defeat'}</h2>
          <p>{name}</p>
        </header>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <Num value={v} from={0} />
              </dd>
            </div>
          ))}
        </dl>
        {habit && (
          <p className="habit" data-testid="tx-timing">
            {habit}
          </p>
        )}
        <div className="pay">{children}</div>
        <div className="acts">
          {endings.map((x, i) => (
            <button
              key={x.id}
              type="button"
              className={`kz-b ${i === 0 ? 'primary' : ''}`}
              onClick={x.run}
              data-testid={x.id}
              autoFocus={i === 0}
            >
              {x.label}
            </button>
          ))}
        </div>
      </section>
    </div>,
    document.body,
  );
}
