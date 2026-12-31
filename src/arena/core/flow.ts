/** The course of a match: periods, goals, kickoffs and shootouts. */
import { sendHome } from './guests';
import { hyp, T } from './units';
import { TUNE } from '../content/kits';
import { newCore } from './flair';
import { attackDir, goalX, slotFor } from './geometry';
import { DT, FIELD, NO_INPUT, SKY_POINTS, type Ev, type Team } from './types';
import type { Match } from './sim';
import { gain } from './touch';

export function resetKickoff(match: Match) {
  const per: [number, number] = [0, 0];
  for (const p of match.players) {
    const n = match.players.filter(q => q.team === p.team).length,
      [x, y] = slotFor(p.team, n, per[p.team]++),
      dir = attackDir(p.team);
    Object.assign(p, {
      x,
      y,
      vx: 0,
      vy: 0,
      fx: dir,
      fy: 0,
      ax: dir,
      ay: 0,
      boosting: false,
      charging: false,
      windT: 0,
      contactT: 0,
      charge: 0,
      heldT: 0,
      dashT: 0,
      dashCd: 0,
      flickCd: 0,
      magT: 0,
      magArm: 0,
      magCd: 0,
      fakeT: 0,
      dashCarry: false,
      air: 0,
      alt: 0,
      airT: 0,
      holdT: 0,
      flyPaid: false,
      rush: 0,
      sonic: 0,
      fadeT: 0,
      slideT: 0,
      slideCd: 0,
      slideAgo: 999,
      wallT: 0,
      ko: 0,
      koImm: 0,
      resetCd: 0,
      sweet: false,
      chain: 0,
      chainSeen: 0,
      chainT: 0,
      recover: 0,
      buf: 0,
      bufT: 0,
      stagger: 0,
      staggerImm: 0,
      abilT: 0,
      strikeCd: 0,
      zoneSlow: 1,
      active: true,
    });
    p.abCd = [0, 0];
    p.sigCd *= 0.5;
    p.energy = Math.max(p.energy, 34);
    p.resonance *= 0.85;
    p.touchCd = 0;
    p.inp = NO_INPUT;
    if (match.cfg.rule === 'awakened') p.fin = 1;
  }
  const twin = match.cfg.rule === 'twin' ? 150 : 0;
  match.core = newCore(FIELD.w / 2, FIELD.h / 2 - twin);
  match.spare = twin ? { core: newCore(FIELD.w / 2, FIELD.h / 2 + twin), touches: [], pending: null } : null;
  match.swapped = false;
  if (match.guests) sendHome(match.guests);
  match.zones = [];
  match.fields = [];
  match.fams = [];
  match.touches = [];
  match.pending = null;
  match.skip.clear();
  for (const pd of match.pads) pd.t = 0;
}
export function afterGoal(match: Match) {
  resetKickoff(match);
  match.setPhase('countdown', T(TUNE.countdown));
}
export function finish(match: Match, winner: Team | -1, reason: string) {
  if (match.phase === 'ended') return;
  match.winner = winner;
  match.endReason = reason;
  match.setPhase('ended', 0);
  match.emit({ t: 'end', winner, reason });
}
export function periodEnd(match: Match) {
  const [a, b] = match.score;
  if (!match.ot) {
    if (a !== b) {
      finish(match, a > b ? 0 : 1, 'time');
      return;
    }
    if (match.cfg.overtime > 0) {
      match.ot = true;
      match.clock = T(match.cfg.overtime);
      resetKickoff(match);
      match.setPhase('ot_countdown', T(TUNE.countdown));
      return;
    }
    finish(match, -1, 'draw');
    return;
  }
  if (a !== b) {
    finish(match, a > b ? 0 : 1, 'overtime');
    return;
  }
  if (match.cfg.cup) {
    startShootout(match);
    return;
  }
  finish(match, -1, 'draw');
}

