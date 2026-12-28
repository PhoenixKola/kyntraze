/** Fracture Tactics entry point: its own screen tree (title, story map, practice, party select, battle) behind one title-screen button. One mounted Phaser canvas at a time, destroyed on every exit; its own recoverable save; never touches Rush progression. */
import '../styles';
import { useCalm } from '../../ui/feel';
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { restore as restoreState } from '../core/save';
import type { DrillMove } from '../core/drill';
import type { BattleOptions } from '../core/actors';
import type { BattleState } from '../core/types';
import type { Difficulty } from '../content/contracts';
import { ENCOUNTERS } from '../content';
import { battleTitle, mark, newCampaign, roster, settle, wake } from '../campaign/state';
import { blankProfile, claimVictory, contractOptions, contractSeed, spendSupplies, type Reward } from '../progression/profile';
import { BattleController, type Result, type TacticsSettings } from '../presentation/BattleController';
import { BattleScene } from '../presentation/BattleScene';
import { txDuck, txMusic, txStop } from '../presentation/audio';
import { RES, VH, VW, sizeView } from '../presentation/views';
import { activeKey, blankSave, browserKV, loadSave, recordResult, writeSave, type TacticsSave } from '../save/save';
import { openStory, unlockedNewGame, withEverything } from '../save/unlockAll';
import { isUnlockAll } from '../../core/profileStore';
import { BattleHud, type Ending } from './BattleHud';
import { Coach } from './Coach';
import { FormReveal } from '../../ui/FormReveal';
import { art } from './format';
import type { MenuTab } from './CampMenu';
import { PartySelect } from './PartySelect';
import { Practice } from './Practice';
import { TacticsTitle } from './TacticsTitle';
import { WorldScreen, type Origin } from './WorldScreen';

type Mode = 'practice' | 'contract';
interface Run {
  id: string;
  seed: number;
  training: boolean;
  party: string[];
  mode: Mode;
  from: Origin;
  needs?: string;
  options?: BattleOptions;
  restore?: string;
  bag?: Record<string, number>;
  /** the timing trainer against one attack */ drill?: DrillMove;
  serial: number;
}
interface Pick {
  id: string;
  mode: Mode;
  from: Origin;
  needs?: string;
}
type Screen = 'title' | 'world' | 'practice';
const seedNow = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) & 0x7fffffff;

