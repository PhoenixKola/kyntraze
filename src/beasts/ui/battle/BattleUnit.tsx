import { BOSS } from '../../content/bosses';
import { MOVE } from '../../content/moves';
import { motionOf } from '../../content/motion';
import { SPECIES_BY_ID } from '../../content/species';
import type { Slot } from '../../core/battle';
import type { Options } from '../../core/progress';
import { firstToAct, type Intent, type IntentKind } from '../../core/read';
import { BEATS } from '../../core/stats';
import { Num } from '../../../ui/Num';
import { RigCreature } from '../../rig/RigCreature';
import type { UnitDisp } from '../battleDisplay';
import { FX_COLOR } from '../battleFx';
import { AFF_COLOR, AFF_NAME, AffIcon, Bar, CreatureImg, Glints, Icon, RareMark, STATUS_LABEL, creatureUrl, type IconId } from '../kit';
import { useCreatureUrl } from '../rare';
import { stageAction } from '../stageAction';
import { BeatRing } from './BeatRing';
import type { Beat } from './useBeat';
import { unitKey, type BattleStage } from './useBattleStage';
import type { Commands } from './useCommands';

const INTENT: Record<IntentKind, { icon: IconId; say: string }> = {
  strike: { icon: 'swords', say: 'Attacks' },
  heavy: { icon: 'bang', say: 'Heavy attack' },
  spread: { icon: 'swords', say: 'Attacks both' },
  gather: { icon: 'star', say: 'Gathers power' },
  hex: { icon: 'sigil', say: 'Weakens' },
  care: { icon: 'heart', say: 'Recovers' },
  brace: { icon: 'shield', say: 'Braces' },
  cover: { icon: 'shield', say: 'Protects' },
  switch: { icon: 'swap', say: 'Switches' },
  item: { icon: 'potion', say: 'Uses an item' },
  joint: { icon: 'duel', say: 'Joint attack' },
  stunned: { icon: 'ask', say: 'Reeling, cannot act' },
  veiled: { icon: 'ask', say: 'Hidden' },
};
const range = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);

