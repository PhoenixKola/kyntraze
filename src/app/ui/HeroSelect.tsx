import { byTouch } from '../../ui/touch';
import { ArtCover } from '../../ui/ArtCover';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { MasteryCodex } from './MasteryUi';
import { profileOf } from '../../sim/mastery/rules';
import { heroesNow, type HeroId } from '../../content/heroes';
import { activeRegistry, companionBody, crestPath, portraitPath } from '../../characters/resolve';
import { ARENAS, type ArenaId } from '../../content/arenas';
import { arenaCardUrl } from './ArenaSelect';
import type { SaveV1 } from '../../sim/SaveSystem';
import { ASSET_BASE } from '../assetBase';
import type { ProgressTab } from './ProgressionScreen';
import { CONTRACT_BY_ID, UNLOCK_BY_ID, type UnlockId } from '../../content/meta';
import { Cta, Frame, nice } from './b29/Kit';
import { heroPainting } from '../../presentation/forms/heroArt';
import '../heroes.css';
import { formsFor, heroViewOf, kitFor, type FormView } from '../heroKitView';
import { FAMILIARS, famForm } from '../../content/familiars';

const kitImg = (n: string) => `${ASSET_BASE}ui/kit/${n}.webp`;
const meta = (n: string) => `${ASSET_BASE}ui/meta/${n}.webp`;
const PORTRAIT = (h: HeroId) => `${ASSET_BASE}${portraitPath(h, 0, 'rush')}`;
const FANTASY: Partial<Record<string, string>> = {
  kai: 'A momentum fighter who snowballs through the horde and ascends through three transformations.',
  ren: "A crimson brawler who stays in arm's reach and trades heavy blows for sustained pressure.",
  sora: 'An azure duelist who keeps distance with blades and rules the field from range.',
  vex: 'A fallen vanguard who punishes mistakes with ripostes and cuts through space itself.',
};
/** What each runner is for, in plain words (qualitative, no invented numbers). */
const STYLE: Partial<Record<string, string>> = {
  kai: 'Close range · momentum · 3 transformations',
  ren: 'Close range · heavy hits · 2 transformations',
  sora: 'Long range · blades · 2 transformations',
  vex: 'Mid range · ripostes and cuts · 2 transformations',
};
const unlocked = (save: SaveV1, hero: HeroId, f: FormView) =>
  heroViewOf(hero)
    ? f.k === 'base' || !!heroViewOf(hero)!.unlocked?.(save, f)
    : f.k === 'base' || (f.k === 'f1' && hero === 'kai')
      ? true
      : hero === 'kai'
        ? !!save.unlocks?.[f.k === 'f2' ? 'cometheart' : 'stillfire']
        : hero === 'vex'
          ? !!save.b22?.vexForms?.[f.k === 'f1' ? 0 : 1]
          : hero === 'ren' && f.k === 'f2'
            ? !!save.b22?.renF2
            : hero === 'sora' && f.k === 'f2'
              ? !!save.b22?.soraF2
              : !!save.unlocks?.[hero as 'ren' | 'sora'];
const crestOf = (hero: HeroId, f: FormView) =>
  heroViewOf(hero)
    ? `${ASSET_BASE}${crestPath(hero, 'rush')}`
    : hero === 'kai'
      ? kitImg(f.kitIcon)
      : `${ASSET_BASE}ui/heroes/${hero}-crest-${f.k === 'base' ? 'base' : 'form'}.webp`;

