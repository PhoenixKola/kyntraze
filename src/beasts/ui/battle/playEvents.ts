import { BOSS } from '../../content/bosses';
import { COMBO } from '../../content/combos';
import { ITEM } from '../../content/items';
import { MOVE } from '../../content/moves';
import { PERK } from '../../content/perks';
import { SPECIES_BY_ID } from '../../content/species';
import type { BattleState, Ev } from '../../core/battle';
import { TEAM_MAX, type Options } from '../../core/progress';
import { sfx } from '../../presentation/audio';
import { type Disp, snap, STATUS_PHRASE, type UnitDisp } from '../battleDisplay';
import { AFF_NAME, STATUS_LABEL } from '../kit';
import { SIGNATURE_FX } from '../sigFx';
import { chronicle } from './chronicle';
import { GROUND_SIGS, SELF_SIGS } from './shared';
import type { BattleStage, Who } from './useBattleStage';

/** Plays what the rules decided, one event after the other. It keeps its own picture of the battle, so a turn can stop at a press and go on afterwards. */
export function eventPlayer(stage: BattleStage, options: Options, before: BattleState) {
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
    note,
    setLog,
    announce,
  } = stage;
  let d = snap(before),
    /** fighters struck by the technique under way */ aimedAt: Who[] = [],
    beatNext = false;
  const upd = (fn: (x: Disp) => void) => {
    d = structuredClone(d);
    fn(d);
    setDisp(d);
  };
  const one = ({ side, i }: Who, fn: (u: UnitDisp) => void) => upd(x => fn(x.u[side][i]));
  const name = (w: Who) => nameOf(before, w.side, w.i),
    fighter = (w: Who) => before.sides[w.side].fighters[w.i],
    speciesAff = (w: Who) => d.u[w.side][w.i].aff,
    facing = (w: Who): Who => {
      const s = w.side === 0 ? 1 : 0;
      return { side: s, i: d.active[s].find(n => !d.u[s][n].fainted) ?? d.active[s][0] };
    };

  const step = async (e: Ev) => {
    const active = d.active,
      turn = d.turn;
    setLog(rows => chronicle(rows, e, before, active, turn).slice(-160));
    const me: Who = 'i' in e ? { side: e.side, i: e.i } : { side: 0, i: 0 },
      lu = lastUse.current;
    switch (e.k) {
      case 'turn':
        upd(x => {
          x.turn = e.n;
        });
        break;
      case 'use': {
        const mv = MOVE[e.move],
          targets = e.to.map(i => ({ side: e.toSide, i }));
        aimedAt = targets;
        const main = targets[0] ?? facing(me);
        if (e.side === 1) note(fighter(me).uid, e.move);
        one(me, u => {
          u.charging = null;
        });
        lastUse.current = { aff: mv.aff, cat: mv.cat, sig: !!mv.signature || !!mv.great, side: e.side, i: e.i, move: e.move };
        if (mv.signature || mv.great) await cutIn(e.side, fighter(me).species, mv.name, name(me));
        if (!alive.current) return;
        say(
          e.toSide === e.side && main.i !== e.i
            ? `${name(me)} used ${mv.name} on ${name(main)}!`
            : targets.length > 1
              ? `${name(me)} used ${mv.name} on both!`
              : `${name(me)} used ${mv.name}!`,
        );
        setAnim({ ...me, kind: mv.cat === 'status' ? 'cast' : 'attack' });
        const own = mv.signature && !options.reducedMotion && SIGNATURE_FX.includes(e.move);
        if (own) {
          const a = spot(me),
            b = SELF_SIGS.has(e.move) ? a : spot(main),
            u = unit / 780;
          addFx(
            { kind: 'sig', move: e.move, ground: GROUND_SIGS.has(e.move), aff: mv.aff, u, x: a.x, y: a.y, x2: b.x, y2: b.y },
            ((mv.hits ?? 1) > 1 ? 2900 : 2100) * u,
          );
        } else {
          if ((mv.signature || mv.great) && mv.aff !== 'neutral' && !options.reducedMotion)
            addFx({ kind: 'gather', aff: mv.aff, ...spot(me) }, 900);
          if (mv.cat === 'status') {
            const atFoe = e.toSide !== e.side;
            addFx({ kind: 'aura', aff: mv.aff, ...spot(atFoe ? me : main) }, atFoe ? 700 : 1100);
            if (atFoe) for (const t of targets) fam('hex', mv.aff, me, t, 1500);
          } else
            for (const t of targets)
              if (mv.cat === 'phys') fam('rush', mv.aff, me, t, 900);
              else {
                const a = spot(me),
                  b = spot(t);
                addFx({ kind: 'proj', aff: mv.aff, x: a.x, y: a.y, x2: b.x, y2: b.y }, 900);
              }
        }
        sfx(mv.cat === 'status' ? 'cast' : 'strike');
        await delay(own ? 1.05 : beatNext ? 0.3 : 0.85);
        break;
      }
      case 'charge':
        if (e.side === 1) note(fighter(me).uid, e.move);
        one(me, u => {
          u.charging = e.move;
        });
        say(MOVE[e.move].great ? `${name(me)} gathers for ${MOVE[e.move].name}!` : `${name(me)} gathers power…`);
        setAnim({ ...me, kind: 'cast' });
        if (!options.reducedMotion) addFx({ kind: 'gather', aff: MOVE[e.move].aff, ...spot(me) }, 1000);
        sfx('cast');
        await delay(MOVE[e.move].great ? 1.5 : 1);
        break;
      case 'timed':
        if (e.kind === 'guard' && e.grade) {
          pop(e.side, e.i, e.grade === 3 ? 'Dodged' : e.grade === 2 ? 'Perfect block' : 'Blocked', 'good');
          if (e.grade < 3) fam('guard', 'neutral', me, facing(me), 900);
        } else if (e.kind === 'strike' && e.grade) pop(e.side, e.i, e.grade === 2 ? 'Perfect' : 'Good', 'good');
        break;
      case 'miss': {
        const t: Who = { side: e.side === 0 ? 1 : 0, i: e.at };
        fam('whiff', MOVE[e.move]?.aff ?? 'neutral', me, t, 900);
        say('It missed!');
        pop(t.side, t.i, 'Miss', 'info');
        await delay(0.7);
        break;
      }
      case 'combo': {
        const c = COMBO[e.combo],
          [a, b] = c.pair;
        announce(c.name, c.id === 'follow' ? 'Both partners struck as one.' : c.text);
        if (!options.reducedMotion)
          addFx({ kind: 'combo', aff: c.id === 'follow' ? 'neutral' : a, aff2: c.id === 'follow' ? 'neutral' : b, ...spot(me) }, 1300);
        sfx('combo');
        await delay(0.35);
        break;
      }
      case 'joint': {
        const c = COMBO[e.combo],
          t: Who = { side: e.side === 0 ? 1 : 0, i: e.to[0] },
          mate: Who | null = e.with === null ? null : { side: e.side, i: e.with },
          affs = [speciesAff(me), mate ? speciesAff(mate) : speciesAff(me)];
        lastUse.current = { aff: affs[0], cat: 'spirit', sig: true, side: e.side, i: e.i, move: 'joint' };
        aimedAt = e.to.map(i => ({ side: t.side, i }));
        sfx('joint');
        await cutIn(e.side, fighter(me).species, `${c.name}!`, mate ? `${name(me)} and ${name(mate)}` : name(me));
        announce(c.name, mate ? 'A joint attack of both partners' : 'Full resonance', true);
        say(mate ? `${name(me)} and ${name(mate)} strike as one!` : `${name(me)} strikes with full resonance!`);
        setAnim({ ...me, kind: 'cast' });
        if (!options.reducedMotion)
          for (const [k, w] of [me, ...(mate ? [mate] : [])].entries()) {
            const a = spot(w),
              b = spot(t);
            addFx({ kind: 'gather', aff: affs[k], ...a }, 800);
            addFx({ kind: 'beam', aff: affs[k], aff2: affs[1 - k], x: a.x, y: a.y, x2: b.x, y2: b.y }, 1500);
          }
        await delay(beatNext ? 0.5 : 1);
        break;
      }
      case 'hit': {
        const mv = MOVE[e.move],
          aff = lu?.move === e.move ? lu.aff : (mv?.aff ?? 'neutral'),
          big = e.crit || e.mul === 'advantage';
        one(me, u => {
          u.hp = e.hp;
          if (e.absorbed && !e.amount) u.ward = true;
        });
        setAnim({ ...me, kind: 'hurt' });
        sfx(big ? 'crit' : e.mul === 'resisted' ? 'dull' : 'hit');
        if (mv?.cat === 'phys') addFx({ kind: 'slash', aff, big, ...spot(me) }, 700);
        addFx({ kind: 'impact', aff, big, ...spot(me) }, 1000);
        if (aff !== 'neutral' && e.amount > 0 && (big || mv?.cat === 'spirit' || lu?.sig || e.n === e.of))
          addFx({ kind: 'sign', aff, big: big || lu?.sig, ...spot(me) }, 1300);
        if (big && !options.reducedMotion) addFx({ kind: 'bloom', aff, ...spot(me) }, 600);
        kick(big ? 3 : e.mul === 'resisted' ? 1 : 2);
        if (e.amount || e.absorbed) pop(e.side, e.i, e.absorbed && !e.amount ? 'Warded' : `-${e.amount}`, e.crit ? 'crit' : 'dmg');
        const t = [
          e.crit ? 'A critical hit!' : '',
          e.mul === 'advantage' ? 'It’s super effective!' : e.mul === 'resisted' ? 'It’s not very effective…' : '',
          e.of > 1 && e.n === e.of ? `Hit ${e.of} times!` : '',
        ]
          .filter(Boolean)
          .join(' ');
        if (t) say(t);
        const more = aimedAt.length > 1 && aimedAt[0].i === e.i && e.n === e.of;
        await delay(e.n < e.of ? 0.42 : more ? 0.3 : 0.8);
        break;
      }
      case 'poise':
        one(me, u => {
          u.poise = e.poise;
          u.poiseMax = e.max;
        });
        break;
      case 'break':
        one(me, u => {
          u.broken = true;
          u.poise = 0;
          u.ward = false;
          u.charging = null;
          u.cover = false;
        });
        if (!options.reducedMotion) addFx({ kind: 'crack', aff: speciesAff(me), ...spot(me) }, 1300);
        setAnim({ ...me, kind: 'hurt' });
        pop(e.side, e.i, 'Broken', 'crit');
        say(e.lost ? `${name(me)}’s stance breaks! It loses its turn.` : `${name(me)}’s stance breaks! It will miss its next turn.`);
        sfx('break');
        kick(3);
        await delay(1.15);
        break;
      case 'mended':
        one(me, u => {
          u.broken = false;
          u.poise = e.poise;
          u.poiseMax = e.max;
        });
        break;
      case 'stunned':
        say(`${name(me)} is still reeling.`);
        pop(e.side, e.i, 'Reeling', 'info');
        await delay(0.7);
        break;
      case 'cover':
        one(me, u => {
          u.cover = true;
        });
        fam('guard', speciesAff(me), me, facing(me), 1300);
        say(`${name(me)} steps in front of its partner.`);
        await delay(0.7);
        break;
      case 'shield':
        pop(e.side, e.i, 'Protects', 'good');
        fam('guard', speciesAff(me), me, facing(me), 900);
        await delay(0.35);
        break;
      case 'counter':
        pop(e.side, e.i, 'Well switched', 'good');
        say(`${name(me)} came in at the right moment!`);
        sfx('perfect');
        await delay(0.7);
        break;
      case 'res':
        if (e.value >= 100 && d.res[e.side] < 100) sfx('ready');
        upd(x => {
          x.res[e.side] = e.value;
        });
        break;
      case 'perk': {
        const p = PERK[e.perk];
        if (p) pop(e.side, e.i, p.name, 'info');
        await delay(0.35);
        break;
      }
      case 'phase': {
        const f = fighter(me),
          ph = BOSS[f.boss?.id ?? '']?.phases[e.phase];
        one(me, u => {
          u.phase = e.phase;
        });
        if (!ph) break;
        sfx('evolve');
        if (!options.reducedMotion) addFx({ kind: 'bloom', aff: speciesAff(me), ...spot(me) }, 900);
        await cutIn(e.side, f.species, ph.name, ph.say);
        announce(ph.name, ph.say, true);
        say(ph.say);
        setAnim({ ...me, kind: 'cast' });
        await delay(1.4);
        break;
      }
      case 'shift':
        one(me, u => {
          u.aff = e.aff;
        });
        if (!options.reducedMotion) addFx({ kind: 'gather', aff: e.aff, ...spot(me) }, 900);
        pop(e.side, e.i, AFF_NAME[e.aff], 'info');
        say(`${name(me)} takes on the colour of ${AFF_NAME[e.aff]}.`);
        await delay(0.9);
        break;
      case 'status':
        one(me, u => {
          u.st = e.on ? [...u.st.filter(s => s !== e.status), e.status] : u.st.filter(s => s !== e.status);
        });
        if (e.on) {
          fam('mark', lu?.aff ?? 'neutral', me, me, 1500, e.status);
          say(`${name(me)} ${STATUS_PHRASE[e.status]}.`);
          pop(e.side, e.i, STATUS_LABEL[e.status].name, 'info');
          await delay(0.6);
        }
        break;
      case 'tick':
        one(me, u => {
          u.hp = e.hp;
        });
        pop(e.side, e.i, e.status === 'mend' ? `+${e.amount}` : `-${e.amount}`, e.status === 'mend' ? 'heal' : 'dmg');
        await delay(0.45);
        break;
      case 'heal':
        if (lu?.move && lu.side === e.side && lu.i === e.i && MOVE[lu.move]?.effects.some(x => x.k === 'drain'))
          fam('drain', lu.aff, aimedAt[0] ?? facing(me), me, 1300);
        addFx({ kind: 'heal', aff: 'verdant', ...spot(me) }, 1200);
        one(me, u => {
          u.hp = e.hp;
          if (u.fainted && e.hp > 0) u.fainted = false;
        });
        pop(e.side, e.i, `+${e.amount}`, 'heal');
        sfx('heal');
        await delay(0.6);
        break;
      case 'item':
        lastUse.current = null;
        say(`${before.sides[e.side].name} used ${ITEM[e.item].name}.`);
        await delay(0.7);
        break;
      case 'energy': {
        const ef = lu?.move ? MOVE[lu.move]?.effects.find(x => x.k === 'energy') : undefined;
        if (ef?.k === 'energy' && e.delta > 0 && ef.to === 'self' && lu!.side === e.side) fam('surge', lu!.aff, me, me, 1200);
        else if (ef?.k === 'energy' && e.delta < 0 && ef.to === 'foe' && lu!.side !== e.side && lu!.i !== undefined)
          fam('sap', lu!.aff, me, { side: lu!.side!, i: lu!.i }, 1200);
        one(me, u => {
          u.energy = e.energy;
        });
        break;
      }
      case 'ward':
        fam('ward', lu?.aff ?? 'neutral', me, me, 1700);
        one(me, u => {
          u.ward = true;
        });
        say(`${name(me)} raises a ward.`);
        await delay(0.5);
        break;
      case 'guard':
        fam('guard', lu?.aff ?? 'stone', me, facing(me), 1300);
        say(`${name(me)} braces against the next blow.`);
        await delay(0.5);
        break;
      case 'brace':
        fam('surge', 'neutral', me, me, 1200);
        say(`${name(me)} braces and catches its breath.`);
        await delay(0.6);
        break;
      case 'hold':
        await delay(0.55);
        sfx('hold');
        fam('surge', speciesAff(me), me, me, 1300);
        pop(e.side, e.i, 'Holds on', 'heal');
        say(`${name(me)} holds on for you!`);
        await delay(1.3);
        break;
      case 'delay':
        say('The strike is still to come…');
        await delay(0.6);
        break;
      case 'daze':
        say(`${name(me)} is dazed and slow to act.`);
        pop(e.side, e.i, 'Dazed', 'info');
        await delay(0.6);
        break;
      case 'immune':
        say(e.status === 'daze' ? 'It shrugs off the daze.' : `${STATUS_LABEL[e.status].name} does not take hold.`);
        pop(e.side, e.i, 'Immune', 'info');
        await delay(0.5);
        break;
      case 'silenced':
        one(me, u => {
          u.charging = null;
        });
        say('Its signature technique is silenced!');
        await delay(0.7);
        break;
      case 'recoil':
        fam('recoil', lu?.aff ?? 'neutral', me, me, 700);
        one(me, u => {
          u.hp = e.hp;
        });
        pop(e.side, e.i, `-${e.amount}`, 'dmg');
        say('It was hurt by the recoil!');
        await delay(0.6);
        break;
      case 'faint':
        kick(2);
        one(me, u => {
          u.fainted = true;
          u.hp = 0;
          u.st = [];
          u.ward = false;
          u.broken = false;
          u.charging = null;
        });
        setAnim({ ...me, kind: 'faint' });
        say(`${name(me)} fainted!`);
        sfx('faint');
        await delay(1.1);
        break;
      case 'switch':
      case 'send': {
        const idx = e.k === 'switch' ? e.to : e.idx,
          f = before.sides[e.side].fighters[idx];
        upd(x => {
          x.active[e.side][e.slot] = idx;
          if (e.k === 'switch')
            Object.assign(x.u[e.side][e.from], {
              st: [],
              ward: false,
              broken: false,
              charging: null,
              cover: false,
              poise: x.u[e.side][e.from].poiseMax,
            });
        });
        say(`${before.sides[e.side].name} sent out ${f.nick}.`);
        sfx('switch');
        if (e.side === 1 && f.species === ace) await cutIn(1, f.species, SPECIES_BY_ID[f.species].name, 'The guardian enters');
        await delay(0.7);
        break;
      }
      case 'bind':
        await bind(e);
        break;
      case 'flee':
        say(e.ok ? 'You got away safely.' : 'You couldn’t get away!');
        await delay(0.8);
        break;
    }
  };
  const bind = async (e: Extract<Ev, { k: 'bind' }>) => {
    const foe: Who = { side: 1, i: e.at },
      seal = ITEM[e.seal].name,
      at = spot(foe),
      f = before.sides[1].fighters[e.at],
      fa = SPECIES_BY_ID[f.species].aff,
      dest = before.sides[0].fighters.length < TEAM_MAX ? 'joins your team' : 'is sent to your storage';
    if (options.reducedMotion) {
      addFx({ kind: 'seal', aff: 'neutral', ok: e.ok, ...at }, 1500);
      say(e.ok ? `Bound! ${f.nick} ${dest}.` : `The ${seal} shatters. It broke free!`);
      sfx(e.ok ? 'bind' : 'miss');
      if (e.ok) setBound({ i: e.at, is: 'taken' });
      await delay(1.4);
      return;
    }
    // the ceremony: the seal arcs over, rings close, the creature strains against them (three times when it holds, fewer when it will not), then light or shards
    const from = spot(facing(foe));
    say(`You raise the ${seal}…`);
    addFx({ kind: 'throw', aff: 'neutral', x: from.x, y: from.y, x2: at.x, y2: at.y }, 800);
    sfx('cast');
    await delay(0.75);
    setBound({ i: e.at, is: 'held' });
    addFx({ kind: 'bindhold', aff: fa, ...at }, 4200);
    say(`The ${seal} resonates…`);
    const beats = e.ok ? 3 : e.p >= 0.45 ? 2 : 1;
    for (let i = 0; i < beats; i++) {
      await delay(0.7);
      setAnim({ ...foe, kind: 'hurt' });
      sfx('ui');
      kick(1);
    }
    await delay(0.7);
    if (e.ok) {
      setBound({ i: e.at, is: 'taken' });
      addFx({ kind: 'seal', aff: fa, ok: true, ...at }, 1500);
      addFx({ kind: 'bloom', aff: fa, ...at }, 900);
      say(`Bound! ${f.nick} answers the ${seal} and ${dest}.`);
      sfx('bind');
      await delay(1.6);
    } else {
      setBound(null);
      addFx({ kind: 'shatter', aff: fa, ...at }, 1000);
      setAnim({ ...foe, kind: 'attack' });
      say(`The ${seal} shatters. It broke free!`);
      sfx('miss');
      kick(2);
      await delay(1.1);
    }
  };
  return {
    async run(evs: Ev[]) {
      for (const [n, e] of evs.entries()) {
        if (!alive.current) return;
        beatNext = evs.slice(n + 1, n + 3).some(x => x.k === 'beat');
        await step(e);
      }
    },
    end(after: BattleState) {
      setAnim(null);
      setDisp(snap(after));
    },
  };
}
