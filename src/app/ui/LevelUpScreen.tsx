import { systemReducedMotion } from '../../core/format';
import { legendArt } from '../../b22/artIcons';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { OfferCard, OwnedUpgrade } from '../../bridge/UiSnapshot';
import { CATEGORIES, RARITY_LABEL, type UpgradeId } from '../../content/upgrades';
import { usePad } from './Chrome';
import { BuildStrip } from './BuildStrip';
import { ASSET_BASE } from '../assetBase';
import type { AscCard } from '../../bridge/ascView';
import '../levelup.css';

interface Props {
  hint?: (slot: OfferCard['slot']) => string | null;
  legend?: AscCard | null;
  onLegend?: (id: string) => void;
  level: number;
  reward?: boolean /** the boss this reward is for */;
  beaten?: string /** the hero choosing, on a shared screen */;
  who?: string;
  cards: OfferCard[];
  owned: OwnedUpgrade[];
  onChoose: (id: UpgradeId) => void;
  rerolls?: number;
  banishes?: number;
  onReroll?: () => void;
  onBanish?: (id: UpgradeId) => void;
}

function Card({ c, i, onChoose, hint }: { c: OfferCard; i: number; onChoose: (id: UpgradeId) => void; hint: string | null }) {
  const cat = CATEGORIES[c.category],
    catName = c.catName ?? cat.name;
  return (
    <button
      type="button"
      className={`lu-card rarity-${c.rarity}`}
      onClick={() => onChoose(c.id)}
      data-testid={`upgrade-${c.id}`}
      data-pad-default={i === 0 ? '' : undefined}
      aria-label={`${c.name}. ${RARITY_LABEL[c.rarity]} ${catName} upgrade. ${c.blurb}${hint ? ` (${hint})` : ''} ${c.label} ${c.before} to ${c.after}.${c.recipe ? ` Legendary recipe ${c.recipe.name}, ${c.recipe.have} of ${c.recipe.need}.` : ''}`}
    >
      <span className="lu-art" aria-hidden="true" />
      <i className="lu-key" aria-hidden="true">
        {i + 1}
      </i>
      <span className="lu-pic" aria-hidden="true">
        <img src={`${ASSET_BASE}ui/upgrades/lg/${c.id}.webp`} alt="" draggable={false} />
      </span>
      <span className="lu-tag">
        <b>{RARITY_LABEL[c.rarity]}</b>
        {catName}
      </span>
      <strong className="lu-name">{c.name}</strong>
      <span className="lu-blurb">
        {c.blurb}
        {hint && <b> ({hint})</b>}
      </span>
      {c.recipe && (
        <span className={`lu-recipe ${c.recipe.have >= c.recipe.need ? 'full' : ''}`} data-testid={`recipe-${c.id}`}>
          <b>{c.recipe.name}</b>
          {c.recipe.have >= c.recipe.need ? 'Recipe complete' : `Recipe ${c.recipe.have} of ${c.recipe.need}`}
        </span>
      )}
      <span className="lu-stat">
        <i>{c.label}</i>
        <b>
          {c.before}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12h15M13 5l7 7-7 7" />
          </svg>
          <em>{c.after}</em>
        </b>
      </span>
      <span className="lu-pips" aria-hidden="true">
        {Array.from({ length: c.max }, (_, k) => (
          <i key={k} className={k < c.stack ? 'on' : k === c.stack ? 'next' : ''} />
        ))}
        <small>{c.stack === 0 ? 'NEW' : `${c.stack + 1} / ${c.max}`}</small>
      </span>
    </button>
  );
}

