/** The club's trophy cabinet, its milestones, and the locker room where cosmetics are worn before they are chosen. */
import { useState, type CSSProperties } from 'react';
import { Empty } from '../../ui/Frame';
import { Num } from '../../ui/Num';
import { HEROES } from '../content/kits';
import { COSMETICS, COSMETIC_BY_ID, MILESTONES, type CosmeticKind, type Milestone } from '../content/progression';
import { DRILLS, DRILL_PARTS } from '../core/drills';
import { SPECIAL_TEXT } from '../core/special';
import { HERO_IDS } from '../core/types';
import type { Profile, RecordRow, Settings } from '../save/save';
import type { GoalClip } from '../save/goals';
import { Goals } from './Goals';
import { Ic, type IconName } from './icons';
import { Crest, Figure, Medal, Page, Pick, bg, tint } from './Page';
import { arArt, portrait } from './kit';

type Tab = 'records' | 'goals' | 'milestones' | 'cosmetics';
const TABS: { v: Tab; label: string }[] = [
  { v: 'records', label: 'Cabinet' },
  { v: 'goals', label: 'Goals' },
  { v: 'milestones', label: 'Milestones' },
  { v: 'cosmetics', label: 'Locker room' },
];
const KINDS: { v: CosmeticKind; label: string; one: string }[] = [
  { v: 'core', label: 'Cores', one: 'core' },
  { v: 'trail', label: 'Trails', one: 'trail' },
  { v: 'banner', label: 'Banners', one: 'banner' },
  { v: 'emblem', label: 'Emblems', one: 'emblem' },
  { v: 'celebration', label: 'Celebrations', one: 'celebration' },
];
const WORN: Record<CosmeticKind, 'coreSkin' | 'trail' | 'banner' | 'emblem' | 'celebration'> = {
  core: 'coreSkin',
  trail: 'trail',
  banner: 'banner',
  emblem: 'emblem',
  celebration: 'celebration',
};
const artFor = (kind: CosmeticKind, i: number) => arArt(`cosm/${kind === 'celebration' ? 'celeb' : kind}${i}.webp`);
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'],
  KIND_NAME = { quick: 'Quick match', cup: 'Fracture Cup', online: 'Online', private: 'Online' } as const;

