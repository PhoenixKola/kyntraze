/** The mode's own title screen: continue and new game are distinct, practice is a sandbox beside the story. */
import { useEffect, useRef, useState } from 'react';
import { moveFocus } from '../../app/ui/useControllerNav';
import { AREAS } from '../campaign/areas';
import { chapterOf, completed, roster, type CampaignState } from '../campaign/state';
import { CHAPTERS } from '../campaign/story';
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import type { Gauntlet } from '../progression/gauntlet';
import { levelOf, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import type { TacticsSettings } from '../presentation/BattleController';
import { Options, OptionsLayer } from './Options';
import { Sheet } from '../../ui/Frame';
import { Back, bg, realmScene } from './Kit';
import { art, icon } from './format';
import { ArtCover } from '../../ui/ArtCover';
import { useExitLabel } from '../../ui/exitLabel';

interface Props {
  campaign: CampaignState | null;
  profile: Profile;
  gauntlet: Gauntlet;
  settings: TacticsSettings;
  note: string;
  onNote: () => void;
  onContinue: () => void;
  onNew: (difficulty: Difficulty) => void;
  onPractice: () => void;
  onGauntlet: () => void;
  onSettings: (s: TacticsSettings) => void;
  onExit: () => void /** `?unlock=all` */;
  unlocked: boolean;
  onOpenAll: () => void;
}
const Item = ({
  id,
  icon: ico,
  label,
  note: small,
  run,
  first = false,
}: {
  id: string;
  icon: string;
  label: string;
  note: string;
  run: () => void;
  first?: boolean;
}) => (
  <button type="button" onClick={run} data-testid={id} {...(first ? { 'data-pad-default': true } : {})}>
    <img src={icon(ico)} alt="" />
    <span>
      <b>{label}</b>
      <small>{small}</small>
    </span>
  </button>
);

export function TacticsTitle({
  campaign,
  profile,
  gauntlet,
  settings,
  note,
  onNote,
  onContinue,
  onNew,
  onPractice,
  onGauntlet,
  onSettings,
  onExit,
  unlocked,
  onOpenAll,
}: Props) {
  const exitLabel = useExitLabel();
  const [panel, setPanel] = useState<'new' | 'options' | null>(null),
    [difficulty, setDifficulty] = useState<Difficulty>(profile.difficulty),
    root = useRef<HTMLElement>(null);
  const record = !campaign && Object.keys(profile.cleared).length > 0,
    canContinue = !!campaign || record;
  const at = useRef({ panel });
  at.current = { panel };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        e.preventDefault();
        if (!at.current.panel) onExit();
        return;
      }
      const dir = ({ arrowup: 'UP', arrowdown: 'DOWN', arrowleft: 'LEFT', arrowright: 'RIGHT' } as const)[k as 'arrowup'];
      if (dir && root.current) {
        e.preventDefault();
        moveFocus(root.current, dir);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onExit]);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('.tm-title nav button')?.focus();
  }, []);
  const n = campaign ? chapterOf(campaign) : 1,
    kept = !!campaign && completed(campaign);
  return (
    <main ref={root} className="tm tm-title" data-testid="tx-menu">
      <div className="tm-bg" aria-hidden="true" style={bg(art('story/key_title.webp'))} />
      <div className="col">
        <header>
          <h1>
            <span>Fracture</span> <span>Tactics</span>
          </h1>
          <p>The Far Side</p>
          {unlocked && <small data-testid="tx-unlocked">Everything unlocked, in a separate save</small>}
        </header>
        <nav aria-label="Fracture Tactics">
          {canContinue && (
            <button type="button" className="door" onClick={onContinue} data-testid="tx-continue" data-pad-default data-pad-start>
              <span className="pic" style={bg(realmScene(campaign ? CHAPTERS[n - 1].area : 'gloam'))} aria-hidden="true" />
              <span className="say">
                <b>{campaign ? 'Continue' : 'Begin with your record'}</b>
                <span>
                  {campaign
                    ? kept
                      ? 'The watch is kept'
                      : `Chapter ${n}: ${CHAPTERS[n - 1].name}`
                    : 'Start the story with the levels and gear you already earned'}
                </span>
                {campaign && <small>{AREAS[campaign.area].name}</small>}
              </span>
              {campaign && (
                <span role="img" className="party" aria-label="Your party">
                  {roster(campaign).map(h => (
                    <i key={h} className={h}>
                      <img src={portraitUrl(h, 0)} alt={h} />
                      <small>{levelOf(profile, h)}</small>
                    </i>
                  ))}
                </span>
              )}
              {campaign && (
                <span className="road" aria-hidden="true">
                  {CHAPTERS.map(c => (
                    <i key={c.n} className={kept || c.n < n ? 'done' : c.n === n ? 'on' : ''} />
                  ))}
                </span>
              )}
            </button>
          )}
          {!canContinue && (
            <button type="button" className="door" onClick={() => setPanel('new')} data-testid="tx-newgame" data-pad-default data-pad-start>
              <span className="pic" style={bg(realmScene('gloam'))} aria-hidden="true" />
              <span className="say">
                <b>Begin the story</b>
                <span>Five chapters on the far side of the seam</span>
              </span>
            </button>
          )}
          <div className="more">
            {canContinue && (
              <Item id="tx-newgame" icon="menu_enter" label="New game" note="Start the story over" run={() => setPanel('new')} />
            )}
            {unlocked && campaign && !kept && (
              <Item id="tx-open-all" icon="menu_map" label="All adventures" note="Every realm, every fight" run={onOpenAll} />
            )}
            <Item id="tx-tab-practice" icon="menu_tactics" label="Training ground" note="Any fight, every form" run={onPractice} />
            <Item
              id="tx-tab-gauntlet"
              icon="menu_quest"
              label="Gauntlet"
              note={gauntlet.run ? `Fight ${gauntlet.run.fight} waits` : 'Fight after fight'}
              run={onGauntlet}
            />
            <Item id="tx-title-options" icon="menu_settings" label="Options" note="Timing, pace, effects" run={() => setPanel('options')} />
          </div>
        </nav>
        <footer>
          <Back onClick={onExit} testId="tx-back">
            {exitLabel}
          </Back>
        </footer>
      </div>
      {note && (
        <p className="tx-note" role="alert">
          {note}
          <button type="button" onClick={onNote} aria-label="Dismiss">
            ×
          </button>
        </p>
      )}
      {panel === 'options' && (
        <OptionsLayer kicker="Fracture Tactics" settings={settings} onSettings={onSettings} onClose={() => setPanel(null)} />
      )}
      {panel === 'new' && (
        <Sheet
          title="New game"
          kicker="The Far Side"
          size="xl"
          className="tm-new"
          onClose={() => setPanel(null)}
          closeTestId="tx-panel-x"
          art={<img src={realmScene('gloam')} alt="" />}
          actions={
            <>
              <button
                type="button"
                className="kz-b"
                onClick={() => setPanel(null)}
                data-testid="tx-new-cancel"
                data-pad-cancel
                {...(canContinue ? { 'data-pad-default': true } : {})}
              >
                {canContinue ? 'Keep playing what I have' : 'Not yet'}
              </button>
              <button
                type="button"
                className="kz-b primary"
                onClick={() => onNew(difficulty)}
                data-testid="tx-new-confirm"
                {...(canContinue ? {} : { 'data-pad-default': true })}
              >
                {canContinue ? 'Erase and begin' : 'Begin the story'}
              </button>
            </>
          }
        >
          {canContinue && (
            <p className="warn" data-testid="tx-new-warn">
              {unlocked
                ? 'This restarts the story in the unlock-all save, with everything still unlocked. Your normal save is not touched.'
                : 'This replaces your current Fracture Tactics progress: story, levels, equipment and shards. Fracture Rush is not touched.'}
            </p>
          )}
          <h3 id="tm-diff">How hard should it hit?</h3>
          <div className="diff" role="radiogroup" aria-labelledby="tm-diff" data-testid="tx-opt-difficulty" data-value={difficulty}>
            {(Object.keys(DIFFICULTY) as Difficulty[]).map(d => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={difficulty === d}
                className={difficulty === d ? 'on' : ''}
                onClick={() => setDifficulty(d)}
                data-testid={`tx-opt-difficulty-${d}`}
              >
                <b>{DIFFICULTY[d].name}</b>
                <small>{DIFFICULTY[d].text}</small>
              </button>
            ))}
          </div>
          <Options explain={false} settings={settings} onSettings={onSettings} />
          <p className="later">Everything here can be changed later from the camp menu.</p>
        </Sheet>
      )}
      <ArtCover />
    </main>
  );
}
