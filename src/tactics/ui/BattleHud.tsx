/** The battle HUD. One button per command, fanned around the hero who acts; the target is always chosen (left / right, or the pointer on the foe itself) and shows what the armed command would do to it. A held list button picks on release. Every result comes from the same resolver as the fight. */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENCOUNTERS, HEROES, OVERDRIVE } from '../content';
import { partnersOf, whyNotForm } from '../core/options';
import { SUPPLIES, type SupplyId } from '../content/items';
import type { Reward } from '../progression/profile';
import { ResultScene, finishScene } from './Result';
import { Rewards } from './Rewards';
import { RULES } from '../core/rules';
import type { AbilityDef } from '../core/types';
import { portraitUrl } from '../presentation/views';
import { Overlays } from './BattleFx';
import { CommandFan, Key, type Entry } from './CommandFan';
import { Party, Turns, cmdArt, ico } from './Plates';
import { Drill } from './Drill';
import { Ground } from './Kit';
import { Study } from './Study';
import { BATTLE_PAD, usePad } from './usePad';
import { OptionsLayer } from './Options';
import { PauseMenu } from '../../ui/Frame';
import { usePadLost } from '../../ui/padLost';
import { heroPainting } from '../../presentation/forms/heroArt';
import type { BattleController, TacticsSettings } from '../presentation/BattleController';

const TARGETS = {
  all: 'All enemies',
  adjacent: 'Target and neighbours',
  chain: 'Chains between enemies',
  self: 'Self',
  ally: 'One hero',
  single: 'One enemy',
  fallen: 'A fallen hero',
} as const;
type Level = 'root' | 'techs' | 'forms' | 'items' | 'links' | 'target';
type Cmd = 'attack' | 'techs' | 'guard' | 'charge' | 'form' | 'overdrive' | 'items' | 'link';
const HOT: Record<Cmd, [key: string, pad: string]> = {
  attack: ['Space', 'a'],
  techs: ['Q', 'x'],
  guard: ['E', 'b'],
  charge: ['R', 'lb'],
  form: ['F', 'y'],
  overdrive: ['V', 'rt'],
  items: ['T', 'lt'],
  link: ['C', 'rb'],
};
const OPENS: Partial<Record<Cmd, Level>> = { techs: 'techs', items: 'items', link: 'links', form: 'forms' };
const TITLE: Partial<Record<Level, string>> = { techs: 'Techniques', forms: 'Forms', items: 'Items', links: 'Link arts' };
/** a list button held longer than this casts what is picked when it is let go */
const HOLD_MS = 260;
const useCtl = (ctl: BattleController) =>
  useSyncExternalStore(
    l => ctl.subscribe(l),
    () => ctl.version,
  );

