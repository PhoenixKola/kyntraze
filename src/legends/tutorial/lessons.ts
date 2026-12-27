/** The eight academy lessons. Each is a short real duel from an authored position: the player makes the actual moves, the rules refuse what is illegal and say why, and the opponent follows a small script. */
import { CARD } from '../content/cards';
import { championOf, clashes, unitsOf } from '../core/board';
import type { Action, View } from '../core/types';
import { stage } from './fixtures';
import type { Lesson, Quiz, Step } from './runner';

const YOU = 0,
  FOE = 1;
const inHand = (v: View, iid: number) => v.players[YOU].hand.find(c => c.iid === iid)?.card;
const handIid = (v: View, card: string) => v.players[YOU].hand.find(c => c.card === card)!.iid;
const play = (card: string) => (a: Action, v: View) => a.type === 'play' && inHand(v, a.card) === card;
const slotFree = (v: View) =>
  Math.max(
    0,
    v.players[YOU].units.findIndex(u => !u),
  );
const playDemo =
  (card: string, target?: (v: View) => string) =>
  (v: View): Action => {
    const c = CARD[card],
      unit = c.kind === 'unit' || c.kind === 'familiar' || c.kind === 'champion';
    return { type: 'play', side: YOU, card: handIid(v, card), targets: target ? [target(v)] : [], ...(unit ? { slot: slotFree(v) } : {}) };
  };
const unitRef = (v: View, side: 0 | 1, card: string) => `u:${unitsOf(v, side).find(u => u.card === card)!.iid}`;
const pass: Action = { type: 'pass', side: YOU };
const passStep = (id: string, goal: string, say: string, until?: Step['until']): Step => ({
  id,
  title: 'Pass',
  kind: 'do',
  say,
  goal,
  hint: 'Press PASS (or P).',
  accept: a => a.type === 'pass',
  refuse: 'Not now: this step is about passing.',
  demo: () => pass,
  focus: () => ['lg-pass'],
  ...(until ? { until } : {}),
});
const read = (id: string, title: string, say: Step['say']): Step => ({ id, title, kind: 'read', say, goal: 'Read, then press Continue.' });
const askOptions = (right: number, others: number[]): { options: string[]; correct: number } => {
  const all = [right, ...others].sort((a, b) => a - b);
  return { options: all.map(String), correct: all.indexOf(right) };
};

const L1: Lesson = {
  id: 'opening',
  number: 1,
  title: 'Your opening hand',
  blurb: 'Replace what you cannot use yet, and see how energy limits each play.',
  minutes: 2,
  art: 'lesson_1',
  teaches: ['Mulligan', 'Energy grows each round', 'The rules say why a card cannot be played'],
  stage: () =>
    stage({
      phase: 'mulligan',
      you: { hand: ['kai_bulwark', 'kai_lancer', 'n_walker', 'kai_comet'], top: ['n_scribe', 'kai_step'] },
      foe: { hand: ['ren_stalker', 'ren_hammer', 'n_walker', 'ren_break'] },
    }),
  done: 'You can open a duel: keep what you can play soon, and remember that energy is the limit on every turn.',
  steps: [
    {
      id: 'swap',
      title: 'Replace one card',
      kind: 'do',
      say: 'Each duel starts with four cards. You may replace any of them once. Round 1 gives you only 1 energy, so a card that costs 4 will wait in your hand for many turns.',
      goal: 'Select Citadel Bulwark (it costs 4) and press Replace.',
      hint: 'Click the Citadel Bulwark card so it says Replace, then press the button below.',
      accept: (a, v) => a.type === 'mulligan' && a.cards.length === 1 && inHand(v, a.cards[0]) === 'kai_bulwark',
      refuse: 'Replace only Citadel Bulwark: the cheap cards are the ones you can play early.',
      demo: v => ({ type: 'mulligan', side: YOU, cards: [handIid(v, 'kai_bulwark')] }),
      focus: () => ['lg-open-kai_bulwark', 'lg-mulligan-ok'],
    },
    {
      id: 'try',
      title: 'What energy allows',
      kind: 'try',
      card: 'kai_lancer',
      say: 'You hold 1 energy in round 1. Energy grows by 1 each round up to 10, and it refills every round.',
      goal: 'Click Sky Lancer Scout. It costs 2, so the rules will refuse it and tell you why.',
      hint: 'Click the Sky Lancer Scout card in your hand.',
      focus: () => ['lg-hand-kai_lancer'],
    },
    {
      id: 'summon',
      title: 'Play what you can',
      kind: 'do',
      say: 'The card you can afford is Shardwalker, which costs 1. Select it, choose a slot, then confirm.',
      goal: 'Summon Shardwalker.',
      hint: 'Click Shardwalker, then a slot, then SUMMON.',
      accept: play('n_walker'),
      refuse: 'Play Shardwalker: it is the only card you can afford.',
      demo: playDemo('n_walker'),
      focus: () => ['lg-hand-n_walker', 'lg-confirm'],
    },
    read(
      'wrap',
      'Energy is the limit',
      'Next round you will have 2 energy, then 3. Cheap cards early, powerful cards later: that is why the opening swap matters.',
    ),
  ],
};

