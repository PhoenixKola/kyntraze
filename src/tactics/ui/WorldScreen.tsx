/** Exploration: the walkable map, its heads-up display, and everything that opens over it (story, chapter cards, the world map, the camp menu, encounter plates and finds). */
import Phaser from 'phaser';
import { makeGame } from '../../game/phaserGame';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { closeOpenSelect, moveFocus, stepRange } from '../../app/ui/useControllerNav';
import { selectJustClosed } from '../../ui/selectState';
import { Sheet } from '../../ui/Frame';
import { AREAS } from '../campaign/areas';
import type { AreaId } from '../campaign/steps';
import { CHAPTERS, SCENES, type Line } from '../campaign/story';
import {
  acknowledge,
  chapterOf,
  completed,
  has,
  mark,
  markers,
  objective,
  pending,
  roster,
  settle,
  smallTalk,
  SPEAKER,
  takePart,
  talkQuest,
  travel,
  type CampaignState,
  type Found,
} from '../campaign/state';
import { worldView } from '../campaign/things';
import { HEROES } from '../content';
import { ITEMS } from '../content/items';
import { levelOf, rest, type Done, type Profile } from '../progression/profile';
import { txCue, txDuck, txMusic, txStop } from '../presentation/audio';
import type { TacticsSettings } from '../presentation/BattleController';
import { SH, SW, portraitUrl } from '../presentation/views';
import { exportSave, importSave, type TacticsSave } from '../save/save';
import { WorldController, type Thing } from '../world/WorldController';
import { WorldScene } from '../world/WorldScene';
import { CampMenu, type MenuTab } from './CampMenu';
import { Plate } from './Plate';
import { ChapterCard, Credits, Dialogue, SceneView } from './Story';
import { WorldMap } from './WorldMap';
import { icon, itemEffects } from './format';
import { usePad } from './usePad';

type Overlay =
  | { type: 'map' }
  | { type: 'menu'; tab: MenuTab; rest: boolean }
  | { type: 'talk'; title: string; lines: Line[]; after?: Overlay; reward?: Found['reward'] }
  | { type: 'found'; reward: NonNullable<Found['reward']>; title: string }
  | { type: 'rest' }
  | { type: 'plate'; encounter: string; title?: string; needs?: string; state: 'story' | 'trial' | 'cleared' }
  | { type: 'trial'; scene: string; plate: Overlay }
  | { type: 'replay'; scene: string }
  | null;
export type Origin = 'story' | 'archive';
interface Props {
  save: TacticsSave;
  persist: (s: TacticsSave) => void;
  saveRef: React.MutableRefObject<TacticsSave>;
  settings: TacticsSettings;
  onSettings: (s: TacticsSettings) => void;
  notice: string;
  onNotice: () => void;
  onBattle: (encounter: string, from: Origin, needs?: string) => void;
  onTitle: () => void;
  openMenu?: MenuTab | null;
}

