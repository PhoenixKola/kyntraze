/** Practice sandbox: arrange both sides freely (up to eight a side, any rank, repeats allowed), choose the seed, then run, pause, step and reset the same deterministic battle used by the Trial. The 8v8 fixture is a layout stress aid, not a match. */
import { ThemedSelect } from '../../ui/ThemedSelect';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { simulate, type BattleOpts, type BattleResult, type BattleSpec } from '../core/battle';
import { FORM_COUNT, FAM_OF, type HeroId } from '../content/forms';
import { CELLS, NEAR_CELLS, cellId, isNear, neighbors, centre, rowOf, colOf } from '../core/hex';
import { UNIT, UNITS } from '../content/units';
import { RELICS, RELIC, relicFits } from '../content/relics';
import { activeTraits, TRAIT, traitsOf } from '../content/synergy';
import { addMods, type Mods } from '../content/mods';
import { TraitChip } from './Brief';
import type { ViewUnit } from '../presentation/Actor';
import type { ArtTables } from '../presentation/art';
import { cvMusic, cvSfx, cvVolume } from '../presentation/audio';
import type { Settings } from '../save/save';
import { Stage, type StageApi } from './Stage';
import { Btn, Portrait, Seg, Stat } from './kit';
import { Modal } from './Trial';
import { OptionsPanel } from './Options';
import { ReportButton } from './Report';
import { heroOfFamiliar } from './Forms';

interface Placed { uid: number; def: string; rank: 1 | 2 | 3; side: 0 | 1; cell: number; relic?: string }
/** the same modifier sources the match applies: active traits for their carriers plus the chosen relic */
export function practiceMods(units: Placed[], u: Placed, traits: boolean): Partial<Mods> {
  let out: Partial<Mods> = {}; if (traits) { const mates = units.filter(x => x.side === u.side).map(x => x.def); for (const t of activeTraits(mates)) if (t.tier >= 0 && traitsOf(u.def).includes(t.id)) out = addMods(out, TRAIT[t.id].tiers[t.tier].mods); }
  if (u.relic) out = addMods(out, RELIC[u.relic].mods); return out;
}
const ALL = UNITS.map(u => u.id);
const SAMPLE: Placed[] = [
  { uid: 1, def: 'aegis', rank: 1, side: 0, cell: cellId(3, 4) }, { uid: 2, def: 'kai', rank: 1, side: 0, cell: cellId(2, 5) }, { uid: 3, def: 'sora', rank: 1, side: 0, cell: cellId(4, 7) }, { uid: 4, def: 'cantor', rank: 1, side: 0, cell: cellId(3, 7) },
  { uid: 101, def: 'ren', rank: 1, side: 1, cell: cellId(3, 3) }, { uid: 102, def: 'scribe', rank: 1, side: 1, cell: cellId(2, 1) }, { uid: 103, def: 'lancer', rank: 1, side: 1, cell: cellId(4, 0) }, { uid: 104, def: 'vex', rank: 1, side: 1, cell: cellId(5, 2) },
];
const mk = (near: string[], far: string[]): Placed[] => [
  ...near.map((d, i) => ({
    uid: i + 1,
    def: d,
    rank: 1 as const,
    side: 0 as const,
    cell: [cellId(3, 4), cellId(2, 5), cellId(4, 5), cellId(3, 7), cellId(1, 6), cellId(5, 6)][i],
  })),
  ...far.map((d, i) => ({
    uid: 101 + i,
    def: d,
    rank: 1 as const,
    side: 1 as const,
    cell: [cellId(3, 3), cellId(2, 2), cellId(4, 2), cellId(3, 0), cellId(1, 1), cellId(5, 1)][i],
  })),
];
const PRESETS: Record<string, { name: string; make: () => Placed[] }> = {
  mirror: { name: 'Mirror: Kai and Aegis vs the same', make: () => mk(['aegis', 'kai', 'cantor'], ['aegis', 'kai', 'cantor']) },
  wall: { name: 'Front-line wall vs backline', make: () => mk(['aegis', 'aegis', 'lancer', 'cantor'], ['sora', 'scribe', 'vex', 'ren']) },
  astra: { name: 'Astra and Orvath: the gravity pair vs a front line', make: () => mk(['astra', 'leviathan', 'aegis'], ['bruiser', 'pursuer', 'cantor']) },
  heroes: { name: 'Four heroes vs four heroes', make: () => mk(['kai', 'ren', 'sora', 'vex'], ['kai', 'ren', 'sora', 'vex']) },
};
const STRESS = (): Placed[] => {
  const out: Placed[] = [];
  ALL.forEach((d, i) => {
    out.push({ uid: i + 1, def: d, rank: 1, side: 0, cell: cellId((i % 7) + (i > 6 ? 0 : 0), 4 + Math.floor(i / 4) * 1 + (i % 2)) });
    out.push({ uid: 101 + i, def: ALL[(i + 3) % ALL.length], rank: 1, side: 1, cell: cellId((i * 2 + 1) % 7, Math.floor(i / 4) + (i % 2) * 2) });
  });
  const used = new Set<number>();
  return out.filter(p => {
    if (used.has(p.cell)) return false;
    used.add(p.cell);
    return isNear(p.cell) === (p.side === 0);
  });
};

