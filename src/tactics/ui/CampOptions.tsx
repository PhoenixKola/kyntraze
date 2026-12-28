/** The options page of the camp: every setting asks one question and shows all its answers, each with what it does. */
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import { paceOf, type TacticsSettings } from '../presentation/BattleController';
import { icon } from './format';
import { withPace } from './Options';

interface Answer<T> {
  value: T;
  label: string;
  note: string;
}
const TIMING: Answer<TacticsSettings['timing']>[] = [
    { value: 'standard', label: 'Standard', note: 'You have 0.6 seconds' },
    { value: 'extended', label: 'Relaxed', note: 'You have more time' },
    { value: 'auto', label: 'Automatic', note: 'Heroes defend themselves' },
  ],
  LEVEL: Answer<Difficulty>[] = [
    { value: 'story', label: DIFFICULTY.story.name, note: '20% less health, softer hits' },
    { value: 'normal', label: DIFFICULTY.normal.name, note: 'As the game is meant to be' },
    { value: 'challenging', label: DIFFICULTY.challenging.name, note: '18% more health, harder hits' },
  ],
  PACE: Answer<ReturnType<typeof paceOf>>[] = [
    { value: 'cinematic', label: 'Cinematic', note: 'Slow, every blow is held' },
    { value: 'standard', label: 'Standard', note: 'Easy to follow' },
    { value: 'quick', label: 'Quick', note: 'Short animations' },
  ],
  EFFECTS: Answer<boolean>[] = [
    { value: false, label: 'Full', note: 'Flashes, shakes and zooms' },
    { value: true, label: 'Calm', note: 'Few of them' },
  ],
  LESSONS: Answer<boolean>[] = [
    { value: true, label: 'Show', note: 'When something is new' },
    { value: false, label: 'Hide', note: 'No tips' },
  ];

function Question<T extends string | boolean>({
  art,
  title,
  ask,
  value,
  answers,
  onChange,
  testId,
}: {
  art: string;
  title: string;
  ask: string;
  value: T;
  answers: Answer<T>[];
  onChange: (v: T) => void;
  testId: string;
}) {
  return (
    <section className="co-q" role="radiogroup" aria-label={title} data-testid={testId}>
      <img src={icon(art)} alt="" />
      <header>
        <h3>{title}</h3>
        <p>{ask}</p>
      </header>
      <div>
        {answers.map(a => (
          <button
            key={String(a.value)}
            type="button"
            role="radio"
            aria-checked={a.value === value}
            onClick={() => onChange(a.value)}
            data-testid={`${testId}-${a.value}`}
          >
            <b>{a.label}</b>
            <small>{a.note}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
export function CampOptions({
  settings,
  onSettings,
  difficulty,
  onDifficulty,
  tutorials,
  onTutorials,
}: {
  settings: TacticsSettings;
  onSettings: (s: TacticsSettings) => void;
  difficulty: Difficulty;
  onDifficulty: (d: Difficulty) => void;
  tutorials: boolean;
  onTutorials: (on: boolean) => void;
}) {
  return (
    <div className="co-list">
      <Question
        art="reversal"
        title="Time to react"
        ask="How long you have to press when a strike lands or a blow comes at you."
        value={settings.timing}
        answers={TIMING}
        onChange={timing => onSettings({ ...settings, timing })}
        testId="tx-opt-timing"
      />
      <Question
        art="impact"
        title="Difficulty"
        ask="How strong your foes are. Rewards stay the same."
        value={difficulty}
        answers={LEVEL}
        onChange={onDifficulty}
        testId="tx-opt-difficulty"
      />
      <Question
        art="dash"
        title="Battle speed"
        ask="How fast the animations play."
        value={paceOf(settings)}
        answers={PACE}
        onChange={p => onSettings(withPace(settings, p))}
        testId="tx-opt-pace"
      />
      <Question
        art="nova"
        title="Screen effects"
        ask="Damage and warnings always stay visible."
        value={settings.reduced}
        answers={EFFECTS}
        onChange={reduced => onSettings({ ...settings, reduced })}
        testId="tx-opt-reduced"
      />
      <Question
        art="menu_lessons"
        title="Battle tips"
        ask="Short lessons the first time you meet a rule."
        value={tutorials}
        answers={LESSONS}
        onChange={onTutorials}
        testId="tx-opt-tutorials"
      />
    </div>
  );
}
