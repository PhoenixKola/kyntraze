/** The duel: one Phaser canvas for the holograms between two layers of real HTML (the cards on the table below, every control and number above). */
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { LgClose as ModalX } from './Kit';
import { ART } from '../content/artList';
import { CARD, KEYWORDS, isUnitCard } from '../content/cards';
import { deckCards } from '../content/decks';
import { think } from '../ai/brain';
import { championActions, legalActions, clashes, costOf, forecast, landed, nextForm, playsFor, problem, specsOf, stats, targetsFor, unitsOf } from '../core/board';
import { RULES, type Action, type HeroId, type Side, type SnapUnit } from '../core/types';
import { YOU, THEM, type DuelController } from '../presentation/controller';
import { LegendsScene } from '../presentation/LegendsScene';
import { CARD_H, CARD_W, SH, SW, cardAt, coreAt, deckAt, fieldAt } from '../presentation/layout';
import type { Settings } from '../save/save';
import { CardArt, CardFace, artUrl, keywordsIn, kindLabel } from './Card';
import { Chain, Tracker } from './Champions';
import { CoachHint, LessonCoach } from './Coach';
import { LessonComplete, type LessonEnd } from './Academy';
import { LegendsOptions, Rules } from './Panels';
import { coachHint } from '../tutorial/coach';
import { AdventureResult, BossPanel, CueOverlay, type AdventureEnd } from './AdventureHud';
import { OnlineBar, OnlineResult } from './OnlineHud';
import { Dialog, Ic, Medal, lgArt } from './Kit';
import type { OnlineSession } from '../net/session';

type Sel = null | { kind: 'card'; iid: number; slot: number | null; targets: string[] } | { kind: 'attack'; ids: number[] } | { kind: 'block'; pairs: [number, number][]; pick: number | null } | { kind: 'grow'; action: Extract<Action, { type: 'awaken' | 'fuse' }> };
interface Inspect { card: string; unit?: SnapUnit }
/** drifting motes of the table's ambience: fixed positions, sizes and timings so a render never reshuffles them */
const MOTES: CSSProperties[] = Array.from({ length: 18 }, (_, i) => ({ left: `${(i * 53 + 11) % 97}%`, top: `${(i * 37 + 23) % 90}%`, width: `calc(${10 + (i * 7) % 16} * var(--u))`, animationDuration: `${14 + (i * 5) % 17}s`, animationDelay: `${-(i * 3) % 19}s`, opacity: 0.25 + (i % 4) * 0.12 }));
const u = (n: number) => `calc(${Math.round(n * 10) / 10} * var(--u))`;
const box = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: u(x - w / 2), top: u(y - h / 2), width: u(w), height: u(h) });