function Battle({
  run,
  settings,
  saveRef,
  persist,
  onSettings,
  onRetry,
  onSuspend,
  onLeave,
  onBack,
  onWake,
}: {
  run: Run;
  settings: TacticsSettings;
  saveRef: React.MutableRefObject<TacticsSave>;
  persist: (s: TacticsSave) => void;
  onSettings: (s: TacticsSettings) => void;
  onRetry: () => void;
  onSuspend: () => void;
  onLeave: () => void;
  onBack: () => void;
  onWake: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const contract = run.mode === 'contract',
    story = contract && run.from === 'story';
  // biome-ignore lint/correctness/useExhaustiveDependencies: a battle is created once per run; settings are applied live below
  const ctl = useMemo(() => {
    // what the bag held at the last write: only the difference is taken from the profile
    let bag = { ...(run.bag ?? run.options?.supplies ?? {}) };
    // a practice battle never overwrites or clears a suspended story battle
    const keeps = () => !contract && saveRef.current.session?.mode === 'contract';
    const hooks = {
      onSafe: (json: string, st: BattleState) => {
        if (keeps()) return;
        const profile = contract ? spendSupplies(saveRef.current.profile, bag, st.items) : saveRef.current.profile;
        bag = { ...st.items };
        persist({
          ...saveRef.current,
          profile,
          session: {
            encounter: run.id,
            seed: run.seed,
            training: run.training,
            party: run.party,
            snapshot: json,
            at: Date.now(),
            mode: run.mode,
            from: run.from,
            bag,
          },
        });
      },
      // the reward, the record and the cleared battle are one write: a reload can never claim it twice or lose it
      onOver: (r: Result, st: BattleState) => {
        let profile = saveRef.current.profile;
        if (contract && r.outcome === 'won') {
          const c = claimVictory(profile, run.id, st, bag);
          profile = c.profile;
          setReward(c.reward);
        } else if (contract) profile = spendSupplies(profile, bag, st.items);
        bag = { ...st.items };
        // the story moves on in the same write as the reward
        const campaign = saveRef.current.campaign;
        persist({
          ...recordResult(saveRef.current, run.id, r.outcome === 'won', r.turns),
          profile,
          campaign: campaign && contract ? settle(campaign, profile) : campaign,
          session: keeps() ? saveRef.current.session : null,
        });
      },
    };
    const restored = run.restore ? BattleController.fromSnapshot(run.restore, run.seed, settings, hooks) : null;
    return (
      restored ??
      new BattleController(run.id, run.seed, settings, run.options ?? { training: run.training, party: run.party, drill: run.drill }, hooks)
    );
    // a battle is created once per run (serial); settings are applied live below
  }, [run.serial]);
  ctl.settings = settings;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => sizeView(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    measure();
    const scene = new BattleScene(ctl);
    const game = makeGame({
      type: Phaser.AUTO,
      parent: el,
      width: VW * RES,
      height: VH * RES,
      backgroundColor: '#070d12',
      pixelArt: false,
      antialias: false,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [scene],
      input: { keyboard: false, gamepad: false },
    });
    if (import.meta.env.DEV) (window as unknown as { __TX_QA__?: unknown }).__TX_QA__ = { ctl, game };
    const shape = new ResizeObserver(() => {
      if (!el.clientWidth || !measure()) return;
      game.scale.setGameSize(VW * RES, VH * RES);
      scene.fit();
    });
    shape.observe(el);
    const nearest = () => {
      for (const k of Object.keys(game.textures.list))
        if (k.startsWith('tx-h-') || k.startsWith('tx-foe')) game.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST);
    };
    const t = window.setInterval(() => {
      if (ctl.mode !== 'loading') {
        nearest();
        window.clearInterval(t);
      }
    }, 120);
    return () => {
      window.clearInterval(t);
      shape.disconnect();
      delete (window as unknown as { __TX_QA__?: unknown }).__TX_QA__;
      game.destroy(true);
      txStop();
      txDuck(1);
      txMusic('title');
    };
  }, [ctl]);
  const endings = (outcome: 'won' | 'lost'): Ending[] => {
    const again: Ending = { id: 'tx-retry', label: outcome === 'won' ? 'Fight again' : 'Try again', run: onRetry },
      back: Ending = {
        id: 'tx-exit',
        label: !contract ? 'Back to the training ground' : run.from === 'archive' ? 'Back to camp' : 'Continue',
        run: onBack,
      };
    if (!story) return [again, back];
    return outcome === 'won' ? [back] : [again, { id: 'tx-wake', label: 'Wake at the last rest point', run: onWake }];
  };
  const campaign = saveRef.current.campaign;
  const note = !contract
    ? 'Practice battle: no rewards, nothing here touches your story or Fracture Rush.'
    : 'No reward. Supplies you used are gone; your party is as it was before the fight.';
  return (
    <div className="tx-wrap" style={{ '--bg': `url(${art(`${ENCOUNTERS[run.id].arena}_bg.webp`)})` } as CSSProperties}>
      <div className="tx-bleed" aria-hidden="true" />
      <div className="tx-stage" data-testid="tx-battle">
        <div role="group" className="tx-canvas" ref={host} aria-label="Fracture Tactics battlefield" />
        <BattleHud
          ctl={ctl}
          settings={settings}
          contract={contract}
          reward={reward}
          title={contract ? battleTitle(run.id) : undefined}
          joined={contract && campaign ? roster(campaign) : undefined}
          note={note}
          endings={endings}
          leaveLabels={contract ? ['Save and quit to title', 'Retreat'] : ['Save and leave', run.drill ? 'End training' : 'End practice']}
          onRetry={onRetry}
          onSettings={onSettings}
          onSuspend={onSuspend}
          onLeave={onLeave}
        />
        {story && campaign?.tutorials && (
          <Coach
            ctl={ctl}
            seen={campaign.flags}
            onSeen={id => {
              const c = saveRef.current.campaign;
              if (c) persist({ ...saveRef.current, campaign: mark(c, `lesson:${id}`) });
            }}
            onOff={() => {
              const c = saveRef.current.campaign;
              if (c) persist({ ...saveRef.current, campaign: { ...c, tutorials: false } });
            }}
          />
        )}
      </div>
      <FormReveal />
    </div>
  );
}

