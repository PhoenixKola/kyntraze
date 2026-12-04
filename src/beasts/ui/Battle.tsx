/** Battle screen. The engine resolves a whole turn at once; this component replays its typed events one by one so health, energy and statuses move the way the player sees them. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeOf, bindChance, canUse, fleeChance, forecast, legalCommands, replaceFainted, resolveTurn, type BattleState, type Command, type Ev } from '../core/battle';
import { chooseCommand, chooseReplacement } from '../core/ai';
import { MOVE } from '../content/moves';
import { ITEM } from '../content/items';
import { SPECIES_BY_ID } from '../content/species';
import type { Options } from '../core/progress';
import { hash32 } from '../core/rng';
import { AffChip, AffIcon, Bar, Btn, CreatureImg, Modal, STATUS_LABEL, bArt } from './kit';
import { sfx } from '../presentation/audio';
import type { StatusId } from '../core/types';

type Mood = 'meadow' | 'ember' | 'water' | 'storm' | 'stone' | 'rift';
export const MOOD_OF: Record<string, Mood> = { haven: 'meadow', canopy: 'meadow', ashen: 'ember', basin: 'water', spire: 'storm', quarry: 'stone', rift: 'rift', heart: 'rift' };
interface Disp { active: [number, number]; hp: [number[], number[]]; fainted: [boolean[], boolean[]]; energy: [number, number]; st: [StatusId[], StatusId[]]; ward: [boolean, boolean]; turn: number }
const snap = (s: BattleState): Disp => ({ active: [s.sides[0].active, s.sides[1].active], hp: [s.sides[0].fighters.map(f => f.hp), s.sides[1].fighters.map(f => f.hp)], fainted: [s.sides[0].fighters.map(f => f.fainted), s.sides[1].fighters.map(f => f.fainted)], energy: [activeOf(s, 0).energy, activeOf(s, 1).energy], st: [Object.keys(activeOf(s, 0).st).filter(k => activeOf(s, 0).st[k as StatusId]) as StatusId[], Object.keys(activeOf(s, 1).st).filter(k => activeOf(s, 1).st[k as StatusId]) as StatusId[]], ward: [activeOf(s, 0).wardAmt > 0, activeOf(s, 1).wardAmt > 0], turn: s.turn });
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
interface Pop { id: number; side: 0 | 1; text: string; kind: 'dmg' | 'heal' | 'info' | 'crit' }

export function Battle({ start, mood, options, title, seed, canBind, onDone, onItemsChange }: { start: BattleState; mood: Mood; options: Options; title: string; seed: number; canBind: boolean; onDone: (final: BattleState) => void; onItemsChange?: (items: Record<string, number>) => void }) {
  const [st, setSt] = useState<BattleState>(start), [disp, setDisp] = useState<Disp>(() => snap(start)), [line, setLine] = useState<string>(start.rules.wild ? `A wild ${activeOf(start, 1).nick} appears!` : `${start.sides[1].name} wants to battle!`);
  const [busy, setBusy] = useState(false), [menu, setMenu] = useState<null | 'switch' | 'bag' | 'bind'>(null), [bagItem, setBagItem] = useState<string | null>(null), [pops, setPops] = useState<Pop[]>([]), [anim, setAnim] = useState<{ side: 0 | 1; kind: 'attack' | 'hurt' | 'faint' | 'cast' } | null>(null);
  const [speed, setSpeed] = useState<1 | 2>(options.battleSpeed), [log, setLog] = useState<string[]>([]), [shown, setShown] = useState(false), alive = useRef(true), popId = useRef(1), doneRef = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const unit = options.reducedMotion ? 160 : 520 / speed, delay = (k = 1) => sleep(unit * k);
  const me = activeOf(st, 0), foe = activeOf(st, 1), mySp = SPECIES_BY_ID[me.species], foeSp = SPECIES_BY_ID[foe.species];
  const say = useCallback((t: string) => { setLine(t); setLog(l => [...l.slice(-30), t]); }, []);
  const nameOf = (s: BattleState, side: 0 | 1, idx?: number) => { const f = s.sides[side].fighters[idx ?? s.sides[side].active]; return side === 1 && s.rules.wild ? `The wild ${f.nick}` : f.nick; };
  const pop = (side: 0 | 1, text: string, kind: Pop['kind']) => { const id = popId.current++; setPops(p => [...p, { id, side, text, kind }]); setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 1100); };

  const play = useCallback(async (before: BattleState, after: BattleState, evs: Ev[]) => {
    let d = snap(before); const upd = (fn: (x: Disp) => void) => { d = JSON.parse(JSON.stringify(d)) as Disp; fn(d); setDisp(d); };
    let itemTarget = 0;
    for (const e of evs) {
      if (!alive.current) return;
      switch (e.k) {
        case 'turn': upd(x => { x.turn = e.n; }); break;
        case 'use': { say(`${nameOf(after, e.side, d.active[e.side])} used ${MOVE[e.move].name}!`); setAnim({ side: e.side, kind: MOVE[e.move].cat === 'status' ? 'cast' : 'attack' }); sfx(MOVE[e.move].cat === 'status' ? 'cast' : 'strike'); await delay(0.9); break; }
        case 'charge': say(`${nameOf(after, e.side, d.active[e.side])} gathers power…`); setAnim({ side: e.side, kind: 'cast' }); await delay(); break;
        case 'miss': say('It missed!'); pop(e.side === 0 ? 1 : 0, 'Miss', 'info'); await delay(0.8); break;
        case 'hit': {
          upd(x => { x.hp[e.side][x.active[e.side]] = e.hp; }); setAnim({ side: e.side, kind: 'hurt' }); sfx(e.mul === 'advantage' ? 'crit' : 'hit');
          pop(e.side, e.absorbed && !e.amount ? 'Warded' : `-${e.amount}`, e.crit ? 'crit' : 'dmg');
          const t = [e.crit ? 'A critical hit!' : '', e.mul === 'advantage' ? 'It’s super effective!' : e.mul === 'resisted' ? 'It’s not very effective…' : '', e.of > 1 && e.n === e.of ? `Hit ${e.of} times!` : ''].filter(Boolean).join(' '); if (t) say(t);
          await delay(0.85); break;
        }
        case 'status': upd(x => { const l = x.st[e.side]; if (e.on && !l.includes(e.status)) l.push(e.status); if (!e.on) x.st[e.side] = l.filter(s => s !== e.status); }); if (e.on) { say(`${nameOf(after, e.side, d.active[e.side])} is ${STATUS_LABEL[e.status].name.toLowerCase()}d.`.replace('wardd', 'warded').replace('menddd', 'mending')); pop(e.side, STATUS_LABEL[e.status].name, 'info'); await delay(0.7); } break;
        case 'tick': upd(x => { x.hp[e.side][x.active[e.side]] = e.hp; }); pop(e.side, e.status === 'mend' ? `+${e.amount}` : `-${e.amount}`, e.status === 'mend' ? 'heal' : 'dmg'); await delay(0.6); break;
        case 'heal': upd(x => { const i = e.side === 0 ? itemTarget : x.active[e.side]; x.hp[e.side][i] = e.hp; if (x.fainted[e.side][i] && e.hp > 0) x.fainted[e.side][i] = false; }); pop(e.side, `+${e.amount}`, 'heal'); sfx('heal'); await delay(0.7); break;
        case 'item': itemTarget = e.target; say(`${before.sides[e.side].name} used ${ITEM[e.item].name}.`); await delay(0.7); break;
        case 'energy': upd(x => { x.energy[e.side] = e.energy; }); break;
        case 'ward': upd(x => { x.ward[e.side] = true; }); say(`${nameOf(after, e.side, d.active[e.side])} raises a ward.`); await delay(0.6); break;
        case 'guard': say(`${nameOf(after, e.side, d.active[e.side])} braces against the next blow.`); await delay(0.5); break;
        case 'brace': say(`${nameOf(after, e.side, d.active[e.side])} braces and catches its breath.`); await delay(0.7); break;
        case 'delay': say('The strike is still to come…'); await delay(0.6); break;
        case 'daze': say(`${nameOf(after, e.side, d.active[e.side])} is dazed and slow to act.`); pop(e.side, 'Dazed', 'info'); await delay(0.6); break;
        case 'immune': say('It shrugs off the daze.'); await delay(0.5); break;
        case 'silenced': say('Its signature technique is silenced!'); await delay(0.7); break;
        case 'recoil': upd(x => { x.hp[e.side][x.active[e.side]] = e.hp; }); pop(e.side, `-${e.amount}`, 'dmg'); say('It was hurt by the recoil!'); await delay(0.6); break;
        case 'faint': upd(x => { x.fainted[e.side][e.idx] = true; x.hp[e.side][e.idx] = 0; }); setAnim({ side: e.side, kind: 'faint' }); say(`${nameOf(after, e.side, e.idx)} fainted!`); sfx('faint'); await delay(1.2); break;
        case 'switch': upd(x => { x.active[e.side] = e.to; }); say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.to].nick}.`); sfx('switch'); await delay(0.8); break;
        case 'send': upd(x => { x.active[e.side] = e.idx; }); say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.idx].nick}.`); sfx('switch'); await delay(0.8); break;
        case 'bind': say(e.ok ? `The ${ITEM[e.seal].name} resonates… Bound!` : `The ${ITEM[e.seal].name} shatters. It broke free!`); sfx(e.ok ? 'bind' : 'miss'); await delay(1.4); break;
        case 'flee': say(e.ok ? 'You got away safely.' : 'You couldn’t get away!'); await delay(0.8); break;
        case 'end': break;
      }
    }
    setAnim(null); setDisp(snap(after));
  }, [say, delay]);

  const finish = useCallback((s: BattleState) => { if (doneRef.current) return; doneRef.current = true; setTimeout(() => alive.current && onDone(s), 400); }, [onDone]);
  const settle = useCallback(async (s: BattleState) => {
    // after a turn: auto-replace for the opponent, ask the player when needed, finish if over
    let cur = s;
    if (cur.phase === 'replace' && cur.need[1]) { const idx = chooseReplacement(cur, 1); const r = replaceFainted(cur, 1, idx); const b = cur; cur = r.state; setSt(cur); await play(b, cur, r.events); }
    if (cur.phase === 'over') { finish(cur); return; }
    if (cur.phase === 'replace' && cur.need[0]) { setMenu('switch'); setBusy(false); return; }
    setBusy(false);
  }, [play, finish]);

  const commit = useCallback(async (cmd: Command) => {
    if (busy || st.phase !== 'choose') return; setBusy(true); setMenu(null); setBagItem(null);
    const foeCmd = chooseCommand(st, 1, hash32(seed, st.turn, st.rng)); const r = resolveTurn(st, [cmd, foeCmd]); const before = st;
    setSt(r.state); onItemsChange?.(r.state.sides[0].items); await play(before, r.state, r.events); await settle(r.state);
  }, [busy, st, seed, play, settle, onItemsChange]);
  const replace = useCallback(async (idx: number) => {
    if (st.phase !== 'replace' || !st.need[0]) return; setBusy(true); setMenu(null); const r = replaceFainted(st, 0, idx); const b = st; setSt(r.state); await play(b, r.state, r.events); await settle(r.state);
  }, [st, play, settle]);
  useEffect(() => { if (st.phase === 'replace' && st.need[0] && !busy && menu !== 'switch') setMenu('switch'); }, [st, busy, menu]);
  useEffect(() => { if (!anim) return; const t = setTimeout(() => setAnim(null), 600); return () => clearTimeout(t); }, [anim]);

  const legal = useMemo(() => legalCommands(st, 0), [st]); const moveCards = me.moves.map((_, slot) => ({ slot, fc: forecast(st, 0, slot)!, use: canUse(me, slot) }));
  const canSwitch = legal.some(c => c.t === 'switch'), bagItems = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && ITEM[k] && ITEM[k].kind !== 'seal' && ITEM[k].kind !== 'care' && ITEM[k].kind !== 'key' && legal.some(c => c.t === 'item' && c.item === k));
  const seals = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && ITEM[k]?.kind === 'seal');
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (busy || menu || st.phase !== 'choose') return; const n = Number(e.key); if (n >= 1 && n <= 4 && moveCards[n - 1]?.use.ok) commit({ t: 'move', slot: n - 1 }); else if (e.key.toLowerCase() === 'b') commit({ t: 'brace' }); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [busy, menu, st.phase, moveCards, commit]);
  const hpOf = (side: 0 | 1) => { const f = st.sides[side].fighters[disp.active[side]]; return { f, hp: disp.hp[side][disp.active[side]] ?? f.hp }; };
  const mine = hpOf(0), theirs = hpOf(1);
  const reserve = (side: 0 | 1) => st.sides[side].fighters.map((_, i) => ({ i, down: disp.fainted[side][i] || (disp.hp[side][i] ?? 1) <= 0, active: i === disp.active[side] }));

  return <main className={`bs-battle mood-${mood}`} data-testid="bs-battle" data-pad-self data-turn={disp.turn} data-phase={st.phase}>
    <img className="bs-bg" src={bArt(`bg/${mood}.webp`)} alt="" draggable={false}/><div className="bs-vig"/>
    <header className="bs-btop"><span className="bs-btitle">{title}</span><span className="bs-turn">Turn {disp.turn}</span><span className="bs-spacer"/>
      <button type="button" className="bs-mini" onClick={() => setShown(s => !s)} aria-pressed={shown}>Log</button>
      <button type="button" className="bs-mini" onClick={() => setSpeed(s => (s === 1 ? 2 : 1))} aria-label={`Battle speed ${speed}x`}>{speed}×</button></header>
    <section className={`bs-field foe ${anim?.side === 1 ? `anim-${anim.kind}` : ''} ${disp.fainted[1][disp.active[1]] ? 'down' : ''}`} aria-label="Opponent">
      <div className="bs-plate foe" data-testid="foe-plate"><div className="bs-plate-top"><b>{theirs.f.nick}</b><span>Lv {theirs.f.level}</span><AffChip a={foeSp.aff}/></div><Bar value={theirs.hp} max={theirs.f.max.hp} kind="hp" label="Opponent health"/>
        <div className="bs-plate-sub"><span>{Math.max(0, theirs.hp)}/{theirs.f.max.hp}</span><span className="bs-sts">{disp.st[1].map(s => <i key={s} title={`${STATUS_LABEL[s].name}: ${STATUS_LABEL[s].text}`}>{STATUS_LABEL[s].glyph}</i>)}{disp.ward[1] && <i title="Ward">🛡</i>}</span></div>
        {st.sides[1].fighters.length > 1 && <div className="bs-pips" aria-label="Opponent team">{reserve(1).map(r => <i key={r.i} className={r.down ? 'down' : r.active ? 'on' : ''}/>)}</div>}</div>
      <div className="bs-stage"><div className="bs-shadow"/><CreatureImg id={foe.species} facing="left" className="bs-fighter foe" scale/>{pops.filter(p => p.side === 1).map(p => <span key={p.id} className={`bs-pop ${p.kind}`}>{p.text}</span>)}</div>
    </section>
    <section className={`bs-field me ${anim?.side === 0 ? `anim-${anim.kind}` : ''} ${disp.fainted[0][disp.active[0]] ? 'down' : ''}`} aria-label="Your creature">
      <div className="bs-stage"><div className="bs-shadow"/><CreatureImg id={me.species} facing="right" className="bs-fighter me" scale/>{pops.filter(p => p.side === 0).map(p => <span key={p.id} className={`bs-pop ${p.kind}`}>{p.text}</span>)}</div>
      <div className="bs-plate me" data-testid="me-plate"><div className="bs-plate-top"><b>{mine.f.nick}</b><span>Lv {mine.f.level}</span><AffChip a={mySp.aff}/></div><Bar value={mine.hp} max={mine.f.max.hp} kind="hp" label="Your health"/>
        <div className="bs-plate-sub"><span>{Math.max(0, mine.hp)}/{mine.f.max.hp}</span><span className="bs-sts">{disp.st[0].map(s => <i key={s} title={`${STATUS_LABEL[s].name}: ${STATUS_LABEL[s].text}`}>{STATUS_LABEL[s].glyph}</i>)}{disp.ward[0] && <i title="Ward">🛡</i>}</span></div>
        <div className="bs-energy"><AffIcon a="storm" size={13} title="Energy"/><Bar value={disp.energy[0]} max={100} kind="energy" label="Energy"/><b>{disp.energy[0]}</b></div>
        <div className="bs-pips" aria-label="Your team">{reserve(0).map(r => <i key={r.i} className={r.down ? 'down' : r.active ? 'on' : ''}/>)}</div></div>
    </section>
    <div className="bs-narr" role="status" aria-live="polite" data-testid="bs-line">{line}</div>
    {shown && <aside className="bs-log" aria-label="Battle log">{log.slice(-12).map((l, i) => <p key={i}>{l}</p>)}</aside>}
    <footer className="bs-dock" aria-label="Commands">
      <div className="bs-moves">{moveCards.map(({ slot, fc, use }) => { const m = fc.move; return <button key={slot} type="button" className={`bs-move ${fc.mul}`} data-aff={m.aff} disabled={busy || st.phase !== 'choose' || !use.ok} data-testid={`move-${slot}`} onClick={() => commit({ t: 'move', slot })} title={use.ok ? m.text : use.why}>
        <span className="bs-move-h"><AffIcon a={m.aff} size={16}/><b>{m.name}</b>{m.signature && <em>SIG</em>}</span>
        <span className="bs-move-s">{m.cat === 'status' ? <span>{m.text.split('.')[0]}</span> : <><span>{fc.min === fc.max ? fc.min : `${fc.min}–${fc.max}`} dmg{fc.hits > 1 ? ` ×${fc.hits}` : ''}</span><span>{m.acc}%</span></>}<span className="cost">⚡{m.cost}</span></span>
        <span className="bs-move-d">{m.text}</span>
        {st.rules && m.cat !== 'status' && <span className={`bs-tag ${fc.mul}`}>{fc.mul === 'advantage' ? 'STRONG' : fc.mul === 'resisted' ? 'WEAK' : ''}</span>}<kbd>{slot + 1}</kbd></button>; })}</div>
      <div className="bs-acts">
        <Btn v="quiet" disabled={busy || st.phase !== 'choose'} onClick={() => commit({ t: 'brace' })} data-testid="act-brace">Brace <small>+25⚡</small></Btn>
        <Btn v="quiet" disabled={busy || !canSwitch} onClick={() => setMenu('switch')} data-testid="act-switch">Switch</Btn>
        <Btn v="quiet" disabled={busy || !bagItems.length} onClick={() => setMenu('bag')} data-testid="act-bag">Bag</Btn>
        {st.rules.wild && canBind && <Btn v="primary" disabled={busy || !seals.length || st.rules.storageFull} why={st.rules.storageFull ? 'Your team and storage are full.' : !seals.length ? 'No Bind Seals left.' : undefined} onClick={() => setMenu('bind')} data-testid="act-bind">Bind</Btn>}
        {st.rules.wild && st.rules.canFlee && <Btn v="quiet" disabled={busy} onClick={() => commit({ t: 'flee' })} data-testid="act-flee">Flee <small>{Math.round(fleeChance(st) * 100)}%</small></Btn>}
      </div>
    </footer>
    {menu === 'switch' && <Modal title={st.phase === 'replace' ? 'Choose your next creature' : 'Switch creature'} onClose={st.phase === 'replace' ? undefined : () => setMenu(null)} actions={st.phase === 'replace' ? undefined : <Btn onClick={() => setMenu(null)}>Cancel</Btn>}>
      <ul className="bs-pick">{st.sides[0].fighters.map((f, i) => { const down = f.fainted || disp.fainted[0][i], cur = i === st.sides[0].active && st.phase !== 'replace'; return <li key={f.uid}><button type="button" disabled={down || cur} data-pad-default={!down && !cur ? true : undefined} onClick={() => (st.phase === 'replace' ? replace(i) : commit({ t: 'switch', to: i }))} data-testid={`pick-${i}`}><CreatureImg id={f.species} className="mini"/><span><b>{f.nick}</b><small>Lv {f.level} · <AffChip a={SPECIES_BY_ID[f.species].aff}/></small><Bar value={disp.hp[0][i] ?? f.hp} max={f.max.hp} kind="hp"/></span><em>{down ? 'Fainted' : cur ? 'In battle' : `${disp.hp[0][i] ?? f.hp}/${f.max.hp}`}</em></button></li>; })}</ul></Modal>}
    {menu === 'bag' && <Modal title={bagItem ? `Use ${ITEM[bagItem].name} on…` : 'Bag'} onClose={() => { setMenu(null); setBagItem(null); }} actions={<Btn onClick={() => { if (bagItem) setBagItem(null); else setMenu(null); }}>{bagItem ? 'Back' : 'Close'}</Btn>}>
      {!bagItem ? <ul className="bs-pick">{bagItems.map(([k, n]) => <li key={k}><button type="button" onClick={() => setBagItem(k)} data-pad-default={true} data-testid={`bag-${k}`}><span><b>{ITEM[k].name}</b><small>{ITEM[k].text}</small></span><em>×{n}</em></button></li>)}</ul>
        : <ul className="bs-pick">{legal.filter(c => c.t === 'item' && c.item === bagItem).map(c => { const i = (c as Extract<Command, { t: 'item' }>).target, f = st.sides[0].fighters[i]; return <li key={i}><button type="button" onClick={() => commit({ t: 'item', item: bagItem, target: i })} data-testid={`bag-target-${i}`}><CreatureImg id={f.species} className="mini"/><span><b>{f.nick}</b><Bar value={disp.hp[0][i] ?? f.hp} max={f.max.hp} kind="hp"/></span><em>{f.fainted ? 'Fainted' : `${f.hp}/${f.max.hp}`}</em></button></li>; })}</ul>}
    </Modal>}
    {menu === 'bind' && <Modal title="Resonance Binding" onClose={() => setMenu(null)} actions={<Btn onClick={() => setMenu(null)}>Cancel</Btn>}>
      <p className="bs-note">The lower its health and the weaker its state, the easier it resonates. Rare creatures resist.</p>
      <ul className="bs-pick">{seals.flatMap(([k, n]) => (k === 'seal_aff' ? (['flame', 'verdant', 'stone', 'storm', 'tide', 'umbral'] as const) : [undefined]).map(a => ({ k, n, a }))).map(({ k, n, a }) => { const p = bindChance(foe, st.rules.rarity, k, a); return <li key={`${k}${a ?? ''}`}><button type="button" onClick={() => commit({ t: 'bind', seal: k, aff: a })} data-pad-default={true} data-testid={`seal-${k}${a ? '-' + a : ''}`}><span><b>{ITEM[k].name}{a ? ` · ${a}` : ''}</b><small>{ITEM[k].text}</small></span><em className="chance">{Math.round(p * 100)}%</em><em>×{n}</em></button></li>; })}</ul>
    </Modal>}
  </main>;
}
