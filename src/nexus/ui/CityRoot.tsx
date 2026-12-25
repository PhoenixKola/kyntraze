/** The Living Nexus: the walkable city, its HUD and overlays. One canvas runtime per mount (destroyed on leave, StrictMode-safe); React only holds coarse state. Launching a game goes through onLaunch with a cancellable token; travel across the city never launches anything. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeRegistry } from '../../characters/resolve';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import { hubAudio } from '../../game/audio/hubAudio';
import { SPACE_IDS, SPACES, type SpaceDef } from '../content';
import { GUIDE_LINES, HERO_SPEAKERS, linesFor, type Speaker } from '../dialogue';
import { GAMES, type GameId, type SpaceId } from '../registry';
import { friendlyLaunchError, relaunchAfterReload, type Relaunch } from '../relaunch';
import { CityRuntime, type Target } from '../render/runtime';
import { AVATARS, loadProfile, resetProfile, saveProfile, type AvatarId, type NexusPrefs, type NexusProfile } from '../save/profile';
import type { DistrictStatus } from '../status';
import { CompassMark, Glyph } from './glyphs';
import { isCompatRoute } from './Title';
import { AvatarPicker, DialogueBox, HubPause, LaunchPanel, WorldMap, speakerFor } from './Panels';
import { QuickPlay } from './QuickPlay';
import { BondSanctuary } from '../../bonds/ui/BondSanctuary';

/** the avatar's display name from the registry, in title case (KAI -> Kai) */
const avatarName = (id: string) => {
  const n = activeRegistry().get(id)?.name ?? id;
  return n.charAt(0) + n.slice(1).toLowerCase();
};

export interface LaunchToken {
  id: number;
  cancelled: () => boolean;
}
export interface CityProps {
  entry: { space: SpaceId; anchor: string } | null;
  reduced: boolean;
  readStatuses: () => Record<GameId, DistrictStatus>;
  readForms: () => Record<string, number>;
  readBeasts: () => string[];
  openQuick: GameId | null;
  autoLaunch?: Relaunch | null;
  notes: string[];
  onLaunch: (g: GameId, shortcut: string | null, token: LaunchToken, via: 'portal' | 'quick' | 'map') => Promise<void>;
  onTitle: () => void;
  onSettings: () => void;
  onQuickFocus: (g: GameId) => void;
}
type Overlay =
  | null
  | { k: 'bonds' }
  | { k: 'quick' }
  | { k: 'map' }
  | { k: 'avatar' }
  | { k: 'pause' }
  | { k: 'launch'; game: GameId; via: 'portal' | 'map' }
  | { k: 'talk'; speaker: Speaker; lines: string[]; host?: string };
const validEntry = (e: { space: SpaceId; anchor: string } | null) => (e && SPACES[e.space] ? e : null);
const pageVisits = new Map<string, number>();
/** authored: which game's progress each resident hero comments on (a hero without an entry comments on Rush) */
const HERO_HOME: Partial<Record<AvatarId, GameId>> = { kai: 'rush', ren: 'rush', sora: 'beasts', vex: 'legends', astra: 'rush' };

