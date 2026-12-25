/** Practice: arrange both sides freely (up to eight a side, any rank, repeats allowed), choose the seed, then run, pause, step and reset the same deterministic battle a tournament uses. */
import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { ThemedSelect } from '../../ui/ThemedSelect';
import { simulate, type BattleOpts, type BattleResult, type BattleSpec } from '../core/battle';
import { FORM_COUNT, FAM_OF, type HeroId } from '../content/forms';
import { CELLS, cellId, isNear, neighbors, centre, rowOf, colOf } from '../core/hex';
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
import { Portrait, Stars, unitPainting } from './kit';
import { OptionsPanel } from './Options';
import { ReportButton } from './Report';
import { heroOfFamiliar } from './Forms';
import { Modal } from './Trial';
import { Act, BackBtn, Pick, bg, moveTile, tierVar } from './Page';

interface Placed {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  relic?: string;
}
/** the same modifier sources the match applies: active traits for their carriers plus the chosen relic */
function practiceMods(units: Placed[], u: Placed, traits: boolean): Partial<Mods> {
  let out: Partial<Mods> = {};
  if (traits) {
    const mates = units.filter(x => x.side === u.side).map(x => x.def);
    for (const t of activeTraits(mates))
      if (t.tier >= 0 && traitsOf(u.def).includes(t.id)) out = addMods(out, TRAIT[t.id].tiers[t.tier].mods);
  }
  if (u.relic) out = addMods(out, RELIC[u.relic].mods);
  return out;
}
const ALL = UNITS.map(u => u.id),
  BY_COST = [...UNITS].sort((a, b) => a.tier - b.tier);
