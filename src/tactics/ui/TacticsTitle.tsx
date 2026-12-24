/** The mode's own title screen: continue and new game are distinct, practice is a sandbox beside the story. */
import { useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { moveFocus } from '../../app/ui/useControllerNav';
import { AREAS } from '../campaign/areas';
import { chapterOf, completed, roster, type CampaignState } from '../campaign/state';
import { CHAPTERS } from '../campaign/story';
import type { Difficulty } from '../content/contracts';
import { levelOf, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import type { TacticsSettings } from '../presentation/BattleController';
import { Options, OptionsLayer } from './Options';
import { Sheet } from '../../ui/Frame';
import { useExitLabel } from '../../ui/exitLabel';

interface Props { campaign: CampaignState | null; profile: Profile; settings: TacticsSettings; note: string; onNote: () => void; onContinue: () => void; onNew: (difficulty: Difficulty) => void; onPractice: () => void; onSettings: (s: TacticsSettings) => void; onExit: () => void; /** `?unlock=all` */ unlocked: boolean; onOpenAll: () => void }
export function TacticsTitle({ campaign, profile, settings, note, onNote, onContinue, onNew, onPractice, onSettings, onExit, unlocked, onOpenAll }: Props) {
  const exitLabel = useExitLabel();
  const [panel, setPanel] = useState<'new' | 'options' | null>(null), [difficulty, setDifficulty] = useState<Difficulty>(profile.difficulty), root = useRef<HTMLElement>(null);
  const record = !campaign && Object.keys(profile.cleared).length > 0, canContinue = !!campaign || record;
  const at = useRef({ panel }); at.current = { panel };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') { e.preventDefault(); if (!at.current.panel) onExit(); return; }
      const dir = ({ arrowup: 'UP', arrowdown: 'DOWN', arrowleft: 'LEFT', arrowright: 'RIGHT' } as const)[k as 'arrowup'];
      if (dir && root.current) { e.preventDefault(); moveFocus(root.current, dir); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onExit]);
  useEffect(() => { root.current?.querySelector<HTMLElement>('.tx-title-menu button')?.focus(); }, []);
  const party = campaign ? roster(campaign) : [];
  return (
    <main ref={root} className="tx-menu tx-titlescreen" data-testid="tx-menu">
      <div className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/story/key_title.webp)` }} />
      <div className="tx-menu-shade" aria-hidden="true" />
      <div className="tx-title-block">
        <img src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" draggable={false} />
        <p>KYNTRAZE</p>
        <h1>
          <span>FRACTURE</span>
          <span>TACTICS</span>
        </h1>
        <h2>The Far Side</h2>
        {unlocked && (
          <p className="unlocked" data-testid="tx-unlocked">
            EVERYTHING UNLOCKED · SEPARATE SAVE
          </p>
        )}
      </div>
      <nav className="tx-title-menu" aria-label="Fracture Tactics">
        {canContinue && (
          <button type="button" className="tx-title-btn primary" onClick={onContinue} data-testid="tx-continue" data-pad-default data-pad-start>
            <img src={`${ASSET_BASE}ui/icons/menu_tactics.png`} alt="" />
            <span>
              <b>{campaign ? 'CONTINUE' : 'BEGIN WITH YOUR RECORD'}</b>
              <small>
                {campaign
                  ? `${completed(campaign) ? 'The watch is kept' : `Chapter ${chapterOf(campaign)} · ${CHAPTERS[chapterOf(campaign) - 1].name}`} · ${AREAS[campaign.area].name}`
                  : 'Start the story with the levels and gear you already earned'}
              </small>
            </span>
          </button>
        )}
        <button
          type="button"
          className={`tx-title-btn ${canContinue ? '' : 'primary'}`}
          onClick={() => setPanel('new')}
          data-testid="tx-newgame"
          {...(canContinue ? {} : { 'data-pad-default': true })}
        >
          <img src={`${ASSET_BASE}ui/icons/menu_map.png`} alt="" />
          <span>
            <b>NEW GAME</b>
            <small>Five chapters, four keepers, one seam</small>
          </span>
        </button>
        {unlocked && campaign && !completed(campaign) && (
          <button type="button" className="tx-title-btn" onClick={onOpenAll} data-testid="tx-open-all">
            <img src={`${ASSET_BASE}ui/icons/menu_map.png`} alt="" />
            <span>
              <b>ALL ADVENTURES</b>
              <small>Every realm open, every fight ready to replay</small>
            </span>
          </button>
        )}
        <button type="button" className="tx-title-btn" onClick={onPractice} data-testid="tx-tab-practice">
          <img src={`${ASSET_BASE}ui/icons/menu_quest.png`} alt="" />
          <span>
            <b>PRACTICE</b>
            <small>Any encounter, every form, no rewards</small>
          </span>
        </button>
        <button type="button" className="tx-title-btn" onClick={() => setPanel('options')} data-testid="tx-title-options">
          <img src={`${ASSET_BASE}ui/icons/menu_settings.png`} alt="" />
          <span>
            <b>OPTIONS</b>
            <small>Timing, speed and effects</small>
          </span>
        </button>
        <button type="button" className="tx-btn quiet back" onClick={onExit} data-testid="tx-back" data-pad-cancel>
          ← {exitLabel.toUpperCase()}
        </button>
      </nav>
      {campaign && (
        <aside className="tx-title-party" aria-label="Your party">
          {party.map(h => (
            <figure key={h}>
              <img src={portraitUrl(h, 0)} alt={h} />
              <figcaption>Lv {levelOf(profile, h)}</figcaption>
            </figure>
          ))}
        </aside>
      )}
      {note && (
        <p className="tx-note" role="alert">
          {note}
          <button type="button" onClick={onNote} aria-label="Dismiss">
            ×
          </button>
        </p>
      )}
      {panel === 'options' && <OptionsLayer kicker="Fracture Tactics" settings={settings} onSettings={onSettings} onClose={() => setPanel(null)} />}
      {panel === 'new' && (
        <Sheet
          title="New game"
          kicker="Five chapters, four keepers, one seam"
          size="xl"
          onClose={() => setPanel(null)}
          closeTestId="tx-panel-x"
          actions={
            <>
              <button type="button" className="kz-b" onClick={() => setPanel(null)} data-testid="tx-new-cancel" data-pad-cancel {...(canContinue ? { 'data-pad-default': true } : {})}>
                {canContinue ? 'Keep playing what I have' : 'Not yet'}
              </button>
              <button type="button" className="kz-b primary" onClick={() => onNew(difficulty)} data-testid="tx-new-confirm" {...(canContinue ? {} : { 'data-pad-default': true })}>
                {canContinue ? 'Erase and begin' : 'Begin the story'}
              </button>
            </>
          }
        >
          {canContinue && (
            <p className="tx-newwarn" data-testid="tx-new-warn">
              {unlocked
                ? 'This restarts the story in the unlock-all save, with everything still unlocked. Your normal save is not touched.'
                : 'This replaces your current Fracture Tactics progress: story, levels, equipment and shards. Fracture Rush is not touched.'}
            </p>
          )}
          <Options settings={settings} onSettings={onSettings} difficulty={difficulty} onDifficulty={setDifficulty} />
          <p className="tx-newlater">Everything here can be changed later from the camp menu.</p>
        </Sheet>
      )}
    </main>
  );
}
