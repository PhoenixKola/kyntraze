/** The in-battle coach: shows one lesson card the first time it becomes relevant. It never blocks input, can be dismissed or switched off, and every lesson stays in the codex. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { LESSON_BY_ID, type LessonId } from '../campaign/lessons';
import { ENCOUNTERS } from '../content';
import { RULES } from '../core/rules';
import type { BattleController } from '../presentation/BattleController';

/** The lessons that apply to this moment, most urgent first. */
function lessonsNow(ctl: BattleController): LessonId[] {
  const s = ctl.state,
    out: LessonId[] = [];
  if (ctl.mode === 'reaction') return ['defence'];
  if (ctl.mode === 'timing') return ['strike'];
  if (ctl.mode !== 'command' || !s.active) return out;
  const a = s.actors.find(x => x.id === s.active);
  if (!a || a.side !== 'hero') return out;
  const heroes = s.actors.filter(x => x.side === 'hero');
  out.push('commands', 'queue');
  if (heroes.length > 1) out.push('party');
  if (a.energy < 25) out.push('energy');
  if (s.actors.some(x => x.side === 'enemy' && x.brk && !x.ko) && ENCOUNTERS[s.encounter].tier !== 'normal') out.push('break');
  if (a.form === 0 && a.forms.length > 1 && a.drive >= RULES.transform.cost * 3) out.unshift('transform');
  if (a.form > 0 && a.od >= RULES.odMax) out.unshift('overdrive');
  if (a.arts && a.ult >= RULES.ult.max) out.unshift('ultimate');
  if (heroes.length > 1 && s.link >= RULES.link.max) out.unshift('link');
  if (a.hp < a.maxHp * 0.5 && Object.values(s.items).some(n => n > 0)) out.unshift('items');
  return out;
}
export function Coach({
  ctl,
  seen,
  onSeen,
  onOff,
}: {
  ctl: BattleController;
  seen: string[];
  onSeen: (id: LessonId) => void;
  onOff: () => void;
}) {
  useSyncExternalStore(
    l => ctl.subscribe(l),
    () => ctl.version,
  );
  const [held, setHeld] = useState<LessonId | null>(null);
  const due = lessonsNow(ctl).find(id => !seen.includes(`lesson:${id}`)) ?? null;
  useEffect(() => {
    if (!held && due) setHeld(due);
  }, [held, due]);
  // a card stays until the player moves on from the moment it was about
  const mode = ctl.mode,
    [shownIn, setShownIn] = useState<string | null>(null);
  useEffect(() => {
    if (held && shownIn === null && (mode === 'command' || mode === 'reaction' || mode === 'timing'))
      setShownIn(`${mode}:${ctl.state.active}:${ctl.state.stats.turns}`);
  }, [held, mode, shownIn, ctl]);
  useEffect(() => {
    if (!held || shownIn === null) return;
    if (mode !== 'command') return;
    if (shownIn !== `${mode}:${ctl.state.active}:${ctl.state.stats.turns}`) {
      onSeen(held);
      setHeld(null);
      setShownIn(null);
    }
  });
  if (!held || ctl.paused || mode === 'over') return null;
  const l = LESSON_BY_ID[held];
  return (
    <aside className="tx-coach" data-testid="tx-coach" role="note">
      <small>LESSON</small>
      <b>{l.title}</b>
      <p>{l.text}</p>
      <div>
        <button
          type="button"
          className="tx-btn primary"
          onClick={() => {
            onSeen(held);
            setHeld(null);
            setShownIn(null);
          }}
          data-testid="tx-coach-ok"
        >
          GOT IT
        </button>
        <button
          type="button"
          className="tx-link-btn"
          onClick={() => {
            onOff();
            setHeld(null);
          }}
          data-testid="tx-coach-off"
        >
          Turn lessons off
        </button>
      </div>
    </aside>
  );
}
