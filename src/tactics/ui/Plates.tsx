/** Who is fighting, without boxes: the acting hero in full, everyone else as a face and a health bar, and the order of turns. */
import type { CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { Meter } from '../../ui/Meter';
import { Num } from '../../ui/Num';
import { FORMS, formIdOf } from '../../presentation/forms/forms';
import { ABILITIES, ENEMIES, HEROES, STATUSES, ULTIMATES, familiarName } from '../content';
import { RULES } from '../core/rules';
import type { BattleController } from '../presentation/BattleController';
import { portraitUrl } from '../presentation/views';

export const ico = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
export const cmdArt = (n: string) => `${ASSET_BASE}art/tactics/cmd/${n}.webp`;
const PIPS = 10;

function HeroPlate({ ctl, id, full, spend, aimed }: { ctl: BattleController; id: string; full: boolean; spend: number; aimed: boolean }) {
  const h = ctl.state.actors.find(a => a.id === id)!,
    d = ctl.display.actors[id],
    def = HEROES[h.defId],
    least = Math.min(...def.forms.slice(1).map(f => f.entry)),
    fid = formIdOf(h.defId, d.form);
  const ready = d.form === 0 && d.drive >= least,
    merged = d.odLeft > 0,
    od = d.form > 0 && !(d.arts && d.ult >= RULES.ult.max && d.od < RULES.odMax);
  const power = od ? (merged ? d.odLeft / RULES.od.actions : d.od / RULES.odMax) : d.arts ? d.ult / RULES.ult.max : -1,
    charged = power >= 1 || merged;
  const powerName = merged
    ? `Merged with ${familiarName(h.defId)}: ${d.odLeft} actions left`
    : od
      ? `Overdrive ${Math.floor(d.od)} of ${RULES.odMax}`
      : `Ultimate ${Math.floor(d.ult)} of ${RULES.ult.max}`;
  const each = RULES.energyMax / PIPS,
    low = d.hp / d.maxHp < 0.3;
  return (
    <div
      className={`tb-plate ${full ? 'full' : 'side'} ${d.ko ? 'ko' : ''} ${low && !d.ko ? 'low' : ''} ${aimed ? 'aimed' : ''} ${fid ? 'formed' : ''}`}
      data-testid={`tx-party-${id}`}
      style={{ '--c': fid ? FORMS[fid].main : '#f0b850' } as CSSProperties}
    >
      <span
        className={`tb-ring ${ready ? 'ready' : ''}`}
        style={{ '--v': d.drive / RULES.driveMax, '--need': `${(least / RULES.driveMax) * 360}deg` } as CSSProperties}
        role="progressbar"
        aria-label="Drive"
        aria-valuemin={0}
        aria-valuemax={RULES.driveMax}
        aria-valuenow={Math.round(d.drive)}
        title={
          ready
            ? 'Drive: ready to transform'
            : d.form
              ? `Drive ${Math.round(d.drive)}: the form lasts while it burns`
              : `Drive ${Math.round(d.drive)} of ${least} to transform`
        }
      >
        <span className="tx-face" style={{ backgroundImage: `url(${portraitUrl(h.defId, d.form)})` }} />
        {d.form === 0 && <u />}
        {d.form > 0 && <em title="Turns left in this form">{Math.max(0, h.formLeft)}</em>}
      </span>
      <div className="tb-body">
        <header>
          <b>{h.name}</b>
          {full && <i>{d.ko ? 'Down' : d.form ? def.forms[d.form].name : ready ? 'Form ready' : ''}</i>}
          {!full && d.ko && <i>Down</i>}
          <span className="tb-marks">
            {d.guard && (
              <span title="Guard: 45% less damage from the next attack">
                <img src={cmdArt('guard')} alt="Guard" />
              </span>
            )}
            {d.statuses.map(s => {
              const st = STATUSES[s.id];
              return (
                <span key={s.id} className={st.kind} title={`${st.name}: ${st.text}`}>
                  <img src={ico(st.icon)} alt={st.name} />
                  <u>{st.kind === 'mark' ? s.stacks : s.turns}</u>
                </span>
              );
            })}
          </span>
        </header>
        <div className="tb-hprow">
          <Meter value={d.hp} max={d.maxHp} label="HP" className="tb-hp" />
          <strong>
            <Num value={Math.max(0, Math.round(d.hp))} />
          </strong>
        </div>
        {full && (
          <div
            className="tb-pips"
            role="progressbar"
            aria-label="Energy"
            aria-valuemin={0}
            aria-valuemax={RULES.energyMax}
            aria-valuenow={Math.round(d.energy)}
            title={`Energy ${Math.round(d.energy)} of ${RULES.energyMax}`}
          >
            {Array.from({ length: PIPS }, (_, i) => {
              const v = Math.max(0, Math.min(1, (d.energy - i * each) / each)),
                after = Math.max(0, Math.min(1, (d.energy - spend - i * each) / each));
              return (
                <i key={i} style={{ '--v': v } as CSSProperties} className={spend > 0 && spend <= d.energy && after < v ? 'spend' : ''} />
              );
            })}
            <small>{Math.round(d.energy)}</small>
          </div>
        )}
      </div>
      {power >= 0 && (
        <span
          className={`tb-gem ${od ? 'od' : 'ult'} ${charged ? 'ready' : ''}`}
          style={{ '--v': Math.min(1, power) } as CSSProperties}
          data-testid={`tx-gauge-${id}`}
          title={powerName}
          role="img"
          aria-label={powerName}
        >
          <i />
          <img src={od ? cmdArt('overdrive') : ico(ABILITIES[ULTIMATES[h.defId]].icon)} alt="" draggable={false} />
        </span>
      )}
    </div>
  );
}

export function Party({ ctl, spend, aimed }: { ctl: BattleController; spend: number; aimed: readonly string[] }) {
  const heroes = ctl.state.actors.filter(a => a.side === 'hero'),
    foeActs = ctl.mode === 'reaction',
    act = ctl.display.activeId;
  // one hero is always shown in full: whoever acts, else whoever is being attacked, else the last to act
  const full =
    (foeActs && ctl.prompt?.targets.find(id => heroes.some(h => h.id === id))) ||
    (heroes.some(h => h.id === act) ? act : null) ||
    heroes.reduce((a, b) => ((ctl.spots[b.id]?.x ?? 0) > (ctl.spots[a.id]?.x ?? 0) ? b : a)).id;
  const link = ctl.display.link,
    ready = link >= RULES.link.max;
  return (
    <div className="tb-party" data-testid="tx-party">
      {heroes.map(h => (
        <HeroPlate key={h.id} ctl={ctl} id={h.id} full={h.id === full} spend={h.id === act ? spend : 0} aimed={aimed.includes(h.id)} />
      ))}
      {heroes.length > 1 && (
        <span
          className={`tb-gem link ${ready ? 'ready' : ''}`}
          style={{ '--v': Math.min(1, link / RULES.link.max) } as CSSProperties}
          data-testid="tx-link"
          title={
            ready
              ? 'Link ready: strike together'
              : `Link ${Math.floor(link)} of ${RULES.link.max}: grows when different heroes strike in turn and when weaknesses are hit`
          }
          role="img"
          aria-label={`Link ${Math.floor(link)} of ${RULES.link.max}`}
        >
          <i />
          <img src={cmdArt('link')} alt="" draggable={false} />
        </span>
      )}
    </div>
  );
}

export function Turns({ ctl }: { ctl: BattleController }) {
  return (
    <ol className="tb-turns" aria-label="Turn order" data-testid="tx-queue">
      {ctl.display.queue.slice(0, RULES.queueLen).map((q, i) => {
        const a = ctl.state.actors.find(x => x.id === q.actor)!,
          foe = a.side === 'enemy',
          src = foe
            ? `${ASSET_BASE}art/tactics/chip/${ENEMIES[a.defId].art}.webp`
            : portraitUrl(a.defId, ctl.display.actors[a.id]?.form ?? 0);
        return (
          <li
            key={`${q.actor}-${i}`}
            className={`${foe ? 'foe' : 'hero'} ${i === 0 ? 'now' : ''} ${ctl.mode === 'command' && ctl.hoverTargets.includes(a.id) ? 'hit' : ''}`}
            title={a.name}
          >
            <span className="tx-face" style={{ backgroundImage: `url(${src})` }} data-id={a.id} />
          </li>
        );
      })}
    </ol>
  );
}
