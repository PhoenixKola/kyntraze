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
import { Card, Chip, Cta, Frame, Tabs } from './b29/Kit';
import { formsFor, heroViewOf, kitFor, type FormView } from '../heroKitView';
import { FAMILIARS, famForm } from '../../content/familiars';

const kitImg = (n: string) => `${ASSET_BASE}ui/kit/${n}.webp`;
const PORTRAIT = (h: HeroId) => `${ASSET_BASE}${portraitPath(h, 0, 'rush')}`;
const FANTASY: Partial<Record<string, string>> = {
  kai: 'A momentum fighter who snowballs through the horde and ascends through three transformations.',
  ren: 'A crimson brawler who stays in arm\'s reach and trades heavy blows for sustained pressure.',
  sora: 'An azure duelist who keeps distance with blades and rules the field from range.',
  vex: 'A fallen vanguard who punishes mistakes with ripostes and cuts through space itself.',
};
/** What each runner is for, in plain words (qualitative, no invented numbers). */
const STYLE: Partial<Record<string, string>> = { kai: 'Close range · momentum · 3 transformations', ren: 'Close range · heavy hits · 2 transformations', sora: 'Long range · blades · 2 transformations', vex: 'Mid range · ripostes and cuts · 2 transformations' };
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
const crestOf = (hero: HeroId, f: FormView) => heroViewOf(hero) ? `${ASSET_BASE}${crestPath(hero, 'rush')}` : hero === 'kai' ? kitImg(f.kitIcon) : `${ASSET_BASE}ui/heroes/${hero}-crest-${f.k === 'base' ? 'base' : 'form'}.webp`;

