/** A card face: illustration plus real, readable text and numbers (nothing is baked into the art). */
import { activeRegistry } from '../../characters/resolve';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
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
const WORDS: [keyof typeof KEYWORDS, RegExp][] = [['barrier', /barrier/i], ['ward', /\bward\b/i], ['breach', /breach/i], ['guard', /\bguard \d/i], ['brand', /brand/i], ['trace', /star trace/i], ['oath', /oath[- ]mark/i], ['weight', /gravity weight|\bweight\b/i]];
export const keywordsIn = (c: CardDef) => { const text = `${c.text} ${c.boost?.text ?? ''}`; return WORDS.filter(([k, re]) => c.keywords?.includes(k as 'barrier') || c.innate?.includes(k as 'breach') || re.test(text)).map(([k]) => KEYWORDS[k]); };

export function CardArt({ card }: { card: string }) {
  if (card.startsWith('rule_')) return <span className="lg-art rule" aria-hidden="true"><i>{'◈'}</i></span>;
  card = CARD[card].base ?? card;
  return ART.has(card) ? <img className="lg-art" src={artUrl(`cards/${card}`)} alt="" draggable={false}/> : <span className="lg-art pending" aria-hidden="true"><i>{SIGIL[CARD[card].allegiance]}</i><em>ART PENDING</em></span>;
}
/** which of the nine ImageGen frames a card wears: the silhouette alone tells the kind */
export const frameOf = (c: CardDef) => c.kind === 'technique' ? (c.timing === 'reactive' ? 'reactive' : 'deliberate') : c.kind === 'fracture' ? 'field' : c.kind === 'form' ? 'awakened' : c.kind;
/** Fits the printed rules to the card at whatever size it is drawn: the type line keeps to one line (the allegiance word gives way to its sigil),
 *  then the rules step the type down a little and the art window shortens until every word shows. A card too small for that ends its rules in an
 *  ellipsis rather than cutting a line in half (the inspector shows it whole). Words and numbers never change. */