/** The hero's Celestial Familiar in the colour of the inspected form (its real idle frames); a silhouette while the form is locked. */
function FamPreview({ hero, fi }: { hero: HeroId; fi: number }) {
  const comp = activeRegistry().companion(hero),
    d = FAMILIARS[hero] ?? { title: comp.title, name: comp.name },
    f = famForm(hero, fi),
    body = companionBody(hero, f);
  // preview staging only: each awakening shows the familiar a little larger and brighter (the in-run familiar keeps its size)
  return (
    <div
      className={`hs-fam lv${Math.min(3, fi)}`}
      key={`${hero}-${fi}`}
      data-testid="hs-familiar"
      data-stage={fi}
      style={{ '--fam-s': 1 + Math.min(3, fi) * 0.17 } as CSSProperties}
      title={`${d.title}: assists in combat and fuses into you during Overdrive.`}
    >
      <span className="hs-fam-aura" aria-hidden="true" />
      <span className="hs-fam-ring" aria-hidden="true" />
      <span
        className={`hs-fam-spr ${body.manifest}`}
        style={{ backgroundImage: `url(${ASSET_BASE}${body.url})` } as CSSProperties}
        role="img"
        aria-label={`${d.name}, idle`}
      />
      <span className="hs-fam-tag">
        <em>Familiar</em>
        <b>{d.name}</b>
      </span>
    </div>
  );
}
/** Looping idle of the inspected appearance, from the real transparent game sheets. Locked appearances are a silhouette teaser. */
function Showcase({ hero, form, locked, burst }: { hero: HeroId; form: FormView; locked: boolean; burst: number }) {
  const [w, h] = form.frame;
  return (
    <div className={`hs-stage ${locked ? 'locked' : ''}`} key={`${hero}-${form.k}-${burst}`}>
      <span className="hs-aura" aria-hidden="true" />
      <span className="hs-aura b" aria-hidden="true" />
      <span
        className="hs-spr"
        style={{ '--fw': w, '--fh': h, backgroundImage: `url(${ASSET_BASE}${form.sheet})` } as CSSProperties}
        role="img"
        aria-label={locked ? 'Locked appearance, silhouette' : `${form.full}, idle`}
      />
      <span
        className="hs-plinth"
        style={{
          backgroundImage: `url(${ASSET_BASE}art/nexus/plinth-${
            Math.max(
              0,
              heroesNow().findIndex(x => x.id === hero),
            ) % 4
          }.webp)`,
        }}
        aria-hidden="true"
      />
    </div>
  );
}
const PAGE = 5;
/** Four or five heroes keep the approved single column; more are paged (5 per page) with a pager that follows the selected hero, arrow / Home / End / PageUp / PageDown navigation across pages and focus that lands on the new page. */
function Roster({
  heroes,
  hero,
  save,
  onPick,
}: {
  heroes: ReturnType<typeof heroesNow>;
  hero: HeroId;
  save: SaveV1;
  onPick: (h: HeroId) => void;
}) {
  const paged = heroes.length > PAGE,
    pages = paged ? Math.ceil(heroes.length / PAGE) : 1,
    idx = Math.max(
      0,
      heroes.findIndex(h => h.id === hero),
    );
  const [page, setPage] = useState(() => (paged ? Math.floor(idx / PAGE) : 0)),
    nav = useRef<HTMLElement>(null),
    want = useRef<string | null>(null);
  const shown = paged ? heroes.slice(page * PAGE, page * PAGE + PAGE) : heroes;
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the selection only; turning the page by hand must not be undone
  useEffect(() => {
    if (paged && Math.floor(idx / PAGE) !== page && want.current === null)
      setPage(Math.floor(idx / PAGE)); /* selection moved elsewhere (controller / key) */
  }, [idx]);
  useEffect(() => {
    if (want.current) {
      nav.current?.querySelector<HTMLElement>(`[data-testid="hero-card-${want.current}"]`)?.focus();
      want.current = null;
    }
  }, [page]);
  const move = (e: React.KeyboardEvent, id: string) => {
    const i = heroes.findIndex(h => h.id === id);
    let to = i;
    if (e.key === 'ArrowDown') to = Math.min(heroes.length - 1, i + 1);
    else if (e.key === 'ArrowUp') to = Math.max(0, i - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = heroes.length - 1;
    else if (e.key === 'PageDown' && paged) to = Math.min(heroes.length - 1, (page + 1) * PAGE);
    else if (e.key === 'PageUp' && paged) to = Math.max(0, (page - 1) * PAGE);
    else return;
    e.preventDefault();
    const tp = paged ? Math.floor(to / PAGE) : 0;
    want.current = heroes[to].id;
    if (tp !== page) setPage(tp);
    else {
      nav.current?.querySelector<HTMLElement>(`[data-testid="hero-card-${want.current}"]`)?.focus();
      want.current = null;
    }
  };
  return (
    <nav ref={nav} className={`hs-roster ${paged ? 'paged' : ''}`} aria-label="Runners" data-count={heroes.length} data-page={page}>
      {shown.map(h => {
        const fs = formsFor(h.id),
          n = fs.filter(f => unlocked(save, h.id, f)).length - 1,
          m = fs.length - 1;
        return (
          <button
            key={h.id}
            type="button"
            className={`hs-hero ${hero === h.id ? 'on' : ''}`}
            style={{ '--c': h.accent } as CSSProperties}
            onClick={() => onPick(h.id)}
            onKeyDown={e => move(e, h.id)}
            aria-pressed={hero === h.id}
            aria-label={`${h.name}, ${h.title}`}
            data-testid={`hero-card-${h.id}`}
          >
            <img className="hs-face" src={PORTRAIT(h.id)} alt="" draggable={false} />
            <span className="hs-hero-t">
              <b>{h.name}</b>
              <small>{h.title.charAt(0) + h.title.slice(1).toLowerCase()}</small>
            </span>
            <span className="hs-pips" role="img" aria-label={`${n} of ${m} forms`}>
              {Array.from({ length: m }, (_, k) => (
                <i key={k} className={k < n ? 'on' : ''} />
              ))}
            </span>
          </button>
        );
      })}
      {paged && (
        <div className="hs-pager" role="group" aria-label="Runner pages">
          <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} aria-label="Previous page" data-testid="hero-prev">
            ‹
          </button>
          <span aria-live="polite" data-testid="hero-page">
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            onClick={() => setPage(page + 1)}
            disabled={page >= pages - 1}
            aria-label="Next page"
            data-testid="hero-next"
          >
            ›
          </button>
        </div>
      )}
    </nav>
  );
}
interface Props {
  modeName?: string;
  modeId?: string;
  onMode?: () => void;
  locked?: string | null;
  hero: HeroId;
  onHero: (h: HeroId) => void;
  onProgress: (tab: ProgressTab) => void;
  onBack: () => void;
  onStart: () => void;
  onPractise: () => void;
  seed: string;
  onSeed: (value: string) => void;
  arena: ArenaId;
  onArena: () => void;
  save: SaveV1;
}
export function HeroSelect({
  modeName,
  modeId = 'classic',
  onMode,
  locked,
  hero,
  onHero,
  onProgress,
  onBack,
  onStart,
  onPractise,
  seed,
  onSeed,
  arena,
  onArena,
  save,
}: Props) {
  const HEROES = heroesNow(),
    sel = HEROES.find(h => h.id === hero) ?? HEROES[0],
    forms = formsFor(sel.id),
    view = heroViewOf(sel.id);
  const [fi, setFi] = useState(0),
    [tab, setTab] = useState<'run' | 'kit'>('run'),
    [burst, setBurst] = useState(0);
  const [codex, setCodex] = useState(false);
  useEffect(() => {
    setFi(0);
  }, [hero]); // presentation only: inspecting a form never changes the save or the run
  const cur = forms[Math.min(fi, forms.length - 1)],
    isLocked = !unlocked(save, sel.id, cur);
  const art = heroPainting(sel.id, Math.min(fi, forms.length - 1)),
    boon = save.meta.boon ? UNLOCK_BY_ID[`boon_${save.meta.boon}` as UnlockId] : null,
    contract = save.meta.contract ? CONTRACT_BY_ID[save.meta.contract] : null;
  const tile = (kind: string, value: string, img: string | null, go: () => void, testId: string, hint: string) => (
    <button type="button" className="hs-row hs-tile" onClick={go} data-testid={testId} title={hint}>
      {img ? <img src={img} alt="" draggable={false} /> : <i aria-hidden="true" />}
      <em>{kind}</em>
      <b>{value}</b>
    </button>
  );
  const kit = kitFor(sel.id, Math.min(fi, forms.length - 1));
  return (
    <Frame
      testId="hero-select"
      eyebrow="Runner selection"
      title="Who faces the fracture?"
      onBack={onBack}
      className="hs"
      accent={sel.accent}
      bg="art/menu/hero_chamber.webp"
      lit
      hints={[
        { key: 'ENTER', pad: 'A', label: 'DEPLOY' },
        { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
    >
      <Roster
        heroes={HEROES}
        hero={hero}
        save={save}
        onPick={h => {
          onHero(h);
          setBurst(b => b + 1);
        }}
      />
      <section className="hs-spot" style={{ '--c': sel.accent } as CSSProperties} aria-live="polite" aria-label={`${sel.name} showcase`}>
        <header className="hs-name">
          <p className="hs-title">{sel.title.charAt(0) + sel.title.slice(1).toLowerCase()}</p>
          <h3>{sel.name}</h3>
          <p className="hs-style">{(STYLE[sel.id] ?? view?.style ?? sel.role).replaceAll(' · ', '\u00a0· ')}</p>
          <p className="hs-fantasy">{FANTASY[sel.id] ?? view?.fantasy ?? ''}</p>
        </header>
        {art && (
          <img
            key={`${sel.id}-${fi}`}
            className={`hs-art ${art.className} ${isLocked ? 'locked' : ''}`}
            src={art.src}
            alt=""
            draggable={false}
          />
        )}
        <div className={`hs-field ${art ? '' : 'alone'}`}>
          <Showcase hero={sel.id} form={cur} locked={isLocked} burst={burst} />
          <FamPreview hero={sel.id} fi={Math.min(fi, forms.length - 1)} />
        </div>
        <div className="hs-info">
          <b>{isLocked ? 'Locked appearance' : fi === 0 ? 'Starting form' : cur.full}</b>
          <small>
            {isLocked
              ? cur.how
              : fi === 0
                ? `Transformations awaken in a run: fill Drive, then ${byTouch('tap the form button', 'press F')}.`
                : 'Preview only. Awakens in a run once Drive is full.'}
          </small>
        </div>
        <ul className="hs-forms" style={{ '--n': forms.length } as CSSProperties} aria-label={`${sel.name} appearances`}>
          {forms.map((f, i) => {
            const lk = !unlocked(save, sel.id, f);
            return (
              <li key={f.k}>
                <button
                  type="button"
                  className={`hs-form ${i === fi ? 'insp' : ''} ${lk ? 'sealed' : ''}`}
                  onClick={() => setFi(i)}
                  aria-pressed={i === fi}
                  data-testid={`form-${f.k}`}
                  title={lk ? f.how : f.full}
                >
                  <img src={crestOf(sel.id, f)} alt="" draggable={false} />
                  <span>
                    <b>{lk ? 'Locked' : f.label}</b>
                    <small>{i === 0 ? 'Yours' : lk ? 'Sealed' : 'Unlocked'}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <aside className="hs-side">
        <div className="hs-tabs" role="tablist">
          {(
            [
              ['run', 'Run setup'],
              ['kit', 'Abilities'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'on' : ''}
              onClick={() => setTab(id)}
              data-testid={`hs-tab-${id}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'run' ? (
          <div className="hs-config">
            <div role="group" className="hs-loadout" data-testid="loadout-strip" aria-label="Run loadout">
              {onMode &&
                tile(
                  'Mode',
                  nice(modeName ?? 'Classic'),
                  `${ASSET_BASE}art/menu/mode-${modeId}.webp`,
                  onMode,
                  'mode-open',
                  'Run type and co-op',
                )}
              {tile(
                'Boon',
                boon ? nice(boon.name) : 'None yet',
                boon ? meta(boon.icon) : null,
                () => onProgress('armory'),
                'loadout-boon',
                boon ? boon.effect : 'Pick one in the Armory',
              )}
              {tile(
                'Contract',
                contract ? nice(contract.name) : 'Standard run',
                contract ? meta(contract.icon) : null,
                () => onProgress('contracts'),
                'loadout-contract',
                contract ? contract.rule : 'No extra risk',
              )}
              {tile(
                'Armory',
                `${save.meta.marks.toLocaleString()} Marks`,
                meta('mark'),
                () => onProgress('armory'),
                'open-armory',
                'Spend them on unlocks',
              )}
            </div>
            {locked ? (
              <span className="hs-lock" data-testid="mode-lock">
                {locked}
              </span>
            ) : (
              <button
                type="button"
                className="hs-arena"
                onClick={onArena}
                data-testid="arena-open"
                style={{ '--card': `url(${arenaCardUrl(arena)})` } as CSSProperties}
                aria-label={`Arena: ${ARENAS[arena].name}. Change arena`}
              >
                <span className="hs-arena-art" aria-hidden="true" />
                <span className="hs-arena-copy">
                  <em>Arena</em>
                  <b>{ARENAS[arena].name}</b>
                </span>
                <span className="hs-arena-go">Change</span>
              </button>
            )}
            <label className="hs-seed">
              <span>
                Run seed <small>leave empty for a random run</small>
              </span>
              <input aria-label="Run seed" value={seed} onChange={e => onSeed(e.target.value)} placeholder="Random" />
            </label>
          </div>
        ) : (
          <ul className="hs-kit b29-scroll" data-testid="hs-kit" aria-label={`${cur.full} abilities`}>
            {isLocked ? (
              <li className="hs-kit-lock">
                <b>Sealed</b>
                <small>{cur.how}</small>
              </li>
            ) : (
              kit.map(a => (
                <li key={a.key + a.name}>
                  <img
                    src={`${ASSET_BASE}ui/icons/${a.icon}.png`}
                    alt=""
                    draggable={false}
                    onError={e => {
                      e.currentTarget.style.visibility = 'hidden';
                    }}
                  />
                  <kbd>{a.key}</kbd>
                  <span>
                    <b>{a.name}</b>
                    <small>{a.text}</small>
                  </span>
                </li>
              ))
            )}
            <li className="hs-kit-ma">
              <button type="button" className="ms-opt" data-testid="hs-mastery-combos" onClick={() => setCodex(true)}>
                <b>Mastery combos</b> <small>{profileOf(sel.id).title} · optional rules</small>
              </button>
            </li>
          </ul>
        )}
        {codex && <MasteryCodex hero={sel.id} onClose={() => setCodex(false)} />}
        <div className="hs-deploy">
          <Cta onClick={onStart} testId="start-run" sub={`${nice(sel.name)} · ${nice(modeName ?? 'Classic')}`}>
            Deploy
          </Cta>
          <button
            type="button"
            className="hs-practise"
            onClick={onPractise}
            data-testid="practice-room"
            title="Any form and build, targets that never fall, damage per second"
          >
            Practice room
          </button>
        </div>
      </aside>
      <ArtCover />
    </Frame>
  );
}
