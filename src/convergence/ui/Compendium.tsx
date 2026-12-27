/** The Compendium: every unit by its price beside its painting, four proven teams, and the reference pages of the rules. Fully operable by keyboard (arrows move through the wall, "/" searches) and by pad focus. Reads the same data as the battle core. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ORIGINS, ROLES, UNITS, defOf } from '../content/units';
import { abilityText, TARGET_TEXT } from '../content/describe';
import { activeTraits, type TraitId } from '../content/synergy';
import { togglePlan } from '../save/save';
import { PlanMark, Portrait, cvArt, unitPainting } from './kit';
import { Lore, LORE_TABS, type LoreTab } from './Lore';
import { TraitChip } from './Brief';
import { Viewer } from './Trial';
import { TIER, abilityIcon, traitIcon } from './data';
import { FormsPanel, hasFormsTab } from './Forms';
import { Page, PageTabs, Pick, Slice, bg, moveTile, tierVar } from './Page';

const TIERS = [1, 2, 3, 4, 5] as const;
const COMPS: { name: string; units: string[]; plan: string }[] = [
  {
    name: 'Aetherfall Bastion',
    units: ['aegis', 'lancer', 'cantor', 'scribe', 'citadel_bulwark', 'sora'],
    plan: 'Everyone opens shielded. Hold the front with Aegis and the Bulwark, let Lancer and Sora finish from behind.',
  },
  {
    name: 'Ashen Rush',
    units: ['bruiser', 'pursuer', 'channeler', 'kai', 'sov_arm', 'fledgling'],
    plan: 'Extra starting energy means spells fire at once. Strike first, before slower teams are ready.',
  },
  {
    name: 'Gloam Veil',
    units: ['flanker', 'choir_line', 'choir_cone', 'choir_ring', 'singularity_husk', 'ren'],
    plan: 'Damage reduction beside allies: pack the formation tightly and let them come to you.',
  },
  {
    name: 'Paradox Marks',
    units: ['rift_mimic', 'phase_harrier', 'kit', 'sov_anchor', 'mirror_tyrant', 'vex'],
    plan: 'Marked foes take bonus damage from the whole team. Open with the Mimic and Harrier on the same target.',
  },
];
type Tab = 'units' | 'teams' | LoreTab;

export function Compendium({ plan, onPlan, onExit }: { plan: string[]; onPlan: (plan: string[]) => void; onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('units'),
    [trait, setTrait] = useState<TraitId | null>(null),
    [q, setQ] = useState(''),
    [sel, setSel] = useState('aegis'),
    search = useRef<HTMLInputElement>(null);
  const list = useMemo(
    () =>
      UNITS.filter(
        u =>
          (!trait || u.origin === trait || u.role === trait) &&
          (!q.trim() || `${u.name} ${u.origin} ${u.role} ${u.ability.name} ${u.blurb}`.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    [trait, q],
  );
  useEffect(() => {
    if (list.length && !list.some(u => u.id === sel)) setSel(list[0].id);
  }, [list, sel]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.key === 'Escape' && at === search.current) at.blur();
      else if (e.key === '/' && tab === 'units' && at.tagName !== 'INPUT') {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [tab]);
  const same = (units: string[]) => units.length === plan.length && units.every(x => plan.includes(x));
  const show = (id: string) => {
    setTrait(null);
    setQ('');
    setSel(id);
    setTab('units');
  };
  return (
    <Page
      testId="cv-compendium"
      label="Unit Compendium"
      className="cm-comp"
      title="Compendium"
      scene={cvArt('board/paradox-back.webp')}
      onBack={onExit}
      backId="cv-comp-back"
      middle={
        <PageTabs<Tab>
          label="Compendium section"
          value={tab}
          onChange={setTab}
          tabs={[{ v: 'units', label: 'Units' }, { v: 'teams', label: 'Teams' }, ...LORE_TABS]}
        />
      }
    >
      {tab === 'units' && (
        <div className="cm-roster">
          <section className="cm-wall" aria-label="Units">
            <div className="find">
              <input
                ref={search}
                type="search"
                placeholder="Name, trait or ability"
                aria-label="Search units"
                value={q}
                onChange={e => setQ(e.target.value)}
                data-testid="cv-comp-search"
              />
              <span data-testid="cv-comp-count">
                {list.length} of {UNITS.length}
              </span>
            </div>
            <div className="traits" role="group" aria-label="Filter by trait">
              {[...ORIGINS, ...ROLES].map(t => (
                <button
                  key={t}
                  type="button"
                  className={trait === t ? 'on' : ''}
                  aria-pressed={trait === t}
                  onClick={() => setTrait(trait === t ? null : t)}
                >
                  <img src={traitIcon(t)} alt="" />
                  <b>{t}</b>
                </button>
              ))}
            </div>
            <div className="tiers" onKeyDown={moveTile}>
              {TIERS.map(t => (
                <div key={t} className="row" role="group" aria-label={`${t} Aether`} style={tierVar(t)}>
                  <span className="cost" aria-hidden="true">
                    {t}
                  </span>
                  {UNITS.filter(u => u.tier === t).map(x => (
                    <button
                      key={x.id}
                      type="button"
                      className={x.id === sel ? 'sel' : ''}
                      disabled={!list.includes(x)}
                      data-unit={x.id}
                      data-testid={`cv-unit-${x.id}`}
                      aria-pressed={x.id === sel}
                      tabIndex={x.id === sel ? 0 : -1}
                      title={x.name}
                      onClick={() => setSel(x.id)}
                      onFocus={() => setSel(x.id)}
                      aria-label={`${x.name}, ${x.origin} ${x.role}, tier ${x.tier}${plan.includes(x.id) ? ', in your plan' : ''}`}
                    >
                      <Portrait def={x.id} />
                      {plan.includes(x.id) && <PlanMark />}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {!list.length && (
              <p className="none" role="status">
                No unit matches that search.
              </p>
            )}
          </section>
          <UnitPage id={sel} onTrait={setTrait} planned={plan.includes(sel)} onPlan={() => onPlan(togglePlan(plan, sel))} />
        </div>
      )}
      {tab === 'teams' && (
        <div className="cm-teams" data-testid="cv-teams">
          {COMPS.map(c => (
            <article key={c.name} style={bg(unitPainting(c.units[c.units.length - 1]))}>
              <div className="say">
                <h2>{c.name}</h2>
                <p>{c.plan}</p>
                <div className="cv-chips">
                  {activeTraits(c.units)
                    .filter(t => t.tier >= 0)
                    .slice(0, 3)
                    .map(t => (
                      <TraitChip key={t.id} id={t.id} count={t.count} tier={t.tier} />
                    ))}
                </div>
                <button
                  type="button"
                  className={`kz-b ${same(c.units) ? 'on' : ''}`}
                  aria-pressed={same(c.units)}
                  onClick={() => onPlan(same(c.units) ? [] : c.units)}
                  data-testid={`cv-plan-${c.units[0]}`}
                >
                  <PlanMark />
                  {same(c.units) ? 'Your plan' : 'Plan this team'}
                </button>
              </div>
              <div className="cm-slices">
                {c.units.map((id, i) => (
                  <Slice key={id} def={id} i={i} onClick={() => show(id)} />
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
      {tab !== 'units' && tab !== 'teams' && <Lore key={tab} tab={tab} onUnit={show} />}
    </Page>
  );
}

function UnitPage({ id, onTrait, planned, onPlan }: { id: string; onTrait: (t: TraitId) => void; planned: boolean; onPlan: () => void }) {
  const u = defOf(id),
    [zoom, setZoom] = useState(false),
    [view, setView] = useState<'about' | 'forms'>('about'),
    forms = hasFormsTab(id),
    at = forms ? view : 'about';
  return (
    <section className="cm-unit" aria-label={`${u.name} details`} data-testid="cv-comp-detail" data-unit={id} style={tierVar(u.tier)}>
      <div className={`pic ${at}`} key={id} style={bg(unitPainting(id))} aria-hidden="true" />
      <button
        type="button"
        className={`plan kz-b ${planned ? 'on' : ''}`}
        onClick={onPlan}
        aria-pressed={planned}
        title="The shop marks the units in your plan"
        data-testid="cv-comp-plan"
      >
        <PlanMark />
        <span>{planned ? 'In your plan' : 'Add to plan'}</span>
      </button>
      <button
        type="button"
        className="zoom kz-b"
        onClick={() => setZoom(true)}
        aria-label={`Enlarge the art of ${u.name}`}
        data-testid="cv-comp-zoom"
      >
        See the painting
      </button>
      <div className="say" key={`${id}-say`}>
        <p className="cost">
          <b>{u.tier}</b> Aether, {TIER[u.tier].name}
        </p>
        <h2>{u.name}</h2>
        <div className="of">
          {([u.origin, u.role] as const).map(t => (
            <button key={t} type="button" onClick={() => onTrait(t)} aria-label={`Show every ${t} unit`}>
              <img src={traitIcon(t)} alt="" />
              {t}
            </button>
          ))}
          {forms && (
            <Pick<'about' | 'forms'>
              label="What to read"
              value={at}
              onChange={setView}
              testId="cv-comp"
              options={[
                { v: 'about', label: 'Ability' },
                { v: 'forms', label: u.hero ? 'Awakening' : 'Bond' },
              ]}
            />
          )}
        </div>
        {at === 'forms' ? (
          <div className="read">
            <FormsPanel def={id} partnerOnBoard={false} />
          </div>
        ) : (
          <div className="read">
            <dl>
              {(
                [
                  ['Health', u.hp],
                  ['Attack', u.atk],
                  ['Armor', u.armor],
                  ['Resist', u.resist],
                  ['Range', u.range],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="skill">
              <img src={abilityIcon(u)} alt="" />
              <p>
                <b>{u.ability.name}</b>
                {abilityText(u, 1)}
              </p>
            </div>
            <p>
              {TARGET_TEXT[u.target]} Its blows are {u.type === 'phys' ? 'physical' : 'arcane'}.
            </p>
            <p>
              <b>To beat it</b> {u.counter}
            </p>
          </div>
        )}
      </div>
      {zoom && <Viewer title={u.name} src={unitPainting(id)} onClose={() => setZoom(false)} closeTestId="cv-zoom-close" />}
    </section>
  );
}
