/** Fracture Arena root: screen state machine, persistence, audio lifecycle and match orchestration. Lazy-loaded from the title screen. */
import '../styles';
import { useCalm } from '../../ui/feel';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildLineup } from '../core/lineup';
import { HERO_IDS, MODE_SIZE, type HeroId, type MatchCfg } from '../core/types';
import type { MatchResult } from '../core/results';
import { ArenaAudio } from '../presentation/audio';
import { LocalSession, type HumanSeat, type Session } from '../presentation/controller';
import { KeyboardMouse, Pad, SPLIT_P1, SPLIT_P2, padsConnected } from '../presentation/input';
import { arenaTouch } from '../presentation/touch';
import { applyMatch } from '../save/progress';
import { isUnlockAll } from '../../core/profileStore';
import {
  blankProfile,
  browserKV,
  clearProfile,
  fixtureProfile,
  loadProfile,
  writeProfile,
  type Profile,
  type Setup,
  type Settings,
} from '../save/save';
import { MAX_GOALS, clearGoals, loadGoals, makeClip, writeGoals, type GoalClip } from '../save/goals';
import type { MatchCtx, ModeApi, Screen } from './api';
import { EndScreen } from './End';
import { HeroesScreen } from './Heroes';
import { Home, type Dest } from './Home';
import { SetupScreen } from './Setup';
import { MatchScreen } from './MatchScreen';
import { RecordsScreen } from './Records';
import { OptionsPanel } from './Screens';
import { useAccess } from '../../ui/AccessRows';
import { useToasts } from './kit';
import { adviceFor, betterDifficulty } from '../core/advice';
import { DIFFICULTY } from '../core/bot';
import { SPECIAL_TEXT } from '../core/special';
import { useEscapeBack } from '../../ui/useEscapeBack';

const CupScreen = lazy(() => import('./CupScreen'));
const TrainScreen = lazy(() => import('./TrainScreen'));
const OnlineScreen = lazy(() => import('./OnlineScreen'));
const kv = browserKV();