export function WorldScreen({ save, persist, saveRef, settings, onSettings, notice, onNotice, onBattle, onTitle, openMenu }: Props) {
  const campaign = save.campaign!,
    profile = save.profile;
  const [over, setOver] = useState<Overlay>(openMenu ? { type: 'menu', tab: openMenu, rest: false } : null),
    [toast, setToast] = useState(''),
    [said, setSaid] = useState(''),
    [credits, setCredits] = useState(false),
    [travelling, setTravelling] = useState(false);
  const commit = useCallback(
    (c: CampaignState, p?: Profile) => persist({ ...saveRef.current, campaign: c, profile: p ?? saveRef.current.profile }),
    [persist, saveRef],
  );
  // a fight won before this screen opened (or in an older save) has already satisfied its step
  useEffect(() => {
    const next = settle(campaign, profile);
    if (next !== campaign) commit(next);
  }, [campaign, profile, commit]);
  const now = pending(campaign, profile),
    showCredits = credits || (completed(campaign) && !has(campaign, 'credits'));
  const view = useMemo(() => worldView(campaign, profile), [campaign, profile]);
  const interact = useRef<(t: Thing) => void>(() => undefined);
  // one controller and one Phaser game per area and party look
  const sceneKey = `${view.area}:${view.leader}:${view.follower ?? ''}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: one controller per area and party look
  const ctl = useMemo(
    () =>
      new WorldController(view, [campaign.x, campaign.y], settings.reduced, {
        onInteract: t => interact.current(t),
        onRest: (x, y) => {
          const c = saveRef.current.campaign;
          if (c && c.area === view.area) persist({ ...saveRef.current, campaign: { ...c, x: Math.round(x), y: Math.round(y) } });
        },
      }),
    [sceneKey],
  );
  useEffect(() => {
    ctl.setView(view);
  }, [ctl, view]);
  ctl.frozen = !!over || !!now || showCredits || travelling;
  const near = useSyncExternalStore(ctl.subscribe, ctl.snapshot) >= 0 ? ctl.thing(ctl.near) : null;
  const host = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const game = makeGame({
      type: Phaser.AUTO,
      parent: el,
      width: el.clientWidth || SW,
      height: el.clientHeight || SH,
      backgroundColor: '#05090e',
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.NO_CENTER },
      scene: [new WorldScene(ctl)],
      input: { keyboard: false, gamepad: false },
    });
    if (import.meta.env.DEV) (window as unknown as { __TXW_QA__?: unknown }).__TXW_QA__ = { ctl, game };
    return () => {
      delete (window as unknown as { __TXW_QA__?: unknown }).__TXW_QA__;
      game.destroy(true);
      txStop();
    };
  }, [ctl]);
  useEffect(() => {
    txDuck(1);
    txMusic(AREAS[view.area].music as Parameters<typeof txMusic>[0]);
  }, [view.area]);
  useEffect(
    () => () => {
      txMusic('title');
    },
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const give = (f: Found) => {
    commit(f.campaign, f.profile);
    if (f.reward) txCue('syn:tx_win', 0.5);
    setOver({ type: 'talk', title: f.title, lines: f.lines, reward: f.reward });
  };
  interact.current = (t: Thing) => {
    const c = saveRef.current.campaign!,
      p = saveRef.current.profile;
    txCue('syn:tx_good', 0.35);
    if (t.kind === 'gate') setOver({ type: 'map' });
    else if (t.kind === 'rest') {
      const healed = rest(p);
      commit({ ...c, checkpoint: c.area, x: Math.round(ctl.pos[0]), y: Math.round(ctl.pos[1]) }, healed);
      setOver(c.area === 'nexus' ? { type: 'menu', tab: 'camp', rest: true } : { type: 'rest' });
    } else if (t.kind === 'part') {
      const f = takePart(c, p, t.ref);
      if (f) give(f);
    } else if (t.kind === 'npc') {
      const quest = talkQuest(c, p, t.ref);
      if (quest) {
        give(quest);
        return;
      }
      const lines: Line[] = [{ who: SPEAKER[t.ref], text: smallTalk(c, t.ref) }];
      setOver({
        type: 'talk',
        title: t.label,
        lines,
        after:
          t.ref === 'bram'
            ? { type: 'menu', tab: 'camp', rest: false }
            : t.ref === 'hesta'
              ? { type: 'menu', tab: 'codex', rest: false }
              : null,
      });
    } else {
      const m = markers(c, p, c.area).find(x => x.encounter === t.ref);
      if (!m) return;
      const plate: Overlay = { type: 'plate', encounter: t.ref, title: m.title, needs: m.needs, state: m.state };
      if (m.trial && !has(c, `scene:${m.trial.before}`)) setOver({ type: 'trial', scene: m.trial.before, plate });
      else setOver(plate);
    }
  };
  const apply = (d: Done) => {
    if (!d.ok) {
      setSaid(d.reason);
      return;
    }
    setSaid('');
    persist({ ...saveRef.current, profile: d.profile });
  };
  const close = () => {
    setSaid('');
    setOver(null);
  };
  const goTo = (a: AreaId) => {
    setOver(null);
    setTravelling(true);
    window.setTimeout(
      () => {
        const c = saveRef.current.campaign!;
        commit(travel(c, saveRef.current.profile, a));
        setTravelling(false);
      },
      settings.reduced ? 0 : 420,
    );
  };
  const done = () => {
    if (!now) return;
    const before = roster(saveRef.current.campaign!),
      next = acknowledge(saveRef.current.campaign!, saveRef.current.profile, now),
      joined = roster(next).filter(h => !before.includes(h));
    commit(next);
    if (joined.length) {
      setToast(`${HEROES[joined[0]].name} joined the party`);
      txCue('syn:tx_win', 0.6);
    }
  };

  const exportNow = () => {
    const url = URL.createObjectURL(new Blob([exportSave(saveRef.current)], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = 'fracture-tactics-save.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaid('Save exported as fracture-tactics-save.json.');
  };

  /* keys: movement while the map is free, menus otherwise */
  const keys = useRef(new Set<string>());
  const state = useRef({ over, blocked: false });
  state.current = { over, blocked: !!now || showCredits || travelling };
  const press = (k: string, pad = false): boolean => {
    const s = state.current;
    if (s.blocked) return false;
    // the app-wide pad nav drives an open sheet, and the press that closed one must not open the menu
    if (pad && (document.querySelector('.kz-scrim, .kz-layer') || performance.now() - openedAt.current < 120)) return true;
    if (s.over) {
      // the app-wide pad nav already drives an open drop-down; acting here too would step or close twice
      if (pad && (selectJustClosed() || (document.activeElement as HTMLElement | null)?.closest('[data-select-pop]'))) return true;
      if (pad && k === 'escape' && closeOpenSelect()) return true;
      if (s.over.type === 'talk' || s.over.type === 'trial' || s.over.type === 'replay' || s.over.type === 'map') return false;
      if (k === 'escape' || (k === 'm' && s.over.type === 'menu')) {
        close();
        return true;
      }
      const dir = ({ arrowup: 'UP', arrowdown: 'DOWN', arrowleft: 'LEFT', arrowright: 'RIGHT' } as const)[k as 'arrowup'],
        box = root.current?.querySelector<HTMLElement>('[data-nav]') ?? root.current;
      if (dir && box && pad && stepRange(document.activeElement, dir)) return true;
      if (dir && box) {
        moveFocus(box.querySelector<HTMLElement>('.tx-overlay') ?? box, dir);
        return true;
      }
      if (pad && k === ' ') {
        if (performance.now() - openedAt.current > 250) (document.activeElement as HTMLElement | null)?.click();
        return true;
      }
      return false;
    }
    if (k === 'escape' || k === 'm') {
      setOver({ type: 'menu', tab: 'party', rest: false });
      return true;
    }
    if (pad) return false;
    if (k === 'e' || k === 'enter' || k === ' ') {
      ctl.act();
      return true;
    }
    return false;
  };
  const pressRef = useRef(press);
  pressRef.current = press;
  // the press that opened a panel must not also confirm something on it
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, [over?.type, now]);
  useEffect(() => {
    const MOVE: Record<string, [number, number]> = {
      w: [0, -1],
      arrowup: [0, -1],
      s: [0, 1],
      arrowdown: [0, 1],
      a: [-1, 0],
      arrowleft: [-1, 0],
      d: [1, 0],
      arrowright: [1, 0],
    };
    const steer = () => {
      let x = 0,
        y = 0;
      for (const k of keys.current) {
        x += MOVE[k][0];
        y += MOVE[k][1];
      }
      ctl.input = { x: Math.sign(x), y: Math.sign(y) };
    };
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(),
        s = state.current;
      if (MOVE[k] && !s.over && !s.blocked) {
        keys.current.add(k);
        steer();
        e.preventDefault();
        return;
      }
      if (e.repeat && !MOVE[k]) return;
      if (pressRef.current(k)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (keys.current.delete(e.key.toLowerCase())) steer();
    };
    const stop = () => {
      keys.current.clear();
      steer();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', stop);
      stop();
    };
  }, [ctl]);
  useEffect(() => {
    if (over || now) {
      keys.current.clear();
      ctl.input = { x: 0, y: 0 };
    }
  }, [over, now, ctl]);
  useEffect(() => {
    if (over?.type === 'menu' || over?.type === 'rest')
      (
        root.current?.querySelector<HTMLElement>('.tm-menu [aria-selected="true"]') ??
        root.current?.querySelector<HTMLElement>('.tx-overlay button')
      )?.focus();
  }, [over?.type, over && over.type === 'menu' ? over.tab : '']);
  usePad(k => {
    pressRef.current(k.toLowerCase(), true);
  }, 'Escape');

  const o = objective(campaign, profile),
    kept = completed(campaign),
    [, goal, more] = /^(.+?)(?:\.\s+(.+))?$/.exec(o.text) ?? ['', o.text, ''],
    chapter = CHAPTERS[chapterOf(campaign) - 1],
    party = roster(campaign),
    ordered = [view.leader, ...party.filter(h => h !== view.leader)];
  const hide = !!now || showCredits || over?.type === 'menu' || over?.type === 'replay' || over?.type === 'trial';
  return (
    <div className={`tx-wrap tx-world ${settings.reduced ? 'calm' : ''}`} data-testid="tx-world" data-area={view.area} ref={root}>
      <div role="group" className="tx-world-canvas" ref={host} aria-label={`${AREAS[view.area].name}, exploration map`} />
      <div className="tx-world-veil" aria-hidden="true" />
      {!hide && (
        <div className="tx-whud">
          <div className="where" key={view.area}>
            <small>{completed(campaign) ? 'The watch' : `Chapter ${chapter.n}: ${chapter.name}`}</small>
            <b data-testid="tx-area-name">{AREAS[view.area].name}</b>
          </div>
          <button
            type="button"
            className="goal"
            onClick={() => setOver({ type: 'menu', tab: 'quests', rest: false })}
            data-testid="tx-objective"
          >
            <i className="crest" aria-hidden="true">
              <img src={icon(kept ? 'menu_story' : o.encounter ? 'impact' : 'menu_quest')} alt="" />
            </i>
            <span>
              <small>{kept ? 'Story complete' : o.area !== view.area ? `Next: ${AREAS[o.area].name}` : 'Objective'}</small>
              <b>{goal}</b>
              {more && <em>{more}</em>}
            </span>
            <i className="go" aria-hidden="true" />
          </button>
          <nav aria-label="Menu">
            <button type="button" onClick={() => setOver({ type: 'menu', tab: 'party', rest: false })} data-testid="tx-open-menu">
              <img src={icon('menu_camp')} alt="" />
              <span>
                Camp <kbd>M</kbd>
              </span>
            </button>
          </nav>
          <ul className="party" aria-label="Party">
            {ordered.map(h => {
              const s = profile.heroes[h],
                share = s.ko ? 0 : Math.max(1, Math.round(s.hp * 100));
              return (
                <li key={h} className={s.ko ? 'ko' : ''}>
                  <img src={portraitUrl(h, 0)} alt={HEROES[h].name} />
                  <div>
                    <b>
                      {HEROES[h].name} <small>Lv {levelOf(profile, h)}</small>
                    </b>
                    <i style={{ '--p': share / 100 } as CSSProperties} />
                  </div>
                </li>
              );
            })}
          </ul>
          {near && !over && (
            <button type="button" className="prompt" onClick={() => ctl.act()} data-testid="tx-prompt">
              <kbd>E</kbd>
              <b>{near.verb}</b>
              <span>{near.label || 'the remnant'}</span>
            </button>
          )}
          <p className="keys" key={`keys-${view.area}`}>
            <kbd>WASD</kbd> or click to walk <kbd>E</kbd> use <kbd>M</kbd> camp
          </p>
        </div>
      )}
      {toast && (
        <p className="tx-world-toast" role="status" data-testid="tx-toast">
          {toast}
        </p>
      )}
      {notice && (
        <p className="tx-note" role="alert">
          {notice}
          <button type="button" onClick={onNotice} aria-label="Dismiss">
            ×
          </button>
        </p>
      )}
      <div data-nav="">
        {over?.type === 'map' && <WorldMap campaign={campaign} profile={profile} onTravel={goTo} onClose={close} />}
        {over?.type === 'menu' && (
          <CampMenu
            tab={over.tab}
            onTab={tab => {
              setSaid('');
              setOver({ ...over, tab });
            }}
            campaign={campaign}
            profile={profile}
            settings={settings}
            canRest={over.rest}
            said={said}
            onApply={apply}
            onCampaign={c => commit(c)}
            onSettings={onSettings}
            onDifficulty={d => persist({ ...saveRef.current, profile: { ...saveRef.current.profile, difficulty: d } })}
            onRematch={id => setOver({ type: 'plate', encounter: id, state: 'cleared' })}
            onReplay={scene => setOver({ type: 'replay', scene })}
            onExport={exportNow}
            onImport={text => {
              const next = importSave(text);
              if (!next?.campaign) {
                setSaid('That file is not a Fracture Tactics story save.');
                return;
              }
              persist(next);
              setOver(null);
              setToast('Save imported');
            }}
            onClose={close}
            onTitle={onTitle}
          />
        )}
        {over?.type === 'plate' && (
          <Plate
            encounter={over.encounter}
            title={over.title}
            needs={over.needs}
            state={over.state}
            profile={profile}
            joined={party}
            onClose={close}
            onFight={() => {
              const e = over;
              setOver(null);
              commit({ ...saveRef.current.campaign!, x: Math.round(ctl.pos[0]), y: Math.round(ctl.pos[1]) });
              onBattle(e.encounter, e.state === 'cleared' ? 'archive' : 'story', e.needs);
            }}
          />
        )}
        {over?.type === 'rest' && (
          <Sheet
            title="Rested"
            size="s"
            className="tm-gift rested"
            testId="tx-rested"
            closeTestId="tx-rested-x"
            onClose={close}
            art={<img src={`${ASSET_BASE}art/tactics/story/key_end2.webp`} alt="" />}
            actions={
              <>
                <button
                  type="button"
                  className="kz-b"
                  onClick={() => setOver({ type: 'menu', tab: 'camp', rest: true })}
                  data-testid="tx-rest-camp"
                >
                  Open camp
                </button>
                <button type="button" className="kz-b primary" onClick={close} data-pad-default data-testid="tx-rest-done">
                  Walk on
                </button>
              </>
            }
          >
            <p>Everyone is whole again. If the party falls, you wake here.</p>
          </Sheet>
        )}
        {over?.type === 'talk' && !now && (
          <Dialogue
            field
            title={over.title}
            lines={over.lines}
            reduced={settings.reduced}
            onDone={() => setOver(over.reward ? { type: 'found', reward: over.reward, title: over.title } : (over.after ?? null))}
          />
        )}
        {over?.type === 'found' && (
          <Sheet
            title={ITEMS[over.reward.item].name}
            kicker={over.title}
            size="s"
            className={`tm-gift ${ITEMS[over.reward.item].rarity}`}
            testId="tx-found"
            closeTestId="tx-found-x"
            onClose={close}
            art={<img src={icon(ITEMS[over.reward.item].icon)} alt="" />}
            actions={
              <button type="button" className="kz-b primary" onClick={close} data-pad-default data-testid="tx-found-ok">
                Keep it
              </button>
            }
          >
            <p>{ITEMS[over.reward.item].text}</p>
            <p className="fx">{itemEffects(ITEMS[over.reward.item])}</p>
            <p className="shards">
              <img src={icon('cur_shard')} alt="Shards" />+{over.reward.shards}
            </p>
          </Sheet>
        )}
        {over?.type === 'trial' && (
          <SceneView
            scene={SCENES[over.scene]}
            reduced={settings.reduced}
            onDone={() => {
              commit(mark(saveRef.current.campaign!, `scene:${over.scene}`));
              setOver(over.plate);
            }}
          />
        )}
        {over?.type === 'replay' && (
          <SceneView
            scene={SCENES[over.scene]}
            reduced={settings.reduced}
            onDone={() => setOver({ type: 'menu', tab: 'codex', rest: false })}
          />
        )}
      </div>
      {now?.kind === 'scene' && <SceneView key={now.scene} scene={SCENES[now.scene]} reduced={settings.reduced} onDone={done} />}
      {now?.kind === 'chapter' && <ChapterCard key={now.step} n={now.n} onDone={done} />}
      {!now && showCredits && (
        <Credits
          reduced={settings.reduced}
          onDone={() => {
            setCredits(false);
            const c = saveRef.current.campaign!;
            commit({ ...mark(c, 'credits'), area: 'nexus', checkpoint: 'nexus', x: -1, y: -1 });
          }}
        />
      )}
      {travelling && (
        <div className="tx-travel" aria-hidden="true">
          <img src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" />
        </div>
      )}
    </div>
  );
}
