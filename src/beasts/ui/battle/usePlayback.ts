import { type Disp, snap, STATUS_PHRASE } from '../battleDisplay';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { activeOf, replaceFainted, resolveTurn, type Command, type Ev, type BattleState } from '../../core/battle';
import { chooseCommand, chooseReplacement } from '../../core/ai';
import { MOVE } from '../../content/moves';
import { ITEM } from '../../content/items';
import { SPECIES_BY_ID } from '../../content/species';
import { TEAM_MAX, type Options } from '../../core/progress';
import { hash32 } from '../../core/rng';
import { STATUS_LABEL } from '../kit';
import { SIGNATURE_FX } from '../sigFx';
import { sfx } from '../../presentation/audio';
import { SELF_SIGS, GROUND_SIGS, type BattleNet } from './shared';
import type { BattleStage } from './useBattleStage';
import { chronicle } from './chronicle';
/** Plays what the rules decided, one event after the other, and hands the turn back. */
export function usePlayback({
  stage,
  options,
  onDone,
  net,
  seed,
  onItemsChange,
}: {
  stage: BattleStage;
  options: Options;
  onDone: (final: BattleState) => void;
  net: BattleNet | undefined;
  seed: number;
  onItemsChange: ((items: Record<string, number>) => void) | undefined;
}) {
  const {
    setDisp,
    alive,
    lastUse,
    cutIn,
    nameOf,
    say,
    setAnim,
    spot,
    unit,
    addFx,
    fam,
    delay,
    pop,
    kick,
    ace,
    setBound,
    doneRef,
    setSt,
    setMenu,
    setBusy,
    st,
    busy,
    setBagItem,
    menu,
    anim,
    setAnimRaw,
    disp,
    note,
    setLog,
  } = stage;
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt on every render through delay, so it always sees the current fighters
  const play = useCallback(
    async (before: BattleState, after: BattleState, evs: Ev[]) => {
      let d = snap(before);
      const upd = (fn: (x: Disp) => void) => {
        d = JSON.parse(JSON.stringify(d)) as Disp;
        fn(d);
        setDisp(d);
      };
      let itemTarget = 0;
      for (const e of evs) {
        if (!alive.current) return;
        const { active, turn } = d,
          target = itemTarget;
        setLog(rows => chronicle(rows, e, after, active, turn, target).slice(-120));
        switch (e.k) {
          case 'turn':
            upd(x => {
              x.turn = e.n;
            });
            break;
          case 'use': {
            const mv = MOVE[e.move];
            if (e.side === 1) note(after.sides[1].fighters[d.active[1]].uid, e.move);
            lastUse.current = { aff: mv.aff, cat: mv.cat, sig: !!mv.signature, side: e.side, move: e.move };
            if (mv.signature)
              await cutIn(
                e.side,
                before.sides[e.side].fighters[d.active[e.side]].species,
                mv.name,
                nameOf(after, e.side, d.active[e.side]),
              );
            if (!alive.current) return;
            say(`${nameOf(after, e.side, d.active[e.side])} used ${mv.name}!`);
            setAnim({ side: e.side, kind: mv.cat === 'status' ? 'cast' : 'attack' });
            const own = mv.signature && !options.reducedMotion && SIGNATURE_FX.includes(e.move);
            if (own) {
              const a = spot(e.side),
                b = SELF_SIGS.has(e.move) ? a : spot(e.side === 0 ? 1 : 0),
                u = unit / 780;
              addFx(
                { kind: 'sig', move: e.move, ground: GROUND_SIGS.has(e.move), aff: mv.aff, u, x: a.x, y: a.y, x2: b.x, y2: b.y },
                ((mv.hits ?? 1) > 1 ? 2900 : 2100) * u,
              );
            } else {
              if (mv.signature && mv.aff !== 'neutral' && !options.reducedMotion)
                addFx({ kind: 'gather', aff: mv.aff, ...spot(e.side) }, 900);
              if (mv.cat === 'status') {
                const atFoe = mv.effects.some(x => (x.k === 'inflict' && x.to === 'foe') || (x.k === 'energy' && x.to === 'foe'));
                addFx({ kind: 'aura', aff: mv.aff, ...spot(e.side) }, atFoe ? 700 : 1100);
                if (atFoe) fam('hex', mv.aff, e.side, e.side === 0 ? 1 : 0, 1500);
              } else if (mv.cat === 'phys') fam('rush', mv.aff, e.side, e.side === 0 ? 1 : 0, 900);
              else if (mv.cat === 'spirit') {
                const a = spot(e.side),
                  b = spot(e.side === 0 ? 1 : 0);
                addFx({ kind: 'proj', aff: mv.aff, x: a.x, y: a.y, x2: b.x, y2: b.y }, 900);
              }
            }
            sfx(MOVE[e.move].cat === 'status' ? 'cast' : 'strike');
            await delay(own ? 1.05 : 0.9);
            break;
          }
          case 'charge':
            if (e.side === 1) note(after.sides[1].fighters[d.active[1]].uid, e.move);
            say(`${nameOf(after, e.side, d.active[e.side])} gathers power…`);
            setAnim({ side: e.side, kind: 'cast' });
            if (!options.reducedMotion) addFx({ kind: 'gather', aff: lastUse.current?.aff ?? 'neutral', ...spot(e.side) }, 1000);
            await delay();
            break;
          case 'miss':
            fam('whiff', MOVE[e.move]?.aff ?? 'neutral', e.side, e.side === 0 ? 1 : 0, 900);
            say('It missed!');
            pop(e.side === 0 ? 1 : 0, 'Miss', 'info');
            await delay(0.8);
            break;
          case 'hit': {
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            setAnim({ side: e.side, kind: 'hurt' });
            sfx(e.crit || e.mul === 'advantage' ? 'crit' : e.mul === 'resisted' ? 'dull' : 'hit');
            {
              const lu = lastUse.current,
                big = e.crit || e.mul === 'advantage';
              if (lu && lu.cat === 'phys') addFx({ kind: 'slash', aff: lu.aff, big, ...spot(e.side) }, 700);
              addFx({ kind: 'impact', aff: lu?.aff ?? 'neutral', big, ...spot(e.side) }, 1000);
              if (lu && lu.aff !== 'neutral' && e.amount > 0 && (big || lu.cat === 'spirit' || lu.sig || e.n === e.of))
                addFx({ kind: 'sign', aff: lu.aff, big: big || lu.sig, ...spot(e.side) }, 1300);
              if (big && !options.reducedMotion) addFx({ kind: 'bloom', aff: lu?.aff ?? 'neutral', ...spot(e.side) }, 600);
              kick(big ? 3 : e.mul === 'resisted' ? 1 : 2);
            }
            if (e.amount || e.absorbed) pop(e.side, e.absorbed && !e.amount ? 'Warded' : `-${e.amount}`, e.crit ? 'crit' : 'dmg');
            const t = [
              e.crit ? 'A critical hit!' : '',
              e.mul === 'advantage' ? 'It’s super effective!' : e.mul === 'resisted' ? 'It’s not very effective…' : '',
              e.of > 1 && e.n === e.of ? `Hit ${e.of} times!` : '',
            ]
              .filter(Boolean)
              .join(' ');
            if (t) say(t);
            await delay(0.85);
            break;
          }
          case 'status':
            upd(x => {
              const l = x.st[e.side];
              if (e.on && !l.includes(e.status)) l.push(e.status);
              if (!e.on) x.st[e.side] = l.filter(s => s !== e.status);
            });
            if (e.on) {
              fam('mark', lastUse.current?.aff ?? 'neutral', e.side, e.side, 1500, e.status);
              say(`${nameOf(after, e.side, d.active[e.side])} ${STATUS_PHRASE[e.status]}.`);
              pop(e.side, STATUS_LABEL[e.status].name, 'info');
              await delay(0.7);
            }
            break;
          case 'tick':
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            pop(e.side, e.status === 'mend' ? `+${e.amount}` : `-${e.amount}`, e.status === 'mend' ? 'heal' : 'dmg');
            await delay(0.6);
            break;
          case 'heal':
            {
              const lu = lastUse.current;
              if (lu?.move && lu.side === e.side && MOVE[lu.move]?.effects.some(x => x.k === 'drain'))
                fam('drain', lu.aff, e.side === 0 ? 1 : 0, e.side, 1300);
            }
            addFx({ kind: 'heal', aff: 'verdant', ...spot(e.side) }, 1200);
            upd(x => {
              const i = e.side === 0 ? itemTarget : x.active[e.side];
              x.hp[e.side][i] = e.hp;
              if (x.fainted[e.side][i] && e.hp > 0) x.fainted[e.side][i] = false;
            });
            pop(e.side, `+${e.amount}`, 'heal');
            sfx('heal');
            await delay(0.7);
            break;
          case 'item':
            itemTarget = e.target;
            lastUse.current = null;
            say(`${before.sides[e.side].name} used ${ITEM[e.item].name}.`);
            await delay(0.7);
            break;
          case 'energy':
            {
              const lu = lastUse.current,
                ef = lu?.move ? MOVE[lu.move]?.effects.find(x => x.k === 'energy') : undefined;
              if (ef && ef.k === 'energy' && e.delta > 0 && ef.to === 'self' && lu!.side === e.side)
                fam('surge', lu!.aff, e.side, e.side, 1200);
              else if (ef && ef.k === 'energy' && e.delta < 0 && ef.to === 'foe' && lu!.side !== e.side)
                fam('sap', lu!.aff, e.side, lu!.side!, 1200);
            }
            upd(x => {
              x.energy[e.side] = e.energy;
            });
            break;
          case 'ward':
            fam('ward', lastUse.current?.aff ?? 'neutral', e.side, e.side, 1700);
            upd(x => {
              x.ward[e.side] = true;
            });
            say(`${nameOf(after, e.side, d.active[e.side])} raises a ward.`);
            await delay(0.6);
            break;
          case 'guard':
            fam('guard', lastUse.current?.aff ?? 'stone', e.side, e.side === 0 ? 1 : 0, 1300);
            say(`${nameOf(after, e.side, d.active[e.side])} braces against the next blow.`);
            await delay(0.5);
            break;
          case 'brace':
            fam('surge', 'neutral', e.side, e.side, 1200);
            say(`${nameOf(after, e.side, d.active[e.side])} braces and catches its breath.`);
            await delay(0.7);
            break;
          case 'hold': {
            const nick = nameOf(after, e.side, d.active[e.side]);
            await delay(0.55);
            sfx('hold');
            fam('surge', SPECIES_BY_ID[after.sides[e.side].fighters[d.active[e.side]].species].aff, e.side, e.side, 1300);
            pop(e.side, 'Holds on', 'heal');
            say(`${nick} holds on for you!`);
            await delay(1.3);
            break;
          }
          case 'delay':
            say('The strike is still to come…');
            await delay(0.6);
            break;
          case 'daze':
            say(`${nameOf(after, e.side, d.active[e.side])} is dazed and slow to act.`);
            pop(e.side, 'Dazed', 'info');
            await delay(0.6);
            break;
          case 'immune':
            say('It shrugs off the daze.');
            await delay(0.5);
            break;
          case 'silenced':
            say('Its signature technique is silenced!');
            await delay(0.7);
            break;
          case 'recoil':
            fam('recoil', lastUse.current?.aff ?? 'neutral', e.side, e.side, 700);
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            pop(e.side, `-${e.amount}`, 'dmg');
            say('It was hurt by the recoil!');
            await delay(0.6);
            break;
          case 'faint':
            kick(2);
            upd(x => {
              x.fainted[e.side][e.idx] = true;
              x.hp[e.side][e.idx] = 0;
            });
            setAnim({ side: e.side, kind: 'faint' });
            say(`${nameOf(after, e.side, e.idx)} fainted!`);
            sfx('faint');
            await delay(1.2);
            break;
          case 'switch':
            upd(x => {
              x.active[e.side] = e.to;
            });
            say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.to].nick}.`);
            sfx('switch');
            await delay(0.8);
            break;
          case 'send':
            upd(x => {
              x.active[e.side] = e.idx;
            });
            say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.idx].nick}.`);
            sfx('switch');
            if (e.side === 1 && after.sides[1].fighters[e.idx].species === ace)
              await cutIn(1, ace!, SPECIES_BY_ID[ace!].name, 'The guardian enters');
            await delay(0.8);
            break;
          case 'bind': {
            const seal = ITEM[e.seal].name,
              at = spot(1),
              fa = SPECIES_BY_ID[activeOf(before, 1).species].aff,
              nick = activeOf(before, 1).nick,
              dest = before.sides[0].fighters.length < TEAM_MAX ? 'joins your team' : 'is sent to your storage';
            if (options.reducedMotion) {
              addFx({ kind: 'seal', aff: 'neutral', ok: e.ok, ...at }, 1500);
              say(e.ok ? `Bound! ${nick} ${dest}.` : `The ${seal} shatters. It broke free!`);
              sfx(e.ok ? 'bind' : 'miss');
              if (e.ok) setBound('taken');
              await delay(1.4);
              break;
            }
            // the ceremony: the seal arcs over, rings close, the creature strains against them (three times when it holds, fewer when it will not), then light or shards
            const from = spot(0);
            say(`You raise the ${seal}…`);
            addFx({ kind: 'throw', aff: 'neutral', x: from.x, y: from.y, x2: at.x, y2: at.y }, 800);
            sfx('cast');
            await delay(0.75);
            setBound('held');
            addFx({ kind: 'bindhold', aff: fa, ...at }, 4200);
            say(`The ${seal} resonates…`);
            const beats = e.ok ? 3 : e.p >= 0.45 ? 2 : 1;
            for (let i = 0; i < beats; i++) {
              await delay(0.7);
              setAnim({ side: 1, kind: 'hurt' });
              sfx('ui');
              kick(1);
            }
            await delay(0.7);
            if (e.ok) {
              setBound('taken');
              addFx({ kind: 'seal', aff: fa, ok: true, ...at }, 1500);
              addFx({ kind: 'bloom', aff: fa, ...at }, 900);
              say(`Bound! ${nick} answers the ${seal} and ${dest}.`);
              sfx('bind');
              await delay(1.6);
            } else {
              setBound(null);
              addFx({ kind: 'shatter', aff: fa, ...at }, 1000);
              setAnim({ side: 1, kind: 'attack' });
              say(`The ${seal} shatters. It broke free!`);
              sfx('miss');
              kick(2);
              await delay(1.1);
            }
            break;
          }
          case 'flee':
            say(e.ok ? 'You got away safely.' : 'You couldn’t get away!');
            await delay(0.8);
            break;
          case 'end':
            break;
        }
      }
      setAnim(null);
      setDisp(snap(after));
    },
    [say, delay],
  );

  const finish = useCallback(
    (s: BattleState) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setTimeout(() => alive.current && onDone(s), 400);
    },
    [onDone, doneRef, alive],
  );
  const settle = useCallback(
    async (s: BattleState) => {
      // after a turn: auto-replace for the opponent, ask the player when needed, finish if over
      let cur = s;
      if (cur.phase === 'replace' && cur.need[1]) {
        const idx = chooseReplacement(cur, 1);
        const r = replaceFainted(cur, 1, idx);
        const b = cur;
        cur = r.state;
        setSt(cur);
        await play(b, cur, r.events);
      }
      if (cur.phase === 'over') {
        finish(cur);
        return;
      }
      if (cur.phase === 'replace' && cur.need[0]) {
        setMenu('switch');
        setBusy(false);
        return;
      }
      setBusy(false);
    },
    [play, finish, setMenu, setSt, setBusy],
  );

  const stRef = useRef(st);
  stRef.current = st;
  const playRef = useRef(play);
  playRef.current = play;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!net) return;
    let live = true;
    (async () => {
      while (live) {
        const u = await net.next();
        if (!live) return;
        const before = stRef.current;
        stRef.current = u.state;
        setSt(u.state);
        setBusy(true);
        setMenu(null);
        await playRef.current(before, u.state, u.events);
        if (!live) return;
        if (u.state.phase === 'over') {
          finishRef.current(u.state);
          continue;
        }
        if (u.state.phase === 'replace' && u.state.need[0]) {
          setMenu('switch');
          setBusy(false);
        } else setBusy(u.state.phase === 'replace');
      }
    })();
    return () => {
      live = false;
    };
  }, [net, setMenu, setBusy, setSt]);
  const commit = useCallback(
    async (cmd: Command) => {
      if (net) {
        if (busy || st.phase !== 'choose') return;
        setBusy(true);
        setMenu(null);
        setBagItem(null);
        net.sendCmd(st.turn, cmd);
        return;
      }
      if (busy || st.phase !== 'choose') return;
      setBusy(true);
      setMenu(null);
      setBagItem(null);
      const foeCmd = chooseCommand(st, 1, hash32(seed, st.turn, st.rng));
      const r = resolveTurn(st, [cmd, foeCmd]);
      const before = st;
      setSt(r.state);
      onItemsChange?.(r.state.sides[0].items);
      await play(before, r.state, r.events);
      await settle(r.state);
    },
    [busy, st, seed, play, settle, onItemsChange, net, setMenu, setSt, setBusy, setBagItem],
  );
  const replace = useCallback(
    async (idx: number) => {
      if (st.phase !== 'replace' || !st.need[0]) return;
      setBusy(true);
      setMenu(null);
      if (net) {
        net.sendReplace(st.turn, idx);
        return;
      }
      const r = replaceFainted(st, 0, idx);
      const b = st;
      setSt(r.state);
      await play(b, r.state, r.events);
      await settle(r.state);
    },
    [st, play, settle, net, setSt, setMenu, setBusy],
  );
  useEffect(() => {
    if (st.phase === 'replace' && st.need[0] && !busy && menu !== 'switch') setMenu('switch');
  }, [st, busy, menu, setMenu]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: setAnim only wraps setters
  useEffect(() => {
    if (!anim) return;
    const t = setTimeout(() => setAnim(null), 600);
    return () => clearTimeout(t);
  }, [anim]);
  // a beat belongs to the creature it was played on: a replacement never inherits the previous fighter's faint or recoil
  useLayoutEffect(() => {
    setAnimRaw(null);
  }, [disp.active[0], disp.active[1], setAnimRaw]);
  return { commit, replace };
}
export type Playback = ReturnType<typeof usePlayback>;
