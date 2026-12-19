/** The Trial: a real 1-vs-1 match (six rounds or elimination) against a scripted seat that plays by the same rules. Planning, locking, combat and the result are all driven by the pure core; this file only draws it and routes input (pointer, drag, keyboard). */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { battleSpecs, buy, buyXp, canPlace, cap, choose, costOf, equip, fielded, fight, incomeBreakdown, isNeutralRound, neutralSpecs, newMatch, place, reroll, rerollCost, resolve, sell, sellValueFor, setLock, traitStates, unequip, xpCostOf, xpToNext, RULES, type Loc, type Match, type Done } from '../core/match';
import { prepareBot } from '../core/bot';
import { UNIT, defOf } from '../content/units';
import { neutralFor } from '../content/neutrals';
import { RELIC } from '../content/relics';
import { DOCTRINE } from '../content/doctrines';
import { NEAR_CELLS, centre, colOf, neighbors, rowOf } from '../core/hex';
import type { BattleResult } from '../core/battle';
import type { ViewUnit } from '../presentation/Actor';
import type { ArtTables } from '../presentation/art';
import { cvMusic, cvSfx, cvVolume } from '../presentation/audio';
import type { Settings } from '../save/save';
import { Stage, type StageApi } from './Stage';
import { Btn, Ico, Portrait, Stat, Tip } from './kit';
import { ShopGallery } from './Shop';
import { TraitPanel } from './Traits';
import { ItemsPanel, RelicIcon } from './Items';
import { ChoiceOverlay } from './Choice';
import { Inspector } from './Inspector';
import { doctrineIcon, neutralIcon } from './data';
import { useEased } from './hooks';
import { OptionsPanel } from './Options';
import { ReportButton } from './Report';

type UiPhase = 'prep' | 'locked' | 'combat' | 'result' | 'over';
export interface TrialEnd { won: boolean; integrity: number; rounds: number; seed: number }
const ALL_DEFS = Object.keys(UNIT);
const seedOf = () => { const q = Number(new URLSearchParams(window.location.search).get('seed')); return Number.isInteger(q) && q > 0 ? q : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0; };
const RELIC_NAME = (m: Match, inst: number) => RELIC[m.relics[inst]].name;
export const prepSeconds = (s: Settings) => (s.prepTimer === 'off' ? 0 : s.prepTimer === 'long' ? 90 : RULES.prepSeconds);

export function Trial({ art, settings, onSettings, onExit, onEnd, onAgain }: { art: ArtTables; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void; onEnd: (e: TrialEnd) => void; onAgain: () => void }) {
  return <Stage art={art} defs={ALL_DEFS} settings={settings} className="trial">{api => <TrialBody api={api} settings={settings} onSettings={onSettings} onExit={onExit} onEnd={onEnd} onAgain={onAgain}/>}</Stage>;
}