export function TacticsRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
  const kv = useMemo(() => browserKV(), []),
    key = useMemo(() => activeKey(), []);
  const loaded = useMemo(() => loadSave(kv, key), [kv, key]);
  const unlocked = useMemo(() => isUnlockAll(), []);
  const [save, setSave] = useState<TacticsSave>(() => (unlocked ? withEverything(loaded.save) : loaded.save));
  const saveRef = useRef(save);
  saveRef.current = save;
  const [note, setNote] = useState(
    loaded.recovered === 'backup'
      ? 'Your Tactics save was damaged and has been restored from its backup.'
      : loaded.recovered === 'fresh'
        ? 'Your Tactics save could not be read, so a fresh one was started. Fracture Rush is unaffected.'
        : '',
  );
  const persist = useCallback(
    (s: TacticsSave) => {
      saveRef.current = s;
      setSave(s);
      writeSave(kv, s, key);
    },
    [kv, key],
  );
  const [screen, setScreen] = useState<Screen>(entry === 'practice' ? 'practice' : 'title'),
    [run, setRun] = useState<Run | null>(null),
    serial = useRef(0),
    [training, setTraining] = useState(false);
  const [picking, setPicking] = useState<Pick | null>(null),
    [said, setSaid] = useState(''),
    [menu, setMenu] = useState<MenuTab | null>(null);
  useCalm(save.settings.reduced);
  const settings = save.settings;
  const setSettings = (s: TacticsSettings) => persist({ ...saveRef.current, settings: s });
  const start = (p: Pick, party: string[], tr = training) => {
    if (p.mode === 'practice') {
      setPicking(null);
      setRun({ id: p.id, seed: seedNow(), training: tr, party, mode: p.mode, from: p.from, serial: ++serial.current });
      return;
    }
    const profile = saveRef.current.profile,
      o = contractOptions(profile, p.id, party, { story: true });
    const refuse = !o.ok ? o.reason : p.needs && !party.includes(p.needs) ? 'This fight needs a hero you did not pick.' : '';
    if (refuse || !o.ok) {
      setRun(null);
      setPicking(p);
      setSaid(refuse);
      return;
    }
    setPicking(null);
    setSaid('');
    setRun({
      id: p.id,
      seed: contractSeed(profile, p.id),
      training: false,
      party,
      mode: p.mode,
      from: p.from,
      needs: p.needs,
      options: o.options,
      serial: ++serial.current,
    });
  };
  const resume = () => {
    const se = saveRef.current.session;
    if (!se) return;
    setRun({
      id: se.encounter,
      seed: se.seed,
      training: se.training,
      party: se.party,
      mode: se.mode,
      from: se.from ?? 'story',
      bag: se.bag,
      restore: se.snapshot,
      serial: ++serial.current,
    });
  };
  // a battle saved by an older rules version cannot be resumed
  const session = save.session && restoreState(save.session.snapshot) ? save.session : null;
  const enterStory = () => {
    setScreen('world');
    if (session?.mode === 'contract') resume();
  };
  const cont = () => {
    if (!saveRef.current.campaign) persist({ ...saveRef.current, campaign: newCampaign() });
    setMenu(null);
    enterStory();
  };
  const newGame = (difficulty: Difficulty) => {
    const s = saveRef.current;
    const fresh = unlocked ? unlockedNewGame(difficulty) : { profile: { ...blankProfile(), difficulty }, campaign: newCampaign() };
    persist({ ...blankSave(), settings: s.settings, records: s.records, ...fresh });
    setMenu(null);
    setScreen('world');
  };
  const openAll = () => {
    persist(openStory(saveRef.current));
    setMenu(null);
    setScreen('world');
  };
  const leaveRun = (to: Screen, tab: MenuTab | null = null) => {
    setRun(null);
    setPicking(null);
    setMenu(tab);
    setScreen(to);
  };

  useEffect(
    () => () => {
      txStop();
    },
    [],
  );
  if (run) {
    const back = () =>
      leaveRun(run.mode === 'practice' ? 'practice' : 'world', run.from === 'archive' && run.mode === 'contract' ? 'archive' : null);
    return (
      <Battle
        key={run.serial}
        run={run}
        settings={settings}
        saveRef={saveRef}
        persist={persist}
        onSettings={setSettings}
        onRetry={() => start({ id: run.id, mode: run.mode, from: run.from, needs: run.needs }, run.party, run.training)}
        onSuspend={() => leaveRun(run.mode === 'practice' ? 'practice' : 'title')}
        onLeave={() => {
          if (run.drill) return back();
          if (run.mode === 'contract' || saveRef.current.session?.mode !== 'contract') persist({ ...saveRef.current, session: null });
          back();
        }}
        onBack={back}
        onWake={() => {
          const c = saveRef.current.campaign;
          if (c) {
            const w = wake(c, saveRef.current.profile);
            persist({ ...saveRef.current, campaign: w.campaign, profile: w.profile, session: null });
          }
          leaveRun('world');
        }}
      />
    );
  }
  if (picking) {
    const story = picking.mode === 'contract',
      joined = story && save.campaign ? roster(save.campaign) : undefined;
    return (
      <PartySelect
        encounter={picking.id}
        initial={save.party}
        profile={story ? save.profile : undefined}
        joined={joined}
        required={picking.needs}
        title={story ? battleTitle(picking.id) : undefined}
        notice={said}
        onBack={() => {
          setPicking(null);
          setSaid('');
        }}
        onBegin={party => {
          persist({ ...saveRef.current, party });
          start(picking, party);
        }}
      />
    );
  }
  if (screen === 'world' && save.campaign)
    return (
      <WorldScreen
        save={save}
        persist={persist}
        saveRef={saveRef}
        settings={settings}
        onSettings={setSettings}
        notice={note}
        onNotice={() => setNote('')}
        openMenu={menu}
        onBattle={(encounter, from, needs) => {
          setMenu(null);
          setSaid('');
          setPicking({ id: encounter, mode: 'contract', from, needs });
        }}
        onTitle={() => {
          setMenu(null);
          setScreen('title');
        }}
      />
    );
  if (screen === 'practice')
    return (
      <Practice
        save={save}
        training={training}
        resumable={session?.mode === 'practice'}
        onTraining={setTraining}
        onSettings={setSettings}
        onPick={id => setPicking({ id, mode: 'practice', from: 'archive' })}
        onDrill={(id, drill) =>
          setRun({
            id,
            seed: seedNow(),
            training: false,
            party: [save.party[0] ?? 'kai'],
            mode: 'practice',
            from: 'archive',
            drill,
            serial: ++serial.current,
          })
        }
        onResume={resume}
        onBack={() => setScreen('title')}
      />
    );
  return (
    <TacticsTitle
      campaign={save.campaign}
      profile={save.profile}
      settings={settings}
      note={note}
      onNote={() => setNote('')}
      onContinue={cont}
      onNew={newGame}
      onPractice={() => setScreen('practice')}
      onSettings={setSettings}
      onExit={onExit}
      unlocked={unlocked}
      onOpenAll={openAll}
    />
  );
}
