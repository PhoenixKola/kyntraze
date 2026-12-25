import { describe, expect, it } from 'vitest';
import { NO_CONFIG } from '../../sim/RunConfig';
import type { InputState } from '../../sim/GameState';
import { quiet, DT, idle } from '../b22util';
import { inSlot, slotPlayer } from '../../sim/CoopSystem';
import { ULTIMATE_RULES } from '../../b22/mastery';
import { TRANSCEND } from '../../content/kaiTranscendence';
import { toSnapshot, applyFighter } from '../../net/snapshot';
import { makeState } from '../../sim/GameState';
import { PROTOCOL_VERSION } from '../../net/protocol';

/** Ren is P1, Kai is P2. Kai's feats are set directly here (a labelled fixture: earning them is covered in transcendence.test.ts); the press, spend and timeline are real. */
function duo() {
  const q = quiet({ hero: 'ren', arena: 'gloam', hp: 1e6, seed: 8 });
  q.sim.joinPartner({ ...NO_CONFIG, hero: 'kai' });
  const s = q.s,
    p0 = s.player,
    p1 = slotPlayer(s, 1);
  p0.x = 900;
  p0.y = 800;
  p1.x = 1100;
  p1.y = 800;
  p1.hp = p1.maxHp = 1e6;
  p1.attackClock = 1e9;
  p1.nextXp = 1e9;
  inSlot(s, 1, () => {
    s.player.form = 3;
    s.player.drive = 100;
    s.b22.ult.unlocked = true;
    s.b22.ult.charge = ULTIMATE_RULES.max;
    s.b22.ult.tx.evade = true;
    s.b22.ult.tx.contact = true;
  });
  s.b22.ult.unlocked = true;
  s.b22.ult.charge = ULTIMATE_RULES.max;
  return { ...q, s };
}
const step = (q: ReturnType<typeof duo>, n: number, b: InputState = idle) => {
  for (let i = 0; i < n; i++) {
    inSlot(q.s, 1, () => {
      q.s.player.drive = 100;
    });
    q.sim.step(DT, idle, b);
  }
};

describe('Pass D6 Transcendence in co-op and on the wire', () => {
  it('Kai as P2 transcends on his own slot; P1 keeps its ultimate; the spent flag round-trips through the snapshot and a second try is refused', () => {
    const q = duo(),
      s = q.s;
    inSlot(s, 1, () => {
      s.player.odMeter = 100;
    });
    step(q, 1, { ...idle, od: true });
    step(q, 60);
    expect(inSlot(s, 1, () => s.player.odT)).toBeGreaterThan(0);
    step(q, 1, { ...idle, od: true });
    expect(inSlot(s, 1, () => s.b22.ult.act?.variant)).toBe('transcendence');
    expect(s.b22.ult.act).toBeNull();
    expect(s.b22.ult.charge).toBe(ULTIMATE_RULES.max);
    expect(s.b22.ult.tx.spent).toBe(false);
    step(q, Math.round((TRANSCEND.dur + 0.1) / DT));
    expect(inSlot(s, 1, () => s.b22.ult.act)).toBeNull();
    expect(inSlot(s, 1, () => s.b22.ult.tx.spent)).toBe(true);
    const tx = s.abilityEvents.filter(e => e.kind.startsWith('trans_'));
    expect(tx.length).toBeGreaterThan(0);
    for (const e of tx) expect(e.slot).toBe(1);

    const snap = toSnapshot(s, 1, 1),
      view = makeState(1, 'gloam');
    applyFighter(view, snap.me as Parameters<typeof applyFighter>[1]);
    expect(view.b22.ult.tx.spent).toBe(true);
    expect(view.hero).toBe('kai');
    const back = JSON.parse(JSON.stringify(snap));
    expect(
      back.abil.filter((e: { kind: string; slot?: number }) => e.kind.startsWith('trans_')).every((e: { slot?: number }) => e.slot === 0),
    ).toBe(true); // relative: 0 = the local fighter

    inSlot(s, 1, () => {
      s.b22.ult.charge = ULTIMATE_RULES.max;
      s.b22.ult.cd = 0;
      s.player.odMeter = 100;
      s.player.odT = 0;
    });
    step(q, 1, { ...idle, od: true });
    step(q, 60);
    step(q, 1, { ...idle, od: true });
    expect(inSlot(s, 1, () => s.b22.ult.act?.variant)).toBeUndefined();
  });
  it('the wire protocol was bumped for the new Kai rules', () => {
    expect(PROTOCOL_VERSION).toBe(7);
  });
});
