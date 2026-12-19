/** The battle HUD: turn queue, party cards, command rail, illustrated technique picker with exact previews (same resolver as the fight), target selection, timing prompts, pause and results. Everything is a real button (keyboard, pointer, gamepad); nothing shown here is a dead future-feature control. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENCOUNTERS, ENEMIES, familiarName, HEROES, OVERDRIVE } from '../content';
import { partnersOf, whyNotForm } from '../core/engine';
import { SUPPLIES, type SupplyId } from '../content/items';
import type { Reward } from '../progression/profile';
import { Rewards } from './Rewards';
import { RULES } from '../core/rules';
import type { AbilityDef, FormDef } from '../core/types';
import { STATUSES } from '../content';
import { portraitUrl } from '../presentation/views';
import { Overlays, TimingMeter } from './BattleFx';
import { usePad } from './usePad';
import { PACES, TIMINGS, Toggle, withPace } from './Options';
import { paceOf } from '../presentation/BattleController';
import { ModalX } from '../../app/ui/Chrome';
import { Select } from '../../app/ui/Select';
import type { BattleController, TacticsSettings } from '../presentation/BattleController';

const ico = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
const TARGETS = { all: 'All enemies', adjacent: 'Target + neighbours', chain: 'Chains between enemies', self: 'Self', ally: 'One hero', single: 'One enemy', fallen: 'A fallen hero' } as const;
type Level = 'rail' | 'techs' | 'forms' | 'items' | 'links' | 'target';
interface RailItem { id: 'attack' | 'techs' | 'guard' | 'charge' | 'form' | 'overdrive' | 'items' | 'link'; label: string; sub: string; icon: string; ab?: AbilityDef }
const useCtl = (ctl: BattleController) => useSyncExternalStore(l => ctl.subscribe(l), () => ctl.version);

/** `<s>` trails a loss so the size of a hit stays readable; `spend` marks what the aimed command would use. */
function Bar({ v, max, cls, label, mark, spend, tag }: { v: number; max: number; cls: string; label?: string; mark?: number; spend?: number; tag?: string }) {
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <div className={`tx-bar ${cls}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemax={max} aria-label={label}>
      <s style={{ width: pct(v) }} />
      <i style={{ width: pct(v) }} />
      {!!spend && spend <= v && <q style={{ left: pct(v - spend), width: pct(spend) }} data-testid="tx-spend" />}
      {mark !== undefined && <u style={{ left: `${(mark / max) * 100}%` }} />}
      {tag && <em className="tag">{tag}</em>}
      <b key={Math.round(v)}>{Math.round(v)}</b>
    </div>
  );
}
function Chip({ id, enemy, art, hero, form }: { id: string; enemy: boolean; art?: string; hero?: string; form?: number }) {
  if (!enemy) return <span className="tx-face" style={{ backgroundImage: `url(${portraitUrl(hero ?? 'kai', form ?? 0)})` }} data-id={id}/>;
  return <span className="tx-face foe" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/chip/${art ?? 'pursuer'}.webp)` } as CSSProperties} data-id={id}/>;
}

