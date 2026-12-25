/** Fracture Cup: five fixtures against five clubs, a live table, ledger and a trophy finish. */
import { Ask } from '../../ui/Frame';
import { useMemo, useState, type CSSProperties } from 'react';
import { HEROES } from '../content/kits';
import {
  CUP_DURATION,
  CUP_ROUNDS,
  newCup,
  parseCup,
  placement,
  playerFixture,
  recordRound,
  standings,
  type Cup,
  type Fixture,
} from '../core/cup';
import { buildLineup } from '../core/lineup';
import type { Difficulty, HeroId } from '../core/types';
import { DIFFICULTY } from '../core/bot';
import { checkCounters } from '../save/progress';
import type { CupHistory, Profile } from '../save/save';
import type { MatchCtx, ModeApi } from './api';
import { Athletes, Crest, Figure, Page, Pick, bg, tint } from './Page';
import { arArt } from './kit';

const HOW: Record<Fixture['how'], string> = { reg: '', ot: 'after overtime', so: 'after a shoot-out', draw: 'drawn' };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const LEVELS: { v: Difficulty; label: string; hint: string }[] = (['initiate', 'adept', 'ascendant'] as const).map((v, i) => ({
  v,
  label: DIFFICULTY[v].name,
  hint: ['Slower reactions, gentle aim', 'Competent passes and banks', 'Fast reactions, sharp rotations'][i],
}));
const WORD = ['', 'Champions', 'Runners-up', 'Third place', 'Fourth place', 'Fifth place', 'Sixth place'];
/** your side of a played fixture: W, D or L */
const outcome = (f: Fixture) => {
  if (f.how === 'draw') return 'd';
  const won = f.how === 'so' ? f.sw : f.hs > f.as ? f.home : f.away;
  return won === 0 ? 'w' : 'l';
};
const BUMP: Record<Difficulty, Difficulty> = { initiate: 'adept', adept: 'ascendant', ascendant: 'ascendant' };

function finishCup(p: Profile, cup: Cup): { profile: Profile; earned: string[] } {
  const next: Profile = JSON.parse(JSON.stringify(p)) as Profile,
    earned: string[] = [],
    rows = standings(cup),
    place = rows.findIndex(r => r.club === 0) + 1,
    me = rows[place - 1];
  const h: CupHistory = { id: cup.id, at: Date.now(), placement: place, champion: place === 1, difficulty: cup.difficulty, points: me.pts };
  if (!next.cupHistory.some(x => x.id === cup.id) && !next.fixture) {
    next.cupHistory.unshift(h);
    next.cupHistory = next.cupHistory.slice(0, 20);
    next.totals.cupsFinished++;
    if (place === 1) next.totals.cupsWon++;
    checkCounters(next, earned);
  }
  return { profile: next, earned };
}

