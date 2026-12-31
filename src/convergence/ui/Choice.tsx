/** Reward and doctrine choices as large art-led cards. Keys 1-3 pick; if planning time runs out the core takes the first option, which is the one shown first. */
import { useEffect } from 'react';
import { RELIC } from '../content/relics';
import { DOCTRINE } from '../content/doctrines';
import { ALL_NEUTRALS } from '../content/neutrals';
import type { Match, Pending } from '../core/match';
import { wouldSuit } from '../core/fit';
import { Ico, Portrait } from './kit';
import { relicFace } from './relicFace';
import { doctrineIcon } from './data';
import { RelicIcon } from './Items';

export function ChoiceOverlay({
  m,
  pending,
  onPick,
  seconds,
}: {
  m: Match;
  pending: Pending;
  onPick: (i: number) => void;
  seconds: number | null;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= pending.options.length) {
        e.preventDefault();
        e.stopPropagation();
        onPick(n - 1);
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [pending, onPick]);
  const doctrine = pending.kind === 'doctrine',
    enc = pending.kind === 'reward' ? ALL_NEUTRALS.find(n => n.id === pending.neutral) : null;
  return (
    <div
      className="cv-choice"
      role="dialog"
      aria-modal="false"
      aria-label={doctrine ? 'Choose a doctrine' : 'Choose a reward'}
      data-testid="cv-choice"
      data-kind={pending.kind}
    >
      <header>
        <small>{doctrine ? `DOCTRINE · ROUND ${pending.round}` : 'ENCOUNTER REWARD'}</small>
        <h2>{doctrine ? 'Choose a doctrine' : 'Choose your reward'}</h2>
        <p>
          {doctrine ? 'A doctrine lasts for the rest of the match.' : `${enc?.name ?? 'The encounter'} is yours. Take one.`}
          {seconds !== null && <em> {seconds}s</em>}
        </p>
      </header>
      <div className="cards">
        {pending.options.map((o, i) => {
          if (typeof o === 'string') {
            const d = DOCTRINE[o];
            return (
              <button
                key={o}
                type="button"
                className={`cv-ccard doc kind-${d.kind}`}
                data-testid={`cv-choice-${i}`}
                data-id={d.id}
                onClick={() => onPick(i)}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <span className="art">
                  <img src={doctrineIcon(d.id)} alt="" draggable={false} />
                </span>
                <span className="k">{d.kind}</span>
                <strong>{d.name}</strong>
                <span className="tx">{d.text}</span>
                <kbd>{i + 1}</kbd>
              </button>
            );
          }
          if (o.kind === 'aether')
            return (
              <button
                key={i}
                type="button"
                className="cv-ccard aeth"
                data-testid={`cv-choice-${i}`}
                onClick={() => onPick(i)}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <span className="art">
                  <Ico n="aether" className="big" />
                </span>
                <span className="k">Currency</span>
                <strong>Aether</strong>
                <span className="big">
                  <b>+{o.n}</b>
                  <span>Aether to spend</span>
                </span>
                <span className="tx">For the shop, a reroll or training.</span>
                <kbd>{i + 1}</kbd>
              </button>
            );
          const r = RELIC[o.relic],
            f = relicFace(r.id),
            fits = wouldSuit(m, 0, r.id);
          return (
            <button
              key={i}
              type="button"
              className={`cv-ccard relic fam-${r.family}`}
              data-testid={`cv-choice-${i}`}
              data-id={r.id}
              onClick={() => onPick(i)}
              style={{ animationDelay: `${i * 90}ms` }}
            >
              <span className="art">
                <RelicIcon id={r.id} />
              </span>
              <span className="k">{f.kind}</span>
              <strong>{r.name}</strong>
              <span className="big">
                <b>{f.value}</b>
                <span>{f.is}</span>
              </span>
              {(f.note || f.rule) && (
                <span className="tx">
                  {f.note} {f.rule}
                </span>
              )}
              <span className="for">
                {fits.length > 0 ? (
                  <>
                    <small>Best on</small>
                    {fits.map(p => (
                      <Portrait key={p.uid} def={p.def} />
                    ))}
                  </>
                ) : (
                  <small>None of your units needs it yet</small>
                )}
              </span>
              <kbd>{i + 1}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
}