function Cabinet({ profile, onPlay }: { profile: Profile; onPlay?: () => void }) {
  const [filter, setFilter] = useState<'all' | RecordRow['kind']>('all'),
    t = profile.totals,
    s = profile.setup;
  const rows = profile.records.filter(r => filter === 'all' || r.kind === filter || (filter === 'online' && r.kind === 'private')),
    share = (n: number): CSSProperties => ({ flexGrow: n }),
    pct = t.matches ? Math.round((t.wins / t.matches) * 100) : 0;
  const top = Math.max(1, ...HERO_IDS.map(h => t.byHero[h] ?? 0)),
    stats: [string, IconName, number][] = [
      ['Goals', 'ball', t.goals],
      ['Assists', 'assist', t.assists],
      ['Saves', 'shield', t.saves],
      ['Awakenings', 'bolt', t.forms],
    ];
  return (
    <div className="am-body am-cabinet">
      <section className="am-club">
        <div className="flag" style={bg(artFor('banner', profile.settings.banner))} aria-hidden="true">
          <Crest i={s.crest} />
        </div>
        <h2>{s.clubName}</h2>
        <p className="rate">
          <b>
            <Num value={pct} from={0} format={v => `${Math.round(v)}%`} />
          </b>{' '}
          won
        </p>
        <div className="wdl" aria-hidden="true">
          {t.matches > 0 && (
            <>
              <i className="w" style={share(t.wins)} />
              <i className="d" style={share(t.draws)} />
              <i className="l" style={share(t.losses)} />
            </>
          )}
        </div>
        <dl>
          <div>
            <dt>Won</dt>
            <dd>{t.wins}</dd>
          </div>
          <div>
            <dt>Drawn</dt>
            <dd>{t.draws}</dd>
          </div>
          <div>
            <dt>Lost</dt>
            <dd>{t.losses}</dd>
          </div>
        </dl>
      </section>
      <section className="am-shelves">
        <div className="shelf cups">
          <h3>
            Fracture Cups <small>{t.cupsWon ? `${t.cupsWon} won` : 'None won yet'}</small>
          </h3>
          <ul>
            {Array.from({ length: Math.max(5, Math.min(8, profile.cupHistory.length)) }, (_, i) => profile.cupHistory[i]).map((h, i) =>
              h ? (
                <li
                  key={h.id}
                  className={`p${Math.min(4, h.placement)}`}
                  style={{ '--i': i } as CSSProperties}
                  title={`${ORD[h.placement]}, ${h.points} points`}
                >
                  {h.champion ? (
                    <img src={arArt('home/trophy.webp')} alt="" />
                  ) : (
                    <Medal m={h.placement === 2 ? 2 : h.placement === 3 ? 1 : 0} />
                  )}
                  <b>{ORD[h.placement]}</b>
                </li>
              ) : (
                <li key={i} className="gap" style={{ '--i': i } as CSSProperties}>
                  <img src={arArt('home/trophy.webp')} alt="" />
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="shelf medals">
          <h3>Training medals</h3>
          <div>
            {DRILL_PARTS.map(q => {
              const all = DRILLS.filter(q.has),
                medal = (id: string) => profile.drills[id]?.medal ?? 0;
              return (
                <section key={q.id}>
                  <h4>
                    {q.name}
                    <small>
                      {all.filter(d => medal(d.id) > 0).length} of {all.length}
                    </small>
                  </h4>
                  <ul>
                    {all.map((d, i) => (
                      <li key={d.id} style={{ '--i': i } as CSSProperties} title={d.name}>
                        <Medal m={medal(d.id)} />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
        <div className="shelf sums">
          <dl>
            {stats.map(([l, ic, v]) => (
              <div key={l}>
                <dt>
                  <Ic n={ic} size={17} />
                  {l}
                </dt>
                <dd>
                  <Num value={v} from={0} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="shelf roster">
          <h3>Who you play</h3>
          <ul>
            {HERO_IDS.map(h => (
              <li key={h} style={{ ...tint(h), '--p': (t.byHero[h] ?? 0) / top } as CSSProperties}>
                <img src={portrait(h)} alt="" />
                <b>{HEROES[h].name}</b>
                <i />
                <em>{t.byHero[h] ?? 0}</em>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="am-hist">
        <header>
          <h3>Match history</h3>
          <Pick
            label="Filter"
            value={filter}
            onChange={setFilter}
            options={[
              { v: 'all', label: 'All' },
              { v: 'quick', label: 'Quick' },
              { v: 'cup', label: 'Cup' },
              { v: 'online', label: 'Online' },
            ]}
          />
        </header>
        {rows.length === 0 ? (
          <Empty
            title="No matches here yet"
            ghosts={
              <>
                <i style={bg(arArt('stad/aetherfall.webp'))} />
                <i style={bg(arArt('stad/gloam.webp'))} />
                <i style={bg(arArt('stad/paradox.webp'))} />
              </>
            }
            action={
              onPlay && (
                <button type="button" className="kz-b primary" onClick={onPlay}>
                  Play a quick match
                </button>
              )
            }
          >
            Finish a match and its score, your athlete and your numbers are kept here.
          </Empty>
        ) : (
          <ul>
            {rows.map((r, i) => {
              const w = r.winner < 0 ? 'd' : r.winner === 0 ? 'w' : 'l';
              return (
                <li key={r.id} className={w} style={{ ...tint(r.hero), '--i': Math.min(i, 12) } as CSSProperties}>
                  <img src={portrait(r.hero)} alt="" />
                  <strong>
                    {r.score[0]}–{r.score[1]}
                  </strong>
                  <span>
                    <b>
                      {w === 'w' ? 'Won' : w === 'd' ? 'Drawn' : 'Lost'} with {HEROES[r.hero].name}
                    </b>
                    <small>
                      {r.rule ? SPECIAL_TEXT[r.rule].name : KIND_NAME[r.kind]}, {r.mode}
                      {r.overtime ? ', overtime' : ''}, {new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </small>
                  </span>
                  <em>
                    <i>
                      {r.goals}
                      <small>goals</small>
                    </i>
                    <i>
                      {r.assists}
                      <small>assists</small>
                    </i>
                    <i>
                      {r.saves}
                      <small>saves</small>
                    </i>
                  </em>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

const progress = (m: Milestone, p: Profile) =>
  m.id === 'veteran'
    ? p.totals.matches
    : m.id === 'all_heroes'
      ? HERO_IDS.filter(h => (p.totals.byHero[h] ?? 0) > 0).length
      : m.id === 'drill_graduate'
        ? DRILLS.filter(d => (p.drills[d.id]?.medal ?? 0) > 0).length
        : DRILLS.filter(d => p.drills[d.id]?.medal === 3).length;
const goal = (m: Milestone) => (m.id === 'all_heroes' ? HERO_IDS.length : m.target);
function Milestones({ profile }: { profile: Profile }) {
  return (
    <ul className="am-body am-miles">
      {MILESTONES.map((m, i) => {
        const got = !!profile.milestones[m.id],
          c = m.reward ? COSMETIC_BY_ID[m.reward] : null,
          n = goal(m),
          at = n ? Math.min(n, progress(m, profile)) : 0;
        return (
          <li
            key={m.id}
            className={got ? 'got' : ''}
            data-testid={`ar-ms-${m.id}`}
            data-done={got ? 1 : 0}
            style={{ '--i': i } as CSSProperties}
          >
            <span className={`prize ${c?.kind ?? 'none'}`} style={c ? bg(artFor(c.kind, c.index)) : undefined} aria-hidden="true">
              {!c && <Medal m={got ? 3 : 0} />}
            </span>
            <span className="say">
              <b>{m.name}</b>
              <small>{m.text}</small>
              {n && !got && (
                <i className="bar" style={{ '--p': at / n } as CSSProperties}>
                  <u>
                    {at} of {n}
                  </u>
                </i>
              )}
              <em>{c ? `${got ? 'Earned' : 'Earns'} ${c.name}` : 'For the pride of it'}</em>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Locker({ profile, onSettings }: { profile: Profile; onSettings: (p: Partial<Settings>) => void }) {
  const [kind, setKind] = useState<CosmeticKind>('core'),
    [over, setOver] = useState<number | null>(null),
    s = profile.settings,
    h = profile.setup.hero;
  const show = (k: CosmeticKind) => (k === kind && over !== null ? over : s[WORN[k]]),
    shown = COSMETIC_BY_ID[`${kind}${show(kind)}`],
    from = MILESTONES.find(m => m.reward === shown.id),
    own = profile.owned.includes(shown.id);
  return (
    <div className="am-body am-locker" style={tint(h)}>
      <section className={`am-stage look-${kind}`} aria-hidden="true">
        <div className="banner" key={`b${show('banner')}`} style={bg(artFor('banner', show('banner')))} />
        <div className="party" key={`c${show('celebration')}`} style={bg(artFor('celebration', show('celebration')))} />
        <Figure h={h} />
        <div className="trail" key={`t${show('trail')}`} style={bg(artFor('trail', show('trail')))} />
        <div className="core" key={`o${show('core')}`} style={bg(artFor('core', show('core')))} />
        <div className="am-nameplate">
          <i key={`e${show('emblem')}`} style={bg(artFor('emblem', show('emblem')))} />
          <b>{profile.setup.clubName}</b>
        </div>
      </section>
      <section className="am-rack">
        <Pick
          label="Category"
          value={kind}
          onChange={k => {
            setKind(k);
            setOver(null);
          }}
          options={KINDS.map(k => ({ ...k, count: `${COSMETICS.filter(c => c.kind === k.v && profile.owned.includes(c.id)).length}/4` }))}
          testId="ar-kind"
        />
        <div className="items" onPointerLeave={() => setOver(null)}>
          {COSMETICS.filter(c => c.kind === kind).map((c, i) => {
            const mine = profile.owned.includes(c.id),
              on = s[WORN[kind]] === c.index;
            return (
              <button
                key={c.id}
                type="button"
                className={`am-item ${kind} ${on ? 'on' : ''} ${mine ? '' : 'locked'}`}
                aria-disabled={!mine}
                aria-pressed={on}
                style={{ '--i': i } as CSSProperties}
                onPointerEnter={() => setOver(c.index)}
                onFocus={() => setOver(c.index)}
                onBlur={() => setOver(null)}
                onClick={() => {
                  if (mine) onSettings({ [WORN[kind]]: c.index });
                }}
                data-testid={`ar-cos-${c.id}`}
              >
                <i style={bg(artFor(kind, c.index))} aria-hidden="true" />
                <b>{c.name}</b>
                {on ? (
                  <u>Worn</u>
                ) : (
                  !mine && (
                    <u className="lock">
                      <Ic n="lock" size={13} />
                      Locked
                    </u>
                  )
                )}
              </button>
            );
          })}
        </div>
        <div className="about" aria-live="polite">
          <h3>{shown.name}</h3>
          <p>
            {shown.blurb} {own ? '' : `Earned with ${from?.name}: ${from?.text}`}
          </p>
        </div>
        <p className="fair">Looks only: nothing here changes a match. Online, others see your banner and emblem.</p>
      </section>
    </div>
  );
}

export function RecordsScreen({
  profile,
  onBack,
  onSettings,
  onPlay,
  goals,
  onGoals,
  initial = 'records',
}: {
  profile: Profile;
  onBack: () => void;
  onSettings: (p: Partial<Settings>) => void;
  onPlay?: () => void;
  goals: GoalClip[];
  onGoals: (g: GoalClip[]) => void;
  initial?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initial),
    done = MILESTONES.filter(m => profile.milestones[m.id]).length;
  return (
    <Page
      testId="ar-records"
      title="Records"
      scene={arArt(`home/${tab === 'cosmetics' ? 'heroes' : 'records'}.webp`)}
      onBack={onBack}
      className={`am-records ${tab}`}
      middle={
        <div className="am-tabs" role="tablist" aria-label="Section">
          {TABS.map(x => (
            <button
              key={x.v}
              type="button"
              role="tab"
              aria-selected={tab === x.v}
              className={tab === x.v ? 'on' : ''}
              onClick={() => setTab(x.v)}
              data-testid={`ar-tab-${x.v}`}
            >
              {x.label}
              {x.v === 'goals' && goals.length > 0 && <em>{goals.length}</em>}
              {x.v === 'milestones' && (
                <em>
                  {done}/{MILESTONES.length}
                </em>
              )}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'records' ? (
        <Cabinet profile={profile} onPlay={onPlay} />
      ) : tab === 'goals' ? (
        <Goals goals={goals} settings={profile.settings} onGoals={onGoals} onPlay={onPlay} />
      ) : tab === 'milestones' ? (
        <Milestones profile={profile} />
      ) : (
        <Locker profile={profile} onSettings={onSettings} />
      )}
    </Page>
  );
}