const SAMPLE: Placed[] = [
  { uid: 1, def: 'aegis', rank: 1, side: 0, cell: cellId(3, 4) },
  { uid: 2, def: 'kai', rank: 1, side: 0, cell: cellId(2, 5) },
  { uid: 3, def: 'sora', rank: 1, side: 0, cell: cellId(4, 7) },
  { uid: 4, def: 'cantor', rank: 1, side: 0, cell: cellId(3, 7) },
  { uid: 101, def: 'ren', rank: 1, side: 1, cell: cellId(3, 3) },
  { uid: 102, def: 'scribe', rank: 1, side: 1, cell: cellId(2, 1) },
  { uid: 103, def: 'lancer', rank: 1, side: 1, cell: cellId(4, 0) },
  { uid: 104, def: 'vex', rank: 1, side: 1, cell: cellId(5, 2) },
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
const STRESS = (): Placed[] => {
  const out: Placed[] = [];
  ALL.forEach((d, i) => {
    out.push({ uid: i + 1, def: d, rank: 1, side: 0, cell: cellId((i % 7) + (i > 6 ? 0 : 0), 4 + Math.floor(i / 4) * 1 + (i % 2)) });
    out.push({
      uid: 101 + i,
      def: ALL[(i + 3) % ALL.length],
      rank: 1,
      side: 1,
      cell: cellId((i * 2 + 1) % 7, Math.floor(i / 4) + (i % 2) * 2),
    });
  });
  const used = new Set<number>();
  return out.filter(p => {
    if (used.has(p.cell)) return false;
    used.add(p.cell);
    return isNear(p.cell) === (p.side === 0);
  });
};

const LINEUPS: { id: string; testId: string; name: string; make: () => Placed[]; note?: string }[] = [
  { id: 'sample', testId: 'cv-pr-sample', name: 'Four each', make: () => SAMPLE },
  {
    id: 'mirror',
    testId: 'cv-pr-preset-mirror',
    name: 'Mirror match',
    make: () => mk(['aegis', 'kai', 'cantor'], ['aegis', 'kai', 'cantor']),
  },
  {
    id: 'wall',
    testId: 'cv-pr-preset-wall',
    name: 'Wall or back line',
    make: () => mk(['aegis', 'aegis', 'lancer', 'cantor'], ['sora', 'scribe', 'vex', 'ren']),
  },
  {
    id: 'astra',
    testId: 'cv-pr-preset-astra',
    name: 'Astra and Orvath',
    make: () => mk(['astra', 'leviathan', 'aegis'], ['bruiser', 'pursuer', 'cantor']),
  },
  {
    id: 'heroes',
    testId: 'cv-pr-preset-heroes',
    name: 'Hero duel',
    make: () => mk(['kai', 'ren', 'sora', 'vex'], ['kai', 'ren', 'sora', 'vex']),
  },
  { id: 'full', testId: 'cv-pr-stress', name: 'Eight each', make: STRESS, note: 'Eight against eight, to see a full board.' },
];

export function Practice({
  art,
  settings,
  onSettings,
  onExit,
}: {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onExit: () => void;
}) {
  return (
    <Stage art={art} defs={ALL} settings={settings} slim>
      {api => <PracticeBody api={api} settings={settings} onSettings={onSettings} onExit={onExit} />}
    </Stage>
  );
}
const Side = ({ title, count, children }: { title: string; count: string; children: ReactNode }) => (
  <section className="team">
    <h2>
      {title}
      <em>{count}</em>
    </h2>
    {children}
  </section>
);

function PracticeBody({
  api,
  settings,
  onSettings,
  onExit,
}: {
  api: StageApi;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onExit: () => void;
}) {
  const { scene, proj, layout } = api,
    [, bump] = useReducer((n: number) => n + 1, 0);
  const [units, setUnits] = useState<Placed[]>(SAMPLE),
    [def, setDef] = useState('kai'),
    [relic, setRelic] = useState(''),
    [useTraits, setUseTraits] = useState(true),
    [rank, setRank] = useState<1 | 2 | 3>(1),
    [seed, setSeed] = useState(7),
    [fixForm, setFixForm] = useState<0 | 1 | 2 | 3>(0),
    [fixBond, setFixBond] = useState(false),
    [mode, setMode] = useState<'arrange' | 'run' | 'done'>('arrange');
  const [q, setQ] = useState(''),
    [setup, setSetup] = useState(false);
  const [res, setRes] = useState<BattleResult | null>(null),
    [paused, setPaused] = useState(false),
    [speed, setSpeed] = useState<1 | 1.5 | 2>(settings.speed),
    [menu, setMenu] = useState(false),
    [hover, setHover] = useState(-1),
    [cursor, setCursor] = useState(cellId(3, 5)),
    [note, setNote] = useState('');
  useEffect(() => {
    document.querySelector('.cm-lab.tight .faces .sel')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [mode, layout.compact]);
  const uidRef = useRef(1000),
    stageEl = api.host;
  useEffect(() => {
    cvVolume(settings);
  }, [settings]);
  useEffect(() => {
    cvMusic(!settings.mute && settings.music > 0);
    return () => cvMusic(false);
  }, [settings.mute, settings.music]);
  const view = useMemo<ViewUnit[]>(
    () =>
      units.map(u => {
        const d = UNIT[u.def],
          h = (d.hero ?? heroOfFamiliar(u.def)) as HeroId | null;
        return { ...u, stage: h ? Math.min(FORM_COUNT[h] - 1, fixForm) : 0 };
      }),
    [units, fixForm],
  );
  useEffect(() => {
    if (mode === 'arrange') scene?.setUnits(view, {});
  }, [scene, view, mode]);
  useEffect(() => {
    scene?.setMarks({
      selected: -1,
      legal: mode === 'arrange' ? Array.from({ length: CELLS }, (_, c) => c).filter(c => !units.some(u => u.cell === c)) : [],
      illegal: [],
      hover: mode === 'arrange' ? hover : -1,
      cursor: -1,
    });
  }, [scene, mode, hover, units]);
  const found = (u: { name: string }) => u.name.toLowerCase().includes(q.trim().toLowerCase()),
    none = !UNITS.some(found);
  const count = (s: 0 | 1) => units.filter(u => u.side === s).length;
  const put = (cell: number) => {
    if (mode !== 'arrange') return;
    const here = units.find(u => u.cell === cell);
    if (here) {
      setUnits(units.filter(u => u !== here));
      cvSfx('sell');
      setNote(`Removed ${UNIT[here.def].name}.`);
      return;
    }
    const side: 0 | 1 = isNear(cell) ? 0 : 1;
    if (count(side) >= 8) {
      setNote('A side holds eight units at most. Click one to remove it.');
      cvSfx('deny');
      return;
    }
    setUnits([
      ...units,
      { uid: ++uidRef.current, def, rank, side, cell, relic: relic && relicFits(RELIC[relic], UNIT[def]).ok ? relic : undefined },
    ]);
    cvSfx('place');
    setNote('');
  };
  /** fixtures only (never a real match): start heroes in a later form and/or with their matched familiar's Bond full, so rare states can be inspected */
  const fixtureOpts = (): BattleOpts => {
    const o: BattleOpts = { form0: {}, res0: {}, bond0: {} };
    for (const u of units) {
      const h = UNIT[u.def].hero as HeroId | undefined;
      if (!h) continue;
      const last = FORM_COUNT[h] - 1,
        st = Math.min(last, fixForm);
      o.form0![u.uid] = st;
      if (fixBond && units.some(f => f.side === u.side && UNIT[f.def].foe === `fam-${FAM_OF[h]}`)) o.bond0![u.uid] = 100;
    }
    return o;
  };
  const run = () => {
    if (!units.some(u => u.side === 0) || !units.some(u => u.side === 1)) {
      setNote('Both sides need at least one unit.');
      cvSfx('deny');
      return;
    }
    const specs: BattleSpec[] = units.map(u => ({
        uid: u.uid,
        def: u.def,
        rank: u.rank,
        side: u.side,
        cell: u.cell,
        mods: practiceMods(units, u, useTraits),
      })),
      r = simulate(specs, seed, fixtureOpts());
    setRes(r);
    setMode('run');
    setPaused(false);
    setNote('');
    scene?.play(r, view, () => setMode('done'));
    scene?.setSpeed(speed);
  };
  const reset = () => {
    scene?.clearUnits();
    setMode('arrange');
    setRes(null);
    setPaused(false);
    bump();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.kz-scrim')) setMenu(true);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const moveCursor = (e: ReactKeyboardEvent, id: number) => {
    const dir = e.key === 'ArrowLeft' ? 'W' : e.key === 'ArrowRight' ? 'E' : e.key === 'ArrowUp' ? 'N' : e.key === 'ArrowDown' ? 'S' : null;
    if (!dir) return;
    e.preventDefault();
    const c0 = centre(id);
    let best = -1,
      bd = Infinity;
    for (const n of neighbors(id)) {
      const c = centre(n),
        dx = c.x - c0.x,
        dy = c.y - c0.y,
        ok =
          dir === 'W' ? dx < -0.4 && Math.abs(dy) < 0.3 : dir === 'E' ? dx > 0.4 && Math.abs(dy) < 0.3 : dir === 'N' ? dy < -0.3 : dy > 0.3;
      if (ok && Math.abs(dx) < bd) {
        bd = Math.abs(dx);
        best = n;
      }
    }
    if (best >= 0) {
      setCursor(best);
      requestAnimationFrame(() => stageEl?.querySelector<HTMLElement>(`[data-cell="${best}"]`)?.focus());
    }
  };
  const load = (l: (typeof LINEUPS)[number]) => {
    setUnits(l.make());
    setNote(l.note ?? '');
    setSetup(false);
    cvSfx('place');
  };
  const chosen = UNIT[def],
    arrange = mode === 'arrange',
    compact = layout.compact,
    seconds = res ? (res.ticks / 20).toFixed(1) : '';
  const faces = (
    <div className="faces" role="radiogroup" aria-label="Unit to place" onKeyDown={moveTile}>
      {BY_COST.map(u => (
        <button
          key={u.id}
          type="button"
          role="radio"
          aria-checked={def === u.id}
          className={def === u.id ? 'sel' : ''}
          style={tierVar(u.tier)}
          disabled={!found(u)}
          onClick={() => {
            setDef(u.id);
            if (relic && !relicFits(RELIC[relic], u).ok) setRelic('');
          }}
          aria-label={u.name}
          title={`${u.name}, ${u.origin} ${u.role}`}
          data-testid={`cv-pal-${u.id}`}
        >
          <Portrait def={u.id} />
        </button>
      ))}
    </div>
  );
  const ranks = (
    <Pick<1 | 2 | 3>
      label="Rank"
      className="rank"
      value={rank}
      onChange={setRank}
      testId="cv-pr-rank"
      options={([1, 2, 3] as const).map(v => ({
        v,
        label: (
          <>
            <Stars rank={v} />
            <span className="cv-sr">Rank {v}</span>
          </>
        ),
      }))}
    />
  );
  const rules = (
    <>
      <div className="opt" data-testid="cv-pr-fixture">
        <b>Heroes start in form</b>
        <Pick<0 | 1 | 2 | 3>
          label="Starting form"
          value={fixForm}
          onChange={setFixForm}
          testId="cv-pr-form"
          options={[
            { v: 0, label: 'Base' },
            { v: 1, label: 'I' },
            { v: 2, label: 'II' },
            { v: 3, label: 'III' },
          ]}
        />
      </div>
      <label className="sw">
        <input type="checkbox" checked={fixBond} onChange={e => setFixBond(e.target.checked)} data-testid="cv-pr-bond" />
        <i aria-hidden="true" />
        <span>Familiars start with a full Bond</span>
      </label>
      <label className="sw">
        <input type="checkbox" checked={useTraits} onChange={e => setUseTraits(e.target.checked)} data-testid="cv-pr-traits" />
        <i aria-hidden="true" />
        <span>Traits are active</span>
      </label>
    </>
  );
  const relics = (
    <label className="relic">
      <span>Relic</span>
      <ThemedSelect
        label="Relic for the next unit"
        value={relic}
        onChange={setRelic}
        testId="cv-pr-relic"
        options={[
          { value: '', label: 'None' },
          ...RELICS.filter(r => relicFits(r, chosen).ok).map(r => ({ value: r.id, label: `${r.name}: ${r.text}` })),
        ]}
      />
    </label>
  );
  const lineups = (
    <div className="lines" role="group" aria-label="Ready line-ups">
      {LINEUPS.map(l => {
        const us = l.make();
        return (
          <button key={l.id} type="button" onClick={() => load(l)} data-testid={l.testId}>
            <span className="who" aria-hidden="true">
              {[0, 1].map(sd => (
                <i key={sd}>
                  {us
                    .filter(u => u.side === sd)
                    .slice(0, 4)
                    .map(u => (
                      <Portrait key={u.uid} def={u.def} />
                    ))}
                </i>
              ))}
            </span>
            <b>{l.name}</b>
          </button>
        );
      })}
    </div>
  );
  const seedField = (
    <label className="seed">
      <span>Seed</span>
      <input
        type="number"
        min={1}
        max={4294967295}
        value={seed}
        onChange={e => setSeed(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
        data-testid="cv-pr-seed"
      />
      <button type="button" onClick={() => setSeed(s => (s % 4294967295) + 1)} data-testid="cv-pr-seed-next">
        Next
      </button>
    </label>
  );
  const tally = (sd: 0 | 1) => {
    const mine = units
        .filter(u => u.side === sd)
        .map(u => ({ u, d: res?.tally[u.uid]?.dealt ?? 0 }))
        .sort((a, b) => b.d - a.d),
      max = Math.max(1, ...units.map(u => res?.tally[u.uid]?.dealt ?? 0));
    return (
      <ul className="tally">
        {mine.map(({ u, d }, i) => (
          <li key={u.uid} className={res?.survivors.includes(u.uid) ? '' : 'ko'} style={{ '--v': d / max, '--i': i } as CSSProperties}>
            <Portrait def={u.def} />
            <span>
              {UNIT[u.def].name}
              <u aria-hidden="true" />
            </span>
            <b>{d.toLocaleString('en-US')}</b>
          </li>
        ))}
      </ul>
    );
  };
  return (
    <main
      className={`cm cv-play cm-lab ${compact ? 'tight' : ''}`}
      data-testid="cv-practice"
      data-mode={mode}
      style={
        { '--top': `${layout.insets.top}px`, '--bottom': `${layout.insets.bottom}px`, '--w': `${layout.sideW + 30}px` } as CSSProperties
      }
      aria-label="Fracture Convergence practice"
    >
      <header className="cm-lab-top">
        <BackBtn onClick={onExit} label="Back" testId="cv-leave" />
        <h1>Practice</h1>
        <p className="say" data-testid="cv-phase" data-phase={mode} role="status" aria-live="polite">
          {note ||
            (arrange
              ? 'Choose a unit, then a cell on either side. Click a placed unit to remove it.'
              : mode === 'run'
                ? paused
                  ? 'Paused'
                  : `Fighting at ${speed}×`
                : 'The fight is over.')}
        </p>
        <button type="button" className="gear" onClick={() => setMenu(true)} data-testid="cv-pause">
          Options
        </button>
      </header>
      {!compact && arrange && (
        <aside className="cm-lab-side left" aria-label="Unit to place">
          <div className="shown" key={def} style={{ ...bg(unitPainting(def)), ...tierVar(chosen.tier) }}>
            <div>
              <small>
                {chosen.tier} Aether, {chosen.origin} {chosen.role}
              </small>
              <b>{chosen.name}</b>
            </div>
          </div>
          {ranks}
          {relics}
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Find a unit"
            aria-label="Find a unit"
            data-testid="cv-pal-search"
          />
          {faces}
          {none && <p className="none">No unit matches that search.</p>}
        </aside>
      )}
      {!compact && arrange && (
        <aside className="cm-lab-side right" aria-label="Both teams">
          {([1, 0] as const).map(sd => {
            const on = activeTraits(units.filter(x => x.side === sd).map(x => x.def)).filter(t => t.tier >= 0);
            return (
              <Side key={sd} title={sd ? 'Far team' : 'Near team'} count={`${count(sd)} of 8`}>
                {on.length ? (
                  <div className="chips">
                    {on.map(t => (
                      <TraitChip key={t.id} id={t.id} count={t.count} tier={t.tier} />
                    ))}
                  </div>
                ) : (
                  <p>No trait is awake.</p>
                )}
              </Side>
            );
          })}
          {rules}
          <p className="fine">Practice never counts toward your records.</p>
        </aside>
      )}
      {!compact &&
        mode === 'done' &&
        ([0, 1] as const).map(sd => (
          <aside key={sd} className={`cm-lab-side ${sd ? 'right' : 'left'}`} aria-label={`${sd ? 'Far' : 'Near'} team damage`}>
            <Side title={sd ? 'Far team' : 'Near team'} count="damage">
              {tally(sd)}
            </Side>
          </aside>
        ))}
      <div className="cv-cells" role="group" aria-label="Board" data-testid="cv-cells">
        {arrange &&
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
      <footer className={`cm-lab-dock ${mode}`}>
        {arrange && !compact && (
          <>
            {lineups}
            <div className="more">
              {seedField}
              <button
                type="button"
                onClick={() => {
                  setUnits([]);
                  setNote('');
                }}
                data-testid="cv-pr-clear"
              >
                Clear the board
              </button>
            </div>
          </>
        )}
        {arrange && compact && (
          <>
            {faces}
            <div className="row">
              {ranks}
              <Act onClick={() => setSetup(true)} data-testid="cv-pr-setup">
                Set up
              </Act>
              <Act
                onClick={() => {
                  setUnits([]);
                  setNote('');
                }}
                data-testid="cv-pr-clear"
              >
                Clear
              </Act>
              <Act main onClick={run} data-testid="cv-pr-run" data-pad-default>
                Run battle
              </Act>
            </div>
          </>
        )}
        {arrange && !compact && (
          <Act main big onClick={run} data-testid="cv-pr-run" data-pad-default>
            Run battle
          </Act>
        )}
        {mode === 'run' && (
          <>
            <Act
              big={!compact}
              main
              onClick={() => {
                const p = !paused;
                scene?.pause(p);
                setPaused(p);
              }}
              data-testid="cv-ctl-pause"
            >
              {paused ? 'Resume' : 'Pause'}
            </Act>
            <Act
              onClick={() => {
                scene?.step();
                setPaused(true);
              }}
              data-testid="cv-ctl-step"
            >
              One step
            </Act>
            <Act
              onClick={() => {
                const n = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
                setSpeed(n);
                scene?.setSpeed(n);
                onSettings({ ...settings, speed: n });
              }}
              data-testid="cv-ctl-speed"
            >
              Speed {speed}×
            </Act>
            <Act onClick={() => scene?.skip()} data-testid="cv-ctl-skip">
              Skip to the end
            </Act>
            <Act onClick={reset} data-testid="cv-pr-reset">
              Stop
            </Act>
          </>
        )}
        {mode === 'done' && res && (
          <>
            <div className="res" data-testid="cv-pr-result">
              <strong className={res.winner === null ? '' : res.winner ? 'far' : 'near'}>
                {res.winner === null ? 'A draw' : res.winner ? 'The far team wins' : 'The near team wins'}
              </strong>
              <span>
                {seconds} s, {res.survivors.length} standing, seed {seed}
                <em>Fight {res.hash.toString(16)}</em>
              </span>
            </div>
            <ReportButton r={res} units={units} menu />
            <Act
              onClick={() => {
                reset();
                setTimeout(run, 80);
              }}
              data-testid="cv-pr-again"
            >
              Run again
            </Act>
            <Act main big={!compact} onClick={reset} data-testid="cv-pr-reset" data-pad-default>
              Change the teams
            </Act>
          </>
        )}
      </footer>
      {setup && (
        <Modal title="Set up the fight" size="l" onClose={() => setSetup(false)} closeTestId="cv-pr-setup-close">
          <div className="cm cm-lab-setup">
            {lineups}
            <div className="cols">
              <div>
                {relics}
                {seedField}
              </div>
              <div>{rules}</div>
            </div>
          </div>
        </Modal>
      )}
      {menu && (
        <OptionsPanel
          settings={settings}
          onChange={s => {
            onSettings(s);
            setSpeed(s.speed);
          }}
          onClose={() => setMenu(false)}
          doneTestId="cv-options-back"
        />
      )}
    </main>
  );
}