/** The hero's Celestial Familiar in the colour of the inspected form (its real idle frames); a silhouette while the form is locked. */
function FamPreview({ hero, fi }: { hero: HeroId; fi: number }) {
  const comp = activeRegistry().companion(hero), d = FAMILIARS[hero] ?? { title: comp.title, name: comp.name }, f = famForm(hero, fi), body = companionBody(hero, f);
  // preview staging only: each awakening shows the familiar a little larger and brighter (the in-run familiar keeps its size)
  return <div className={`hs-fam lv${Math.min(3, fi)}`} key={`${hero}-${fi}`} data-testid="hs-familiar" data-stage={fi} style={{ '--fam-s': 1 + Math.min(3, fi) * 0.17 } as CSSProperties} title={`${d.title}: assists in combat and fuses into you during Overdrive.`}>
    <span className="hs-fam-aura" aria-hidden="true"/><span className="hs-fam-ring" aria-hidden="true"/>
    <span className={`hs-fam-spr ${body.manifest}`} style={{ backgroundImage: `url(${ASSET_BASE}${body.url})` } as CSSProperties} role="img" aria-label={`${d.name}, idle`}/>
    <span className="hs-fam-tag"><em>Familiar</em><b>{d.name}</b></span>
  </div>;
}
/** Looping idle of the inspected appearance, from the real transparent game sheets. Locked appearances are a silhouette teaser. */
function Showcase({ hero, form, locked, burst }: { hero: HeroId; form: FormView; locked: boolean; burst: number }) {
  const [w, h] = form.frame;
  return <div className={`hs-stage ${locked ? 'locked' : ''}`} key={`${hero}-${form.k}-${burst}`}>
    <span className="hs-aura" aria-hidden="true"/><span className="hs-aura b" aria-hidden="true"/>
    <span className="hs-spr" style={{ '--fw': w, '--fh': h, backgroundImage: `url(${ASSET_BASE}${form.sheet})` } as CSSProperties} role="img" aria-label={locked ? 'Locked appearance, silhouette' : `${form.full}, idle`}/>
    <span className="hs-plinth" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/plinth-${Math.max(0, heroesNow().findIndex(x => x.id === hero)) % 4}.webp)` }} aria-hidden="true"/>
  </div>;
}
const PAGE = 5;
/** Four or five heroes keep the approved single column; more are paged (5 per page) with a pager that follows the selected hero, arrow / Home / End / PageUp / PageDown navigation across pages and focus that lands on the new page. */
function Roster({ heroes, hero, save, onPick }: { heroes: ReturnType<typeof heroesNow>; hero: HeroId; save: SaveV1; onPick: (h: HeroId) => void }) {
  const paged = heroes.length > PAGE, pages = paged ? Math.ceil(heroes.length / PAGE) : 1, idx = Math.max(0, heroes.findIndex(h => h.id === hero));
  const [page, setPage] = useState(() => (paged ? Math.floor(idx / PAGE) : 0)), nav = useRef<HTMLElement>(null), want = useRef<string | null>(null);
  const shown = paged ? heroes.slice(page * PAGE, page * PAGE + PAGE) : heroes;
  useEffect(() => { if (paged && Math.floor(idx / PAGE) !== page && want.current === null) setPage(Math.floor(idx / PAGE)); /* selection moved elsewhere (controller / key) */ }, [idx]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (want.current) { nav.current?.querySelector<HTMLElement>(`[data-testid="hero-card-${want.current}"]`)?.focus(); want.current = null; } }, [page]);
  const move = (e: React.KeyboardEvent, id: string) => {
    const i = heroes.findIndex(h => h.id === id); let to = i;
    if (e.key === 'ArrowDown') to = Math.min(heroes.length - 1, i + 1); else if (e.key === 'ArrowUp') to = Math.max(0, i - 1); else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = heroes.length - 1; else if (e.key === 'PageDown' && paged) to = Math.min(heroes.length - 1, (page + 1) * PAGE); else if (e.key === 'PageUp' && paged) to = Math.max(0, (page - 1) * PAGE); else return;
    e.preventDefault(); const tp = paged ? Math.floor(to / PAGE) : 0; want.current = heroes[to].id; if (tp !== page) setPage(tp); else { nav.current?.querySelector<HTMLElement>(`[data-testid="hero-card-${want.current}"]`)?.focus(); want.current = null; }
  };
  return (
    <nav ref={nav} className={`hs-roster ${paged ? 'paged' : ''}`} aria-label="Runners" data-count={heroes.length} data-page={page}>
      {shown.map(h => {
        const fs = formsFor(h.id),
          n = fs.filter(f => unlocked(save, h.id, f)).length - 1,
          m = fs.length - 1,
          i = heroes.indexOf(h);
        return (
          <Card
            key={h.id}
            on={hero === h.id}
            accent={h.accent}
            onClick={() => onPick(h.id)}
            testId={`hero-card-${h.id}`}
            className="hs-hero"
            label={`${h.name}, ${h.title}`}
            onKeyDown={(e: React.KeyboardEvent) => move(e, h.id)}
          >
            <img className="hs-face" src={PORTRAIT(h.id)} alt="" draggable={false} />
            <span className="hs-hero-t">
              <b>{h.name}</b>
              <small>{h.title.charAt(0) + h.title.slice(1).toLowerCase()}</small>
              <small className="hs-tf">
                {n}/{m} forms
              </small>
            </span>
            <i className="hs-no" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </i>
          </Card>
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
          <button type="button" onClick={() => setPage(page + 1)} disabled={page >= pages - 1} aria-label="Next page" data-testid="hero-next">
            ›
          </button>
        </div>
      )}
    </nav>
  );
}
interface Props { modeName?: string; onMode?: () => void; locked?: string | null; hero: HeroId; onHero: (h: HeroId) => void; onProgress: (tab: ProgressTab) => void; onBack: () => void; onStart: () => void; seed: string; onSeed: (value: string) => void; arena: ArenaId; onArena: () => void; save: SaveV1; }
export function HeroSelect({ modeName, onMode, locked, hero, onHero, onProgress, onBack, onStart, seed, onSeed, arena, onArena, save }: Props) {
  const HEROES = heroesNow(), sel = HEROES.find(h => h.id === hero) ?? HEROES[0], forms = formsFor(sel.id), view = heroViewOf(sel.id);
  const [fi, setFi] = useState(0), [tab, setTab] = useState<'run' | 'kit'>('run'), [burst, setBurst] = useState(0); const [codex, setCodex] = useState(false);
  useEffect(() => { setFi(0); }, [hero]);   // presentation only: inspecting a form never changes the save or the run
  const cur = forms[Math.min(fi, forms.length - 1)], isLocked = !unlocked(save, sel.id, cur), open = forms.filter(f => unlocked(save, sel.id, f)).length;
  const kit = kitFor(sel.id, Math.min(fi, forms.length - 1));
  return (
    <Frame
      testId="hero-select"
      eyebrow="01 / RUNNER SELECTION"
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
          <Chip tone="gold">{sel.title}</Chip>
          <h3 style={{ color: sel.accent }}>{sel.name}</h3>
          <p>{STYLE[sel.id] ?? view?.style ?? sel.role}</p>
          <p className="hs-fantasy">{FANTASY[sel.id] ?? view?.fantasy ?? ''}</p>
        </header>
        <Showcase hero={sel.id} form={cur} locked={isLocked} burst={burst} />
        <FamPreview hero={sel.id} fi={Math.min(fi, forms.length - 1)} />
        <div className="hs-info">
          <b>{isLocked ? 'Locked appearance' : cur.full}</b>
          <small>
            {isLocked
              ? cur.how
              : fi === 0
                ? 'Starting appearance. Transformations awaken in a run with F.'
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
                    <small>{i === 0 ? 'Base' : lk ? 'Sealed' : 'Unlocked'}</small>
                  </span>
                </button>
              </li>
            );
          })}
          <li className="hs-count">
            <Chip tone={open === forms.length ? 'gold' : 'mute'}>
              {open - 1}/{forms.length - 1} transformations
            </Chip>
          </li>
        </ul>
      </section>
      <aside className="hs-side">
        <Tabs
          tabs={[
            { id: 'run', label: 'Run setup' },
            { id: 'kit', label: 'Abilities' },
          ]}
          value={tab}
          onChange={setTab}
          testPrefix="hs-tab"
        />
        {tab === 'run' ? (
          <div className="hs-config">
            <p className="hs-sec">
              <span>Loadout</span>
              <small>Click a tile to change it</small>
            </p>
            <div className="hs-loadout" data-testid="loadout-strip" aria-label="Run loadout">
              <button type="button" className={`hs-row hs-tile ${save.meta.boon ? 'set' : ''}`} onClick={() => onProgress('armory')} data-testid="loadout-boon">
                <i aria-hidden="true">✦</i>
                <em>Boon</em>
                <b>{save.meta.boon ? UNLOCK_BY_ID[`boon_${save.meta.boon}` as UnlockId].name : 'None'}</b>
                <small>{save.meta.boon ? 'A head start for this run' : 'Pick one in the Armory'}</small>
              </button>
              <button
                type="button"
                className={`hs-row hs-tile ${save.meta.contract ? 'set risk' : ''}`}
                onClick={() => onProgress('contracts')}
                data-testid="loadout-contract"
              >
                <i aria-hidden="true">❖</i>
                <em>Contract</em>
                <b>{save.meta.contract ? CONTRACT_BY_ID[save.meta.contract].name : 'Standard run'}</b>
                <small>{save.meta.contract ? 'Harder run, bigger reward' : 'No extra risk'}</small>
              </button>
              {onMode && (
                <button type="button" className="hs-row hs-tile set" onClick={onMode} data-testid="mode-open">
                  <i aria-hidden="true">⬡</i>
                  <em>Mode</em>
                  <b>{modeName ?? 'Classic'}</b>
                  <small>Run type and co-op</small>
                </button>
              )}
              <button type="button" className="hs-row hs-tile" onClick={() => onProgress('armory')} data-testid="open-armory">
                <i aria-hidden="true">⚔</i>
                <em>Armory</em>
                <b>{save.meta.marks.toLocaleString()} Marks</b>
                <small>Spend on unlocks</small>
              </button>
            </div>
            {locked ? (
              <span className="mode-lock hs-lock" data-testid="mode-lock">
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
                <span className="hs-arena-go">Change ›</span>
              </button>
            )}
            <label className="hs-seed">
              <span>
                Run seed <small>optional · leave empty for a random run</small>
              </span>
              <input aria-label="Run seed" value={seed} onChange={e => onSeed(e.target.value)} placeholder="Random on start" />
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
          <Cta onClick={onStart} testId="start-run" sub={`${sel.name} · ${modeName ?? 'Classic'}`}>
            DEPLOY
          </Cta>
        </div>
      </aside>
    </Frame>
  );
}
