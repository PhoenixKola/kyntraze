/** Fracture Cup: five fixtures against five clubs, a live table, ledger and a trophy finish. */
import { useMemo, useState } from 'react';
import { HEROES } from '../content/kits';
import { CUP_DURATION, CUP_ROUNDS, newCup, parseCup, placement, playerFixture, recordRound, standings, type Cup, type Fixture } from '../core/cup';
import { buildLineup } from '../core/lineup';
import { HERO_IDS, type Difficulty, type HeroId } from '../core/types';
import { DIFFICULTY } from '../core/bot';
import { checkCounters } from '../save/progress';
import type { CupHistory, Profile } from '../save/save';
import type { MatchCtx, ModeApi } from './api';
import { HeroCard } from './Home';
import { Ic } from './icons';
import { Back, Btn, Chip, Modal, Segmented, arArt, crestArt } from './kit';

const HOW: Record<Fixture['how'], string> = { reg: '', ot: ' · OT', so: ' · SO', draw: ' · draw' };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const BUMP: Record<Difficulty, Difficulty> = { initiate: 'adept', adept: 'ascendant', ascendant: 'ascendant' };

export function finishCup(p: Profile, cup: Cup): { profile: Profile; earned: string[] } {
  const next: Profile = JSON.parse(JSON.stringify(p)) as Profile, earned: string[] = [], rows = standings(cup), place = rows.findIndex(r => r.club === 0) + 1, me = rows[place - 1];
  const h: CupHistory = { id: cup.id, at: Date.now(), placement: place, champion: place === 1, difficulty: cup.difficulty, points: me.pts };
  if (!next.cupHistory.some(x => x.id === cup.id) && !next.fixture) { next.cupHistory.unshift(h); next.cupHistory = next.cupHistory.slice(0, 20); next.totals.cupsFinished++; if (place === 1) next.totals.cupsWon++; checkCounters(next, earned); }
  return { profile: next, earned };
}

