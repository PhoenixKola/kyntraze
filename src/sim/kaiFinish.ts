/** Pass D4: boss-kill provenance for Kai. Pushed once at the real HP-to-zero transition of a boss core (parts never reach here), after the outcome is applied, so `final`
 *  is the truth (the run ended on this kill). The renderer's finisher director reads it; nothing here changes damage, score, rewards or the result. */
import type { GameState, Enemy } from './GameState';
import type { HitOpts, KillSrc } from './B22Hooks';

/** event `b`: the killing source (0 = an ordinary hit / unknown) */
const FINISH_SRC: readonly (KillSrc | 'hit')[] = ['hit', 'auto', 'sig', 'ult', 'trans', 'trans_final'];
/** the major (directed) finish is reserved for a signature, earned-ultimate or Transcendence last blow on a boss that ended the run */
const isMajorFinish = (src: KillSrc | 'hit', final: boolean) =>
  final && (src === 'sig' || src === 'ult' || src === 'trans' || src === 'trans_final');
export function kaiFinish(s: GameState, boss: Enemy, o?: HitOpts) {
  const src = o?.kill ?? 'hit';
  s.abilityEvents.push({
    id: s.nextId++,
    kind: 'kai_finish',
    x: boss.x,
    y: boss.y,
    n: s.player.form,
    b: FINISH_SRC.indexOf(src),
    tx: s.phase === 'victory' ? 1 : 0,
    ty: boss.radius,
    slot: s.party?.cur,
  });
}
export function finishOf(ev: { n?: number; b?: number; tx?: number; ty?: number }) {
  const src = FINISH_SRC[ev.b ?? 0] ?? 'hit',
    final = ev.tx === 1;
  return { form: ev.n ?? 0, src, final, radius: ev.ty ?? 60, major: isMajorFinish(src, final) };
}
/** the authored finish for a kill: one per form, and The Final Silence when the Transcendence incision itself was the last blow */
export type FinishName = 'last_comet' | 'solar_severance' | 'thunderbreak' | 'silent_verdict' | 'final_silence';
export function finishName(form: number, src: string): FinishName {
  if (src === 'trans_final') return 'final_silence';
  return form >= 3 ? 'silent_verdict' : form === 2 ? 'thunderbreak' : form === 1 ? 'solar_severance' : 'last_comet';
}
