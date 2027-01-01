import { BossBar } from './BossBar';
import { AbilityBar } from './AbilityBar';
import { TouchKeys, formAccent, pct, runnerArt, BEAST, icon, TransBadge } from './HudParts';
import { mmss } from '../../core/format';
import { BURN_AT, FORMS, formIdOf } from '../../presentation/forms/forms';
import { activeRegistry } from '../../characters/resolve';
import { ultIcon } from '../../b22/artIcons';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TouchInput } from '../../bridge/GameBridge';
import { TouchButton } from '../../ui/TouchControls';
import type { UiSnapshot, RunTrack } from '../../bridge/UiSnapshot';
import { roundedTime } from '../../core/Math';
import { RULES } from '../../core/Rules';
import { TechRow } from './TechRow';
import { Minimap } from './Minimap';
import { LivingHud } from './LivingHud';
import { OdysseyHud } from './OdysseyUi';
import { FormSelector } from './FormSelector';
import { prefetchGallery } from './formGallery';
import { ASSET_BASE } from '../assetBase';
import { CONTRACT_BY_ID } from '../../content/meta';
import { HERO_KIT } from '../../content/heroKits';

interface Props {
  s: UiSnapshot;
  pad: boolean;
  onPause: () => void;
  reduced?: boolean;
  onForm?: (f: number, confirm: boolean) => void;
  onKey?: (code: string) => void;
  /** set while the abilities are thumb buttons */ touch?: TouchInput;
}

function RunTrackBar({ r }: { r: RunTrack }) {
  return (
    <div className="run-track" data-testid="run-track" aria-hidden="true">
      <i style={{ width: pct(r.fill * 100) }} />
      {r.marks.map((m, i) => (
        <u key={i} className={`${i === r.marks.length - 1 ? 'end' : ''} ${m.state}`} style={{ left: pct(m.at * 100) }} />
      ))}
    </div>
  );
}

/** Brief red screen-edge flash on a REAL hp loss (not on i-frames, regen, revive or a full-tank refill). Keyed so each new hit restarts it; Reduced Effects gets a short static edge instead of the pulse. */
function useHitVignette(s: UiSnapshot) {
  const prev = useRef(s.hp),
    [hit, setHit] = useState({ n: 0, k: 0 });
  useEffect(() => {
    const loss = prev.current - s.hp;
    prev.current = s.hp;
    if (loss > 0.5 && s.phase !== 'victory') setHit(h => ({ n: h.n + 1, k: Math.min(1, 0.4 + (loss / Math.max(1, s.maxHp)) * 2.2) }));
  }, [s.hp, s.maxHp, s.phase]);
  return hit;
}

