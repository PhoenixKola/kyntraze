/** The Unit Compendium: every draftable unit in a bounded, paged grid with origin, role and tier filters, text search, an art zoom and suggested compositions. Fully operable by keyboard (arrow keys move through the grid, PageUp/PageDown turn pages, "/" searches) and by pad focus. Reads the same data as the battle core. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ORIGINS, ROLES, UNITS, defOf, type UnitDef } from '../content/units';
import { activeTraits } from '../content/synergy';
import { Btn, Portrait, Seg, Tabs } from './kit';
import { Lore, LORE_TABS, type LoreTab } from './Lore';
import { TierGem, TraitChip, UnitBrief } from './Brief';
import { Modal } from './Trial';
import { TIER } from './data';
import { FormsPanel, hasFormsTab } from './Forms';

const PAGE = 9999, COLS = 4;
const COMPS: { name: string; units: string[]; plan: string }[] = [
  { name: 'Aetherfall Bastion', units: ['aegis', 'lancer', 'cantor', 'scribe', 'citadel_bulwark', 'sora'], plan: 'Everyone opens shielded. Hold the front with Aegis and the Bulwark, let Lancer and Sora finish from behind.' },
  { name: 'Ashen Rush', units: ['bruiser', 'pursuer', 'channeler', 'kai', 'sov_arm', 'fledgling'], plan: 'Extra starting energy means spells fire at once. Strike first, before slower teams are ready.' },
  { name: 'Gloam Veil', units: ['flanker', 'choir_line', 'choir_cone', 'choir_ring', 'singularity_husk', 'ren'], plan: 'Damage reduction beside allies: pack the formation tightly and let them come to you.' },
  { name: 'Paradox Marks', units: ['rift_mimic', 'phase_harrier', 'kit', 'sov_anchor', 'mirror_tyrant', 'vex'], plan: 'Marked foes take bonus damage from the whole team. Open with the Mimic and Harrier on the same target.' },
];

export function Compendium({ onExit }: { onExit: () => void }) {
  const [origin, setOrigin] = useState<'all' | (typeof ORIGINS)[number]>('all'), [role, setRole] = useState<'all' | (typeof ROLES)[number]>('all'), [tier, setTier] = useState<0 | 1 | 2 | 3 | 4 | 5>(0), [q, setQ] = useState(''), [page, setPage] = useState(0), [sel, setSel] = useState('aegis'), [zoom, setZoom] = useState(false), [tab, setTab] = useState<'units' | LoreTab>('units');
  const search = useRef<HTMLInputElement>(null), grid = useRef<HTMLDivElement>(null);
  const list = useMemo(() => UNITS.filter(u => (origin === 'all' || u.origin === origin) && (role === 'all' || u.role === role) && (!tier || u.tier === tier) && (!q.trim() || `${u.name} ${u.origin} ${u.role} ${u.ability.name} ${u.blurb}`.toLowerCase().includes(q.trim().toLowerCase()))), [origin, role, tier, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE)), pg = Math.min(page, pages - 1), shown = list.slice(pg * PAGE, pg * PAGE + PAGE);
  useEffect(() => { setPage(0); }, [origin, role, tier, q]);
  useEffect(() => { if (list.length && !list.some(u => u.id === sel)) setSel(list[0].id); }, [list, sel]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (tab !== 'units') { if (e.key === 'Escape') onExit(); return; }
      const tag = (e.target as HTMLElement)?.tagName; if (zoom || tag === 'INPUT' || tag === 'SELECT') { if (e.key === 'Escape' && tag === 'INPUT') (e.target as HTMLElement).blur(); return; }
      if (e.key === '/') { e.preventDefault(); search.current?.focus(); } else if (e.key === 'PageDown') setPage(p => Math.min(pages - 1, p + 1)); else if (e.key === 'PageUp') setPage(p => Math.max(0, p - 1)); else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [pages, zoom, onExit, tab]);
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? COLS : e.key === 'ArrowUp' ? -COLS : 0; if (!d) return; e.preventDefault();
    const n = i + d; if (n < 0 || n >= shown.length) { if (n >= shown.length && pg < pages - 1) setPage(pg + 1); else if (n < 0 && pg > 0) setPage(pg - 1); return; }
    setSel(shown[n].id); requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-unit="${shown[n].id}"]`)?.focus());
  };
  const u = defOf(sel) as UnitDef;
  return (
    <main className="cv-menu cv-comp" data-testid="cv-compendium" aria-label="Unit Compendium">
      <div className="cv-menu-shade solid" aria-hidden="true" />
      <header className="cv-comp-top">
        <Btn v="quiet" onClick={onExit} data-pad-cancel data-testid="cv-comp-back">
          ‹ MENU
        </Btn>
        <h1>UNIT COMPENDIUM</h1>
        <label className="cv-search">
          <span className="cv-sr">Search units</span>
          <input
            ref={search}
            type="search"
            placeholder="Search name, trait or ability  ( / )"
            value={q}
            onChange={e => setQ(e.target.value)}
            data-testid="cv-comp-search"
          />
        </label>
        <span className="cv-count" data-testid="cv-comp-count">
          {list.length} of {UNITS.length}
        </span>
      </header>
      <Tabs<'units' | LoreTab> label="Compendium section" value={tab} onChange={setTab} tabs={[{ v: 'units', label: 'UNITS' }, ...LORE_TABS]} />
      {tab !== 'units' ? (
        <div className="cv-comp-body lore">
          <Lore tab={tab} />
        </div>
      ) : (
        <div className="cv-comp-body">
          <section className="cv-comp-main">
            <div className="cv-filters">
              <Seg
                label="Origin"
                value={origin}
                onChange={setOrigin}
                options={[{ v: 'all', label: 'ALL' }, ...ORIGINS.map(o => ({ v: o, label: o.toUpperCase() }))]}
              />
              <Seg label="Role" value={role} onChange={setRole} options={[{ v: 'all', label: 'ALL' }, ...ROLES.map(o => ({ v: o, label: o.toUpperCase() }))]} />
              <Seg<number>
                label="Tier"
                value={tier}
                onChange={v => setTier(v as 0 | 1 | 2 | 3 | 4 | 5)}
                options={[{ v: 0, label: 'ALL' }, ...[1, 2, 3, 4, 5].map(t => ({ v: t, label: `${t}` }))]}
              />
            </div>
            <div className="cv-ugrid" role="grid" aria-label="Units" ref={grid} data-page={pg}>
              {shown.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  role="gridcell"
                  className={`cv-ucell tier-${x.tier} ${x.id === sel ? 'sel' : ''}`}
                  data-unit={x.id}
                  data-testid={`cv-unit-${x.id}`}
                  aria-selected={x.id === sel}
                  tabIndex={x.id === sel ? 0 : -1}
                  style={{ ['--tier' as string]: TIER[x.tier].c }}
                  onClick={() => setSel(x.id)}
                  onFocus={() => setSel(x.id)}
                  onKeyDown={e => move(e, i)}
                  aria-label={`${x.name}, ${x.origin} ${x.role}, tier ${x.tier}`}
                >
                  <span className="art">
                    <Portrait def={x.id} wide />
                  </span>
                  <span className="nm">{x.name}</span>
                  <span className="mt">
                    <TierGem tier={x.tier} />
                    <TraitChip id={x.origin} />
                  </span>
                </button>
              ))}
              {!shown.length && (
                <p className="cv-empty" role="status">
                  No unit matches these filters.
                </p>
              )}
            </div>
            <section className="cv-comps" aria-label="Suggested compositions">
              <h2>SUGGESTED COMPOSITIONS</h2>
              <div className="row">
                {COMPS.map(c => {
                  const st = activeTraits(c.units)
                    .filter(t => t.tier >= 0)
                    .slice(0, 2);
                  return (
                    <article key={c.name} className="cv-comp-card">
                      <h3>{c.name}</h3>
                      <div className="faces">
                        {c.units.map(id => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setSel(id);
                              setOrigin('all');
                              setRole('all');
                              setTier(0);
                              setQ('');
                            }}
                            aria-label={`Show ${defOf(id).name}`}
                          >
                            <Portrait def={id} />
                          </button>
                        ))}
                      </div>
                      <p>{c.plan}</p>
                      <div className="cv-chips">
                        {st.map(t => (
                          <TraitChip key={t.id} id={t.id} count={t.count} tier={t.tier} />
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </section>
          <aside className="cv-comp-side" aria-label={`${u.name} details`} data-testid="cv-comp-detail" data-unit={u.id}>
            <button type="button" className="cv-zoom" onClick={() => setZoom(true)} aria-label={`Enlarge the art of ${u.name}`} data-testid="cv-comp-zoom">
              <Portrait def={u.id} wide />
              <span>ZOOM</span>
            </button>
            <UnitBrief def={u.id} />
            {hasFormsTab(u.id) && (
              <details className="cv-comp-forms" data-testid="cv-comp-forms">
                <summary>{u.hero ? 'AWAKENINGS & FUSION' : 'BOND & FUSION'}</summary>
                <FormsPanel def={u.id} partnerOnBoard={false} />
              </details>
            )}
          </aside>
        </div>
      )}
      {zoom && (
        <Modal title={u.name.toUpperCase()} wide onClose={() => setZoom(false)}>
          <div className="cv-zoomed">
            <Portrait def={u.id} wide />
          </div>
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setZoom(false)} data-pad-default data-testid="cv-zoom-close">
              CLOSE
            </Btn>
          </div>
        </Modal>
      )}
    </main>
  );
}