export function DuelScreen({
  ctl,
  onSettings,
  onRematch,
  onLeave,
  onChangeDeck,
  lesson,
  adventure,
  online,
}: {
  /** set during an online friend duel */ online?: { session: OnlineSession; onTable: () => void };
  ctl: DuelController;
  onSettings: (s: Settings) => void;
  onRematch: () => void;
  onLeave: () => void;
  onChangeDeck: () => void;
  /** set while a lesson is being taught */ lesson?: LessonEnd;
  /** set during a Fractured Paths encounter */ adventure?: AdventureEnd;
}) {
  useSyncExternalStore(ctl.subscribe, () => ctl.version);
  const view = ctl.view,
    shown = ctl.shown,
    act = ctl.canAct,
    me = view.players[YOU];
  const [dismissed, setDismissed] = useState<string[]>([]),
    [sel, setSel] = useState<Sel>(null),
    [inspect, setInspect] = useState<Inspect | null>(null),
    [menu, setMenu] = useState<null | 'pause' | 'rules' | 'options'>(null),
    [swap, setSwap] = useState<number[]>([]),
    [conceding, setConceding] = useState(false),
    [chain, setChain] = useState<null | { side: Side; hero: HeroId }>(null),
    [history, setHistory] = useState(false),
    [banner, setBanner] = useState<{ key: number; title: string; sub: string } | null>(null);
  const host = useRef<HTMLDivElement>(null),
    root = useRef<HTMLElement>(null);
  // each hero brings its own table; the shared one stands in if that painting is missing
  const home = `arena_${ctl.deck.heroes[0]}`,
    arena = ART.has(home) ? home : 'arena';
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mine = deckCards(ctl.deck).filter(c => CARD[c].actor);
    const game = makeGame({
      type: Phaser.AUTO,
      parent: el,
      width: SW,
      height: SH,
      transparent: true,
      pixelArt: false,
      antialias: true,
      scale: { mode: Phaser.Scale.FIT },
      scene: [new LegendsScene(ctl, [...new Set(mine)])],
      input: { keyboard: false, gamepad: false, mouse: false, touch: false },
      audio: { noAudio: true },
      banner: false,
      fps: { smoothStep: false },
    });
    if (import.meta.env.DEV) (window as unknown as { __LG_QA__?: unknown }).__LG_QA__ = { ctl, game, net: online?.session.net ?? null, think, legalActions };
    return () => {
      delete (window as unknown as { __LG_QA__?: unknown }).__LG_QA__;
      game.destroy(true);
    };
  }, [ctl]);
  // a selection never survives the position it was made for; blocking starts selected
  useEffect(() => {
    setSel(ctl.view.phase === 'block' && ctl.view.priority === YOU ? { kind: 'block', pairs: [], pick: null } : null);
    setInspect(null);
  }, [ctl, view.revision]);

  /* ------------------------------------------------------------------ what can be chosen */
  const playable = useMemo(
    () => new Set(act && view.phase !== 'mulligan' ? me.hand.filter(c => playsFor(view, YOU, c.iid).length).map(c => c.iid) : []),
    [act, view, me],
  );
  const chosen = sel?.kind === 'card' ? (me.hand.find(c => c.iid === sel.iid) ?? null) : null,
    def = chosen ? CARD[chosen.card] : null;
  const needSlot = !!def && isUnitCard(def),
    plays = useMemo(() => (chosen ? playsFor(view, YOU, chosen.iid) : []), [view, chosen]);
  const slotChoices = new Set(needSlot ? plays.map(p => (p.type === 'play' ? p.slot! : -1)) : []);
  const targetChoices: string[] = (() => {
    if (!def || sel?.kind !== 'card') return [];
    const specs = specsOf(def);
    if (!specs.length || (needSlot && sel.slot === null)) return [];
    const last = specs.length - 1,
      max = last + (specs[last].max ?? 1);
    if (sel.targets.length >= max) return [];
    return targetsFor(view, YOU, specs[Math.min(sel.targets.length, last)]).filter(t => !sel.targets.includes(t));
  })();
  const playAction: Action | null =
    sel?.kind === 'card' ? { type: 'play', side: YOU, card: sel.iid, targets: sel.targets, ...(sel.slot === null ? {} : { slot: sel.slot }) } : null;
  const ready = unitsOf(view, YOU)
    .filter(x => !x.exhausted)
    .map(x => x.iid);
  const canAttack = act && view.phase === 'main' && view.token === YOU && !view.tokenUsed && ready.length > 0;
  const growth = useMemo(() => (act && view.phase === 'main' ? championActions(view, YOU) : []) as Extract<Action, { type: 'awaken' | 'fuse' }>[], [act, view]);
  const champion = sel?.kind === 'grow' ? (unitsOf(view, YOU).find(x => x.iid === sel.action.unit) ?? null) : null,
    awakening = growth.find(a => a.type === 'awaken'),
    fusion = growth.find(a => a.type === 'fuse');
  const confirmAction: Action | null = !act
    ? null
    : sel?.kind === 'grow'
      ? sel.action
      : playAction
        ? problem(view, playAction)
          ? null
          : playAction
        : sel?.kind === 'attack'
          ? sel.ids.length
            ? { type: 'attack', side: YOU, attackers: sel.ids }
            : null
          : sel?.kind === 'block'
            ? { type: 'block', side: YOU, blocks: sel.pairs }
            : null;
  const canPass = act && (view.phase === 'main' || view.phase === 'window');
  const confirm = useCallback(() => {
    if (confirmAction) {
      if (!ctl.act(confirmAction)) setSel(null);
    }
  }, [ctl, confirmAction]);
  const pass = () => {
    if (canPass) {
      setSel(null);
      ctl.act({ type: 'pass', side: YOU });
    }
  };
  const cancel = () => {
    if (sel?.kind === 'block') setSel({ kind: 'block', pairs: [], pick: null });
    else setSel(null);
  };

  const pickCard = (iid: number) => {
    if (!playable.has(iid)) {
      const c = me.hand.find(x => x.iid === iid)!;
      setInspect({ card: c.card });
      ctl.refuse(whyNot(iid), c.card);
      return;
    }
    ctl.notice = '';
    setSel(s =>
      s?.kind === 'card' && s.iid === iid
        ? view.phase === 'block'
          ? { kind: 'block', pairs: [], pick: null }
          : null
        : { kind: 'card', iid, slot: null, targets: [] },
    );
  };
  function whyNot(iid: number): string {
    const c = me.hand.find(x => x.iid === iid)!,
      card = CARD[c.card];
    if (view.phase === 'mulligan') return '';
    if (!act) return 'Wait for your turn';
    const slot = me.units.findIndex(x => !x),
      base = problem(view, { type: 'play', side: YOU, card: iid, targets: [], ...(isUnitCard(card) ? { slot: Math.max(0, slot) } : {}) });
    if (base && !/target/i.test(base)) return base;
    return 'No legal target right now';
  }
  const pickUnit = (unit: SnapUnit) => {
    setInspect({ card: unit.def, unit });
    const ref = `u:${unit.iid}`;
    if (sel?.kind === 'card') {
      if (targetChoices.includes(ref)) setSel({ ...sel, targets: [...sel.targets, ref] });
      else if (sel.targets.includes(ref)) setSel({ ...sel, targets: sel.targets.filter(t => t !== ref) });
      return;
    }
    if (sel?.kind === 'attack') {
      if (unit.owner === YOU && ready.includes(unit.iid))
        setSel({ kind: 'attack', ids: sel.ids.includes(unit.iid) ? sel.ids.filter(i => i !== unit.iid) : [...sel.ids, unit.iid] });
      return;
    }
    if (sel?.kind === 'block' && view.attack) {
      const attacking = view.attack.lanes.some(l => l.attacker === unit.iid);
      if (attacking) {
        setSel(
          sel.pairs.some(p => p[0] === unit.iid) ? { ...sel, pairs: sel.pairs.filter(p => p[0] !== unit.iid), pick: unit.iid } : { ...sel, pick: unit.iid },
        );
        return;
      }
      if (unit.owner !== YOU || unit.exhausted) return;
      if (sel.pairs.some(p => p[1] === unit.iid)) {
        setSel({ ...sel, pairs: sel.pairs.filter(p => p[1] !== unit.iid) });
        return;
      }
      const lane = sel.pick ?? view.attack.lanes.find(l => !sel.pairs.some(p => p[0] === l.attacker))?.attacker;
      if (lane === undefined) return;
      setSel({ kind: 'block', pairs: [...sel.pairs.filter(p => p[0] !== lane), [lane, unit.iid]], pick: null });
      return;
    }
  };
  const pickStack = (id: number) => {
    const ref = `s:${id}`;
    if (sel?.kind === 'card' && targetChoices.includes(ref)) setSel({ ...sel, targets: [ref] });
  };

  /* ------------------------------------------------------------------ keyboard */
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      if (chain) setChain(null);
      else if (menu) {
        setMenu(menu === 'pause' ? null : 'pause');
        setConceding(false);
      } else if (sel && !(sel.kind === 'block' && !sel.pairs.length)) cancel();
      else if (!ctl.over) setMenu('pause');
      return;
    }
    if (chain || menu || history || ctl.over || view.phase === 'mulligan') return;
    const focused = document.activeElement instanceof HTMLButtonElement;
    if (k === 'enter' && !focused) {
      e.preventDefault();
      confirm();
    } else if (k === 'p') pass();
    else if (k === 's') ctl.skip();
    else if (k === 'a' && canAttack) setSel({ kind: 'attack', ids: ready });
    else if (k === 'w' && awakening) setSel({ kind: 'grow', action: awakening });
    else if (k === 'f' && fusion) setSel({ kind: 'grow', action: fusion });
    else if (/^[1-8]$/.test(k)) {
      const c = me.hand[Number(k) - 1];
      if (c) pickCard(c.iid);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // the next decision is always one Enter away
  useEffect(() => {
    if ((sel?.kind === 'card' || sel?.kind === 'grow') && confirmAction) root.current?.querySelector<HTMLElement>('[data-testid="lg-confirm"]')?.focus();
  }, [sel, confirmAction]);

  /* ------------------------------------------------------------------ predictions */
  const forecastNow = useMemo(() => {
    const tags = new Map<number, { hurt: number; falls: boolean }>();
    let core = 0;
    let side: Side = THEM;
    const add = (iid: number, hurt: number, falls: boolean) => tags.set(iid, { hurt, falls });
    if (sel?.kind === 'attack' || (sel?.kind === 'block' && view.attack)) {
      const attackSide: Side = sel.kind === 'attack' ? YOU : THEM,
        f = forecast(view, attackSide, sel.kind === 'attack' ? sel.ids : view.attack!.lanes.map(l => l.attacker), sel.kind === 'block' ? sel.pairs : []);
      core = f.core;
      side = attackSide === YOU ? THEM : YOU;
      for (const l of f.lanes)
        if (l.blocker !== null) {
          add(l.blocker, l.blockerHurt, l.blockerFalls);
          add(l.attacker, l.attackerHurt, l.attackerFalls);
        }
    } else if (view.phase === 'window' && view.attack) {
      side = view.attack.side === YOU ? THEM : YOU;
      for (const c of clashes(view)) {
        core += c.toCore;
        if (c.blocker !== null)
          for (const [id, amount] of [
            [c.blocker, c.toBlocker],
            [c.attacker, c.toAttacker],
          ] as const) {
            const x = unitsOf(view, 0)
                .concat(unitsOf(view, 1))
                .find(y => y.iid === id)!,
              hurt = landed(x, amount);
            add(id, hurt, hurt >= stats(view, x).health);
          }
      }
    } else return null;
    return { tags, core, side, lethal: core >= view.players[side].core };
  }, [sel, view]);

  /* ------------------------------------------------------------------ board pieces */
  const units = shown.players.flatMap(p => p.units).filter((x): x is SnapUnit => !!x);
  // each side's champion card as it first reached the board, for the result face-off (a destroyed champion is no longer on the final board)
  const seenChamp = useRef<[string | null, string | null]>([null, null]);
  for (const u of units) if (CARD[u.card].kind === 'champion' && !seenChamp.current[u.owner]) seenChamp.current[u.owner] = u.card;
  const lanes =
    sel?.kind === 'attack'
      ? sel.ids.map(attacker => ({ attacker, blocker: null as number | null }))
      : sel?.kind === 'block' && view.attack
        ? view.attack.lanes.map(l => ({ attacker: l.attacker, blocker: sel.pairs.find(p => p[0] === l.attacker)?.[1] ?? null }))
        : (shown.attack?.lanes ?? []);
  const spot = (iid: number) => {
    const x = units.find(y => y.iid === iid);
    return x ? cardAt(x.owner, x.slot) : null;
  };
  const marksOf = (x: SnapUnit) => (['brand', 'trace', 'oath', 'weight'] as const).filter(m => x.marks[m]);
  const title = (x: SnapUnit) =>
    `${x.owner === YOU ? 'Your' : 'Enemy'} ${CARD[x.def].name}, ${x.attack} attack, ${x.health} health${Object.keys(x.keywords)
      .map(k => `, ${k}`)
      .join('')}${x.guard ? `, guard ${x.guard}` : ''}${marksOf(x)
      .map(m => `, ${KEYWORDS[m].name} ${x.marks[m]}`)
      .join('')}${x.exhausted ? ', exhausted' : ''}`;
  const prompt = (() => {
    if (online && view.phase === 'mulligan' && me.mulliganed && !ctl.over) return `Waiting for ${online.session.foe} to choose an opening hand`;
    if (ctl.over || view.phase === 'mulligan') return '';
    if (!act)
      return online
        ? `Waiting for ${online.session.foe}`
        : ctl.thinking
          ? ctl.thought
            ? `Opponent: ${ctl.thought.toLowerCase()}…`
            : 'Opponent is thinking…'
          : '';
    if (def && sel?.kind === 'card') {
      if (needSlot && sel.slot === null) return `Choose a slot for ${def.name}`;
      const specs = specsOf(def);
      if (targetChoices.length && sel.targets.length < specs.length) return `Choose ${specs[Math.min(sel.targets.length, specs.length - 1)].label}`;
      return confirmAction ? (targetChoices.length ? 'Confirm, or add another target' : `Confirm ${def.name}`) : 'No legal choice: cancel';
    }
    if (sel?.kind === 'attack') return 'Choose attackers, then confirm';
    if (sel?.kind === 'grow')
      return sel.action.type === 'awaken'
        ? `Awaken ${champion ? CARD[champion.card].name.split(',')[0] : ''} now? Progress starts again`
        : 'Fuse now? Once per duel, until the next round ends';
    if (view.phase === 'block') return 'Defend: pick an attacker, then your blocker';
    if (view.phase === 'window') return view.stack.length ? 'Answer with a Reactive Technique, or let it resolve' : 'Answer the attack, or let it resolve';
    return ctl.lastPass === THEM
      ? 'Opponent passed. Passing now ends the round'
      : awakening
        ? 'Your champion can awaken'
        : fusion
          ? 'Fusion is ready'
          : canAttack
            ? 'Your turn: play a card, attack or pass'
            : 'Your turn: play a card or pass';
  })();
  const growLabel =
    sel?.kind !== 'grow' || !champion ? '' : sel.action.type === 'awaken' ? `AWAKEN · ${nextForm(champion)?.cost ?? ''}` : `FUSE · ${RULES.fusion}`;
  const confirmLabel = growLabel
    ? growLabel
    : playAction && def && !confirmAction && sel?.kind === 'card' && targetChoices.length
      ? 'CHOOSE A TARGET ON THE TABLE'
      : playAction && def
        ? `${isUnitCard(def) ? 'SUMMON' : def.kind === 'technique' ? 'CAST' : 'PLAY'} · ${costOf(view, YOU, def)}`
        : sel?.kind === 'attack'
          ? `ATTACK WITH ${sel.ids.length}`
          : sel?.kind === 'block'
            ? sel.pairs.length
              ? `BLOCK WITH ${sel.pairs.length}`
              : 'NO BLOCKS'
            : '';
  const hint = !ctl.run && ctl.settings.coach && act && !ctl.over ? coachHint(view, { opponentPassed: ctl.lastPass === THEM }) : null,
    shownHint = hint && !dismissed.includes(hint.id) ? hint : null;
  useEffect(() => {
    const ids = ctl.run && !ctl.run.finished ? (ctl.run.step.focus?.(ctl.view) ?? []) : [],
      els = ids.map(id => root.current?.querySelector(`[data-testid="${id}"]`)).filter((e): e is Element => !!e);
    els.forEach(e => e.classList.add('lg-pulse'));
    return () => els.forEach(e => e.classList.remove('lg-pulse'));
  });
  const lastLines = ctl.log.slice(-5);
  const focusCard = inspect ?? null;

  const seenHand = useRef(new Set<number>()),
    fresh = view.phase === 'mulligan' ? [] : me.hand.filter(c => !seenHand.current.has(c.iid)).map(c => c.iid);
  useEffect(() => {
    if (view.phase !== 'mulligan') for (const c of me.hand) seenHand.current.add(c.iid);
  });
  const lastRound = useRef(0),
    wasAct = useRef(false);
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
      const t = window.setTimeout(() => setBanner(b => (b && b.key === key ? null : b)), 1500);
      return () => window.clearTimeout(t);
    }
  }, [shown.round, act, view.phase, ctl.over]);

  const piece = (side: Side) => {
    const p = shown.players[side],
      c = coreAt(side),
      forecastCore = forecastNow && forecastNow.side === side && forecastNow.core > 0 ? forecastNow.core : 0;
    return (
      <div
        className={`lg-player ${side === YOU ? 'you' : 'them'}`}
        style={box(c.x + 72, c.y, 296, 124)}
        data-testid={`lg-player-${side}`}
        aria-label={`${side === YOU ? 'You' : 'Opponent'}: Core ${Math.max(0, p.core)}, energy ${p.energy} of ${p.maxEnergy}, reserve ${p.reserve}, ${p.handCount} cards in hand, ${p.deckCount} in deck`}
      >
        <b className={`lg-core ${p.core <= 8 ? 'low' : ''}`} data-testid={`lg-core-${side}`}>
          <i className="lg-vs-in" aria-hidden="true">
            <i className="lg-vs-fill" style={{ height: `${Math.max(0, Math.min(100, (p.core / RULES.core) * 100))}%` }} />
          </i>
          <img className="lg-vs" src={lgArt(side === YOU ? 'core_you' : 'core_foe')} alt="" draggable={false} />
          <i className="lg-ring" aria-hidden="true" />
          <span key={p.core}>{Math.max(0, p.core)}</span>
          <small className="ribbon">CORE</small>
          {forecastCore > 0 && (
            <em className={forecastNow!.lethal ? 'lethal' : ''}>
              −{forecastCore}
              {forecastNow!.lethal ? ' LETHAL' : ''}
            </em>
          )}
        </b>
        <div className="lg-plate">
          <strong>
            <span>{side === YOU ? 'YOU' : 'OPPONENT'}</span>
            <u className="core-tag">
              CORE {Math.max(0, p.core)}/{RULES.core}
            </u>
            {shown.token === side && (
              <i className={shown.tokenUsed ? 'spent' : ''} title={shown.tokenUsed ? 'Attack token spent' : 'Holds the attack token'}>
                ⚔
              </i>
            )}
          </strong>
          <span className="lg-energy" title="Energy">
            <Ic n="rs_energy" />
            <b data-testid={`lg-energy-${side}`}>
              {p.energy}/{p.maxEnergy}
            </b>
            <span className="gems">
              {Array.from({ length: p.maxEnergy }, (_, i) => (
                <u key={i} className={i < p.energy ? 'on' : ''} style={{ '--i': i } as CSSProperties} />
              ))}
            </span>
          </span>
          <span className="lg-reserve" title="Reserve energy: Techniques only">
            <Ic n="rs_reserve" />
            RESERVE{' '}
            <span className="gems">
              {Array.from({ length: RULES.reserveMax }, (_, i) => (
                <u key={i} className={i < p.reserve ? 'on' : ''} />
              ))}
            </span>
          </span>
          <small className="cnt">
            <span title="Cards in hand">
              <Medal n="card" size="sm" />
              {p.handCount}
            </span>
            <span title="Cards in deck">
              <Medal n="deck" size="sm" />
              {p.deckCount}
            </span>
          </small>
        </div>
      </div>
    );
  };

  return (
    <main
      ref={root}
      className={`lg-duel ${ctl.settings.reduced ? 'calm' : ''}`}
      data-testid="lg-duel"
      data-phase={view.phase}
      data-priority={view.priority}
      data-ready={act ? '1' : '0'}
      data-round={view.round}
    >
      <div
        className={`lg-bleed ${ART.has(arena) ? '' : 'plain'}`}
        aria-hidden="true"
        style={ART.has(arena) ? { backgroundImage: `url(${artUrl(arena)})` } : undefined}
      />
      <div className="lg-clouds" aria-hidden="true" style={{ backgroundImage: `url(${lgArt('ly_clouds')})` }} />
      <div className="lg-stage">
        <div
          className={`lg-arena ${ART.has(arena) ? '' : 'plain'}`}
          aria-hidden="true"
          data-arena={arena}
          style={ART.has(arena) ? { backgroundImage: `url(${artUrl(arena)})` } : undefined}
        />
        <div className="lg-ambient" aria-hidden="true">
          <i className="mist a" />
          <i className="mist b" />
          <i className="shaft a" />
          <i className="shaft b" />
          <i className="runes" style={{ backgroundImage: `url(${lgArt('ly_runes')})` }} />
          {MOTES.map((m, i) => (
            <img key={i} className="mote" src={lgArt(`mote_${i % 8}`)} alt="" draggable={false} style={m} />
          ))}
        </div>
        {/* the table: cards lying in perspective */}
        <div className="lg-table" aria-hidden="true">
          {([1, 0] as Side[]).flatMap(side =>
            Array.from({ length: RULES.slots }, (_, slot) => {
              const at = cardAt(side, slot),
                x = shown.players[side].units[slot];
              return (
                <span
                  key={`${side}-${slot}`}
                  className={`lg-lay ${side === YOU ? 'you' : 'them'} ${x ? 'filled' : 'empty'}`}
                  style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
                >
                  {x && (
                    <span key={x.def} className={`lg-laid ${CARD[x.card].allegiance} ${x.exhausted ? 'tapped' : ''}`}>
                      <CardArt card={x.def} />
                    </span>
                  )}
                  {!x && shown.players[side].fused?.slot === slot && (
                    <span className={`lg-laid held ${CARD[shown.players[side].fused!.card].allegiance}`}>
                      <CardArt card={shown.players[side].fused!.card} />
                    </span>
                  )}
                </span>
              );
            }),
          )}
          {([1, 0] as Side[]).map(side => {
            const at = fieldAt(side),
              f = shown.players[side].field;
            return (
              <span
                key={`f${side}`}
                className={`lg-lay field ${side === YOU ? 'you' : 'them'} ${f ? 'filled' : 'empty'}`}
                style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
              >
                {f ? (
                  <span className={`lg-laid ${CARD[f.card].allegiance}`}>
                    <CardArt card={f.card} />
                  </span>
                ) : (
                  <em>FIELD</em>
                )}
              </span>
            );
          })}
          {([1, 0] as Side[]).map(side => {
            const at = deckAt(side),
              n = shown.players[side].deckCount;
            return (
              <span key={`d${side}`} className={`lg-lay deck ${side === YOU ? 'you' : 'them'}`} style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}>
                {n > 0 && <span className="lg-back" style={{ backgroundImage: `url(${lgArt(side === YOU ? 'back_you' : 'back_foe')})` }} />}
              </span>
            );
          })}
        </div>
        <div className="lg-canvas" ref={host} aria-label="Holographic duel arena" />
        <svg className="lg-lanes" viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
          {lanes.map(l => {
            const a = spot(l.attacker),
              b = l.blocker === null ? null : spot(l.blocker);
            if (!a) return null;
            const owner = units.find(x => x.iid === l.attacker)!.owner,
              c = coreAt((1 - owner) as Side),
              to = b ?? { x: c.x + 120, y: c.y };
            return (
              <g key={l.attacker} className={b ? 'blocked' : 'open'}>
                <path d={`M ${a.x} ${a.y} Q ${(a.x + to.x) / 2 + (b ? 0 : -40)} ${(a.y + to.y) / 2} ${to.x} ${to.y}`} />
                <circle cx={to.x} cy={to.y} r="7" />
              </g>
            );
          })}
        </svg>
        {/* everything you can touch or must read */}
        <div className="lg-over">
          {Array.from({ length: shown.players[THEM].handCount }, (_, i) => {
            const n = shown.players[THEM].handCount,
              mid = i - (n - 1) / 2;
            return (
              <span
                key={i}
                className="lg-back opp"
                aria-hidden="true"
                style={{
                  ...box(640 + mid * 40, 26 + Math.abs(mid) * 2.5, 52, 76),
                  transform: `rotate(${-mid * 4}deg)`,
                  backgroundImage: `url(${lgArt('back_foe')})`,
                }}
              />
            );
          })}
          {piece(THEM)}
          {piece(YOU)}
          {([0, 1] as Side[]).map(side => {
            const f = shown.players[side].field;
            if (!f) return null;
            const at = fieldAt(side);
            return (
              <button
                key={`fb${side}`}
                type="button"
                className="lg-field-btn"
                style={box(at.x, at.y + 8, CARD_W * at.scale, CARD_H * 0.66 * at.scale)}
                onClick={() => setInspect({ card: f.card })}
                onMouseEnter={() => setInspect({ card: f.card })}
                onFocus={() => setInspect({ card: f.card })}
                onMouseLeave={() => setInspect(null)}
                aria-label={`${side === YOU ? 'Your' : 'Enemy'} field: ${CARD[f.card].name}. ${CARD[f.card].text}`}
                data-testid={`lg-field-${side}`}
              >
                <span>{CARD[f.card].name}</span>
              </button>
            );
          })}
          {needSlot &&
            sel?.kind === 'card' &&
            Array.from({ length: RULES.slots }, (_, slot) => {
              if (!slotChoices.has(slot)) return null;
              const at = cardAt(YOU, slot);
              return (
                <button
                  key={slot}
                  type="button"
                  className={`lg-slot ${sel.slot === slot ? 'on' : ''}`}
                  style={box(at.x, at.y - 8, CARD_W + 6, CARD_H * 0.78)}
                  onClick={() => setSel({ ...sel, slot })}
                  data-testid={`lg-slot-${slot}`}
                  aria-label={`Slot ${slot + 1}`}
                >
                  <span>{sel.slot === slot ? 'HERE' : slot + 1}</span>
                </button>
              );
            })}
          {([0, 1] as Side[]).map(side => {
            const f = shown.players[side].fused;
            if (!f) return null;
            const at = cardAt(side, f.slot);
            return (
              <button
                key={`held${side}`}
                type="button"
                className="lg-held-slot"
                style={box(at.x, at.y + 6 * at.scale, CARD_W * at.scale, CARD_H * 0.6 * at.scale)}
                onClick={() => setInspect({ card: f.card })}
                onMouseEnter={() => setInspect({ card: f.card })}
                onMouseLeave={() => setInspect(null)}
                onFocus={() => setInspect({ card: f.card })}
                data-testid={`lg-fused-${side}`}
                aria-label={`${side === YOU ? 'Your' : 'Enemy'} ${CARD[f.card].name} is fused with its champion; slot ${f.slot + 1} is held for it`}
              >
                <span>FUSED</span>
              </button>
            );
          })}
          {view.phase !== 'mulligan' &&
            ([1, 0] as Side[]).flatMap(side =>
              units
                .filter(x => x.owner === side && CARD[x.card].kind === 'champion')
                .map((c, i) => (
                  <Tracker
                    key={`tr${c.iid}`}
                    unit={c}
                    index={i}
                    mine={side === YOU}
                    round={shown.round}
                    fusedUntil={shown.players[side].fused?.champion === c.iid ? shown.players[side].fused!.until : null}
                    onOpen={() => setChain({ side, hero: CARD[c.card].hero! })}
                  />
                )),
            )}
          {units.map(x => {
            const at = cardAt(x.owner, x.slot),
              s = at.scale,
              ref = `u:${x.iid}`,
              tag = forecastNow?.tags.get(x.iid);
            const cls = [
              x.owner === YOU ? 'you' : 'them',
              targetChoices.includes(ref) ? 'targetable' : '',
              sel?.kind === 'card' && sel.targets.includes(ref) ? 'targeted' : '',
              sel?.kind === 'attack' && ready.includes(x.iid) && x.owner === YOU ? (sel.ids.includes(x.iid) ? 'attacker' : 'targetable') : '',
              lanes.some(l => l.attacker === x.iid) ? 'attacker' : '',
              lanes.some(l => l.blocker === x.iid) ? 'blocker' : '',
              sel?.kind === 'block' && sel.pick === x.iid ? 'targeted' : '',
              sel?.kind === 'block' && ((x.owner === YOU && !x.exhausted) || view.attack?.lanes.some(l => l.attacker === x.iid)) ? 'targetable' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={x.iid}>
                <button
                  type="button"
                  className={`lg-unit ${cls}`}
                  style={{ left: u(at.x - 58 * s), top: u(at.y - 132 * s), width: u(116 * s), height: u(188 * s) }}
                  onClick={() => pickUnit(x)}
                  onMouseEnter={() => setInspect({ card: x.def, unit: x })}
                  onMouseLeave={() => setInspect(null)}
                  onFocus={() => setInspect({ card: x.def, unit: x })}
                  aria-label={title(x)}
                  data-testid={`lg-unit-${x.owner}-${x.slot}`}
                  data-card={x.card}
                  data-form={x.def}
                />
                <span className={`lg-badge ${x.owner === YOU ? 'you' : 'them'}`} style={box(at.x, at.y + 34 * s, 112 * s, 30)} aria-hidden="true">
                  <b className="lg-atk" data-testid={`lg-atk-${x.owner}-${x.slot}`}>
                    {x.attack}
                  </b>
                  <span className="lg-marks">
                    {x.keywords.barrier && (
                      <i className="barrier" title="Barrier">
                        <Ic n="st_barrier" />
                      </i>
                    )}
                    {x.keywords.ward && (
                      <i className="ward" title="Ward">
                        <Ic n="st_ward" />
                      </i>
                    )}
                    {x.keywords.breach && (
                      <i className="breach" title="Breach">
                        <Ic n="st_breach" />
                      </i>
                    )}
                    {x.guard > 0 && (
                      <i className="guard" title={`Guard ${x.guard}`}>
                        <Ic n="st_guard" />
                        <b>{x.guard}</b>
                      </i>
                    )}
                    {x.marks.brand && (
                      <i className="brand" title={`Ash Brand ${x.marks.brand}`}>
                        <Ic n="st_ash" />
                        <b>{x.marks.brand}</b>
                      </i>
                    )}
                    {x.marks.trace && (
                      <i className="trace" title={`Star Trace ${x.marks.trace}`}>
                        <Ic n="st_trace" />
                        <b>{x.marks.trace}</b>
                      </i>
                    )}
                    {x.marks.oath && (
                      <i className="oath" title={`Oath Mark ${x.marks.oath}`}>
                        <Ic n="st_oath" />
                        <b>{x.marks.oath}</b>
                      </i>
                    )}
                    {x.marks.weight && (
                      <i className="weight" title={`Gravity Weight ${x.marks.weight}`}>
                        <Ic n="st_weight" />
                        <b>{x.marks.weight}</b>
                      </i>
                    )}
                    {x.overdrive && (
                      <i className="od" title="Overdrive">
                        <Ic n="st_overdrive" />
                      </i>
                    )}
                    {x.exhausted && (
                      <i className="tired" title="Exhausted">
                        <Ic n="st_tired" />
                      </i>
                    )}
                    {x.relic && (
                      <i className="relic" title={CARD[x.relic.card].name}>
                        <Ic n="st_relic" />
                      </i>
                    )}
                  </span>
                  <b className={`lg-hp ${x.health < x.maxHealth ? 'hurt' : ''}`} data-testid={`lg-hp-${x.owner}-${x.slot}`}>
                    {x.health}
                  </b>
                </span>
                {tag && (
                  <span className={`lg-tag ${tag.falls ? 'falls' : ''}`} style={box(at.x, at.y - 56 * s, 90, 28)}>
                    {tag.falls ? `✖ −${tag.hurt}` : `−${tag.hurt}`}
                  </span>
                )}
              </div>
            );
          })}
          {/* your hand */}
          {view.phase !== 'mulligan' && (
            <div className="lg-hand" aria-label="Your hand" style={{ '--back': `url(${lgArt('back_you')})` } as CSSProperties}>
              {me.hand.map((c, i) => {
                const n = me.hand.length,
                  mid = i - (n - 1) / 2,
                  gap = Math.min(124, 720 / Math.max(1, n - 1)),
                  on = sel?.kind === 'card' && sel.iid === c.iid;
                return (
                  <button
                    key={c.iid}
                    type="button"
                    className={`lg-held ${playable.has(c.iid) ? 'playable' : ''} ${on ? 'on' : ''} ${fresh.includes(c.iid) && ctl.settings.speed !== 'instant' ? 'dealt' : ''}`}
                    style={
                      {
                        left: u(612 + mid * gap - 58),
                        top: u(542 + Math.abs(mid) * 3),
                        width: u(116),
                        height: u(166),
                        '--tilt': `${mid * 3}deg`,
                        '--dx': u(1056 - 612 - mid * gap),
                        '--dy': u(-64),
                        '--dl': `${Math.max(0, fresh.indexOf(c.iid)) * 110}ms`,
                        zIndex: on ? 30 : 10 + i,
                      } as CSSProperties
                    }
                    onClick={() => pickCard(c.iid)}
                    onMouseEnter={() => setInspect({ card: c.card })}
                    onMouseLeave={() => setInspect(null)}
                    onFocus={() => setInspect({ card: c.card })}
                    aria-pressed={on}
                    aria-label={`${CARD[c.card].name}, ${kindLabel(CARD[c.card])}, cost ${costOf(view, YOU, CARD[c.card])}. ${CARD[c.card].text}${playable.has(c.iid) ? '' : ` ${whyNot(c.iid)}`}`}
                    data-testid={`lg-hand-${c.card}`}
                    data-playable={playable.has(c.iid) ? '1' : '0'}
                  >
                    <CardFace card={c.card} cost={costOf(view, YOU, CARD[c.card])} className="hand" />
                  </button>
                );
              })}
            </div>
          )}
          {/* right column */}
          <div className="lg-side">
            <div className="lg-round">
              <small>ROUND</small>
              <b key={shown.round}>{Math.max(1, shown.round)}</b>
              {shown.round >= RULES.surge && (
                <em className="surge" title={`Fracture Surge: both Cores take ${shown.round - RULES.surge + 1} at the start of this round`}>
                  SURGE {shown.round - RULES.surge + 1}
                </em>
              )}
              <span className={`${shown.token === YOU ? 'you' : 'them'} ${shown.tokenUsed ? 'spent' : ''}`}>
                <b>{shown.token === YOU ? 'YOUR' : 'ENEMY'} ATTACK</b>
                <small>{shown.tokenUsed ? 'token spent' : 'token ready'}</small>
              </span>
            </div>
            {shown.stack.length > 0 && (
              <ol className="lg-stack" aria-label="Waiting to resolve, newest first" data-testid="lg-stack">
                {[...shown.stack].reverse().map(i => (
                  <li key={i.id}>
                    <button
                      type="button"
                      className={`${i.side === YOU ? 'you' : 'them'} ${targetChoices.includes(`s:${i.id}`) ? 'targetable' : ''} ${sel?.kind === 'card' && sel.targets.includes(`s:${i.id}`) ? 'targeted' : ''}`}
                      onClick={() => {
                        pickStack(i.id);
                        setInspect({ card: i.inst.card });
                      }}
                      onMouseEnter={() => setInspect({ card: i.inst.card })}
                      onMouseLeave={() => setInspect(null)}
                      data-testid={`lg-stack-${i.inst.card}`}
                    >
                      <CardArt card={i.inst.card} />
                      <span>
                        <b>{CARD[i.inst.card].name}</b>
                        <small>
                          {i.side === YOU ? 'You' : 'Opponent'}
                          {i.targets.length
                            ? ` → ${i.targets.map(t => (t.startsWith('u:') ? (CARD[units.find(x => x.iid === Number(t.slice(2)))?.def ?? '']?.name ?? 'gone') : 'a Technique')).join(', ')}`
                            : ''}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {!shown.stack.length && (
              <div className="lg-logbox">
                <header>
                  <Medal n="log" size="sm" />
                  <b>BATTLE LOG</b>
                </header>
                <ul className="lg-log" aria-live="polite" data-testid="lg-log">
                  {lastLines.map((l, i) => (
                    <li
                      key={ctl.log.length - lastLines.length + i}
                      className={/^(You|Your)\b/.test(l) ? 'you' : /^(Opponent|The opponent|Enemy)/.test(l) ? 'them' : ''}
                    >
                      {l}
                    </li>
                  ))}
                </ul>
                {ctl.log.length > 0 && (
                  <button type="button" className="lg-btn quiet lg-hist-btn" onClick={() => setHistory(true)} data-testid="lg-history-open">
                    FULL LOG
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="lg-actions">
            {/* the coach line stacks above the buttons it talks about, in the one column the board never uses */}
            {shownHint && (
              <CoachHint hint={shownHint} onClose={() => setDismissed(d => [...d, shownHint.id])} onOff={() => onSettings({ ...ctl.settings, coach: false })} />
            )}
            {confirmLabel && act && (
              <button type="button" className="lg-btn primary" onClick={confirm} disabled={!confirmAction} data-testid="lg-confirm" data-pad-default>
                <Medal n="goal" size="sm" />
                {confirmLabel}
              </button>
            )}
            {act && sel && !(sel.kind === 'block' && !sel.pairs.length) && (
              <button type="button" className="lg-btn" onClick={cancel} data-testid="lg-cancel" data-pad-cancel>
                <Medal n="reset" size="sm" />
                {sel.kind === 'block' ? 'CLEAR' : 'CANCEL'}
              </button>
            )}
            {awakening && !sel && (
              <button type="button" className="lg-btn grow" onClick={() => setSel({ kind: 'grow', action: awakening })} data-testid="lg-awaken">
                <Medal n="champ" size="sm" />
                AWAKEN<kbd>W</kbd>
              </button>
            )}
            {fusion && !sel && (
              <button type="button" className="lg-btn grow fuse" onClick={() => setSel({ kind: 'grow', action: fusion })} data-testid="lg-fuse">
                <Medal n="energy" size="sm" />
                FUSE<kbd>F</kbd>
              </button>
            )}
            {canAttack && !sel && (
              <button type="button" className="lg-btn attack" onClick={() => setSel({ kind: 'attack', ids: ready })} data-testid="lg-attack">
                <Medal n="attack" size="sm" />
                ATTACK<kbd>A</kbd>
              </button>
            )}
            {canPass && !sel && (
              <button type="button" className="lg-btn" onClick={pass} data-testid="lg-pass">
                <Medal n="pass" size="sm" />
                {view.phase === 'window' ? 'LET IT RESOLVE' : ctl.lastPass === THEM ? 'END ROUND' : 'PASS'}
                <kbd>P</kbd>
              </button>
            )}
            {ctl.busy && !ctl.over && ctl.settings.speed !== 'instant' && (
              <button type="button" className="lg-btn quiet" onClick={() => ctl.skip()} data-testid="lg-skip">
                SKIP <kbd>S</kbd>
              </button>
            )}
          </div>
          {banner && (
            <div key={banner.key} className="lg-announce" role="status" data-testid="lg-announce">
              <b>{banner.title}</b>
              {banner.sub && <small>{banner.sub}</small>}
            </div>
          )}
          {history && (
            <Dialog
              title="Duel log"
              sub="Everything that has happened, newest first."
              onClose={() => setHistory(false)}
              closeTestId="lg-history-x"
              testId="lg-history"
            >
              <ol className="lg-history lgf-hist">
                {[...ctl.log].reverse().map((l, i) => {
                  const n = ctl.log.length - i,
                    rd = /^Round \d+/i.test(l),
                    side = /^You\b|^Your\b/.test(l) ? 'you' : /^Opponent|^Their\b/.test(l) ? 'them' : 'sys',
                    k = /draw/i.test(l)
                      ? 'draw'
                      : /attack/i.test(l)
                        ? 'atk'
                        : /block/i.test(l)
                          ? 'blk'
                          : /pass/i.test(l)
                            ? 'pass'
                            : /takes|Core|damage|heal/i.test(l)
                              ? 'hit'
                              : /play|summon|cast|equip/i.test(l)
                                ? 'play'
                                : 'sys',
                    g = { draw: '▤', atk: '⚔', blk: '⛨', pass: '»', hit: '✹', play: '◆', sys: '✦' }[k];
                  return (
                    <li key={n} className={`${rd ? 'round' : side} ${k}`}>
                      {!rd && <i aria-hidden="true">{g}</i>}
                      <span>{l}</span>
                      <em>#{n}</em>
                    </li>
                  );
                })}
              </ol>
            </Dialog>
          )}
          {online && <OnlineBar ctl={ctl} session={online.session} />}
          {adventure && <BossPanel ctl={ctl} onInspect={card => setInspect({ card })} />}
          {adventure && <CueOverlay ctl={ctl} />}
          <button type="button" className="lg-menu-btn" onClick={() => setMenu('pause')} data-testid="lg-menu" data-pad-start>
            <Medal n="difficulty" size="sm" />
            MENU
          </button>
          {(prompt || ctl.notice) && (
            <p className={`lg-prompt ${ctl.notice ? 'warn' : ''}`} role="status" data-testid="lg-prompt">
              {ctl.notice || prompt}
            </p>
          )}
          {ctl.run && !ctl.run.finished && (
            <LessonCoach
              ctl={ctl}
              onSkip={() => {
                ctl.run!.skip();
                ctl.touch();
              }}
              onExit={onLeave}
            />
          )}
          {ctl.reveal && ctl.reveal.label && (
            <div key={ctl.reveal.key} className="lg-reveal" data-testid="lg-reveal">
              <small>{ctl.reveal.label}</small>
              <CardFace card={ctl.reveal.card} className="big" />
            </div>
          )}
          {focusCard && !ctl.reveal?.label && view.phase !== 'mulligan' && (
            <aside className="lg-inspect" data-testid="lg-inspect">
              <CardFace card={focusCard.card} className="big" attack={focusCard.unit?.attack} health={focusCard.unit?.health} />
              <ul>
                {focusCard.unit?.relic && (
                  <li>
                    <b>{CARD[focusCard.unit.relic.card].name}</b> {CARD[focusCard.unit.relic.card].text}
                  </li>
                )}
                {focusCard.unit &&
                  marksOf(focusCard.unit).map(m => (
                    <li key={m}>
                      <b>
                        {KEYWORDS[m].name} {focusCard.unit!.marks[m]}
                      </b>{' '}
                      {KEYWORDS[m].text}
                    </li>
                  ))}
                {!!focusCard.unit?.guard && (
                  <li>
                    <b>Guard {focusCard.unit.guard}</b> {KEYWORDS.guard.text}
                  </li>
                )}
                {focusCard.unit?.exhausted && (
                  <li>
                    <b>{KEYWORDS.exhausted.name}</b> {KEYWORDS.exhausted.text}
                  </li>
                )}
                {CARD[focusCard.card].boost && (
                  <li>
                    <b>{CARD[focusCard.card].boost!.with ? 'Linked' : 'Awakened'}</b> {CARD[focusCard.card].boost!.text}
                  </li>
                )}
                {keywordsIn(CARD[focusCard.card])
                  .filter(k => !(focusCard.unit && marksOf(focusCard.unit).some(m => KEYWORDS[m].name === k.name)))
                  .map(k => (
                    <li key={k.name}>
                      <b>{k.name}</b> {k.text}
                    </li>
                  ))}
              </ul>
            </aside>
          )}
          {view.phase === 'mulligan' && !me.mulliganed && (
            <div className="lg-overlay lg-mulligan" data-pad-root="" data-testid="lg-mulligan">
              <section className="lg-modal" role="dialog" aria-label="Opening hand">
                <h2>YOUR OPENING HAND</h2>
                {ctl.options.showcase && (
                  <p className="small" data-testid="lg-showcase-note">
                    Showcase duel: full energy, champion and familiar in hand, and no awakening conditions. It is not added to your record.
                  </p>
                )}
                <p>{view.token === YOU ? 'You hold the first attack.' : 'The opponent attacks first.'} Select any cards to replace them once.</p>
                <div className="lg-opening">
                  {me.hand.map(c => {
                    const out = swap.includes(c.iid);
                    return (
                      <button
                        key={c.iid}
                        type="button"
                        className={out ? 'out' : ''}
                        style={{ animationDelay: `${me.hand.indexOf(c) * 130}ms` }}
                        onClick={() => setSwap(s => (out ? s.filter(i => i !== c.iid) : [...s, c.iid]))}
                        aria-pressed={out}
                        data-testid={`lg-open-${c.card}`}
                      >
                        <CardFace card={c.card} className="opening" />
                        <em>{out ? 'REPLACE' : 'KEEP'}</em>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="lg-btn primary"
                  disabled={!act}
                  onClick={() => {
                    ctl.act({ type: 'mulligan', side: YOU, cards: swap });
                    setSwap([]);
                  }}
                  data-testid="lg-mulligan-ok"
                  data-pad-default
                >
                  {swap.length ? `REPLACE ${swap.length}` : 'KEEP ALL'}
                </button>
              </section>
            </div>
          )}
          {chain && !ctl.over && (
            <div className="lg-overlay" data-pad-root="" data-testid="lg-chain-modal">
              <section className="lg-modal chain" role="dialog" aria-label="Champion chain">
                <ModalX onClose={() => setChain(null)} testId="lg-chain-x" />
                <h2>{chain.side === YOU ? 'YOUR CHAMPION' : 'ENEMY CHAMPION'}</h2>
                <Chain
                  hero={chain.hero}
                  unit={units.find(x => x.owner === chain.side && CARD[x.card].kind === 'champion' && CARD[x.card].hero === chain.hero)}
                />
                <button type="button" className="lg-btn primary" onClick={() => setChain(null)} data-pad-default data-pad-cancel>
                  BACK TO THE TABLE
                </button>
              </section>
            </div>
          )}
          {menu && !ctl.over && (
            <div className="lg-overlay" data-pad-root="" data-testid="lg-pause">
              <section className={`lg-modal ${menu}`} role="dialog" aria-label="Duel menu">
                <ModalX
                  onClose={() => {
                    setMenu(null);
                    setConceding(false);
                  }}
                  testId="lg-pause-x"
                />
                <h2>
                  <small>FRACTURE LEGENDS</small>
                  {menu === 'pause' ? 'DUEL MENU' : menu.toUpperCase()}
                </h2>
                {menu === 'rules' ? (
                  <Rules />
                ) : menu === 'options' ? (
                  <LegendsOptions settings={ctl.settings} onSettings={onSettings} />
                ) : (
                  <p>The table waits for you.</p>
                )}
                {menu === 'pause' ? (
                  <div className="lg-column">
                    <button type="button" className="lg-btn primary" onClick={() => setMenu(null)} data-testid="lg-resume" data-pad-default data-pad-cancel>
                      <Medal n="play" />
                      <span>
                        <b>RESUME</b>
                        <small>Back to the table</small>
                      </span>
                    </button>
                    <button type="button" className="lg-btn" onClick={() => setMenu('rules')} data-testid="lg-pause-rules">
                      <Medal n="keywords" />
                      <span>
                        <b>RULES</b>
                        <small>How a duel is played</small>
                      </span>
                    </button>
                    <button type="button" className="lg-btn" onClick={() => setMenu('options')} data-testid="lg-pause-options">
                      <Medal n="speed" />
                      <span>
                        <b>OPTIONS</b>
                        <small>Pace, sound and play</small>
                      </span>
                    </button>
                    {!ctl.run && (
                      <button
                        type="button"
                        className="lg-btn danger"
                        onClick={() => {
                          if (!conceding) {
                            setConceding(true);
                            return;
                          }
                          ctl.act({ type: 'concede', side: YOU });
                          setMenu(null);
                          setConceding(false);
                        }}
                        data-testid="lg-concede"
                      >
                        <Medal n="reset" />
                        <span>
                          <b>{conceding ? 'CONFIRM: GIVE UP' : 'CONCEDE'}</b>
                          <small>{conceding ? (adventure ? 'This ends the run' : 'This ends the duel') : 'Give up this duel'}</small>
                        </span>
                      </button>
                    )}
                    <button type="button" className="lg-btn quiet" onClick={onLeave} data-testid="lg-leave">
                      <Medal n="travel" />
                      <span>
                        <b>{ctl.run ? 'LEAVE THE LESSON' : online ? 'LEAVE THE TABLE' : adventure ? 'BACK TO THE PATHS' : 'LEAVE'}</b>
                        <small>
                          {ctl.run
                            ? 'Return to the Academy'
                            : online
                              ? 'This forfeits the duel'
                              : adventure
                                ? 'The duel restarts when you return'
                                : 'The duel is not saved'}
                        </small>
                      </span>
                    </button>
                  </div>
                ) : (
                  <button type="button" className="lg-btn primary" onClick={() => setMenu('pause')} data-pad-default data-pad-cancel data-testid="lg-menu-back">
                    BACK
                  </button>
                )}
              </section>
            </div>
          )}
          {ctl.run?.finished && lesson && <LessonComplete run={ctl.run} end={lesson} />}
          {ctl.over && adventure && view.outcome && <AdventureResult ctl={ctl} end={adventure} />}
          {ctl.over && online && <OnlineResult ctl={ctl} session={online.session} onTable={online.onTable} onLeave={onLeave} />}
          {ctl.over && !ctl.run && !adventure && !online && view.outcome && (
            <div
              className="lg-overlay lg-result"
              data-pad-root=""
              data-testid="lg-result"
              data-outcome={view.outcome.winner === null ? 'draw' : view.outcome.winner === YOU ? 'won' : 'lost'}
            >
              <section className="lg-modal" role="dialog" aria-label="Duel result">
                <div className="lg-faceoff">
                  {([YOU, THEM] as Side[])
                    .map(s => {
                      const c = seenChamp.current[s],
                        w = view.outcome!.winner;
                      return c ? (
                        <div key={s} aria-hidden="true" className={`lg-fo ${s === YOU ? 'you' : 'them'} ${w === null ? 'even' : w === s ? 'win' : 'lose'}`}>
                          <CardFace card={c} />
                          <small>{s === YOU ? 'YOU' : 'OPPONENT'}</small>
                        </div>
                      ) : (
                        <div key={s} aria-hidden="true" className="lg-fo empty" />
                      );
                    })
                    .flatMap((el, i) =>
                      i === 0 ? [el, <h2 key="v">{view.outcome!.winner === null ? 'DRAW' : view.outcome!.winner === YOU ? 'VICTORY' : 'DEFEAT'}</h2>] : [el],
                    )}
                </div>
                <p>
                  {
                    {
                      core:
                        view.outcome.winner === null
                          ? 'Both Cores broke at once.'
                          : view.outcome.winner === YOU
                            ? 'The enemy Core is broken.'
                            : 'Your Core is broken.',
                      deckout:
                        view.outcome.winner === null
                          ? 'Both decks ran out.'
                          : view.outcome.winner === YOU
                            ? 'The opponent had no card left to draw.'
                            : 'You had no card left to draw.',
                      concede: view.outcome.winner === YOU ? 'The opponent conceded.' : 'You conceded.',
                      rounds: `Round ${RULES.rounds} ended with both Cores standing.`,
                    }[view.outcome.reason]
                  }
                </p>
                <dl>
                  <div>
                    <dt>Rounds</dt>
                    <dd>{view.round}</dd>
                  </div>
                  <div>
                    <dt>Your Core</dt>
                    <dd>{Math.max(0, view.players[YOU].core)}</dd>
                  </div>
                  <div>
                    <dt>Enemy Core</dt>
                    <dd>{Math.max(0, view.players[THEM].core)}</dd>
                  </div>
                </dl>
                {ctl.rewards.length > 0 && (
                  <ul className="lg-rewards" data-testid="lg-rewards">
                    {ctl.rewards.map(r => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
                {ctl.options.practice && <p className="small">Practice duel: no rewards.</p>}
                <div className="lg-column">
                  <button type="button" className="lg-btn primary" onClick={onRematch} data-testid="lg-rematch" data-pad-default autoFocus>
                    DUEL AGAIN
                  </button>
                  <button type="button" className="lg-btn" onClick={onChangeDeck} data-testid="lg-change">
                    CHANGE DECK
                  </button>
                  <button type="button" className="lg-btn quiet" onClick={onLeave} data-testid="lg-to-title" data-pad-cancel>
                    LEGENDS TITLE
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