const L2: Lesson = {
  id: 'turns',
  number: 2,
  title: 'Taking turns',
  blurb: 'Players alternate actions. Passing ends the round, and spare energy is banked.',
  minutes: 2,
  art: 'lesson_2',
  teaches: ['Alternating actions', 'Passing', 'Two passes end the round', 'Reserve energy'],
  stage: () =>
    stage({ round: 3, token: 0, you: { hand: ['n_walker', 'kai_lancer', 'n_scribe'] }, foe: { hand: ['n_walker', 'ren_stalker'] } }),
  foe: v => {
    const p = v.players[FOE],
      c = p.hand.find(h => h.card === 'n_walker');
    const slot = p.units.findIndex(u => !u);
    return c && slot >= 0 && v.phase === 'main' && p.units.every(u => !u)
      ? { type: 'play', side: FOE, card: c.iid, slot, targets: [] }
      : null;
  },
  done: 'Turns alternate, two passes in a row end the round, and spare energy waits in the reserve for Techniques.',
  steps: [
    {
      id: 'first',
      title: 'Your action',
      kind: 'do',
      say: 'It is round 3: you have 3 energy. On your turn you may play one card, attack or pass. Then the opponent acts.',
      goal: 'Summon Shardwalker (1 energy).',
      hint: 'Click Shardwalker, a slot, then SUMMON.',
      accept: play('n_walker'),
      refuse: 'For this lesson, play Shardwalker (cost 1) and keep the rest of your energy.',
      demo: playDemo('n_walker'),
      focus: () => ['lg-hand-n_walker', 'lg-confirm'],
    },
    read(
      'alternate',
      'Back and forth',
      'Now the opponent acts: it plays a card or passes. Then it is your move again. Nothing happens at the same time, so you always see their choice before making yours.',
    ),
    passStep(
      'pass',
      'Press PASS.',
      'You have 2 energy left and nothing you want to play. Passing is a real choice. When both players pass one after the other, the round ends.',
      (v, seen) => seen.actions.length > 0 && v.round >= 4,
    ),
    read(
      'bank',
      'Reserve energy',
      v =>
        `Your unspent energy was banked: you now hold ${v.players[YOU].reserve} in reserve (up to 3 can be kept). Reserve pays only for Techniques and is spent first, so a held-back Technique can answer the opponent later.`,
    ),
  ],
};

