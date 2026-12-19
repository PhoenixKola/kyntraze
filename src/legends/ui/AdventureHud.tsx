/** B50 in-duel pieces of a Fractured Paths encounter: the public rules panel, the scripted arrival / phase / finisher cues, and the result card that returns you to the map. */
import { useEffect, useState } from 'react';
import { ART } from '../content/artList';
import { CARD } from '../content/cards';
import { BOSSES, bossById } from '../adventure/data';
import { BOSS_DOWN } from '../adventure/story';
import { RULES } from '../core/types';
import { THEM, YOU, type DuelController } from '../presentation/controller';
import { artUrl } from './Card';

const bossOf = (id: string) => BOSSES.find(b => b.id === id) ?? null;

/** Always visible during an encounter: who you face, the rule that is in force, and when it will change. */
export function BossPanel({ ctl, onInspect }: { ctl: DuelController; onInspect: (card: string) => void }) {
  const adv = ctl.options.adventure, pve = ctl.view.pve; if (!adv || !pve) return null;
  const boss = bossOf(pve.boss), passive = pve.passive ? CARD[pve.passive] : null, next = adv.pve.phases?.[pve.phase] ?? null, foe = ctl.view.players[THEM];
  return <aside className={`lg-ad-boss ${boss ? 'boss' : ''}`} data-testid="lg-boss-panel" data-boss={pve.boss} data-phase={pve.phase} aria-label={`Encounter rules: ${pve.name}`}>
    {boss && ART.has(boss.art) && <span className="lg-ad-portrait" aria-hidden="true" style={{ backgroundImage: `url(${artUrl(boss.art)})` }}/>}
    <b className="name">{pve.name}</b>
    {boss && <small className="title">{boss.title}</small>}
    {pve.phases > 0 && <span className="pips" aria-label={`Phase ${pve.phase + 1} of ${pve.phases + 1}`}>{Array.from({ length: pve.phases + 1 }, (_, i) => <i key={i} className={i < pve.phase ? 'done' : i === pve.phase ? 'now' : ''}/>)}<em>PHASE {pve.phase + 1}</em></span>}
    {passive ? <button type="button" className="rule" onClick={() => onInspect(passive.id)} data-testid="lg-boss-rule"><small>RULE IN FORCE</small><b>{passive.name}</b><span>{passive.text}</span></button> : <p className="rule none"><small>NO SPECIAL RULE</small></p>}
    {next && <p className="next" data-testid="lg-boss-next">At {pve.nextAt} Core: <b>{next.name}</b> <span>{foe.core > (pve.nextAt ?? 0) ? `(${foe.core - (pve.nextAt ?? 0)} to go)` : ''}</span></p>}
  </aside>;
}

/** The scripted moment: the encounter arriving, a phase beginning, or the finisher. Animation-only; the rules have already happened. */
export function CueOverlay({ ctl }: { ctl: DuelController }) {
  const cue = ctl.cue, [shown, setShown] = useState<number | null>(null);
  useEffect(() => { if (!cue) return; setShown(cue.key); const t = window.setTimeout(() => setShown(k => (k === cue.key ? null : k)), cue.kind === 'finish' ? 2600 : cue.kind === 'arrive' ? 2800 : 2200); return () => window.clearTimeout(t); }, [cue]);
  if (!cue || shown !== cue.key) return null;
  const boss = bossOf(cue.boss), art = boss && ART.has(boss.art) ? artUrl(boss.art) : null;
  return <div key={cue.key} className={`lg-ad-cue ${cue.kind}`} data-testid="lg-cue" data-kind={cue.kind} data-finisher={boss?.finisher ?? 'fade'} role="status" aria-live="polite">
    {art && <div className="splash" style={{ backgroundImage: `url(${art})` }} aria-hidden="true"/>}
    <div className="words">
      <small>{cue.kind === 'arrive' ? 'THE GUARDIAN ARRIVES' : cue.kind === 'phase' ? 'THE ENCOUNTER CHANGES' : 'DEFEATED'}</small>
      <h2>{cue.title}</h2>
      {cue.kind === 'arrive' && boss && <p>{boss.reveal}</p>}
      {cue.kind === 'phase' && <p>{cue.text}</p>}
      {cue.kind === 'finish' && boss && <p>{BOSS_DOWN[boss.id]}</p>}
    </div>
  </div>;
}

export interface AdventureEnd { onContinue: () => void; onRetry: (() => void) | null; label: string }
/** What an encounter's result says. A tie goes to you. */
export function AdventureResult({ ctl, end }: { ctl: DuelController; end: AdventureEnd }) {
  const o = ctl.view.outcome!, won = o.winner === YOU, adv = ctl.options.adventure!, boss = bossOf(adv.pve.boss), tie = won && o.reason === 'core' && ctl.view.players[YOU].core <= 0 && ctl.view.players[THEM].core <= 0;
  return (
    <div className={`lg-overlay lg-result adv ${boss ? 'boss' : ''}`} data-pad-root="" data-testid="lg-result" data-outcome={won ? 'won' : 'lost'}>
      <section className="lg-modal" role="dialog" aria-label="Encounter result">
        <h2>{won ? (boss && !boss.optional ? 'GUARDIAN DEFEATED' : 'VICTORY') : 'DEFEAT'}</h2>
        <p>
          {won
            ? tie
              ? 'Both Cores broke at once, and the table sides with you.'
              : boss
                ? BOSS_DOWN[boss.id]
                : {
                    core: 'The echo’s Core is broken.',
                    deckout: 'The echo had no card left to draw.',
                    concede: 'The echo conceded.',
                    rounds: `Round ${RULES.rounds} ended.`,
                  }[o.reason]
            : {
                core: 'Your Core is broken. The path ends here.',
                deckout: 'You had no card left to draw. The path ends here.',
                concede: 'You gave up this encounter.',
                rounds: `Round ${RULES.rounds} ended.`,
              }[o.reason]}
        </p>
        <dl>
          <div>
            <dt>Rounds</dt>
            <dd>{ctl.view.round}</dd>
          </div>
          <div>
            <dt>Your Core</dt>
            <dd>{won ? Math.max(1, ctl.view.players[YOU].core) : 0}</dd>
          </div>
          <div>
            <dt>{adv.name}</dt>
            <dd>{Math.max(0, ctl.view.players[THEM].core)}</dd>
          </div>
        </dl>
        <div className="lg-column">
          <button type="button" className="lg-btn primary" onClick={end.onContinue} data-testid="lg-adv-continue" data-pad-default autoFocus>
            {end.label}
          </button>
          {end.onRetry && (
            <button type="button" className="lg-btn" onClick={end.onRetry} data-testid="lg-adv-retry">
              PRACTICE THIS ENCOUNTER AGAIN (UNRANKED)
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
export { bossById };