export default function ArenaRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
  const [profile, setProfile] = useState<Profile>(() => (isUnlockAll() ? fixtureProfile() : loadProfile(kv)));
  const [screen, setScreen] = useState<Screen>(entry === 'cup' || entry === 'train' || entry === 'online' ? entry : 'home'),
    [options, setOptions] = useState(false),
    [session, setSession] = useState<Session | null>(null),
    [ctx, setCtx] = useState<MatchCtx | null>(null),
    [result, setResult] = useState<MatchResult | null>(null),
    [earned, setEarned] = useState<string[]>([]),
    [ask, setAsk] = useState<string | null>(null),
    [goals, setGoals] = useState<GoalClip[]>(() => loadGoals(kv));
  const audio = useRef<ArenaAudio | null>(null),
    profileRef = useRef(profile),
    root = useRef<HTMLDivElement>(null),
    sessionRef = useRef<Session | null>(null),
    toasts = useToasts();
  profileRef.current = profile;
  const s = profile.settings,
    { largeText } = useAccess();
  if (!audio.current) audio.current = new ArenaAudio();

  const commit = useCallback((next: Profile, got: string[] = []) => {
    profileRef.current = next;
    setProfile(next);
    if (!next.fixture) writeProfile(kv, next);
    if (got.length) setEarned(e => [...e, ...got]);
  }, []);
  const settings = useCallback(
    (p: Partial<Settings>) => {
      const cur = profileRef.current;
      commit({ ...cur, settings: { ...cur.settings, ...p } });
    },
    [commit],
  );
  const setup = useCallback((st: Setup) => commit({ ...profileRef.current, setup: st }), [commit]);

  useCalm(s.reducedMotion);
  useEffect(() => {
    audio.current?.setLevels({ master: s.master, music: s.music, sfx: s.sfx, ui: s.ui, muted: s.muted });
  }, [s.master, s.music, s.sfx, s.ui, s.muted]);
  useEffect(() => {
    const a = audio.current!,
      un = () => {
        a.unlock();
        if (!sessionRef.current) a.menuMusic();
      },
      click = (e: Event) => {
        const t = (e.target as HTMLElement | null)?.closest?.('button,[role=tab],[role=radio],[role=switch]');
        if (t && !t.hasAttribute('disabled'))
          a.sfx(
            t.classList.contains('primary') || t.classList.contains('ar-play') ? 'ok' : t.classList.contains('ar-back') ? 'back' : 'ui',
          );
      },
      hover = (e: Event) => {
        const t = (e.target as HTMLElement | null)?.closest?.('button,[role=tab],[role=radio],[role=switch]');
        if (t && t !== (hover as unknown as { last?: Element }).last) {
          (hover as unknown as { last?: Element }).last = t;
          a.sfx('hover');
        }
      };
    window.addEventListener('pointerdown', un);
    window.addEventListener('keydown', un);
    document.addEventListener('click', click, true);
    document.addEventListener('mouseover', hover);
    return () => {
      window.removeEventListener('pointerdown', un);
      window.removeEventListener('keydown', un);
      document.removeEventListener('click', click, true);
      document.removeEventListener('mouseover', hover);
      sessionRef.current?.dispose();
      a.dispose();
    };
  }, []);
  useEscapeBack(
    screen === 'cup' || screen === 'train' || screen === 'setup' || screen === 'heroes' || screen === 'records' || screen === 'cosmetics',
    () => setScreen('home'),
  );
  useEffect(() => {
    document.documentElement.dataset.arText = s.textLarge || largeText ? 'large' : '';
    return () => {
      delete document.documentElement.dataset.arText;
    };
  }, [s.textLarge, largeText]);

  const closeSession = useCallback(() => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setSession(null);
    audio.current?.stopMusic();
    audio.current?.menuMusic();
  }, []);
  const attach = useCallback(
    (ses: Session, c: MatchCtx) => {
      closeSession();
      sessionRef.current = ses;
      c.init?.(ses);
      setSession(ses);
      setCtx(c);
      setResult(null);
      setEarned([]);
      audio.current?.music(ses.cfg.arena);
      setScreen('match');
    },
    [closeSession],
  );
  const launch = useCallback(
    (cfg: MatchCfg, c: MatchCtx, p2Pad: number | null = null) => {
      const prof = profileRef.current,
        split = !!cfg.seats[1]?.human && cfg.seats[1].team === 0,
        humans: HumanSeat[] = [],
        target = root.current ?? document.body,
        pause = () => sessionRef.current?.pause();
      humans.push({
        seat: 0,
        device: new KeyboardMouse(target, () => (split && p2Pad === null ? SPLIT_P1 : prof.settings.bindings), pause, arenaTouch),
      });
      if (split)
        humans.push({
          seat: 1,
          device:
            p2Pad !== null
              ? new Pad(p2Pad, pause, pause)
              : new KeyboardMouse(
                  target,
                  () => SPLIT_P2,
                  () => undefined,
                ),
        });
      attach(
        new LocalSession(cfg, humans, audio.current, { reducedMotion: prof.settings.reducedMotion, replays: prof.settings.replays }),
        c,
      );
    },
    [attach],
  );

  const startQuick = useCallback(() => {
    const st = profileRef.current.setup,
      n = MODE_SIZE[st.mode],
      pads = padsConnected(),
      wantP2 = st.p2 && n > 1;
    const p2Hero: HeroId | null = wantP2 ? (st.mate ?? HERO_IDS.find(h => h !== st.hero) ?? 'ren') : null;
    const cfg = buildLineup({
      mode: st.mode,
      hero: st.hero,
      p2: p2Hero,
      mate: wantP2 ? st.mate2 : st.mate,
      mate2: wantP2 ? null : st.mate2,
      difficulty: st.difficulty,
      seed: (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
      clubName: st.clubName,
      arena: st.arena,
      duration: st.duration,
      goalLimit: st.goalLimit,
      rule: st.rule,
      humanName: 'You',
      p2Name: 'P2',
    });
    launch(
      cfg,
      {
        id: `q${Date.now()}`,
        kind: 'quick',
        back: 'home',
        teams: [
          { name: st.clubName, crest: st.crest },
          { name: 'Opposition', crest: (st.crest + 3) % 8 },
        ],
        again: startQuick,
        subtitle: st.rule && SPECIAL_TEXT[st.rule].name,
        setup: true,
      },
      wantP2 && pads.length ? pads[0] : null,
    );
  }, [launch]);

  const onFinish = useCallback(() => {
    const ses = sessionRef.current,
      c = ctx,
      r = ses?.result;
    if (!ses || !c || !r) return;
    let p = profileRef.current;
    const got: string[] = [];
    if (c.record !== false) {
      const a = applyMatch(p, r, { seat: ses.localSeats[0] ?? 0, kind: c.kind, id: c.id, rule: ses.cfg.rule });
      p = a.profile;
      got.push(...a.earned);
    }
    const q = c.onDone?.(r, p);
    if (q) {
      p = q.profile;
      got.push(...(q.earned ?? []));
    }
    if (p !== profileRef.current) commit(p);
    const mt = ses.cfg.seats[ses.localSeats[0]]?.team;
    audio.current?.sfx(r.winner < 0 ? 'ok' : r.winner === mt ? 'win' : 'lose');
    setEarned(got);
    setResult(r);
    setScreen('end');
  }, [ctx, commit]);

  const leave = useCallback(
    (to: Screen) => {
      closeSession();
      setResult(null);
      setScreen(to);
    },
    [closeSession],
  );
  const route = (d: Dest) => {
    if (d === 'options') setOptions(true);
    else setScreen(d === 'quick' ? 'setup' : d === 'train' ? 'train' : d);
  };
  const cupLabel = useMemo(() => {
    const c = profile.cup as { round?: number } | null;
    return c && typeof c.round === 'number' ? `Fixture ${Math.min(5, c.round + 1)} of 5 in progress` : 'Five fixtures, one trophy';
  }, [profile.cup]);
  const doReset = useCallback(() => {
    clearProfile(kv);
    clearGoals(kv);
    setGoals([]);
    commit(blankProfile());
  }, [commit]);
  const reel = session?.reel ?? [],
    reelOf = (i: number) => reel.find(x => x.ev.scorer === result?.goals[i].scorer && x.ev.time === result.goals[i].time),
    clipId = (i: number) => `${ctx?.id}-${i}`,
    putGoals = (next: GoalClip[]) => {
      setGoals(next);
      if (!writeGoals(kv, next)) toasts.push('This goal is kept only until you close the game: the browser has no room left.');
    };
  const keep = result && {
    can: result.goals.map((_, i) => (reelOf(i)?.frames.length ?? 0) > 20),
    kept: result.goals.map((_, i) => goals.some(g => g.id === clipId(i))),
    full: goals.length >= MAX_GOALS,
    toggle: (i: number) => {
      const id = clipId(i),
        r = reelOf(i);
      if (goals.some(g => g.id === id)) return putGoals(goals.filter(g => g.id !== id));
      const before = result.goals.slice(0, i + 1),
        count = (t: number) => before.filter(g => g.team === t).length,
        clip = r && makeClip(id, r.ev, session!.cfg, r.frames, [count(0), count(1)]);
      if (clip) putGoals([clip, ...goals]);
    },
  };
  const offline = !!ctx && (ctx.kind === 'quick' || ctx.kind === 'cup'),
    seat = session?.localSeats[0] ?? 0,
    level = result && ctx?.setup ? betterDifficulty(result, seat, profile.setup.difficulty) : null;
  const api: ModeApi = {
    profile,
    getProfile: () => profileRef.current,
    audio: audio.current,
    onBack: () => leave('home'),
    settings,
    openOptions: () => setOptions(true),
    commit,
    launch,
    attach,
    closeSession,
    session,
    leave,
  };

  return (
    <div className="ar-root" ref={root} data-screen={screen} data-cb={s.colorblind ? 1 : 0} data-testid="ar-root" data-flow="">
      {screen === 'home' && <Home profile={profile} go={route} onBack={onExit} onQuick={() => setScreen('setup')} cupLabel={cupLabel} />}
      {screen === 'setup' && (
        <SetupScreen
          setup={profile.setup}
          onChange={setup}
          onStart={startQuick}
          onBack={() => setScreen('home')}
          padCount={padsConnected().length}
        />
      )}
      {screen === 'match' && session && ctx && (
        <MatchScreen
          key={ctx.id}
          session={session}
          arena={session.cfg.arena}
          settings={s}
          teams={ctx.teams}
          audio={audio.current}
          bindings={s.bindings}
          practice={ctx.practice}
          subtitle={ctx.subtitle}
          onSettings={() => setOptions(true)}
          onQuit={() => leave(ctx.back)}
          onFinish={onFinish}
        />
      )}
      {screen === 'end' && result && ctx && (
        <EndScreen
          result={result}
          teams={ctx.teams}
          earned={earned}
          playerSeats={session?.localSeats ?? [0]}
          extra={ctx.extra}
          rematchLabel={ctx.rematchLabel}
          onRematch={() => {
            closeSession();
            (ctx.again ?? (() => leave(ctx.back)))();
          }}
          advice={offline ? adviceFor(result, seat) : null}
          onDrill={id => {
            setAsk(id);
            leave('train');
          }}
          other={
            level && {
              name: DIFFICULTY[level].name,
              go: () => {
                setup({ ...profile.setup, difficulty: level });
                closeSession();
                startQuick();
              },
            }
          }
          keep={keep ?? undefined}
          onSetup={ctx.setup ? () => leave('setup') : undefined}
          onMenu={() => leave(ctx.back === 'setup' ? 'home' : ctx.back)}
        />
      )}
      {screen === 'heroes' && (
        <HeroesScreen
          onBack={() => setScreen('home')}
          onTry={h => {
            setup({ ...profile.setup, hero: h });
            setScreen('train');
          }}
        />
      )}
      {(screen === 'records' || screen === 'cosmetics') && (
        <RecordsScreen
          profile={profile}
          initial={screen === 'cosmetics' ? 'cosmetics' : 'records'}
          onBack={() => setScreen('home')}
          onSettings={settings}
          onPlay={() => setScreen('setup')}
          goals={goals}
          onGoals={putGoals}
        />
      )}
      <Suspense
        fallback={
          <div className="mode-boot" role="status" aria-label="Loading">
            <div />
          </div>
        }
      >
        {screen === 'cup' && <CupScreen api={api} />}
        {screen === 'train' && <TrainScreen api={api} ask={ask} onAsked={() => setAsk(null)} />}
        {screen === 'online' && <OnlineScreen api={api} />}
      </Suspense>
      {options && (
        <OptionsPanel
          settings={s}
          onChange={settings}
          onClose={() => setOptions(false)}
          profile={profile}
          onImport={p => commit(p)}
          onReset={doReset}
          inMatch={screen === 'match'}
        />
      )}
      {toasts.node}
    </div>
  );
}
