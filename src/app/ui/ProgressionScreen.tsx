import { Num } from '../../ui/Num';
import { activeRegistry } from '../../characters/resolve';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ARENAS, ARENA_IDS, type ArenaId } from '../../content/arenas';
import {
  CONTRACTS,
  CURRENCY,
  FEATS,
  MASTERY,
  UNLOCKS,
  UNLOCK_BY_ID,
  type ContractDef,
  type UnlockDef,
  type UnlockId,
} from '../../content/meta';
import {
  contractAvailable,
  equipBoon,
  equipCrest,
  featProgress,
  masteryDone,
  masteryProgress,
  purchase,
  reqMet,
  setContract,
  type MetaState,
} from '../../sim/MetaSystem';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import { roundedTime } from '../../core/Math';
import { Cta, Frame, nice } from './b29/Kit';
import { heroPainting } from '../../presentation/forms/heroArt';
import '../vault.css';
import { ASSET_BASE } from '../assetBase';
import { HEROES } from '../../content/heroes';
import { HERO_KIT } from '../../content/heroKits';

export type ProgressTab = 'armory' | 'contracts' | 'archives';
const icon = (n: string) => `${ASSET_BASE}ui/meta/${n}.webp`;
const TABS: { id: ProgressTab; label: string }[] = [
  { id: 'armory', label: 'Armory' },
  { id: 'contracts', label: 'Contracts' },
  { id: 'archives', label: 'Records' },
];
const SUBS = [
  { id: 'runners', label: 'Runners' },
  { id: 'arenas', label: 'Arenas' },
  { id: 'feats', label: 'Feats' },
] as const;
const PLACE: Record<ProgressTab, string> = { armory: 'The relic vault', contracts: 'The pact altar', archives: 'The record hall' };
const KIND: Record<UnlockDef['kind'], string> = { boon: 'Starting boon', tool: 'Run tool', crest: 'Profile crest' };
const STANDARD = 'No extra rules. The default way to play.';
interface Props {
  /** stages earned by heroes registered after B64 (save.earned) */ earned?: Record<string, number>;
  vexForms?: [boolean, boolean];
  renF2?: boolean;
  soraF2?: boolean;
  meta: MetaState;
  unlocks: { cometheart: boolean; stillfire: boolean; ren?: boolean; sora?: boolean };
  tab: ProgressTab;
  onTab: (t: ProgressTab) => void;
  onMeta: (m: MetaState) => void;
  onBack: () => void;
  onDeploy?: () => void;
  backLabel?: string;
}

/** Marks balance + equipped crest: always visible so the player never wonders what they can afford. */
export function MarksBadge({ marks, crest }: { marks: number; crest?: string | null }) {
  return (
    <span role="img" className="pg-marks" data-testid="marks-balance" aria-label={`${marks} ${CURRENCY.name}`}>
      {crest && UNLOCK_BY_ID[crest as UnlockId] && (
        <img className="pg-crest-mini" src={icon(UNLOCK_BY_ID[crest as UnlockId].icon)} alt="" draggable={false} />
      )}
      <img src={icon('mark')} alt="" draggable={false} />
      <b>
        <Num value={marks} />
      </b>
      <em>{CURRENCY.short}</em>
    </span>
  );
}

