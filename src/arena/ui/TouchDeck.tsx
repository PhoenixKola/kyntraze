import type { CSSProperties } from 'react';
import { TouchButton, TouchStick, type HoldHandlers } from '../../ui/TouchControls';
import { HEROES } from '../content/kits';
import { HELD, PRESS } from '../core/types';
import { TUNE } from '../content/kits';
import type { PV } from '../presentation/snapshot';
import { arenaTouch as pad } from '../presentation/touch';
import { Ic } from './icons';
import { abilityIcon, moveIcon } from './kit';
import { FormRing } from './MatchHud';

const css = (v: Record<string, string | number>) => v as CSSProperties;
const tap = (bit: number): HoldHandlers => ({ down: () => pad.tap(bit), up: () => undefined });
/** a button whose job can change under the thumb keeps the job it was pressed for */
const hold = (bit: number, press = 0): HoldHandlers => ({
  down: () => {
    pad.hold(bit, true);
    pad.tap(press);
  },
  up: () => pad.hold(bit, false),
});
const PULL = hold(HELD.MAGNET),
  DASH = hold(HELD.FLY, PRESS.DASH);

/** The match on a phone: a stick on the left, the strike and everything around it on the right, the awakening in the middle. */
export function TouchDeck({
  p,
  tc,
  call,
  lift,
  magnet,
}: {
  p: PV;
  tc: string;
  call: string | null;
  lift: 'feet' | 'air' | null;
  magnet: 'shot' | 'pull' | null;
}) {
  const h = HEROES[p.hero],
    down = p.ko > 0,
    sky = p.air > 0 && p.alt > 0.5,
    wait = Math.min(1, p.slideCd / TUNE.slideCd),
    slideOk = !down && (sky || (wait <= 0 && p.energy >= TUNE.slideCost)),
    dashOk = !down && (p.air > 0 || p.energy >= TUNE.dashCost);
  return (
    <div className="art-deck" style={css({ '--tc': tc, '--hc': h.accent })} data-testid="ar-touch">
      <TouchStick onMove={(x, y, push) => pad.stick(x, y, push)} rim="Push further to boost" />
      <div className="art-mid">
        <TouchButton className="art-form" label="Awaken" {...tap(PRESS.FORM)} data={{ 'data-testid': 'art-form' }}>
          <FormRing p={p} />
        </TouchButton>
        <div className="art-fuel">
          <div
            className="arh-boost"
            data-low={p.energy < 20 ? 1 : 0}
            data-on={p.boosting ? 1 : 0}
            data-sonic={p.sonic > 0 ? 1 : 0}
            role="img"
            aria-label={`Boost ${Math.round(p.energy)}`}
          >
            <i style={{ transform: `scaleX(${Math.min(1, p.energy / TUNE.energyMax)})` }} />
            <u />
            <u />
            <u />
          </div>
          {call && (
            <TouchButton className="art-call" label={`Call: ${call}`} {...tap(PRESS.PING)} data={{ 'data-wait': p.pingAge > 0 ? 1 : 0 }}>
              <Ic n="call" size={15} />
              {call}
            </TouchButton>
          )}
        </div>
      </div>
      <div className="art-hand">
        <TouchButton
          className="art-b art-strike"
          label="Strike. Hold to charge, slide to aim"
          down={() => pad.strike(true)}
          aim={a => pad.aim(a)}
          up={a => pad.strike(false, a)}
          data={{ 'data-testid': 'art-strike', 'data-ready': down ? 0 : 1 }}
        >
          <Ic n="strike" size={34} />
          <small>Strike</small>
        </TouchButton>
        <TouchButton className="art-b art-pass" label="Pass" {...tap(PRESS.PASS)}>
          <Ic n="pass" size={27} />
          <small>Pass</small>
        </TouchButton>
        <TouchButton
          className="art-b art-dash arh-mv"
          label="Dash. Hold to fly"
          {...DASH}
          style={css({ '--f': p.alt })}
          data={{ 'data-on': p.air > 0 ? 1 : 0, 'data-ready': dashOk ? 1 : 0 }}
        >
          <i />
          <img src={moveIcon('fly')} alt="" />
          <small>{p.air > 0 ? 'Flying' : 'Dash'}</small>
        </TouchButton>
        <TouchButton
          className="art-b art-slide arh-mv"
          label={sky ? 'Dive' : 'Slide'}
          {...tap(PRESS.SLIDE)}
          style={css({ '--f': sky ? 0 : 1 - wait })}
          data={{ 'data-on': p.slideT > 0 || p.air === 4 ? 1 : 0, 'data-ready': slideOk ? 1 : 0 }}
        >
          <i />
          <img key={sky ? 'dive' : 'slide'} src={moveIcon(sky ? 'dive' : 'slide')} alt="" />
          <small>{sky ? 'Dive' : 'Slide'}</small>
        </TouchButton>
        {h.abilities.map((a, i) => {
          const cd = i === 2 ? p.sigCd : p.abCd[i],
            short = cd <= 0 && p.energy < a.cost;
          return (
            <TouchButton
              key={a.id}
              className={`art-b arh-ab art-a${i}`}
              label={a.name}
              {...tap([PRESS.A, PRESS.B, PRESS.SIG][i])}
              style={css({ '--f': Math.min(1, cd / a.cd) })}
              data={{ 'data-slot': i, 'data-ready': cd <= 0 && !short ? 1 : 0, 'data-testid': `art-ab${i}` }}
            >
              <img src={abilityIcon(p.hero, i, a)} alt="" />
              {cd > 0 && (
                <>
                  <i className="arh-sweep" />
                  <em>{cd < 1 ? cd.toFixed(1) : Math.ceil(cd)}</em>
                </>
              )}
              {short && (
                <em className="arh-cost">
                  <Ic n="bolt" size={11} />
                  {a.cost}
                </em>
              )}
            </TouchButton>
          );
        })}
        <TouchButton
          className="art-b art-magnet"
          label={lift ? 'Lift the core' : magnet === 'shot' ? 'Block the shot' : 'Pull the core'}
          down={() => (lift ? pad.tap(PRESS.FLICK) : PULL.down())}
          up={PULL.up}
          data={{ 'data-hot': lift || magnet ? 1 : 0, 'data-testid': 'art-magnet' }}
        >
          <Ic n={lift ? 'lift' : 'magnet'} size={24} />
          <small>{lift ? 'Lift' : magnet === 'shot' ? 'Block' : 'Pull'}</small>
        </TouchButton>
      </div>
    </div>
  );
}
