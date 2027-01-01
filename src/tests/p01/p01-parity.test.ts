import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { allTraces } from './traces';

/** Phase 01 behaviour lock: digests captured on the pre-refactor build (27a5738); co-op kai-ren and kai-kai re-captured once when apexSeen, cometSeen, apexGate, sigHeld and flyHeld became per-fighter (every other field identical across all
 *  cases). P01 closeout: rival-ilyra-mastery-sora and coop-kai-ren re-captured once more when lastHazardOwner started clearing after each hazard strike (A10); with that field left out, every checkpoint of every case is identical before and
 *  after. Then every Rush case once more when the cast counter (b22.castId) moved from a process-wide variable onto the run (GameState.castSeq): with castSeq left out, all Rush checkpoints equal the old code with its counter reset per run, and
 *  the five other engines are unchanged; the two Odyssey transit cases were added then. Re-capture only for a documented, intended correction: P01_TRACE_OUT=<file> npx vitest run src/tests/p01 Rush digests re-captured once at Target Pass A6,
 *  whose terrain routing intentionally changes ordinary foes' paths around props; with that routing switched off the previous digests matched exactly (every other engine is unchanged). Every Rush case re-captured at Target Pass D: each fighter
 *  now carries b22.ult.tx (Kai's Transcendence feats and once-per-run flag, idle for every other hero), and a boss killed by Kai raises one kai_finish event where forms 0/1 raised none, which moves nextId (solo-odyssey-transit-kai, whose
 *  guardian dies). With tx left out of the digest and the Kai finish path switched off, all 30 cases matched the previous digests exactly.
 *  Re-captured at the feel pass (Classic Rush run rhythm; Kai perfect dodge, counter and form basics): with the rhythm switched off only the six cases with Kai in them differed.
 *  Re-captured when the second forms and Astra got their own mastery counters and Astra her four co-op pair combos: with the new counters mapped back to their old names only the three co-op cases with Astra differed.
 *  Re-captured when Sora got her own basic strike, so her bolt leaves from her new hand position: with the previous heroAnchors.ts every case matched; only the five cases with Sora moved.
 *  Re-captured when transformations were made to last longer (lower Drive drain, half the flight cost): only Rush cases that transform moved.
 *  Re-captured when both co-op fighters got boss heals, picks, relics and unlocks, crystals started drifting to the nearest fighter, and snapshots began to carry the plan's progress: only the co-op cases moved, every solo case and the five other engines are identical.
 *  Arena alone re-captured at Arena rules version 2 (remembered presses, dash strikes, exact aim, passes to a teammate, a narrower goal, keeper bots), and again at version 3 (longer reach, strikes to any side and steps into a near miss with aim help, close control),
 *  and at version 5 (the core has height, elements and curve; lifts, volleys, new abilities), and at version 8 (a larger pitch, two floors, supersonic, the slide and tricks).
 *  Legends alone re-captured at Legends rules version 6 (40-card decks, three copies, champion calls, a second draw from round 6).
 *  Every Rush case re-captured when the knockout streak was added (GameState.streak, crystals called in at a mark): with countKill switched off all 30 cases matched.
 *  Rush, Beasts and Convergence re-captured when the Rift enemies, the twelve Technique cards and the pull toward a begun recipe came to Rush, Beasts got pairs and timed strikes, and Convergence its new units:
 *  with the new enemies, cards and pull switched off every Rush case matched; Tactics, Legends and Arena are unchanged.
 *  Co-op Rush re-captured when the last hit began to name the fighter it struck (GameState.lastHit.who, co-op only): without that field every case matched.
 *  Beasts re-captured when the reserve share, waiting gifts and draws changed, Convergence when the Mirror Tyrant and the Chronophage were rebalanced.
 *  Legends re-captured when the ready-made decks were evened out; the rules did not change.
 *  Legends alone re-captured at Legends rules version 8 (champions come back in the form they reached, the highest form is Unshaken). */
const FILE = new URL('./p01-baseline.json', import.meta.url);
describe('Perfection P01 cross-engine deterministic parity', () => {
  it('Rush (solo, Mastery, Bond, Living, Nemesis, Odyssey, co-op, snapshots) and the five other engines match the recorded digests', () => {
    const now = allTraces();
    if (process.env.P01_TRACE_OUT) {
      writeFileSync(process.env.P01_TRACE_OUT, JSON.stringify(now, null, 1));
      return;
    }
    expect(existsSync(FILE)).toBe(true);
    const base = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string[]>;
    expect(Object.keys(now).sort()).toEqual(Object.keys(base).sort());
    for (const k of Object.keys(base)) expect(now[k], k).toEqual(base[k]);
  }, 300000);
});