/** What a foe is about to do: its technique, at whom, and what it would cost. */
function IntentTag({ it, stage }: { it: Intent; stage: BattleStage }) {
  const mv = it.move ? MOVE[it.move] : null,
    k = INTENT[it.kind],
    side = stage.st.sides[0],
    both = it.to.length > 1;
  const at = it.to.map(t => side.fighters[side.active[t]]);
  const say = `${k.say}${mv ? `: ${mv.name}` : ''}${both ? ', at both of yours' : at[0] ? `, at ${at[0].nick}` : ''}${it.max ? `, ${range(it.min!, it.max)} damage` : ''}${it.next ? ', lands next turn' : ''}`;
  return (
    <li
      className={`bs-int k-${it.kind} ${it.ko && !it.next ? 'ko' : ''}`}
      style={{ ['--aff' as string]: FX_COLOR(it.aff ?? 'neutral') }}
      title={say}
    >
      <span className="bs-int-i">{it.aff && it.aff !== 'neutral' ? <AffIcon a={it.aff} size={17} /> : <Icon n={k.icon} size={17} />}</span>
      <b>{mv?.name ?? k.say}</b>
      {it.max !== undefined && it.max > 0 && (
        <em>
          {range(it.min!, it.max)}
          {it.next && <small>next turn</small>}
        </em>
      )}
      {at.length > 0 && side.active.length > 1 && (
        <span className="bs-int-to">
          {at.map(f => (
            <CreatureImg key={f.uid} id={f.species} rare={f.rare} />
          ))}
        </span>
      )}
    </li>
  );
}
/** Stance: one mark for each blow it still takes to break it. */
function Stance({ u }: { u: UnitDisp }) {
  return (
    <span
      className={`bs-stance ${u.broken ? 'broken' : ''}`}
      role="img"
      aria-label={u.broken ? 'Stance broken' : `Stance ${u.poise} of ${u.poiseMax}`}
      title={
        u.broken
          ? 'Stance broken: takes 30% more damage and misses a turn.'
          : `Stance: ${u.poise} of ${u.poiseMax}. Techniques break it, super effective ones twice as fast. A broken creature loses a turn.`
      }
    >
      {u.broken ? <b>Broken</b> : Array.from({ length: u.poiseMax }, (_, n) => <i key={n} className={n < u.poise ? 'on' : ''} />)}
    </span>
  );
}
export function BattleUnit({
  side,
  place,
  stage,
  commands,
  options,
  beat,
  lead,
  pairs,
}: {
  side: 0 | 1;
  place: Slot;
  stage: BattleStage;
  commands: Commands;
  options: Options;
  beat: Beat | null;
  lead: number;
  pairs: boolean;
}) {
  const { st, disp, anim, lastBeat, stageRef, bound, pops, stillMotion, setMark, setCare, aim } = stage,
    { ready, hint, slot, foes, aimSlot, plans, forPartner, given, partner, joint } = commands;
  const i = disp.active[side][place],
    f = st.sides[side].fighters[i],
    u = disp.u[side][i],
    sp = SPECIES_BY_ID[f.species],
    url = useCreatureUrl(f.species, f.rare) ?? creatureUrl(f.species),
    key = unitKey(side, i),
    act = stageAction(anim, side, u.fainted, i),
    boss = f.boss ? BOSS[f.boss.id] : null;
  const chooses = side === 0 && ready && place === slot && !u.fainted,
    done = side === 0 && ready && place < slot && !u.fainted,
    marked = side === 1 && ready && foes.length > 1 && place === aimSlot && !u.fainted,
    receives = side === 0 && ready && partner >= 0 && (forPartner ? place !== slot : place === slot) && !!hint?.care;
  const spread = hint?.fc.move.spread,
    hits = side === 1 && ready && hint?.use.ok && hint.fc.max > 0 && (spread || foes.length < 2 || place === aimSlot);
  const mine = plans.filter(p => p.from === place),
    incoming = side === 0 && ready ? plans.filter(p => p.to.includes(place) && p.max && !p.next) : [],
    worst = incoming.reduce((n, p) => n + p.max!, 0),
    least = incoming.reduce((n, p) => n + p.min!, 0),
    first = ready && options.battleHints && !pairs ? firstToAct(st, aim, slot, aimSlot) : null;
  const left = Math.max(0, u.hp),
    pc = (n: number) => `${(Math.max(0, n) / f.max.hp) * 100}%`,
    shield = u.ward && f.wardAmt > 0;
  const id = `${side ? 'foe' : 'me'}${place ? `-${place}` : ''}`,
    pick = () => {
      if (side === 1) {
        if (ready && foes.includes(place)) setMark(place);
      } else if (ready && partner >= 0 && !u.fainted) setCare(place === slot ? null : place);
    },
    choosable = ready && !u.fainted && (side === 1 ? foes.length > 1 : partner >= 0);
  const match =
    side === 1 && options.battleHints && ready
      ? BEATS[SPECIES_BY_ID[commands.me.species].aff] === u.aff
        ? 'weak'
        : BEATS[u.aff] === SPECIES_BY_ID[commands.me.species].aff
          ? 'strong'
          : ''
      : '';
  return (
    <div
      className={`bs-unit ${side ? 'foe' : 'me'} p${place} ${u.fainted ? 'gone' : ''} ${chooses ? 'now' : ''} ${done ? 'done' : ''} ${marked ? 'marked' : ''} ${receives ? 'cared' : ''} ${boss ? 'boss' : ''}`}
    >
      <div
        className="bs-stage"
        style={{ ['--bind' as string]: FX_COLOR(sp.aff), ['--aff' as string]: AFF_COLOR[u.aff] }}
        data-bind={side === 1 && bound?.i === i ? bound.is : undefined}
        data-motion={motionOf(f.species, sp.family)}
        data-action={act}
        data-broken={u.broken || undefined}
        data-charging={u.charging ? '' : undefined}
        data-cover={u.cover || undefined}
        data-testid={`stage-${id}`}
        ref={e => {
          stageRef.current[key] = e;
        }}
      >
        <div className="bs-shadow" />
        {(chooses || marked) && <span className="bs-mark" aria-hidden="true" />}
        {f.rare && <Glints />}
        <RigCreature
          key={`${f.species}:${lastBeat.current[key] ?? 0}`}
          id={f.species}
          url={url}
          alt={sp.name}
          facing={side ? 'left' : 'right'}
          className={`bs-creature bs-fighter ${side ? 'foe' : 'me'}`}
          style={{ ['--sc' as string]: sp.scale }}
          action={act}
          motion={motionOf(f.species, sp.family)}
          still={stillMotion}
        />
        {choosable && (
          <button
            type="button"
            className="bs-aimable"
            onClick={pick}
            aria-pressed={side === 1 ? marked : undefined}
            aria-label={side === 1 ? `Aim at ${f.nick}` : place === slot ? `Care for ${f.nick} itself` : `Care for ${f.nick}`}
            data-testid={`aim-${id}`}
          />
        )}
        {beat && beat.ev.side === side && beat.ev.i === i && <BeatRing beat={beat} lead={lead} />}
        {pops
          .filter(p => p.side === side && p.i === i)
          .map((p, n, all) => (
            <span key={p.id} className={`bs-pop ${p.kind}`} style={{ ['--n' as string]: all.length - 1 - n }}>
              {p.text}
            </span>
          ))}
      </div>
      <div
        className={`bs-plate ${side ? 'foe' : 'me'} ${left > 0 && left <= f.max.hp * 0.2 ? 'low' : ''} ${u.broken ? 'broken' : ''}`}
        style={{ ['--aff' as string]: AFF_COLOR[u.aff] }}
        data-testid={`${side ? 'foe' : 'me'}-plate${place ? `-${place}` : ''}`}
      >
        <span
          className={`bs-plate-gem ${match}`}
          title={match === 'weak' ? `${AFF_NAME[u.aff]}: weak to ${commands.me.nick}` : AFF_NAME[u.aff]}
        >
          <AffIcon a={u.aff} size={24} />
        </span>
        <div className="bs-plate-top">
          <b>{f.nick}</b>
          {f.rare && <RareMark />}
          <span className="lv">Lv {f.level}</span>
          <span className="hp">
            <Num value={left} />/{f.max.hp}
          </span>
        </div>
        <Bar value={u.hp} max={f.max.hp} kind="hp" label={side ? 'Opponent health' : 'Your health'}>
          {hits && hint && !spread && (
            <s
              className={hint.fc.min >= left ? 'ko' : ''}
              style={{ left: pc(left - hint.fc.max), width: pc(Math.min(left, hint.fc.max)) }}
            />
          )}
          {worst > 0 && (
            <s className={`in ${least >= left ? 'ko' : ''}`} style={{ left: pc(left - worst), width: pc(Math.min(left, worst)) }} />
          )}
        </Bar>
        {side === 0 && (
          <div className="bs-energy">
            <AffIcon a="storm" size={13} title="Energy" />
            <Bar value={u.energy} max={100} kind="energy" label="Energy">
              {chooses && hint?.use.ok && hint.fc.cost > 0 && (
                <s style={{ left: `${u.energy - hint.fc.cost}%`, width: `${hint.fc.cost}%` }} />
              )}
            </Bar>
            <b>{u.energy}</b>
          </div>
        )}
        <div className="bs-plate-foot">
          <Stance u={u} />
          {boss && boss.phases.length > 0 && (
            <span
              className="bs-phases"
              role="img"
              aria-label={`Phase ${u.phase + 1} of ${boss.phases.length}`}
              title={boss.phases[u.phase].name}
            >
              {boss.phases.map((p, n) => (
                <i key={p.name} className={n === u.phase ? 'on' : n < u.phase ? 'past' : ''} />
              ))}
            </span>
          )}
          {(first === 'you' && side === 0) || (first === 'them' && side === 1) ? (
            <span className="bs-first" data-testid={side ? 'foe-first' : 'me-first'}>
              Acts first
            </span>
          ) : first === 'even' && side === 0 ? (
            <span className="bs-first" data-testid="me-first">
              Same speed
            </span>
          ) : null}
          <span className="bs-sts">
            {u.cover && <i title="Takes attacks meant for its partner">🛡 Covering</i>}
            {u.st.map(s => (
              <i key={s} title={`${STATUS_LABEL[s].name}: ${STATUS_LABEL[s].text}`}>
                {STATUS_LABEL[s].glyph} {STATUS_LABEL[s].name}
              </i>
            ))}
            {shield && <i title={`Absorbs ${f.wardAmt} damage`}>🛡 Ward {f.wardAmt}</i>}
          </span>
        </div>
        {side === 1 && ready && mine.length > 0 && !u.fainted && (
          <ul className="bs-intents" aria-label={`${f.nick} is about to`} data-testid={`intent-${place}`}>
            {mine.map((it, n) => (
              <IntentTag key={n} it={it} stage={stage} />
            ))}
          </ul>
        )}
        {done && given[place] && <span className="bs-given">Ready</span>}
        {incoming.length > 0 && (
          <span className={`bs-incoming ${least >= left + f.wardAmt ? 'ko' : ''}`} data-testid={`incoming-${place}`}>
            Takes {range(least, worst)}
          </span>
        )}
      </div>
      {joint && chooses && <span className="bs-resonant" aria-hidden="true" />}
    </div>
  );
}
