import { useState, type CSSProperties } from 'react';
import type { UiSnapshot } from '../../bridge/UiSnapshot';
import { roundedTime } from '../../core/Math';
import { CONTRACTS } from '../../content/meta';
import { HERO_BY_ID } from '../../content/heroes';
import { heroPainting } from '../../presentation/forms/heroArt';
import { Ask, PauseMenu as PauseLayer } from '../../ui/Frame';
import { BuildStrip } from './BuildStrip';
import '../pause.css';

interface Props {
  s: UiSnapshot;
  online?: boolean;
  modeLabel?: string;
  onResume: () => void;
  onHome: () => void;
  onSettings: () => void;
}
/** Rush pause: the hero of this run in their present form, the way out on the left, and the run so far (place, rules, numbers, build) on the right. */
export function PauseMenu({ s, online = false, modeLabel, onResume, onHome, onSettings }: Props) {
  const [ask, setAsk] = useState(false);
  const hero = HERO_BY_ID[s.hero],
    form = s.form > 0 ? hero?.forms[s.form] : null,
    contract = s.contract ? CONTRACTS.find(c => c.id === s.contract) : null;
  const loss = online ? 'You leave the room and the run ends for you without marks.' : 'The run ends here and pays no marks.';
  const facts: [string, string][] = [
    ['Time', roundedTime(s.seconds)],
    ['Level', String(s.level)],
    ['Kills', s.kills.toLocaleString('en-US')],
    ['Seed', String(s.seed)],
  ];
  if (ask)
    return (
      <Ask
        title="Abandon this run?"
        kicker={`${roundedTime(s.seconds)} played, level ${s.level}`}
        yes="Abandon run"
        no="Keep fighting"
        onYes={onHome}
        onNo={() => setAsk(false)}
        testId="abandon-ask"
        yesTestId="abandon-yes"
        noTestId="abandon-no"
      >
        {loss}
      </Ask>
    );
  return (
    <PauseLayer
      testId="pause-menu"
      closeTestId="modal-x"
      kicker={online ? 'Online run' : (modeLabel ?? 'Run')}
      note={online ? 'The run is paused for both runners.' : s.partner ? 'Both runners are paused.' : 'Nothing moves until you resume.'}
      onClose={onResume}
      entries={[
        {
          id: 'resume',
          label: 'Resume run',
          hint: 'Back into the fight, exactly where it stopped.',
          testId: 'pause-resume',
          run: onResume,
        },
        { id: 'settings', label: 'Settings', hint: 'Sound, screen effects and controls.', testId: 'pause-settings', run: onSettings },
        { id: 'abandon', label: 'Abandon run', hint: loss, tone: 'danger', testId: 'pause-abandon', run: () => setAsk(true) },
      ]}
      art={heroPainting(s.hero, s.form)}
      side={
        <div className="pz-run" style={{ '--hc': hero?.accent ?? '#5fd6d0' } as CSSProperties}>
          <header>
            <b>{hero?.name ?? s.hero}</b>
            <span>{form ?? hero?.title}</span>
          </header>
          <p className="pz-where">
            <b>{s.arenaName}</b>
            {(s.partner || online) && <span>{online ? 'Online co-op' : 'Couch co-op'}</span>}
          </p>
          {contract && (
            <p className="pz-contract">
              <b>{contract.name}</b>
              <span>{contract.rule}</span>
            </p>
          )}
          <dl className="kz-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <BuildStrip owned={s.owned} title="Build" />
        </div>
      }
    />
  );
}
