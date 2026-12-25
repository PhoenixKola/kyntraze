/** Supplies: Bind Seals (capture), restoratives and care items. Prices are tuned so a normal route never needs grinding. */
export interface ItemDef {
  id: string;
  name: string;
  kind: 'seal' | 'heal' | 'revive' | 'energy' | 'cleanse' | 'care' | 'key';
  price: number;
  sellable?: boolean;
  text: string /** seal: quality bonus; heal: percent of max HP */;
  amount?: number /** an affinity seal only favours this affinity */;
  aff?: string;
}
export const ITEMS: ItemDef[] = [
  {
    id: 'seal',
    name: 'Bind Seal',
    kind: 'seal',
    price: 50,
    amount: 0,
    text: 'A woven sigil that opens a resonance with a weakened wild creature.',
  },
  { id: 'seal_great', name: 'Greater Seal', kind: 'seal', price: 140, amount: 0.12, text: 'A denser weave: +12% to every Binding.' },
  {
    id: 'seal_aff',
    name: 'Affinity Seal',
    kind: 'seal',
    price: 190,
    amount: 0.03,
    text: 'Chosen at the moment of use: +15% against the affinity it is attuned to, +3% otherwise. Buy one per affinity.',
  },
  { id: 'tonic', name: 'Mend Tonic', kind: 'heal', price: 30, amount: 40, text: 'Restores 40% of a creature’s max health.' },
  { id: 'draught', name: 'Vital Draught', kind: 'heal', price: 90, amount: 80, text: 'Restores 80% of a creature’s max health.' },
  { id: 'seed', name: 'Revive Seed', kind: 'revive', price: 120, amount: 50, text: 'Brings a fainted creature back with half its health.' },
  { id: 'nectar', name: 'Energy Nectar', kind: 'energy', price: 45, amount: 40, text: 'Restores 40 energy in battle.' },
  { id: 'salve', name: 'Clear Salve', kind: 'cleanse', price: 35, text: 'Removes every harmful state from a creature.' },
  {
    id: 'berry',
    name: 'Bond Berry',
    kind: 'care',
    price: 60,
    amount: 6,
    text: 'A sanctuary treat: +6 Bond when shared (up to five a rest).',
  },
  { id: 'lens', name: 'Field Lens', kind: 'key', price: 0, text: 'Reveals resonance trails near secrets in the field.' },
  {
    id: 'charm',
    name: 'Keeper’s Charm',
    kind: 'key',
    price: 0,
    text: 'A mentor’s gift. It lets you cross story gates when no creature of yours has the talent.',
  },
];
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const SHOP_STOCK = ['seal', 'seal_great', 'tonic', 'draught', 'seed', 'nectar', 'salve', 'berry'] as const;
