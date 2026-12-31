/** The one animation a creature on the battle stage is playing. CSS keys every body animation on this single value, so two states can never compete on selector weight; a fainted creature stays down whatever beat is still pending. */
export type StageAction = 'idle' | 'attack' | 'cast' | 'hurt' | 'down';
export type AnimKind = 'attack' | 'hurt' | 'faint' | 'cast';
export interface StageAnim {
  side: 0 | 1;
  /** which fighter of that side; left out, all of them */ i?: number;
  kind: AnimKind;
  n: number;
}

export const stageAction = (anim: StageAnim | null, side: 0 | 1, fainted: boolean, i?: number): StageAction => {
  if (fainted) return 'down';
  if (!anim || anim.side !== side || (anim.i !== undefined && i !== undefined && anim.i !== i)) return 'idle';
  return anim.kind === 'faint' ? 'down' : anim.kind;
};
