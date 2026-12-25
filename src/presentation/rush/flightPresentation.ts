/** P03: the shared flight presentation state machine, one per drawn fighter, read-only on the sim. Every hero's flight has the same authoritative shape (a held
 *  or toggled intent that must stay accepted for `holdToLift`, `flyT > 0` while airborne with `air` easing 0->1, and a land event whose bit 0 says whether the
 *  release was an eligible damaging slam); only the event names and the art differ. This module turns that into continuous phases, a visual height curve,
 *  bank / lean and the one-shot moments the effect layers and animators key on. It never decides anything the sim decides: a slam is drawn only when the land
 *  event says the sim applied one, and the contact beat follows the release immediately so the picture never lags the damage. Phaser-free and unit-tested. */
import type { MotionView } from '../../game/render/motionSample';

export type FlightPhase = 'ground' | 'gather' | 'rise' | 'hover' | 'cruise' | 'bank' | 'brake' | 'slam' | 'land';
export interface FlightInput {
  dt: number;
  flyT: number;
  air: number;
  /** 0..1 progress of an accepted, still-pending lift (flyHold / holdToLift while every precondition holds), 0 otherwise */ pending: number;
  /** the land event of this frame, if the sim emitted one: dive = an eligible damaging slam was applied */ landed: {
    dive: boolean;
  } | null;
  motion: MotionView;
  alive: boolean;
  reduced: boolean;
}
export interface FlightView {
  phase: FlightPhase;
  t: number;
  airborne: boolean;
  /** visual height in units of the hero's flight lift (1 = full cruise height); small negative = a crouch dip */ lift: number;
  /** body roll (rad) into a turn, and forward lean amount 0..1 */ bank: number;
  lean: number;
  /** 0..1 wake strength (speed and acceleration), for trails */ wake: number;
  /** contact-shadow scale 0..1 (1 on the ground) */ shadow: number;
  /** one-shot moments of this frame */ launch: boolean;
  contact: boolean;
  touchdown: boolean;
}
export const FLIGHT = {
  rise: 0.42,
  slamDrop: 0.08,
  slamHold: 0.34,
  landDrop: 0.22,
  landHold: 0.24,
  cruiseSpeed: 150,
  hoverSpeed: 70,
  bankTurn: 2.6,
  brakeDecel: -900,
} as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOutBack = (u: number) => {
  const c = 1.4;
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
};

