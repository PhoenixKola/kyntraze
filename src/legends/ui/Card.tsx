/** A card face: illustration plus real, readable text and numbers (nothing is baked into the art). */
import { activeRegistry } from '../../characters/resolve';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { ART } from '../content/artList';
import { CARD, KEYWORDS } from '../content/cards';
import type { Allegiance, CardDef } from '../core/types';
import INSETS from '../content/frameInsets.json';
import { artUrl } from './Kit';
import '../card.css';

export const kindLabel = (c: CardDef) =>
  c.kind === 'technique'
    ? `${c.timing === 'reactive' ? 'Reactive' : 'Deliberate'} Technique`
    : {
        champion: 'Champion',
        unit: 'Unit',
        familiar: 'Familiar',
        relic: 'Relic',
        fracture: c.id.startsWith('rule_') ? 'Encounter rule' : 'Fracture',
        form: 'Awakened',
        overdrive: 'Overdrive',
      }[c.kind];
/** labels and sigils follow the active character registry, so a champion registered later needs no edit here */
const SIGILS = ['▲', '◆', '★', '■', '◈', '✦', '❖', '⬢'];
const nice = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
export const ALLEGIANCE = new Proxy({} as Record<Allegiance, string>, {
  get: (_t, k) => (k === 'neutral' ? 'Neutral' : nice(activeRegistry().get(String(k))?.name ?? String(k))),
});
/** allegiance is told by shape as well as colour */
export const SIGIL = new Proxy({} as Record<Allegiance, string>, {
  get: (_t, k) => {
    if (k === 'neutral') return '●';
    const i = activeRegistry().all.findIndex(c => c.id === String(k));
    return SIGILS[Math.max(i, 0) % SIGILS.length];
  },
});
const WORDS: [keyof typeof KEYWORDS, RegExp][] = [
  ['barrier', /barrier/i],
  ['ward', /\bward\b/i],
  ['breach', /breach/i],
  ['guard', /\bguard \d/i],
  ['unshaken', /\bunshaken\b/i],
  ['brand', /brand/i],
  ['trace', /star trace/i],
  ['oath', /oath[- ]mark/i],
  ['weight', /gravity weight|\bweight\b/i],
];
export const keywordsIn = (c: CardDef) => {
  const text = `${c.text} ${c.boost?.text ?? ''}`;
  return WORDS.filter(([k, re]) => c.keywords?.includes(k as 'barrier') || c.innate?.includes(k as 'breach') || re.test(text)).map(
    ([k]) => KEYWORDS[k],
  );
};

/** The elite encounters' rules have no guardian of their own to show. */
const ELITE_RULE: Record<string, string> = { ember: 'cards/n_warden', relay: 'cards/n_relay', mist: 'cards/n_aegis' };
/** The painting behind a card's words: an encounter rule shows the guardian that brings it, an upgraded copy the card it came from. */
export function pictureOf(card: string) {
  const [, who] = card.match(/^rule_([a-z]+)_/) ?? [];
  return artUrl(who ? (ELITE_RULE[who] ?? `ad_boss_${who === 'oath' ? 'oathkeeper' : who}`) : `cards/${CARD[card].base ?? card}`);
}
export function CardArt({ card }: { card: string }) {
  if (card.startsWith('rule_')) return <img className="lg-art" src={pictureOf(card)} alt="" draggable={false} />;
  card = CARD[card].base ?? card;
  return ART.has(card) ? (
    <img className="lg-art" src={artUrl(`cards/${card}`)} alt="" draggable={false} />
  ) : (
    <span className="lg-art pending" aria-hidden="true">
      <i>{SIGIL[CARD[card].allegiance]}</i>
      <em>ART PENDING</em>
    </span>
  );
}
/** which of the nine ImageGen frames a card wears: the silhouette alone tells the kind */
export const frameOf = (c: CardDef) =>
  c.kind === 'technique'
    ? c.timing === 'reactive'
      ? 'reactive'
      : 'deliberate'
    : c.kind === 'fracture'
      ? 'field'
      : c.kind === 'form'
        ? 'awakened'
        : c.kind;
/** Fits the printed words to the card at whatever size it is drawn. The name keeps to one line by stepping its size down (two lines only where it
 *  would be too small to read), the type line gives its allegiance word up to the sigil, then long rules raise the words' plate over the picture and
 *  step down a little until every word shows. A card too small for that ends its rules in an ellipsis; the inspector shows them whole. */