export function Hud({ s, pad, onPause, reduced, onForm, onKey, touch }: Props) {
  const hit = useHitVignette(s);
  useEffect(() => {
    prefetchGallery(s.hero, ASSET_BASE);
  }, [s.hero]);
  const hpFrac = s.hp / s.maxHp,
    low = hpFrac <= 0.3;
  const hk = s.hero !== 'kai' ? HERO_KIT[s.hero] : null,
    U = s.hero; // U = whose UI art to show
  const canForm = hk ? s.heroReady : !s.form && s.drive >= RULES.formCharge && s.formCooldown <= 0;
  const f2 = s.form === 2,
    f3 = s.form === 3,
    comet = s.cometReady && !s.cinema,
    apex = s.apexReady && !s.cinema,
    fullName = hk
      ? s.form
        ? (s.form === 2 && hk.form2 ? hk.form2 : hk.form).toUpperCase()
        : s.heroReady
          ? `${hk.formShort} READY`
          : s.heroFormUnlocked
            ? 'DRIVE'
            : 'DRIVE · SEALED'
      : f3
        ? 'STILLFIRE APEX'
        : f2
          ? 'COMETHEART'
          : apex
            ? 'STILLFIRE READY'
            : s.form
              ? 'FLAREBOUND'
              : comet
                ? 'COMETHEART READY'
                : canForm
                  ? 'FORM READY'
                  : 'DRIVE';
  return (
    <div className={`hud ${reduced ? 'fx-off' : ''}`} data-testid="hud">
      {hit.n > 0 && (
        <div
          key={hit.n}
          className={`hit-vignette ${reduced ? 'calm' : ''}`}
          data-testid="hit-vignette"
          style={{ '--k': hit.k } as CSSProperties}
          aria-hidden="true"
        />
      )}
      {s.sinceRevive < 1 && <div className="revive-flash" aria-hidden="true" />}
      {s.form > 0 && s.phase === 'running' && (
        <div
          key={`${s.hero}${s.form}`}
          className={`form-edge t${FORMS[formIdOf(s.hero, s.form)!]?.tier ?? 1} ${s.drive < BURN_AT ? 'burn' : ''}`}
          data-testid="form-edge"
          style={{ '--hf': formAccent(s.hero, s.form) } as CSSProperties}
          aria-hidden="true"
        >
          <i />
          <i />
        </div>
      )}
      <div
        className={`hud-panel hud-health ${s.partner ? '' : 'solo'} ${s.form > 0 && s.drive < BURN_AT ? 'burn' : ''}`}
        data-hero={s.hero}
        data-form={`${s.hero}${s.form}`}
        style={{ '--hf': formAccent(s.hero, s.form) } as CSSProperties}
      >
        <div className={`portrait ${s.form ? 'is-form' : ''} ${f2 ? 'is-form2' : ''} ${f3 ? 'is-form3' : ''}`}>
          {s.form > 0 && <i key={s.form} className="form-frame" aria-hidden="true" />}
          <img src={`${ASSET_BASE}${runnerArt(U, s.form).portrait}`} alt="" draggable={false} />
          <img className="crest" src={`${ASSET_BASE}${runnerArt(U, s.form).crest}`} alt="" draggable={false} />
          {!s.partner && s.odT > 0 && BEAST[`${s.hero}${s.form}`] && (
            <i
              className="od-sigil"
              aria-hidden="true"
              style={{ backgroundImage: `url(${ASSET_BASE}ui/hud/beast_${BEAST[`${s.hero}${s.form}`]}.webp)` }}
            />
          )}
          {s.revives > 0 && (
            <span
              role="img"
              className="revive-badge"
              style={{ '--ico': icon('heart') } as CSSProperties}
              title="Second Wind ready"
              aria-label="Second Wind ready"
            />
          )}
        </div>
        <div className="vitals">
          <div
            className={`bar-hp ${low ? 'low' : ''}`}
            role="progressbar"
            aria-label="Health"
            aria-valuenow={Math.ceil(s.hp)}
            aria-valuemax={Math.ceil(s.maxHp)}
          >
            <i className="trail" style={{ width: pct(hpFrac * 100) }} />
            <i className="fill" style={{ width: pct(hpFrac * 100) }} />
            <span className="hp-num">
              <span className="hp-ico" style={{ '--ico': icon('heart') } as CSSProperties} />
              {Math.ceil(s.hp)}
              <em>/{Math.ceil(s.maxHp)}</em>
            </span>
          </div>
          <div
            className={`bar-xp ${s.xp / s.nextXp > 0.85 ? 'near' : ''}`}
            role="progressbar"
            aria-label="Experience"
            aria-valuenow={Math.floor(s.xp)}
            aria-valuemax={s.nextXp}
          >
            <i style={{ width: pct((s.xp / s.nextXp) * 100) }} />
            <span>
              <b>LV {s.level}</b>
              <em>
                {Math.floor(s.xp)}/{s.nextXp}
              </em>
            </span>
          </div>
          <div
            className={`bar-form ${s.form ? 'on' : canForm ? 'ready' : ''} ${f2 ? 'form2' : ''} ${f3 ? 'form3' : ''} ${comet ? 'comet-ready' : ''} ${apex ? 'apex-ready' : ''}`}
            role="progressbar"
            aria-label="Transformation drive"
            aria-valuenow={Math.floor(s.drive)}
            aria-valuemax={100}
            title={
              s.apexUnlocked
                ? 'Drive 65%: F = Flarebound. Full Drive: F = Cometheart or Stillfire Apex; F opens the form picker (1-2-3 / A-D, F confirms; F F = last form).'
                : s.cometUnlocked
                  ? 'Drive 65%: F = Flarebound. Full Drive: F = Cometheart (Form II).'
                  : 'Drive 65%: F = Flarebound.'
            }
          >
            <i style={{ width: pct(s.drive) }} />
            {!hk && !s.form && s.drive < RULES.formCharge && <u style={{ left: `${RULES.formCharge}%` }} />}
            {!s.form && (s.cometUnlocked || s.apexUnlocked) && <b className={`cap ${s.drive >= 99.5 ? 'lit' : ''}`} aria-hidden="true" />}
            <span>{fullName}</span>
          </div>
        </div>
      </div>
      {s.partner && (
        <div
          role="group"
          className={`hud-panel hud-partner ${s.partner.down ? 'down' : ''} ${s.partner.out ? 'out' : ''}`}
          data-testid="hud-partner"
          data-hero={s.partner.hero}
          aria-label="Player 2"
          style={{ '--hf': formAccent(s.partner.hero, s.partner.form) } as CSSProperties}
        >
          <header className="pp-head">
            <img className="pp-face" src={`${ASSET_BASE}${runnerArt(s.partner.hero, s.partner.form).portrait}`} alt="" draggable={false} />
            <span className="pp-tag">P2</span>
            <b>{s.partner.hero.toUpperCase()}</b>
            <span className="pp-lv">LV {s.partner.level}</span>
            <span className={`pp-state ${s.partner.out ? 'out' : s.partner.down ? 'down' : s.partner.form ? 'form' : ''}`}>
              {s.partner.out ? 'OUT' : s.partner.down ? `DOWN ${Math.round(s.partner.revive * 100)}%` : s.partner.form ? 'TRANSFORMED' : ''}
            </span>
          </header>
          <div
            className="pp-hp"
            role="progressbar"
            aria-label="Partner health"
            aria-valuenow={Math.ceil(s.partner.hp)}
            aria-valuemax={Math.ceil(s.partner.maxHp)}
          >
            <i style={{ width: pct((s.partner.hp / s.partner.maxHp) * 100) }} />
            <span>
              {Math.ceil(s.partner.hp)} / {Math.ceil(s.partner.maxHp)}
            </span>
          </div>
          <div className="pp-mini">
            <div
              className="pp-xp"
              role="progressbar"
              aria-label="Partner experience"
              aria-valuenow={Math.floor(s.partner.xp)}
              aria-valuemax={s.partner.nextXp}
            >
              <i style={{ width: pct((s.partner.xp / Math.max(1, s.partner.nextXp)) * 100) }} />
              <span>XP</span>
            </div>
            <div
              className={`pp-drive ${s.partner.form ? 'on' : ''}`}
              role="progressbar"
              aria-label="Partner transformation drive"
              aria-valuenow={Math.floor(s.partner.drive)}
              aria-valuemax={100}
            >
              <i style={{ width: pct(s.partner.form ? 100 : s.partner.drive) }} />
              <span>{s.partner.form ? `FORM ${s.partner.form}` : 'DRIVE'}</span>
            </div>
          </div>
          {s.partner.bar && <AbilityBar s={s.partner.bar} pad={pad} prefix="p2-" compact reduced={reduced} />}
          {s.party && (
            <u className={`res-bar ${s.party.resonanceT > 0 ? 'live' : ''}`} title="Resonance: earned by fighting together">
              <i style={{ width: pct(s.party.resonance) }} />
            </u>
          )}
          <TechRow chips={s.tech} />
        </div>
      )}
      {!s.partner && <TechRow chips={s.tech} />}
      <FormSelector
        hero={s.hero}
        open={s.selector.open}
        pick={s.selector.pick}
        choices={s.selector.choices}
        left={s.selector.left}
        drive={s.drive}
        reduced={reduced}
        fallback={f => ({
          name: activeRegistry().forms(s.hero)[f]?.name ?? `Form ${f}`,
          portrait: runnerArt(s.hero, f).portrait,
          accent: formAccent(s.hero, f),
        })}
        pad={pad}
        onHover={f => onForm?.(f, false)}
        onChoose={f => onForm?.(f, true)}
      />
      {s.boss && <BossBar b={s.boss} />}
      {s.lf && <LivingHud lf={s.lf} />}
      {s.ody && <OdysseyHud o={s.ody} />}
      <Minimap map={s.map} boss={!!s.boss} reduced={reduced} />
      <div className="hud-panel hud-clock b30-strip">
        <span className="clock-label">
          <i aria-hidden="true" />
          {s.arenaName}
          <i aria-hidden="true" />
        </span>
        <b>{roundedTime(s.seconds)}</b>
        <div className="clock-row">
          <span role="img" className="clock-kills" aria-label={`${s.kills} defeated`}>
            <i /> {s.kills}
            {s.streak ? (
              <small className="clock-streak" data-testid="hud-streak">
                streak <b key={s.streak.n}>{s.streak.n}</b>
                <u style={{ transform: `scaleX(${s.streak.left.toFixed(2)})` }} />
              </small>
            ) : (
              <small>defeated</small>
            )}
          </span>
          {(s.run.objText || s.run.nextLabel) && (
            <>
              <span className="clock-sep" aria-hidden="true" />
              {s.run.objText ? (
                <em className="clock-next obj" data-testid="hud-objective">
                  {s.run.objText}
                </em>
              ) : (
                <em className={`clock-next ${s.run.nextIn < 30 && s.run.nextIn > 0 ? 'soon' : ''}`}>
                  {s.run.nextIn > 0 ? `${s.run.nextLabel} in ${mmss(s.run.nextIn)}` : s.run.nextLabel}
                </em>
              )}
            </>
          )}
        </div>
        {s.run.track && <RunTrackBar r={s.run.track} />}
        {s.contract && (
          <span className="clock-contract" data-testid="hud-contract">
            CONTRACT · {CONTRACT_BY_ID[s.contract].name}
          </span>
        )}
      </div>
      {s.run.announce && !s.boss && (
        <div className="finale-banner" data-testid="finale-banner" role="alert">
          <b>{s.run.announce.text}</b>
          <span>{s.run.announce.sub}</span>
        </div>
      )}
      {s.phase === 'victory' && !s.victoryShown && (
        <div className="victory-banner" data-testid="victory-banner" role="status">
          <b>THE FRACTURE HOLDS</b>
          <span>{s.run.wonText}</span>
        </div>
      )}
      <button type="button" className="hud-panel hud-pause" onClick={onPause} aria-label="Pause game">
        <span className="pause-bars" />
        <kbd className={pad ? 'pad-key' : ''}>{pad ? 'START' : 'ESC'}</kbd>
      </button>
      {s.asc?.ult && (
        <div
          role="group"
          className={`hud-ult ${s.asc.ult.ready ? 'ready' : ''}`}
          data-testid="hud-ult"
          aria-label={`Ultimate ${s.asc.ult.name}`}
        >
          <img
            className="hud-ult-icon"
            src={`${ASSET_BASE}${ultIcon(s.hero)}`}
            alt=""
            draggable={false}
            onError={e => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <b>{s.asc.ult.name.toUpperCase()}</b>
          <span>
            <i style={{ width: pct(s.asc.ult.charge) }} />
          </span>
          <em>
            {s.asc.ult.active
              ? 'ACTIVE'
              : s.asc.ult.cd > 0
                ? `${Math.ceil(s.asc.ult.cd)}s`
                : s.asc.ult.ready
                  ? touch
                    ? 'READY'
                    : pad
                      ? 'PRESS LB'
                      : 'PRESS R'
                  : `${Math.floor(s.asc.ult.charge)}%`}
          </em>
        </div>
      )}
      {s.asc?.ult?.trans && <TransBadge t={s.asc.ult.trans} pad={pad} touch={!!touch} />}
      {s.asc && s.asc.recipes.length > 0 && !s.asc.recipes.some(r => r.met > 0) && (
        <aside className="hud-quest folded" data-testid="hud-recipes" aria-label={`Legendary recipes: ${s.asc.recipes.length} to forge`}>
          <h4>
            <i aria-hidden="true" />
            Legendary recipes<b>{s.asc.recipes.length}</b>
          </h4>
        </aside>
      )}
      {s.asc?.recipes.some(r => r.met > 0) && (
        <aside className="hud-quest" data-testid="hud-recipes" aria-label="Legendary recipes">
          <h4>
            <i aria-hidden="true" />
            Legendary recipes
          </h4>
          <ul>
            {s.asc.recipes.slice(0, 3).map(r => (
              <li key={r.id} title={r.needs} className={r.met === r.total ? 'met' : ''}>
                <span className="q-name">{r.name}</span>
                <span className="q-pips" aria-hidden="true">
                  {Array.from({ length: r.total }, (_, k) => (
                    <u key={k} className={k < r.met ? 'on' : ''} />
                  ))}
                </span>
                <b>
                  {r.met}/{r.total}
                </b>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <TouchKeys.Provider value={touch ?? null}>
        <AbilityBar s={s} pad={pad} onKey={onKey} reduced={reduced} />
      </TouchKeys.Provider>
      {touch && s.form > 0 && (
        <TouchButton
          className="hud-fly"
          label={s.flying ? 'Land' : 'Fly'}
          data={{ 'data-on': s.flying ? 1 : 0, 'data-testid': 'touch-fly' }}
          down={() => touch.touchKey(s.party ? 'ControlLeft' : 'AltLeft', true)}
          up={() => touch.touchKey(s.party ? 'ControlLeft' : 'AltLeft', false)}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 20c-.9-3-2.600-4.700-5.300-5.200 1 .1 2-.1 2.800-.5C6.300 13.700 3.700 11 2 5.500c2.800 2.500 5.300 3.600 8 3.900L12 12l2-2.600c2.700-.3 5.200-1.400 8-3.900-1.700 5.500-4.300 8.200-7.500 8.800.8.4 1.800.6 2.800.5-2.700.5-4.400 2.200-5.300 5.200z" />
          </svg>
        </TouchButton>
      )}
    </div>
  );
}
