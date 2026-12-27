/** The timing trainer's own panel: which attack comes next, and exactly how far off the beat the last answer was. */
import { ABILITIES, ENEMIES } from '../content';
import { drillMoves } from '../core/drill';
import { RULES } from '../core/rules';
import type { BattleController } from '../presentation/BattleController';

const SPAN = RULES.window.total / 2;
export function Drill({ ctl, drill }: { ctl: BattleController; drill: NonNullable<BattleController['drill']> }) {
  const moves = drillMoves(ctl.encounter).filter(m => m.foe === drill.foe),
    last = drill.last,
    off = last ? Math.abs(last.ms) : 0;
  const words = !drill.blows
    ? 'Press as the ring turns gold.'
    : !last
      ? 'No press. Answer as the ring turns gold.'
      : last.grade === 'perfect'
        ? `On the beat (${off} ms off).`
        : `${off} ms too ${last.ms < 0 ? 'early' : 'late'}.`;
  return (
    <section className="tb-drill" data-testid="tx-drill-panel" aria-label="Timing trainer">
      <header>
        <b>{ENEMIES[drill.foe].name}</b>
        <span data-testid="tx-drill-tally">
          {drill.beats} of {drill.blows} on the beat
        </span>
      </header>
      <div className="line" aria-hidden="true">
        <i className="good" />
        <i className="gold" />
        {last && <u key={drill.blows} style={{ left: `${50 + (Math.max(-SPAN, Math.min(SPAN, last.ms)) / SPAN) * 50}%` }} />}
      </div>
      <p role="status" className={last?.grade ?? ''} data-testid="tx-drill-last">
        {words}
      </p>
      <div className="moves" role="group" aria-label="Attack to practise">
        {moves.map(m => (
          <button
            key={m.ability}
            type="button"
            tabIndex={-1}
            aria-pressed={m.ability === drill.ability}
            className={m.ability === drill.ability ? 'on' : ''}
            // the keyboard stays on dodge and parry
            onPointerDown={e => e.preventDefault()}
            onClick={() => {
              drill.ability = m.ability;
              ctl.touch();
            }}
            data-testid={`tx-drill-${m.ability}`}
          >
            {ABILITIES[m.ability].name}
          </button>
        ))}
      </div>
    </section>
  );
}