// ------------------------------------------------------------------ goals
export function scoreGoal(match: Match, scoring: Team, sky = false) {
  const c = match.core,
    speed = hyp(c.vx, c.vy),
    points = sky ? SKY_POINTS : 1,
    last = match.touches[match.touches.length - 1];
  let scorer = -1,
    assist = -1,
    own = false;
  let at = match.touches.length - 1;
  if (last && last.team !== scoring && last.kind === 0) {
    let k = at;
    while (k >= 0 && match.touches[k].team !== scoring) k--;
    if (k >= 0 && match.tick - match.touches[k].tick <= T(TUNE.deflect)) at = k;
  } // a shot that brushes a defender on its way in still belongs to the shooter
  const by = match.touches[at];
  if (by) {
    scorer = by.p;
    own = by.team !== scoring;
  }
  if (!own && scorer >= 0) {
    for (let k = at - 1; k >= 0; k--) {
      const t = match.touches[k];
      if (t.team !== scoring) break;
      if (t.p !== scorer) {
        if (match.tick - t.tick <= T(TUNE.assistWindow)) assist = t.p;
        break;
      }
    }
  }
  c.vx = c.vy = 0;
  if (match.phase === 'so_live') {
    endShootoutRound(match, scoring === match.so!.att);
    return;
  }
  match.score[scoring] += points;
  if (scorer >= 0) {
    if (own) match.players[scorer].stats.ownGoals++;
    else {
      match.players[scorer].stats.goals++;
      if (sky) match.players[scorer].stats.skyGoals++;
    }
  }
  if (assist >= 0) {
    match.players[assist].stats.assists++;
    gain(match.players[assist], TUNE.resAssist);
  }
  if (scorer >= 0 && !own) gain(match.players[scorer], TUNE.resGoal);
  const ev = match.emit({
    t: 'goal',
    team: scoring,
    scorer,
    assist,
    own,
    speed,
    time: match.cfg.duration - match.clock * DT,
    ot: match.ot,
    points,
  }) as Extract<Ev, { t: 'goal' }>;
  match.lastGoal = ev;
  match.goalLog.push(ev);
  match.pending = null;
  const limit = match.cfg.goalLimit > 0 && match.score[scoring] >= match.cfg.goalLimit;
  if (match.ot || limit) {
    match.setPhase('goal', 0);
    finish(match, scoring, match.ot ? 'overtime' : 'goal limit');
    return;
  }
  match.setPhase('goal', T(TUNE.goalFreeze));
}

// ------------------------------------------------------------------ cup shoot-out (skill-shot challenge)
export function startShootout(match: Match) {
  match.so = { round: 0, att: 0, attempts: [[], []], t: 0, scored: false, sudden: false, done: false, winner: -1 };
  setupShootoutRound(match);
}
export function setupShootoutRound(match: Match) {
  const so = match.so!,
    att = so.att as Team,
    def: Team = att === 0 ? 1 : 0,
    dir = attackDir(att);
  const ap = match.players.find(p => p.team === att)!,
    dp = match.players.find(p => p.team === def)!;
  for (const p of match.players) {
    p.active = p === ap || p === dp;
    p.vx = p.vy = 0;
    p.charging = false;
    p.windT = 0;
    p.contactT = 0;
    p.abilT = 0;
    p.dashT = 0;
    p.stagger = 0;
    p.air = 0;
    p.alt = 0;
    p.slideT = 0;
    p.sonic = 0;
    p.rush = 0;
    p.ko = 0;
    p.energy = 60;
    p.abCd = [0, 0];
    if (!p.active) {
      p.x = -400;
      p.y = -400;
    }
  }
  const gx = goalX(def);
  ap.x = gx - dir * 760;
  ap.y = FIELD.h / 2 + (so.round % 2 ? 130 : -130);
  ap.fx = dir;
  ap.fy = 0;
  dp.x = gx + (def === 0 ? 70 : -70);
  dp.y = FIELD.h / 2;
  dp.fx = -dir;
  dp.fy = 0;
  match.core = newCore(ap.x + dir * 70, ap.y);
  match.spare = null;
  match.swapped = false;
  match.zones = [];
  match.fields = [];
  match.fams = [];
  match.touches = [];
  match.pending = null;
  so.t = T(6);
  so.scored = false;
  match.setPhase('so_intro', T(2));
}
export function endShootoutRound(match: Match, scored: boolean) {
  const so = match.so;
  if (!so || so.done || match.phase === 'so_result') return;
  so.attempts[so.att].push(scored ? 1 : 0);
  so.scored = scored;
  match.emit({ t: 'so', round: so.round, team: so.att as Team, scored });
  match.setPhase('so_result', T(1.4));
}
export function nextShootoutRound(match: Match) {
  const so = match.so!,
    a = so.attempts[0],
    b = so.attempts[1],
    sa = a.reduce((x, y) => x + y, 0),
    sb = b.reduce((x, y) => x + y, 0),
    both = a.length === b.length;
  let decided = -1;
  if (a.length <= 3 && b.length <= 3) {
    const ra = 3 - a.length,
      rb = 3 - b.length;
    if (sa > sb + rb) decided = 0;
    else if (sb > sa + ra) decided = 1;
    else if (a.length === 3 && b.length === 3 && sa !== sb) decided = sa > sb ? 0 : 1;
  } else if (both && sa !== sb) decided = sa > sb ? 0 : 1;
  if (decided >= 0) {
    so.done = true;
    so.winner = decided as Team;
    finish(match, decided as Team, 'shootout');
    return;
  }
  if (both && a.length >= 6 && sa === sb) {
    so.done = true;
    finish(match, -1, 'draw');
    return;
  }
  so.round++;
  so.att = so.att === 0 ? 1 : 0;
  so.sudden = a.length >= 3 && b.length >= 3;
  setupShootoutRound(match);
}
