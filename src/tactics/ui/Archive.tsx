/** The war table: every fight already won, open for a rematch with any party. One realm at a time, each fight under the painting of whoever leads it. Rematches pay the smaller repeat reward and never move the story. */
import { useState, type CSSProperties } from 'react';
import { ARENAS, ARENA_IDS, ENCOUNTERS } from '../content';
import { CONTRACTS, MILESTONES, REPEAT_SHARE } from '../content/contracts';
import { HUNT_IDS } from '../content/encounters';
import { MATERIALS } from '../content/items';
import { battleTitle } from '../campaign/state';
import { available, type Profile } from '../progression/profile';
import { Empty } from '../../ui/Frame';
import { Fight, bg, foeScene, leadOf, realmScene } from './Kit';
import { icon } from './format';

export function Archive({ profile, onPick }: { profile: Profile; onPick: (id: string) => void }) {
  const won = CONTRACTS.filter(c => profile.cleared[c.id]),
    hunts = CONTRACTS.filter(c => HUNT_IDS.includes(c.id) && !profile.cleared[c.id] && available(profile, c)),
    of = (a: string, list = CONTRACTS) => list.filter(c => ENCOUNTERS[c.id].arena === a);
  const [realm, setRealm] = useState<string>(ARENA_IDS.find(a => of(a, won).length) ?? ARENA_IDS[0]);
  if (!won.length)
    return (
      <section className="tm-war empty" data-testid="tx-archive">
        <Empty
          title="The war table is empty"
          ghosts={['patrol', 'gloam_elite', 'warden'].map((id, i) => (
            <i key={id} style={{ ...bg(foeScene(leadOf(id))), '--i': i } as CSSProperties} />
          ))}
        >
          Every fight you win in the story is laid out here, ready to be fought again.
        </Empty>
      </section>
    );
  const wins = won.reduce((t, c) => t + profile.cleared[c.id], 0),
    waiting = (id: string) =>
      MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === id && !profile.milestones.includes(m.id));
  const open = won.reduce((t, c) => t + waiting(c.id).length, 0);
  return (
    <section className="tm-war" aria-label="Encounter archive" data-testid="tx-archive">
      <nav className="tm-realms" role="tablist" aria-label="Realms">
        {ARENA_IDS.map(a => {
          const n = of(a, won).length;
          return (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={realm === a}
              className={realm === a ? 'on' : ''}
              disabled={!n}
              onClick={() => setRealm(a)}
              data-testid={`tx-archive-${a}`}
            >
              <span className="pic" style={bg(realmScene(a))} aria-hidden="true" />
              <b>{n ? ARENAS[a].name : 'Not reached'}</b>
              <small>
                {n} of {of(a).length} won
              </small>
            </button>
          );
        })}
      </nav>
      <div className="tm-fights" key={realm}>
        {of(realm, hunts).map(c => (
          <Fight
            key={c.id}
            id={c.id}
            name={ENCOUNTERS[c.id].name}
            level={`Level ${c.level}`}
            on
            onPick={() => onPick(c.id)}
            testId={`tx-contract-${c.id}`}
            line={
              <>
                <span>
                  <img src={icon('cur_shard')} alt="Shards" />
                  {c.shards}
                </span>
                <span title={MATERIALS[c.material]}>
                  <img src={icon(`mat_${c.material}`)} alt={MATERIALS[c.material]} />
                  {c.materials}
                </span>
                <span>{c.xp} XP</span>
              </>
            }
            extra={<span className="grant">Hunt, not won yet</span>}
          />
        ))}
        {of(realm, won).map(c => {
          const grants = waiting(c.id);
          return (
            <Fight
              key={c.id}
              id={c.id}
              name={battleTitle(c.id) ?? ENCOUNTERS[c.id].name}
              level={`Level ${c.level}`}
              onPick={() => onPick(c.id)}
              testId={`tx-contract-${c.id}`}
              line={
                <>
                  <span>
                    <img src={icon('cur_shard')} alt="Shards" />
                    {Math.floor(c.shards * REPEAT_SHARE)}
                  </span>
                  <span title={MATERIALS[c.material]}>
                    <img src={icon(`mat_${c.material}`)} alt={MATERIALS[c.material]} />1
                  </span>
                  <span>{Math.floor(c.xp * REPEAT_SHARE)} XP</span>
                  <span className="dim">
                    Won {profile.cleared[c.id]} {profile.cleared[c.id] === 1 ? 'time' : 'times'}
                  </span>
                </>
              }
              extra={
                grants.length > 0 && (
                  <span className="grant">
                    {grants
                      .map(m =>
                        m.require.kind === 'clear' && m.require.hero
                          ? `${m.name}: bring ${m.require.hero[0].toUpperCase()}${m.require.hero.slice(1)}`
                          : m.name,
                      )
                      .join(' · ')}
                  </span>
                )
              }
            />
          );
        })}
      </div>
      <p className="tally">
        <span>
          <b>{won.length}</b> of {CONTRACTS.length} fights won
        </span>
        <span>
          <b>{won.filter(c => ENCOUNTERS[c.id].tier === 'boss').length}</b> bosses beaten
        </span>
        <span>
          <b>{wins}</b> victories in all
        </span>
        {hunts.length > 0 && (
          <span className="hot">
            <b>{hunts.length}</b> {hunts.length === 1 ? 'hunt' : 'hunts'} open
          </span>
        )}
        {open > 0 && (
          <span className="hot">
            <b>{open}</b> {open === 1 ? 'awakening' : 'awakenings'} still waiting
          </span>
        )}
      </p>
    </section>
  );
}
