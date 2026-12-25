/** B67: startup / build-time validation of the rival registry (invalid ids, duplicate moves, bad phase ordering, unsafe geometry and timers). Returns problems; an empty list means the registry is safe to load. */
import { RIVALS } from './rivals';
import { type MoveCore, type MoveDef, type RivalDef, type Stage, RIVAL_IDS, RULES, coreFor } from './types';

const MIN_DELAY = 0.34,
  MAX_SPAWNS = 28,
  MAX_LEN = 720,
  MAX_W = 140,
  MAX_R = 420,
  MAX_WINDUP = 2.0,
  MAX_SPAN = 9,
  MAX_RECOVER = 2.5;
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function coreProblems(who: string, c: MoveCore): string[] {
  const p: string[] = [];
  if (
    ![c.windup, c.active, c.recover, c.cd, c.dmg, c.cap].every(fin) ||
    c.windup < 0 ||
    c.active < 0 ||
    c.recover < 0.2 ||
    c.cd < 0 ||
    c.dmg < 0 ||
    c.cap < 1
  )
    p.push(`${who}: bad timing or damage`);
  if (c.recover > MAX_RECOVER) p.push(`${who}: recovery ${c.recover}s is too long to be fair`);
  if (!(c.range[0] >= 0 && c.range[1] > c.range[0] && c.range[1] <= 760)) p.push(`${who}: bad range`);
  let n = 0,
    end = 0;
  for (const b of c.beats) {
    if (!(fin(b.at) && b.at >= 0 && fin(b.delay))) p.push(`${who}: bad beat timing`);
    if (b.delay < MIN_DELAY) p.push(`${who}: a danger resolves ${b.delay}s after its warning (< ${MIN_DELAY}s): too instant`);
    end = Math.max(end, b.at + b.delay);
    for (const s of b.spawns) {
      n++;
      if (s.k === 'lane' && !(s.len > 0 && s.len <= MAX_LEN && s.w > 0 && s.w <= MAX_W)) p.push(`${who}: lane geometry out of bounds`);
      if (s.k === 'cone' && !(s.r > 0 && s.r <= MAX_R && s.arc > 0 && s.arc <= Math.PI * 2)) p.push(`${who}: cone geometry out of bounds`);
      if (s.k === 'circle' && !(s.r > 0 && s.r <= MAX_R)) p.push(`${who}: circle geometry out of bounds`);
      if (s.k === 'circle' && s.pull !== undefined && !(s.pull > 0 && s.pull <= 200)) p.push(`${who}: unsafe pull strength`);
      if (s.k === 'shots' && !(s.n >= 1 && s.n <= 12 && s.speed > 0 && s.speed <= 340 && s.ttl > 0 && s.ttl <= 4))
        p.push(`${who}: shot spec out of bounds`);
      if (s.k === 'ring' && !(s.n >= 6 && s.n <= 24 && s.gaps >= 1)) p.push(`${who}: ring needs a safe gap`);
    }
  }
  if (n > MAX_SPAWNS) p.push(`${who}: too many spawns in one move (${n})`);
  const ts = c.beats.flatMap(b => [b.at, b.at + b.delay]);
  for (const t of ts) {
    const live = c.beats.reduce((a, b) => a + (b.at <= t && t < b.at + b.delay + 0.3 ? b.spawns.length : 0), 0);
    if (live > RULES.ownedCap) {
      p.push(`${who}: ${live} live hazards exceeds the owned cap`);
      break;
    }
  }
  if (c.root && !(c.root.dist > 0 && c.root.dist <= 460 && c.root.dur > 0 && c.root.dur <= 0.6 && c.root.at >= 0))
    p.push(`${who}: bad root motion`);
  if (c.stance && !(c.stance.dur > 0 && c.stance.dur <= 1.4 && c.stance.keep > 0 && c.stance.keep < 1)) p.push(`${who}: bad stance`);
  if (c.clash && !(c.clash.len > 0 && c.clash.to > c.clash.from && c.clash.to <= end + 0.01))
    p.push(`${who}: clash window outside the move`);
  if (c.windup + c.active > MAX_SPAN || c.windup > MAX_WINDUP + 0.8) p.push(`${who}: move is too long`);
  return p;
}