function TrialBody({ api, settings, onSettings, onExit, onEnd, onAgain }: { api: StageApi; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void; onEnd: (e: TrialEnd) => void; onAgain: () => void }) {
  const { scene, proj, layout } = api, [, bump] = useReducer((n: number) => n + 1, 0);
  const seed = useMemo(seedOf, []), mRef = useRef<Match>(null as unknown as Match); if (!mRef.current) mRef.current = newMatch(seed); const m = mRef.current, me = m.seats[0], foe = m.seats[1];
  const [phase, setPhase] = useState<UiPhase>('prep'),
    [sel, setSel] = useState<number | null>(null),
    [toast, setToast] = useState<{ text: string; bad: boolean; n: number } | null>(null),
    [menu, setMenu] = useState<null | 'pause' | 'options' | 'leave' | 'panels'>(null),
    [relicSel, setRelicSel] = useState<number | null>(null),
    [rdrag, setRdrag] = useState<null | { inst: number; x: number; y: number }>(null);
  const [time, setTime] = useState(prepSeconds(settings)), [hover, setHover] = useState<number>(-1), [cursor, setCursor] = useState<number>(NEAR_CELLS[17]), [drag, setDrag] = useState<null | { uid: number; x: number; y: number }>(null);
  const [banner, setBanner] = useState<string | null>(`ROUND 1 · ${neutralFor(1)?.name.toUpperCase() ?? ''}`), [result, setResult] = useState<BattleResult | null>(null), [confirmSell, setConfirmSell] = useState(false), [paused, setPaused] = useState(false), [speed, setSpeed] = useState<1 | 1.5 | 2>(settings.speed);
  const [flyers, setFlyers] = useState<{ id: number; from: DOMRect; to: DOMRect; def: string }[]>([]), flyId = useRef(0), suppress = useRef(false), shopRefs = useRef<(HTMLButtonElement | null)[]>([]), benchRefs = useRef<(HTMLElement | null)[]>([]), stageEl = api.host;
  const reduced = settings.reducedMotion, aether = useEased(me.aether, reduced);
  useEffect(() => { if (!import.meta.env.DEV) return; const w = window as unknown as { __CV_MATCH__?: unknown }; w.__CV_MATCH__ = { match: m, refresh: bump }; return () => { delete w.__CV_MATCH__; }; }, [m]);
  const say = useCallback((text: string, bad = false) => { setToast({ text, bad, n: Date.now() }); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { cvVolume(settings); }, [settings]);
  useEffect(() => { cvMusic(!settings.mute && settings.music > 0); return () => cvMusic(false); }, [settings.mute, settings.music]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), reduced ? 900 : 1500); return () => clearTimeout(t); }, [banner, reduced]);

  /* ------------------------------------------------------------------ the board mirrors the match */
  const pieceView = useCallback((uid: number): ViewUnit => { const p = me.pieces[uid]; const cell = Number(Object.keys(me.board).find(c => me.board[Number(c)] === uid)); return { uid, def: p.def, rank: p.rank, side: 0, cell }; }, [me]);
  const onBoard = Object.values(me.board).map(pieceView), boardKey = onBoard.map(u => `${u.uid}:${u.cell}:${u.rank}`).join('|');
  const encounter = phase === 'prep' && isNeutralRound(m.round) ? neutralFor(m.round) : null, previewFoes: ViewUnit[] = encounter ? neutralSpecs(encounter).map(x => ({ uid: x.uid, def: x.def, rank: x.rank, side: 1 as const, cell: x.cell })) : [];
  useEffect(() => { if (scene && phase === 'prep') scene.setUnits([...onBoard, ...previewFoes], { selected: sel }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [scene, boardKey, sel, phase, encounter?.id]);
  const benchKey = me.bench.join();
  /* eslint-disable react-hooks/exhaustive-deps */
  const legal = useMemo(() => (sel !== null && phase === 'prep' ? NEAR_CELLS.filter(c => canPlace(m, 0, sel, { cell: c }).ok && me.board[c] !== sel) : []), [sel, phase, boardKey, me.level, benchKey]);
  const illegal = useMemo(() => (sel !== null && phase === 'prep' ? NEAR_CELLS.filter(c => me.board[c] !== sel && !canPlace(m, 0, sel, { cell: c }).ok && (c === hover || c === cursor)) : []), [sel, phase, hover, cursor, boardKey, me.level]);
  /* eslint-enable react-hooks/exhaustive-deps */
  const selCell = sel !== null ? Number(Object.keys(me.board).find(c => me.board[Number(c)] === sel) ?? -1) : -1;
  useEffect(() => { scene?.setMarks({ selected: selCell, legal, illegal, hover: phase === 'prep' ? hover : -1, cursor: phase === 'prep' && document.activeElement?.closest('.cv-cells') ? cursor : -1 }); }, [scene, selCell, legal, illegal, hover, cursor, phase]);

  /* ------------------------------------------------------------------ actions */
  const act = useCallback((r: Done, ok: string | null, sfx: Parameters<typeof cvSfx>[0] = 'place') => { if (r.ok) { if (ok) say(ok); cvSfx(sfx); } else { say(r.reason, true); cvSfx('deny'); } bump(); return r.ok; }, [say]);
  const locOfPiece = (uid: number): Loc | null => { const b = me.bench.indexOf(uid); if (b >= 0) return { bench: b }; const c = Object.keys(me.board).find(k => me.board[Number(k)] === uid); return c ? { cell: Number(c) } : null; };
  const fly = (from: DOMRect | null | undefined, uid: number | null, def: string) => {
    if (reduced || !from || uid === null) return;
    requestAnimationFrame(() => {
      const l = locOfPiece(uid); let to: DOMRect | null = null;
      if (l && 'bench' in l) to = benchRefs.current[l.bench]?.getBoundingClientRect() ?? null; else if (l && stageEl) { const p = proj.cell(l.cell), r = stageEl.getBoundingClientRect(); to = new DOMRect(r.left + p.x - 24, r.top + p.y - 40, 48, 48); }
      if (!to) return; const id = ++flyId.current; setFlyers(f => [...f, { id, from, to: to!, def }]); setTimeout(() => setFlyers(f => f.filter(x => x.id !== id)), 460);
    });
  };
  const doBuy = (slot: number) => {
    if (phase !== 'prep') return; const def = me.shop[slot], from = shopRefs.current[slot]?.getBoundingClientRect(), before = new Set(Object.keys(me.pieces).map(Number));
    if (!def) { say('That offer is empty.', true); cvSfx('deny'); return; }
    const ok = act(buy(m, 0, slot), `Bought ${defOf(def).name}.`, 'buy'); if (ok) { const fresh = Object.keys(me.pieces).map(Number).find(u => !before.has(u)) ?? null; fly(from, fresh, def); }
  };
  const doPlace = (uid: number, to: Loc) => { const r = place(m, 0, uid, to); if (act(r, null, 'place') && r.ok) setSel(null); };
  const doSell = (uid: number) => { const p = me.pieces[uid]; if (!p) return; const v = sellValueFor(me, p); if (act(sell(m, 0, uid), `Sold ${defOf(p.def).name} for ${v} Aether.`, 'sell')) { setSel(null); setConfirmSell(false); } };
  const doReroll = () => { if (phase === 'prep') act(reroll(m, 0), null, 'reroll'); };
  const doXp = () => { if (phase === 'prep') act(buyXp(m, 0), `Trained: +${RULES.xpBuy} XP.`, 'buy'); };
  const doEquip = (inst: number, uid: number) => { if (phase !== 'prep') return; const r = equip(m, 0, inst, uid); if (act(r, `Equipped ${RELIC_NAME(m, inst)} on ${defOf(me.pieces[uid].def).name}.`, 'place')) setRelicSel(null); };
  const doUnequip = (uid: number, inst: number) => { if (phase === 'prep') act(unequip(m, 0, uid, inst), 'Relic returned to your inventory.', 'place'); };
  const doPick = (i: number) => { if (phase === 'prep') act(choose(m, 0, i), 'Choice made.', 'buy'); };
  const doLock = () => { if (phase !== 'prep') return; setLock(m, 0, !me.locked); cvSfx('lock'); say(me.locked ? 'Shop unlocked.' : 'Shop locked: these offers stay next round.'); bump(); };

  const [fightLog, setFightLog] = useState<{ round: number; seats: ViewUnit[] }>({ round: 0, seats: [] });
  const ready = useCallback(() => {
    if (phase !== 'prep' || !scene) return; setPhase('locked'); setSel(null); setBanner('FORMATIONS LOCKED'); cvSfx('ready'); prepareBot(m); const r = fight(m)!; setResult(null);
    const units: ViewUnit[] = battleSpecs(m).map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell })); setFightLog({ round: m.round, seats: units }); bump();
    setTimeout(() => { scene.play(r, units, res => { setResult(res); setPhase('result'); cvSfx(res.winner === 0 ? 'win' : res.winner === 1 ? 'lose' : 'tick'); }); scene.setSpeed(speed); setPaused(false); setPhase('combat'); setBanner(null); }, reduced ? 350 : 900);
  }, [phase, scene, m, speed, reduced]);
  useEffect(() => { if (phase !== 'prep' || !prepSeconds(settings) || menu) return; const id = setInterval(() => setTime(t => t - 1), 1000); return () => clearInterval(id); }, [phase, settings, menu]);
  useEffect(() => { if (phase === 'prep' && prepSeconds(settings) && time <= 0 && !menu) ready(); }, [time, phase, settings, menu, ready]);
  const next = () => {
    if (phase !== 'result') return; const r = resolve(m); if (!r.ok) return; scene?.clearUnits(); setResult(null);
    if (m.phase === 'over') { setPhase('over'); onEnd({ won: m.winner === 0, integrity: me.integrity, rounds: m.history.length, seed: m.seed }); }
    else { setPhase('prep'); setTime(prepSeconds(settings)); const n = isNeutralRound(m.round) ? neutralFor(m.round) : null; setBanner(n ? `ROUND ${m.round} · ${n.name.toUpperCase()}` : `ROUND ${m.round}`); }
    bump();
  };

  /* ------------------------------------------------------------------ pointer: select, click-to-place, drag */
  const startDrag = (e: React.PointerEvent, uid: number) => {
    if (phase !== 'prep' || e.button > 0) return; const x0 = e.clientX, y0 = e.clientY; let started = false;
    const move = (ev: PointerEvent) => { if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; started = true; setSel(uid); setDrag({ uid, x: ev.clientX, y: ev.clientY }); const r = stageEl?.getBoundingClientRect(); if (r) setHover(proj.cellAt(ev.clientX - r.left, ev.clientY - r.top)); };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!started) return; suppress.current = true; setTimeout(() => { suppress.current = false; }, 60); setDrag(null); setHover(-1);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null, bench = el?.closest<HTMLElement>('[data-bench]'), sellZone = el?.closest('[data-sell]'), r = stageEl?.getBoundingClientRect();
      if (bench) doPlace(uid, { bench: Number(bench.dataset.bench) });
      else if (sellZone) doSell(uid);
      else if (r && !el?.closest('.cv-dock, .cv-top, .cv-side')) { const c = proj.cellAt(ev.clientX - r.left, ev.clientY - r.top); if (c >= 0) doPlace(uid, { cell: c }); else { say('Dropped outside the board: nothing changed.'); setSel(null); } }
      else setSel(null);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const startRelicDrag = (e: React.PointerEvent, inst: number) => {
    if (phase !== 'prep' || e.button > 0) return; const x0 = e.clientX, y0 = e.clientY; let started = false;
    const move = (ev: PointerEvent) => { if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; started = true; setRelicSel(inst); setRdrag({ inst, x: ev.clientX, y: ev.clientY }); };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (!started) return;
      suppress.current = true; setTimeout(() => { suppress.current = false; }, 60); setRdrag(null);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null, bench = el?.closest<HTMLElement>('[data-bench]'), r = stageEl?.getBoundingClientRect(); let target: number | null = null;
      if (bench) target = me.bench[Number(bench.dataset.bench)] ?? null; else if (r && !el?.closest('.cv-dock, .cv-top, .cv-side')) { const c = proj.cellAt(ev.clientX - r.left, ev.clientY - r.top); if (c >= 0 && me.board[c] !== undefined) target = me.board[c]; }
      if (target !== null) doEquip(inst, target); else { say('Drop a relic on one of your units.'); }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const pick = (uid: number) => { if (suppress.current) return; setConfirmSell(false); setSel(s => (s === uid ? null : uid)); };
  const clickCell = (id: number) => {
    if (suppress.current || phase !== 'prep') return; const here = me.board[id];
    if (relicSel !== null && here !== undefined) { doEquip(relicSel, here); return; }
    if (sel !== null && here !== sel) { doPlace(sel, { cell: id }); return; }
    if (here !== undefined) pick(here); else setSel(null);
  };
  const clickBench = (i: number) => { if (suppress.current || phase !== 'prep') return; const u = me.bench[i]; if (relicSel !== null && u !== null) { doEquip(relicSel, u); return; } if (sel !== null && u !== sel) { doPlace(sel, { bench: i }); return; } if (u !== null) pick(u); else setSel(null); };

  /* ------------------------------------------------------------------ keyboard */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') { if (menu) return; if (sel !== null) setSel(null); else if (phase === 'prep' || phase === 'combat' || phase === 'result') setMenu('pause'); return; }
      if (menu || phase !== 'prep' || e.ctrlKey || e.metaKey || e.altKey || me.pending.length) return;
      if (e.key >= '1' && e.key <= '5') { doBuy(Number(e.key) - 1); e.preventDefault(); } else if (e.key === 'r' || e.key === 'R') doReroll(); else if (e.key === 'e' || e.key === 'E') doXp(); else if (e.key === 'l' || e.key === 'L') doLock(); else if (e.key === 'g' || e.key === 'G') ready();
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => { if (menu) { scene?.pause(true); setPaused(true); } else if (phase === 'combat') { scene?.pause(false); setPaused(false); } }, [menu, scene, phase]);
  const moveCursor = (e: React.KeyboardEvent, id: number) => {
    const dir = e.key === 'ArrowLeft' ? 'W' : e.key === 'ArrowRight' ? 'E' : e.key === 'ArrowUp' ? 'N' : e.key === 'ArrowDown' ? 'S' : null; if (!dir) return; e.preventDefault();
    const c0 = centre(id); let best = -1, bd = Infinity;
    for (const n of neighbors(id)) { if (!NEAR_CELLS.includes(n)) continue; const c = centre(n), dx = c.x - c0.x, dy = c.y - c0.y; const ok = dir === 'W' ? dx < -0.4 && Math.abs(dy) < 0.3 : dir === 'E' ? dx > 0.4 && Math.abs(dy) < 0.3 : dir === 'N' ? dy < -0.3 : dy > 0.3; if (ok && Math.abs(dx) < bd) { bd = Math.abs(dx); best = n; } }
    if (best >= 0) { setCursor(best); requestAnimationFrame(() => stageEl?.querySelector<HTMLElement>(`[data-cell="${best}"]`)?.focus()); }
  };

  /* ------------------------------------------------------------------ derived view */
  const hoverUid = hover >= 0 && me.board[hover] !== undefined ? me.board[hover] : null, inspUid = sel !== null ? sel : hoverUid;
  useEffect(() => { scene?.setHover(hoverUid); }, [scene, hoverUid]);
  const phaseLabel = phase === 'prep' ? (encounter ? 'ENCOUNTER' : 'PLANNING') : phase === 'locked' ? 'LOCKED' : phase === 'combat' ? 'COMBAT' : phase === 'result' ? 'RESULT' : 'FINISHED';
  const timeText = phase === 'prep' && prepSeconds(settings) ? `${Math.floor(Math.max(0, time) / 60)}:${String(Math.max(0, time) % 60).padStart(2, '0')}` : phase === 'prep' ? 'NO LIMIT' : phase === 'combat' ? (paused ? 'PAUSED' : `${speed}×`) : '';
  const costFail = (def: string | null) => (def && me.aether < costOf(def) ? `Need ${costOf(def) - me.aether} more Aether` : null);
  const inc = incomeBreakdown(me), pend = phase === 'prep' ? me.pending[0] : undefined, rc = rerollCost(me), xc = xpCostOf(me), blocked = phase !== 'prep' || !!pend;
  useEffect(() => { if (!banner) return; }, [banner]);
  const incomeTip = (
    <ul className="cv-income tip">
      <li>
        <span>Base</span>
        <b>+{inc.base}</b>
      </li>
      <li>
        <span>Interest ({me.aether} Aether)</span>
        <b>+{inc.interest}</b>
      </li>
      {inc.doctrine > 0 && (
        <li>
          <span>Doctrines</span>
          <b>+{inc.doctrine}</b>
        </li>
      )}
      <li>
        <span>Win bonus</span>
        <b>+{inc.winBonus} if you win</b>
      </li>
      <li>
        <span>{inc.streakKind ? `${inc.streakLen} ${inc.streakKind} streak` : 'Streak'}</span>
        <b>{inc.streakIfContinued ? `+${inc.streakIfContinued} if it continues` : 'none yet'}</b>
      </li>
      <li className="sum">
        <span>Guaranteed</span>
        <b>+{inc.sure}</b>
      </li>
    </ul>
  );
  const sidebars = <>
    <section className="cv-card cv-form"><h3>FORMATION</h3><div className="cv-strip"><Stat k="FIELD" v={<span data-testid="cv-field">{fielded(me)}/{cap(me)}</span>} icon="combat"/><Stat k="LEVEL" v={me.level} icon="level"/></div>
      <div className="cv-xp" aria-label={`Experience ${me.xp}`}><i style={{ width: me.level >= RULES.maxLevel ? '100%' : `${me.xp / (me.xp + xpToNext(me)) * 100}%` }}/><small>{me.level >= RULES.maxLevel ? 'MAX LEVEL' : `${xpToNext(me)} XP TO LEVEL ${me.level + 1}`}</small></div></section>
    <TraitPanel states={traitStates(me)}/>
    <Inspector m={m} s={me} uid={inspUid} canAct={phase === 'prep' && sel !== null} confirm={confirmSell} onSell={() => (confirmSell ? doSell(sel!) : setConfirmSell(true))} onCancel={() => setConfirmSell(false)} onUnequip={doUnequip}/>
  </>;
  const rival = (
    <>
      {encounter || (phase !== 'prep' && m.last?.kind === 'neutral' && phase !== 'locked') ? (
        (() => {
          const n = encounter ?? neutralFor(m.last!.round)!;
          return (
            <section className="cv-card rival neutral" data-testid="cv-neutral">
              <h3>NEUTRAL ENCOUNTER</h3>
              <div className="cv-nrow">
                <img src={neutralIcon(n.id)} alt="" />
                <div>
                  <strong>{n.name}</strong>
                  <p className="cv-sub">{n.lesson}</p>
                </div>
              </div>
              <p className="cv-sub">Win for a reward. Lose and you pay {RULES.neutralFail} Integrity.</p>
            </section>
          );
        })()
      ) : (
        <section className="cv-card rival">
          <h3>RIVAL CONDUCTOR</h3>
          <div className="cv-strip">
            <Stat k="LEVEL" v={foe.level} />
            <Stat k="WINS" v={foe.wins} />
          </div>
          <p className="cv-sub" data-testid="cv-rival-state">
            {phase === 'prep' ? 'Preparing a formation…' : `Formation locked · ${Object.keys(foe.board).length}/${foe.level} fielded`}
          </p>
        </section>
      )}
      <section className="cv-card">
        <h3>NEXT INCOME</h3>
        <Tip text={incomeTip}>
          <button type="button" className="cv-incbtn" data-testid="cv-income-btn" aria-label={`Next income: ${inc.sure} guaranteed. Hover for the breakdown.`}>
            <b>+{inc.sure}</b>
            <small>+{inc.winBonus} on a win</small>
            <em>DETAILS</em>
          </button>
        </Tip>
      </section>
      {me.doctrines.length > 0 && (
        <section className="cv-card cv-docs" data-testid="cv-doctrines">
          <h3>DOCTRINES</h3>
          <ul>
            {me.doctrines.map(id => (
              <li key={id}>
                <Tip
                  text={
                    <div className="cv-brief">
                      <strong>{DOCTRINE[id].name}</strong>
                      <p className="cv-note">{DOCTRINE[id].text}</p>
                    </div>
                  }
                >
                  <button type="button" className="cv-doc" aria-label={`${DOCTRINE[id].name}: ${DOCTRINE[id].text}`}>
                    <img src={doctrineIcon(id)} alt="" />
                  </button>
                </Tip>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ItemsPanel m={m} s={me} sel={relicSel} unit={sel ?? hoverUid} onSel={setRelicSel} onEquip={doEquip} drag={startRelicDrag} />
    </>
  );

  return (
    <main
      className="cv-play"
      data-testid="cv-trial"
      data-result={phase === 'result' || phase === 'over' ? '1' : '0'}
      style={{ ['--top' as string]: `${layout.insets.top}px`, ['--bottom' as string]: `${layout.insets.bottom}px` }}
      aria-label="Fracture Convergence trial"
    >
      <div className="cv-sr" role="status" aria-live="polite" data-testid="cv-live">
        {toast?.text ?? ''}
      </div>
      <header className="cv-top" style={{ height: layout.insets.top }}>
        <Btn v="quiet" className="cv-back" onClick={() => setMenu('leave')} data-pad-cancel data-testid="cv-leave" aria-label="Back to the Convergence menu">
          ‹ MENU
        </Btn>
        <div className="cv-seat you">
          <Ico n="integrity" />
          <span className="who">YOU</span>
          <i className="cv-bar">
            <u style={{ width: `${(me.integrity / RULES.integrity) * 100}%` }} />
          </i>
          <b data-testid="cv-integrity">{me.integrity}</b>
        </div>
        <div className={`cv-phase p-${phase}`} data-testid="cv-phase" data-phase={phase}>
          <small>
            ROUND <b data-testid="cv-round">{Math.min(m.round, m.roundCap)}</b> / {m.roundCap}
          </small>
          <strong>{phaseLabel}</strong>
          <span className="cv-clock" data-testid="cv-clock" data-low={phase === 'prep' && prepSeconds(settings) && time <= 10 ? '1' : '0'}>
            {timeText}
          </span>
        </div>
        <div className="cv-seat foe">
          <b data-testid="cv-foe-integrity">{foe.integrity}</b>
          <i className="cv-bar">
            <u style={{ width: `${(foe.integrity / RULES.integrity) * 100}%` }} />
          </i>
          <span className="who">RIVAL</span>
          <Ico n="integrity" />
        </div>
        {layout.compact && (
          <Btn v="quiet" onClick={() => setMenu('panels')} data-testid="cv-panels-btn" aria-label="Traits, relics and unit details">
            TRAITS ▾
          </Btn>
        )}
        <Btn v="quiet" className="cv-pause" onClick={() => setMenu('pause')} data-testid="cv-pause" aria-label="Pause menu">
          ❚❚
        </Btn>
      </header>

      {!layout.compact && (
        <aside
          className="cv-side left"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label="Formation, traits and unit details"
        >
          {sidebars}
        </aside>
      )}
      {!layout.compact && (
        <aside
          className="cv-side right"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label="Rival, income, doctrines and relics"
        >
          {rival}
        </aside>
      )}

      <div className="cv-cells" role="group" aria-label="Your half of the board" data-testid="cv-cells">
        {phase === 'prep' &&
          NEAR_CELLS.map(id => {
            const rc2 = proj.rect(id),
              uid = me.board[id],
              pc = uid !== undefined ? me.pieces[uid] : null,
              isSel = uid !== undefined && uid === sel;
            return (
              <button
                key={id}
                type="button"
                data-cell={id}
                data-testid={`cv-cell-${id}`}
                className={`cv-cellbtn ${isSel ? 'sel' : ''} ${pc ? 'has' : ''}`}
                style={{ left: rc2.left, top: rc2.top, width: rc2.width, height: rc2.height, clipPath: rc2.clip }}
                tabIndex={id === cursor ? 0 : -1}
                aria-label={`Row ${rowOf(id) - 3}, column ${colOf(id) + 1}: ${pc ? `${UNIT[pc.def].name}, rank ${pc.rank}${isSel ? ', selected' : ''}${relicSel !== null ? ', press to equip the selected relic' : ''}` : 'empty'}`}
                aria-pressed={pc ? isSel : undefined}
                onClick={() => clickCell(id)}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(h0 => (h0 === id ? -1 : h0))}
                onFocus={() => setCursor(id)}
                onKeyDown={e => moveCursor(e, id)}
                onPointerDown={e => {
                  if (uid !== undefined) startDrag(e, uid);
                }}
              />
            );
          })}
      </div>

      {drag && me.pieces[drag.uid] && (
        <div className="cv-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Portrait def={me.pieces[drag.uid].def} />
        </div>
      )}
      {rdrag && (
        <div className="cv-ghost relic" style={{ left: rdrag.x, top: rdrag.y }} aria-hidden="true">
          <RelicIcon id={RELIC[m.relics[rdrag.inst]].id} />
        </div>
      )}
      {flyers.map(f => (
        <div
          key={f.id}
          className="cv-fly"
          aria-hidden="true"
          style={{
            left: f.from.left,
            top: f.from.top,
            width: f.from.width,
            height: f.from.height,
            ['--dx' as string]: `${f.to.left + f.to.width / 2 - f.from.left - f.from.width / 2}px`,
            ['--dy' as string]: `${f.to.top + f.to.height / 2 - f.from.top - f.from.height / 2}px`,
          }}
        >
          <Portrait def={f.def} />
        </div>
      ))}

      {toast && (
        <div
          className={`cv-toast ${toast.bad ? 'bad' : ''}`}
          style={{ bottom: layout.insets.bottom + 10 }}
          data-testid="cv-toast"
          key={toast.n}
          aria-hidden="true"
        >
          {toast.text}
        </div>
      )}
      {banner && (
        <div className={`cv-banner ${reduced ? 'calm' : ''}`} data-testid="cv-banner" aria-hidden="true">
          <span>{banner}</span>
        </div>
      )}
      {pend && <ChoiceOverlay pending={pend} onPick={doPick} seconds={prepSeconds(settings) ? Math.max(0, time) : null} />}

      <footer className={`cv-dock ${phase !== 'prep' ? 'folded' : ''}`} style={{ height: layout.insets.bottom }}>
        <div className="cv-econ" aria-label="Economy">
          <div className="cv-aether" data-testid="cv-aether" data-value={me.aether}>
            <Ico n="aether" />
            <b>{aether}</b>
            <small>AETHER</small>
          </div>
          <div className="cv-acts">
            <Btn
              onClick={doXp}
              why={
                blocked
                  ? pend
                    ? 'Make your choice first.'
                    : 'Combat has started.'
                  : me.level >= RULES.maxLevel
                    ? 'Top level.'
                    : me.aether < xc
                      ? `Need ${xc - me.aether} more Aether`
                      : undefined
              }
              data-testid="cv-xp"
              title={`Buy ${RULES.xpBuy} XP for ${xc} Aether (E)`}
            >
              TRAIN <em>{xc}</em>
            </Btn>
            <Btn
              onClick={doReroll}
              why={blocked ? (pend ? 'Make your choice first.' : 'Combat has started.') : me.aether < rc ? `Need ${rc - me.aether} more Aether` : undefined}
              data-testid="cv-reroll"
              title="Reroll the shop (R)"
              icon={<Ico n="reroll" />}
            >
              REROLL <em>{rc === 0 ? 'FREE' : rc}</em>
            </Btn>
            <Btn
              v={me.locked ? 'primary' : 'secondary'}
              onClick={doLock}
              why={blocked ? (pend ? 'Make your choice first.' : 'Combat has started.') : undefined}
              data-testid="cv-lock"
              aria-pressed={me.locked}
              title="Keep these offers next round (L)"
              icon={<Ico n="lock" />}
            >
              {me.locked ? 'LOCKED' : 'LOCK'}
            </Btn>
          </div>
        </div>
        <div className="cv-mid">
          <div className="cv-bench" role="group" aria-label="Bench">
            {me.bench.map((uid, i) => {
              const pc = uid !== null ? me.pieces[uid] : null;
              return (
                <div
                  key={i}
                  ref={el => {
                    benchRefs.current[i] = el;
                  }}
                  className={`cv-slot ${pc ? 'has' : ''} ${uid === sel ? 'sel' : ''} ${pc && pc.gear.length ? 'geared' : ''}`}
                  data-bench={i}
                  data-testid={`cv-bench-${i}`}
                >
                  <button
                    type="button"
                    aria-label={
                      pc
                        ? `Bench ${i + 1}: ${UNIT[pc.def].name}, rank ${pc.rank}${pc.gear.length ? `, ${pc.gear.length} relics` : ''}${uid === sel ? ', selected' : ''}`
                        : `Bench slot ${i + 1}, empty`
                    }
                    aria-pressed={pc ? uid === sel : undefined}
                    onClick={() => clickBench(i)}
                    onPointerDown={e => {
                      if (uid !== null) startDrag(e, uid);
                    }}
                  >
                    {pc ? (
                      <>
                        <Portrait def={pc.def} />
                        <span className="rk" data-rank={pc.rank}>
                          {'★'.repeat(pc.rank - 1)}
                        </span>
                        {pc.gear.length > 0 && (
                          <span className="gear" aria-hidden="true">
                            {pc.gear.length}
                          </span>
                        )}
                      </>
                    ) : (
                      <i>{i + 1}</i>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="cv-shopwrap" data-sell="" data-sellable={drag ? '1' : '0'}>
            {drag ? (
              <div className="cv-selldrop" data-testid="cv-selldrop">
                DROP HERE TO SELL <b>+{sellValueFor(me, me.pieces[drag.uid])}</b>
              </div>
            ) : (
              <ShopGallery s={me} phase={phase} pending={!!pend} onBuy={doBuy} refs={shopRefs} compact={layout.compact} afford={costFail} />
            )}
          </div>
        </div>
        <div className="cv-go">
          {phase === 'prep' && (
            <Btn v="primary" className="cv-ready" onClick={ready} data-testid="cv-ready" data-pad-default title="Lock your formation and fight (G)">
              READY<small>{Object.keys(me.board).length === 0 ? 'NO UNITS FIELDED' : `${fielded(me)}/${cap(me)} FIELDED`}</small>
            </Btn>
          )}
          {phase === 'locked' && (
            <div className="cv-wait" data-testid="cv-locked">
              FORMATIONS LOCKED
            </div>
          )}
          {phase === 'combat' && (
            <div className="cv-ctl">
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
            </div>
          )}
          {phase === 'result' && <div className="cv-wait">ROUND OVER</div>}
        </div>
      </footer>

      {(phase === 'result' || phase === 'over') && result && <ResultCard m={m} r={result} seats={fightLog.seats} phase={phase} onNext={next} />}
      {phase === 'over' && <EndCard m={m} seed={seed} onExit={onExit} onAgain={onAgain} />}
      {menu === 'panels' && (
        <Modal title="TRAITS, RELICS AND UNITS" wide onClose={() => setMenu(null)}>
          <div className="cv-panels">
            {sidebars}
            {rival}
          </div>
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setMenu(null)} data-pad-default>
              DONE
            </Btn>
          </div>
        </Modal>
      )}
      {menu === 'pause' && (
        <Modal title="PAUSED" onClose={() => setMenu(null)}>
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setMenu(null)} data-pad-default data-testid="cv-resume">
              RESUME
            </Btn>
            <Btn onClick={() => setMenu('options')} data-testid="cv-open-options">
              OPTIONS
            </Btn>
            <Btn v="danger" onClick={() => setMenu('leave')} data-testid="cv-pause-leave">
              LEAVE TRIAL
            </Btn>
          </div>
        </Modal>
      )}
      {menu === 'options' && (
        <Modal title="OPTIONS" wide onClose={() => setMenu('pause')}>
          <OptionsPanel
            settings={settings}
            onChange={s => {
              onSettings(s);
              setSpeed(s.speed);
            }}
          />
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setMenu('pause')} data-pad-default data-testid="cv-options-back">
              DONE
            </Btn>
          </div>
        </Modal>
      )}
      {menu === 'leave' && (
        <Modal title="LEAVE THE TRIAL?" onClose={() => setMenu(null)}>
          <p className="cv-lede">This trial will not be saved. Your other modes are not affected.</p>
          <div className="cv-modal-actions">
            <Btn v="danger" onClick={onExit} data-testid="cv-leave-yes">
              LEAVE
            </Btn>
            <Btn v="primary" onClick={() => setMenu(null)} data-pad-default data-pad-cancel data-testid="cv-leave-no">
              KEEP PLAYING
            </Btn>
          </div>
        </Modal>
      )}
      {phase === 'prep' && onBoard.length === 0 && !pend && (
        <p className="cv-coach" role="status">
          {me.bench.some(b => b !== null) ? 'Select a unit on your bench, then a cell on your half of the board.' : 'Buy a unit from the shop below to begin.'}
        </p>
      )}
      {settings.hints && !layout.tiny && phase === 'prep' && (
        <div className="cv-hints" aria-hidden="true">
          <kbd>1–5</kbd> buy <kbd>R</kbd> reroll <kbd>E</kbd> train <kbd>L</kbd> lock <kbd>G</kbd> ready <kbd>Esc</kbd> pause
        </div>
      )}
    </main>
  );
}

export function Modal({ title, onClose, children, wide = false, badge }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; badge?: 'pause' | 'leave' }) {
  const ref = useRef<HTMLDivElement>(null), prev = useRef<Element | null>(null);
  useEffect(() => { prev.current = document.activeElement; ref.current?.querySelector<HTMLElement>('[data-pad-default], button')?.focus(); ref.current?.scrollTo(0, 0); return () => { (prev.current as HTMLElement | null)?.focus?.(); }; }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"], input')].filter(x => x.offsetParent);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && i === f.length - 1) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div
      className="cv-scrim"
      data-pad-root=""
      onPointerDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className={`cv-modal ${wide ? 'wide' : ''} ${badge ? `badged ${badge}` : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        {badge && (
          <span className="cv-mbadge" aria-hidden>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              {badge === 'pause' ? (
                <>
                  <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
                  <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
                </>
              ) : (
                <>
                  <path d="M10 4.500H6.500A1.500 1.500 0 0 0 5 6v12a1.500 1.500 0 0 0 1.500 1.500H10" />
                  <path d="M14.500 8l4 4-4 4M18.500 12H9.500" />
                </>
              )}
            </svg>
          </span>
        )}
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}

function ResultCard({ m, r, seats, phase, onNext }: { m: Match; r: BattleResult; seats: ViewUnit[]; phase: UiPhase; onNext: () => void }) {
  const L = m.last!, you = L.winner === 0 ? 'win' : L.winner === 1 ? 'loss' : 'draw', mine = seats.filter(s => s.side === 0), foes = seats.filter(s => s.side === 1), maxDealt = Math.max(1, ...seats.map(s => r.tally[s.uid]?.dealt ?? 0));
  const n = L.kind === 'neutral' ? neutralFor(L.round) : null,
    row = (s: ViewUnit) => {
      const t = r.tally[s.uid],
        alive = r.survivors.includes(s.uid),
        d = defOf(s.def);
      return (
        <li key={s.uid} className={alive ? '' : 'ko'}>
          <Portrait def={s.def} />
          <span className="n">
            {d.name}
            {!alive && <em> fell</em>}
          </span>
          <i className="bar">
            <u style={{ width: `${((t?.dealt ?? 0) / maxDealt) * 100}%` }} />
          </i>
          <b>{t?.dealt ?? 0}</b>
          {(t?.healed ?? 0) > 0 && <small>+{t.healed} healed</small>}
        </li>
      );
    };
  const last = m.round >= m.roundCap || m.seats[0].integrity - L.damage[0] <= 0 || m.seats[1].integrity - L.damage[1] <= 0, gain = L.income[0] ?? 0;
  return <section className={`cv-result ${you}`} role="region" aria-label="Round result" data-testid="cv-result" data-outcome={you} data-kind={L.kind}>
    <header><strong>{you === 'win' ? 'VICTORY' : you === 'loss' ? 'DEFEAT' : 'DRAW'}</strong><small>{n ? `${n.name} · ` : ''}{r.reason === 'cap' ? 'Time ran out: decided by remaining health' : r.reason === 'draw' ? 'Nothing left standing on either side' : `Round ${L.round} · ${(r.ticks / 20).toFixed(1)} s`}</small></header>
    <div className="cv-res-cols"><div><h4>YOUR UNITS · damage</h4><ul>{mine.map(row)}</ul></div><div><h4>{n ? n.name.toUpperCase() : 'RIVAL UNITS'} · damage</h4><ul>{foes.map(row)}</ul></div></div>
    <footer><span className="loss">{L.damage[0] > 0 ? `You lose ${L.damage[0]} Integrity` : 'You keep your Integrity'}{L.kind === 'pvp' && L.damage[1] > 0 ? ` · Rival loses ${L.damage[1]}` : ''}{n && L.winner === 0 ? ' · Reward waiting' : ''}{gain > 0 ? ` · +${gain} Aether next planning` : ''}</span>
      <ReportButton r={r} units={seats} you={0}/>
      {phase === 'result' && <Btn v="primary" onClick={onNext} data-testid="cv-next" data-pad-default>{last ? 'SEE THE TRIAL RESULT' : `NEXT: ROUND ${m.round + 1}`}</Btn>}</footer>
  </section>;
}
function EndCard({ m, seed, onExit, onAgain }: { m: Match; seed: number; onExit: () => void; onAgain: () => void }) {
  const won = m.winner === 0, me = m.seats[0], foe = m.seats[1];
  return <div className="cv-scrim over" data-pad-root=""><section className={`cv-modal end ${won ? 'win' : 'loss'}`} role="dialog" aria-modal="true" aria-label="Trial result" data-testid="cv-over"><h2 data-testid="cv-over-title">{won ? 'TRIAL WON' : 'TRIAL LOST'}</h2>
    <p className="cv-lede">{won ? 'Your formation held the board.' : 'The rival conductor held the board.'} Decided by Integrity, then round wins.</p>
    <div className="cv-strip s4"><Stat k="YOUR INTEGRITY" v={me.integrity}/><Stat k="RIVAL INTEGRITY" v={foe.integrity}/><Stat k="ROUNDS" v={m.history.length}/><Stat k="SEED" v={seed}/></div>
    <ol className="cv-rounds">{m.history.map(h => <li key={h.round} className={h.winner === 0 ? 'w' : h.winner === 1 ? 'l' : 'd'}><b>R{h.round}</b><span>{h.winner === 0 ? 'Won' : h.winner === 1 ? 'Lost' : 'Draw'}</span><small>{(h.ticks / 20).toFixed(0)}s</small></li>)}</ol>
    <div className="cv-modal-actions"><Btn v="primary" onClick={onAgain} data-testid="cv-again" data-pad-default>PLAY A NEW TRIAL</Btn><Btn onClick={onExit} data-testid="cv-over-exit" data-pad-cancel>BACK TO THE MENU</Btn></div></section></div>;
}