export interface Ending { id: string; label: string; run: () => void }
export function BattleHud({
  ctl,
  settings,
  contract = false,
  reward = null,
  title,
  note,
  endings,
  leaveLabels,
  joined,
  onSettings,
  onSuspend,
  onLeave,
}: {
  ctl: BattleController;
  settings: TacticsSettings;
  contract?: boolean;
  reward?: Reward | null;
  /** the campaign's own name for the fight */ title?: string;
  /** who has joined, for the rewards */ joined?: string[];
  /** said on the results screen when nothing was paid */ note: string;
  /** the ways out of the results screen, the first one primary */ endings: (outcome: 'won' | 'lost') => Ending[];
  leaveLabels: [suspend: string, abandon: string];
  onSettings: (s: TacticsSettings) => void;
  onSuspend: () => void;
  onLeave: () => void;
}) {
  useCtl(ctl);
  const s = ctl.state,
    disp = ctl.display,
    mode = ctl.mode,
    enc = ENCOUNTERS[s.encounter];
  const heroes = s.actors.filter(a => a.side === 'hero'),
    foes = s.actors.filter(a => a.side === 'enemy' && disp.actors[a.id] && !disp.actors[a.id].ko);
  const [level, setLevel] = useState<Level>('rail'),
    [rail, setRail] = useState(0),
    [tech, setTech] = useState(0),
    [tgt, setTgt] = useState(0),
    [pending, setPending] = useState<string | null>(null),
    [paused, setPausedState] = useState(false),
    [pausePick, setPausePick] = useState(0);
  const active = s.active ? s.actors.find(a => a.id === s.active) : null;
  const abs = mode === 'command' ? ctl.abilities() : [],
    extra = mode === 'command' ? ctl.extras() : [];
  const itemList = extra.filter(a => a.kind === 'item'),
    linkList = extra.filter(a => a.kind === 'link'),
    ultimate = extra.find(a => a.kind === 'ultimate');
  const items: RailItem[] = useMemo(() => {
    if (mode !== 'command') return [];
    const atk = abs.find(a => a.kind === 'attack'),
      techs = abs.filter(a => a.kind === 'technique' || a.kind === 'signature'),
      tf = abs.find(a => a.kind === 'transform' || a.kind === 'revert'),
      out: RailItem[] = [];
    if (atk) out.push({ id: 'attack', label: 'Attack', sub: atk.name, icon: atk.icon, ab: atk });
    if (techs.length) out.push({ id: 'techs', label: 'Techniques', sub: `${techs.length} available`, icon: techs[0].icon });
    const g = abs.find(a => a.kind === 'guard'),
      c = abs.find(a => a.kind === 'charge');
    if (g) out.push({ id: 'guard', label: 'Guard', sub: '−45% next hit', icon: g.icon, ab: g });
    if (c) out.push({ id: 'charge', label: 'Charge', sub: '+35 Energy', icon: c.icon, ab: c });
    if (tf)
      out.push({
        id: 'form',
        label: tf.kind === 'revert' ? 'Revert' : 'Transform',
        sub: tf.kind === 'revert' ? 'Back to base' : 'Choose a form',
        icon: tf.icon,
        ab: tf,
      });
    const od = abs.find(a => a.kind === 'overdrive');
    if (od && active)
      out.push({
        id: 'overdrive',
        label: 'Overdrive',
        sub:
          active.odLeft > 0
            ? 'Merged'
            : active.od >= RULES.odMax
              ? (OVERDRIVE[active.defId]?.[active.form]?.name ?? 'Ready')
              : `${Math.floor(active.od)} / ${RULES.odMax}`,
        icon: od.icon,
        ab: od,
      });
    if (itemList.length)
      out.push({ id: 'items', label: 'Items', sub: `${itemList.reduce((t, a) => t + (s.items[a.supply!] ?? 0), 0)} in the bag`, icon: itemList[0].icon });
    if (linkList.length)
      out.push({ id: 'link', label: 'Link', sub: s.link >= RULES.link.max ? 'Ready' : `${Math.floor(s.link)} / ${RULES.link.max}`, icon: linkList[0].icon });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, ctl.version, active?.id]);
  const techList = [...abs.filter(a => a.kind === 'technique' || a.kind === 'signature'), ...(ultimate ? [ultimate] : [])];
  const [bagPick, setBagPick] = useState(0);
  const sideList = level === 'items' ? itemList : level === 'links' ? linkList : [];
  const [formPick, setFormPick] = useState(0);
  const formList: FormDef[] = active?.side === 'hero' ? HEROES[active.defId].forms.slice(1) : [];
  const pickForm = (i: number) => {
    const f = formList[i];
    if (!f || !active) return;
    const r = whyNotForm(active, f.id);
    if (r) {
      ctl.message = r;
      ctl.touch();
      return;
    }
    if (!ctl.choose({ ability: 'transform', form: f.id })) setLevel('rail');
  };
  useEffect(() => {
    setLevel('rail');
    setRail(0);
    setPending(null);
    setTech(0);
    setBagPick(0);
  }, [active?.id]);
  const why = useCallback((ab: AbilityDef, target?: string) => (active ? (ctl.preview(ab.id, target)?.reason ?? null) : null), [ctl, active]);
  const aim = pending ? ABILITIES[pending] : null,
    targets = aim && active ? (ctl.preview(aim.id)?.legalTargets.filter(id => aim.target === 'fallen' || !disp.actors[id]?.ko) ?? []) : [];
  useEffect(() => {
    if (mode !== 'command') {
      setLevel('rail');
      setPending(null);
      ctl.hoverTargets = [];
    }
  }, [mode, ctl]);
  useEffect(() => {
    if (level === 'target' && aim) {
      const id = targets[Math.min(tgt, targets.length - 1)];
      const pv = id ? ctl.preview(aim.id, id) : null;
      ctl.hoverTargets = pv ? pv.targets.map(t => t.id) : id ? [id] : [];
      ctl.touch();
    } else if (ctl.hoverTargets.length) {
      ctl.hoverTargets = [];
    }
  }, [level, tgt, pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const openAim = (ab: AbilityDef) => {
    const r = why(ab);
    if (r) {
      ctl.message = r;
      ctl.touch();
      return;
    }
    const pv = ctl.preview(ab.id);
    const legal = pv?.legalTargets.filter(id => ab.target === 'fallen' || !disp.actors[id]?.ko) ?? [];
    if (pv?.needsTarget && legal.length === 1) {
      if (!ctl.choose({ ability: ab.id, target: legal[0] })) {
        setLevel('rail');
        setPending(null);
      }
    } else if (pv?.needsTarget) {
      setPending(ab.id);
      setTgt(0);
      setLevel('target');
    } else ctl.choose({ ability: ab.id });
  };
  const pickRail = (i: number) => {
    const it = items[i];
    if (!it) return;
    const openLevel = it.id === 'techs' ? 'techs' : it.id === 'items' ? 'items' : it.id === 'link' ? 'links' : it.ab?.kind === 'transform' ? 'forms' : null;
    if (openLevel && level === openLevel && rail === i) {
      setLevel('rail');
      return;
    }
    setRail(i);
    if (it.id === 'techs') {
      setTech(0);
      setLevel('techs');
    } else if (it.id === 'items' || it.id === 'link') {
      setBagPick(0);
      setLevel(it.id === 'items' ? 'items' : 'links');
    } else if (it.ab?.kind === 'transform') {
      const r = why(it.ab);
      if (r) {
        ctl.message = r;
        ctl.touch();
        return;
      }
      setFormPick(Math.max(0, formList.map(f => !whyNotForm(active!, f.id)).lastIndexOf(true)));
      setLevel('forms');
    } else if (it.ab) openAim(it.ab);
  };
  const confirmTarget = (idx = tgt) => {
    const id = targets[Math.min(idx, targets.length - 1)];
    if (!aim || !id) return;
    const e = ctl.choose({ ability: aim.id, target: id });
    if (e) return;
    setLevel('rail');
    setPending(null);
  };
  const back = () => {
    if (level === 'target') {
      setLevel(
        techList.some(t => t.id === pending)
          ? 'techs'
          : itemList.some(t => t.id === pending)
            ? 'items'
            : linkList.some(t => t.id === pending)
              ? 'links'
              : 'rail',
      );
      setPending(null);
    } else if (level === 'techs' || level === 'forms' || level === 'items' || level === 'links') setLevel('rail');
    else if (mode === 'command') setPausedState(true);
  };

  // an open list closes when the pointer goes down anywhere outside it and the command row
  useEffect(() => {
    if (level !== 'techs' && level !== 'items' && level !== 'links' && level !== 'forms') return;
    const away = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest?.('.tx-techs, .tx-rail, .tx-preview')) setLevel('rail');
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [level]);
  const key = useRef<(e: KeyboardEvent) => void>(() => undefined);
  key.current = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(),
      c = (...ks: string[]) => ks.includes(k);
    if (paused) {
      if (c('escape')) {
        setPausedState(false);
        ctl.setPaused(false);
      } else if (c('arrowup', 'w')) setPausePick(p => (p + 2) % 3);
      else if (c('arrowdown', 's')) setPausePick(p => (p + 1) % 3);
      else if (c('enter', ' ', 'z')) {
        [
          () => {
            setPausedState(false);
            ctl.setPaused(false);
          },
          onSuspend,
          onLeave,
        ][pausePick]();
      } else return;
      e.preventDefault();
      return;
    }
    if (c('escape') && mode === 'reaction') {
      setPausedState(true);
      ctl.setPaused(true);
      e.preventDefault();
      return;
    }
    if (mode === 'reaction') {
      if (c(' ', 'shift', 'j', 'z')) ctl.pressReaction('dodge');
      else if (c('f', 'k', 'control', 'x')) ctl.pressReaction('parry');
      else return;
      e.preventDefault();
      return;
    }
    if (mode === 'timing') {
      if (c(' ', 'enter', 'z')) ctl.pressAttack();
      else if (c('escape', 'x', 'backspace')) ctl.cancelTiming();
      else return;
      e.preventDefault();
      return;
    }
    if (mode === 'over') {
      if (c('enter', ' ') && ctl.result) {
        const list = endings(ctl.result.outcome),
          at = list.findIndex(x => x.id === (document.activeElement as HTMLElement | null)?.dataset.testid);
        list[Math.max(0, at)].run();
      } else if (c('arrowleft', 'arrowright', 'a', 'd')) {
        const buttons = [...document.querySelectorAll<HTMLButtonElement>('.tx-results .tx-actions button')],
          at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(at + 1) % buttons.length]?.focus();
      } else return;
      e.preventDefault();
      return;
    }
    if (mode !== 'command') {
      if (c('escape')) {
        setPausedState(true);
        ctl.setPaused(true);
        e.preventDefault();
      } else if (c('tab') && mode === 'presenting') {
        if (!e.repeat) ctl.requestSkip();
        e.preventDefault();
      }
      return;
    }
    if (level === 'rail') {
      if (c('arrowup', 'w')) setRail(r => (r + items.length - 1) % items.length);
      else if (c('arrowdown', 's')) setRail(r => (r + 1) % items.length);
      else if (c('enter', ' ', 'z')) pickRail(rail);
      else if (/^[1-8]$/.test(k)) pickRail(Number(k) - 1);
      else if (c('escape')) {
        setPausedState(true);
        ctl.setPaused(true);
      } else return;
    } else if (level === 'techs') {
      if (c('arrowup', 'w')) setTech(t => (t + techList.length - 1) % techList.length);
      else if (c('arrowdown', 's')) setTech(t => (t + 1) % techList.length);
      else if (c('enter', ' ', 'z')) openAim(techList[tech]);
      else if (c('escape', 'x', 'backspace', 'arrowleft', 'a')) setLevel('rail');
      else return;
    } else if (level === 'items' || level === 'links') {
      if (c('arrowup', 'w')) setBagPick(t => (t + sideList.length - 1) % sideList.length);
      else if (c('arrowdown', 's')) setBagPick(t => (t + 1) % sideList.length);
      else if (c('enter', ' ', 'z')) {
        const a = sideList[bagPick];
        if (a) openAim(a);
      } else if (c('escape', 'x', 'backspace', 'arrowleft', 'a')) setLevel('rail');
      else return;
    } else if (level === 'forms') {
      if (c('arrowup', 'w')) setFormPick(f => (f + formList.length - 1) % formList.length);
      else if (c('arrowdown', 's')) setFormPick(f => (f + 1) % formList.length);
      else if (c('enter', ' ', 'z')) pickForm(formPick);
      else if (c('escape', 'x', 'backspace', 'arrowleft', 'a')) setLevel('rail');
      else return;
    } else if (c('arrowleft', 'a', 'arrowup', 'w')) setTgt(t => (t + targets.length - 1) % targets.length);
    else if (c('arrowright', 'd', 'arrowdown', 's')) setTgt(t => (t + 1) % targets.length);
    else if (c('enter', ' ', 'z')) confirmTarget();
    else if (c('escape', 'x', 'backspace')) back();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.repeat && (ctl.mode === 'reaction' || ctl.mode === 'timing')) return;
      key.current(e);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [ctl]);
  usePad(name =>
    key.current({
      key: name,
      repeat: false,
      preventDefault() {
        /* noop */
      },
    } as unknown as KeyboardEvent),
  );
  useEffect(() => {
    const blur = () => {
      if (ctl.mode !== 'over') {
        ctl.setPaused(true);
      }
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

  const focusItem = level === 'rail' ? items[rail] : null,
    focusAb =
      level === 'techs' ? techList[tech] : level === 'items' || level === 'links' ? sideList[bagPick] : level === 'target' ? aim : (focusItem?.ab ?? null);
  const prevTarget = level === 'target' ? targets[Math.min(tgt, targets.length - 1)] : foes[0]?.id;
  const pv = focusAb && active ? ctl.preview(focusAb.id, prevTarget) : null;
  const p = ctl.prompt;
  const reaction = mode === 'reaction' && p ? p : null;
  const openPause = () => {
    setPausedState(true);
    ctl.setPaused(true);
  };
  return (
    <div className="tx-hud" data-testid="tx-hud" data-mode={mode}>
      <div className="tx-top">
        <div className={`tx-enc ${enc.boss ? 'boss' : ''}`} data-testid="tx-enc">
          <small className="kick">{enc.boss ? 'Boss battle' : 'Encounter'}</small>
          <b>{title ?? enc.name}</b>
          <span className="round" key={s.stats.rounds ?? 1}>
            Round <em>{Math.max(1, s.stats.rounds ?? 1)}</em>
          </span>
        </div>
        <ol className="tx-queue" aria-label="Turn order" data-testid="tx-queue">
          {disp.queue.slice(0, RULES.queueLen).map((q, i) => {
            const a = s.actors.find(x => x.id === q.actor)!,
              enemy = a.side === 'enemy',
              it = disp.actors[a.id]?.intent,
              ab = it ? ABILITIES[it.ability] : null;
            return (
              <li key={`${q.actor}-${i}`} className={`${enemy ? 'foe' : 'hero'} ${i === 0 ? 'now' : ''}`} title={a.name}>
                <Chip id={a.id} enemy={enemy} art={enemy ? ENEMIES[a.defId].art : undefined} hero={a.defId} form={disp.actors[a.id]?.form} />
                {enemy && ab && <img src={ico(ab.icon)} alt={ab.name} draggable={false} />}
                <em>{i === 0 ? 'NOW' : i + 1}</em>
              </li>
            );
          })}
        </ol>
        <button type="button" className="tx-pausebtn" onClick={openPause} data-testid="tx-pause" aria-label="Pause (Esc)">
          <i aria-hidden="true">
            <u />
            <u />
          </i>
          <span>Pause</span>
          <kbd>Esc</kbd>
        </button>
      </div>
      {mode !== 'loading' && (
        <div className={`tx-party ${heroes.length > 1 ? 'multi' : ''}`}>
          {heroes.map(h => {
            const d = disp.actors[h.id],
              def = HEROES[h.defId],
              base = d.form === 0,
              least = Math.min(...def.forms.slice(1).map(f => f.entry)),
              ready = base && d.drive >= least;
            return (
              <div
                key={h.id}
                className={`tx-card ${active?.id === h.id && mode !== 'presenting' ? 'on' : ''} ${d.ko ? 'ko' : ''}`}
                data-testid={`tx-party-${h.id}`}
              >
                <Chip id={h.id} enemy={false} hero={h.defId} form={d.form} />
                <div className="tx-card-body">
                  <header>
                    <b>{h.name}</b>
                    {(d.ko || !d.statuses.length) && (
                      <span className={`tx-form ${d.form ? 'f1' : ''}`} title={d.ko ? 'Down' : def.forms[d.form].name}>
                        {d.ko ? 'Down' : def.forms[d.form].name}
                      </span>
                    )}
                    {d.guard && <span className="tx-guard">GUARD</span>}
                    {d.statuses.map(st => (
                      <span key={st.id} className="tx-stat" title={`${STATUSES[st.id].name}: ${STATUSES[st.id].text}`}>
                        {STATUSES[st.id].name} {st.turns}
                      </span>
                    ))}
                  </header>
                  <Bar v={d.hp} max={d.maxHp} cls="hp" label="HP" tag="HP" />
                  <div className="tx-duo">
                    <Bar
                      v={d.energy}
                      max={RULES.energyMax}
                      cls="en"
                      label="Energy"
                      tag="EN"
                      spend={mode === 'command' && active?.id === h.id && pv && level !== 'forms' ? pv.cost : undefined}
                    />
                    <Bar v={d.drive} max={RULES.driveMax} cls={`dr ${ready ? 'ready' : ''}`} label="Drive" tag="DR" mark={base ? least : undefined} />
                  </div>
                  {!base && (
                    <div className={`tx-odrow ${d.odLeft > 0 ? 'on' : d.od >= RULES.odMax ? 'ready' : ''}`} data-testid={`tx-od-${h.id}`}>
                      <Bar v={d.odLeft > 0 ? RULES.odMax * (d.odLeft / RULES.od.actions) : d.od} max={RULES.odMax} cls="od" label="Overdrive" />
                      <em>{d.odLeft > 0 ? `MERGED · ${familiarName(h.defId)}` : d.od >= RULES.odMax ? 'OVERDRIVE READY' : 'OVERDRIVE'}</em>
                    </div>
                  )}
                  {d.arts && (
                    <div className={`tx-odrow ult ${d.ult >= RULES.ult.max ? 'ready' : ''}`} data-testid={`tx-ult-${h.id}`}>
                      <Bar v={d.ult} max={RULES.ult.max} cls="ul" label="Ultimate" />
                      <em>{d.ult >= RULES.ult.max ? 'ULTIMATE READY' : 'ULTIMATE'}</em>
                    </div>
                  )}
                  <small className={`tx-lab ${ready ? 'ready' : ''}`}>
                    <span>
                      {ready
                        ? 'Drive ready · Transform'
                        : base
                          ? `Drive ${least} to awaken`
                          : `${def.forms[d.form].name} · ${Math.max(0, h.formLeft)} turns left`}
                    </span>
                  </small>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {heroes.length > 1 && mode !== 'over' && mode !== 'loading' && (
        <div className={`tx-link ${disp.link >= RULES.link.max ? 'ready' : ''}`} data-testid="tx-link">
          <b>
            <i aria-hidden="true">⚭</i>Link
          </b>
          <Bar v={disp.link} max={RULES.link.max} cls="lk" label="Link gauge" />
          <small>{disp.link >= RULES.link.max ? 'READY' : `${Math.floor(disp.link)} / ${RULES.link.max}`}</small>
          <span className="gain" key={Math.floor(disp.link / 10)} aria-hidden="true" />
        </div>
      )}
      {mode === 'command' && active && (
        <div className="tx-turnbar" data-testid="tx-turnbar" key={active.id}>
          <b>{active.name}</b>
          <span>
            {level === 'target'
              ? 'Choose a target'
              : level === 'techs'
                ? 'Choose a technique'
                : level === 'forms'
                  ? 'Choose a form'
                  : level === 'items'
                    ? 'Choose an item'
                    : level === 'links'
                      ? 'Choose a link art'
                      : 'Choose a command'}
          </span>
        </div>
      )}
      {mode === 'command' && (
        <nav className={`tx-rail ${items.length > 6 ? 'wide' : ''}`} aria-label="Commands" data-testid="tx-rail">
          {items.map((it, i) => {
            const r = it.ab ? why(it.ab, foes[0]?.id) : it.id === 'link' && s.link < RULES.link.max ? `Link ${Math.floor(s.link)} / ${RULES.link.max}` : null;
            return (
              <button
                key={it.id}
                type="button"
                className={`tx-cmd ${rail === i && level === 'rail' ? 'focus' : ''} ${r ? 'locked' : ''}`}
                onClick={() => pickRail(i)}
                onMouseEnter={() => {
                  if (level === 'rail') setRail(i);
                }}
                data-testid={`tx-cmd-${it.id}`}
                aria-label={`${it.label}: ${it.sub}${r ? `. ${r}` : ''}`}
              >
                <img src={ico(it.icon)} alt="" draggable={false} />
                <span>
                  <b>{it.label}</b>
                  <small>{r ?? it.sub}</small>
                </span>
                <kbd>{i + 1}</kbd>
              </button>
            );
          })}
        </nav>
      )}
      {mode === 'command' && (
        <div className="tx-center">
          {level === 'techs' && (
            <section className="tx-techs" aria-label="Techniques" data-testid="tx-techs">
              {techList.map((a, i) => {
                const r = why(a);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`tx-tech ${a.kind === 'ultimate' ? 'ult' : ''} ${tech === i ? 'focus' : ''} ${r ? 'locked' : ''}`}
                    onClick={() => {
                      setTech(i);
                      openAim(a);
                    }}
                    onMouseEnter={() => setTech(i)}
                    data-testid={`tx-tech-${a.id}`}
                  >
                    <img src={ico(a.icon)} alt="" draggable={false} />
                    <span>
                      <b>{a.name}</b>
                      <small>
                        {a.kind === 'ultimate' ? 'ULTIMATE · full gauge' : `${a.kind === 'signature' ? 'SIGNATURE · ' : ''}${a.cost} EN`} · {TARGETS[a.target]}
                        {a.cooldown ? ` · CD ${a.cooldown}` : ''}
                      </small>
                      {r && <em>{r}</em>}
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          {(level === 'items' || level === 'links') && active && (
            <section className="tx-techs" aria-label={level === 'items' ? 'Items' : 'Link techniques'} data-testid={`tx-${level}`}>
              {sideList.map((a, i) => {
                const r = why(a),
                  partners =
                    a.kind === 'link'
                      ? partnersOf(s, active, a)
                          .map(p => p.name)
                          .join(' + ')
                      : '';
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`tx-tech ${a.kind === 'link' ? 'ult' : ''} ${bagPick === i ? 'focus' : ''} ${r ? 'locked' : ''}`}
                    onClick={() => {
                      setBagPick(i);
                      openAim(a);
                    }}
                    onMouseEnter={() => setBagPick(i)}
                    data-testid={`tx-use-${a.id}`}
                  >
                    <img src={ico(a.icon)} alt="" draggable={false} />
                    <span>
                      <b>
                        {a.name}
                        {a.supply && ` ×${s.items[a.supply] ?? 0}`}
                      </b>
                      <small>{a.kind === 'link' ? `with ${partners} · ${TARGETS[a.target]}` : `${SUPPLIES[a.supply as SupplyId].text}`}</small>
                      {r && <em>{r}</em>}
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          {level === 'forms' && active && (
            <section className="tx-techs" aria-label="Transformations" data-testid="tx-formlist">
              {formList.map((f, i) => {
                const r = whyNotForm(active, f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`tx-tech ${formPick === i ? 'focus' : ''} ${r ? 'locked' : ''}`}
                    onClick={() => {
                      setFormPick(i);
                      pickForm(i);
                    }}
                    onMouseEnter={() => setFormPick(i)}
                    data-testid={`tx-form-${f.id}`}
                  >
                    <img className="face" src={portraitUrl(active.defId, f.id)} alt="" draggable={false} />
                    <span>
                      <b>{f.name}</b>
                      <small>
                        {f.entry} Drive · −{f.drain} per action · {f.maxActs} actions
                      </small>
                      {r && <em>{r}</em>}
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          {level === 'forms' && formList[formPick] && (
            <aside className="tx-preview" data-testid="tx-formpreview">
              <header>
                <img src={portraitUrl(active!.defId, formList[formPick].id)} alt="" draggable={false} />
                <div>
                  <b>{formList[formPick].name}</b>
                  <small>
                    Damage ×{formList[formPick].dmg.toFixed(2)} · Speed ×{formList[formPick].spd.toFixed(2)}
                  </small>
                </div>
              </header>
              <p>{formList[formPick].edge}.</p>
              <p className="cost">{formList[formPick].limit}.</p>
            </aside>
          )}
          {level === 'target' && !paused && (
            <div className="tx-targets" data-testid="tx-targets">
              <p>
                {aim?.target === 'ally' ? 'Choose a hero' : aim?.target === 'fallen' ? 'Raise which hero?' : 'Choose a target'} · <kbd>←</kbd>
                <kbd>→</kbd> <kbd>Enter</kbd> confirm · <kbd>Esc</kbd> back
              </p>
              <div>
                {targets.map((id, i) => {
                  const a = s.actors.find(x => x.id === id)!,
                    at = ctl.spots[id] ?? { x: 640 + i * 120, y: 480, w: 110, h: 150 },
                    u = (n: number) => `calc(${Math.round(n)} * var(--u))`;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={tgt === i ? 'focus' : ''}
                      style={{ left: u(at.x), top: u(at.y), width: u(at.w), height: u(at.h), zIndex: tgt === i ? 4 : (Math.round(at.y / 10) % 3) + 1 }}
                      onClick={() => {
                        setTgt(i);
                        confirmTarget(i);
                      }}
                      onMouseEnter={() => setTgt(i)}
                      data-testid={`tx-target-${id}`}
                      aria-label={`${a.name}, ${disp.actors[id]?.ko ? 'down' : `${disp.actors[id]?.hp} of ${a.maxHp} HP`}`}
                    >
                      <span>
                        {a.name}
                        <small>{disp.actors[id]?.ko ? 'Down' : `${disp.actors[id]?.hp}/${a.maxHp}`}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {pv && focusAb && level !== 'forms' && (
            <aside className="tx-preview" data-testid="tx-preview">
              <header>
                <img src={ico(focusAb.icon)} alt="" draggable={false} />
                <div>
                  <b>{focusAb.name}</b>
                  <small>
                    {focusAb.kind === 'enemy'
                      ? ''
                      : focusAb.kind === 'link' && active
                        ? `Full Link gauge · ${partnersOf(s, active, focusAb)
                            .map(p => p.name)
                            .join(' + ')} ${partnersOf(s, active, focusAb).length > 1 ? 'wait' : 'waits'} longer`
                        : `${focusAb.kind === 'ultimate' ? 'Full Ultimate gauge · ' : pv.cost ? `${pv.cost} Energy · ` : ''}Delay ${pv.delay.toFixed(2)}${pv.cooldown ? ` · cooldown ${pv.cooldown}` : ''}`}
                  </small>
                </div>
              </header>
              <p>
                {focusAb.kind === 'overdrive' && active
                  ? `${OVERDRIVE[active.defId]?.[active.form]?.name ?? ''}: ${OVERDRIVE[active.defId]?.[active.form]?.text ?? ''} ${focusAb.text}`
                  : focusAb.text}
              </p>
              {pv.targets.length > 0 && (
                <ul>
                  {pv.targets.map(t => {
                    const a = s.actors.find(x => x.id === t.id)!;
                    return (
                      <li key={t.id}>
                        <span>{a.name}</span>
                        <b>
                          {t.perHit.length > 1 ? `${t.perHit.join(' + ')} = ` : ''}
                          {t.total}
                        </b>
                        {t.weak > 1 && <em className="w">WEAK</em>}
                        {t.weak < 1 && <em className="r">RESIST</em>}
                        {t.shield < 1 && <em className="s">{t.shield <= 0 ? 'SHIELDED' : `−${Math.round((1 - t.shield) * 100)}% ARMOUR`}</em>}
                        {t.consume > 0 && <em className="c">BURST +{t.consume}</em>}
                        {t.execute && <em className="k">FINISHES</em>}
                        {t.lethal && !t.execute && <em className="k">LETHAL</em>}
                      </li>
                    );
                  })}
                </ul>
              )}
              <footer>
                {pv.breakPower > 0 && <span>Break {pv.breakPower}</span>}
                {pv.critChance > 0 && pv.targets.length > 0 && <span>Crit {Math.round(pv.critChance * 100)}% ×1.5</span>}
                {pv.status.map(x => (
                  <span key={x.name} className="st" title={x.text}>
                    {x.name}
                  </span>
                ))}
                {pv.reason && <span className="no">{pv.reason}</span>}
              </footer>
            </aside>
          )}
        </div>
      )}
      {ctl.message && mode === 'command' && (
        <div className="tx-toast" role="status">
          {ctl.message}
        </div>
      )}
      {reaction && (
        <div className={`tx-react ${reaction.live ? 'live' : ''}`} data-testid="tx-react" aria-live="assertive">
          <p>
            {reaction.live ? <span className="now">NOW</span> : 'READ THE TELL'}{' '}
            <small>{reaction.targets.map(id => s.actors.find(a => a.id === id)?.name).join(' · ')}</small>
          </p>
          <TimingMeter ctl={ctl} kind="reaction" />
          <div>
            {(['dodge', 'parry'] as const).map(kind => (
              <button
                key={kind}
                type="button"
                className={`tx-rbtn ${reaction.kinds.includes(kind) ? '' : 'off'}`}
                onClick={() => ctl.pressReaction(kind)}
                data-testid={`tx-prompt-${kind}`}
              >
                <kbd>{kind === 'dodge' ? 'SPACE' : 'F'}</kbd>
                <b>{kind === 'dodge' ? 'DODGE' : 'PARRY'}</b>
                <small>{reaction.kinds.includes(kind) ? (kind === 'dodge' ? 'perfect = no damage' : 'perfect = ×0.25 + counter') : 'cannot answer this'}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {mode === 'timing' && (
        <div className="tx-react slim" data-testid="tx-timing" aria-live="assertive">
          <p>
            Press <kbd>SPACE</kbd> as the ring closes <small>(optional · perfect = +15%)</small>
          </p>
          <TimingMeter ctl={ctl} kind="attack" />
          <button type="button" className="tx-rbtn" onClick={() => ctl.pressAttack()} data-testid="tx-prompt-attack">
            <b>STRIKE</b>
          </button>
        </div>
      )}
      <Overlays ctl={ctl} />
      {mode === 'presenting' && ctl.skippable && !ctl.skipping && (
        <button type="button" className="tx-skip" onClick={() => ctl.requestSkip()} data-testid="tx-skip">
          <i aria-hidden="true">▸▸</i>Skip <kbd>Tab</kbd>
        </button>
      )}
      {mode === 'over' && ctl.result && (
        <div className="tx-results" data-testid="tx-results" role="dialog" aria-label="Battle results">
          <section className={`${ctl.result.outcome} ${contract && reward ? 'paid' : ''}`}>
            <img className="crest" src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" draggable={false} />
            <h2>{ctl.result.outcome === 'won' ? 'VICTORY' : 'DEFEAT'}</h2>
            <p>{title ?? enc.name}</p>
            <dl>
              <div>
                <dt>Turns</dt>
                <dd>{ctl.result.turns}</dd>
              </div>
              <div>
                <dt>Damage dealt</dt>
                <dd>{Math.round(ctl.result.damageDealt)}</dd>
              </div>
              <div>
                <dt>Damage taken</dt>
                <dd>{Math.round(ctl.result.damageTaken)}</dd>
              </div>
              <div>
                <dt>Perfect strikes</dt>
                <dd>{ctl.result.perfects}</dd>
              </div>
            </dl>
            {contract && reward && <Rewards reward={reward} calm={settings.reduced} joined={joined} />}
            {!(contract && reward) && <small>{note}</small>}
            <div className="tx-actions">
              {endings(ctl.result.outcome).map((x, i) => (
                <button key={x.id} type="button" className={`tx-btn ${i === 0 ? 'primary' : ''}`} onClick={x.run} data-testid={x.id} autoFocus={i === 0}>
                  {x.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {paused && (
        <div className="tx-results pause" data-testid="tx-pausemenu" role="dialog" aria-label="Paused">
          <section>
            <ModalX
              onClose={() => {
                setPausedState(false);
                ctl.setPaused(false);
              }}
              label="Resume"
              testId="tx-pause-close"
            />
            <p className="kick">
              {title ?? enc.name} · Round {Math.max(1, s.stats.rounds ?? 1)}
            </p>
            <h2>PAUSED</h2>
            <div className="tx-set">
              <Select
                label="Timing prompts"
                value={settings.timing}
                onChange={timing => onSettings({ ...settings, timing })}
                testId="tx-set-timing"
                choices={TIMINGS}
              />
              <Select label="Battle pace" value={paceOf(settings)} onChange={pc => onSettings(withPace(settings, pc))} testId="tx-set-pace" choices={PACES} />
              <Toggle
                on={settings.reduced}
                onChange={reduced => onSettings({ ...settings, reduced })}
                label="Reduced effects"
                note="Fewer flashes, shakes and zooms"
                testId="tx-set-reduced"
              />
            </div>
            <div className="tx-actions col">
              {['RESUME', ...leaveLabels].map((l, i) => (
                <button
                  key={l}
                  type="button"
                  className={`tx-btn ${pausePick === i ? 'focus' : ''} ${i === 0 ? 'primary' : ''}`}
                  onClick={() =>
                    [
                      () => {
                        setPausedState(false);
                        ctl.setPaused(false);
                      },
                      onSuspend,
                      onLeave,
                    ][i]()
                  }
                  onMouseEnter={() => setPausePick(i)}
                  data-testid={['tx-resume', 'tx-tomenu', 'tx-leave'][i]}
                >
                  {l}
                </button>
              ))}
            </div>
            <small>
              Saving keeps your place so you can resume.{' '}
              {contract ? 'Retreating gives up the battle: no reward, and supplies used stay used.' : 'Ending practice discards the battle.'}
            </small>
          </section>
        </div>
      )}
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
