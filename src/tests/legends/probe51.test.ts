import { it } from 'vitest';
import { think } from '../../legends/ai/brain';
import { CARD } from '../../legends/content/cards';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { legalActions } from '../../legends/core/board';
import { applyAction, createMatch } from '../../legends/core/engine';
import type { Side, State } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
it.runIf(process.env.LG_PROBE)(
  'why heroes do not awaken',
  () => {
    const rows: string[] = [];
    for (const hero of [0, 1, 2, 3]) {
      let games = 0,
        played = 0,
        playedRound = 0,
        attacked = 0,
        prog1 = 0,
        prog2 = 0,
        awok = 0,
        awokOffered = 0,
        goalDone = 0,
        dies = 0;
      const goalCounts: number[] = [];
      for (let seed = 1; seed <= 60; seed++) {
        const foe = (hero + 1 + (seed % 3)) % 4,
          decks: [string[], string[]] = [deckCards(ALL_DECKS[hero]), deckCards(ALL_DECKS[foe])];
        let s: State = createMatch({ seed: 700 + seed, decks }).state;
        games++;
        let champIn = false,
          atk = false,
          died = false,
          maxProg = 0,
          offered = false,
          awoke = false;
        for (let i = 0; i < 1200 && s.phase !== 'over'; i++) {
          const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority,
            v = viewFor(s, side),
            deck = decks[side];
          const act = think(v, { tier: 'adept', seed: seed * 7 + side, deck }).action;
          if (side === 0 && legalActions(s, 0).some(a => a.type === 'awaken')) offered = true;
          const r = applyAction(s, act);
          if (!r.ok) break;
          for (const e of r.events) {
            if (e.type === 'play' && side === 0 && CARD[e.inst.card].kind === 'champion' && !champIn) {
              champIn = true;
              playedRound += s.round;
            }
            if (e.type === 'attack' && e.side === 0) {
              const u = r.state.players[0].units.filter(Boolean).find(x => CARD[x!.card].kind === 'champion');
              if (u && e.attackers.includes(u.iid)) atk = true;
            }
            if (e.type === 'progress' && e.side === 0) maxProg = Math.max(maxProg, e.count);
            if (e.type === 'awaken' && e.side === 0) awoke = true;
            if (e.type === 'death' && e.side === 0 && CARD[e.card].kind === 'champion') died = true;
          }
          s = r.state;
        }
        if (champIn) played++;
        if (atk) attacked++;
        if (maxProg >= 1) prog1++;
        if (maxProg >= 2) prog2++;
        if (offered) awokOffered++;
        if (awoke) awok++;
        if (died) dies++;
        goalCounts.push(maxProg);
        goalDone += maxProg >= 2 ? 1 : 0;
      }
      rows.push(
        `${ALL_DECKS[hero].id}: games ${games} champion fielded ${played} (avg round ${(playedRound / Math.max(1, played)).toFixed(1)}), champion attacked ${attacked}, goal progress>=1 ${prog1}, >=2 ${prog2}, awaken offered ${awokOffered}, awakened ${awok}, champion died ${dies}`,
      );
    }
    console.log('PROBE51\n' + rows.join('\n'));
  },
  600000,
);
