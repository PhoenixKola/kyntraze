/** Hosts the Phaser battlefield full-bleed behind the HUD. It measures the stage, derives the safe insets for the HUD, builds the single Projection used by both the canvas and the DOM cell overlay, and tears everything down on unmount. */
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ConvScene } from '../presentation/ConvScene';
import { Projection, type Insets } from '../presentation/project';
import type { ArtTables } from '../presentation/art';
import type { Settings } from '../save/save';

export interface Layout { compact: boolean; tiny: boolean; insets: Insets; sideW: number }
/** HUD-safe areas by viewport. The dock is the same height in planning and combat so the board never jumps. */
export function layoutFor(w: number, h: number): Layout {
  const compact = h < 640 || w < 980, tiny = h < 520;
  const top = Math.max(tiny ? 36 : 44, Math.round(h * 0.075)), bottom = tiny ? 128 : compact ? 150 : Math.max(196, Math.min(300, Math.round(h * 0.285)));
  return { compact, tiny, insets: { top, bottom, left: 0, right: 0 }, sideW: compact ? 0 : Math.round(Math.min(360, Math.max(240, w * 0.17))) };
}
export interface StageApi { scene: ConvScene | null; proj: Projection; size: { w: number; h: number }; layout: Layout; dpr: number; host: HTMLDivElement | null }

export function Stage({ art, defs, settings, flip = false, children, onScene, className = '' }: { art: ArtTables; defs: string[]; settings: Settings; flip?: boolean; className?: string; onScene?: (s: ConvScene | null) => void; children: (api: StageApi) => ReactNode }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 1280, h: 720 }), [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1));
  const [scene, setScene] = useState<ConvScene | null>(null), gameRef = useRef<Phaser.Game | null>(null);
  const layout = useMemo(() => layoutFor(size.w, size.h), [size.w, size.h]), proj = useMemo(() => new Projection(size, layout.insets, flip), [size, layout, flip]);
  useLayoutEffect(() => {
    const el = root.current!, read = () => { const r = el.getBoundingClientRect(); setSize(s => (Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: Math.max(320, r.width), h: Math.max(240, r.height) })); };
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => {
    let mq: MediaQueryList | null = null; const on = () => { setDpr(Math.min(2, window.devicePixelRatio || 1)); bind(); };
    const bind = () => { mq?.removeEventListener('change', on); mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`); mq.addEventListener('change', on); };
    bind(); return () => mq?.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const host = canvas.current!, sc = new ConvScene(art, defs), r = root.current!.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const game = makeGame({ type: Phaser.AUTO, parent: host, width: Math.round(r.width * d), height: Math.round(r.height * d), backgroundColor: '#05060c', scale: { mode: Phaser.Scale.NONE }, scene: [sc], input: { keyboard: false, gamepad: false, mouse: false, touch: false }, render: { pixelArt: false, antialias: true }, audio: { noAudio: true } });
    gameRef.current = game; setScene(sc); onScene?.(sc);
    if (import.meta.env.DEV) (window as unknown as { __CV_QA__?: unknown }).__CV_QA__ = { game, scene: sc };
    return () => { onScene?.(null); setScene(null); sc.shutdown(); delete (window as unknown as { __CV_QA__?: unknown }).__CV_QA__; game.destroy(true); gameRef.current = null; };
    // the art tables and the unit set define the scene; a different set is a different stage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, defs.join(',')]);
  useEffect(() => {
    const game = gameRef.current; if (!game || !scene) return;
    game.scale.resize(Math.round(size.w * dpr), Math.round(size.h * dpr)); const c = game.canvas; c.style.width = `${size.w}px`; c.style.height = `${size.h}px`;
    scene.setView(size.w, size.h, dpr, layout.insets, flip);
  }, [scene, size, dpr, layout, flip]);
  useEffect(() => { scene?.setArena(settings.arena); }, [scene, settings.arena]);
  useEffect(() => { scene?.setOptions({ reducedEffects: settings.reducedEffects, reducedMotion: settings.reducedMotion, speed: settings.speed }); }, [scene, settings.reducedEffects, settings.reducedMotion, settings.speed]);
  return <div className={`cv-stage ${className}`} ref={root} data-compact={layout.compact ? '1' : '0'}>
    <div className="cv-canvas" ref={canvas} aria-hidden="true"/>
    {children({ scene, proj, size, layout, dpr, host: root.current })}
  </div>;
}