export default function CupScreen({ api }: { api: ModeApi }) {
  const { profile } = api, cup = useMemo(() => parseCup(profile.cup), [profile.cup]), [hero, setHero] = useState<HeroId>(profile.setup.hero), [diff, setDiff] = useState<Difficulty>(profile.setup.difficulty), [confirm, setConfirm] = useState(false);
  const club = (i: number) => cup!.clubs[i];
  const start = () => { const c = newCup({ seed: (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, difficulty: diff, hero, clubName: profile.setup.clubName, crest: profile.setup.crest }); api.commit({ ...profile, cup: c, setup: { ...profile.setup, hero } }); setConfirm(false); };
  const play = () => {
    if (!cup || cup.done) return; const f = playerFixture(cup)!, foe = club(f.home === 0 ? f.away : f.home), st = profile.setup;
    const level = foe.strength > 1.12 || cup.round >= 3 ? BUMP[cup.difficulty] : cup.difficulty, tag = `${cup.id}-r${cup.round}`;
    const cfg = buildLineup({ mode: '3v3', hero: cup.hero, mate: st.mate === cup.hero ? null : st.mate, mate2: st.mate2 === cup.hero ? null : st.mate2, difficulty: level, seed: (cup.seed + cup.round * 7919) >>> 0, clubName: club(0).name, foeClub: foe.name, foes: foe.heroes.slice(0, 3), arena: st.arena, duration: CUP_DURATION, goalLimit: 0, cup: true, fixture: false, humanName: 'You' });
    const round = cup.round;
    const ctx: MatchCtx = {
      id: tag, kind: 'cup', back: 'cup', teams: [{ name: club(0).name, crest: club(0).crest }, { name: foe.name, crest: foe.crest }], subtitle: `Fixture ${round + 1} of ${CUP_ROUNDS}`,
      onDone: (r, p) => {
        const cur = parseCup(p.cup); if (!cur || cur.round !== round) return; const next = recordRound(cur, { mine: r.score[0], theirs: r.score[1], winner: r.winner, overtime: r.overtime, shootout: r.reason === 'shootout' });
        let out: Profile = { ...p, cup: next }, earned: string[] = []; if (next.done) { const f2 = finishCup(out, next); out = f2.profile; earned = f2.earned; } return { profile: out, earned };
      },
      rematchLabel: 'Continue',
    };
    api.launch(cfg, ctx);
  };

  if (!cup) {
    return (
      <main className="ar-screen ar-cup" data-testid="ar-cup">
        <div className="ar-cup-art" style={{ backgroundImage: `url(${arArt('home/cup.webp')})` }} aria-hidden/>
        <header className="ar-top"><Back onClick={api.onBack}/><h2>Fracture Cup</h2><span/></header>
        <div className="ar-cup-intro">
          <section className="ar-card">
            <small className="ar-kicker">LEAGUE CUP</small><h2>Six clubs. Five fixtures. One trophy.</h2>
            <p className="ar-dim">Face every rival once in 3v3 matches of three minutes. Wins in play earn 3 points, a shoot-out win earns 2 and a shoot-out loss earns 1. Level on points: goal difference, then goals scored.</p>
            <h3>Your hero</h3><div className="ar-hrow">{HERO_IDS.map(h => <HeroCard key={h} h={h} on={hero === h} onPick={() => setHero(h)}/>)}</div>
            <h3>Difficulty</h3><Segmented label="Cup difficulty" value={diff} onChange={setDiff} options={(['initiate', 'adept', 'ascendant'] as Difficulty[]).map(d => ({ v: d, label: DIFFICULTY[d].name }))}/>
            {profile.cupHistory.length > 0 && <p className="ar-dim ar-small">Past cups: {profile.cupHistory.slice(0, 4).map(h => `${ORD[h.placement]}${h.champion ? ' ★' : ''}`).join(' · ')}</p>}
            <Btn kind="primary" className="ar-start" onClick={start} data-testid="ar-cup-start">Start the Fracture Cup</Btn>
          </section>
        </div>
      </main>
    );
  }
  const rows = standings(cup), f = playerFixture(cup), place = placement(cup), foeIdx = f ? (f.home === 0 ? f.away : f.home) : -1, foe = foeIdx >= 0 ? club(foeIdx) : null, champ = cup.done && place === 1;
  return (
    <main className="ar-screen ar-cup" data-testid="ar-cup" data-done={cup.done ? 1 : 0}>
      <div className="ar-cup-art" style={{ backgroundImage: `url(${arArt(cup.done ? 'home/trophy.webp' : 'home/cup.webp')})` }} aria-hidden />
      <header className="ar-top">
        <Back onClick={api.onBack} />
        <h2>Fracture Cup</h2>
        <Chip tone="gold">{DIFFICULTY[cup.difficulty].name}</Chip>
      </header>
      <div className="ar-cup-grid">
        <section className="ar-card ar-cup-table">
          <div className="ar-sec-h">
            <Ic n="trophy" size={18} />
            <h3>League table</h3>
          </div>
          <table className="ar-table ar-league" data-testid="ar-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Club</th>
                <th title="Played">P</th>
                <th title="Won">W</th>
                <th title="Lost">L</th>
                <th title="Shoot-out wins">SO</th>
                <th title="Goal difference">GD</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.club} data-me={r.club === 0 ? 1 : 0} data-pos={i + 1}>
                  <td>
                    <span className="ar-pos">{i + 1}</span>
                  </td>
                  <td>
                    <span className="ar-clubcell">
                      <img src={crestArt(club(r.club).crest)} alt="" width={28} height={28} />
                      {club(r.club).name}
                    </span>
                  </td>
                  <td>{r.p}</td>
                  <td>{r.w}</td>
                  <td>{r.l}</td>
                  <td>{r.sow}</td>
                  <td>
                    {r.gf - r.ga > 0 ? '+' : ''}
                    {r.gf - r.ga}
                  </td>
                  <td>
                    <b className="ar-pts">{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ar-dim ar-small">3 pts win · 2 pts shoot-out win · 1 pt shoot-out loss. Tiebreaks: goal difference, goals scored.</p>
        </section>
        <section className="ar-card ar-next">
          {cup.done ? (
            <>
              <small className="ar-kicker">{champ ? 'CHAMPIONS' : 'CUP COMPLETE'}</small>
              <h2 className="ar-cup-verdict" data-testid="ar-cup-verdict">
                {champ ? 'You won the Fracture Cup' : `Finished ${ORD[place]}`}
              </h2>
              <p className="ar-dim">
                {champ
                  ? 'A perfect finish to the season. Your trophy is in the records.'
                  : 'Every fixture counts: study the table and take another run at the trophy.'}
              </p>
              <Btn kind="primary" onClick={() => setConfirm(true)} data-testid="ar-cup-new">
                Start a new cup
              </Btn>
            </>
          ) : (
            <>
              <small className="ar-kicker">
                NEXT FIXTURE · {cup.round + 1} OF {CUP_ROUNDS}
              </small>
              <div className="ar-fix">
                <div>
                  <img src={crestArt(club(0).crest)} alt="" width={56} height={56} />
                  <b>{club(0).name}</b>
                  <span>{HEROES[cup.hero].name}</span>
                </div>
                <i>VS</i>
                <div>
                  <img src={crestArt(foe!.crest)} alt="" width={56} height={56} />
                  <b>{foe!.name}</b>
                  <span>
                    {foe!.heroes
                      .slice(0, 3)
                      .map(h => HEROES[h].name)
                      .join(' · ')}
                  </span>
                </div>
              </div>
              <p className="ar-dim ar-small">
                3v3 · {CUP_DURATION / 60} minutes · overtime then shoot-out ·{' '}
                {foe!.strength > 1.12 || cup.round >= 3 ? 'tougher opposition' : 'standard opposition'}
              </p>
              <Btn kind="primary" className="ar-start" onClick={play} data-testid="ar-cup-play" autoFocus>
                Play fixture {cup.round + 1}
              </Btn>
              <Btn kind="quiet" onClick={() => setConfirm(true)}>
                Abandon cup
              </Btn>
            </>
          )}
          <div className="ar-sec-h">
            <Ic n="stadium" size={18} />
            <h3>Ledger</h3>
          </div>
          <ol className="ar-ledger">
            {cup.fixtures
              .filter(x => x.played)
              .map((x, i) => (
                <li key={i} data-me={x.real ? 1 : 0}>
                  <small>R{x.round + 1}</small>
                  <span>{club(x.home).name}</span>
                  <b>
                    {x.hs}–{x.as}
                  </b>
                  <span>{club(x.away).name}</span>
                  <em>
                    {HOW[x.how]}
                    {x.how === 'so' ? ` (${club(x.sw).name.split(' ')[0]})` : ''}
                  </em>
                </li>
              ))}
            {cup.fixtures.every(x => !x.played) && (
              <li className="ar-ledger-empty">
                <Ic n="ball" size={22} />
                <span>No fixtures played yet. Results appear here as the cup unfolds.</span>
              </li>
            )}
          </ol>
        </section>
      </div>
      {confirm && (
        <Modal title={cup.done ? 'New cup?' : 'Abandon this cup?'} kicker="FRACTURE CUP" onClose={() => setConfirm(false)} critical testId="ar-cup-confirm">
          <p>{cup.done ? 'Your finished cup stays in the records.' : 'Progress in this cup will be lost. Played matches stay in your records.'}</p>
          <div className="ar-modal-actions">
            <Btn onClick={() => setConfirm(false)} autoFocus>
              Keep it
            </Btn>
            <Btn
              kind="danger"
              onClick={() => {
                api.commit({ ...profile, cup: null });
                setConfirm(false);
              }}
              data-testid="ar-cup-confirm-yes"
            >
              {cup.done ? 'Continue' : 'Abandon'}
            </Btn>
          </div>
        </Modal>
      )}
    </main>
  );
}