/** Keeps its child on a fighter while the camera moves. */
function Pinned({ ctl, id, dy, children }: { ctl: BattleController; id: string; dy: number; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = ctl.spots[id];
      if (el.current && s) {
        el.current.style.left = `calc(var(--side) + ${Math.max(170, Math.min(1110, s.x)).toFixed(1)} * var(--u))`;
        el.current.style.top = `calc(var(--rise) + ${Math.min(600, s.y + dy).toFixed(1)} * var(--u))`;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [ctl, id, dy]);
  return (
    <div ref={el} className="tb-pin">
      {children}
    </div>
  );
}

export interface Ending {
  id: string;
  label: string;
  run: () => void;
}
export function BattleHud({
  ctl,
  settings,
  contract = false,
  gauntlet = false,
  reward = null,
  title,
  note,
  endings,
  leaveLabels,
  joined,
  onSettings,
  onRetry,
  onSuspend,
  onLeave,
}: {
  ctl: BattleController;
  settings: TacticsSettings;
  contract?: boolean;
  /** one fight of a gauntlet: no second try, and leaving starts this fight over */ gauntlet?: boolean;
  reward?: Reward | null;
  /** the campaign's own name for the fight */ title?: string;
  /** who has joined, for the rewards */ joined?: string[];
  /** said on the results screen when nothing was paid */ note: string;
  /** the ways out of the results screen, the first one primary */ endings: (outcome: 'won' | 'lost') => Ending[];
  leaveLabels: [suspend: string, abandon: string];
  onSettings: (s: TacticsSettings) => void;
  onRetry: () => void;
  onSuspend: () => void;
  onLeave: () => void;
}) {
  useCtl(ctl);
  const s = ctl.state,
    disp = ctl.display,
    mode = ctl.mode,
    enc = ENCOUNTERS[s.encounter],
    commanding = mode === 'command';
  const [level, setLevel] = useState<Level>('root'),
    [at, setAt] = useState(0),
    [pick, setPick] = useState(0),
    [foe, setFoe] = useState(''),
    [pending, setPending] = useState<string | null>(null),
    [ally, setAlly] = useState(0),
    [pad, setPad] = useState(false),
    [paused, setPausedState] = useState(false),
    [opts, setOpts] = useState(false),
    [study, setStudy] = useState(false),
    resumed = useRef(-1000);
  /** each hero's last technique, so the list opens on it */
  const last = useRef<Record<string, string>>({}),
    /** and the last command of any kind, for doing the same again */ before = useRef<Record<string, { id: string; to?: string }>>({}),
    held = useRef<{ key: string; t: number } | null>(null);
  const active = s.active ? (s.actors.find(a => a.id === s.active) ?? null) : null;
  const abs = commanding ? ctl.abilities() : [],
    extra = commanding ? ctl.extras() : [];
  const itemList = extra.filter(a => a.kind === 'item'),
    linkList = extra.filter(a => a.kind === 'link');
  const techList = [...abs.filter(a => a.kind === 'technique' || a.kind === 'signature'), ...extra.filter(a => a.kind === 'ultimate')];
  const party = s.actors.filter(a => a.side === 'hero');
  const attack = abs.find(a => a.kind === 'attack'),
    turn = abs.find(a => a.kind === 'transform' || a.kind === 'revert');
  const say = (why: string) => {
    ctl.message = why;
    ctl.touch();
  };
  const legalOf = (ab: AbilityDef) =>
    (ctl.preview(ab.id)?.legalTargets ?? [])
      .filter(id => ab.target === 'fallen' || !disp.actors[id]?.ko)
      .sort((a, b) => (ctl.spots[a]?.x ?? 0) - (ctl.spots[b]?.x ?? 0));
  const isFoe = (id?: string) => !!id && s.actors.some(a => a.id === id && a.side === 'enemy');
  /** the target an ability takes now: the remembered foe while it is legal */
  const aimOf = (ab: AbilityDef, want = foe): string | undefined => {
    if (!ctl.preview(ab.id)?.needsTarget) return undefined;
    const legal = legalOf(ab);
    return legal.includes(want) ? want : legal[0];
  };
  const why = (ab: AbilityDef) => (active ? (ctl.preview(ab.id, aimOf(ab))?.reason ?? null) : null);
  const usable = (i: number) => i >= 0 && !why(techList[i]),
    was = techList.findIndex(a => a.id === last.current[active?.id ?? '']),
    lastTech = usable(was)
      ? was
      : Math.max(
          0,
          techList.findIndex((_, i) => usable(i)),
        );
  const home = () => {
    setLevel('root');
    setAt(0);
    setPending(null);
    held.current = null;
  };
  const cast = (ab: AbilityDef, target?: string) => {
    if (!active) return;
    const no = why(ab);
    if (no) return say(no);
    const needs = ctl.preview(ab.id)?.needsTarget,
      to = target ?? aimOf(ab);
    if (needs && !target && to && !isFoe(to) && legalOf(ab).length > 1) {
      setPending(ab.id);
      setAlly(Math.max(0, legalOf(ab).indexOf(active.id)));
      setLevel('target');
      return;
    }
    if (ab.kind === 'technique' || ab.kind === 'signature' || ab.kind === 'ultimate') last.current[active.id] = ab.id;
    if (isFoe(to)) setFoe(to!);
    if (ctl.choose(needs ? { ability: ab.id, target: to } : { ability: ab.id })) return;
    before.current[active.id] = { id: ab.id, to };
    home();
  };
  const done = active ? before.current[active.id] : undefined,
    again = done ? [...abs, ...extra].find(a => a.id === done.id && (a.kind !== 'item' || (s.items[a.supply!] ?? 0) > 0)) : undefined;
  const repeat = () => {
    if (!again || !done) return;
    const legal = legalOf(again);
    cast(again, done.to && legal.includes(done.to) ? done.to : undefined);
  };
  const open = (l: Level) => {
    if (l === 'forms' && turn) {
      const no = turn.kind === 'transform' ? why(turn) : null;
      if (no) return say(no);
    }
    const forms = active ? HEROES[active.defId].forms.slice(1) : [];
    setPick(
      l === 'techs'
        ? lastTech
        : l === 'forms' && turn?.kind === 'transform'
          ? Math.max(0, forms.map(f => !whyNotForm(active!, f.id)).lastIndexOf(true))
          : 0,
    );
    setLevel(l);
  };

  const root: (Entry & { id: Cmd; ab?: AbilityDef })[] = [];
  if (commanding && active) {
    const add = (
      id: Cmd,
      label: string,
      sub: string,
      icon: string,
      o: { ab?: AbilityDef; lock?: string | null; tone?: Entry['tone'] } = {},
    ) =>
      root.push({
        id,
        key: id,
        testId: `tx-cmd-${id}`,
        label,
        sub,
        icon: cmdArt(icon),
        hot: HOT[id][0],
        pad: HOT[id][1],
        lock: o.lock ?? (o.ab ? why(o.ab) : null),
        ab: o.ab,
        tone: o.tone,
        run: () => (OPENS[id] ? open(OPENS[id]!) : cast(o.ab!)),
      });
    const guard = abs.find(a => a.kind === 'guard'),
      charge = abs.find(a => a.kind === 'charge'),
      od = abs.find(a => a.kind === 'overdrive');
    if (attack) add('attack', 'Attack', attack.name, 'attack', { ab: attack });
    if (techList.length) add('techs', 'Techniques', techList[lastTech]?.name ?? '', 'techs');
    if (guard) add('guard', 'Guard', '45% less from the next hit', 'guard', { ab: guard });
    if (charge) add('charge', 'Charge', '+35 Energy', 'charge', { ab: charge });
    if (turn)
      add(
        'form',
        turn.kind === 'revert' ? 'Revert' : 'Transform',
        turn.kind === 'revert' ? 'Back to base' : 'Choose a form',
        turn.kind === 'revert' ? 'revert' : 'form',
        { ab: turn, tone: turn.kind === 'transform' && !why(turn) ? 'fire' : undefined },
      );
    if (od)
      add('overdrive', 'Overdrive', active.odLeft > 0 ? 'Merged' : (OVERDRIVE[active.defId]?.[active.form]?.name ?? 'Ready'), 'overdrive', {
        ab: od,
        tone: active.odLeft === 0 && active.od >= RULES.odMax ? 'violet' : undefined,
      });
    if (itemList.length) add('items', 'Items', `${itemList.reduce((t, a) => t + (s.items[a.supply!] ?? 0), 0)} in the bag`, 'items');
    if (linkList.length)
      add('link', 'Link', 'Strike together', 'link', {
        lock: s.link < RULES.link.max ? `Link ${Math.floor(s.link)} of ${RULES.link.max}` : null,
        tone: s.link >= RULES.link.max ? 'gold' : undefined,
      });
  }
  const listed = (a: AbilityDef, testId: string, sub: string): Entry & { ab: AbilityDef } => ({
    key: a.id,
    testId,
    icon: ico(a.icon),
    label: a.name,
    sub,
    cost: a.cost || undefined,
    lock: why(a),
    ab: a,
    tone: a.kind === 'ultimate' || a.kind === 'link' ? 'gold' : undefined,
    run: () => cast(a),
  });
  const subs: (Entry & { ab?: AbilityDef; form?: number })[] =
    !commanding || !active
      ? []
      : level === 'techs'
        ? techList.map(a =>
            listed(
              a,
              `tx-tech-${a.id}`,
              `${a.kind === 'ultimate' ? 'Ultimate' : a.kind === 'signature' ? 'Signature' : TARGETS[a.target]}${a.cooldown ? `, ${a.cooldown} turn cooldown` : ''}`,
            ),
          )
        : level === 'items'
          ? itemList.map(a => ({
              ...listed(a, `tx-use-${a.id}`, SUPPLIES[a.supply as SupplyId].text),
              label: `${a.name} ×${s.items[a.supply!] ?? 0}`,
            }))
          : level === 'links'
            ? linkList.map(a =>
                listed(
                  a,
                  `tx-use-${a.id}`,
                  `with ${partnersOf(s, active, a)
                    .map(p => p.name)
                    .join(' and ')}`,
                ),
              )
            : level === 'forms' && turn?.kind === 'revert'
              ? [
                  {
                    ...listed(turn, 'tx-form-0', 'Takes your turn'),
                    icon: portraitUrl(active.defId, 0),
                    face: true,
                    label: 'Return to base',
                  },
                ]
              : level === 'forms'
                ? HEROES[active.defId].forms.slice(1).map(f => ({
                    key: `f${f.id}`,
                    testId: `tx-form-${f.id}`,
                    icon: portraitUrl(active.defId, f.id),
                    face: true,
                    label: f.name,
                    sub: `${f.entry} Drive, ${f.maxActs} turns`,
                    lock: whyNotForm(active, f.id),
                    form: f.id,
                    tone: 'fire' as const,
                    run: () => {
                      const no = whyNotForm(active, f.id);
                      if (no) return say(no);
                      if (!ctl.choose({ ability: 'transform', form: f.id })) home();
                    },
                  }))
                : [];

  const inList = level !== 'root' && level !== 'target',
    focused = inList ? subs[Math.min(pick, subs.length - 1)] : root[Math.min(at, root.length - 1)];
  const armed: AbilityDef | undefined =
    level === 'target'
      ? ABILITIES[pending!]
      : level === 'root' && root[at]?.id === 'techs'
        ? techList[lastTech]
        : level === 'forms' && turn?.kind === 'transform'
          ? undefined
          : focused?.ab;
  const allies = level === 'target' && armed ? legalOf(armed) : [],
    onAlly = allies[Math.min(ally, allies.length - 1)];
  const target = level === 'target' ? onAlly : armed ? aimOf(armed) : undefined,
    pv = commanding && armed ? ctl.preview(armed.id, target) : null;
  /** the foes a press of left or right walks through */
  const marks = commanding && level !== 'target' ? (armed && isFoe(target) ? legalOf(armed) : attack ? legalOf(attack) : []) : [];
  const step = (d: number) => {
    if (!marks.length) return;
    const now = marks.indexOf(target && isFoe(target) ? target : foe);
    setFoe(marks[(Math.max(0, now) + d + marks.length) % marks.length]);
  };
  /** a press on a foe: the armed command if it is meant for foes, else a plain attack */
  const strike = (id: string) => {
    setFoe(id);
    const ab = armed && (isFoe(aimOf(armed)) || armed.target === 'all') ? armed : attack;
    if (ab) cast(ab, ctl.preview(ab.id)?.needsTarget ? id : undefined);
  };

  useEffect(home, [active?.id, commanding]);
  const shown = pv && !paused ? pv.targets.map(t => t.id).join() : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: the preview is rebuilt every render; shown stands for its targets
  useEffect(() => {
    const foes = pv?.targets.filter(t => isFoe(t.id)) ?? [];
    ctl.aim = Object.fromEntries(foes.map(t => [t.id, t]));
    ctl.hoverTargets = !commanding ? [] : pv?.targets.length ? pv.targets.map(t => t.id) : target ? [target] : [];
    ctl.touch();
  }, [commanding, armed?.id, target, shown, active?.id, s.actionSeq]);

  const setPause = (on: boolean) => {
    if (!on) resumed.current = performance.now();
    setPausedState(on);
    ctl.setPaused(on);
  };
  const back = () => {
    if (level === 'root') setPause(true);
    else if (level === 'target') {
      const from = pending ? ABILITIES[pending].kind : '';
      setPending(null);
      setLevel(from === 'item' ? 'items' : from === 'link' ? 'links' : 'techs');
    } else home();
  };
  const key = useRef<(e: KeyboardEvent) => void>(() => undefined),
    up = useRef<(k: string) => void>(() => undefined);
  key.current = (e: KeyboardEvent) => {
    const raw = e.key.toLowerCase(),
      k =
        raw === 'pad:b' && (inList || level === 'target' || mode === 'over')
          ? 'escape'
          : raw === 'pad:y' && mode === 'presenting'
            ? 'tab'
            : raw,
      c = (...ks: string[]) => ks.includes(k);
    // the pause menu reads its own keys; the press that closed it must not reach the battle
    if (paused || performance.now() - resumed.current < 160) return;
    if (c('escape') && mode !== 'over' && mode !== 'loading' && !commanding) {
      setPause(true);
      e.preventDefault();
      return;
    }
    if (mode === 'reaction') {
      if (c(' ', 'shift', 'j', 'z')) ctl.pressReaction('dodge');
      else if (c('f', 'k', 'control', 'x', 'pad:x', 'pad:b')) ctl.pressReaction('parry');
      else return;
      e.preventDefault();
      return;
    }
    if (mode === 'timing' || mode === 'presenting') {
      if (mode === 'timing' && c(' ', 'enter', 'z')) ctl.pressAttack();
      else if (c('tab')) {
        if (!e.repeat) ctl.requestSkip();
      } else return;
      e.preventDefault();
      return;
    }
    if (mode === 'over') {
      if (c('enter', ' ') && ctl.result) {
        if (finishScene()) return e.preventDefault();
        const list = endings(ctl.result.outcome),
          i = list.findIndex(x => x.id === (document.activeElement as HTMLElement | null)?.dataset.testid);
        list[Math.max(0, i)].run();
      } else if (c('arrowleft', 'arrowright', 'a', 'd')) {
        const buttons = [...document.querySelectorAll<HTMLButtonElement>('.tm-result .acts button')],
          i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(i + 1) % buttons.length]?.focus();
      } else return;
      e.preventDefault();
      return;
    }
    if (!commanding) return;
    if (c('i', 'pad:view')) {
      if (!e.repeat) setStudy(v => !v);
      e.preventDefault();
      return;
    }
    if (c('g', 'pad:rs')) {
      if (!e.repeat) repeat();
      e.preventDefault();
      return;
    }
    const go = c('enter', ' ', 'z'),
      lr = c('arrowleft', 'a') ? -1 : c('arrowright', 'd') ? 1 : 0,
      ud = c('arrowup', 'w') ? -1 : c('arrowdown', 's') ? 1 : 0;
    const hot = (Object.keys(HOT) as Cmd[]).find(id => id !== 'attack' && (HOT[id][0].toLowerCase() === k || `pad:${HOT[id][1]}` === k));
    if (level === 'target') {
      if (lr || ud) setAlly(i => (i + (lr || ud) + allies.length) % allies.length);
      else if (go && armed && onAlly) {
        if (!e.repeat) cast(armed, onAlly);
      } else if (c('escape', 'x', 'backspace')) back();
      else return;
    } else if (lr) step(lr);
    else if (ud) (inList ? setPick : setAt)(i => (i + ud + (inList ? subs : root).length) % Math.max(1, (inList ? subs : root).length));
    else if (go) {
      if (!e.repeat) focused?.run();
    } else if (inList && c('escape', 'x', 'backspace')) back();
    else if (c('escape')) back();
    else if (hot && !e.repeat) {
      const item = root.find(r => r.id === hot);
      if (inList && OPENS[hot] === level) focused?.run();
      else if (item) {
        setAt(root.indexOf(item));
        if (OPENS[hot]) held.current = { key: k, t: performance.now() };
        item.run();
      }
    } else if (/^[1-9]$/.test(k) && !e.repeat) {
      const i = Number(k) - 1;
      (inList ? subs : root)[i]?.run();
    } else if (!hot) return;
    e.preventDefault();
  };
  up.current = (k: string) => {
    const h = held.current;
    if (!h || h.key !== k.toLowerCase()) return;
    held.current = null;
    if (inList && commanding && !paused && performance.now() - h.t > HOLD_MS) focused?.run();
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
        if (e.repeat && (ctl.mode === 'reaction' || ctl.mode === 'timing')) return;
        setPad(false);
        key.current(e);
      },
      release = (e: KeyboardEvent) => up.current(e.key);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', release);
    };
  }, [ctl]);
  usePad(
    name => {
      setPad(true);
      key.current({ key: name, repeat: false, preventDefault: () => undefined } as unknown as KeyboardEvent);
    },
    'Escape',
    { names: BATTLE_PAD, release: name => up.current(name) },
  );
  usePadLost(() => {
    if (ctl.mode !== 'over' && !paused) setPause(true);
  });
  useEffect(() => {
    const blur = () => {
      if (ctl.mode !== 'over') ctl.setPaused(true);
    };
    const focus = () => {
      if (!paused) ctl.setPaused(false);
    };
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    return () => {
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
    };
  }, [ctl, paused]);
  useEffect(() => {
    if (!paused && ctl.paused && document.hasFocus()) ctl.setPaused(false);
  }, [paused, ctl]);

  const p = ctl.prompt,
    timed = p && !p.answer && (mode === 'reaction' || mode === 'timing') ? p : null,
    form =
      level === 'forms' && turn?.kind === 'transform' && active
        ? HEROES[active.defId].forms[subs[Math.min(pick, subs.length - 1)]?.form ?? 1]
        : null;
  const areas = commanding && !paused ? (level === 'target' ? allies : marks) : [],
    u = (n: number) => `calc(${Math.round(n)} * var(--u))`;
  return (
    <div className={`tx-hud ${pad ? 'pad' : ''} ${paused ? 'held' : ''}`} data-testid="tx-hud" data-mode={mode}>
      <div className="tb-top">
        <div className={`tb-enc ${enc.boss ? 'boss' : ''}`} data-testid="tx-enc">
          <b>{title ?? enc.name}</b>
          <span key={s.stats.rounds ?? 1}>{ctl.drill ? 'Timing trainer' : `Round ${Math.max(1, s.stats.rounds ?? 1)}`}</span>
          <Ground field={s.field} />
        </div>
        <Turns ctl={ctl} />
        <button
          type="button"
          className="tb-pause"
          onClick={() => setPause(true)}
          data-testid="tx-pause"
          aria-label="Pause (Esc)"
          title="Pause"
        >
          <i aria-hidden="true">
            <u />
            <u />
          </i>
        </button>
      </div>
      {areas.length > 0 && (
        <div className="tb-areas" data-testid="tx-targets">
          {areas.map(id => {
            const a = s.actors.find(x => x.id === id)!,
              b = ctl.spots[id] ?? { x: 640, y: 480, w: 110, h: 150 },
              on = id === target;
            return (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                className={`${on ? 'on' : ''} ${isFoe(id) ? 'foe' : 'ally'}`}
                style={{ left: u(b.x), top: u(b.y), width: u(b.w), height: u(b.h), zIndex: Math.round(b.y / 10) }}
                onClick={() => (level === 'target' && armed ? cast(armed, id) : strike(id))}
                onMouseEnter={() => (level === 'target' ? setAlly(allies.indexOf(id)) : setFoe(id))}
                data-testid={`tx-target-${id}`}
                aria-label={`${a.name}, ${disp.actors[id]?.ko ? 'down' : `${disp.actors[id]?.hp} of ${a.maxHp} HP`}`}
              >
                {!isFoe(id) && <span>{a.name}</span>}
              </button>
            );
          })}
        </div>
      )}
      {mode !== 'loading' && mode !== 'over' && (
        <Party
          ctl={ctl}
          spend={commanding ? (pv?.cost ?? 0) : 0}
          aimed={mode === 'reaction' ? (p?.targets ?? []) : level === 'target' && onAlly ? [onAlly] : []}
        />
      )}
      {commanding && active && level !== 'target' && (
        <CommandFan
          key={`${active.id}:${level}`}
          entries={inList ? subs : root}
          at={inList ? Math.min(pick, subs.length - 1) : at}
          onFocus={inList ? setPick : setAt}
          at0={ctl.spots[active.id] ?? { x: 330, y: 506 }}
          usingPad={pad}
          title={TITLE[level]}
          testId={inList ? (level === 'forms' ? 'tx-formlist' : `tx-${level}`) : 'tx-rail'}
          label={TITLE[level] ?? 'Commands'}
          onBack={home}
        />
      )}
      {commanding && !paused && (
        <Study
          ctl={ctl}
          id={isFoe(target) ? target : marks.includes(foe) ? foe : marks[0]}
          open={study}
          pad={pad}
          onToggle={() => setStudy(v => !v)}
        />
      )}
      {commanding && !paused && !study && again && (
        <button
          type="button"
          className={`tb-study-open again ${why(again) ? 'off' : ''}`}
          onClick={repeat}
          title={why(again) ?? 'The same command as last turn'}
          data-testid="tx-again"
        >
          <Key hot="G" pad="rs" usingPad={pad} /> Again: {again.name}
        </button>
      )}
      {commanding && (pv || form) && (
        <aside className="tb-note" data-testid="tx-preview">
          <header>
            <b>{form ? form.name : level === 'target' ? `${armed!.name}: choose a hero` : armed!.name}</b>
            <span>{form ? `Damage ×${form.dmg.toFixed(2)}` : pv!.breakPower > 0 ? `Break ${pv!.breakPower}` : ''}</span>
            {form ? (
              <span>Speed ×{form.spd.toFixed(2)}</span>
            ) : (
              pv!.critChance > 0 && pv!.targets.length > 0 && <span>Critical {Math.round(pv!.critChance * 100)}%</span>
            )}
            {!form &&
              pv!.status
                .filter(x => x.name !== armed!.name)
                .map(x => (
                  <span key={x.name} className="st" title={x.text}>
                    {x.name}
                  </span>
                ))}
          </header>
          <p>
            {form
              ? `${form.edge}. ${form.limit}.`
              : armed!.kind === 'overdrive' && active
                ? (OVERDRIVE[active.defId]?.[active.form]?.text ?? armed!.text)
                : armed!.text}
          </p>
        </aside>
      )}
      {ctl.message && commanding && (
        <div className="tb-toast" role="status" key={ctl.message}>
          {ctl.message}
        </div>
      )}
      {timed && (
        <div
          className={`tb-timed ${timed.kind} ${timed.live ? 'live' : ''}`}
          data-testid={timed.kind === 'reaction' ? 'tx-react' : 'tx-timing'}
          aria-live="assertive"
          onPointerDown={e => (timed.kind === 'attack' ? ctl.pressAttack() : ctl.pressReaction(e.button === 2 ? 'parry' : 'dodge'))}
          onContextMenu={e => e.preventDefault()}
        >
          {timed.kind === 'reaction' ? (
            <Pinned ctl={ctl} id={timed.targets[0]} dy={34}>
              {(['dodge', 'parry'] as const).map(kind => (
                <button
                  key={kind}
                  type="button"
                  className={`${kind} ${timed.kinds.includes(kind) ? '' : 'off'}`}
                  onPointerDown={e => {
                    e.stopPropagation();
                    ctl.pressReaction(kind);
                  }}
                  data-testid={`tx-prompt-${kind}`}
                  title={
                    timed.kinds.includes(kind)
                      ? kind === 'dodge'
                        ? 'Perfect: no damage'
                        : 'Perfect: a quarter of the damage and a counter'
                      : 'Cannot answer this attack'
                  }
                >
                  <Key hot={kind === 'dodge' ? 'Space' : 'F'} pad={kind === 'dodge' ? 'a' : 'x'} usingPad={pad} />
                  {kind === 'dodge' ? 'Dodge' : 'Parry'}
                </button>
              ))}
            </Pinned>
          ) : (
            timed.live && (
              <Pinned ctl={ctl} id={timed.targets[0]} dy={26}>
                <button
                  type="button"
                  onPointerDown={e => {
                    e.stopPropagation();
                    ctl.pressAttack();
                  }}
                  data-testid="tx-prompt-attack"
                >
                  <Key hot="Space" pad="a" usingPad={pad} />
                  Strike
                </button>
              </Pinned>
            )
          )}
        </div>
      )}
      <Overlays ctl={ctl} />
      {ctl.drill && mode !== 'loading' && <Drill ctl={ctl} drill={ctl.drill} />}
      {(mode === 'presenting' || (mode === 'timing' && !p?.live)) && ctl.skippable && !ctl.skipping && (
        <button type="button" className="tb-skip" onClick={() => ctl.requestSkip()} data-testid="tx-skip">
          <i aria-hidden="true">▸▸</i>Skip <Key hot="Tab" pad="y" usingPad={pad} />
        </button>
      )}
      {mode === 'over' && ctl.result && (
        <ResultScene
          result={ctl.result}
          encounter={s.encounter}
          name={title ?? enc.name}
          party={party}
          endings={endings(ctl.result.outcome)}
        >
          {contract && reward ? <Rewards reward={reward} calm={settings.reduced} joined={joined} /> : <p className="note">{note}</p>}
        </ResultScene>
      )}
      {paused && !opts && (
        <PauseMenu
          testId="tx-pausemenu"
          closeTestId="tx-pause-close"
          kicker={ctl.drill ? 'Timing trainer' : `Round ${Math.max(1, s.stats.rounds ?? 1)}`}
          note={title ?? enc.name}
          onClose={() => setPause(false)}
          entries={[
            {
              id: 'resume',
              label: 'Resume',
              hint: 'Back to the battle, exactly where it stopped.',
              testId: 'tx-resume',
              run: () => setPause(false),
            },
            {
              id: 'options',
              label: 'Options',
              hint: 'Timing prompts, battle pace and effects.',
              testId: 'tx-pause-options',
              run: () => setOpts(true),
            },
            ...(ctl.drill
              ? []
              : [
                  ...(gauntlet
                    ? []
                    : [
                        {
                          id: 'restart',
                          label: 'Restart battle',
                          hint: contract
                            ? 'From the first turn, with the same party. Supplies used stay used.'
                            : 'From the first turn, with the same party.',
                          testId: 'tx-restart',
                          run: onRetry,
                        },
                      ]),
                  {
                    id: 'suspend',
                    label: leaveLabels[0],
                    hint: gauntlet
                      ? 'Your run is kept. This fight starts over when you come back.'
                      : 'Your place in this battle is kept, so you can resume it.',
                    testId: 'tx-tomenu',
                    run: onSuspend,
                  },
                ]),
            {
              id: 'leave',
              label: leaveLabels[1],
              tone: 'danger',
              hint: ctl.drill
                ? 'Back to the training ground.'
                : contract
                  ? 'Gives up the battle: no reward, and supplies used stay used.'
                  : gauntlet
                    ? 'Gives up the whole run. Your longest runs are kept.'
                    : 'Discards this practice battle.',
              testId: 'tx-leave',
              run: onLeave,
            },
          ]}
          art={heroPainting(party[0].defId, party[0].form)}
          side={
            <ul className="kz-team">
              {party.map(a => {
                const hp = Math.max(0, disp.actors[a.id]?.hp ?? a.hp);
                return (
                  <li key={a.id} className={hp ? '' : 'down'}>
                    <img src={portraitUrl(a.defId, a.form)} alt="" draggable={false} />
                    <b>{HEROES[a.defId].name}</b>
                    <em>
                      {Math.ceil(hp)} / {a.maxHp}
                    </em>
                    <span className="hp" style={{ '--p': hp / a.maxHp } as CSSProperties}>
                      <u />
                    </span>
                  </li>
                );
              })}
            </ul>
          }
        />
      )}
      {paused && opts && <OptionsLayer kicker="Battle paused" settings={settings} onSettings={onSettings} onClose={() => setOpts(false)} />}
      {mode === 'loading' && (
        <div className={`tx-loading ${enc.boss ? 'boss' : ''}`} data-testid="tx-loading">
          <div className="sigil" aria-hidden="true">
            <i />
            <i />
            <i />
            <img src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" draggable={false} />
          </div>
          <small>{enc.boss ? 'Boss battle' : 'Encounter'}</small>
          <h3>{title ?? enc.name}</h3>
          <p>Preparing the battlefield</p>
          <span className="bar" aria-hidden="true">
            <i />
          </span>
        </div>
      )}
    </div>
  );
}
