/** The end of a duel as a scene: whoever won stands over it, the word lands, the numbers count up and the rewards arrive. */
import type { CSSProperties, ReactNode } from 'react';
import { Num } from '../../ui/Num';
import { useStaged } from '../../ui/Stages';
import { CARD } from '../content/cards';
import type { HeroId } from '../core/types';
import { Painting, bgOf, paintingOf } from './Kit';

export interface VerdictProps {
  outcome: 'won' | 'lost' | 'draw';
  title: string;
  line: ReactNode;
  label: string;
  stats: [name: string, value: number][] /** the champion card that stands over the table */;
  hero?: string | null /** a painted scene instead of the champion's sky */;
  scene?: string;
  rewards?: readonly string[];
  rewardsTestId?: string;
  children?: ReactNode;
  actions: ReactNode;
  attrs?: Record<string, string | undefined>;
  className?: string;
}
export function Verdict({
  outcome,
  title,
  line,
  label,
  stats,
  hero,
  scene,
  rewards = [],
  rewardsTestId = 'lg-rewards',
  children,
  actions,
  attrs,
  className = '',
}: VerdictProps) {
  const staged = useStaged(1900 + rewards.length * 160),
    who = hero ? (CARD[hero].hero as HeroId) : null;
  return (
    <div
      className={`lm-verdict ${outcome} ${who ?? ''} ${className}`}
      data-pad-root=""
      data-testid="lg-result"
      data-outcome={outcome}
      role="dialog"
      aria-label={label}
      {...attrs}
      {...staged}
    >
      <div
        className="sky"
        aria-hidden="true"
        style={scene ? bgOf(scene) : who ? { backgroundImage: `url(${paintingOf(who, hero!).back})` } : bgOf('key_title')}
      />
      {who && !scene && <Painting hero={who} card={hero!} />}
      <section>
        <h2>{title}</h2>
        <p className="why">{line}</p>
        {stats.length > 0 && (
          <dl>
            {stats.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <Num value={value} from={0} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {rewards.length > 0 && (
          <ul data-testid={rewardsTestId}>
            {rewards.map((r, i) => (
              <li key={r} style={{ '--i': i } as CSSProperties}>
                {r}
              </li>
            ))}
          </ul>
        )}
        {children}
        <div className="acts">{actions}</div>
      </section>
    </div>
  );
}