export class FlightPresenter {
  readonly view: FlightView = {
    phase: 'ground',
    t: 0,
    airborne: false,
    lift: 0,
    bank: 0,
    lean: 0,
    wake: 0,
    shadow: 1,
    launch: false,
    contact: false,
    touchdown: false,
  };
  private was = false;
  private from = 0;
  private clock = 0;
  private set(p: FlightPhase) {
    if (this.view.phase !== p) {
      this.view.phase = p;
      this.view.t = 0;
    }
  }
  update(i: FlightInput): FlightView {
    const v = this.view,
      dt = Math.min(0.1, Math.max(0, i.dt));
    v.launch = v.contact = v.touchdown = false;
    v.t += dt;
    this.clock += dt;
    const flying = i.flyT > 0 && i.alive,
      m = i.motion;
    if (!i.alive) {
      this.was = false;
      this.set('ground');
      v.lift = 0;
      v.bank = 0;
      v.lean = 0;
      v.wake = 0;
      v.shadow = 1;
      v.airborne = false;
      return v;
    }
    if (flying) {
      if (!this.was) {
        this.was = true;
        this.set('rise');
        v.launch = true;
      }
      v.airborne = true;
      if (v.phase === 'rise' && v.t < FLIGHT.rise) {
        const u = clamp(v.t / FLIGHT.rise, 0, 1);
        v.lift = Math.max(i.air, easeOutBack(u) * Math.max(0.55, i.air)); // a true launch: the body leaves the ground at once and overshoots slightly
      } else {
        const turning = Math.abs(m.turn) > FLIGHT.bankTurn && m.speed > FLIGHT.hoverSpeed,
          braking = m.accel < FLIGHT.brakeDecel && m.speed < FLIGHT.cruiseSpeed;
        this.set(braking ? 'brake' : turning ? 'bank' : m.speed > FLIGHT.cruiseSpeed ? 'cruise' : 'hover');
        const bob = i.reduced ? 0 : Math.sin(this.clock * 2.3) * 0.045 * (v.phase === 'hover' ? 1 : 0.4);
        v.lift += (Math.max(i.air, 0.82) + bob - v.lift) * Math.min(1, dt * 10);
      }
      const want = clamp(m.turn * 0.07, -0.32, 0.32) * (m.speed > FLIGHT.hoverSpeed ? 1 : 0);
      v.bank += (want - v.bank) * Math.min(1, dt * 7);
      v.lean += (clamp(m.speed / 420, 0, 1) - v.lean) * Math.min(1, dt * 6);
      v.wake += (clamp(m.speed / 380 + Math.max(0, m.accel) / 2400, 0, 1) - v.wake) * Math.min(1, dt * 8);
    } else {
      if (this.was) {
        this.was = false;
        this.from = Math.max(v.lift, 0.3);
        this.set(i.landed?.dive ? 'slam' : 'land');
      }
      v.airborne = false;
      v.bank += (0 - v.bank) * Math.min(1, dt * 10);
      v.lean += (0 - v.lean) * Math.min(1, dt * 10);
      v.wake = Math.max(0, v.wake - dt * 3);
      if (v.phase === 'slam') {
        // the sim has already applied the slam: the body drops to the contact in a few frames so the picture meets the damage, then holds the impact crouch
        const u = clamp(v.t / FLIGHT.slamDrop, 0, 1),
          prev = v.lift;
        v.lift = this.from * (1 - u * u);
        if (prev > 0 && v.lift <= 0) v.contact = true;
        if (v.t >= FLIGHT.slamDrop + FLIGHT.slamHold) this.set('ground');
      } else if (v.phase === 'land') {
        const u = clamp(v.t / FLIGHT.landDrop, 0, 1),
          prev = v.lift;
        v.lift = this.from * (1 - u * u * (3 - 2 * u));
        if (prev > 0 && v.lift <= 0) v.touchdown = true;
        if (v.t >= FLIGHT.landDrop + FLIGHT.landHold) this.set('ground');
      } else if (i.pending > 0) {
        this.set('gather');
        v.lift = -0.05 * clamp(i.pending, 0, 1);
      } else {
        this.set('ground');
        v.lift = 0;
      }
    }
    v.shadow = clamp(1 - Math.max(0, v.lift) * 0.38, 0.55, 1);
    return v;
  }
  /** a reconnect / scene rebuild starts from the authoritative state without replaying a launch */
  resync(flyT: number, air: number) {
    this.was = flyT > 0;
    const v = this.view;
    v.airborne = this.was;
    v.lift = this.was ? Math.max(0.82, air) : 0;
    v.phase = this.was ? 'hover' : 'ground';
    v.t = 0;
  }
}

/** The slam flag of a land event in this frame's ability events: every hero emits `<prefix>fly_land` with bit 0 = an eligible damaging slam. */
export function landEvent(
  events: readonly { id: number; kind: string; n?: number; slot?: number }[],
  since: number,
  slot?: number,
): { dive: boolean; id: number } | null {
  for (const e of events)
    if (e.id > since && e.kind.endsWith('fly_land') && (slot === undefined || e.slot === undefined || e.slot === slot))
      return { dive: ((e.n ?? 0) & 1) === 1, id: e.id };
  return null;
}

/** The minimal read-only fighter view the tick needs (a FighterView / projected GameState satisfies it). */
export interface FlightSource {
  player: { flyT: number; air: number; flyHold: number; flyCd: number; drive: number; form: number; hp: number };
  cast?: unknown;
  hx: { act?: unknown };
  cinema?: unknown;
  b22: { ult: { act?: unknown } };
  phase: string;
  abilityEvents: readonly { id: number; kind: string; n?: number; slot?: number }[];
}
/** seconds an accepted lift request needs (every hero's holdToLift) and the Drive it needs (every hero's minDrive) */
const LIFT = { hold: 0.28, minDrive: 12 } as const;
/** One render frame of one fighter: derives the pending lift (only while every precondition the sim checks holds, so a rejected request never crouches) and
 *  the land event since the last frame, then steps the presenter. `seen` carries the last consumed event id across frames. */
export function flightTick(
  fp: FlightPresenter,
  s: FlightSource,
  motion: MotionView,
  dt: number,
  reduced: boolean,
  seen: { id: number },
): FlightView {
  const p = s.player,
    busy = !!s.cast || !!s.hx.act || !!s.cinema || !!s.b22.ult.act || p.hp <= 0;
  const pending =
    p.flyT === 0 && p.flyHold > 0 && p.flyCd <= 0 && p.drive >= LIFT.minDrive && p.form >= 1 && !busy
      ? Math.min(1, p.flyHold / LIFT.hold)
      : 0;
  const land = landEvent(s.abilityEvents, seen.id);
  for (const e of s.abilityEvents) if (e.id > seen.id) seen.id = e.id;
  return fp.update({ dt, flyT: p.flyT, air: p.air, pending, landed: land, motion, alive: p.hp > 0 && s.phase !== 'dead', reduced });
}
