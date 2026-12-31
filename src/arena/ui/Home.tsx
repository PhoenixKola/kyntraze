/** The front page: one painting, one main action and five doors. */
import { ARENAS, MILESTONES } from '../content/progression';
import { DRILLS } from '../core/drills';
import { DIFFICULTY } from '../core/bot';
import type { Profile } from '../save/save';
import { Back, arArt, crestArt } from './kit';
import { Ic } from './icons';
import { ArtCover } from '../../ui/ArtCover';
import { useExitLabel } from '../../ui/exitLabel';
import { useEscapeBack } from '../../ui/useEscapeBack';

export type Dest = 'quick' | 'cup' | 'online' | 'train' | 'heroes' | 'records' | 'options' | 'cosmetics';
const DOORS: { id: Dest; title: string; text: string }[] = [
  { id: 'cup', title: 'Fracture Cup', text: 'Five fixtures, one trophy' },
  { id: 'online', title: 'Online', text: 'Private rooms with friends' },
  { id: 'train', title: 'Training', text: `${DRILLS.length} drills and freeplay` },
  { id: 'heroes', title: 'Heroes', text: 'Abilities and forms' },
  { id: 'records', title: 'Records', text: 'Cabinet and locker room' },
];
/** the last five results, the newest on the right */
const FORM = [0, 1, 2, 3, 4];
export function Home({
  profile,
  go,
  onBack,
  onQuick,
  cupLabel,
}: {
  profile: Profile;
  go: (d: Dest) => void;
  onBack: () => void;
  onQuick: () => void;
  cupLabel: string;
}) {
  const exitLabel = useExitLabel();
  useEscapeBack(true, onBack);
  const s = profile.setup,
    t = profile.totals,
    medals = Object.values(profile.drills).filter(m => m.medal > 0).length,
    stad = ARENAS.find(a => a.id === s.arena) ?? ARENAS[0];
  const live: Partial<Record<Dest, string>> = {
    cup: cupLabel,
    train: medals ? `${medals} of ${DRILLS.length} drills passed` : undefined,
    records: Object.keys(profile.milestones).length
      ? `${Object.keys(profile.milestones).length} of ${MILESTONES.length} milestones`
      : undefined,
  };
  return (
    <main className="am am-home" data-testid="ar-home">
      <div className="am-bg" style={{ backgroundImage: `url(${arArt('home/key.webp')})` }} aria-hidden="true" />
      <header className="am-head">
        <Back onClick={onBack} label={exitLabel} />
        <div className="am-right">
          <button
            type="button"
            className="am-badge"
            onClick={() => go('cosmetics')}
            aria-label={`${s.clubName}, ${t.matches ? `${t.wins} won of ${t.matches}` : 'no matches yet'}. Open the locker room`}
            data-testid="ar-club"
          >
            <i
              className="flag"
              style={{ backgroundImage: `url(${arArt(`cosm/banner${profile.settings.banner}.webp`)})` }}
              aria-hidden="true"
            >
              <img src={crestArt(s.crest)} alt="" />
            </i>
            <span>
              <b>{s.clubName}</b>
              {t.matches ? (
                <small>
                  {t.wins} won of {t.matches}
                  {t.cupsWon > 0 && `, ${t.cupsWon} ${t.cupsWon === 1 ? 'cup' : 'cups'}`}
                </small>
              ) : (
                <small>Dress your club</small>
              )}
              <em aria-hidden="true">
                {FORM.map(i => {
                  const r = profile.records[FORM.length - 1 - i];
                  return <u key={i} data-r={!r ? '' : r.winner < 0 ? 'd' : r.winner === 0 ? 'w' : 'l'} />;
                })}
              </em>
            </span>
          </button>
          <button type="button" className="kz-b" onClick={() => go('options')} data-testid="ar-options-btn">
            <Ic n="gear" size={19} />
            Options
          </button>
        </div>
      </header>
      <section className="am-logo">
        <h1>
          <span>Fracture</span> <span>Arena</span>
        </h1>
        <p>Strike, boost and awaken to put the core in their goal.</p>
      </section>
      <nav className="am-gates" aria-label="Game modes">
        <button type="button" className="play" onClick={onQuick} data-testid="ar-quick">
          <i style={{ backgroundImage: `url(${arArt('home/quick.webp')})` }} aria-hidden="true" />
          <span>
            <b>Play a match</b>
            <small>
              {s.mode}, {DIFFICULTY[s.difficulty].name} bots, {stad.name}
            </small>
          </span>
        </button>
        {DOORS.map((d, i) => (
          <button
            key={d.id}
            type="button"
            onClick={() => go(d.id)}
            data-testid={`ar-tile-${d.id}`}
            style={{ '--i': i + 1 } as React.CSSProperties}
          >
            <i style={{ backgroundImage: `url(${arArt(`home/${d.id}.webp`)})` }} aria-hidden="true" />
            <span>
              <b>{d.title}</b>
              <small>{live[d.id] ?? d.text}</small>
            </span>
          </button>
        ))}
      </nav>
      <ArtCover />
    </main>
  );
}
