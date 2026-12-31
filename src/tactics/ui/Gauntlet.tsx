/** The gauntlet between its fights: what the last win offers, who waits next, how the party stands and what it wears. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Ask } from '../../ui/Frame';
import { ENCOUNTERS, ENEMIES, HEROES } from '../content';
import { ITEMS } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { BOSS_EVERY, REST_HEAL, fightAt, maxHpOf, type Gauntlet as Kept } from '../progression/gauntlet';
import { Face, Ground, Page, TIER, foeScene, leadOf, realmScene } from './Kit';
import { icon, itemEffects } from './format';

const SIZE = ['Alone', 'In a pair', 'As three'];
export const fights = (n: number) => `${n} ${n === 1 ? 'fight' : 'fights'}`;

export function Gauntlet({
  kept,
  onStart,
  onFight,
  onTake,
  onStop,
  onBack,
}: {
  kept: Kept;
  onStart: () => void;
  onFight: () => void;
  onTake: (id: string) => void;
  onStop: () => void;
  onBack: () => void;
}) {
  const { run, best } = kept,
    offer = run?.offer ?? null,
    [ask, setAsk] = useState(false),
    main = useRef<HTMLElement>(null),
    next = run ? ENCOUNTERS[fightAt(run)] : null,
    foes = run && next ? next.sizes[run.party.length - 1].enemies : [];
  const press = useRef<(k: string) => boolean>(() => false);
  press.current = k => {
    if (ask) return false;
    if (k === 'escape') onBack();
    else if (offer?.[Number(k) - 1]) onTake(offer[Number(k) - 1]);
    else return false;
    return true;
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (press.current(e.key.toLowerCase())) e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  useEffect(() => {
    main.current?.querySelector<HTMLElement>('[data-pad-default]')?.focus();
  }, [run?.fight, !!offer]);
  let stage: ReactNode;
  if (!run || !next)
    stage = (
      <section ref={main} className="ready" key="start">
        <div className="tale">
          <h2>How far will you get?</h2>
          <ul>
            <li>One party of up to three, one fight after another. Foes grow stronger each time.</li>
            <li>Health carries over. After every win you choose a piece of gear for the whole party, or a rest.</li>
            <li>Each fifth fight is a boss, and beating it heals everyone.</li>
          </ul>
        </div>
        <button type="button" className="kz-b primary" onClick={onStart} data-testid="tx-gauntlet-start" data-pad-default>
          Choose the party
        </button>
      </section>
    );
  else if (offer)
    stage = (
      <section ref={main} className="offer" key={`offer-${run.fight}`} aria-label="Choose one">
        <h2>
          Choose one <small>before fight {run.fight}</small>
        </h2>
        <div className="cards">
          {offer.map((id, i) => {
            const it = ITEMS[id];
            return (
              <button
                key={id}
                type="button"
                className={it?.rarity ?? 'rest'}
                style={{ '--i': i } as CSSProperties}
                onClick={() => onTake(id)}
                data-testid={`tx-gauntlet-take-${i}`}
                data-gear={id}
                {...(i === 0 ? { 'data-pad-default': true } : {})}
              >
                <img src={icon(it?.icon ?? 'menu_rest')} alt="" draggable={false} />
                <b>{it?.name ?? 'Rest'}</b>
                {it ? (
                  <span>
                    {itemEffects(it)
                      .split(' · ')
                      .map(x => (
                        <em key={x}>{x}</em>
                      ))}
                  </span>
                ) : (
                  <span>
                    <em>Everyone gets {Math.round(REST_HEAL * 100)}% of their health back</em>
                  </span>
                )}
                <kbd>{i + 1}</kbd>
              </button>
            );
          })}
        </div>
      </section>
    );
  else
    stage = (
      <section ref={main} className={`ready ${next.tier}`} key={`fight-${run.fight}`}>
        <div className="tale">
          <u>{TIER[next.tier]}</u>
          <h2>{next.name}</h2>
          <Ground field={next.field} />
          <p>{next.text}</p>
        </div>
        <button type="button" className="kz-b primary" onClick={onFight} data-testid="tx-gauntlet-fight" data-pad-default>
          Fight {run.fight}
        </button>
      </section>
    );
  return (
    <Page
      testId="tx-gauntlet"
      title="Gauntlet"
      sub={run ? `${fights(run.fight - 1)} won in this run` : 'Fight after fight with the same party. Your story is not touched.'}
      onBack={onBack}
      backTestId="tx-gauntlet-back"
      scene={next && !offer ? foeScene(leadOf(next.id)) : realmScene(next?.arena ?? 'gloam')}
      className={`tm-gaunt ${offer ? 'choosing' : ''}`}
    >
      {stage}
      <aside>
        {run && next && (
          <>
            <h3>Your party</h3>
            <ul className="team">
              {run.party.map(h => {
                const max = maxHpOf(run, h),
                  hp = Math.max(1, Math.round(max * run.hp[h]));
                return (
                  <li key={h} className={h} style={{ '--p': run.hp[h] } as CSSProperties}>
                    <img src={portraitUrl(h, 0)} alt="" draggable={false} />
                    <b>{HEROES[h].name}</b>
                    <small>
                      {hp} / {max}
                    </small>
                    <i aria-hidden="true" />
                  </li>
                );
              })}
            </ul>
            {run.gear.length > 0 && (
              <ul className="worn" aria-label="Gear of the whole party" data-testid="tx-gauntlet-gear">
                {run.gear.map(id => (
                  <li key={id} title={`${ITEMS[id].name}: ${itemEffects(ITEMS[id])}`} className={ITEMS[id].rarity}>
                    <img src={icon(ITEMS[id].icon)} alt={ITEMS[id].name} draggable={false} />
                  </li>
                ))}
              </ul>
            )}
            <h3>
              Fight {run.fight}
              {offer && `: ${next.name}`}
            </h3>
            <ul className="foes">
              {[...new Set(foes)].map(f => (
                <li key={f}>
                  <Face foe={ENEMIES[f].art} />
                  <span>
                    <b>
                      {ENEMIES[f].name}
                      {foes.filter(x => x === f).length > 1 && ` ×${foes.filter(x => x === f).length}`}
                    </b>
                    <small>{ENEMIES[f].weak.length ? `Weak to ${ENEMIES[f].weak.join(', ')}` : 'No weakness'}</small>
                  </span>
                </li>
              ))}
            </ul>
            <Ground field={next.field} long />
            {run.fight % BOSS_EVERY !== 0 && <p className="far">Boss in {fights(BOSS_EVERY - (run.fight % BOSS_EVERY))}</p>}
          </>
        )}
        <h3>Longest runs</h3>
        <dl data-testid="tx-gauntlet-best">
          {SIZE.map((s, i) => (
            <div key={s} className={run?.party.length === i + 1 ? 'on' : ''}>
              <dt>{s}</dt>
              <dd>{best[i] ? fights(best[i]) : 'Not tried'}</dd>
            </div>
          ))}
        </dl>
        {run && (
          <button type="button" className="kz-b" onClick={() => setAsk(true)} data-testid="tx-gauntlet-stop">
            End this run
          </button>
        )}
      </aside>
      {ask && (
        <Ask
          title="End this run?"
          yes="End it"
          no="Keep fighting"
          yesTestId="tx-gauntlet-stop-yes"
          onNo={() => setAsk(false)}
          onYes={() => {
            setAsk(false);
            onStop();
          }}
        >
          The next run starts again at fight 1. Your longest runs are kept.
        </Ask>
      )}
    </Page>
  );
}
