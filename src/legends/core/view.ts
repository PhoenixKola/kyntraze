/** What one player may know. Nothing here names a card in the opponent's hand, anyone's deck order, a hidden choice or the random state. */
import type { GameEvent, Side, SnapPve, State, View, ViewPlayer } from './types';

export const pveSnap = (s: State): SnapPve => ({
  boss: s.pve!.boss,
  name: s.pve!.name,
  phase: s.pve!.phase,
  phases: s.pve!.phases.length,
  passive: s.pve!.passive,
  nextAt: s.pve!.phases[s.pve!.phase]?.at ?? null,
});

export function viewFor(s: State, you: Side): View {
  const players = s.players.map((p, i) => {
    const v: ViewPlayer = {
      core: p.core,
      energy: p.energy,
      maxEnergy: p.maxEnergy,
      reserve: p.reserve,
      units: structuredClone(p.units),
      field: p.field && { ...p.field },
      hand: i === you ? structuredClone(p.hand) : [],
      discard: structuredClone(p.discard),
      techUsed: p.techUsed,
      techCount: p.techCount,
      aimed: { ...p.aimed },
      mulliganed: p.mulliganed,
      fused: structuredClone(p.fused),
      fusedOnce: [...p.fusedOnce],
      reached: { ...p.reached },
      showcase: p.showcase,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      ...(i === you ? { deckLeft: p.deck.map(c => c.card).sort() } : {}),
    };
    return v;
  }) as [ViewPlayer, ViewPlayer];
  return {
    ...(s.pve ? { pve: pveSnap(s) } : {}),
    you,
    round: s.round,
    phase: s.phase,
    priority: s.priority,
    token: s.token,
    tokenUsed: s.tokenUsed,
    stack: structuredClone(s.stack),
    attack: structuredClone(s.attack),
    players,
    outcome: s.outcome && { ...s.outcome },
    revision: s.revision,
  };
}
/** The opponent's draws and burns keep their count and lose their identity. */
export function eventsFor(events: GameEvent[], you: Side): GameEvent[] {
  return events.map(e =>
    (e.type === 'draw' || e.type === 'burn') && e.side !== you ? { type: e.type, side: e.side, seq: e.seq, rev: e.rev, snap: e.snap } : e,
  );
}
