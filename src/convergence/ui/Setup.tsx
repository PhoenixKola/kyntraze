/** Tournament setup: difficulty (with a recommendation and the reason), arena skin (cosmetic only, unlocked by milestones) and an optional seed hidden under Advanced. */
import { useState } from 'react';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import { ARENAS, type ArenaId } from '../save/save';
import { MILESTONES, unlockedArenas, type Progress } from '../core/progress';
import { Btn, cvArt } from './kit';

export const ARENA_INFO: Record<ArenaId, { name: string; blurb: string; img: string }> = {
  aether: { name: 'Aetherfall Citadel', blurb: 'Floating marble and gold under a clear sky. The accepted original board.', img: 'arena.webp' },
  gloam: { name: 'Gloam Circuit', blurb: 'A dim circuit-city vault of teal conduits and slow cyan lights.', img: 'arenas/gloam.webp' },
  ashen: { name: 'Ashen Reliquary', blurb: 'A burnt cathedral of ember cracks, drifting ash and fallen shrines.', img: 'arenas/ashen.webp' },
  paradox: { name: 'Paradox Expanse', blurb: 'A glassy violet void of shattered mirror planes and silver rifts.', img: 'arenas/paradox.webp' },
};
export const arenaImg = (a: ArenaId) => cvArt(ARENA_INFO[a].img);
export const recommended = (p: Progress): { d: Difficulty; why: string } => {
  const learned = Object.keys(p.academy).length >= 6;
  if (!learned && p.played < 2) return { d: 'initiate', why: p.played === 0 ? 'Recommended for your first tournament.' : 'Recommended until you have finished the Academy or played twice.' };
  if (p.best !== null && p.best <= 2 && p.history.some(h => h.difficulty === 'adept' && h.place <= 2)) return { d: 'ascendant', why: 'You finished top two against Adept rivals.' };
  return { d: 'adept', why: learned ? 'Recommended now that you know the rules.' : 'Recommended after a couple of tournaments.' };
};
const reqFor = (a: ArenaId) => MILESTONES.find(m => m.reward.kind === 'arena' && m.reward.id === a);

export function Setup({ progress, unlockAll, arena, onStart, onBack }: { progress: Progress; unlockAll: boolean; arena: ArenaId; onStart: (d: Difficulty, a: ArenaId, seed: number | null) => void; onBack: () => void }) {
  const rec = recommended(progress), open = unlockedArenas(progress.badges, unlockAll), [d, setD] = useState<Difficulty>(progress.played ? progress.difficulty : rec.d), [a, setA] = useState<ArenaId>(open.includes(arena) ? arena : open[0]), [seedText, setSeed] = useState(''), [adv, setAdv] = useState(false);
  const seed = /^\d{1,10}$/.test(seedText.trim()) && Number(seedText) > 0 && Number(seedText) <= 4294967295 ? Number(seedText) : null, badSeed = seedText.trim() !== '' && seed === null;
  return (
    <main className="cv-setup" data-testid="cv-setup" aria-label="Tournament setup">
      <div className="cv-menu-art" style={{ backgroundImage: `url(${cvArt('home/play.webp')})` }} aria-hidden="true" />
      <div className="cv-menu-shade" aria-hidden="true" />
      <header className="cv-acad-top">
        <Btn v="quiet" onClick={onBack} data-pad-cancel data-testid="cv-setup-back">
          ‹ BACK
        </Btn>
        <div>
          <p className="cv-eyebrow">
            <i />
            TOURNAMENT
          </p>
          <h1>CHOOSE YOUR FIELD</h1>
        </div>
      </header>
      <div className="cv-setup-grid">
        <section aria-labelledby="cv-diff-h">
          <h2 id="cv-diff-h">RIVAL STRENGTH</h2>
          <div className="cv-diffs" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTIES.map(x => (
              <button
                key={x}
                type="button"
                role="radio"
                aria-checked={d === x}
                className={`${d === x ? 'on' : ''} ${rec.d === x ? 'rec' : ''}`}
                onClick={() => setD(x)}
                data-testid={`cv-diff-${x}`}
              >
                <b>{DIFFICULTY_INFO[x].name}</b>
                {rec.d === x && <em>RECOMMENDED</em>}
                <span>{DIFFICULTY_INFO[x].blurb}</span>
              </button>
            ))}
          </div>
          <p className="cv-sub" data-testid="cv-diff-why">
            {d === rec.d ? rec.why : `${DIFFICULTY_INFO[rec.d].name} is recommended: ${rec.why.toLowerCase()}`}
          </p>
        </section>
        <section aria-labelledby="cv-arena-h">
          <h2 id="cv-arena-h">
            ARENA SKIN <small>cosmetic only</small>
          </h2>
          <div className="cv-arenas" role="radiogroup" aria-label="Arena skin">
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
                  <span className="img" style={{ backgroundImage: `url(${arenaImg(x)})` }} aria-hidden="true" />
                  <span className="t">
                    <b>{ARENA_INFO[x].name}</b>
                    <small>{ok ? ARENA_INFO[x].blurb : `Locked · ${m?.name}: ${m?.text}`}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <aside className="cv-rules" aria-label="Match rules">
          <h2>THE FORMAT</h2>
          <ul>
            <li>
              <b>8 conductors</b> share one pool of 32 units
            </li>
            <li>
              <b>Up to 30 rounds</b>, about 20 to 30 minutes
            </li>
            <li>
              <b>45 s</b> to plan each round
            </li>
            <li>Neutral encounters, doctrines, relics and rerolls</li>
            <li>Last conductor standing wins; placements are fixed by Integrity</li>
          </ul>
          <button type="button" className="cv-advtoggle" aria-expanded={adv} onClick={() => setAdv(v => !v)} data-testid="cv-adv">
            {adv ? '▾' : '▸'} ADVANCED
          </button>
          {adv && (
            <label className="cv-seed">
              Seed (optional)
              <input
                inputMode="numeric"
                value={seedText}
                onChange={e => setSeed(e.target.value)}
                placeholder="random"
                aria-invalid={badSeed}
                data-testid="cv-seed"
              />
              <small>{badSeed ? 'Use a whole number from 1 to 4294967295.' : 'The same seed and difficulty give the same shops, opponents and fights.'}</small>
            </label>
          )}
          <Btn
            v="primary"
            className="cv-startbtn"
            onClick={() => onStart(d, a, seed)}
            why={badSeed ? 'Fix the seed first.' : undefined}
            data-testid="cv-start"
            data-pad-default
          >
            START TOURNAMENT
            <small>
              {DIFFICULTY_INFO[d].name} · {ARENA_INFO[a].name}
            </small>
          </Btn>
        </aside>
      </div>
    </main>
  );
}
