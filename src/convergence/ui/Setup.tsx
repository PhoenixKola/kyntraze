/** Tournament setup: difficulty (with a recommendation and the reason), arena skin (cosmetic only, unlocked by milestones) and an optional seed hidden under Advanced. */
import { useState } from 'react';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import { ARENAS, type ArenaId } from '../save/save';
import { arenaCard } from '../presentation/arenaArt';
import { MILESTONES, unlockedArenas, type Progress } from '../core/progress';
import { RULES } from '../core/match';
import { SHORT } from '../core/pace';
import { UNITS } from '../content/units';
import { cvArt } from './kit';
import { Act, Page, bg } from './Page';

export const ARENA_INFO: Record<ArenaId, { name: string; blurb: string }> = {
  aether: { name: 'Aetherfall Citadel', blurb: 'Floating marble and gold under a clear sky.' },
  gloam: { name: 'Gloam Circuit', blurb: 'A dim circuit-city vault of teal conduits and slow cyan lights.' },
  ashen: { name: 'Ashen Reliquary', blurb: 'A burnt cathedral of ember cracks, drifting ash and fallen shrines.' },
  paradox: { name: 'Paradox Expanse', blurb: 'A glassy violet void of shattered mirror planes and silver rifts.' },
};
export const arenaImg = arenaCard;
export const recommended = (p: Progress): { d: Difficulty; why: string } => {
  const learned = Object.keys(p.academy).length >= 6;
  if (!learned && p.played < 2)
    return {
      d: 'initiate',
      why: p.played === 0 ? 'Recommended for your first tournament.' : 'Recommended until you have finished the Academy or played twice.',
    };
  if (p.best !== null && p.best <= 2 && p.history.some(h => h.difficulty === 'adept' && h.place <= 2))
    return { d: 'ascendant', why: 'You finished top two against Adept rivals.' };
  return { d: 'adept', why: learned ? 'Recommended now that you know the rules.' : 'Recommended after a couple of tournaments.' };
};
const reqFor = (a: ArenaId) => MILESTONES.find(m => m.reward.kind === 'arena' && m.reward.id === a);

export function Setup({
  progress,
  unlockAll,
  arena,
  short: was,
  onStart,
  onBack,
}: {
  progress: Progress;
  unlockAll: boolean;
  arena: ArenaId;
  /** the length played last */ short: boolean;
  onStart: (d: Difficulty, a: ArenaId, seed: number | null, short: boolean) => void;
  onBack: () => void;
}) {
  const rec = recommended(progress),
    open = unlockedArenas(progress.badges, unlockAll),
    [d, setD] = useState<Difficulty>(progress.played ? progress.difficulty : rec.d),
    [a, setA] = useState<ArenaId>(open.includes(arena) ? arena : open[0]),
    [seedText, setSeed] = useState(''),
    [adv, setAdv] = useState(false),
    [short, setShort] = useState(was);
  const seed = /^\d{1,10}$/.test(seedText.trim()) && Number(seedText) > 0 && Number(seedText) <= 4294967295 ? Number(seedText) : null,
    badSeed = seedText.trim() !== '' && seed === null;
  return (
    <Page
      testId="cv-setup"
      label="Tournament setup"
      className="cm-setup"
      title="New tournament"
      sub="Eight players, one shared pool of units. The last one standing wins."
      scene={cvArt(`board/${a}.webp`)}
      onBack={onBack}
      backId="cv-setup-back"
    >
      <section className="cm-foes" aria-labelledby="cv-diff-h">
        <h2 id="cv-diff-h">Your rivals</h2>
        <div className="list" role="radiogroup" aria-label="Difficulty">
          {DIFFICULTIES.map((x, i) => (
            <button
              key={x}
              type="button"
              role="radio"
              aria-checked={d === x}
              className={d === x ? 'on' : ''}
              onClick={() => setD(x)}
              data-testid={`cv-diff-${x}`}
            >
              <span className="pips" aria-hidden="true">
                {[0, 1, 2].map(n => (
                  <i key={n} className={n <= i ? 'lit' : ''} />
                ))}
              </span>
              <b>{DIFFICULTY_INFO[x].name}</b>
              {rec.d === x && <em>Recommended</em>}
              <span className="say">{DIFFICULTY_INFO[x].blurb}</span>
            </button>
          ))}
        </div>
        <p className="why" data-testid="cv-diff-why">
          {d === rec.d ? rec.why : `${DIFFICULTY_INFO[rec.d].name}: ${rec.why.charAt(0).toLowerCase()}${rec.why.slice(1)}`}
        </p>
      </section>
      <aside className="cm-format" aria-label="Match rules">
        <h2>The format</h2>
        <div className="length" role="radiogroup" aria-label="Length">
          {[false, true].map(x => (
            <button
              key={String(x)}
              type="button"
              role="radio"
              aria-checked={short === x}
              className={short === x ? 'on' : ''}
              onClick={() => setShort(x)}
              data-testid={`cv-length-${x ? 'short' : 'full'}`}
            >
              <b>{x ? 'Short' : 'Full'}</b>
              <small>{x ? 'About 10 minutes' : '20 to 30 minutes'}</small>
            </button>
          ))}
        </div>
        <ul>
          <li>
            <b>8</b> players draw from one pool of {UNITS.length} units
          </li>
          <li>
            <b>{short ? SHORT.rounds : RULES.maxRounds}</b>{' '}
            {short ? 'rounds at most: levels and Aether come faster, losses cost more' : 'rounds at most'}
          </li>
          <li>
            <b>{short ? SHORT.prepSeconds : RULES.prepSeconds} s</b> to plan each round
          </li>
          <li>
            <b>{RULES.integrity}</b> Integrity each. At zero you are out
          </li>
        </ul>
        <button type="button" className="cm-fold" aria-expanded={adv} onClick={() => setAdv(v => !v)} data-testid="cv-adv">
          Play a fixed seed
        </button>
        {adv && (
          <label className="cm-input">
            <input
              inputMode="numeric"
              value={seedText}
              onChange={e => setSeed(e.target.value)}
              placeholder="Random"
              aria-label="Seed"
              aria-invalid={badSeed}
              data-testid="cv-seed"
            />
            <small>
              {badSeed ? 'Use a whole number from 1 to 4294967295.' : 'The same seed and strength give the same shops, rivals and fights.'}
            </small>
          </label>
        )}
      </aside>
      <footer className="cm-boards">
        <div className="list" role="radiogroup" aria-label="Arena, looks only">
          {ARENAS.map(x => {
            const ok = open.includes(x),
              m = reqFor(x);
            return (
              <button
                key={x}
                type="button"
                role="radio"
                aria-checked={a === x}
                aria-disabled={!ok || undefined}
                className={`${a === x ? 'on' : ''} ${ok ? '' : 'locked'}`}
                onClick={() => ok && setA(x)}
                data-testid={`cv-arena-${x}`}
                aria-label={`${ARENA_INFO[x].name}${ok ? '' : `, locked: ${m?.text ?? ''}`}`}
              >
                <i style={bg(arenaImg(x))} aria-hidden="true" />
                <span>
                  <b>{ARENA_INFO[x].name}</b>
                  {!ok && <small>{m?.text}</small>}
                </span>
              </button>
            );
          })}
        </div>
        <Act
          main
          big
          onClick={() => onStart(d, a, seed, short)}
          why={badSeed ? 'Fix the seed first.' : undefined}
          data-testid="cv-start"
          data-pad-default
        >
          Start tournament
        </Act>
      </footer>
    </Page>
  );
}
