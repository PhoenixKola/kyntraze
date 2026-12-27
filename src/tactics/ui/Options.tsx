/** Battle options, shared by the title, practice, the camp menu and the pause: what the fight asks of you, how it looks and what it teaches. */
import { DemoFlash, DemoSpeed, DemoWindow, Options as Body, OptionsScreen, PickRow, SwitchRow } from '../../ui/Options';
import { AccessRows } from '../../ui/AccessRows';
import type { Choice } from '../../app/ui/Select';
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import { paceOf, type BattlePace, type TacticsSettings } from '../presentation/BattleController';

export const TIMINGS: readonly Choice<TacticsSettings['timing']>[] = [
  { value: 'standard', label: 'Standard', hint: '600 ms window' },
  { value: 'extended', label: 'Extended', hint: 'Wider windows' },
  { value: 'auto', label: 'Automatic defence', hint: 'No prompts' },
];
export const PACES: readonly Choice<BattlePace>[] = [
  { value: 'cinematic', label: 'Cinematic', hint: 'Slowest, every beat held' },
  { value: 'standard', label: 'Standard', hint: 'Readable, recommended' },
  { value: 'quick', label: 'Quick', hint: 'Fast animations' },
];
export const withPace = (s: TacticsSettings, pace: BattlePace): TacticsSettings => ({ ...s, pace, quick: pace === 'quick' });

const RATE: Record<BattlePace, number> = { cinematic: 0.7, standard: 1, quick: 2 },
  WINDOW = { standard: 0.45, extended: 0.9, auto: 0 };
interface Props {
  settings: TacticsSettings;
  onSettings: (s: TacticsSettings) => void;
  difficulty?: Difficulty;
  onDifficulty?: (d: Difficulty) => void;
  tutorials?: boolean;
  onTutorials?: (on: boolean) => void;
  training?: boolean;
  onTraining?: (on: boolean) => void /** test ids start with this */;
  ids?: string;
}
export function Rows({
  settings,
  onSettings,
  difficulty,
  onDifficulty,
  tutorials,
  onTutorials,
  training,
  onTraining,
  ids = 'tx-opt',
}: Props) {
  return (
    <>
      <h4>Combat</h4>
      <PickRow
        label="Timing prompts"
        note="How long you have to strike, dodge and parry."
        value={settings.timing}
        onChange={timing => onSettings({ ...settings, timing })}
        testId={`${ids}-timing`}
        choices={TIMINGS}
        show={<DemoWindow size={WINDOW[settings.timing]} />}
      />
      {difficulty && onDifficulty && (
        <PickRow
          label="Difficulty"
          note={DIFFICULTY[difficulty].text}
          value={difficulty}
          onChange={onDifficulty}
          testId={`${ids}-difficulty`}
          choices={(Object.keys(DIFFICULTY) as Difficulty[]).map(d => ({ value: d, label: DIFFICULTY[d].name }))}
        />
      )}
      <h4>Presentation</h4>
      <PickRow
        label="Battle pace"
        note="How long each blow is held on screen."
        value={paceOf(settings)}
        onChange={p => onSettings(withPace(settings, p))}
        testId={`${ids}-pace`}
        choices={PACES}
        show={<DemoSpeed rate={RATE[paceOf(settings)]} />}
      />
      <SwitchRow
        label="Reduced effects"
        note="Fewer flashes, shakes and zooms. Damage and warnings stay."
        on={settings.reduced}
        onChange={reduced => onSettings({ ...settings, reduced })}
        testId={`${ids}-reduced`}
        show={<DemoFlash calm={settings.reduced} />}
      />
      {(onTutorials || onTraining) && <h4>Learning</h4>}
      {onTutorials && (
        <SwitchRow
          label="Battle lessons"
          note="Short tips the first time a mechanic appears."
          on={!!tutorials}
          onChange={onTutorials}
          testId={`${ids}-tutorials`}
        />
      )}
      {onTraining && (
        <SwitchRow
          label="Training"
          note="Every gauge starts full, so you can try any form or art at once."
          on={!!training}
          onChange={onTraining}
          testId={`${ids}-training`}
        />
      )}
    </>
  );
}
export const Options = ({ explain = true, ...p }: Props & { explain?: boolean }) => (
  <Body explain={explain}>
    <Rows {...p} />
  </Body>
);
export const OptionsLayer = ({
  onClose,
  kicker,
  doneTestId = 'tx-options-done',
  ...p
}: Props & { onClose: () => void; kicker: string; doneTestId?: string }) => (
  <OptionsScreen kicker={kicker} onClose={onClose} doneTestId={doneTestId}>
    <Rows {...p} />
    <AccessRows />
  </OptionsScreen>
);