export function ProgressionScreen({
  earned = {},
  vexForms = [false, false],
  renF2 = false,
  soraF2 = false,
  meta,
  unlocks,
  tab,
  onTab,
  onMeta,
  onBack,
  onDeploy,
  backLabel,
}: Props) {
  const [pending, setPending] = useState<UnlockId | null>(null);
  const [fresh, setFresh] = useState<UnlockId | null>(null);
  const [note, setNote] = useState('');
  const [sel, setSel] = useState<UnlockId | null>(null);
  const [ct, setCt] = useState<ContractDef['id'] | 'none' | null>(null);
  const [sub, setSub] = useState<(typeof SUBS)[number]['id']>('runners');
  const lock = useRef(0);
  const timer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    setPending(null);
  }, [tab]);
  const noRepeat = (e: KeyboardEvent) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  };
  const audio = () => sharedAbilityAudio();
  const buy = (id: UnlockId) => {
    const now = performance.now();
    if (now < lock.current) return;
    if (pending !== id) {
      setPending(id);
      lock.current = now + 220;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setPending(null), 4000);
      return;
    }
    lock.current = now + 400;
    const r = purchase(meta, id);
    setPending(null);
    if (r.ok) {
      onMeta(r.meta);
      setFresh(id);
      setNote(
        `${nice(UNLOCK_BY_ID[id].name)} is yours${r.meta.boon === id.slice(5) && UNLOCK_BY_ID[id].kind === 'boon' ? ' and equipped' : ''}`,
      );
      audio()?.ui('lv_pick');
    } else setNote(r.reason === 'funds' ? 'Not enough Marks' : 'Requirement not met');
  };
  const state = (u: UnlockDef): 'equipped' | 'owned' | 'available' | 'poor' | 'locked' => {
    if (meta.owned.includes(u.id))
      return (u.kind === 'boon' && meta.boon === u.id.slice(5)) || (u.kind === 'crest' && meta.crest === u.id) ? 'equipped' : 'owned';
    if (!reqMet(meta, u.req)) return 'locked';
    return meta.marks >= u.cost ? 'available' : 'poor';
  };
  const act = (u: UnlockDef) => {
    const st = state(u);
    if (st === 'owned' && u.kind === 'boon') {
      onMeta(equipBoon(meta, u.id.slice(5) as never));
      audio()?.ui('ui_toggle_on');
    } else if (st === 'equipped' && u.kind === 'boon') {
      onMeta(equipBoon(meta, null));
      audio()?.ui('ui_toggle_off');
    } else if (st === 'owned' && u.kind === 'crest') {
      onMeta(equipCrest(meta, u.id));
      audio()?.ui('ui_toggle_on');
    } else if (st === 'equipped' && u.kind === 'crest') {
      onMeta(equipCrest(meta, null));
      audio()?.ui('ui_toggle_off');
    } else if (st === 'available') buy(u.id);
    else if (st === 'poor') {
      setNote(`${u.cost - meta.marks} more Marks needed`);
    } else if (st === 'locked') setNote(u.req?.label ?? 'Locked');
  };
  const mark = <img className="vt-mk" src={icon('mark')} alt="" draggable={false} />;
  const tag = (u: UnlockDef) => {
    const st = state(u);
    return st === 'equipped'
      ? u.kind === 'tool'
        ? 'Owned'
        : 'Equipped'
      : st === 'owned'
        ? u.kind === 'tool'
          ? 'Owned'
          : 'Equip'
        : st === 'locked'
          ? (u.req?.label ?? 'Locked')
          : pending === u.id
            ? u.cost > 0
              ? `Confirm · −${u.cost}`
              : 'Confirm'
            : u.cost > 0
              ? `${u.cost} ${CURRENCY.short}`
              : 'Free to claim';
  };
  const selDef = UNLOCK_BY_ID[sel ?? (meta.boon ? (`boon_${meta.boon}` as UnlockId) : UNLOCKS[0].id)];
  const actLabel = (u: UnlockDef) => {
    const st = state(u);
    return u.kind === 'tool' && (st === 'equipped' || st === 'owned')
      ? 'Owned'
      : st === 'equipped'
        ? 'Unequip'
        : st === 'owned'
          ? 'Equip'
          : st === 'poor'
            ? `${u.cost - meta.marks} more needed`
            : st === 'locked'
              ? 'Locked'
              : pending === u.id
                ? u.cost > 0
                  ? `Confirm · ${u.cost}`
                  : 'Confirm'
                : u.cost > 0
                  ? `Buy for ${u.cost}`
                  : 'Claim';
  };
  const detail = () => {
    const u = selDef,
      st = state(u);
    return (
      <div className={`vt-look st-${st}`} data-testid="pa-detail" key={u.id}>
        <span className="vt-big">
          <img src={icon(u.icon)} alt="" draggable={false} />
        </span>
        <p className="vt-kind">{KIND[u.kind]}</p>
        <h3>{nice(u.name)}</h3>
        <p className="vt-effect">{u.cosmetic ? 'Shown on your profile and on your results.' : u.effect}</p>
        <p className="vt-blurb">{u.blurb}</p>
        {st === 'locked' && <p className="vt-req">To unlock: {u.req?.label.toLowerCase()}</p>}
        <Cta
          onClick={() => act(u)}
          testId="pa-action"
          pad={false}
          disabled={st === 'locked' || st === 'poor' || (u.kind === 'tool' && st !== 'available')}
        >
          {actLabel(u)}
        </Cta>
      </div>
    );
  };
  const item = (u: UnlockDef) => {
    const st = state(u);
    return (
      <li key={u.id}>
        <button
          type="button"
          className={`vt-item st-${st} ${selDef.id === u.id ? 'look' : ''} ${fresh === u.id ? 'is-new' : ''} ${pending === u.id ? 'is-pending' : ''}`}
          onClick={() => {
            setSel(u.id);
            act(u);
          }}
          onFocus={() => setSel(u.id)}
          onMouseEnter={() => setSel(u.id)}
          onKeyDown={noRepeat}
          data-testid={`unlock-${u.id}`}
          data-state={st}
          aria-pressed={st === 'equipped'}
          aria-label={`${nice(u.name)}. ${u.effect}. ${tag(u)}`}
        >
          <img src={icon(u.icon)} alt="" draggable={false} />
          <b>{nice(u.name).replace(/ (Start|Module|Crest)$/, '')}</b>
          <small>
            {(st === 'available' || st === 'poor') && u.cost > 0 && mark}
            {tag(u)}
          </small>
        </button>
      </li>
    );
  };
  const shelf = (kind: UnlockDef['kind'], title: string, hint: string) => (
    <section className={`vt-shelf k-${kind}`}>
      <h3>
        {title}
        <small>{hint}</small>
      </h3>
      <ul>{UNLOCKS.filter(u => u.kind === kind).map(item)}</ul>
    </section>
  );
  const ctItem = (c: ContractDef | null) => {
    const id = c?.id ?? null,
      on = meta.contract === id,
      ok = !c || contractAvailable(meta, c.id);
    const pick = () => {
      setCt(id ?? 'none');
      if (ok) {
        onMeta(setContract(meta, id));
        audio()?.ui('ui_toggle_on');
      } else setNote(c?.req?.label ?? '');
    };
    return (
      <li key={id ?? 'none'}>
        <button
          type="button"
          className={`vt-ct ${on ? 'on' : ''} ${(ctShown?.id ?? null) === id ? 'look' : ''} ${ok ? '' : 'locked'}`}
          onClick={pick}
          onFocus={() => setCt(id ?? 'none')}
          onMouseEnter={() => setCt(id ?? 'none')}
          onKeyDown={noRepeat}
          data-testid={`contract-${id ?? 'none'}`}
          aria-pressed={on}
          aria-label={c ? `${nice(c.name)}. ${c.rule}` : 'No contract'}
        >
          {c ? <img src={icon(c.icon)} alt="" draggable={false} /> : <i aria-hidden="true" />}
          <b>{c ? nice(c.name) : 'Standard run'}</b>
          <span>{c ? c.rule : STANDARD}</span>
          <small>
            {on ? (
              'Selected'
            ) : !ok ? (
              c!.req?.label
            ) : c ? (
              <>
                {mark}+{c.bonus}
                <u> on a win</u>
              </>
            ) : (
              'No bonus'
            )}
          </small>
        </button>
      </li>
    );
  };
  const ctShown = ct === 'none' ? null : (CONTRACTS.find(c => c.id === (ct ?? meta.contract)) ?? null);
  const ctDetail = () => {
    const c = ctShown,
      on = meta.contract === (c?.id ?? null),
      ok = !c || contractAvailable(meta, c.id);
    return (
      <div className="vt-look" data-testid="ct-detail" key={c?.id ?? 'none'}>
        <span className="vt-big">{c ? <img src={icon(c.icon)} alt="" draggable={false} /> : <i aria-hidden="true" />}</span>
        <p className="vt-kind">{c ? 'Contract' : 'No contract'}</p>
        <h3>{c ? nice(c.name) : 'Standard run'}</h3>
        <p className="vt-effect">{c ? c.rule : STANDARD}</p>
        {c && <p className="vt-blurb">{c.blurb}</p>}
        {c && (
          <p className="vt-pay">
            {mark}
            <b>+{c.bonus}</b> {CURRENCY.short} for a win
          </p>
        )}
        {!ok && <p className="vt-req">To unlock: {c!.req?.label.toLowerCase()}</p>}
        <Cta
          onClick={() => {
            onMeta(setContract(meta, c?.id ?? null));
            audio()?.ui('ui_toggle_on');
          }}
          testId="ct-action"
          pad={false}
          disabled={!ok || on}
        >
          {on ? 'Selected' : ok ? 'Take it' : 'Locked'}
        </Cta>
      </div>
    );
  };
  const totals = (() => {
    let runs = 0,
      wins = 0,
      best = 0;
    for (const h of HEROES) {
      const r = meta.heroes[h.id];
      runs += r.runs;
      wins += r.wins;
      if (r.bestSeconds && (!best || r.bestSeconds < best)) best = r.bestSeconds;
    }
    let mDone = 0,
      mAll = 0;
    for (const a of ARENA_IDS)
      for (const d of MASTERY[a]) {
        mAll++;
        if (masteryDone(meta, a, d.id)) mDone++;
      }
    return { runs, wins, best, mDone, mAll };
  })();
  const featsDone = FEATS.filter(f => meta.feats[f.id] !== undefined).length;
  const heroForms = (h: (typeof HEROES)[number]): { n: string; on: boolean; how: string }[] =>
    h.id === 'kai'
      ? [
          { n: 'FLAREBOUND', on: true, how: 'Drive 65% + F' },
          { n: 'COMETHEART', on: unlocks.cometheart, how: 'Defeat the Fracture Warden' },
          { n: 'STILLFIRE APEX', on: unlocks.stillfire, how: 'Defeat the Null Seraph' },
        ]
      : h.id === 'vex'
        ? [
            { n: 'RIFTBOUND', on: vexForms[0], how: 'Beat the Warden or Trial ch. 2' },
            { n: 'VOIDHEART EXILE', on: vexForms[1], how: 'Beat the Oathkeeper (Trial ch. 3)' },
          ]
        : HERO_KIT[h.id]?.hud
          ? (activeRegistry().get(h.id)?.forms ?? [])
              .filter(f => f.stage > 0)
              .map(f => ({
                n: f.name.toUpperCase(),
                on: (earned[h.id] ?? 0) >= f.stage,
                how: f.stage === 1 ? `Defeat the Fracture Warden as ${h.name}` : `Defeat the Null Seraph as ${h.name}`,
              }))
          : [
              {
                n: HERO_KIT[h.id].form.toUpperCase(),
                on: !!unlocks[h.id as 'ren' | 'sora'],
                how: `Defeat the Fracture Warden as ${h.name}`,
              },
              ...(h.id === 'ren'
                ? [{ n: 'ASHEN ECLIPSE', on: renF2, how: 'Defeat the Null Seraph as Ren' }]
                : h.id === 'sora'
                  ? [{ n: 'EVENTIDE SERAPH', on: soraF2, how: 'Defeat the Null Seraph as Sora' }]
                  : []),
            ];
  const sums: [string, string][] = [
    ['Runs', totals.runs.toLocaleString()],
    ['Wins', totals.wins.toLocaleString()],
    ['Win rate', totals.runs ? `${Math.round((100 * totals.wins) / totals.runs)}%` : '—'],
    ['Fastest win', totals.best ? roundedTime(totals.best) : '—'],
    ['Feats', `${featsDone}/${FEATS.length}`],
    ['Arena mastery', `${totals.mDone}/${totals.mAll}`],
  ];
  const runners = () => (
    <div className="vt-runners" data-testid="runner-records">
      {HEROES.map(h => {
        const r = meta.heroes[h.id],
          forms = heroForms(h),
          art = heroPainting(h.id, forms.filter(f => f.on).length);
        return (
          <article key={h.id} style={{ '--accent': h.accent } as CSSProperties}>
            {art && <img className={art.className} src={art.src} alt="" draggable={false} />}
            <h3>{h.name}</h3>
            <dl>
              {(
                [
                  ['Runs', r.runs],
                  ['Wins', r.wins],
                  ['Best', r.bestSeconds ? roundedTime(r.bestSeconds) : '—'],
                ] as [string, string | number][]
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <ul>
              {forms.map(f => (
                <li key={f.n} className={f.on ? 'open' : 'sealed'} title={f.on ? undefined : f.how}>
                  <b>{nice(f.n)}</b>
                  <small>{f.on ? 'Awakened' : f.how}</small>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
  const arenas = () => (
    <div className="vt-arenas">
      {ARENA_IDS.map((a: ArenaId) => {
        const r = meta.arenas[a];
        return (
          <section key={a} data-testid={`arena-${a}`} style={{ '--art': `url(${ASSET_BASE}art/menu/arena-${a}.webp)` } as CSSProperties}>
            <img src={icon(`arena_${a}`)} alt="" draggable={false} />
            <h3>{ARENAS[a].name}</h3>
            <dl>
              {(
                [
                  ['Runs', r.runs],
                  ['Wins', r.wins],
                  ['Best time', r.bestSeconds ? roundedTime(r.bestSeconds) : '—'],
                  ['Best score', r.bestScore ? r.bestScore.toLocaleString() : '—'],
                  ['Highest level', r.bestLevel || '—'],
                  ['Bosses beaten', r.wardenKills + r.seraphKills],
                ] as [string, string | number][]
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <ul>
              {MASTERY[a].map(d => {
                const done = masteryDone(meta, a, d.id),
                  p = masteryProgress(r, d.id);
                return (
                  <li key={d.id} className={done ? 'done' : ''} style={{ '--p': done ? 1 : p.value / p.goal } as CSSProperties}>
                    <b>{d.name}</b>
                    <small>{d.blurb}</small>
                    <em>
                      {done ? (
                        'Done'
                      ) : (
                        <>
                          {mark}+{d.reward}
                        </>
                      )}
                    </em>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
  const feats = () => (
    <ul className="vt-feats">
      {FEATS.map(f => {
        const p = featProgress(meta, f.id),
          count = f.goal && !p.done;
        return (
          <li
            key={f.id}
            className={p.done ? 'done' : ''}
            data-testid={`feat-${f.id}`}
            data-done={p.done}
            title={f.blurb}
            style={{ '--p': p.done ? 1 : p.value / (f.goal || 1) } as CSSProperties}
          >
            <img src={icon(f.icon)} alt="" draggable={false} />
            <b>{nice(f.name)}</b>
            <small>{f.blurb}</small>
            <em>
              {p.done ? (
                'Complete'
              ) : (
                <>
                  {count ? `${p.value.toLocaleString()} of ${f.goal!.toLocaleString()}` : null} {mark}+{f.reward}
                </>
              )}
            </em>
          </li>
        );
      })}
    </ul>
  );

  return (
    <Frame
      testId="progression"
      className={`vt vt-${tab}`}
      eyebrow={PLACE[tab]}
      title={TABS.find(x => x.id === tab)!.label}
      lit
      onBack={onBack}
      backLabel={backLabel}
      bg={tab === 'armory' ? 'art/menu/vault.webp' : tab === 'contracts' ? 'art/menu/altar.webp' : 'art/menu/library.webp'}
      right={<MarksBadge marks={meta.marks} crest={meta.crest} />}
      hints={[
        { key: 'ENTER', pad: 'A', label: 'SELECT' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
    >
      <nav className="vt-nav">
        <div className="vt-tabs" role="tablist" aria-label="Progression">
          {TABS.map(x => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={tab === x.id}
              className={tab === x.id ? 'on' : ''}
              onClick={() => onTab(x.id)}
              data-testid={`tab-${x.id}`}
              data-pad-default={x.id === tab ? '' : undefined}
            >
              {x.label}
            </button>
          ))}
        </div>
        {tab === 'archives' && (
          <div className="vt-tabs vt-subtabs" role="tablist" aria-label="Records">
            {SUBS.map(x => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={sub === x.id}
                className={sub === x.id ? 'on' : ''}
                onClick={() => setSub(x.id)}
                data-testid={`rec-${x.id}`}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}
      </nav>
      <div className="vt-pane" data-testid={`pane-${tab}`}>
        {tab === 'armory' && (
          <>
            {shelf('boon', 'Starting boons', 'One goes with you on every run')}
            {shelf('tool', 'Run tools', 'Refilled every run')}
            {shelf('crest', 'Profile crests', 'For show')}
          </>
        )}
        {tab === 'contracts' && (
          <ul className="vt-cts">
            {ctItem(null)}
            {CONTRACTS.map(ctItem)}
          </ul>
        )}
        {tab === 'archives' && (
          <>
            <dl className="vt-sum" data-testid="records-summary">
              {sums.map(([k, v], i) => (
                <div key={k} style={{ '--i': i } as CSSProperties}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {sub === 'runners' ? runners() : sub === 'arenas' ? arenas() : feats()}
          </>
        )}
      </div>
      {tab !== 'archives' && (
        <aside className="vt-side" aria-label="Details">
          {tab === 'contracts' ? ctDetail() : detail()}
        </aside>
      )}
      <footer className="vt-foot">
        <p role="status" aria-live="polite" data-testid="pg-note">
          {note ||
            `${meta.boon ? nice(UNLOCK_BY_ID[`boon_${meta.boon}` as UnlockId].name) : 'No boon'} · ${meta.contract ? nice(CONTRACTS.find(c => c.id === meta.contract)!.name) : 'standard run'}`}
        </p>
        {onDeploy && (
          <Cta onClick={onDeploy} testId="pg-deploy">
            Deploy
          </Cta>
        )}
      </footer>
    </Frame>
  );
}