const L3: Lesson = {
  id: 'attack',
  number: 3,
  title: 'Summon and attack',
  blurb: 'Units arrive ready. The attack token lets you strike once each round.',
  minutes: 2,
  art: 'lesson_3',
  teaches: ['Summoning', 'The attack token', 'Unblocked attackers hit the Core'],
  stage: () => stage({ round: 3, token: 0, you: { hand: ['kai_lancer'], units: ['n_walker'] }, foe: { hand: [] } }),
  done: 'You summon, then spend the attack token: ready units that nothing blocks strike the enemy Core.',
  steps: [
    {
      id: 'summon',
      title: 'Bring in a unit',
      kind: 'do',
      say: 'Units and champions stand in your five slots. You already have Shardwalker; Sky Lancer Scout costs 2.',
      goal: 'Summon Sky Lancer Scout.',
      hint: 'Click the card, a slot, then SUMMON.',
      accept: play('kai_lancer'),
      refuse: 'Summon Sky Lancer Scout first.',
      demo: playDemo('kai_lancer'),
      focus: () => ['lg-hand-kai_lancer', 'lg-confirm'],
    },
    read(
      'token',
      'The attack token',
      'One player holds the attack token each round and it alternates. The ⚔ beside your name shows it is yours. You may attack once, with any ready units, and a new unit is ready at once.',
    ),
    {
      id: 'attack',
      title: 'Attack with everything',
      kind: 'do',
      say: 'The opponent has no units, so nothing can block. Every attacker strikes the Core.',
      goal: 'Press ATTACK, keep both units selected and confirm.',
      hint: 'Press ATTACK (or A), then ATTACK WITH 2.',
      accept: (a, v) => a.type === 'attack' && a.attackers.length === unitsOf(v, YOU).length,
      refuse: 'Send both units: there is nothing to block them.',
      demo: v => ({ type: 'attack', side: YOU, attackers: unitsOf(v, YOU).map(u => u.iid) }),
      focus: () => ['lg-attack', 'lg-confirm'],
    },
    read(
      'result',
      'Core damage',
      v => `The enemy Core fell from 25 to ${v.players[FOE].core}. The token is now spent for this round. A Core at 0 loses the duel.`,
    ),
  ],
};

const L4: Lesson = {
  id: 'blocks',
  number: 4,
  title: 'Blockers and damage',
  blurb: 'Predict what an attack does, then choose blockers to take less.',
  minutes: 3,
  art: 'lesson_4',
  teaches: ['Assigning blockers', 'Reading damage forecasts', 'Breach'],
  stage: () =>
    stage({ round: 4, token: 1, you: { energy: 0, units: ['kai_bulwark', 'n_walker'] }, foe: { units: ['ren_hammer', 'ren_stalker'] } }),
  foe: v =>
    v.phase === 'main' && v.priority === FOE && !v.tokenUsed
      ? { type: 'attack', side: FOE, attackers: unitsOf(v, FOE).map(u => u.iid) }
      : null,
  done: 'You read the forecast, chose which attacker to stop, and kept a point of Core you would have lost.',
  steps: [
    {
      id: 'wait',
      title: 'The opponent attacks',
      kind: 'wait',
      say: 'This round the opponent holds the attack token. Watch what they send.',
      goal: 'Wait for the attack…',
      until: v => v.phase === 'block',
    },
    {
      id: 'predict',
      title: 'Predict the damage',
      kind: 'ask',
      say: 'Each attacker you do not block hits your Core for its attack.',
      goal: 'Answer, using the attack numbers on the table.',
      quiz: (v): Quiz => {
        const total = clashes(v).reduce((t, c) => t + c.toCore, 0),
          o = askOptions(total, [total - 3, total + 3, 0]);
        return {
          question: `If you block nothing, how much damage does your Core take?`,
          ...o,
          explain: `Yes: ${total}. Every unblocked attacker strikes the Core for its full attack.`,
        };
      },
    },
    {
      id: 'block',
      title: 'Choose a blocker',
      kind: 'do',
      say: 'Pick an attacker, then one of your ready units to stand in front of it. The red numbers forecast the result for each lane.',
      goal: 'Block Furnace Hammer (5 attack) with Citadel Bulwark (6 health).',
      hint: 'Click Furnace Hammer, then Citadel Bulwark, then BLOCK WITH 1.',
      accept: (a, v) =>
        a.type === 'block' &&
        a.blocks.length === 1 &&
        v.attack!.lanes.some(l => l.attacker === a.blocks[0][0]) &&
        unitsOf(v, FOE).find(u => u.iid === a.blocks[0][0])?.card === 'ren_hammer' &&
        unitsOf(v, YOU).find(u => u.iid === a.blocks[0][1])?.card === 'kai_bulwark',
      refuse: 'Block the strongest attacker with your sturdiest unit: Bulwark can take 5 and survive.',
      demo: v => ({
        type: 'block',
        side: YOU,
        blocks: [[unitsOf(v, FOE).find(u => u.card === 'ren_hammer')!.iid, unitsOf(v, YOU).find(u => u.card === 'kai_bulwark')!.iid]],
      }),
      focus: () => ['lg-confirm'],
    },
    passStep(
      'resolve',
      'Let it resolve.',
      'After blocks, both players may answer with Reactive Techniques. You have none and no energy, so let the combat resolve.',
      (v, seen) => seen.actions.length > 0 && v.phase !== 'window',
    ),
    read(
      'after',
      'The outcome',
      v =>
        `Your Core took ${25 - v.players[YOU].core} instead of 8. A blocked lane stays blocked even if the blocker falls, and Breach lets excess damage reach the Core.`,
    ),
  ],
};

