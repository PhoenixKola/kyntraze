/** B50 The Fractured Paths: the adventure's own screens: hub, hero choice, story, route map, rewards, merchant, shrine, rest, deck, codex, badges and the summary. Every choice is a call into the pure run layer (`adventure/run.ts`) and every result is saved at once. */
import { type View, Codex, Badges, How, Credits, HeroPick, Hub, Summary } from './AdventureHub';
import { MapView } from './AdventureMap';
import { RewardView, MerchantView, ShrineView, RestView } from './AdventureStops';
import { Story, Status, DeckView } from './adventureParts';
import { useState } from 'react';
import { Ask } from '../../ui/Frame';
import { finishRun, noteSeen, type Settled } from '../adventure/rewards';
import { abandon, newRun, seeStory, startChapter, type Fight, type Run } from '../adventure/run';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';

export interface AdventureProps {
  /** the encounter in progress was left half way and can go on */ kept: boolean;
  /** coming back from a duel: land on the run, not the menu */ fromDuel?: boolean;
  /** the unlock-all store: every difficulty and codex entry is open */ everything: boolean;
  /** what the last duel paid (boss and badge notes), kept by the screen that ran it */ notes: string[];
  onNotes: (n: string[]) => void;
  save: LegendsSave;
  onSave: (s: LegendsSave) => void;
  onFight: (fight: Fight, run: Run, practice: boolean) => void;
  onBack: () => void;
  makeSeed: () => number;
}

/* ------------------------------------------------------------------ the adventure */
export function Adventure({ kept, save, onSave, onFight, onBack, makeSeed, notes, onNotes, everything, fromDuel }: AdventureProps) {
  const run = save.adventure.run;
  const [view, setView] = useState<View>(fromDuel && save.adventure.run ? 'run' : 'hub'),
    [modal, setModal] = useState<null | 'deck' | 'newrun' | 'abandon'>(null),
    setNotes = onNotes;
  const commit = (next: Run, extra?: (s: LegendsSave) => Settled) => {
    let s: LegendsSave = { ...save, adventure: { ...save.adventure, run: next } };
    const out: string[] = [];
    if (extra) {
      const r = extra(s);
      s = r.save;
      out.push(...r.notes);
    }
    s = noteSeen(s, { relics: next.relics });
    if (run && !run.result && next.result) {
      const r = finishRun(s, next);
      s = r.save;
      out.push(...r.notes);
    }
    setNotes(out);
    onSave(s);
  };
  const enterFight = (r: Run, practice = false) => {
    const f = practice ? r.last : r.fight;
    if (f) onFight(f, r, practice);
  };
  const begin = (hero: HeroId, asc: number) => {
    const r = newRun(hero, makeSeed(), asc);
    setNotes([]);
    setView('run');
    onSave({ ...save, adventure: { ...save.adventure, run: r } });
  };
  const wantsNew = () => (run && !run.result ? setModal('newrun') : setView('hero'));
  const dialog = (title: string, text: string, ok: string, onOk: () => void, testId: string) => (
    <Ask
      title={title}
      yes={ok}
      no="Keep playing"
      onYes={onOk}
      onNo={() => setModal(null)}
      testId={testId}
      yesTestId={`${testId}-ok`}
      noTestId={`${testId}-no`}
    >
      {text}
    </Ask>
  );

  if (view === 'codex') return <Codex save={save} everything={everything} onBack={() => setView('hub')} />;
  if (view === 'badges') return <Badges save={save} onBack={() => setView('hub')} />;
  if (view === 'how') return <How onBack={() => setView('hub')} />;
  if (view === 'credits') return <Credits onBack={() => setView('run')} />;
  if (view === 'hero') return <HeroPick save={save} everything={everything} onBegin={begin} onBack={() => setView('hub')} />;
  if (view === 'hub' || !run)
    return (
      <>
        <Hub kept={kept} save={save} onNew={wantsNew} onContinue={() => setView('run')} setView={setView} onBack={onBack} />
        {modal === 'newrun' &&
          dialog(
            'Replace your run?',
            'Starting a new run abandons the one in progress. It will count as a defeat in your record.',
            'Abandon and start a new run',
            () => {
              if (run) commit(abandon(run));
              setModal(null);
              setView('hero');
            },
            'lg-ad-newrun',
          )}
      </>
    );

  const readScenes = (ids: string[], then: (r: Run) => Run) => {
    let r = run;
    for (const id of ids) r = seeStory(r, id);
    commit(then(r), s => ({ save: noteSeen(s, { scenes: ids }), notes: [] }));
  };
  if (run.stage === 'story') {
    const ids = [...(run.chapter === 1 && !run.story.includes('prologue') ? ['prologue'] : []), `ch${run.chapter}`];
    return <Story key={ids.join()} hero={run.hero} ids={ids} onDone={read => readScenes(read, startChapter)} />;
  }
  const endScene = run.result === 'victory' ? 'end' : 'defeat';
  if (run.stage === 'over') {
    if (!run.story.includes(endScene))
      return <Story key={endScene} hero={run.hero} ids={[endScene]} onDone={read => readScenes(read, r => r)} />;
    return (
      <Summary
        run={run}
        notes={notes}
        onNew={() => setView('hero')}
        onHub={() => setView('hub')}
        onCredits={() => setView('credits')}
        onPractice={run.result === 'defeat' && run.last ? () => enterFight(run, true) : null}
      />
    );
  }
  const status = <Status run={run} openDeck={() => setModal('deck')} />;
  return (
    <>
      {run.stage === 'reward' ? (
        <RewardView run={run} notes={notes} commit={r => commit(r)} status={status} />
      ) : run.stage === 'merchant' ? (
        <MerchantView run={run} commit={commit} status={status} />
      ) : run.stage === 'shrine' ? (
        <ShrineView run={run} commit={commit} status={status} />
      ) : run.stage === 'rest' ? (
        <RestView run={run} commit={commit} status={status} />
      ) : (
        <MapView
          run={run}
          commit={commit}
          kept={kept}
          enterFight={enterFight}
          status={status}
          leave={() => setView('hub')}
          abandon={run.stage === 'map' ? () => setModal('abandon') : null}
        />
      )}
      {modal === 'deck' && <DeckView run={run} onClose={() => setModal(null)} />}
      {modal === 'abandon' &&
        dialog(
          'Abandon this run?',
          'The run ends as a defeat. Your collection and profile are kept.',
          'Abandon the run',
          () => {
            setModal(null);
            commit(abandon(run));
          },
          'lg-ad-abandon-dialog',
        )}
    </>
  );
}
