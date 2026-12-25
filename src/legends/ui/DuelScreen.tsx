/** The duel: one Phaser canvas for the living cards between two layers of real HTML (the slots on the table below, every control and number above). */
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { CARD, KEYWORDS, isUnitCard } from '../content/cards';
import { deckById, deckCards } from '../content/decks';
import { think } from '../ai/brain';
import {
  championActions,
  legalActions,
  clashes,
  costOf,
  forecast,
  landed,
  nextForm,
  playsFor,
  problem,
  specsOf,
  stats,
  targetsFor,
  unitsOf,
} from '../core/board';
import { RULES, type Action, type HeroId, type Side, type SnapUnit } from '../core/types';
import { YOU, THEM, type DuelController } from '../presentation/controller';
import { LegendsScene } from '../presentation/LegendsScene';
import { CARD_H, CARD_W, HAND, MID, SH, SW, cardAt, coreAt, deckAt, fieldAt } from '../presentation/layout';
import type { Settings } from '../save/save';
import { CardArt, CardFace, keywordsIn, kindLabel } from './Card';
import { Tracker } from './Champions';
import { Viewer } from './Viewer';
import { Verdict } from './Verdict';
import { CoachHint, LessonCoach } from './Coach';
import { LessonComplete, type LessonEnd } from './Academy';
import { LegendsOptions, Rules } from './Panels';
import { coachHint } from '../tutorial/coach';
import { AdventureResult, BossPanel, CueOverlay, type AdventureEnd } from './AdventureHud';
import { OnlineBar, OnlineResult } from './OnlineHud';
import { Dialog, Ic, Medal, lgArt } from './Kit';
import { Aim, History, Medallion, RoundAction, TurnButton, faceOf, tableArt, tableOf, type TurnMode } from './TablePieces';
import { arrow, dropCard, fan, type Pt } from './tableMath';
import { FormReveal } from '../../ui/FormReveal';
import { Ask, PauseMenu } from '../../ui/Frame';
import { OptionsScreen } from '../../ui/Options';
import { heroPainting } from '../../presentation/forms/heroArt';
import { BOSSES } from '../adventure/data';
import type { OnlineSession } from '../net/session';

type Sel =
  | null
  | { kind: 'card'; iid: number; slot: number | null; targets: string[] }
  | { kind: 'attack'; ids: number[] }
  | { kind: 'block'; pairs: [number, number][]; pick: number | null }
  | { kind: 'grow'; action: Extract<Action, { type: 'awaken' | 'fuse' }> };