export function Practice({ art, settings, onSettings, onExit }: { art: ArtTables; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void }) {
  return <Stage art={art} defs={ALL} settings={settings} className="practice">{api => <PracticeBody api={api} settings={settings} onSettings={onSettings} onExit={onExit}/>}</Stage>;
}

function PracticeBody({ api, settings, onSettings, onExit }: { api: StageApi; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void }) {
  const { scene, proj, layout } = api, [, bump] = useReducer((n: number) => n + 1, 0);
  const [units, setUnits] = useState<Placed[]>(SAMPLE),
    [def, setDef] = useState('kai'),
    [relic, setRelic] = useState(''),
    [useTraits, setUseTraits] = useState(true),
    [rank, setRank] = useState<1 | 2 | 3>(1),
    [side, setSide] = useState<0 | 1>(0),
    [seed, setSeed] = useState(7),
    [fixForm, setFixForm] = useState<0 | 1 | 2 | 3>(0),
    [fixBond, setFixBond] = useState(false),
    [mode, setMode] = useState<'arrange' | 'run' | 'done'>('arrange');
  const [q, setQ] = useState(''), [roleF, setRoleF] = useState('all');
  const [res, setRes] = useState<BattleResult | null>(null), [paused, setPaused] = useState(false), [speed, setSpeed] = useState<1 | 1.5 | 2>(settings.speed), [menu, setMenu] = useState(false), [hover, setHover] = useState(-1), [cursor, setCursor] = useState(cellId(3, 5)), [note, setNote] = useState('');
  const uidRef = useRef(1000), stageEl = api.host;
  useEffect(() => { cvVolume(settings); }, [settings]);
  useEffect(() => { cvMusic(!settings.mute && settings.music > 0); return () => cvMusic(false); }, [settings.mute, settings.music]);
  const view = useMemo<ViewUnit[]>(() => units.map(u => {
    const d = UNIT[u.def], h = (d.hero ?? heroOfFamiliar(u.def)) as HeroId | null; return { ...u, stage: h ? Math.min(FORM_COUNT[h] - 1, fixForm) : 0 };
  }), [units, fixForm]);
  useEffect(() => { if (mode === 'arrange') scene?.setUnits(view, {}); }, [scene, view, mode]);
  useEffect(() => { scene?.setMarks({ selected: -1, legal: mode === 'arrange' ? NEAR_CELLS.filter(c => side === 0 && !units.some(u => u.cell === c)) : [], illegal: [], hover: mode === 'arrange' ? hover : -1, cursor: -1 }); }, [scene, mode, hover, side, units]);
  const palList = UNITS.filter(u => (roleF === 'all' || u.role === roleF) && u.name.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (s: 0 | 1) => units.filter(u => u.side === s).length;
  const put = (cell: number) => {
    if (mode !== 'arrange') return; const here = units.find(u => u.cell === cell);
    if (here) { setUnits(units.filter(u => u !== here)); cvSfx('sell'); setNote(`Removed ${UNIT[here.def].name}.`); return; }
    const want: 0 | 1 = isNear(cell) ? 0 : 1; if (want !== side) { setNote(`That cell belongs to the ${want === 0 ? 'near' : 'far'} side: switch the side above first.`); cvSfx('deny'); return; }
    if (count(side) >= 8) { setNote('A side holds at most eight units.'); cvSfx('deny'); return; }
    setUnits([...units, { uid: ++uidRef.current, def, rank, side, cell, relic: relic && relicFits(RELIC[relic], UNIT[def]).ok ? relic : undefined }]); cvSfx('place'); setNote('');
  };
  /** fixtures only (never a real match): start heroes in a later form and/or with their matched familiar's Bond full, so rare states can be inspected */
  const fixtureOpts = (): BattleOpts => {
    const o: BattleOpts = { form0: {}, res0: {}, bond0: {} };
    for (const u of units) { const h = UNIT[u.def].hero as HeroId | undefined; if (!h) continue; const last = FORM_COUNT[h] - 1, st = Math.min(last, fixForm); o.form0![u.uid] = st; if (fixBond && units.some(f => f.side === u.side && UNIT[f.def].foe === `fam-${FAM_OF[h]}`)) o.bond0![u.uid] = 100; }
    return o;
  };
  const run = () => {
    if (!units.some(u => u.side === 0) || !units.some(u => u.side === 1)) { setNote('Both sides need at least one unit.'); cvSfx('deny'); return; }
    const specs: BattleSpec[] = units.map(u => ({ uid: u.uid, def: u.def, rank: u.rank, side: u.side, cell: u.cell, mods: practiceMods(units, u, useTraits) })), r = simulate(specs, seed, fixtureOpts()); setRes(r); setMode('run'); setPaused(false); setNote('');
    scene?.play(r, view, () => setMode('done')); scene?.setSpeed(speed);
  };
  const reset = () => { scene?.clearUnits(); setMode('arrange'); setRes(null); setPaused(false); bump(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !menu) setMenu(true); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [menu]);
  const moveCursor = (e: React.KeyboardEvent, id: number) => {
    const dir = e.key === 'ArrowLeft' ? 'W' : e.key === 'ArrowRight' ? 'E' : e.key === 'ArrowUp' ? 'N' : e.key === 'ArrowDown' ? 'S' : null; if (!dir) return; e.preventDefault();
    const c0 = centre(id); let best = -1, bd = Infinity;
    for (const n of neighbors(id)) { const c = centre(n), dx = c.x - c0.x, dy = c.y - c0.y, ok = dir === 'W' ? dx < -0.4 && Math.abs(dy) < 0.3 : dir === 'E' ? dx > 0.4 && Math.abs(dy) < 0.3 : dir === 'N' ? dy < -0.3 : dy > 0.3; if (ok && Math.abs(dx) < bd) { bd = Math.abs(dx); best = n; } }
    if (best >= 0) { setCursor(best); requestAnimationFrame(() => stageEl?.querySelector<HTMLElement>(`[data-cell="${best}"]`)?.focus()); }
  };
  const t = res?.tally ?? {};
  return (
    <main
      className="cv-play practice"
      data-testid="cv-practice"
      style={{ ['--top' as string]: `${layout.insets.top}px`, ['--bottom' as string]: `${layout.insets.bottom}px` }}
      aria-label="Fracture Convergence practice"
    >
      <div className="cv-sr" role="status" aria-live="polite">
        {note}
      </div>
      <header className="cv-top" style={{ height: layout.insets.top }}>
        <Btn v="quiet" className="cv-back" onClick={onExit} data-pad-cancel data-testid="cv-leave" aria-label="Back to the Convergence menu">
          ‹ MENU
        </Btn>
        <div className="cv-phase p-prep" data-testid="cv-phase" data-phase={mode}>
          <small>PRACTICE SANDBOX</small>
          <strong>{mode === 'arrange' ? 'ARRANGE' : mode === 'run' ? 'COMBAT' : 'RESULT'}</strong>
          <span className="cv-clock">{mode === 'run' ? (paused ? 'PAUSED' : `${speed}×`) : `SEED ${seed}`}</span>
        </div>
        <Btn v="quiet" className="cv-pause" onClick={() => setMenu(true)} data-testid="cv-pause" aria-label="Options">
          ⚙
        </Btn>
      </header>
      {!layout.compact && (
        <aside
          className="cv-side left"
          style={{ top: layout.insets.top + 8, width: layout.sideW + 30, bottom: layout.insets.bottom + 8 }}
          aria-label="Unit palette"
        >
          <section className="cv-card">
            <h3>PLACE A UNIT</h3>
            <div className="cv-palbar">
              <input
                type="search"
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Search units"
                aria-label="Search units"
                data-testid="cv-pal-search"
              />
              <ThemedSelect
                label="Filter by role"
                value={roleF}
                onChange={setRoleF}
                testId="cv-pal-role"
                options={[{ value: 'all', label: 'All roles' }, ...[...new Set(UNITS.map(u => u.role))].map(r => ({ value: r as string, label: r as string }))]}
              />
            </div>
            <div className="cv-pal" role="radiogroup" aria-label="Unit">
              {palList.length === 0 && <p className="cv-sub">No unit matches that search.</p>}
              {palList.map(u => (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={def === u.id}
                  className={def === u.id ? 'on' : ''}
                  onClick={() => setDef(u.id)}
                  title={`${u.name} · ${u.role}`}
                  data-testid={`cv-pal-${u.id}`}
                >
                  <Portrait def={u.id} />
                  <span>{u.name}</span>
                </button>
              ))}
            </div>
            <div className="cv-field wide">
              <div>
                <b>Rank</b>
              </div>
              <Seg<1 | 2 | 3>
                label="Rank"
                value={rank}
                onChange={setRank}
                options={[
                  { v: 1, label: '★' },
                  { v: 2, label: '★★' },
                  { v: 3, label: '★★★' },
                ]}
              />
            </div>
            <label className="cv-field wide">
              <span>Relic for the next unit</span>
              <ThemedSelect
                label="Relic"
                value={relic}
                onChange={setRelic}
                testId="cv-pr-relic"
                options={[
                  { value: '', label: 'None' },
                  ...RELICS.filter(r => relicFits(r, UNIT[def]).ok).map(r => ({ value: r.id, label: `${r.name}: ${r.text}` })),
                ]}
              />
            </label>
            <label className="cv-field wide cv-check">
              <input type="checkbox" checked={useTraits} onChange={e => setUseTraits(e.target.checked)} data-testid="cv-pr-traits" />
              <span>Apply active traits</span>
            </label>
            <div className="cv-field wide">
              <div>
                <b>Side</b>
              </div>
              <Seg<0 | 1>
                label="Side to place on"
                value={side}
                onChange={setSide}
                options={[
                  { v: 0, label: 'NEAR' },
                  { v: 1, label: 'FAR' },
                ]}
              />
            </div>
          </section>
        </aside>
      )}
      {!layout.compact && (
        <aside
          className="cv-side right"
          style={{ top: layout.insets.top + 8, width: layout.sideW + 30, bottom: layout.insets.bottom + 8 }}
          aria-label="Battle summary"
        >
          <section className="cv-card">
            <h3>BATTLE</h3>
            <div className="cv-strip">
              <Stat k="NEAR" v={count(0)} />
              <Stat k="FAR" v={count(1)} />
            </div>
            {([0, 1] as const).map(sd => (
              <div key={sd} className="cv-chips" aria-label={`${sd === 0 ? 'Near' : 'Far'} side traits`}>
                {activeTraits(units.filter(x => x.side === sd).map(x => x.def))
                  .filter(t => t.tier >= 0)
                  .map(t => (
                    <TraitChip key={t.id} id={t.id} count={t.count} tier={t.tier} />
                  ))}
              </div>
            ))}
            <details className="cv-fixture" data-testid="cv-pr-fixture">
              <summary>AWAKENING FIXTURE</summary>
              <p>Fixture, not a record: it never counts toward Records or progress. Real matches always start every hero in the base form.</p>
              <div className="cv-field stack">
                <div>
                  <b>Heroes start in form</b>
                </div>
                <Seg<0 | 1 | 2 | 3>
                  label="Starting form"
                  value={fixForm}
                  onChange={setFixForm}
                  options={[
                    { v: 0, label: 'BASE' },
                    { v: 1, label: 'I' },
                    { v: 2, label: 'II' },
                    { v: 3, label: 'III' },
                  ]}
                />
              </div>
              <label className="cv-field wide cv-check">
                <input type="checkbox" checked={fixBond} onChange={e => setFixBond(e.target.checked)} data-testid="cv-pr-bond" />
                <span>Matched familiars start with full Bond</span>
              </label>
            </details>
            {res && (
              <ul className="cv-income" data-testid="cv-pr-result">
                <li>
                  <span>Winner</span>
                  <b>{res.winner === null ? 'Draw' : res.winner === 0 ? 'Near' : 'Far'}</b>
                </li>
                <li>
                  <span>Length</span>
                  <b>{(res.ticks / 20).toFixed(1)} s</b>
                </li>
                <li>
                  <span>Ended by</span>
                  <b>{res.reason}</b>
                </li>
                <li>
                  <span>Hash</span>
                  <b>{res.hash.toString(16)}</b>
                </li>
              </ul>
            )}
            {mode === 'done' && res && (
              <ul className="cv-dmg">
                {units.map(u => (
                  <li key={u.uid} className={res.survivors.includes(u.uid) ? '' : 'ko'}>
                    <Portrait def={u.def} />
                    <span>{UNIT[u.def].name}</span>
                    <b>{t[u.uid]?.dealt ?? 0}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      )}

      <div className="cv-cells" role="group" aria-label="Board" data-testid="cv-cells">
        {mode === 'arrange' &&
          Array.from({ length: CELLS }, (_, id) => {
            const rc = proj.rect(id),
              u = units.find(x => x.cell === id);
            return (
              <button
                key={id}
                type="button"
                data-cell={id}
                data-testid={`cv-cell-${id}`}
                className={`cv-cellbtn ${u ? 'has' : ''}`}
                tabIndex={id === cursor ? 0 : -1}
                style={{ left: rc.left, top: rc.top, width: rc.width, height: rc.height, clipPath: rc.clip }}
                aria-label={`Row ${rowOf(id) + 1}, column ${colOf(id) + 1}, ${isNear(id) ? 'near' : 'far'} side: ${u ? `${UNIT[u.def].name}, press to remove` : 'empty, press to place'}`}
                onClick={() => put(id)}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(h0 => (h0 === id ? -1 : h0))}
                onFocus={() => setCursor(id)}
                onKeyDown={e => moveCursor(e, id)}
              />
            );
          })}
      </div>

      <footer className="cv-dock practice" style={{ height: layout.insets.bottom }}>
        <div className="cv-pr-row">
          {layout.compact && mode === 'arrange' && (
            <>
              <label className="cv-field">
                <span>Unit</span>
                <ThemedSelect label="Unit" value={def} onChange={setDef} testId="cv-pr-def" options={UNITS.map(u => ({ value: u.id, label: u.name }))} />
              </label>
              <Btn onClick={() => setSide(side === 0 ? 1 : 0)} data-testid="cv-pr-side">
                SIDE: {side === 0 ? 'NEAR' : 'FAR'}
              </Btn>
              <Btn onClick={() => setRank(rank === 3 ? 1 : ((rank + 1) as 1 | 2 | 3))} data-testid="cv-pr-rank">
                {'★'.repeat(rank)}
              </Btn>
            </>
          )}
          {layout.compact && mode === 'arrange' && (
            <>
              <label className="cv-field">
                <span>Start form</span>
                <ThemedSelect
                  label="Start form"
                  value={String(fixForm)}
                  onChange={v => setFixForm(Number(v) as 0 | 1 | 2 | 3)}
                  testId="cv-pr-form-c"
                  options={[
                    { value: '0', label: 'Base' },
                    { value: '1', label: 'Form I' },
                    { value: '2', label: 'Form II' },
                    { value: '3', label: 'Form III' },
                  ]}
                />
              </label>
              <label className="cv-field cv-check">
                <input type="checkbox" checked={fixBond} onChange={e => setFixBond(e.target.checked)} data-testid="cv-pr-bond" />
                <span>Full Bond</span>
              </label>
            </>
          )}
          <label className="cv-field">
            <span>Seed</span>
            <input
              type="number"
              min={1}
              max={4294967295}
              value={seed}
              onChange={e => setSeed(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
              disabled={mode === 'run'}
              data-testid="cv-pr-seed"
            />
          </label>
          {mode === 'arrange' && (
            <>
              <Btn v="primary" onClick={run} data-testid="cv-pr-run" data-pad-default>
                RUN BATTLE
              </Btn>
              <label className="cv-field">
                <span>Preset</span>
                <ThemedSelect
                  label="Preset"
                  value=""
                  onChange={v => {
                    if (v) {
                      setUnits(PRESETS[v].make());
                      setNote(`Loaded preset: ${PRESETS[v].name}.`);
                    }
                  }}
                  testId="cv-pr-preset"
                  options={[{ value: '', label: 'Choose…' }, ...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: p.name }))]}
                />
              </label>
              <Btn
                onClick={() => {
                  setUnits(SAMPLE);
                  setNote('');
                }}
                data-testid="cv-pr-sample"
              >
                SAMPLE 4v4
              </Btn>
              <Btn
                onClick={() => {
                  setUnits(STRESS());
                  setNote('Layout stress fixture: 8 against 8 for checking readability. It is not a match.');
                }}
                data-testid="cv-pr-stress"
              >
                8v8 LAYOUT FIXTURE
              </Btn>
              <Btn v="quiet" onClick={() => setUnits([])} data-testid="cv-pr-clear">
                CLEAR
              </Btn>
              <Btn v="quiet" onClick={() => setSeed(s => (s % 4294967295) + 1)} data-testid="cv-pr-seed-next">
                NEW SEED
              </Btn>
            </>
          )}
          {mode === 'run' && (
            <>
              <Btn
                onClick={() => {
                  const p = !paused;
                  scene?.pause(p);
                  setPaused(p);
                }}
                data-testid="cv-ctl-pause"
              >
                {paused ? 'RESUME' : 'PAUSE'}
              </Btn>
              <Btn
                onClick={() => {
                  scene?.step();
                  setPaused(true);
                }}
                data-testid="cv-ctl-step"
              >
                STEP 1 TICK
              </Btn>
              <Btn
                onClick={() => {
                  const n = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
                  setSpeed(n);
                  scene?.setSpeed(n);
                  onSettings({ ...settings, speed: n });
                }}
                data-testid="cv-ctl-speed"
              >
                SPEED {speed}×
              </Btn>
              <Btn v="quiet" onClick={() => scene?.skip()} data-testid="cv-ctl-skip">
                SKIP
              </Btn>
              <Btn v="danger" onClick={reset} data-testid="cv-pr-reset">
                RESET
              </Btn>
            </>
          )}
          {mode === 'done' && res && <ReportButton r={res} units={units} />}
          {mode === 'done' && (
            <>
              <Btn v="primary" onClick={reset} data-testid="cv-pr-reset" data-pad-default>
                BACK TO ARRANGING
              </Btn>
              <Btn
                onClick={() => {
                  reset();
                  setTimeout(run, 80);
                }}
                data-testid="cv-pr-again"
              >
                RUN AGAIN
              </Btn>
            </>
          )}
          <span className="cv-sub" aria-hidden="true">
            {mode === 'arrange'
              ? layout.compact
                ? 'Tap a cell to place; tap a unit to remove it.'
                : 'Pick a unit and a side, then click a cell to place it. Click a placed unit to remove it.'
              : ''}
          </span>
        </div>
      </footer>
      {menu && (
        <Modal title="OPTIONS" wide onClose={() => setMenu(false)}>
          <OptionsPanel
            settings={settings}
            onChange={s => {
              onSettings(s);
              setSpeed(s.speed);
            }}
          />
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setMenu(false)} data-pad-default data-testid="cv-options-back">
              DONE
            </Btn>
          </div>
        </Modal>
      )}
    </main>
  );
}
