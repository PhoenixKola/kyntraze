/** Compendium reference tabs beyond units: traits, relics, doctrines, the core mechanics and the six neutral encounters. A bounded, paged card grid with a shared illustration viewer; all values come from the same content tables the match reads. */
import { useEffect, useState } from 'react';
import { RULES } from '../core/match';
import { TRAITS } from '../content/synergy';
import { RELICS } from '../content/relics';
import { DOCTRINES, DOCTRINE_ROUNDS } from '../content/doctrines';
import { NEUTRALS } from '../content/neutrals';
import { defOf } from '../content/units';
import { Btn, Portrait, cvArt } from './kit';
import { Modal } from './Trial';

export type LoreTab = 'traits' | 'relics' | 'doctrines' | 'mechanics' | 'neutrals';
export const LORE_TABS: { v: LoreTab; label: string }[] = [{ v: 'traits', label: 'TRAITS' }, { v: 'relics', label: 'RELICS' }, { v: 'doctrines', label: 'DOCTRINES' }, { v: 'mechanics', label: 'MECHANICS' }, { v: 'neutrals', label: 'NEUTRALS' }];
interface Card { id: string; name: string; tag: string; text: string[]; img?: string; units?: string[] }
const PAGE = 8;
const MECH: Card[] = [
  { id: 'econ', name: 'Aether and interest', tag: 'ECONOMY', text: [`Each round you earn ${RULES.baseIncome} Aether, plus a win or loss streak bonus.`, `Every 10 Aether you hold earns 1 more at the start of the round, up to ${RULES.interestCap}. Saving is a real choice.`, `Shop rerolls cost ${RULES.reroll} Aether. Training costs ${RULES.xpCost} Aether for ${RULES.xpBuy} XP.`], img: 'ico/aether.webp' },
  { id: 'level', name: 'Level and the shop', tag: 'GROWTH', text: [`You start at level ${RULES.level} and can reach ${RULES.maxLevel}. Level raises the number of units you may field and the odds of higher tiers in your shop.`, 'Three copies of a unit combine into the next rank. Combining keeps your relics.'], img: 'ico/level.webp' },
  { id: 'pool', name: 'The shared pool', tag: 'FIELD', text: ['All eight conductors draw from one finite pool. When a rival buys a unit it is gone from your shop; sold units return to the pool.', 'Scouting what rivals field tells you which units you can still find.'], img: 'ico/hero.webp' },
  { id: 'integ', name: 'Integrity and damage', tag: 'SURVIVAL', text: [`Every conductor starts with ${RULES.integrity} Integrity. Losing a fight costs ${RULES.dmgBase} plus one for every ${RULES.dmgRamp} rounds played plus your opponent's surviving units, capped at ${RULES.dmgCap}.`, 'At 0 Integrity you are out. Placements are fixed by elimination order, then by Integrity.'], img: 'ico/integrity.webp' },
  { id: 'echo', name: 'Pairings and the echo', tag: 'ROUNDS', text: ['Each round pairs the surviving conductors. With an odd number, one conductor fights an echo of another board.', 'The echo gives no extra reward and costs the echoed conductor nothing.'], img: 'ico/combat.webp' },
  { id: 'prep', name: 'The planning clock', tag: 'ROUNDS', text: [`You have ${RULES.prepSeconds} seconds to plan each round. The clock stops while the game is paused or the tab is hidden, and a background tab never skips a round.`, 'You can lock early with Ready. Locked boards cannot change.'], img: 'ico/timer.webp' },
  { id: 'cap', name: 'The round cap', tag: 'ROUNDS', text: [`A tournament lasts at most ${RULES.maxRounds} rounds. If more than one conductor is left, placements follow Integrity.`], img: 'ico/lock.webp' },
];
function cards(tab: LoreTab): Card[] {
  if (tab === 'traits') return TRAITS.map(t => ({ id: t.id, name: t.id, tag: t.kind === 'origin' ? 'ORIGIN' : 'ROLE', text: [t.blurb, ...t.tiers.map(x => `${x.at} units: ${x.text}`)], img: `traits/${t.id}.webp` }));
  if (tab === 'relics') return RELICS.map(r => ({ id: r.id, name: r.name, tag: r.family.toUpperCase(), text: [r.text, r.rule ? `Worn by ${r.rule.text}` : 'Any unit can wear it.'], img: `relics/${r.id}.webp` }));
  if (tab === 'doctrines') return DOCTRINES.map(d => ({ id: d.id, name: d.name, tag: d.kind.toUpperCase(), text: [d.text, `Offered after rounds ${DOCTRINE_ROUNDS.join(', ')}.`], img: `doctrines/${d.id}.webp` }));
  if (tab === 'neutrals') return NEUTRALS.map(n => ({ id: n.id, name: n.name, tag: `ROUND ${n.round}`, text: [n.lesson, 'Clear it for a choice of Aether or a relic.'], img: `neutrals/${n.id}.webp`, units: n.units.map(u => u.def) }));
  return MECH;
}
export function Lore({ tab }: { tab: LoreTab }) {
  const [page, setPage] = useState(0), [big, setBig] = useState<Card | null>(null), all = cards(tab), pages = Math.max(1, Math.ceil(all.length / PAGE)), pg = Math.min(page, pages - 1), shown = all.slice(pg * PAGE, pg * PAGE + PAGE);
  useEffect(() => { setPage(0); }, [tab]);
  return <section className="cv-lore" data-testid={`cv-lore-${tab}`} aria-label={`${tab} reference`}>
    <div className="cv-loregrid">{shown.map(c => <article key={c.id} className="cv-lorecard" data-testid={`cv-lore-card-${c.id}`}>
      {c.img && <button type="button" className="art" onClick={() => setBig(c)} aria-label={`Enlarge ${c.name}`}><img src={cvArt(c.img)} alt="" loading="lazy" draggable={false}/></button>}
      <div className="txt"><small>{c.tag}</small><h3>{c.name}</h3>{c.text.map((t, i) => <p key={i}>{t}</p>)}{c.units && <div className="faces">{c.units.map((d, i) => <span key={i} title={defOf(d).name}><Portrait def={d}/></span>)}</div>}</div></article>)}</div>
    <nav className="cv-pager" aria-label="Pages"><Btn onClick={() => setPage(pg - 1)} why={pg === 0 ? 'First page.' : undefined} data-testid="cv-lore-prev">‹ PREV</Btn><span data-testid="cv-lore-page">PAGE {pg + 1} / {pages}</span><Btn onClick={() => setPage(pg + 1)} why={pg >= pages - 1 ? 'Last page.' : undefined} data-testid="cv-lore-next">NEXT ›</Btn></nav>
    {big?.img && <Modal title={big.name.toUpperCase()} wide onClose={() => setBig(null)}><div className="cv-zoomed"><img className="cv-lorebig" src={cvArt(big.img)} alt={big.name}/></div><div className="cv-modal-actions"><Btn v="primary" onClick={() => setBig(null)} data-pad-default data-testid="cv-lore-close">CLOSE</Btn></div></Modal>}
  </section>;
}
