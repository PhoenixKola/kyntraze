/** Quick Play: the squad you field stands on the pitch, the match is set beside it. */
import { useMemo, type CSSProperties } from 'react';
import { HEROES } from '../content/kits';
import { ARENAS, type ArenaId } from '../content/progression';
import { DIFFICULTY } from '../core/bot';
import { SPECIAL_RULES, SPECIAL_TEXT } from '../core/special';
import { HERO_IDS, MODE_SIZE, type Difficulty, type HeroId, type ModeId } from '../core/types';
import type { Setup } from '../save/save';
import { Crest, Faces, Figure, Page, Pick, bg, tint } from './Page';
import { Bars, Toggle, arArt, portrait } from './kit';

const MODES: { v: ModeId; label: string; hint: string }[] = [
  { v: '3v3', label: '3 v 3', hint: 'Standard' },
  { v: '2v2', label: '2 v 2', hint: 'Doubles' },
  { v: '1v1', label: '1 v 1', hint: 'Duel' },
];
const CLOCKS = [
    { v: 120, label: '2:00' },
    { v: 180, label: '3:00' },
    { v: 300, label: '5:00' },
    { v: 420, label: '7:00' },
  ],
  LIMITS = [
    { v: 0, label: 'None' },
    { v: 3, label: 'First to 3' },
    { v: 5, label: 'First to 5' },
  ];
const LEVELS = (['initiate', 'adept', 'ascendant'] as const).map((v, i) => ({
  v,
  label: DIFFICULTY[v].name,
  hint: ['Slower, gentle aim', 'Good passes, banks', 'Fast and sharp'][i],
}));

export function SetupScreen({
  setup,
  onChange,
  onStart,
  onBack,
  padCount,
}: {
  setup: Setup;
  onChange: (s: Setup) => void;
  onStart: () => void;
  onBack: () => void;
  padCount: number;
}) {
  const n = MODE_SIZE[setup.mode],
    set = (p: Partial<Setup>) => onChange({ ...setup, ...p }),
    hero = HEROES[setup.hero],
    arena = ARENAS.find(a => a.id === setup.arena) ?? ARENAS[0];
  const mates = useMemo(() => HERO_IDS.filter(h => h !== setup.hero), [setup.hero]),
    picked = [setup.mate, setup.mate2].slice(0, n - 1),
    spare = mates.filter(h => !picked.includes(h)),
    squad = picked.map(h => ({ h: h ?? spare.shift()!, auto: !h }));
  const pick = (h: HeroId) => set({ hero: h, mate: setup.mate === h ? null : setup.mate, mate2: setup.mate2 === h ? null : setup.mate2 });
  return (
    <Page
      testId="ar-setup"
      title="Quick Play"
      sub={`${setup.mode}, ${arena.name}`}
      scene={arArt(`stad/${arena.id}.webp`)}
      onBack={onBack}
      className="am-setup"
      style={tint(setup.hero)}
    >
      <div className="am-body">
        <section className="am-coach am-squad" data-n={n} aria-label="Your squad">
          {squad.map((m, i) => (
            <Figure key={`${i}${m.h}`} h={m.h} className={`mate at${i} ${m.auto ? 'auto' : ''}`} />
          ))}
          <Figure h={setup.hero} className="lead" />
          <div className="who" key={setup.hero}>
            <h2>{hero.name}</h2>
            <p>
              {hero.role}. {hero.style}
            </p>
            <Bars stats={hero.stats} />
          </div>
          <Faces label="Your hero" value={setup.hero} onPick={pick} />
        </section>
        <section className="am-plan">
          <div className="rows">
            <h3>Format</h3>
            <Pick label="Match format" className="tall" value={setup.mode} onChange={mode => set({ mode })} options={MODES} />
            {n > 1 && (
              <div className="mates">
                {[...Array(n - 1)].map((_, i) => {
                  const cur = i ? setup.mate2 : setup.mate,
                    name = setup.p2 && i === 0 ? 'Player 2' : n > 2 ? `Teammate ${i + 1}` : 'Teammate';
                  return (
                    <div key={i} role="group" aria-label={name}>
                      <h3>{name}</h3>
                      <span>
                        {[null, ...mates].map(h => (
                          <button
                            key={h ?? 'auto'}
                            type="button"
                            className={cur === h ? 'on' : ''}
                            disabled={h !== null && (i ? setup.mate : setup.mate2) === h}
                            onClick={() => set(i ? { mate2: h } : { mate: h })}
                            aria-pressed={cur === h}
                            title={h ? HEROES[h].name : 'Anyone'}
                          >
                            {h ? <img src={portrait(h)} alt={HEROES[h].name} /> : 'Any'}
                          </button>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <h3>Stadium</h3>
            <div className="am-stads" role="group" aria-label="Stadium">
              {ARENAS.map(a => (
                <button
                  key={a.id}
                  type="button"
                  className={setup.arena === a.id ? 'on' : ''}
                  onClick={() => set({ arena: a.id as ArenaId })}
                  aria-pressed={setup.arena === a.id}
                  aria-label={a.name}
                  title={`${a.blurb} All stadiums play the same.`}
                  data-testid={`ar-arena-${a.id}`}
                  style={bg(arArt(`stad/${a.id}.webp`))}
                >
                  <b>{a.name.split(' ')[0]}</b>
                </button>
              ))}
            </div>
            <h3>Opposition</h3>
            <Pick
              label="Difficulty"
              className="tall"
              value={setup.difficulty}
              onChange={(d: Difficulty) => set({ difficulty: d })}
              options={LEVELS}
            />
            <h3>Rules</h3>
            <Pick
              label="Special rules"
              value={setup.rule ?? ''}
              onChange={r => set({ rule: r || undefined })}
              options={[{ v: '' as const, label: 'Standard' }, ...SPECIAL_RULES.map(v => ({ v, label: SPECIAL_TEXT[v].name }))]}
              className="six"
              testId="ar-rule"
            />
            <p className="am-rule" aria-live="polite">
              {setup.rule ? SPECIAL_TEXT[setup.rule].text : 'The match as it is played in the Cup and online.'}
            </p>
            <div className="terms">
              <div>
                <h3>Match clock</h3>
                <Pick label="Match clock" value={setup.duration} onChange={duration => set({ duration })} options={CLOCKS} />
              </div>
              <div>
                <h3>Goal limit</h3>
                <Pick label="Goal limit" value={setup.goalLimit} onChange={goalLimit => set({ goalLimit })} options={LIMITS} />
              </div>
            </div>
            <Toggle
              on={setup.p2}
              onChange={p2 => set({ p2 })}
              label="Second player on this screen"
              hint={
                padCount > 0
                  ? `${padCount} gamepad${padCount > 1 ? 's' : ''} found. Player 2 uses a pad.`
                  : 'Player 2 uses the arrow keys, or a gamepad after any press on it.'
              }
            />
          </div>
          <footer>
            <p style={{ '--i': 0 } as CSSProperties}>
              <Crest i={setup.crest} />
              <b>{setup.clubName}</b>
            </p>
            <i>vs</i>
            <p>
              <Crest i={(setup.crest + 3) % 8} />
              <b>{DIFFICULTY[setup.difficulty].name} bots</b>
            </p>
            <button type="button" className="kz-b primary am-go" onClick={onStart} data-testid="ar-start">
              Start match
            </button>
          </footer>
        </section>
      </div>
    </Page>
  );
}