export function CityRoot(p: CityProps) {
  const canvas = useRef<HTMLCanvasElement>(null),
    promptEl = useRef<HTMLDivElement>(null),
    rt = useRef<CityRuntime | null>(null),
    shell = useRef<HTMLElement>(null);
  const [profile, setProfile] = useState<NexusProfile>(() => loadProfile()),
    profRef = useRef(profile);
  profRef.current = profile;
  const [statuses, setStatuses] = useState(p.readStatuses),
    [forms, setForms] = useState(p.readForms);
  const [overlay, setOverlay] = useState<Overlay>(p.openQuick ? { k: 'quick' } : null),
    ovRef = useRef(overlay);
  ovRef.current = overlay;
  const [space, setSpace] = useState<SpaceDef | null>(null),
    [target, setTarget] = useState<Target | null>(null),
    [fade, setFade] = useState(true),
    [fadeTo, setFadeTo] = useState<SpaceId | null>(null),
    [title, setTitle] = useState(0),
    [hints, setHints] = useState(true),
    [caption, setCaption] = useState('');
  const [phase, setPhase] = useState<'ready' | 'loading' | 'failed'>('ready'),
    [err, setErr] = useState(''),
    [qFocus, setQFocus] = useState<GameId>(p.openQuick ?? profile.lastQuick),
    [toasts, setToasts] = useState<string[]>(p.notes);
  const transit = useRef(false),
    tokenSeq = useRef(0),
    liveFlag = useRef<{ v: boolean } | null>(null),
    padPrev = useRef<boolean[]>([]),
    mounted = useRef(true),
    hintTimer = useRef(0),
    capTimer = useRef(0);
  const reduced = p.reduced;
  const compat = useMemo(isCompatRoute, []);

  const patch = useCallback((n: Partial<NexusProfile>) => {
    const next = { ...profRef.current, ...n };
    profRef.current = next;
    setProfile(next);
    saveProfile(next);
  }, []);
  const prefs = (x: Partial<NexusPrefs>) => {
    patch({ prefs: { ...profRef.current.prefs, ...x } });
    if ('hideFamiliar' in x) rt.current?.setFamiliarHidden(!!x.hideFamiliar);
  };
  const showHints = () => {
    setHints(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHints(false), 9000);
  };
  const say = (text: string) => {
    setCaption(text);
    window.clearTimeout(capTimer.current);
    capTimer.current = window.setTimeout(() => setCaption(''), 6000);
  };

  // ---- runtime lifetime ------------------------------------------------------------------------------------------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: one runtime per visit; later changes are pushed into it below
  useEffect(() => {
    mounted.current = true;
    const c = canvas.current!,
      pr = profRef.current,
      start =
        validEntry(p.entry) ??
        (SPACES[pr.anchor.space as SpaceId]
          ? { space: pr.anchor.space as SpaceId, anchor: pr.anchor.id }
          : { space: 'plaza' as SpaceId, anchor: 'start' });
    const r = new CityRuntime({
      canvas: c,
      prompt: promptEl.current,
      avatar: pr.avatar,
      appearance: pr.appearance,
      hideFamiliar: pr.prefs.hideFamiliar,
      reduced,
      statuses,
      beastIds: p.readBeasts(),
      onTarget: t => {
        setTarget(t);
        if (t?.kind === 'portal') hubAudio.portalOpen();
      },
      onTravel: (to, anchor) => void travel(to, anchor),
      onStep: () => hubAudio.step(),
      onFamiliar: () => hubAudio.chirp(),
      onNearPortal: () => undefined,
      onReady: sp => {
        if (!mounted.current) return;
        setSpace(sp);
        setTitle(n => n + 1);
        setFade(false);
        transit.current = false;
        hubAudio.district(SPACE_IDS.indexOf(sp.id));
        showHints();
      },
    });
    rt.current = r;
    void r.scenery.loadCrests();
    void r.start(start.space, start.anchor);
    if (compat && import.meta.env.DEV)
      (window as unknown as { __nexus?: unknown }).__nexus = {
        rt: r,
        goto: (s: SpaceId, a: string) => travel(s, a),
        openBonds: () => setOverlay({ k: 'bonds' }),
        state: () => ({ space: r.current?.id, pos: r.position, face: r.facing, motion: r.motion }),
      };
    // ambience: shares the hub score; retries on the first gesture while audio is still locked
    sharedAbilityAudio()?.music?.setCue(null, 1.2);
    const go = () => {
      if (hubAudio.start()) {
        window.removeEventListener('pointerdown', go);
        window.removeEventListener('keydown', go);
      }
    };
    go();
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    const focus = () => {
      setStatuses(p.readStatuses());
      setForms(p.readForms());
    };
    window.addEventListener('focus', focus);
    return () => {
      mounted.current = false;
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
      window.removeEventListener('focus', focus);
      window.clearTimeout(hintTimer.current);
      window.clearTimeout(capTimer.current);
      const a = r.anchorHint;
      if (a) saveProfile({ ...profRef.current, anchor: { space: a.space, id: a.id } });
      hubAudio.stop(0.9);
      r.destroy();
      rt.current = null;
      if (compat && import.meta.env.DEV) delete (window as unknown as { __nexus?: unknown }).__nexus;
    };
  }, []);
  useEffect(() => {
    rt.current?.setReduced(reduced);
  }, [reduced]);
  useEffect(() => {
    rt.current?.setStatuses(statuses);
  }, [statuses]);
  useEffect(() => {
    rt.current?.setFrozen(overlay !== null);
  }, [overlay]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: tells the title which tile was open last
  useEffect(() => {
    if (overlay?.k === 'quick') p.onQuickFocus(qFocus);
  }, [overlay]);

  // ---- travel (never launches a game) --------------------------------------------------------------------------------------------------------
  const travel = useCallback(
    async (to: SpaceId, anchor: string) => {
      const r = rt.current;
      if (!r || transit.current) return;
      transit.current = true;
      hubAudio.travel();
      setOverlay(null);
      setFadeTo(to);
      setFade(true);
      setTarget(null);
      await new Promise(res => window.setTimeout(res, reduced ? 0 : 260));
      if (!mounted.current) return;
      try {
        await r.enter(to, anchor);
      } catch {
        transit.current = false;
        setFade(false);
        return;
      }
      patch({ anchor: { space: to, id: anchor } });
    },
    [patch, reduced],
  );
  const fastTravel = (s: SpaceId) => void travel(s, s === 'plaza' ? 'start' : 'from_plaza');

  // ---- launching -----------------------------------------------------------------------------------------------------------------------------
  const [attempt, setAttempt] = useState<{ game: GameId; shortcut: string | null; via: 'portal' | 'quick' | 'map' } | null>(null);
  const launch = useCallback(
    async (g: GameId, shortcut: string | null, via: 'portal' | 'quick' | 'map') => {
      if (liveFlag.current) return;
      const flag = { v: false };
      liveFlag.current = flag;
      const token: LaunchToken = { id: ++tokenSeq.current, cancelled: () => flag.v };
      setPhase('loading');
      setErr('');
      setAttempt({ game: g, shortcut, via });
      patch({ lastQuick: g });
      try {
        await p.onLaunch(g, shortcut, token, via);
      } catch (e) {
        if (!flag.v && mounted.current) {
          setPhase('failed');
          setErr(friendlyLaunchError(e));
        }
      } finally {
        if (liveFlag.current === flag) liveFlag.current = null;
      }
    },
    [p, patch],
  );
  const retryLaunch = (game: GameId, shortcut: string | null, via: 'portal' | 'quick' | 'map') =>
    relaunchAfterReload({ game, from: 'city', shortcut, via });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a relaunch starts once
  useEffect(() => {
    const a = p.autoLaunch;
    if (!a) return;
    if (a.via !== 'quick') setOverlay({ k: 'launch', game: a.game, via: a.via });
    void launch(a.game, a.shortcut, a.via);
  }, []);
  const cancelLaunch = () => {
    if (liveFlag.current) liveFlag.current.v = true;
    liveFlag.current = null;
    setPhase('ready');
    setErr('');
    setAttempt(null);
  };
  /** closing the panel or Quick Play that started a launch cancels it: a late import is ignored and the city stays where it was */
  const closeOverlay = () => {
    if (overlay?.k === 'launch' || overlay?.k === 'quick') cancelLaunch();
    setOverlay(null);
  };

  // ---- interaction ---------------------------------------------------------------------------------------------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: say only touches a timer and a setter
  const interact = useCallback(() => {
    const t = rt.current?.interactTarget();
    if (!t || ovRef.current || transit.current) return;
    const r = rt.current!,
      sp = r.current,
      visits = profRef.current.welcomed ? 1 : 0,
      st = statuses;
    if (t.kind === 'portal') {
      setPhase('ready');
      setErr('');
      setOverlay({ k: 'launch', game: t.id as GameId, via: 'portal' });
      return;
    }
    if (t.kind === 'host' && sp.host) {
      const game = sp.id as GameId,
        n = pageVisits.get(sp.host.id) ?? visits;
      pageVisits.set(sp.host.id, 1);
      r.people.beginTalk(sp.host.id);
      r.people.greetGesture();
      setOverlay({
        k: 'talk',
        speaker: speakerFor(sp.host.id, sp.host.name, sp.host.role, GAMES[game]?.accent ?? '#9be'),
        lines: linesFor(sp.host.id, { visits: n, status: st[game] }),
        host: sp.host.id,
      });
      return;
    }
    if (t.kind === 'hero') {
      const h = t.id as AvatarId,
        home = HERO_HOME[h] ?? 'rush',
        n = pageVisits.get(h) ?? visits;
      pageVisits.set(h, 1);
      r.people.beginTalk(h);
      r.people.greetGesture();
      setOverlay({ k: 'talk', speaker: HERO_SPEAKERS[h], lines: linesFor(h, { visits: n, status: st[home] }) });
      return;
    }
    if (t.kind === 'spot') {
      const s = sp.spots.find(x => x.id === t.id);
      if (s) {
        if (s.moment === 'bonds') {
          say(s.lines[0]);
          hubAudio.select();
          setOverlay({ k: 'bonds' });
          return;
        }
        r.playMoment(s.moment, s.at);
        say(s.lines[0]);
        hubAudio.select();
      }
      return;
    }
    if (t.kind === 'creature') {
      r.people.greetGesture();
      r.playMoment('creature', t.at);
      say('It hops closer, curious, and settles beside you.');
      hubAudio.select();
    }
  }, [statuses]);
  const openOverlay = (o: Overlay) => {
    if (transit.current || liveFlag.current) return;
    setOverlay(o);
  };

  // first optional welcome (once per profile): a short, skippable guide in the plaza
  useEffect(() => {
    if (profile.welcomed || !space || space.id !== 'plaza' || overlay) return;
    const id = window.setTimeout(() => {
      if (!ovRef.current && !profRef.current.welcomed) {
        {
          const g = AVATARS.find(h => h !== profRef.current.avatar);
          if (g) setOverlay({ k: 'talk', speaker: { ...HERO_SPEAKERS[g], role: 'A welcome, once' }, lines: GUIDE_LINES });
        }
        patch({ welcomed: true });
      }
    }, 1100);
    return () => window.clearTimeout(id);
  }, [space, overlay, profile.welcomed, patch]);

  // ---- keys and gamepad ------------------------------------------------------------------------------------------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: openOverlay and say only touch refs, timers and setters
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && e.key !== 'Escape')) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      if (ovRef.current) return;
      const k = e.key.toLowerCase();
      if (k === 'e' || (k === 'enter' && !(t && t.tagName === 'BUTTON'))) {
        e.preventDefault();
        interact();
      } else if (k === 'm') {
        e.preventDefault();
        openOverlay({ k: 'map' });
      } else if (k === 'q') {
        e.preventDefault();
        openOverlay({ k: 'quick' });
      } else if (k === 'c') {
        e.preventDefault();
        openOverlay({ k: 'avatar' });
      } else if (k === 'f') {
        e.preventDefault();
        if (rt.current?.people.greetFamiliar()) say('Your familiar chirps happily.');
      } else if (k === 'escape' || k === 'p') {
        e.preventDefault();
        openOverlay({ k: 'pause' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [interact]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: openOverlay and say only touch refs, timers and setters
  useEffect(() => {
    let raf = 0;
    const dz = (v: number) => (Math.abs(v) < 0.24 ? 0 : v);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const pads = navigator.getGamepads?.() ?? [],
        gp = [...pads].find(x => x?.connected);
      if (!gp) {
        if (padPrev.current.length) rt.current?.input.setPad(0, 0, false);
        padPrev.current = [];
        return;
      }
      const b = gp.buttons.map(x => x.pressed),
        edge = (i: number) => b[i] && !padPrev.current[i],
        open = !!ovRef.current;
      if (!open && !transit.current) {
        let x = dz(gp.axes[0] ?? 0),
          y = dz(gp.axes[1] ?? 0);
        if (b[14]) x = -1;
        if (b[15]) x = 1;
        if (b[12]) y = -1;
        if (b[13]) y = 1;
        rt.current?.input.setPad(x, y, !!(b[5] || b[7]));
        if (edge(0)) interact();
        else if (edge(1) || edge(9)) openOverlay({ k: 'pause' });
        else if (edge(2)) {
          if (rt.current?.people.greetFamiliar()) say('Your familiar chirps happily.');
        } else if (edge(3)) openOverlay({ k: 'map' });
        else if (edge(4)) openOverlay({ k: 'quick' });
      } else rt.current?.input.setPad(0, 0, false);
      padPrev.current = b;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      rt.current?.input.setPad(0, 0, false);
    };
  }, [interact]);

  const pickAvatar = (h: AvatarId) => {
    hubAudio.hero(h);
    patch({ avatar: h, appearance: 0 });
    rt.current?.recenter(h, 0);
  };
  const pickLook = (n: number) => {
    patch({ appearance: n });
    rt.current?.recenter(undefined, n);
  };
  const here: SpaceId = space?.id ?? 'plaza',
    gameHere = space?.portal?.game ?? null;
  const dismissToast = (i: number) => setToasts(t => t.filter((_, k) => k !== i));
  const targetLabel = target ? (target.kind === 'portal' ? `${GAMES[target.id as GameId].title}` : target.label) : '';

  return (
    <main
      ref={shell}
      className={`nx63 nxc ${reduced ? 'calm' : ''}`}
      data-testid="nexus-city"
      data-pad-self
      data-space={here}
      data-near={target?.id ?? ''}
      data-overlay={overlay?.k ?? ''}
      data-ready={space ? '1' : '0'}
    >
      <canvas
        ref={canvas}
        className="nxc-canvas"
        role="img"
        aria-label={space ? `${space.name}. ${space.kicker}. Use the arrow keys or WASD to walk.` : 'Loading the Living Nexus'}
        data-testid="nexus-canvas"
      />
      <div ref={promptEl} className="nxc-prompt" style={{ opacity: 0 }} aria-hidden={!target}>
        {target && (
          <button type="button" tabIndex={-1} onClick={interact} data-testid="nexus-prompt">
            <kbd>E</kbd>
            <span>
              <b>{targetLabel}</b>
              {target.kind === 'portal' && <small>{statuses[target.id as GameId]?.label ?? ''}</small>}
            </span>
          </button>
        )}
      </div>
      <div className="nx-live" role="status" aria-live="polite">
        {space ? `${space.name}.${target ? ` ${targetLabel}. Press E.` : ''}` : ''}
      </div>
      {space && (
        <header className="nxc-title" key={title} style={{ '--ac': space.accent } as React.CSSProperties} data-testid="district-title">
          <span className="nxc-title-ring" aria-hidden="true">
            {gameHere ? (
              <img src={`${import.meta.env.BASE_URL}art/nexus/crest-${gameHere}.webp`} alt="" draggable={false} />
            ) : (
              <CompassMark size={34} />
            )}
          </span>
          <div>
            <small>{space.kicker}</small>
            <h1>{space.name}</h1>
          </div>
        </header>
      )}
      <nav className="nxc-hud" aria-label="City controls">
        <button type="button" className="nxh" onClick={() => openOverlay({ k: 'map' })} data-testid="hud-map" title="World map (M)">
          <Glyph n="map" size={18} />
          <span>Map</span>
          <kbd>M</kbd>
        </button>
        <button type="button" className="nxh" onClick={() => openOverlay({ k: 'quick' })} data-testid="hud-quick" title="Quick Play (Q)">
          <Glyph n="bolt" size={18} />
          <span>Quick Play</span>
          <kbd>Q</kbd>
        </button>
        <button type="button" className="nxh" onClick={() => openOverlay({ k: 'avatar' })} data-testid="hud-avatar" title="Avatar (C)">
          <Glyph n="user" size={18} />
          <span>{avatarName(profile.avatar)}</span>
        </button>
        <button
          type="button"
          className="nxh icon"
          onClick={() => openOverlay({ k: 'pause' })}
          data-testid="hud-menu"
          aria-label="Menu"
          title="Menu (Esc)"
        >
          <Glyph n="gear" size={18} />
        </button>
      </nav>
      {hints && profile.prefs.showHints && !overlay && (
        <div className="nxc-hints" aria-hidden="true">
          <span>
            <kbd>WASD</kbd>
            <kbd>←↑↓→</kbd>Walk
          </span>
          <span>
            <kbd>Shift</kbd>Run
          </span>
          <span>
            <kbd>E</kbd>Interact
          </span>
          <span>
            <kbd>F</kbd>Greet
          </span>
          <span>
            <kbd>Click</kbd>Walk there
          </span>
        </div>
      )}
      {caption && (
        <p className="nxc-caption" role="status" data-testid="city-caption">
          {caption}
        </p>
      )}
      {toasts.length > 0 && (
        <div className="nxc-toasts" role="status">
          {toasts.map((t, i) => (
            <button key={t + i} type="button" onClick={() => dismissToast(i)}>
              <Glyph n="star" size={14} />
              {t}
            </button>
          ))}
        </div>
      )}
      <div
        className={`nxc-fade ${fade ? 'on' : ''} ${fadeTo ? 'to' : ''}`}
        style={
          fadeTo
            ? ({
                '--ac': SPACES[fadeTo].accent,
                '--plate': `url(${import.meta.env.BASE_URL}${SPACES[fadeTo].plate})`,
              } as React.CSSProperties)
            : undefined
        }
        aria-hidden={!fade}
        role={fade ? 'status' : undefined}
        data-testid="city-veil"
      >
        {fade && (
          <div className="nxc-loader">
            <span className="nxc-spin">
              <i />
              <b>
                {fadeTo && fadeTo !== 'plaza' ? (
                  <img src={`${import.meta.env.BASE_URL}art/nexus/crest-${fadeTo}.webp`} alt="" draggable={false} />
                ) : (
                  <CompassMark size={44} />
                )}
              </b>
            </span>
            <strong>{fadeTo ? `Travelling to ${SPACES[fadeTo].name}` : 'Entering the Nexus'}</strong>
            <em>
              <i />
            </em>
          </div>
        )}
      </div>
      {overlay?.k === 'bonds' && <BondSanctuary mode="sanctuary" hero={profile.avatar} reduced={reduced} onClose={closeOverlay} />}
      {overlay?.k === 'quick' && (
        <QuickPlay
          statuses={statuses}
          focus={qFocus}
          mode="city"
          busy={phase === 'loading' ? (attempt?.game ?? null) : null}
          error={phase === 'failed' ? err || 'The game files did not load.' : ''}
          failed={phase === 'failed' ? (attempt?.game ?? null) : null}
          onRetry={attempt ? () => retryLaunch(attempt.game, attempt.shortcut, attempt.via) : undefined}
          onClose={closeOverlay}
          onFocus={g => {
            setQFocus(g);
            p.onQuickFocus(g);
          }}
          onLaunch={g => void launch(g, null, 'quick')}
          onTravel={g => fastTravel(g)}
        />
      )}
      {overlay?.k === 'map' && (
        <WorldMap
          here={here}
          statuses={statuses}
          avatar={profile.avatar}
          busy={false}
          onClose={closeOverlay}
          onTravel={fastTravel}
          onLaunch={g => {
            setPhase('ready');
            setOverlay({ k: 'launch', game: g, via: 'map' });
          }}
        />
      )}
      {overlay?.k === 'avatar' && (
        <AvatarPicker
          avatar={profile.avatar}
          appearance={profile.appearance}
          earned={forms}
          hideFamiliar={profile.prefs.hideFamiliar}
          onPick={pickAvatar}
          onAppearance={pickLook}
          onFamiliar={h => prefs({ hideFamiliar: h })}
          onClose={closeOverlay}
        />
      )}
      {overlay?.k === 'launch' && (
        <LaunchPanel
          game={GAMES[overlay.game]}
          status={statuses[overlay.game]}
          phase={phase}
          error={err}
          fromCity
          onClose={closeOverlay}
          onRetry={() => retryLaunch(overlay.game, attempt?.game === overlay.game ? attempt.shortcut : null, overlay.via)}
          onPrimary={() => void launch(overlay.game, null, overlay.via)}
          onShortcut={s => void launch(overlay.game, s, overlay.via)}
        />
      )}
      {overlay?.k === 'talk' && (
        <DialogueBox
          speaker={overlay.speaker}
          lines={overlay.lines}
          host={overlay.host}
          speed={profile.prefs.textSpeed}
          onClose={closeOverlay}
        />
      )}
      {overlay?.k === 'pause' && (
        <HubPause
          prefs={profile.prefs}
          onPrefs={prefs}
          onClose={closeOverlay}
          onMap={() => setOverlay({ k: 'map' })}
          onQuick={() => setOverlay({ k: 'quick' })}
          onAvatar={() => setOverlay({ k: 'avatar' })}
          onSettings={p.onSettings}
          onTitle={p.onTitle}
          onReset={() => {
            const b = resetProfile();
            setProfile(b);
            profRef.current = b;
            rt.current?.recenter(b.avatar, 0);
            rt.current?.setFamiliarHidden(false);
            setOverlay(null);
            void travel('plaza', 'start');
          }}
        />
      )}
    </main>
  );
}