type CardSel = Extract<Sel, { kind: 'card' }>;
/** a card being read: where it was found decides where the large copy may stand without covering the table */
interface Inspect {
  card: string;
  unit?: SnapUnit;
  at?: 'hand' | 'field' | 'stack';
  x?: number;
  iid?: number;
}
interface Grab {
  kind: 'card' | 'unit';
  iid: number;
  from: Pt;
  live: boolean;
}
/** drifting motes of the table's ambience: fixed positions, sizes and timings so a render never reshuffles them */
const MOTES: CSSProperties[] = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53 + 11) % 97}%`,
  top: `${(i * 37 + 23) % 90}%`,
  width: `calc(${10 + ((i * 7) % 16)} * var(--u))`,
  animationDuration: `${14 + ((i * 5) % 17)}s`,
  animationDelay: `${-(i * 3) % 19}s`,
  opacity: 0.25 + (i % 4) * 0.12,
}));
const u = (n: number) => `calc(${Math.round(n * 10) / 10} * var(--u))`;
const box = (x: number, y: number, w: number, h: number): CSSProperties => ({
  left: u(x - w / 2),
  top: u(y - h / 2),
  width: u(w),
  height: u(h),
});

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
    [menu, setMenu] = useState<null | 'pause' | 'rules' | 'options' | 'concede'>(null),
    [swap, setSwap] = useState<number[]>([]),
    [chain, setChain] = useState<null | { side: Side; hero: HeroId }>(null),
    [history, setHistory] = useState(false),
    [risen, setRisen] = useState<[string | null, string | null]>([null, null]),
    [banner, setBanner] = useState<{ key: number; title: string; sub: string } | null>(null);
  const [held, setHeld] = useState<Pick<Grab, 'kind' | 'iid'> | null>(null),
    grab = useRef<Grab | null>(null),
    swallow = useRef(false),
    ghost = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null),
    root = useRef<HTMLElement>(null);
  const arena = tableOf(ctl.deck.heroes[0]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mine = deckCards(ctl.deck).filter(c => CARD[c].actor),
      sharp = Math.min(2, Math.max(1, Math.ceil(((el.clientWidth * window.devicePixelRatio) / SW) * 4) / 4)),
      scene = new LegendsScene(ctl, [...new Set(mine)]);
    scene.onTable = up => setRisen(was => (was[0] === up[0] && was[1] === up[1] ? was : up));
    const game = makeGame({
      type: Phaser.AUTO,
      parent: el,
      width: SW * sharp,
      height: SH * sharp,
      transparent: true,
      pixelArt: false,
      antialias: true,
      render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
      scale: { mode: Phaser.Scale.FIT },
      scene: [scene],
      input: { keyboard: false, gamepad: false, mouse: false, touch: false },
      audio: { noAudio: true },
      banner: false,
      fps: { smoothStep: false },
    });
    if (import.meta.env.DEV)
      (window as unknown as { __LG_QA__?: unknown }).__LG_QA__ = { ctl, game, net: online?.session.net ?? null, think, legalActions };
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
  const choicesFor = (pick: CardSel): string[] => {
    const inst = me.hand.find(c => c.iid === pick.iid),
      specs = inst ? specsOf(CARD[inst.card]) : [];
    if (!inst || !specs.length || (isUnitCard(CARD[inst.card]) && pick.slot === null)) return [];
    const last = specs.length - 1,
      max = last + (specs[last].max ?? 1);
    if (pick.targets.length >= max) return [];
    return targetsFor(view, YOU, specs[Math.min(pick.targets.length, last)]).filter(t => !pick.targets.includes(t));
  };
  const toPlay = (pick: CardSel): Action => ({
    type: 'play',
    side: YOU,
    card: pick.iid,
    targets: pick.targets,
    ...(pick.slot === null ? {} : { slot: pick.slot }),
  });
  const targetChoices = sel?.kind === 'card' ? choicesFor(sel) : [];
  const playAction: Action | null = sel?.kind === 'card' ? toPlay(sel) : null;
  const ready = unitsOf(view, YOU)
    .filter(x => !x.exhausted)
    .map(x => x.iid);
  const canAttack = act && view.phase === 'main' && view.token === YOU && !view.tokenUsed && ready.length > 0;
  const growth = useMemo(
    () => (act && view.phase === 'main' ? championActions(view, YOU) : []) as Extract<Action, { type: 'awaken' | 'fuse' }>[],
    [act, view],
  );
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
    grab.current = null;
    setHeld(null);
    if (sel?.kind === 'block') setSel({ kind: 'block', pairs: [], pick: null });
    else setSel(null);
  };

  const pickCard = (iid: number) => {
    if (swallow.current) return;
    if (!playable.has(iid)) {
      const c = me.hand.find(x => x.iid === iid)!;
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
    if (swallow.current) return;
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
          sel.pairs.some(p => p[0] === unit.iid)
            ? { ...sel, pairs: sel.pairs.filter(p => p[0] !== unit.iid), pick: unit.iid }
            : { ...sel, pick: unit.iid },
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

  /* ------------------------------------------------------------------ dragging */
  const rest = (): Sel => (view.phase === 'block' && act ? { kind: 'block', pairs: [], pick: null } : null);
  const stagePoint = (e: { clientX: number; clientY: number }): Pt => {
    const r = stage.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SW, y: ((e.clientY - r.top) / r.height) * SH };
  };
  const take = (kind: Grab['kind'], iid: number) => (e: { button: number; clientX: number; clientY: number }) => {
    if (e.button || !act || (kind === 'card' ? !playable.has(iid) : !ready.includes(iid) || !(canAttack || sel?.kind === 'block'))) return;
    grab.current = { kind, iid, from: stagePoint(e), live: false };
  };
  const dropAsk = (pick: CardSel, e: PointerEvent) => {
    const card = CARD[me.hand.find(c => c.iid === pick.iid)!.card],
      unit = isUnitCard(card);
    return dropCard({
      over: document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null,
      at: stagePoint(e),
      slots: slotChoices,
      targets: targetChoices,
      needSlot: unit,
      needTarget: !unit && specsOf(card).length > 0,
    });
  };
  const drag = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent, lost?: boolean) => void }>({
    move: () => undefined,
    up: () => undefined,
  });
  drag.current = {
    move: e => {
      const g = grab.current;
      if (!g || !stage.current) return;
      const p = stagePoint(e);
      if (!g.live) {
        if (Math.hypot(p.x - g.from.x, p.y - g.from.y) < 10) return;
        g.live = true;
        ctl.notice = '';
        setInspect(null);
        setHeld({ kind: g.kind, iid: g.iid });
        if (g.kind === 'card') setSel({ kind: 'card', iid: g.iid, slot: null, targets: [] });
        else if (view.phase === 'main' && sel?.kind !== 'attack') setSel({ kind: 'attack', ids: [] });
      }
      if (ghost.current) {
        ghost.current.style.left = u(p.x);
        ghost.current.style.top = u(p.y);
      }
      if (g.kind === 'card' && sel?.kind === 'card' && needSlot) {
        const to = dropAsk(sel, e);
        stage.current
          .querySelectorAll<HTMLElement>('.lg-slot')
          .forEach(s => s.classList.toggle('near', to.kind === 'slot' && s.dataset.drop === `slot:${to.slot}`));
      }
    },
    up: (e, lost) => {
      const g = grab.current;
      grab.current = null;
      if (!g?.live) return;
      swallow.current = true;
      window.setTimeout(() => (swallow.current = false), 0);
      setHeld(null);
      if (lost) return setSel(rest());
      if (g.kind === 'card') {
        if (sel?.kind !== 'card') return;
        const to = dropAsk(sel, e);
        if (to.kind === 'back') return setSel(rest());
        const next: CardSel = to.kind === 'slot' ? { ...sel, slot: to.slot } : to.kind === 'target' ? { ...sel, targets: [to.ref] } : sel;
        if (to.kind !== 'aim' && !choicesFor(next).length && !problem(view, toPlay(next)) && !ctl.act(toPlay(next))) return setSel(null);
        return setSel(next);
      }
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop,
        foe = units.find(x => x.owner === THEM && over === `u:${x.iid}`);
      if (sel?.kind === 'attack') {
        const ids = (foe || stagePoint(e).y < MID) && !sel.ids.includes(g.iid) ? [...sel.ids, g.iid] : sel.ids;
        setSel(ids.length ? { kind: 'attack', ids } : null);
      } else if (sel?.kind === 'block' && foe && view.attack?.lanes.some(l => l.attacker === foe.iid))
        setSel({ kind: 'block', pairs: [...sel.pairs.filter(p => p[0] !== foe.iid && p[1] !== g.iid), [foe.iid, g.iid]], pick: null });
    },
  };
  useEffect(() => {
    const move = (e: PointerEvent) => drag.current.move(e),
      up = (e: PointerEvent) => drag.current.up(e),
      lost = (e: PointerEvent) => drag.current.up(e, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
    };
  }, []);

  /* ------------------------------------------------------------------ keyboard */
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      if (chain) setChain(null);
      else if (sel && !(sel.kind === 'block' && !sel.pairs.length)) cancel();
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
    if ((sel?.kind === 'card' || sel?.kind === 'grow') && confirmAction)
      root.current?.querySelector<HTMLElement>('[data-testid="lg-confirm"]')?.focus();
  }, [sel, confirmAction]);

  /* ------------------------------------------------------------------ predictions */
  const forecastNow = useMemo(() => {
    const tags = new Map<number, { hurt: number; falls: boolean }>();
    let core = 0;
    let side: Side = THEM;
    const add = (iid: number, hurt: number, falls: boolean) => tags.set(iid, { hurt, falls });
    if (sel?.kind === 'attack' || (sel?.kind === 'block' && view.attack)) {
      const attackSide: Side = sel.kind === 'attack' ? YOU : THEM,
        f = forecast(
          view,
          attackSide,
          sel.kind === 'attack' ? sel.ids : view.attack!.lanes.map(l => l.attacker),
          sel.kind === 'block' ? sel.pairs : [],
        );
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
  const title = (x: SnapUnit) =>
    `${x.owner === YOU ? 'Your' : 'Enemy'} ${CARD[x.def].name}, ${x.attack} attack, ${x.health} health${Object.keys(x.keywords)
      .map(k => `, ${k}`)
      .join('')}${x.guard ? `, guard ${x.guard}` : ''}${marksOf(x)
      .map(m => `, ${KEYWORDS[m].name} ${x.marks[m]}`)
      .join('')}${x.exhausted ? ', exhausted' : ''}`;
  const prompt = (() => {
    if (online && view.phase === 'mulligan' && me.mulliganed && !ctl.over)
      return `Waiting for ${online.session.foe} to choose an opening hand`;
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
      if (targetChoices.length && sel.targets.length < specs.length)
        return `Choose ${specs[Math.min(sel.targets.length, specs.length - 1)].label}`;
      return confirmAction ? (targetChoices.length ? 'Confirm, or add another target' : `Confirm ${def.name}`) : 'No legal choice: cancel';
    }
    if (sel?.kind === 'attack') return 'Choose attackers, then confirm';
    if (sel?.kind === 'grow')
      return sel.action.type === 'awaken'
        ? `Awaken ${champion ? CARD[champion.card].name.split(',')[0] : ''} now? Progress starts again`
        : 'Fuse now? Once per duel, until the next round ends';
    if (view.phase === 'block') return 'Defend: pick an attacker, then your blocker';
    if (view.phase === 'window')
      return view.stack.length ? 'Answer with a Reactive Technique, or let it resolve' : 'Answer the attack, or let it resolve';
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

  const boss = adventure && view.pve ? BOSSES.find(b => b.id === view.pve!.boss) : null,
    fieldHero = (side: Side) => {
      const c = units.find(x => x.owner === side && CARD[x.card].kind === 'champion');
      return c ? CARD[c.card].hero! : null;
    },
    foeUnit = ctl.options.adventure?.pve.arrive?.unit.card ?? ctl.options.adventure?.pve.start?.[0]?.card ?? null,
    foeHero = boss ? null : (fieldHero(THEM) ?? (online || adventure ? null : (deckById(ctl.opponent)?.heroes[0] ?? null)));
  const seat = (side: Side) => {
    const threat = forecastNow?.side === side ? forecastNow.core : 0;
    return (
      <Medallion
        side={side}
        seat={shown.players[side]}
        name={side === YOU ? 'YOU' : online ? online.session.foe : (view.pve?.name ?? 'OPPONENT')}
        face={side === YOU ? faceOf(ctl.deck.heroes[0]) : faceOf(foeHero, boss?.art, foeUnit)}
        token={shown.token === side ? (shown.tokenUsed ? 'spent' : 'ready') : null}
        threat={threat}
        lethal={threat > 0 && forecastNow!.lethal}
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

  return (
    <main
      ref={root}
      style={{ '--fr-z': 70 } as CSSProperties}
      className={`lg-duel ${ctl.settings.reduced ? 'calm' : ''}`}
      data-testid="lg-duel"
      data-phase={view.phase}
      data-priority={view.priority}
      data-ready={act ? '1' : '0'}
      data-round={view.round}
    >
      <div className="lg-bleed" aria-hidden="true" style={{ backgroundImage: `url(${tableArt(arena)})` }} />
      <div className="lg-clouds" aria-hidden="true" style={{ backgroundImage: `url(${lgArt('ly_clouds')})` }} />
      <div className="lg-stage" ref={stage}>
        <div className="lg-arena" aria-hidden="true" data-arena={arena} style={{ backgroundImage: `url(${tableArt(arena)})` }} />
        {([THEM, YOU] as Side[]).map(side => {
          const hero = risen[side];
          return (
            <div
              key={side}
              className={`lg-arena up ${side === YOU ? 'you' : 'them'} ${hero ? 'on' : ''} ${risen[1 - side] ? 'half' : ''}`}
              aria-hidden="true"
              data-testid={`lg-risen-${side}`}
              data-hero={hero ?? ''}
              style={{
                backgroundImage: `url(${tableArt(`${tableOf(hero ?? (side === YOU ? ctl.deck.heroes[0] : (foeHero ?? 'kai')))}_up`)})`,
              }}
            />
          );
        })}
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
                ) : null}
              </span>
            );
          })}
          {([1, 0] as Side[]).map(side => {
            const at = deckAt(side),
              n = shown.players[side].deckCount;
            return (
              <span
                key={`d${side}`}
                className={`lg-lay deck ${side === YOU ? 'you' : 'them'}`}
                style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
              >
                {n > 0 && (
                  <span
                    className={`lg-back ${n < 6 ? 'thin' : ''}`}
                    style={{ backgroundImage: `url(${lgArt(side === YOU ? 'back_you' : 'back_foe')})` }}
                  />
                )}
              </span>
            );
          })}
        </div>
        <div className="lg-canvas" ref={host} aria-label="Duel table" />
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
                  ...box(640 + mid * 38, 14 - Math.abs(mid) * 2.2, 60, 86),
                  transform: `rotate(${mid * -3.4 + 180}deg)`,
                  backgroundImage: `url(${lgArt('back_foe')})`,
                }}
              />
            );
          })}
          {seat(THEM)}
          {seat(YOU)}
          <svg className="lg-lanes" viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
            {lanes.map(l => {
              const a = units.find(x => x.iid === l.attacker),
                b = units.find(x => x.iid === l.blocker);
              if (!a) return null;
              // arrows run between the cards, never over their pictures
              const edge = (x: SnapUnit): Pt => ({ x: cardAt(x.owner, x.slot).x, y: x.owner === YOU ? 352 : 298 }),
                from = edge(a),
                c = coreAt((1 - a.owner) as Side);
              return (
                <path
                  key={l.attacker}
                  className={`${b ? 'blocked' : 'open'} ${a.owner === YOU ? 'you' : 'them'}`}
                  d={
                    b
                      ? arrow(from, edge(b), Math.abs(from.x - edge(b).x) > 60 ? 9 : 17, 0.05)
                      : arrow({ x: from.x, y: from.y - 6 }, { x: c.x + 70, y: c.y + (a.owner === YOU ? 26 : -26) }, 9)
                  }
                />
              );
            })}
          </svg>
          {([0, 1] as Side[]).map(side => {
            const at = deckAt(side);
            return (
              <span
                key={`dn${side}`}
                className={`lg-deck-n ${side === YOU ? 'you' : 'them'}`}
                style={{ left: u(at.x), top: u(at.y + 66 * at.scale) }}
                title="Cards left in the deck"
              >
                {shown.players[side].deckCount}
              </span>
            );
          })}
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
                onClick={() => setInspect({ card: f.card, at: 'field' })}
                onMouseEnter={() => setInspect({ card: f.card, at: 'field' })}
                onFocus={() => setInspect({ card: f.card, at: 'field' })}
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
                  style={box(at.x, at.y, CARD_W + 10, CARD_H * 0.84)}
                  onClick={() => (sel.slot === slot && confirmAction ? confirm() : setSel({ ...sel, slot }))}
                  data-drop={`slot:${slot}`}
                  data-testid={`lg-slot-${slot}`}
                  aria-label={`Slot ${slot + 1}`}
                >
                  <span aria-hidden="true">{sel.slot === slot ? '✓' : '+'}</span>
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
                onClick={() => setInspect({ card: f.card, at: 'field' })}
                onMouseEnter={() => setInspect({ card: f.card, at: 'field' })}
                onMouseLeave={() => setInspect(null)}
                onFocus={() => setInspect({ card: f.card, at: 'field' })}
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
              sel?.kind === 'attack' && ready.includes(x.iid) && x.owner === YOU
                ? sel.ids.includes(x.iid)
                  ? 'attacker'
                  : 'targetable'
                : '',
              lanes.some(l => l.attacker === x.iid) ? 'attacker' : '',
              lanes.some(l => l.blocker === x.iid) ? 'blocker' : '',
              sel?.kind === 'block' && sel.pick === x.iid ? 'targeted' : '',
              sel?.kind === 'block' && ((x.owner === YOU && !x.exhausted) || view.attack?.lanes.some(l => l.attacker === x.iid))
                ? 'targetable'
                : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={x.iid} className="lg-u away" data-iid={x.iid}>
                <button
                  type="button"
                  className={`lg-unit ${cls}`}
                  style={box(at.x, at.y, (CARD_W + 4) * s, (CARD_H + 4) * s)}
                  onPointerDown={x.owner === YOU ? take('unit', x.iid) : undefined}
                  data-drop={ref}
                  onClick={() => pickUnit(x)}
                  onMouseEnter={() => setInspect({ card: x.def, unit: x })}
                  onMouseLeave={() => setInspect(null)}
                  onFocus={() => setInspect({ card: x.def, unit: x })}
                  aria-label={title(x)}
                  data-testid={`lg-unit-${x.owner}-${x.slot}`}
                  data-card={x.card}
                  data-form={x.def}
                />
                <span
                  className={`lg-badge ${x.owner === YOU ? 'you' : 'them'}`}
                  style={box(at.x, at.y + 57 * s, 116 * s, 34)}
                  aria-hidden="true"
                >
                  <b className="lg-atk" data-testid={`lg-atk-${x.owner}-${x.slot}`}>
                    {x.attack}
                  </b>
                  <span
                    className={`lg-marks ${Object.keys(x.keywords).length + marksOf(x).length + (x.guard ? 1 : 0) + (x.overdrive ? 1 : 0) + (x.exhausted ? 1 : 0) + (x.relic ? 1 : 0) > 2 ? 'many' : ''}`}
                  >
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
                  <b
                    className={`lg-hp ${x.health < x.maxHealth ? 'hurt' : ''} ${tag?.hurt ? 'will' : ''}`}
                    data-testid={`lg-hp-${x.owner}-${x.slot}`}
                    data-after={tag?.hurt ? Math.max(0, x.health - tag.hurt) : undefined}
                  >
                    <span key={x.health}>{Math.max(0, x.health)}</span>
                  </b>
                </span>
                {tag && (
                  <span
                    className={`lg-tag ${tag.falls ? 'falls' : tag.hurt ? '' : 'safe'}`}
                    style={box(at.x, at.y, CARD_W * s, CARD_H * s)}
                    title={tag.falls ? 'Will be destroyed' : tag.hurt ? `Will lose ${tag.hurt} health` : 'Takes no damage'}
                  >
                    {tag.falls && <img src={tableArt('tb_skull')} alt="" draggable={false} />}
                    <em>{tag.hurt ? `−${tag.hurt}` : '0'}</em>
                  </span>
                )}
              </div>
            );
          })}
          {/* your hand */}
          {view.phase !== 'mulligan' && (
            <div
              className="lg-hand"
              aria-label="Your hand"
              style={
                {
                  '--back': `url(${lgArt('back_you')})`,
                  '--vis': me.hand.length > 1 ? Math.min(1, (fan(1, me.hand.length).x - fan(0, me.hand.length).x) / HAND.w) : 1,
                } as CSSProperties
              }
            >
              {me.hand.map((c, i) => {
                const f = fan(i, me.hand.length),
                  on = sel?.kind === 'card' && sel.iid === c.iid,
                  read = () => {
                    if (!grab.current?.live) setInspect({ card: c.card, at: 'hand', x: f.x + HAND.w / 2, iid: c.iid });
                  };
                return (
                  <button
                    key={c.iid}
                    type="button"
                    className={`lg-held ${playable.has(c.iid) ? 'playable' : act ? 'no' : ''} ${on ? 'on' : ''} ${ghostCard?.iid === c.iid ? 'lifted' : ''} ${fresh.includes(c.iid) && ctl.settings.speed !== 'instant' ? 'dealt' : ''}`}
                    style={
                      {
                        left: u(f.x),
                        top: u(f.y),
                        width: u(HAND.w),
                        height: u(HAND.h),
                        '--tilt': `${f.tilt}deg`,
                        '--dx': u(deckAt(YOU).x - f.x - HAND.w / 2),
                        '--dy': u(deckAt(YOU).y - f.y - HAND.h / 2),
                        '--dl': `${Math.max(0, fresh.indexOf(c.iid)) * 110}ms`,
                        zIndex: on ? 30 : 10 + i,
                      } as CSSProperties
                    }
                    onPointerDown={take('card', c.iid)}
                    onClick={() => pickCard(c.iid)}
                    onMouseEnter={read}
                    onMouseLeave={() => setInspect(null)}
                    onFocus={read}
                    onBlur={() => setInspect(null)}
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
          <div
            className="lg-round"
            title={
              shown.round >= RULES.surge
                ? `Fracture Surge: both Cores take ${shown.round - RULES.surge + 1} at the start of this round`
                : undefined
            }
          >
            <small>ROUND</small>
            <b key={shown.round}>{Math.max(1, shown.round)}</b>
            {shown.round >= RULES.surge && <em className="surge">SURGE {shown.round - RULES.surge + 1}</em>}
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
                      setInspect({ card: i.inst.card, at: 'stack' });
                    }}
                    data-drop={`s:${i.id}`}
                    onMouseEnter={() => setInspect({ card: i.inst.card, at: 'stack' })}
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
          <div className="lg-left">
            {adventure && <BossPanel ctl={ctl} onInspect={card => setInspect({ card, at: 'field' })} />}
            {!ctl.run && <History feed={ctl.feed} log={ctl.log} onOpen={() => setHistory(true)} />}
          </div>
          <div className="lg-actions">
            {canAttack && !sel && (
              <RoundAction
                art="tb_attack"
                text="ATTACK"
                hotkey="A"
                tone="attack"
                onClick={() => setSel({ kind: 'attack', ids: ready })}
                testId="lg-attack"
              />
            )}
            {act && turn ? (
              <TurnButton {...turn} onClick={confirm} disabled={!confirmAction} testId="lg-confirm" hotkey="ENTER" />
            ) : canPass && !sel ? (
              <TurnButton {...passing} onClick={pass} testId="lg-pass" label={passing.title} hotkey="P" />
            ) : (
              <TurnButton
                mode="wait"
                title={ctl.over ? 'DUEL OVER' : view.priority === YOU || ctl.busy ? '· · ·' : 'ENEMY TURN'}
                label="Waiting"
                testId="lg-wait"
                disabled
              />
            )}
            <div className="low">
              {act && sel && !(sel.kind === 'block' && !sel.pairs.length) && (
                <RoundAction
                  text={sel.kind === 'block' ? 'CLEAR' : 'CANCEL'}
                  hotkey="Esc"
                  tone="cancel"
                  onClick={cancel}
                  testId="lg-cancel"
                  cancel
                />
              )}
              {awakening && !sel && (
                <RoundAction
                  art="tb_awaken"
                  text="AWAKEN"
                  hotkey="W"
                  tone="grow"
                  onClick={() => setSel({ kind: 'grow', action: awakening })}
                  testId="lg-awaken"
                />
              )}
              {fusion && !sel && (
                <RoundAction
                  art="tb_fuse"
                  text="FUSE"
                  hotkey="F"
                  tone="grow fuse"
                  onClick={() => setSel({ kind: 'grow', action: fusion })}
                  testId="lg-fuse"
                />
              )}
              {ctl.busy && !ctl.over && ctl.settings.speed !== 'instant' && (
                <RoundAction text="SKIP" hotkey="S" tone="skip" onClick={() => ctl.skip()} testId="lg-skip" />
              )}
            </div>
          </div>
          {shownHint && (
            <CoachHint
              hint={shownHint}
              onClose={() => setDismissed(d => [...d, shownHint.id])}
              onOff={() => onSettings({ ...ctl.settings, coach: false })}
            />
          )}
          {aim && act && <Aim {...aim} stage={stage} />}
          {ghostCard && (
            <div className="lg-ghost" ref={ghost} aria-hidden="true">
              <CardFace card={ghostCard.card} cost={costOf(view, YOU, CARD[ghostCard.card])} className="hand" />
            </div>
          )}
          {banner && (
            <div key={banner.key} className="lg-announce" role="status" data-testid="lg-announce">
              <b>{banner.title}</b>
              {banner.sub && <small>{banner.sub}</small>}
            </div>
          )}
          {history && (
            <Dialog title="Duel log" onClose={() => setHistory(false)} closeTestId="lg-history-x" testId="lg-history">
              <ol className="lg-log">
                {[...ctl.log].reverse().map((l, i) => {
                  const who = /^Round \d+/i.test(l)
                    ? 'round'
                    : /^You\b|^Your\b/.test(l)
                      ? 'you'
                      : /^Opponent|^Their\b/.test(l)
                        ? 'them'
                        : 'sys';
                  return (
                    <li key={ctl.log.length - i} className={`${who} ${who !== 'round' && /takes|damage/i.test(l) ? 'hit' : ''}`}>
                      {l}
                    </li>
                  );
                })}
              </ol>
            </Dialog>
          )}
          {online && <OnlineBar ctl={ctl} session={online.session} />}
          {adventure && <CueOverlay ctl={ctl} />}
          <button
            type="button"
            className="lg-menu-btn"
            aria-label="Menu"
            title="Menu (Esc)"
            onClick={() => setMenu('pause')}
            data-testid="lg-menu"
            data-pad-start
          >
            <Medal n="difficulty" size="sm" />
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
          {focusCard && !held && !ctl.reveal?.label && view.phase !== 'mulligan' && (
            <aside
              className={`lg-inspect ${focusCard.at ?? 'unit'} ${(focusCard.x ?? 0) > 700 ? 'flip' : ''}`}
              style={focusCard.x ? { left: u(Math.max(400, Math.min(960, focusCard.x)) - 114) } : undefined}
              data-testid="lg-inspect"
            >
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
                  .filter(
                    k =>
                      !focusCard.unit ||
                      (Object.keys(focusCard.unit.keywords) as (keyof typeof KEYWORDS)[]).some(w => KEYWORDS[w].name === k.name),
                  )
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
              <section className="lm-hand" role="dialog" aria-label="Opening hand">
                <h2>Your opening hand</h2>
                {ctl.options.showcase && (
                  <p data-testid="lg-showcase-note">
                    Showcase duel: full energy, champion and familiar in hand, and no awakening conditions. It is not added to your record.
                  </p>
                )}
                <p>
                  {view.token === YOU ? 'You hold the first attack.' : 'The opponent attacks first.'} Select any cards to replace them once.
                </p>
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
                        <em>{out ? 'Replace' : 'Keep'}</em>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="kz-b primary"
                  disabled={!act}
                  onClick={() => {
                    ctl.act({ type: 'mulligan', side: YOU, cards: swap });
                    setSwap([]);
                  }}
                  data-testid="lg-mulligan-ok"
                  data-pad-default
                >
                  {swap.length ? `Replace ${swap.length}` : 'Keep all'}
                </button>
              </section>
            </div>
          )}
          {chain && !ctl.over && (
            <Viewer
              id={`${chain.hero}_champion`}
              onClose={() => setChain(null)}
              unit={units.find(x => x.owner === chain.side && CARD[x.card].kind === 'champion' && CARD[x.card].hero === chain.hero)}
              testId="lg-chain-modal"
              closeTestId="lg-chain-x"
            />
          )}
          {menu === 'pause' && !ctl.over && (
            <PauseMenu
              testId="lg-pause"
              label="Duel menu"
              title="Paused"
              kicker={`Round ${view.round}`}
              note="The table waits for you."
              closeTestId="lg-pause-x"
              onClose={() => setMenu(null)}
              entries={[
                { id: 'resume', label: 'Resume', hint: 'Back to the table.', testId: 'lg-resume', run: () => setMenu(null) },
                {
                  id: 'rules',
                  label: 'Rules',
                  hint: 'How a duel is played, chapter by chapter.',
                  testId: 'lg-pause-rules',
                  run: () => setMenu('rules'),
                },
                {
                  id: 'options',
                  label: 'Options',
                  hint: 'Pace, sound and help.',
                  testId: 'lg-pause-options',
                  run: () => setMenu('options'),
                },
                ...(ctl.run
                  ? []
                  : [
                      {
                        id: 'concede',
                        label: 'Concede',
                        hint: adventure ? 'Gives up this duel and ends the run.' : 'Gives up this duel.',
                        tone: 'danger' as const,
                        testId: 'lg-concede',
                        run: () => setMenu('concede'),
                      },
                    ]),
                {
                  id: 'leave',
                  label: ctl.run ? 'Leave the lesson' : online ? 'Leave the table' : adventure ? 'Back to the paths' : 'Leave',
                  hint: ctl.run
                    ? 'Return to the Academy.'
                    : online
                      ? 'This forfeits the duel.'
                      : adventure
                        ? 'The duel restarts when you return.'
                        : 'The duel is not saved.',
                  testId: 'lg-leave',
                  run: onLeave,
                },
              ]}
              art={heroPainting(mine.hero, mine.stage)}
              side={
                <dl className="kz-facts">
                  <div>
                    <dt>Your Core</dt>
                    <dd>{Math.max(0, me.core)}</dd>
                  </div>
                  <div>
                    <dt>Enemy Core</dt>
                    <dd>{Math.max(0, view.players[THEM].core)}</dd>
                  </div>
                  <div>
                    <dt>Cards in hand</dt>
                    <dd>{me.hand.length}</dd>
                  </div>
                </dl>
              }
            />
          )}
          {menu === 'concede' && !ctl.over && (
            <Ask
              title="Give up this duel?"
              yes="Give up"
              no="Keep playing"
              yesTestId="lg-concede"
              onNo={() => setMenu('pause')}
              onYes={() => {
                ctl.act({ type: 'concede', side: YOU });
                setMenu(null);
              }}
            >
              {adventure ? 'The duel is lost, and the run ends with it.' : 'It counts as a loss.'}
            </Ask>
          )}
          {menu === 'options' && !ctl.over && (
            <OptionsScreen kicker="Duel paused" doneTestId="lg-menu-back" onClose={() => setMenu('pause')}>
              <LegendsOptions settings={ctl.settings} onSettings={onSettings} />
            </OptionsScreen>
          )}
          {menu === 'rules' && !ctl.over && (
            <Dialog
              title="Rules"
              kicker="Duel paused"
              size="xl"
              className="rules"
              onClose={() => setMenu('pause')}
              closeTestId="lg-menu-back"
            >
              <Rules />
            </Dialog>
          )}
          {ctl.run?.finished && lesson && <LessonComplete run={ctl.run} end={lesson} />}
          {ctl.over && adventure && view.outcome && <AdventureResult ctl={ctl} end={adventure} hero={stood(view.outcome.winner)} />}
          {ctl.over && online && (
            <OnlineResult
              ctl={ctl}
              session={online.session}
              onTable={online.onTable}
              onLeave={onLeave}
              hero={stood(
                ctl.endInfo?.winner === undefined
                  ? (view.outcome?.winner ?? null)
                  : ctl.endInfo.winner === online.session.net.seat
                    ? YOU
                    : ctl.endInfo.winner === null
                      ? null
                      : THEM,
              )}
            />
          )}
          {ctl.over && !ctl.run && !adventure && !online && view.outcome && (
            <Verdict
              outcome={view.outcome.winner === null ? 'draw' : view.outcome.winner === YOU ? 'won' : 'lost'}
              label="Duel result"
              title={view.outcome.winner === null ? 'Draw' : view.outcome.winner === YOU ? 'Victory' : 'Defeat'}
              hero={stood(view.outcome.winner)}
              line={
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
              stats={[
                ['Rounds', view.round],
                ['Your Core', Math.max(0, view.players[YOU].core)],
                ['Enemy Core', Math.max(0, view.players[THEM].core)],
              ]}
              rewards={ctl.rewards}
              actions={
                <>
                  <button type="button" className="kz-b primary" onClick={onRematch} data-testid="lg-rematch" data-pad-default autoFocus>
                    Duel again
                  </button>
                  <button type="button" className="kz-b" onClick={onChangeDeck} data-testid="lg-change">
                    Change deck
                  </button>
                  <button type="button" className="kz-b" onClick={onLeave} data-testid="lg-to-title" data-pad-cancel>
                    Leave
                  </button>
                </>
              }
            >
              {ctl.options.practice && <p className="quiet">Practice duel: no rewards.</p>}
            </Verdict>
          )}
        </div>
      </div>
      <FormReveal />
    </main>
  );
}
