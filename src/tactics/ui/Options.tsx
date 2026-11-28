/** Battle options, shared by the title, practice and the camp menu. */
import { Select, type Choice } from '../../app/ui/Select';
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import type { TacticsSettings } from '../presentation/BattleController';

export const TIMINGS: readonly Choice<TacticsSettings['timing']>[] = [{ value: 'standard', label: 'Standard', hint: '600 ms window' }, { value: 'extended', label: 'Extended', hint: 'Wider windows' }, { value: 'auto', label: 'Automatic defence', hint: 'No prompts' }];

export function Options({ settings, onSettings, difficulty, onDifficulty, tutorials, onTutorials, training, onTraining }: { settings: TacticsSettings; onSettings: (s: TacticsSettings) => void; difficulty?: Difficulty; onDifficulty?: (d: Difficulty) => void; tutorials?: boolean; onTutorials?: (on: boolean) => void; training?: boolean; onTraining?: (on: boolean) => void }) {
  return <div className="tx-options">
    <Select label="Timing prompts" value={settings.timing} onChange={timing => onSettings({ ...settings, timing })} testId="tx-opt-timing" choices={TIMINGS}/>
    {difficulty && onDifficulty && <Select label="Difficulty" value={difficulty} onChange={onDifficulty} testId="tx-opt-difficulty" note={DIFFICULTY[difficulty].text} choices={(Object.keys(DIFFICULTY) as Difficulty[]).map(d => ({ value: d, label: DIFFICULTY[d].name }))}/>}
    <label className="chk"><input type="checkbox" checked={settings.quick} onChange={e => onSettings({ ...settings, quick: e.target.checked })} data-testid="tx-opt-quick"/>Quick presentation</label>
    <label className="chk"><input type="checkbox" checked={settings.reduced} onChange={e => onSettings({ ...settings, reduced: e.target.checked })} data-testid="tx-opt-reduced"/>Reduced effects</label>
    {onTutorials && <label className="chk"><input type="checkbox" checked={!!tutorials} onChange={e => onTutorials(e.target.checked)} data-testid="tx-opt-tutorials"/>Show battle lessons</label>}
    {onTraining && <label className="chk"><input type="checkbox" checked={!!training} onChange={e => onTraining(e.target.checked)} data-testid="tx-opt-training"/>Training: every gauge starts full <small>(try any form or art at once)</small></label>}
  </div>;
}