const FIT_STEPS: [number, number][] = [
  [58, 1],
  [54, 1],
  [54, 0.93],
  [50, 0.93],
  [46, 0.93],
  [46, 0.88],
  [42, 0.88],
  [38, 0.85],
  [34, 0.82],
];
function fitCard(card: HTMLElement) {
  const text = card.querySelector<HTMLElement>('.lg-text'),
    type = card.querySelector<HTMLElement>('.lg-type'),
    name = card.querySelector<HTMLElement>('.lg-name');
  if (name) {
    name.style.fontSize = '';
    name.classList.remove('two');
    const base = parseFloat(getComputedStyle(name).fontSize),
      room = name.clientWidth,
      need = name.scrollWidth;
    if (room && need > room) {
      const one = (base * room * 0.985) / need,
        floor = card.classList.contains('hand') ? Math.max(8, base * 0.8) : 8,
        two = one < floor;
      name.classList.toggle('two', two);
      let size = two ? Math.max(8, Math.min(base * 0.92, one * 1.6)) : one;
      name.style.fontSize = `${size}px`;
      const tall = card.classList.contains('hand') ? 8 : 6;
      while (two && size > 6 && (name.scrollWidth > room + 1 || (size > tall && name.offsetHeight > size * 2.6)))
        name.style.fontSize = `${(size -= 0.5)}px`;
    }
  }
  if (type) {
    type.classList.remove('short', 'tight');
    for (const k of ['tight', 'short']) if (type.scrollWidth > type.clientWidth + 1) type.classList.add(k);
  }
  if (!text) return;
  text.style.fontSize = '';
  text.style.webkitLineClamp = '';
  text.classList.remove('clamp');
  card.style.removeProperty('--art');
  if (getComputedStyle(text).display === 'none') {
    if (name?.classList.contains('two') && !card.classList.contains('hand'))
      card.style.setProperty('--art', String(Number(getComputedStyle(card).getPropertyValue('--art0')) - 7));
    return;
  }
  const over = () => text.scrollHeight > text.clientHeight + 1,
    base = parseFloat(getComputedStyle(text).fontSize);
  if (!over()) return;
  for (const [art, size] of FIT_STEPS) {
    card.style.setProperty('--art', String(art));
    text.style.fontSize = `${Math.max(6, base * size)}px`;
    if (!over()) return;
  }
  const cs = getComputedStyle(text),
    room = text.clientHeight - (text.querySelector('em') ? parseFloat(cs.fontSize) * 0.3 : 0);
  text.style.webkitLineClamp = String(Math.max(1, Math.floor(room / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.22))));
  text.classList.add('clamp');
}
function useFit(dep: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const name = el.querySelector<HTMLElement>('.lg-name');
    let was = '';
    const run = () => {
      const now = `${el.clientWidth}|${name?.clientWidth}`;
      if (el.clientWidth && now !== was) {
        was = now;
        fitCard(el);
      }
    };
    run();
    const ro = new ResizeObserver(run);
    ro.observe(el);
    if (name) ro.observe(name);
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) {
        was = '';
        run();
      }
    });
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [dep]);
  return ref;
}
const inset = (k: string) => (INSETS as Record<string, { l: number; r: number; t: number; b: number }>)[k] ?? INSETS.unit;
export function CardFace({
  card,
  cost,
  attack,
  health,
  className = '',
  style,
}: {
  card: string;
  cost?: number;
  attack?: number;
  health?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const c = CARD[card],
    unit = c.atk !== undefined,
    shown = cost ?? c.cost,
    fk = frameOf(c),
    fi = inset(fk);
  const ref = useFit(`${card}|${shown}|${attack}|${health}`);
  const vars = { '--fi-x': `${Math.max(fi.l, fi.r)}cqw`, '--fi-b': `${(fi.b * 1.4).toFixed(1)}cqw`, ...style } as CSSProperties;
  return (
    <span ref={ref} className={`lg-card ${c.allegiance} ${c.kind} ${c.rarity === 'common' ? '' : 'foil'} ${className}`} style={vars}>
      <span className="lg-frame">
        <CardArt card={card} />
        <span className="lg-words">
          <strong className="lg-name">{c.name}</strong>
          <small className="lg-type">
            <i aria-hidden="true">{SIGIL[c.allegiance]}</i> <span className="al">{ALLEGIANCE[c.allegiance]} · </span>
            {kindLabel(c)}
          </small>
          <span className="lg-text">
            {c.text}
            {c.boost && <em>{c.boost.text}</em>}
          </span>
        </span>
      </span>
      <img className="lg-fr" src={artUrl(`living/cf_${fk}`)} alt="" draggable={false} />
      <img
        className={`lg-gem ${c.rarity}`}
        src={artUrl(`living/gem_${c.rarity}`)}
        alt=""
        title={`${nice(c.rarity)} card`}
        draggable={false}
      />
      {!c.id.startsWith('rule_') && (
        <b
          className={`lg-cost ${shown < c.cost && c.kind !== 'form' ? 'cheaper' : ''}`}
          title={c.kind === 'form' && cost === undefined ? 'Energy to awaken' : c.kind === 'overdrive' ? 'Energy to fuse' : 'Energy cost'}
        >
          {shown}
        </b>
      )}
      {c.base && (
        <i className="lg-plus" title="Upgraded for this adventure">
          +
        </i>
      )}
      {unit && (
        <>
          <b className="lg-atk" title="Attack">
            {attack ?? c.atk}
          </b>
          <b className={`lg-hp ${health !== undefined && health < c.hp! ? 'hurt' : ''}`} title="Health">
            {health ?? c.hp}
          </b>
        </>
      )}
    </span>
  );
}
