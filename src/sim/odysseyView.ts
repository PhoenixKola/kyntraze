import { type ObjFamily, OBJ_ICON } from '../odyssey/data';
import type { Objective } from '../odyssey/types';
import type { GameState } from './GameState';

/* ------------------------------------------------------------------ views for the HUD (pure) */
export interface ObjectiveView {
  text: string;
  progress: number;
  icon: number;
  target: { x: number; y: number } | null;
  family: ObjFamily;
  phase: Objective['phase'];
  interrupted: boolean;
}
export function objectiveView(s: GameState): ObjectiveView | null {
  const od = s.odyssey;
  if (!od) return null;
  const o = od.obj;
  let progress = 0,
    target: { x: number; y: number } | null = null;
  if (o.phase === 'explore') {
    if (o.family === 'relay') {
      progress = (o.active + (o.anchors[o.active]?.p ?? 0)) / Math.max(1, o.anchors.length);
      const a = o.anchors[o.active];
      target = a ? { x: a.x, y: a.y } : null;
    } else if (o.family === 'seal') {
      progress = o.next / Math.max(1, o.anchors.length);
      const a = o.anchors[o.order[o.next]];
      target = a ? { x: a.x, y: a.y } : null;
    } else if (o.family === 'escort') {
      progress = o.beacon ? (o.beacon.idx - 1) / Math.max(1, o.route.length - 1) : 0;
      target = o.beacon ? { x: o.beacon.x, y: o.beacon.y } : null;
    } else if (o.family === 'breach') {
      const live = s.enemies.filter(e => o.ids.includes(e.id) && e.hp > 0);
      progress = o.ids.length ? 1 - live.length / o.ids.length : 0;
      target = live[0] ? { x: live[0].x, y: live[0].y } : null;
    }
  } else if (o.phase === 'gate') {
    progress = o.gate?.p ?? 0;
    target = o.gate ? { x: o.gate.x, y: o.gate.y } : null;
  } else if (o.phase === 'guardian') {
    const b = s.enemies.find(e => e.id === o.guardianId);
    progress = b ? 1 - Math.max(0, b.hp) / Math.max(1, b.maxHp) : 1;
  } else progress = 1;
  if (od.stage === 'exit_open' && od.exit?.open)
    return {
      text: 'Step into the portal',
      progress: 1,
      icon: OBJ_ICON.hunt,
      target: { x: od.exit.x, y: od.exit.y },
      family: o.family,
      phase: 'done',
      interrupted: false,
    };
  if (od.stage === 'clear_pending')
    return {
      text: 'Guardian fallen: claim your reward',
      progress: 1,
      icon: OBJ_ICON.hunt,
      target: null,
      family: o.family,
      phase: 'done',
      interrupted: false,
    };
  return {
    text: o.note,
    progress,
    icon: OBJ_ICON[o.phase === 'explore' ? o.family : 'hunt'],
    target,
    family: o.family,
    phase: o.phase,
    interrupted: o.interrupted,
  };
}
