/** Hosts the Phaser battlefield full-bleed behind the HUD. It measures the stage, derives the safe insets for the HUD, builds the single Projection used by both the canvas and the DOM cell overlay, and tears everything down on unmount. */
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ConvScene } from '../presentation/ConvScene';
import { FormReveal } from '../../ui/FormReveal';
import { Projection, type Insets } from '../presentation/project';
import type { ArtTables } from '../presentation/art';
import type { Settings } from '../save/save';
import { still } from '../../ui/feel';

export interface Layout {
  compact: boolean;
  tiny: boolean;
  insets: Insets;
  sideW: number;
}
/** HUD-safe areas by viewport. In a fight the shop folds away and the camera moves in over the room it leaves. */
function layoutFor(w: number, h: number, fight: boolean, slim: boolean): Layout {
  const compact = h < 640 || w < 980,
    tiny = h < 520;
  const top = Math.max(tiny ? 36 : 44, Math.round(h * 0.075)),
    bottom = slim
      ? tiny
        ? 116
        : compact
          ? 138
          : Math.round(Math.max(108, h * 0.12))
      : fight
        ? compact
          ? 62
          : Math.round(Math.max(78, h * 0.108))
        : tiny
          ? 128
          : compact
            ? 150
            : Math.max(200, Math.min(310, Math.round(h * 0.288))),
    sideW = compact ? 0 : Math.round(Math.min(360, Math.max(240, w * 0.17))),
    side = sideW ? sideW + 10 : 0;
  return { compact, tiny, insets: { top, bottom, left: side, right: side }, sideW };
}
export interface StageApi {
  scene: ConvScene | null;
  proj: Projection;
  size: { w: number; h: number };
  layout: Layout;
  dpr: number;
  host: HTMLDivElement | null;
  setFight: (on: boolean) => void;
  /** the board can be seen: the art has arrived */ ready: boolean;
}

/** Stands over the empty board until its art is here, with how far it has come. */
function BoardCover({ scene, ready, insets }: { scene: ConvScene | null; ready: boolean; insets: Insets }) {
  const [k, setK] = useState(0),
    [gone, setGone] = useState(false);
  useEffect(() => {
    if (ready) {
      const x = window.setTimeout(() => setGone(true), 420);
      return () => window.clearTimeout(x);
    }
    setGone(false);
    const x = window.setInterval(() => setK(scene?.loaded() ?? 0), 120);
    return () => window.clearInterval(x);
  }, [ready, scene]);
  if (gone) return null;
  return (
    <div
      className={`cv-boardcover ${ready ? 'fade' : ''}`}
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      role="status"
      data-testid="cv-board-loading"
    >
      <i aria-hidden="true" />
      <b>Preparing the board</b>
      <span aria-hidden="true">
        <u style={{ transform: `scaleX(${ready ? 1 : k})` }} />
      </span>
    </div>
  );
}

export function Stage({
  art,
  defs,
  settings,
  flip = false,
  online = false,
  slim = false,
  children,
  onScene,
  className = '',
}: {
  /** a one-row dock */ slim?: boolean;
  art: ArtTables;
  defs: string[];
  settings: Settings;
  flip?: boolean;
  online?: boolean;
  className?: string;
  onScene?: (s: ConvScene | null) => void;
  children: (api: StageApi) => ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ w: 1280, h: 720 }),
    [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1));
  const [scene, setScene] = useState<ConvScene | null>(null),
    [ready, setReady] = useState(false),
    gameRef = useRef<Phaser.Game | null>(null);
  const [fight, setFight] = useState(false),
    layout = useMemo(() => layoutFor(size.w, size.h, fight, slim), [size.w, size.h, fight, slim]),
    proj = useMemo(() => new Projection(size, layout.insets, flip), [size, layout, flip]);
  useLayoutEffect(() => {
    const el = root.current!,
      read = () => {
        const r = el.getBoundingClientRect();
        setSize(s =>
          Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: Math.max(320, r.width), h: Math.max(240, r.height) },
        );
      };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const on = () => {
      setDpr(Math.min(2, window.devicePixelRatio || 1));
      bind();
    };
    const bind = () => {
      mq?.removeEventListener('change', on);
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener('change', on);
    };
    bind();
    return () => mq?.removeEventListener('change', on);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the art tables and the unit set define the scene; a different set is a different stage
  useEffect(() => {
    const host = canvas.current!,
      sc = new ConvScene(art, defs, settings.arena),
      r = root.current!.getBoundingClientRect(),
      d = Math.min(2, window.devicePixelRatio || 1);
    const game = makeGame({
      type: Phaser.AUTO,
      parent: host,
      width: Math.round(r.width * d),
      height: Math.round(r.height * d),
      backgroundColor: '#05060c',
      scale: { mode: Phaser.Scale.NONE },
      scene: [sc],
      input: { keyboard: false, gamepad: false, mouse: false, touch: false },
      render: { pixelArt: false, antialias: true },
      audio: { noAudio: true },
    });
    gameRef.current = game;
    setReady(false);
    const stopWaiting = sc.onReady(() => setReady(true));
    setScene(sc);
    onScene?.(sc);
    if (import.meta.env.DEV) (window as unknown as { __CV_QA__?: unknown }).__CV_QA__ = { game, scene: sc };
    return () => {
      stopWaiting();
      onScene?.(null);
      setScene(null);
      sc.shutdown();
      delete (window as unknown as { __CV_QA__?: unknown }).__CV_QA__;
      game.destroy(true);
      gameRef.current = null;
    };
    // the art tables and the unit set define the scene; a different set is a different stage
  }, [art, defs.join(',')]);
  useEffect(() => {
    const game = gameRef.current;
    if (!game || !scene) return;
    game.scale.resize(Math.round(size.w * dpr), Math.round(size.h * dpr));
    const c = game.canvas;
    c.style.width = `${size.w}px`;
    c.style.height = `${size.h}px`;
    scene.setView(size.w, size.h, dpr, layout.insets, flip);
  }, [scene, size, dpr, layout, flip]);
  useEffect(() => {
    scene?.setArena(settings.arena);
  }, [scene, settings.arena]);
  useEffect(() => {
    scene?.setOptions({
      reducedEffects: settings.reducedEffects,
      reducedMotion: settings.reducedMotion || still(),
      speed: settings.speed,
      online,
    });
  }, [scene, online, settings.reducedEffects, settings.reducedMotion, settings.speed]);
  return (
    <div
      className={`cv-stage ${className}`}
      ref={root}
      style={{ ['--side' as string]: `${layout.sideW}px` }}
      data-compact={layout.compact ? '1' : '0'}
    >
      <div className="cv-canvas" ref={canvas} aria-hidden="true" />
      <BoardCover scene={scene} ready={ready} insets={layout.insets} />
      <FormReveal />
      {children({ scene, proj, size, layout, dpr, host: root.current, setFight, ready })}
    </div>
  );
}