export default function CupScreen({ api }: { api: ModeApi }) {
  const { profile } = api,
    cup = useMemo(() => parseCup(profile.cup), [profile.cup]),
    [hero, setHero] = useState<HeroId>(profile.setup.hero),
    [diff, setDiff] = useState<Difficulty>(profile.setup.difficulty),
    [confirm, setConfirm] = useState(false);
  const club = (i: number) => cup!.clubs[i];
  const start = () => {
    const c = newCup({
      seed: (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
      difficulty: diff,
      hero,
      clubName: profile.setup.clubName,
      crest: profile.setup.crest,
    });
    api.commit({ ...profile, cup: c, setup: { ...profile.setup, hero } });
    setConfirm(false);
  };
  const play = () => {
    if (!cup || cup.done) return;
    const f = playerFixture(cup)!,
      foe = club(f.home === 0 ? f.away : f.home),
      st = profile.setup;
    const level = foe.strength > 1.12 || cup.round >= 3 ? BUMP[cup.difficulty] : cup.difficulty,
      tag = `${cup.id}-r${cup.round}`;
    const cfg = buildLineup({
      mode: '3v3',
      hero: cup.hero,
      mate: st.mate === cup.hero ? null : st.mate,
      mate2: st.mate2 === cup.hero ? null : st.mate2,
      difficulty: level,
      seed: (cup.seed + cup.round * 7919) >>> 0,
      clubName: club(0).name,
      foeClub: foe.name,
      foes: foe.heroes.slice(0, 3),
      arena: st.arena,
      duration: CUP_DURATION,
      goalLimit: 0,
      cup: true,
      fixture: false,
      humanName: 'You',
    });
    const round = cup.round;
    const ctx: MatchCtx = {
      id: tag,
      kind: 'cup',
      back: 'cup',
      teams: [
        { name: club(0).name, crest: club(0).crest },
        { name: foe.name, crest: foe.crest },
      ],
      subtitle: `Fixture ${round + 1} of ${CUP_ROUNDS}`,
      onDone: (r, p) => {
        const cur = parseCup(p.cup);
        if (!cur || cur.round !== round) return;
        const next = recordRound(cur, {
          mine: r.score[0],
          theirs: r.score[1],
          winner: r.winner,
          overtime: r.overtime,
          shootout: r.reason === 'shootout',
        });
        let out: Profile = { ...p, cup: next },
          earned: string[] = [];
        if (next.done) {
          const f2 = finishCup(out, next);
          out = f2.profile;
          earned = f2.earned;
        }
        return { profile: out, earned };
      },
      rematchLabel: 'Continue',
    };
    api.launch(cfg, ctx);
  };

  const ask = confirm && cup && (
    <Ask
      title={cup.done ? 'Start a new cup?' : 'Abandon this cup?'}
      calm={!!cup.done}
      yes={cup.done ? 'Start a new cup' : 'Abandon it'}
      no="Keep it"
      testId="ar-cup-confirm"
      yesTestId="ar-cup-confirm-yes"
      onNo={() => setConfirm(false)}
      onYes={() => {
        api.commit({ ...profile, cup: null });
        setConfirm(false);
      }}
    >
      {cup.done ? 'Your finished cup stays in the records.' : 'Progress in this cup will be lost. Played matches stay in your records.'}
    </Ask>
  );

  if (!cup)
    return (
      <Page
        testId="ar-cup"
        title="Fracture Cup"
        sub="The league of six clubs"
        scene={arArt('home/cup.webp')}
        onBack={api.onBack}
        className="am-cup intro"
      >
        <section className="am-enter">
          <h2>Six clubs. Five fixtures. One trophy.</h2>
          <ul className="am-facts">
            <li>
              <b>3v3</b>Three minutes a match, then overtime and a shoot-out
            </li>
            <li>
              <b>3 points</b>For a win. A shoot-out win earns 2, a shoot-out loss 1
            </li>
            <li>
              <b>Level?</b>Goal difference decides, then goals scored
            </li>
          </ul>
          <h3>How strong are they?</h3>
          <Pick label="Cup difficulty" value={diff} onChange={setDiff} options={LEVELS} className="tall" />
          {profile.cupHistory.length > 0 && (
            <p className="am-past">
              Your last cups{' '}
              {profile.cupHistory.slice(0, 5).map(h => (
                <i key={h.id} className={`p${Math.min(4, h.placement)}`}>
                  {ORD[h.placement]}
                </i>
              ))}
            </p>
          )}
          <button type="button" className="kz-b primary am-go" onClick={start} data-testid="ar-cup-start">
            Enter with {HEROES[hero].name}
          </button>
        </section>
        <Athletes label="Your athlete" value={hero} onPick={setHero} />
      </Page>
    );

  const rows = standings(cup),
    f = playerFixture(cup),
    place = placement(cup),
    foeIdx = f ? (f.home === 0 ? f.away : f.home) : -1,
    foe = foeIdx >= 0 ? club(foeIdx) : null,
    champ = cup.done && place === 1;
  const mine = cup.fixtures.filter(x => x.real),
    hard = !!foe && (foe.strength > 1.12 || cup.round >= 3),
    last = cup.fixtures.filter(x => x.played && !x.real).reverse();
  const table = (
    <section className="am-league">
      <h2>League table</h2>
      <table data-testid="ar-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Club</th>
            <th title="Played">P</th>
            <th title="Won">W</th>
            <th title="Lost">L</th>
            <th title="Goal difference">GD</th>
            <th>Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.club} data-me={r.club === 0 ? 1 : 0} data-pos={i + 1} style={{ '--i': i } as CSSProperties}>
              <td>{i + 1}</td>
              <td>
                <Crest i={club(r.club).crest} />
                <b>{club(r.club).name}</b>
              </td>
              <td>{r.p}</td>
              <td>{r.w}</td>
              <td>{r.l}</td>
              <td>
                {r.gf - r.ga > 0 ? '+' : ''}
                {r.gf - r.ga}
              </td>
              <td>
                <strong>{r.pts}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>3 points for a win, 2 for a shoot-out win, 1 for a shoot-out loss.</p>
    </section>
  );
  const road = (
    <ol className="am-road" aria-label="Your fixtures">
      {mine.map(x => {
        const o = club(x.home === 0 ? x.away : x.home),
          us = x.home === 0 ? [x.hs, x.as] : [x.as, x.hs],
          res = x.played ? outcome(x) : '',
          now = !cup.done && x.round === cup.round;
        return (
          <li key={x.round} className={`${res} ${now ? 'now' : ''}`} style={{ '--i': x.round } as CSSProperties}>
            <Crest i={o.crest} />
            <span>
              <small>{now ? 'Next' : `Round ${x.round + 1}`}</small>
              <b>{o.name}</b>
            </span>
            {x.played && (
              <strong title={HOW[x.how]}>
                {us[0]}–{us[1]}
              </strong>
            )}
          </li>
        );
      })}
    </ol>
  );

  if (cup.done)
    return (
      <Page
        testId="ar-cup"
        title="Fracture Cup"
        sub={`${DIFFICULTY[cup.difficulty].name}, full time`}
        scene={arArt('home/cup.webp')}
        onBack={api.onBack}
        className={`am-cup done ${champ ? 'champ' : ''}`}
        done
        style={tint(cup.hero)}
      >
        <div className="am-podium" aria-hidden="true">
          {champ ? (
            <>
              <i className="rays" />
              <img className="cup" src={arArt('home/trophy.webp')} alt="" />
              {Array.from({ length: 34 }, (_, i) => (
                <u
                  key={i}
                  style={{ '--x': (i * 37) % 100, '--d': (i * 0.43) % 4.2, '--c': i % 4, '--w': 3.4 + (i % 5) * 0.5 } as CSSProperties}
                />
              ))}
            </>
          ) : (
            <Crest i={club(0).crest} className="big" />
          )}
          <Figure h={cup.hero} />
        </div>
        <section className="am-ending">
          <small>{club(0).name}</small>
          <h2 data-testid="ar-cup-verdict">{WORD[place]}</h2>
          <p>
            {champ
              ? 'The Fracture Cup is yours. The trophy now stands in your records.'
              : `${club(rows[0].club).name} lift the trophy this time. ${rows[place - 1].pts} points from five fixtures.`}
          </p>
          {table}
          {road}
          <footer>
            <button type="button" className="kz-b primary am-go" onClick={() => setConfirm(true)} data-testid="ar-cup-new">
              Play another cup
            </button>
            <button type="button" className="kz-b" onClick={api.onBack}>
              Back to the arena
            </button>
          </footer>
        </section>
        {ask}
      </Page>
    );

  return (
    <Page
      testId="ar-cup"
      title="Fracture Cup"
      sub={`${DIFFICULTY[cup.difficulty].name}, round ${cup.round + 1} of ${CUP_ROUNDS}`}
      scene={arArt('home/cup.webp')}
      onBack={api.onBack}
      className="am-cup live"
      done={false}
      right={
        <button type="button" className="kz-b" onClick={() => setConfirm(true)}>
          Abandon the cup
        </button>
      }
    >
      {road}
      <div className="am-body">
        <section className="am-poster" aria-label={`Fixture ${cup.round + 1}`}>
          <div className="floor" style={bg(arArt(`stad/${profile.setup.arena}.webp`))} aria-hidden="true" />
          <div className="side us" style={tint(cup.hero)}>
            <Figure h={cup.hero} />
            <div className="club">
              <Crest i={club(0).crest} />
              <b>{club(0).name}</b>
              <small>{HEROES[cup.hero].name} and two club mates</small>
            </div>
          </div>
          <i className="vs" aria-hidden="true">
            VS
          </i>
          <div className="side them" style={tint(foe!.heroes[0])}>
            {foe!.heroes
              .slice(1, 3)
              .reverse()
              .map((h, i) => (
                <Figure key={h} h={h} className={`mate at${i}`} />
              ))}
            <Figure h={foe!.heroes[0]} />
            <div className="club">
              <Crest i={foe!.crest} />
              <b>{foe!.name}</b>
              <small>
                {foe!.heroes
                  .slice(0, 3)
                  .map(h => HEROES[h].name)
                  .join(', ')}
              </small>
            </div>
          </div>
          <footer>
            <button type="button" className="kz-b primary am-go" onClick={play} data-testid="ar-cup-play" autoFocus>
              Play fixture {cup.round + 1}
            </button>
            <p>
              3v3, {CUP_DURATION / 60} minutes{hard ? '. A tougher side than the last' : ''}
            </p>
          </footer>
        </section>
        <div className="am-side">
          {table}
          {last.length > 0 && (
            <section className="am-others">
              <h3>Elsewhere</h3>
              <ol>
                {last.map((x, i) => (
                  <li key={i}>
                    <small>R{x.round + 1}</small>
                    <span>{club(x.home).name}</span>
                    <b title={HOW[x.how]}>
                      {x.hs}–{x.as}
                    </b>
                    <span>{club(x.away).name}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
      {ask}
    </Page>
  );
}
