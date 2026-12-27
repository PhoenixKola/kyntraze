/** Champion calls: while your champion stands, its other copies in your hand become its own Technique; once spent, the copy is shuffled back into your deck as the champion. Never deck cards. */
import type { CardDef } from '../core/types';
import { ally, buff, draw, fighter, foe, gain, guard, hurt, mark } from './dsl';

const call = (
  hero: CardDef['hero'] & string,
  back: string,
  c: Pick<CardDef, 'name' | 'cost' | 'timing' | 'text' | 'targets' | 'effects'>,
): CardDef => ({
  ...c,
  id: `${hero}_call`,
  allegiance: hero as CardDef['allegiance'],
  kind: 'technique',
  rarity: 'champion',
  text: `${c.text} Then ${back} returns to your deck.`,
  recall: `${hero}_champion`,
});
export const CALLS: readonly CardDef[] = [
  call('kai', 'Kai', {
    name: 'Kai’s Dragon Guard',
    cost: 2,
    timing: 'reactive',
    text: 'Give an ally +2 attack and Barrier this round.',
    targets: [ally()],
    effects: [buff('target', 2), gain('target', 'barrier')],
  }),
  call('ren', 'Ren', {
    name: 'Ren’s Crimson Rush',
    cost: 3,
    timing: 'deliberate',
    text: 'Deal 2 damage to an enemy unit and brand it with Ash.',
    targets: [foe()],
    effects: [mark('target', 'brand'), hurt('target', 2)],
  }),
  call('sora', 'Sora', {
    name: 'Sora’s Starlit Cover',
    cost: 2,
    timing: 'reactive',
    text: 'Give an ally Guard 2 this round. Draw 1 card.',
    targets: [ally()],
    effects: [guard('target', 2), draw(1)],
  }),
  call('vex', 'Vex', {
    name: 'Vex’s Broken Oath',
    cost: 3,
    timing: 'reactive',
    text: 'Deal 2 damage to an attacking or blocking enemy unit and put 1 Oath Mark on it.',
    targets: [fighter()],
    effects: [mark('target', 'oath'), hurt('target', 2)],
  }),
  call('astra', 'Astra', {
    name: 'Astra’s Falling Tide',
    cost: 3,
    timing: 'deliberate',
    text: 'Deal 1 damage to up to 2 enemy units and put 1 Gravity Weight on each.',
    targets: [foe('enemy units', { max: 2 })],
    effects: [hurt('targets', 1), mark('targets', 'weight')],
  }),
];
/** the Technique a champion card becomes while that champion stands */
export const CALL_OF: Readonly<Record<string, string>> = Object.fromEntries(CALLS.map(c => [c.recall!, c.id]));
