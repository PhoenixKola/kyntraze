/** Battle options, shared by the title, practice and the camp menu. */
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import type { TacticsSettings } from '../presentation/BattleController';

export function Options({ settings, onSettings, difficulty, onDifficulty, tutorials, onTutorials, training, onTraining }: { settings: TacticsSettings; onSettings: (s: TacticsSettings) => void; difficulty?: Difficulty; onDifficulty?: (d: Difficulty) => void; tutorials?: boolean; onTutorials?: (on: boolean) => void; training?: boolean; onTraining?: (on: boolean) => void }) {
  return <div className="tx-options">
    <label>Timing prompts<select value={settings.timing} onChange={e => onSettings({ ...settings, timing: e.target.value as TacticsSettings['timing'] })} data-testid="tx-opt-timing"><option value="standard">Standard · 600 ms window</option><option value="extended">Extended · wider windows</option><option value="auto">Automatic defence (no prompts)</option></select></label>
    {difficulty && onDifficulty && <label>Difficulty<select value={difficulty} onChange={e => onDifficulty(e.target.value as Difficulty)} data-testid="tx-opt-difficulty">{(Object.keys(DIFFICULTY) as Difficulty[]).map(d => <option key={d} value={d}>{DIFFICULTY[d].name}</option>)}</select><small>{DIFFICULTY[difficulty].text}</small></label>}
    <label className="chk"><input type="checkbox" checked={settings.quick} onChange={e => onSettings({ ...settings, quick: e.target.checked })} data-testid="tx-opt-quick"/>Quick presentation</label>
    <label className="chk"><input type="checkbox" checked={settings.reduced} onChange={e => onSettings({ ...settings, reduced: e.target.checked })} data-testid="tx-opt-reduced"/>Reduced effects</label>
    {onTutorials && <label className="chk"><input type="checkbox" checked={!!tutorials} onChange={e => onTutorials(e.target.checked)} data-testid="tx-opt-tutorials"/>Show battle lessons</label>}
    {onTraining && <label className="chk"><input type="checkbox" checked={!!training} onChange={e => onTraining(e.target.checked)} data-testid="tx-opt-training"/>Training: every gauge starts full <small>(try any form or art at once)</small></label>}
  </div>;
}