/** fitting order for long rules (art window %, type scale): rules stay at 92 % size or more while a shorter art window can make room; 85 % type only as a last resort */
const FIT_STEPS: [number, number][] = [[0, 1], [46, 1], [40, 1], [0, 0.92], [46, 0.92], [40, 0.92], [34, 1], [34, 0.92], [28, 0.92], [46, 0.85], [40, 0.85], [34, 0.85], [28, 0.85]];
export function fitCard(card: HTMLElement) {
  const text = card.querySelector<HTMLElement>('.lg-text'), type = card.querySelector<HTMLElement>('.lg-type'), art = card.querySelector<HTMLElement>('.lg-art');
  if (type) { type.classList.remove('short', 'tight'); for (const k of ['tight', 'short']) if (type.scrollWidth > type.clientWidth + 1) type.classList.add(k); }
  if (!text || !art) return;
  text.style.fontSize = ''; text.style.webkitLineClamp = ''; text.style.paddingBottom = ''; text.style.marginBottom = ''; text.classList.remove('clamp'); art.style.height = ''; card.removeAttribute('data-fit');
  if (getComputedStyle(text).display === 'none') return;
  const gems = [...card.querySelectorAll<HTMLElement>('.lg-atk, .lg-hp')].map(g => g.getBoundingClientRect());
  const underGem = () => { if (!gems.length) return false; const r = document.createRange(); r.selectNodeContents(text); return [...r.getClientRects()].some(q => q.width > 1 && gems.some(g => q.bottom > g.top + 2 && q.right > g.left + 2 && q.left < g.right - 2)); };
  const over = () => text.scrollHeight > text.clientHeight + 1 || underGem();
  if (!over()) return;
  const base = parseFloat(getComputedStyle(text).fontSize), box = art.parentElement!, inner = box.clientHeight - parseFloat(getComputedStyle(box).paddingTop) - parseFloat(getComputedStyle(box).paddingBottom);
  const now = (art.offsetHeight / Math.max(1, inner)) * 100;
  card.setAttribute('data-fit', '1');
  for (const [ah, t] of FIT_STEPS) {
    if (ah && ah >= now - 1) continue;
    art.style.height = ah ? `${ah}%` : ''; text.style.fontSize = `${Math.max(6, base * t)}px`;
    if (!over()) return;
  }
  const pad = getComputedStyle(text).paddingBottom; text.style.paddingBottom = '0px'; text.style.marginBottom = pad;   // the clamped box ends where its last shown line does
  const cs = getComputedStyle(text), line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, room = text.clientHeight - parseFloat(cs.paddingTop);
  text.classList.add('clamp'); text.style.webkitLineClamp = String(Math.max(1, Math.floor((room - (text.querySelector('em') ? parseFloat(cs.fontSize) * 0.3 : 0)) / line)));
}
function useFit(dep: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    let w = -1; const run = () => { if (el.clientWidth && el.clientWidth !== w) { w = el.clientWidth; fitCard(el); } };
    run(); const ro = new ResizeObserver(run); ro.observe(el);
    let live = true; void document.fonts?.ready.then(() => { if (live) { w = -1; run(); } });
    return () => { live = false; ro.disconnect(); };
  }, [dep]);
  return ref;
}
/** how high (in card-width %) each frame's bottom medallion rises at the centre column, measured from the b53 frame art, plus 1: centred rules stop above it */
const TEXT_FLOOR: Record<string, number> = { champion: 22.7, unit: 15.5, familiar: 18.2, deliberate: 16.2, reactive: 16.2, relic: 14.7, field: 18.5, awakened: 18.8, overdrive: 18.2 };
/** and how far in its side pillars reach beside the rules (card-width %, measured the same way) */
const TEXT_SIDE: Record<string, number> = { champion: 10.7, unit: 8.7, familiar: 11.2, deliberate: 7.7, reactive: 9.0, relic: 7.7, field: 8.2, awakened: 9.3, overdrive: 8.8 };
const inset = (k: string) => (INSETS as Record<string, { l: number; r: number; t: number; b: number }>)[k] ?? INSETS.unit;
export function CardFace({ card, cost, attack, health, className = '', style }: { card: string; cost?: number; attack?: number; health?: number; className?: string; style?: CSSProperties }) {
  const c = CARD[card], unit = c.atk !== undefined, shown = cost ?? c.cost, fk = frameOf(c), fi = inset(fk);
  const ref = useFit(`${card}|${shown}|${attack}|${health}`);
  const fib = fi.b * .8 * 1.4, gemRoom = c.kind === 'unit' || c.kind === 'champion' || c.kind === 'familiar' || c.kind === 'form' || c.kind === 'overdrive' ? 12 : 0;
  const vars = { '--tpb': `${Math.max(gemRoom, (TEXT_FLOOR[fk] ?? 16) - fib).toFixed(2)}cqw`, '--tpx': `${Math.max(3.6, (TEXT_SIDE[fk] ?? 9) + 1.4 - Math.max(fi.l, fi.r) * .8).toFixed(2)}cqw`, '--fi-l': `${fi.l * .8}cqw`, '--fi-r': `${fi.r * .8}cqw`, '--fi-t': `${fi.t * .62 * 1.4}cqw`, '--fi-b': `${fi.b * .8 * 1.4}cqw`, ...style } as CSSProperties;
  return <span ref={ref} className={`lg-card ${c.allegiance} ${c.kind} ${c.rarity === 'common' ? '' : 'foil'} ${className}`} style={vars}>
    <span className="lg-frame"><CardArt card={card}/>
      <b className={`lg-cost ${shown < c.cost ? 'cheaper' : ''}`} title={c.kind === 'form' ? 'Energy to awaken' : c.kind === 'overdrive' ? 'Energy to fuse' : 'Energy cost'}>{shown}</b>
      <strong className="lg-name">{c.name}</strong>{c.base && <i className="lg-plus" title="Upgraded for this adventure">+</i>}
      <small className="lg-type"><i aria-hidden="true">{SIGIL[c.allegiance]}</i> <span className="al">{ALLEGIANCE[c.allegiance]} · </span>{kindLabel(c)}</small>
      <span className={`lg-text ${(n => n > 190 ? 'long xxl' : n > 150 ? 'long xl' : n > 110 ? 'long' : '')(c.text.length + (c.boost?.text.length ?? 0))}`}>{c.text}{c.boost && <em>{c.boost.text}</em>}</span>
      {unit && <><b className="lg-atk" title="Attack">{attack ?? c.atk}</b><b className={`lg-hp ${health !== undefined && health < c.hp! ? 'hurt' : ''}`} title="Health">{health ?? c.hp}</b></>}
    </span>
    <img className="lg-fr" src={lgArt(`fr_${fk}`)} alt="" draggable={false}/>
  </span>;
}