function validateRival(r: RivalDef): string[] {
  const p: string[] = [],
    ids = new Set<string>();
  if (!(RIVAL_IDS as readonly string[]).includes(r.id)) p.push(`${r.id}: not a registered rival id`);
  if (!(r.phaseAt[0] > r.phaseAt[1] && r.phaseAt[1] > 0.1 && r.phaseAt[0] < 0.95)) p.push(`${r.id}: phase thresholds out of order`);
  if (!(r.hp > 0 && r.radius > 0 && r.scale >= 1 && r.scale <= 1.3)) p.push(`${r.id}: body size / health out of the rival range`);
  if (!r.lines.first || !r.lines.rematch || !r.lines.transform || !r.lines.epic || !r.lines.defeat) p.push(`${r.id}: missing dialogue`);
  for (const m of r.moves) {
    if (ids.has(m.id)) p.push(`${r.id}: duplicate move ${m.id}`);
    ids.add(m.id);
    for (const st of [0, 1, 2] as Stage[]) {
      if (st < m.from) continue;
      p.push(...coreProblems(`${r.id}.${m.id}@${st}`, coreFor(m, st)));
    }
    const c = m.core;
    if (m.role === 'defense' && !c.stance) p.push(`${r.id}.${m.id}: a defensive response needs a stance`);
    if (m.role === 'assist' && !m.interrupt) p.push(`${r.id}.${m.id}: an assist must be interruptible`);
    if (m.role === 'ultimate' && !c.clash) p.push(`${r.id}.${m.id}: the ultimate needs a clash zone`);
    if (m.role === 'ultimate' && m.from < 1) p.push(`${r.id}.${m.id}: the ultimate cannot be used in the base body`);
    if (m.role === 'fusion' && m.from !== 2) p.push(`${r.id}.${m.id}: fusion moves belong to Form II`);
    if (m.role !== 'defense' && m.role !== 'assist' && !c.beats.length) p.push(`${r.id}.${m.id}: no beats`);
  }
  const roles = (x: MoveDef['role']) => r.moves.filter(m => m.role === x).length;
  if (r.moves.filter(m => m.role === 'offense').length < 4) p.push(`${r.id}: needs at least four offense families beside the basic chain`);
  if (roles('basic') !== 1) p.push(`${r.id}: exactly one basic chain`);
  if (roles('defense') !== 1) p.push(`${r.id}: exactly one defensive response`);
  if (roles('assist') !== 1) p.push(`${r.id}: exactly one companion assist`);
  if (roles('ultimate') !== 1) p.push(`${r.id}: exactly one ultimate`);
  for (const f of r.fusion.moves) {
    const m = r.moves.find(x => x.id === f);
    if (!m || m.role !== 'fusion') p.push(`${r.id}: fusion move ${f} missing`);
  }
  if (!(r.fusion.dur >= 8 && r.fusion.dur <= 12 && r.fusion.open >= 2 && r.fusion.build >= 3))
    p.push(`${r.id}: fusion window must be ~8-12s with an opening and a buildup`);
  for (const k of Object.keys(r.ai.weight)) if (!ids.has(k)) p.push(`${r.id}: weight for unknown move ${k}`);
  return p;
}
export function validateRegistry(): string[] {
  const p: string[] = [];
  for (const id of RIVAL_IDS) {
    const r = RIVALS[id];
    if (!r || r.id !== id) {
      p.push(`${id}: missing`);
      continue;
    }
    p.push(...validateRival(r));
  }
  const all = RIVAL_IDS.map(i => RIVALS[i].companion.id);
  if (new Set(all).size !== all.length) p.push('duplicate companion ids');
  return p;
}
