import type { Sel, Inspect, Grab, Look } from './shared';
import Phaser from 'phaser';
import { makeGame } from '../../../game/phaserGame';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CARD } from '../../content/cards';
import { deckCards } from '../../content/decks';
import { think } from '../../ai/brain';
import { legalActions } from '../../core/board';
import type { HeroId, Side, SnapUnit } from '../../core/types';
import { YOU, type DuelController } from '../../presentation/controller';
import { LegendsScene } from '../../presentation/LegendsScene';
import { SH, SW } from '../../presentation/layout';
import { tableOf } from '../TablePieces';
import type { OnlineSession } from '../../net/session';
/** The state of a duel on screen, and the painted table under it. */
export function useDuel({ ctl, online }: { ctl: DuelController; online: { session: OnlineSession; onTable: () => void } | undefined }) {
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
    [piles, setPiles] = useState<Side | null>(null),
    [look, setLook] = useState<Look | null>(null),
    [peek, setPeek] = useState(false),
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: one table per duel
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
  const units = shown.players.flatMap(p => p.units).filter((x): x is SnapUnit => !!x);
  // a selection never survives the position it was made for; blocking starts selected
  useEffect(() => {
    setSel(ctl.view.phase === 'block' && ctl.view.priority === YOU ? { kind: 'block', pairs: [], pick: null } : null);
    setInspect(null);
    setPeek(false);
  }, [ctl, view.revision]);
  return {
    act,
    view,
    me,
    sel,
    setSel,
    grab,
    setHeld,
    swallow,
    setInspect,
    stage,
    ghost,
    units,
    chain,
    setChain,
    setMenu,
    menu,
    history,
    piles,
    setPiles,
    look,
    setLook,
    hero: ctl.deck.heroes[0],
    peek,
    setPeek,
    root,
    shown,
    dismissed,
    inspect,
    setBanner,
    held,
    arena,
    risen,
    host,
    setHistory,
    setDismissed,
    banner,
    swap,
    setSwap,
  };
}
export type Duel = ReturnType<typeof useDuel>;