const L5: Lesson = {
  id: 'stack',
  number: 5,
  title: 'Answers and the stack',
  blurb: 'Reactive Techniques can answer. The newest resolves first, and a spell can fizzle.',
  minutes: 3,
  art: 'lesson_5',
  teaches: ['Reactive Techniques', 'The stack resolves newest first', 'Ward and fizzle'],
  stage: () =>
    stage({
      round: 4,
      token: 1,
      you: { energy: 3, hand: ['n_ward', 'kai_guard'], units: ['n_walker', 'kai_lancer'] },
      foe: { hand: ['n_spark'], units: [] },
    }),
  foe: v => {
    const c = v.players[FOE].hand.find(h => h.card === 'n_spark');
    const mine = unitsOf(v, YOU).find(u => u.card === 'n_walker');
    return v.phase === 'main' && v.priority === FOE && c && mine
      ? { type: 'play', side: FOE, card: c.iid, targets: [`u:${mine.iid}`] }
      : null;
  },
  done: 'You answered a Technique on the stack: the answer resolved first, and Ward made the spell fizzle.',
  steps: [
    {
      id: 'wait',
      title: 'The opponent casts',
      kind: 'wait',
      say: 'Watch the opponent’s turn.',
      goal: 'Wait for the Technique…',
      until: v => v.phase === 'window' && v.stack.length > 0,
    },
    {
      id: 'ask',
      title: 'It is on the stack',
      kind: 'ask',
      say: 'Rift Spark is waiting to resolve against Shardwalker. Until both players pass, anyone may add Reactive Techniques on top.',
      goal: 'Choose what you may do now.',
      quiz: () => ({
        question: 'Which cards can you play while the Technique waits?',
        options: ['Any card in your hand', 'Only Reactive Techniques', 'Only units'],
        correct: 1,
        explain: 'Yes. Only Reactive Techniques answer. They are added on top, and the newest resolves first.',
      }),
    },
    {
      id: 'ward',
      title: 'Answer with Ward',
      kind: 'do',
      say: 'Aether Ward gives a unit Ward: the next single-target Technique aimed at it fizzles. Ward resolves before Rift Spark because it was added later.',
      goal: 'Play Aether Ward on Shardwalker.',
      hint: 'Click Aether Ward, then your Shardwalker, then CAST.',
      accept: (a, v) => a.type === 'play' && inHand(v, a.card) === 'n_ward' && a.targets?.[0] === unitRef(v, YOU, 'n_walker'),
      refuse: 'Aim Aether Ward at Shardwalker, the unit the spell is aimed at.',
      demo: playDemo('n_ward', v => unitRef(v, YOU, 'n_walker')),
      focus: () => ['lg-hand-n_ward', 'lg-confirm'],
    },
    passStep(
      'resolve',
      'Let the stack resolve.',
      'Pass to let the stack resolve, newest first: your Ward first, then Rift Spark.',
      (_v, seen) => seen.events.some(e => e.type === 'fizzle'),
    ),
    read(
      'fizzle',
      'Fizzle',
      'Rift Spark fizzled: Ward absorbed it. A Technique whose targets are gone, or stopped by Ward, does nothing, but the card is still spent.',
    ),
  ],
};

