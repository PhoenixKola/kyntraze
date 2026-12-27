/** The word beside the next opponent: twelve practice fights between both boards as they stand, run again a moment after you change yours. */
import { useEffect, useState } from 'react';
import { battleSpecs, type Match } from '../../core/match';
import { BOUTS, practise, verdictOf, type Odds, type Verdict } from '../../core/odds';
import { defOf } from '../../content/units';
import { Tip } from '../kit';

const WORD: Record<Verdict, string> = { favoured: 'Favoured', even: 'Even', behind: 'Outmatched' };

export function PracticeOdds({
  m,
  rival,
  fixed,
}: {
  m: Match;
  rival: string;
  /** a neutral encounter never changes its line-up */
  fixed: boolean;
}) {
  const specs = battleSpecs(m),
    key = JSON.stringify(specs),
    [odds, setOdds] = useState<{ key: string; o: Odds } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the line-ups, which are rebuilt on every render
  useEffect(() => {
    const run = practise(specs);
    let id = 0,
      last: Odds | null = null;
    const step = () => {
      const r = run.next();
      if (!r.done) {
        last = r.value;
        id = window.setTimeout(step, 8);
      } else setOdds(last && { key, o: last });
    };
    id = window.setTimeout(step, 350);
    return () => clearTimeout(id);
  }, [key]);
  if (!odds || !specs.some(s => s.side === 0)) return null;
  const { o } = odds,
    v = verdictOf(o),
    name = (id: string | null) => (id ? defOf(id)?.name : null);
  return (
    <Tip
      text={
        <div className="cv-brief">
          <strong>
            {o.won} of {BOUTS} practice fights won
          </strong>
          {name(o.threat) && (
            <p className="cv-note">
              Their hardest hitter: <b>{name(o.threat)}</b>
            </p>
          )}
          {name(o.weak) && (
            <p className="cv-note">
              Yours to fall first: <b>{name(o.weak)}</b>
            </p>
          )}
          <p className="cv-note">
            {fixed
              ? 'This encounter will not change.'
              : `Both boards as they stand now. ${rival} can still change theirs before the fight.`}
          </p>
        </div>
      }
    >
      <button type="button" className="cv-odds" data-v={v} data-old={odds.key === key ? '0' : '1'} data-testid="cv-odds">
        {WORD[v]}
      </button>
    </Tip>
  );
}
