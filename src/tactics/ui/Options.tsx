/** Battle options, shared by the title, practice and the camp menu: grouped into combat, presentation and learning so each choice reads with its explanation. */
import type { ReactNode } from 'react';
import { Select, type Choice } from '../../app/ui/Select';
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import { paceOf, type BattlePace, type TacticsSettings } from '../presentation/BattleController';

export const TIMINGS: readonly Choice<TacticsSettings['timing']>[] = [{ value: 'standard', label: 'Standard', hint: '600 ms window' }, { value: 'extended', label: 'Extended', hint: 'Wider windows' }, { value: 'auto', label: 'Automatic defence', hint: 'No prompts' }];
export const PACES: readonly Choice<BattlePace>[] = [{ value: 'cinematic', label: 'Cinematic', hint: 'Slowest, every beat held' }, { value: 'standard', label: 'Standard', hint: 'Readable, recommended' }, { value: 'quick', label: 'Quick', hint: 'Fast animations' }];
export const withPace = (s: TacticsSettings, pace: BattlePace): TacticsSettings => ({ ...s, pace, quick: pace === 'quick' });

/** A labelled switch. Still a real checkbox, so keyboard, pointer and tests treat it as one. */
export function Toggle({ on, onChange, label, note, testId }: { on: boolean; onChange: (on: boolean) => void; label: string; note?: ReactNode; testId?: string }) {
  return <label className={`tx-toggle ${on ? 'on' : ''}`}><span className="tx-tg-copy"><b>{label}</b>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} data-testid={testId}/><em aria-hidden="true">{on ? 'ON' : 'OFF'}</em></label>;
}

export function Options({ settings, onSettings, difficulty, onDifficulty, tutorials, onTutorials, training, onTraining }: { settings: TacticsSettings; onSettings: (s: TacticsSettings) => void; difficulty?: Difficulty; onDifficulty?: (d: Difficulty) => void; tutorials?: boolean; onTutorials?: (on: boolean) => void; training?: boolean; onTraining?: (on: boolean) => void }) {
  return <div className="tx-options">
    <section className="tx-opt-group"><h3><i aria-hidden="true">⚔</i>Combat</h3>
      <Select label="Timing prompts" value={settings.timing} onChange={timing => onSettings({ ...settings, timing })} testId="tx-opt-timing" choices={TIMINGS}/>
      {difficulty && onDifficulty && <Select label="Difficulty" value={difficulty} onChange={onDifficulty} testId="tx-opt-difficulty" note={DIFFICULTY[difficulty].text} choices={(Object.keys(DIFFICULTY) as Difficulty[]).map(d => ({ value: d, label: DIFFICULTY[d].name }))}/>}
    </section>
    <section className="tx-opt-group"><h3><i aria-hidden="true">✦</i>Presentation</h3>
      <Select label="Battle pace" value={paceOf(settings)} onChange={p => onSettings(withPace(settings, p))} testId="tx-opt-pace" choices={PACES}/>
      <Toggle on={settings.reduced} onChange={reduced => onSettings({ ...settings, reduced })} label="Reduced effects" note="Fewer flashes, shakes and zooms" testId="tx-opt-reduced"/>
    </section>
    {(onTutorials || onTraining) && <section className="tx-opt-group"><h3><i aria-hidden="true">✎</i>Learning</h3>
      {onTutorials && <Toggle on={!!tutorials} onChange={onTutorials} label="Battle lessons" note="Short tips the first time a mechanic appears" testId="tx-opt-tutorials"/>}
      {onTraining && <Toggle on={!!training} onChange={onTraining} label="Training" note="Every gauge starts full, so you can try any form or art at once" testId="tx-opt-training"/>}
    </section>}
  </div>;
}