const L6: Lesson = {
  id: 'cards',
  number: 6,
  title: 'Relics, fields and keywords',
  blurb: 'Equip a Relic, light a Field and meet Barrier.',
  minutes: 3,
  art: 'lesson_6',
  teaches: ['Relics equip one ally', 'A Field fills the field slot', 'Barrier absorbs the first hit'],
  stage: () =>
    stage({ round: 8, token: 0, you: { hand: ['kai_gauntlet', 'kai_circuit', 'n_aegis'], units: ['n_walker'] }, foe: { hand: [] } }),
  done: 'You have used a Relic, a Field and a Barrier unit: the three kinds of lasting card.',
  steps: [
    {
      id: 'relic',
      title: 'Equip a Relic',
      kind: 'do',
      say: 'A Relic gives its wearer stronger stats. One Relic per unit, and it leaves with the unit.',
      goal: 'Equip Relay Gauntlet to Shardwalker.',
      hint: 'Click Relay Gauntlet, then your Shardwalker, then PLAY.',
      accept: (a, v) => a.type === 'play' && inHand(v, a.card) === 'kai_gauntlet' && a.targets?.[0] === unitRef(v, YOU, 'n_walker'),
      refuse: 'Equip the Gauntlet to Shardwalker.',
      demo: playDemo('kai_gauntlet', v => unitRef(v, YOU, 'n_walker')),
      focus: () => ['lg-hand-kai_gauntlet', 'lg-confirm'],
    },
    {
      id: 'field',
      title: 'Light a Field',
      kind: 'do',
      say: 'A Fracture is a Field. You have one field slot and a new Field replaces the old one. Kindled Circuit makes your first Technique each round cost 1 less.',
      goal: 'Play Kindled Circuit.',
      hint: 'Click Kindled Circuit, then PLAY.',
      accept: play('kai_circuit'),
      refuse: 'Play Kindled Circuit.',
      demo: playDemo('kai_circuit'),
      focus: () => ['lg-hand-kai_circuit', 'lg-confirm'],
    },
    {
      id: 'summon',
      title: 'Summon a Barrier unit',
      kind: 'do',
      say: 'Aegis Shardbearer starts with Barrier.',
      goal: 'Summon Aegis Shardbearer.',
      hint: 'Click the card, a slot, then SUMMON.',
      accept: play('n_aegis'),
      refuse: 'Summon Aegis Shardbearer.',
      demo: playDemo('n_aegis'),
      focus: () => ['lg-hand-n_aegis', 'lg-confirm'],
    },
    {
      id: 'barrier',
      title: 'Barrier',
      kind: 'ask',
      say: 'Barrier absorbs the next damage a unit would take, whatever its size, then it is gone.',
      goal: 'Answer the question.',
      quiz: () => ({
        question: 'An enemy hits Aegis Shardbearer for 5 damage while it has Barrier. How much damage does it take?',
        options: ['5', '3', '0', '1'],
        correct: 2,
        explain: 'Yes: none. Barrier absorbs that whole hit and then breaks. It is the best answer to one very large attacker.',
      }),
    },
  ],
};