const EXIT_MS = 300;
export function LevelUpScreen({
  hint,
  legend,
  onLegend,
  level,
  reward,
  beaten,
  who,
  cards,
  owned,
  onChoose: choose,
  rerolls = 0,
  banishes = 0,
  onReroll,
  onBanish,
}: Props) {
  const isPad = usePad();
  const [pick, setPick] = useState<UpgradeId | null>(null),
    timer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const offerKey = cards.map(c => c.id).join(',');
  useEffect(() => {
    window.clearTimeout(timer.current);
    setPick(null);
  }, [offerKey, level]); // a new offer (the next fighter's, or a reroll) is never stuck in the previous pick's exit state
  const onChoose = useCallback(
    (id: UpgradeId) => {
      // play the exit first, then hand the choice to the game (one choice only)
      if (pick) return;
      setPick(id);
      const reduce = systemReducedMotion();
      timer.current = window.setTimeout(() => choose(id), reduce ? 0 : EXIT_MS);
    },
    [pick, choose],
  );
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const n = Number(e.key);
      if (e.key.toLowerCase() === 'r' && rerolls > 0 && !pick) {
        e.preventDefault();
        onReroll?.();
        return;
      }
      const shifted = /^Digit[1-9]$/.test(e.code) ? Number(e.code.slice(5)) : 0; // Shift+1..3 banishes that card
      if (e.shiftKey && shifted >= 1 && shifted <= cards.length && banishes > 0 && !pick) {
        e.preventDefault();
        onBanish?.(cards[shifted - 1].id);
        return;
      }
      if (n >= 1 && n <= cards.length && !e.shiftKey) {
        e.preventDefault();
        onChoose(cards[n - 1].id);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [cards, onChoose, rerolls, banishes, onReroll, onBanish, pick]);
  const hasTools = rerolls > 0 || banishes > 0;
  return (
    <div className={`overlay lu ${pick ? 'leaving' : ''}`} data-testid="level-up">
      <section className="lu-in" role="dialog" aria-modal="true" aria-labelledby="level-title">
        <header className="lu-head">
          <p className="lu-kick">
            {who && <b>{who} · </b>}
            {reward ? (beaten ? `${beaten} DEFEATED` : 'BOSS REWARD') : `LEVEL ${level}`}
          </p>
          <h2 id="level-title">{reward ? 'CLAIM YOUR SPOILS' : 'CHOOSE YOUR EVOLUTION'}</h2>
        </header>
        <div className={`lu-row n${cards.length + (legend ? 1 : 0)}`} role="group" aria-label="Upgrade choices">
          {cards.map((c, i) => (
            <div
              key={c.id}
              className={`lu-slot ${pick === c.id ? 'picked' : ''}`}
              style={
                { '--i': i, '--c': CATEGORIES[c.category].color, '--art': `url(${ASSET_BASE}ui/cards/${c.category}.webp)` } as CSSProperties
              }
            >
              <Card c={c} i={i} onChoose={onChoose} hint={hint?.(c.slot) ?? null} />
              {banishes > 0 && (
                <button
                  type="button"
                  className="lu-ban"
                  onClick={() => onBanish?.(c.id)}
                  data-testid={`lv-banish-${i}`}
                  aria-label={`Banish ${c.name}`}
                  title="Never offer this card again in this run"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 4l16 16M20 4L4 20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                  Banish
                </button>
              )}
            </div>
          ))}
          {legend && (
            <div className="lu-slot" style={{ '--i': cards.length } as CSSProperties}>
              <button type="button" className="lu-card legend" onClick={() => onLegend?.(legend.id)} data-testid={`legend-${legend.id}`}>
                <span className="lu-art" aria-hidden="true" />
                <span className="lu-pic" aria-hidden="true">
                  <img src={`${ASSET_BASE}art/b22/${legendArt(legend.id)}.png`} alt="" draggable={false} />
                </span>
                <span className="lu-tag">{legend.sub}</span>
                <strong className="lu-name">{legend.name}</strong>
                {legend.lines.map((l, k) => (
                  <span key={k} className="lu-blurb">
                    {l}
                  </span>
                ))}
              </button>
            </div>
          )}
        </div>
        <div className="lu-end">
          {hasTools && (
            <div className="lu-tools" data-testid="lv-tools">
              {rerolls > 0 && (
                <button type="button" className="lu-re" onClick={() => onReroll?.()} data-testid="lv-reroll">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 5V2L7 6l5 4V7a5 5 0 11-5 5H5a7 7 0 107-7z" fill="currentColor" />
                  </svg>
                  <span>Reroll</span>
                  <b>{rerolls}</b>
                  {!isPad && <kbd aria-hidden="true">R</kbd>}
                </button>
              )}
              {banishes > 0 && (
                <span className="lu-left">
                  {banishes} {banishes === 1 ? 'banish' : 'banishes'} left
                </span>
              )}
            </div>
          )}
          <div className="lu-foot">
            <BuildStrip owned={owned} title="Your build" />
          </div>
        </div>
      </section>
    </div>
  );
}
