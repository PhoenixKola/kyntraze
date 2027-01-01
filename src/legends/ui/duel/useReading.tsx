import { useEffect, useMemo, useRef } from 'react';
import { CARD, KEYWORDS, isUnitCard } from '../../content/cards';
import { deckById } from '../../content/decks';
import { lookAhead } from '../../ai/lookAhead';
import { costOf, forecast, nextForm, specsOf } from '../../core/board';
import { RULES, type Side, type SnapUnit } from '../../core/types';
import { YOU, THEM, type DuelController } from '../../presentation/controller';
import { HAND, cardAt } from '../../presentation/layout';
import { coachHint } from '../../tutorial/coach';
import { Medallion, faceOf, type TurnMode } from '../TablePieces';
import { fan, type Pt } from '../tableMath';
import { BOSSES } from '../../adventure/encounters';
import type { Duel } from './useDuel';
import type { Choices } from './useChoices';
import type { OnlineSession } from '../../net/session';
import type { AdventureEnd } from '../AdventureHud';
/** What the table tells you: predictions, prompts, hints and marks. */
export function useReading({
  duel,
  choice,
  ctl,
  online,
  adventure,
}: {
  duel: Duel;
  choice: Choices;
  ctl: DuelController;
  online: { session: OnlineSession; onTable: () => void } | undefined;
  adventure: AdventureEnd | undefined;
}) {
  const { sel, view, units, shown, me, act, dismissed, root, inspect, setBanner, held, peek } = duel;
  const { def, needSlot, targetChoices, confirmAction, champion, awakening, fusion, canAttack, playAction, ready, chosen } = choice;
  /* ------------------------------------------------------------------ predictions */
  // the chosen card once it is ready to confirm; in a window also what already waits, card or no card
  const trying = sel?.kind === 'card' && confirmAction?.type === 'play' ? confirmAction : null,
    tryKey = trying ? JSON.stringify(trying) : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: the action is rebuilt on every render; its key says when it really changes
  const ahead = useMemo(
    () => ((view.phase === 'window' && !ctl.over) || trying ? lookAhead(view, trying) : null),
    [view, tryKey, ctl.over],
  );
  const forecastNow = useMemo(() => {
    const tags = new Map<number, { hurt: number; falls: boolean; after?: number; leaves?: boolean }>();
    const add = (iid: number, hurt: number, falls: boolean) => tags.set(iid, { hurt, falls });
    const core: [number, number] = [0, 0];
    if (sel?.kind === 'attack' || (sel?.kind === 'block' && view.attack)) {
      const attackSide: Side = sel.kind === 'attack' ? YOU : THEM,
        f = forecast(
          view,
          attackSide,
          sel.kind === 'attack' ? sel.ids : view.attack!.lanes.map(l => l.attacker),
          sel.kind === 'block' ? sel.pairs : [],
        );
      core[attackSide === YOU ? THEM : YOU] = f.core;
      for (const l of f.lanes)
        if (l.blocker !== null) {
          add(l.blocker, l.blockerHurt, l.blockerFalls);
          add(l.attacker, l.attackerHurt, l.attackerFalls);
        }
    } else if (ahead && (view.phase === 'window' || peek)) {
      core[YOU] = ahead.core[0];
      core[THEM] = ahead.core[1];
      for (const c of ahead.units)
        tags.set(c.iid, {
          hurt: c.fate === 'falls' ? Math.max(c.hurt, c.health[0]) : c.fate === 'leaves' ? 0 : c.health[0] - c.health[1],
          falls: c.fate === 'falls',
          leaves: c.fate === 'leaves',
          after: c.health[1],
        });
    } else return null;
    return { tags, core };
  }, [sel, view, ahead, peek]);

  /* ------------------------------------------------------------------ board pieces */
  // each side's champion card as it first reached the board, for the result face-off (a destroyed champion is no longer on the final board)
  const standing = units.find(u => u.owner === YOU && CARD[u.card].kind === 'champion'),
    mine = { hero: standing ? CARD[standing.card].hero! : ctl.deck.heroes[0], stage: standing?.form ?? 0 };
  const seenChamp = useRef<[string | null, string | null]>([null, null]);
  for (const u of units) if (CARD[u.card].kind === 'champion') seenChamp.current[u.owner] = u.def;
  /** the champion that won, in its last form; before any champion was summoned, the one that leads the deck */
  const stood = (winner: Side | null) =>
    (winner === THEM ? seenChamp.current[THEM] : null) ?? seenChamp.current[YOU] ?? `${ctl.deck.heroes[0]}_champion`;
  const lanes =
    sel?.kind === 'attack'
      ? sel.ids.map(attacker => ({ attacker, blocker: null as number | null }))
      : sel?.kind === 'block' && view.attack
        ? view.attack.lanes.map(l => ({ attacker: l.attacker, blocker: sel.pairs.find(p => p[0] === l.attacker)?.[1] ?? null }))
        : (shown.attack?.lanes ?? []);
  const marksOf = (x: SnapUnit) => (['brand', 'trace', 'oath', 'weight'] as const).filter(m => x.marks[m]);
  /** the waiting cards aimed at a unit, newest first */
  const aimedAt = (x: SnapUnit) => [...shown.stack].reverse().filter(i => i.targets.includes(`u:${x.iid}`));
  const title = (x: SnapUnit) =>
    `${x.owner === YOU ? 'Your' : 'Enemy'} ${CARD[x.def].name}, ${x.attack} attack, ${x.health} health${Object.keys(x.keywords)
      .map(k => `, ${k}`)
      .join('')}${x.guard ? `, guard ${x.guard}` : ''}${marksOf(x)
      .map(m => `, ${KEYWORDS[m].name} ${x.marks[m]}`)
      .join('')}${x.exhausted ? ', exhausted' : ''}${aimedAt(x)
      .map(i => `, targeted by ${i.side === YOU ? 'your' : 'the opponent’s'} ${CARD[i.inst.card].name}`)
      .join('')}`;
  const prompt = (() => {
    if (online && view.phase === 'mulligan' && me.mulliganed && !ctl.over)
      return `Waiting for ${online.session.foe} to choose an opening hand`;
    if (ctl.over || view.phase === 'mulligan') return '';
    if (!act)
      return online
        ? `Waiting for ${online.session.foe}`
        : ctl.thinking
          ? ctl.thought
            ? `${ctl.foeName}: ${ctl.thought.toLowerCase()}…`
            : `${ctl.foeName} is thinking…`
          : '';
    if (def && sel?.kind === 'card') {
      if (needSlot && sel.slot === null) return `Choose a slot for ${def.name}`;
      const specs = specsOf(def);
      if (targetChoices.length && sel.targets.length < specs.length)
        return `Choose ${specs[Math.min(sel.targets.length, specs.length - 1)].label}`;
      return confirmAction ? (targetChoices.length ? 'Confirm, or add another target' : `Confirm ${def.name}`) : 'No legal choice: cancel';
    }
    if (sel?.kind === 'attack') return 'Choose attackers, then confirm';
    if (sel?.kind === 'grow')
      return sel.action.type === 'awaken'
        ? `Awaken ${champion ? CARD[champion.card].name.split(',')[0] : ''} now? Progress starts again`
        : `Fuse now? Once per duel, for this round and ${RULES.overdrive} more`;
    if (view.phase === 'block') return 'Defend: pick an attacker, then your blocker';
    if (view.phase === 'window')
      return view.stack.length ? 'Answer with a Reactive Technique, or let it resolve' : 'Answer the attack, or let it resolve';
    return ctl.lastPass === THEM
      ? `${ctl.foeName} passed. Passing now ends the round`
      : awakening
        ? 'Your champion can awaken'
        : fusion
          ? 'Fusion is ready'
          : canAttack
            ? 'Your turn: play a card, attack or pass'
            : 'Your turn: play a card or pass';
  })();
  const needPick = !!playAction && !confirmAction,
    turn: { mode: TurnMode; title: string; cost?: number; note?: string; label: string } | null =
      sel?.kind === 'grow' && champion
        ? sel.action.type === 'awaken'
          ? { mode: 'grow', title: 'AWAKEN', cost: nextForm(champion)?.cost, label: 'Awaken' }
          : { mode: 'grow', title: 'FUSE', cost: RULES.fusion, label: 'Fuse' }
        : playAction && def && needPick
          ? {
              mode: 'choose',
              title: needSlot && sel?.kind === 'card' && sel.slot === null ? 'PICK A SLOT' : 'PICK A TARGET',
              label: 'Choose on the table first',
            }
          : playAction && def
            ? {
                mode: 'play',
                title: isUnitCard(def) ? 'SUMMON' : def.kind === 'technique' ? 'CAST' : 'PLAY',
                cost: costOf(view, YOU, def),
                label: `Play ${def.name}`,
              }
            : sel?.kind === 'attack'
              ? { mode: 'attack', title: 'ATTACK', note: `WITH ${sel.ids.length}`, label: `Attack with ${sel.ids.length}` }
              : sel?.kind === 'block'
                ? sel.pairs.length
                  ? { mode: 'block', title: 'BLOCK', note: `WITH ${sel.pairs.length}`, label: `Block with ${sel.pairs.length}` }
                  : { mode: 'block', title: 'NO BLOCKS', label: 'Do not block' }
                : null;
  const passing: { mode: TurnMode; title: string } =
    view.phase === 'window'
      ? { mode: 'answer', title: 'LET IT RESOLVE' }
      : ctl.lastPass === THEM
        ? { mode: 'end', title: 'END ROUND' }
        : { mode: 'pass', title: 'PASS' };
  const hint = !ctl.run && ctl.settings.coach && act && !ctl.over ? coachHint(view, { opponentPassed: ctl.lastPass === THEM }) : null,
    shownHint = hint && !dismissed.includes(hint.id) ? hint : null;
  useEffect(() => {
    const ids = ctl.run && !ctl.run.finished ? (ctl.run.step.focus?.(ctl.view) ?? []) : [],
      els = ids.map(id => root.current?.querySelector(`[data-testid="${id}"]`)).filter((e): e is Element => !!e);
    els.forEach(e => e.classList.add('lg-pulse'));
    return () => els.forEach(e => e.classList.remove('lg-pulse'));
  });
  const focusCard = inspect?.iid !== undefined && sel?.kind === 'card' && sel.iid === inspect.iid ? null : inspect;

  // the order in which cards were dealt into the hand; kept, so a redraw never cuts a card's deal short
  const fresh = useRef(new Map<number, number>()).current;
  if (view.phase !== 'mulligan') {
    let n = 0;
    for (const c of me.hand) if (!fresh.has(c.iid)) fresh.set(c.iid, n++);
  }
  const lastRound = useRef(0),
    wasAct = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: announces a change of round or turn, with what is true at that moment
  useEffect(() => {
    if (ctl.over || view.phase === 'mulligan') return;
    let next: { title: string; sub: string } | null = null;
    if (shown.round > 0 && shown.round !== lastRound.current) {
      lastRound.current = shown.round;
      next = { title: `ROUND ${shown.round}`, sub: shown.token === YOU ? 'You hold the attack' : 'The opponent holds the attack' };
    } else if (act && !wasAct.current && view.phase === 'main') next = { title: 'YOUR TURN', sub: '' };
    wasAct.current = act;
    if (next && ctl.settings.speed !== 'instant') {
      const key = Date.now();
      setBanner({ key, ...next });
      // never cancelled: acting within that time must not leave the banner standing
      window.setTimeout(() => setBanner(b => (b?.key === key ? null : b)), 1500);
    }
  }, [shown.round, act, view.phase, ctl.over]);

  const boss = adventure && view.pve ? BOSSES.find(b => b.id === view.pve!.boss) : null,
    fieldHero = (side: Side) => {
      const c = units.find(x => x.owner === side && CARD[x.card].kind === 'champion');
      return c ? CARD[c.card].hero! : null;
    },
    foeUnit = ctl.options.adventure?.pve.arrive?.unit.card ?? ctl.options.adventure?.pve.start?.[0]?.card ?? null,
    foeHero = boss ? null : (fieldHero(THEM) ?? (online || adventure ? null : (deckById(ctl.opponent)?.heroes[0] ?? null)));
  const foeFace = faceOf(foeHero, boss?.art, foeUnit);
  const seat = (side: Side) => {
    const threat = Math.max(0, forecastNow?.core[side] ?? 0);
    return (
      <Medallion
        side={side}
        seat={shown.players[side]}
        name={side === YOU ? 'YOU' : online ? online.session.foe : ctl.foeName}
        face={side === YOU ? faceOf(ctl.deck.heroes[0]) : foeFace}
        token={shown.token === side ? (shown.tokenUsed ? 'spent' : 'ready') : null}
        threat={threat}
        lethal={threat > 0 && threat >= view.players[side].core}
      />
    );
  };
  const chest = (x: SnapUnit): Pt => {
    const c = cardAt(x.owner, x.slot);
    return { x: c.x, y: c.y - 24 * c.scale };
  };
  const refPoint = (ref: string): Pt | null => {
    const x = units.find(y => ref === `u:${y.iid}`);
    return x ? chest(x) : ref.startsWith('s:') ? { x: 1098, y: 96 } : null;
  };
  const aim = ((): { from: Pt; legal: Record<string, Pt>; tone: string } | null => {
    const legal = (refs: string[]) => Object.fromEntries(refs.map(r => [r, refPoint(r)]).filter((e): e is [string, Pt] => !!e[1]));
    if (held?.kind === 'unit') {
      const x = units.find(y => y.iid === held.iid);
      return x
        ? {
            from: chest(x),
            legal: sel?.kind === 'block' ? legal((view.attack?.lanes ?? []).map(l => `u:${l.attacker}`)) : {},
            tone: sel?.kind === 'block' ? 'guard' : 'strike',
          }
        : null;
    }
    if (sel?.kind === 'block' && sel.pick !== null) {
      const x = units.find(y => y.iid === sel.pick);
      return x ? { from: chest(x), legal: legal(ready.map(i => `u:${i}`)), tone: 'guard' } : null;
    }
    if (sel?.kind !== 'card' || !targetChoices.length || confirmAction) return null;
    const i = me.hand.findIndex(c => c.iid === sel.iid),
      f = fan(i, me.hand.length);
    return {
      from: sel.slot === null ? { x: f.x + HAND.w / 2, y: f.y } : { x: cardAt(YOU, sel.slot).x, y: cardAt(YOU, sel.slot).y - 20 },
      legal: legal(targetChoices),
      tone: 'cast',
    };
  })();
  const ghostCard = held?.kind === 'card' && chosen && (needSlot || !specsOf(CARD[chosen.card]).length) ? chosen : null;
  return {
    foeHero,
    foeFace,
    seat,
    lanes,
    forecastNow,
    ahead,
    trying,
    aimedAt,
    title,
    marksOf,
    ghostCard,
    fresh,
    turn,
    passing,
    shownHint,
    aim,
    prompt,
    focusCard,
    mine,
    stood,
  };
}
export type Reading = ReturnType<typeof useReading>;