const L7: Lesson = {
  id: 'awaken',
  number: 7,
  title: 'Awakening your champion',
  blurb: 'Meet the conditions, then pay to grow stronger.',
  minutes: 3,
  art: 'lesson_7',
  teaches: ['Champion goals', 'Awakening is a main action', 'The form keeps damage'],
  stage: () =>
    stage({
      round: 6,
      token: 0,
      you: { hand: ['kai_lance'], units: [['kai_champion', { progress: { impact: ['seed'] } }]] },
      foe: { units: ['ren_stalker'] },
    }),
  done: 'You earned the condition with a Technique, then awakened: your champion keeps its place and damage, with stronger stats and a new goal.',
  steps: [
    {
      id: 'read',
      title: 'The condition',
      kind: 'read',
      say: 'Kai must deal damage on separate occasions before he can awaken. The tracker beside him shows 1 of 2. Click it to see the whole chain.',
      goal: 'Read, then press Continue.',
    },
    {
      id: 'lance',
      title: 'Earn the second one',
      kind: 'do',
      say: 'Fracture Lance deals 3 damage to an enemy unit. A Kai Technique that damages counts as an impact.',
      goal: 'Cast Fracture Lance on Ember Stalker.',
      hint: 'Click Fracture Lance, then the enemy Ember Stalker, then CAST.',
      accept: (a, v) => a.type === 'play' && inHand(v, a.card) === 'kai_lance' && a.targets?.[0] === unitRef(v, FOE, 'ren_stalker'),
      refuse: 'Aim Fracture Lance at Ember Stalker.',
      demo: playDemo('kai_lance', v => unitRef(v, FOE, 'ren_stalker')),
      focus: () => ['lg-hand-kai_lance', 'lg-confirm'],
    },
    passStep(
      'resolve',
      'Let the Lance resolve.',
      'A Technique resolves once both players pass. The impact counts when it lands.',
      (v, seen) => seen.events.some(e => e.type === 'progress' || e.type === 'resolve') && v.phase === 'main',
    ),
    {
      id: 'awaken',
      title: 'Awaken',
      kind: 'do',
      say: 'The condition is met: 2 of 2. Awakening costs energy, takes a main action, and the opponent sees it coming. Kai keeps his slot and any damage.',
      goal: 'Press AWAKEN and confirm.',
      hint: 'Press AWAKEN (or W), then confirm.',
      accept: a => a.type === 'awaken',
      refuse: 'Awaken your champion.',
      demo: v => ({ type: 'awaken', side: YOU, unit: championOf(v, YOU)!.iid }),
      focus: () => ['lg-awaken', 'lg-confirm'],
    },
    read('wrap', 'A stronger form', v => {
      const c = championOf(v, YOU);
      return `Kai is now ${c ? CARD[c.card].name : 'awakened'}'s stronger form, with a new passive and a new condition for the next stage. Awakening cannot skip a stage.`;
    }),
  ],
};

const L8: Lesson = {
  id: 'fusion',
  number: 8,
  title: 'Fusion and Overdrive',
  blurb: 'Fuse with your familiar for a short, powerful Overdrive, and see how it ends.',
  minutes: 3,
  art: 'lesson_8',
  teaches: ['Fusion needs the top form and your familiar', 'Overdrive lasts three more rounds', 'The familiar returns Exhausted'],
  stage: () => stage({ round: 5, token: 0, you: { units: [['kai_champion', { form: 3 }], 'kai_beast'] }, foe: { units: ['ren_stalker'] } }),
  done: 'You fused, held the familiar’s slot, and watched Overdrive end with the familiar returning Exhausted.',
  steps: [
    {
      id: 'fuse',
      title: 'Fuse',
      kind: 'do',
      say: 'Kai is at his highest form and his familiar, Solar Wyrmling, stands beside him. Fusion costs 2 energy and can happen once per duel.',
      goal: 'Press FUSE and confirm.',
      hint: 'Press FUSE (or F), then confirm.',
      accept: a => a.type === 'fuse',
      refuse: 'Fuse Kai with Solar Wyrmling.',
      demo: v => ({
        type: 'fuse',
        side: YOU,
        unit: championOf(v, YOU)!.iid,
        beast: unitsOf(v, YOU).find(u => u.card === 'kai_beast')!.iid,
      }),
      focus: () => ['lg-fuse', 'lg-confirm'],
    },
    read(
      'overdrive',
      'Overdrive',
      'The familiar leaves the table and its slot is held for it. Kai gains its Overdrive form for the rest of this round and three more. If Kai falls while fused, the familiar is lost with him.',
    ),
    passStep(
      'round1',
      'Pass to end this round.',
      'This round is almost over: pass, and the opponent passes too.',
      (v, seen) => seen.actions.length > 0 && v.round >= 6,
    ),
    passStep(
      'round2',
      'Keep passing until the Overdrive ends.',
      'Overdrive lasts through three more rounds; the small panel by your portrait counts them. When it ends, the champion returns to his highest form.',
      (_v, seen) => seen.events.some(e => e.type === 'revert'),
    ),
    read(
      'wrap',
      'Overdrive ends',
      'Kai returned to his highest form and Solar Wyrmling re-formed in its held slot, Exhausted: it cannot attack or block until the next round. Fuse when the Overdrive turns can win you the exchange.',
    ),
  ],
};

export const LESSONS: readonly Lesson[] = [L1, L2, L3, L4, L5, L6, L7, L8];
export const lessonById = (id: string) => LESSONS.find(l => l.id === id);
