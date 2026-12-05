/** A card face: illustration plus real, readable text and numbers (nothing is baked into the art). */
import { activeRegistry } from '../../characters/resolve';
import type { CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ART } from '../content/artList';
import { CARD, KEYWORDS } from '../content/cards';
import type { Allegiance, CardDef } from '../core/types';
import INSETS from '../content/frameInsets.json';
import { lgArt } from './Kit';

export const artUrl = (name: string) => `${ASSET_BASE}art/legends/${name}.webp`;
export const kindLabel = (c: CardDef) => (c.kind === 'technique' ? `${c.timing === 'reactive' ? 'Reactive' : 'Deliberate'} Technique` : { champion: 'Champion', unit: 'Unit', familiar: 'Familiar', relic: 'Relic', fracture: c.id.startsWith('rule_') ? 'Encounter rule' : 'Fracture', form: 'Awakened', overdrive: 'Overdrive' }[c.kind]);
/** labels and sigils follow the active character registry, so a champion registered later needs no edit here */
const SIGILS = ['▲', '◆', '★', '■', '◈', '✦', '❖', '⬢'];
const nice = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
export const ALLEGIANCE = new Proxy({} as Record<Allegiance, string>, { get: (_t, k) => (k === 'neutral' ? 'Neutral' : nice(activeRegistry().get(String(k))?.name ?? String(k))) });
/** allegiance is told by shape as well as colour */
export const SIGIL = new Proxy({} as Record<Allegiance, string>, { get: (_t, k) => { if (k === 'neutral') return '●'; const i = activeRegistry().all.findIndex(c => c.id === String(k)); return SIGILS[(i < 0 ? 0 : i) % SIGILS.length]; } });
const WORDS: [keyof typeof KEYWORDS, RegExp][] = [['barrier', /barrier/i], ['ward', /\bward\b/i], ['breach', /breach/i], ['guard', /\bguard \d/i], ['brand', /brand/i], ['trace', /star trace/i], ['oath', /oath[- ]mark/i], ['weight', /gravity weight|weight/i]];
export const keywordsIn = (c: CardDef) => { const text = `${c.text} ${c.boost?.text ?? ''}`; return WORDS.filter(([k, re]) => c.keywords?.includes(k as 'barrier') || c.innate?.includes(k as 'breach') || re.test(text)).map(([k]) => KEYWORDS[k]); };

export function CardArt({ card }: { card: string }) {
  if (card.startsWith('rule_')) return <span className="lg-art rule" aria-hidden="true"><i>{'◈'}</i></span>;
  card = CARD[card].base ?? card;
  return ART.has(card) ? <img className="lg-art" src={artUrl(`cards/${card}`)} alt="" draggable={false}/> : <span className="lg-art pending" aria-hidden="true"><i>{SIGIL[CARD[card].allegiance]}</i><em>ART PENDING</em></span>;
}
/** which of the nine ImageGen frames a card wears: the silhouette alone tells the kind */
export const frameOf = (c: CardDef) => c.kind === 'technique' ? (c.timing === 'reactive' ? 'reactive' : 'deliberate') : c.kind === 'fracture' ? 'field' : c.kind === 'form' ? 'awakened' : c.kind;
const inset = (k: string) => (INSETS as Record<string, { l: number; r: number; t: number; b: number }>)[k] ?? INSETS.unit;
export function CardFace({ card, cost, attack, health, className = '', style }: { card: string; cost?: number; attack?: number; health?: number; className?: string; style?: CSSProperties }) {
  const c = CARD[card], unit = c.atk !== undefined, shown = cost ?? c.cost, fk = frameOf(c), fi = inset(fk);
  const vars = { '--fi-l': `${fi.l * .8}cqw`, '--fi-r': `${fi.r * .8}cqw`, '--fi-t': `${fi.t * .62 * 1.4}cqw`, '--fi-b': `${fi.b * .8 * 1.4}cqw`, ...style } as CSSProperties;
  return <span className={`lg-card ${c.allegiance} ${c.kind} ${c.rarity === 'common' ? '' : 'foil'} ${className}`} style={vars}>
    <span className="lg-frame"><CardArt card={card}/>
      <b className={`lg-cost ${shown < c.cost ? 'cheaper' : ''}`} title={c.kind === 'form' ? 'Energy to awaken' : c.kind === 'overdrive' ? 'Energy to fuse' : 'Energy cost'}>{shown}</b>
      <strong className="lg-name">{c.name}</strong>{c.base && <i className="lg-plus" title="Upgraded for this adventure">+</i>}
      <small className="lg-type"><i aria-hidden="true">{SIGIL[c.allegiance]}</i> {ALLEGIANCE[c.allegiance]} · {kindLabel(c)}</small>
      <span className={`lg-text ${(n => n > 190 ? 'long xxl' : n > 150 ? 'long xl' : n > 110 ? 'long' : '')(c.text.length + (c.boost?.text.length ?? 0))}`}>{c.text}{c.boost && <em>{c.boost.text}</em>}</span>
      {unit && <><b className="lg-atk" title="Attack">{attack ?? c.atk}</b><b className={`lg-hp ${health !== undefined && health < c.hp! ? 'hurt' : ''}`} title="Health">{health ?? c.hp}</b></>}
    </span>
    <img className="lg-fr" src={lgArt(`fr_${fk}`)} alt="" draggable={false}/>
  </span>;
}
