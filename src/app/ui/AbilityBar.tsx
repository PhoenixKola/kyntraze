import type { UiSnapshot } from '../../bridge/UiSnapshot';
import type { ABILITY_KEYS } from '../../bridge/abilityView';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import { HERO_KIT } from '../../content/heroKits';
import { ASH_FORM_INFO, ASH_Q, ASH_E, ASH_R, ASH_V } from '../../content/renEclipse';
import { REN_FORM_INFO, REN_Q, REN_E, REN_R, REN_V } from '../../content/renCombat';
import { SERA_FORM_INFO, SERA_Q, SERA_E, SERA_R, SERA_V } from '../../content/soraSeraph';
import { SORA_FORM_INFO, SORA_Q, SORA_E, SORA_R, SORA_V } from '../../content/soraCombat';
import { VEX_FORM_INFO } from '../../content/vexCombat';
import { RULES } from '../../core/Rules';
import { formAccent, Slot, Mantle } from './HudParts';
import { OD } from '../../content/kaiCombat';

/** One ability tile: silhouette icon, a clockwise dark sweep that shrinks as the cooldown ends (readable without reading the number), a seconds readout and the key / pad glyph. */
export type BarView = Pick<UiSnapshot, (typeof ABILITY_KEYS)[number]>;
export const FORM_KEY = (hero: string, form: number) => `${hero}${form}`;
export function AbilityBar({
  s,
  pad,
  onKey,
  prefix = '',
  compact = false,
  reduced = false,
}: {
  s: BarView;
  pad: boolean;
  onKey?: (code: string) => void;
  prefix?: string;
  compact?: boolean;
  reduced?: boolean;
}) {
  const [xf, setXf] = useState<0 | 1 | 2>(0),
    prevForm = useRef<number | null>(null);
  useEffect(() => {
    const p = prevForm.current;
    prevForm.current = s.form;
    if (p === null || p === s.form) return;
    setXf(s.form === 0 ? 2 : 1);
    const t = window.setTimeout(() => setXf(0), 850);
    return () => window.clearTimeout(t);
  }, [s.form]);
  const KL = compact
    ? { shift: 'ENTER', q: ',', e: '.', r: '/', f: ';', sig: "'", od: '\\' }
    : { shift: 'SHIFT', q: 'Q', e: 'E', r: 'R', f: 'F', sig: 'V', od: 'G' };
  const T = s.tips,
    hk = s.hero !== 'kai' ? HERO_KIT[s.hero] : null,
    H = s.hero === 'vex' ? 'ren' : s.hero,
    U = s.hero,
    rf = s.hero === 'ren' && s.form >= 1,
    af = s.hero === 'ren' && s.form === 2,
    RI = af ? ASH_FORM_INFO : REN_FORM_INFO,
    sf = s.hero === 'sora' && s.form >= 1,
    sa = s.hero === 'sora' && s.form === 2,
    SI = sa ? SERA_FORM_INFO : SORA_FORM_INFO,
    vx = s.hero === 'vex' && s.form >= 1,
    VF = vx ? VEX_FORM_INFO[s.form === 2 ? 2 : 1] : null,
    vi = s.form === 2 ? 'vex_cf_2' : 'vex_cf_1'; // rf: Ren's Crimson Ascendant kit (B26)
  const canForm = hk ? s.heroReady : !s.form && s.drive >= RULES.formCharge && s.formCooldown <= 0;
  const KQ = [
    { name: 'Surge Step', ico: 'kai_surge' },
    { name: 'Scatter Burst', ico: 'kai_scatter' },
    { name: 'Meteor Drive', ico: 'kai_meteor' },
    { name: 'Silver Echo', ico: 'kai_echo' },
  ] as const;
  const f2 = s.form === 2,
    f3 = s.form === 3,
    comet = s.cometReady && !s.cinema,
    apex = s.apexReady && !s.cinema;
  const quiet = xf !== 0;
  const rh = hk?.hud;
  if (rh) {
    // a registered hero: the kit's own tiles, icons and cooldown maxima
    const t = rh.forms[Math.min(2, s.form)],
      cdm = s.cdMax;
    return (
      <div
        className={`hud-slots ${compact ? 'compact' : ''} ${s.form ? 'tf' : ''} ${xf === 1 ? 'xform' : xf === 2 ? 'xexit' : ''} ${reduced ? 'fx-off' : ''}`}
        data-hero={s.hero}
        data-form={FORM_KEY(s.hero, s.form)}
        style={{ '--hf': formAccent(s.hero, s.form) } as CSSProperties}
        role="group"
        aria-label={compact ? 'Player 2 abilities' : 'Abilities'}
        data-testid={`slots-${prefix || 'p1'}`}
      >
        <Slot
          quiet={quiet}
          idp={prefix}
          id="shift"
          tip={T?.dash}
          onUse={onKey}
          name="Dash"
          ico="dash"
          keyLabel={KL.shift}
          padLabel="A"
          pad={pad}
          seconds={s.dashLeft > 0 ? 0 : s.dashCooldown}
          max={cdm.dash}
          text={s.dashMax > 1 ? `x${s.dashLeft}` : undefined}
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="q"
          tip={T?.q}
          onUse={onKey}
          name={t.q.name}
          ico={t.q.icon}
          keyLabel={KL.q}
          padLabel="X"
          pad={pad}
          seconds={s.qCooldown}
          max={cdm.q}
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name={`${t.e.name} - ${t.e.text}`}
          ico={t.e.icon}
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.beamCooldown}
          max={cdm.beam}
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name={`${t.r.name} - ${t.r.text}`}
          ico={t.r.icon}
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.sphereCooldown}
          max={cdm.sphere}
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="f"
          tip={T?.f}
          onUse={onKey}
          tone="tone-f1"
          accent={formAccent(s.hero, Math.max(1, s.form))}
          name={`${t.form.name} - ${t.form.text}`}
          ico={t.form.icon}
          keyLabel={KL.f}
          padLabel="Y"
          pad={pad}
          seconds={s.form ? 0 : s.formCooldown}
          max={cdm.form}
          state={s.form ? 'active' : s.heroReady ? 'ready' : s.formCooldown > 0 ? undefined : 'locked'}
          text={
            s.form ? 'ON' : s.heroReady ? 'GO' : s.formCooldown > 0 ? undefined : !s.heroFormUnlocked ? 'SEALED' : `${Math.floor(s.drive)}%`
          }
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="sig"
          tone="tone-sig"
          name={`${t.v.name} - ${t.v.text}`}
          ico={t.v.icon}
          keyLabel={KL.sig}
          padLabel="RT"
          pad={pad}
          seconds={s.form ? s.sigCd : 0}
          max={cdm.sig}
          state={s.form === 0 ? 'locked' : s.sigCd <= 0 ? 'ready' : undefined}
          text={s.form && s.sigCd <= 0 ? 'READY' : undefined}
          onUse={onKey}
        />
        <Slot
          quiet={quiet}
          idp={prefix}
          id="od"
          tone="tone-od"
          name={`${t.od.name} - ${t.od.text}`}
          ico={t.od.icon}
          keyLabel={KL.od}
          padLabel="B"
          pad={pad}
          seconds={0}
          max={1}
          charge={s.odT > 0 ? s.odT / OD.duration : s.odMeter / 100}
          state={s.odT > 0 ? 'active' : s.form > 0 && s.odMeter >= 100 ? 'ready' : 'locked'}
          text={s.odT > 0 ? `${Math.ceil(s.odT)}s` : s.form > 0 && s.odMeter >= 100 ? 'READY' : `${Math.floor(s.odMeter)}%`}
          onUse={onKey}
        />
        <Mantle k={FORM_KEY(s.hero, s.form)} on={s.odT > 0} compact={compact} />
      </div>
    );
  }
  return (
    <div
      className={`hud-slots ${compact ? 'compact' : ''} ${s.form ? 'tf' : ''} ${xf === 1 ? 'xform' : xf === 2 ? 'xexit' : ''} ${reduced ? 'fx-off' : ''}`}
      data-hero={s.hero}
      data-form={FORM_KEY(s.hero, s.form)}
      style={{ '--hf': formAccent(s.hero, s.form) } as CSSProperties}
      role="group"
      aria-label={compact ? 'Player 2 abilities' : 'Abilities'}
      data-testid={`slots-${prefix || 'p1'}`}
    >
      <Slot
        quiet={quiet}
        idp={prefix}
        id="shift"
        tip={T?.dash}
        onUse={onKey}
        name="Dash"
        ico="dash"
        keyLabel={KL.shift}
        padLabel="A"
        pad={pad}
        seconds={s.dashLeft > 0 ? 0 : s.dashCooldown}
        max={s.cdMax.dash}
        text={s.dashMax > 1 ? `x${s.dashLeft}` : undefined}
      />
      <Slot
        quiet={quiet}
        idp={prefix}
        id="q"
        tip={T?.q}
        onUse={onKey}
        name={
          rf ? (af ? ASH_Q.name : REN_Q.name) : sf ? (sa ? SERA_Q.name : SORA_Q.name) : vx ? VF!.q.name : hk ? hk.act.q : KQ[s.form].name
        }
        ico={
          rf
            ? af
              ? 'ren2_q'
              : 'ren_cf_cyclone'
            : sf
              ? sa
                ? 'sora2_q'
                : 'sora_cf_prison'
              : vx
                ? s.form === 1
                  ? 'vex_cf_mirror'
                  : 'vex_cf_legion'
                : hk
                  ? `${U}_q`
                  : KQ[s.form].ico
        }
        keyLabel={KL.q}
        padLabel="X"
        pad={pad}
        seconds={s.qCooldown}
        max={s.cdMax.q}
        state={!hk && (s.kit.surge > 0 || s.kit.cloneLife > 0 || s.kit.beat > 0) ? 'active' : undefined}
        text={
          !hk && s.kit.beat > 0
            ? `${s.kit.beat}/3`
            : !hk && s.kit.surge > 0
              ? `${Math.ceil(s.kit.surge)}s`
              : !hk && s.kit.cloneLife > 0
                ? `${Math.ceil(s.kit.cloneLife)}s`
                : undefined
        }
      />
      {hk ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name={
            rf
              ? `${af ? ASH_E.name : REN_E.name} - ${RI.e.text}`
              : sf
                ? `${sa ? SERA_E.name : SORA_E.name} - ${SI.e.text}`
                : vx
                  ? `${VF!.e.name} - ${VF!.e.text}`
                  : `${hk.act.e} - ${hk.blurbs.e}`
          }
          ico={
            rf
              ? af
                ? 'ren2_e'
                : 'ren_cf_rampage'
              : sf
                ? sa
                  ? 'sora2_e'
                  : 'sora_cf_spear'
                : vx
                  ? s.form === 1
                    ? 'vex_cf_execution'
                    : 'vex_cf_sever'
                  : `${U}_e`
          }
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.beamCooldown}
          max={s.cdMax.beam}
          charge={H === 'sora' ? s.lanceCharge : 0}
          state={H === 'sora' && s.lanceCharge > 0 ? 'active' : undefined}
          text={H === 'sora' && s.lanceCharge > 0 ? `T${s.lanceTier + 1}` : undefined}
        />
      ) : s.form === 1 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name="Rising Flare - four fire pillars erupt along the lane"
          ico="kai_rise"
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.beamCooldown}
          max={s.cdMax.beam}
        />
      ) : f3 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name="Silver Rift - Lance cards apply: damage, width, cooldown, beam time, Drive per hit"
          ico="rift"
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.riftCooldown}
          max={s.cdMax.rift}
          charge={s.riftCharge}
          state={s.riftCharge > 0 ? 'active' : undefined}
          text={s.riftCharge > 0 ? 'HOLD' : undefined}
        />
      ) : f2 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name="Dragonfang Rush"
          ico="dragon"
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.dragonCooldown}
          max={s.cdMax.dragon}
        />
      ) : (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="e"
          tip={T?.e}
          onUse={onKey}
          name="Fracture Lance"
          ico="lance"
          keyLabel={KL.e}
          padLabel="RB"
          pad={pad}
          seconds={s.beamCooldown}
          max={s.cdMax.beam}
        />
      )}
      {hk ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name={
            rf
              ? `${af ? ASH_R.name : REN_R.name} - ${RI.r.text}`
              : sf
                ? `${sa ? SERA_R.name : SORA_R.name} - ${SI.r.text}`
                : vx
                  ? `${VF!.r.name} - ${VF!.r.text}`
                  : `${hk.act.r} - ${hk.blurbs.r}`
          }
          ico={
            rf
              ? af
                ? 'ren2_r'
                : 'ren_cf_catastrophe'
              : sf
                ? sa
                  ? 'sora2_r'
                  : 'sora_cf_collapse'
                : vx
                  ? s.form === 1
                    ? 'vex_cf_oath'
                    : 'vex_cf_domain'
                  : `${U}_r`
          }
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.sphereCooldown}
          max={s.cdMax.sphere}
        />
      ) : s.form === 1 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name="Sunfall Crucible - a solar zone that pulses, then erupts"
          ico="kai_crucible"
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.sphereCooldown}
          max={s.cdMax.sphere}
          state={s.kit.crucible ? 'active' : undefined}
          text={s.kit.crucible ? 'LIVE' : undefined}
        />
      ) : f3 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name="Instinct Reversal - Nova cards apply: damage, reach, cooldown, extra strikes (Afterglow +1, Twin Bloom +2)"
          ico="reversal"
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.reversalCooldown}
          max={s.cdMax.reversal}
        />
      ) : f2 ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name="Cometbreaker Cannon"
          ico="comet"
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.cometCooldown}
          max={s.cdMax.comet}
        />
      ) : (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="r"
          tip={T?.r}
          onUse={onKey}
          name="Nova Bloom"
          ico="nova"
          keyLabel={KL.r}
          padLabel="LB"
          pad={pad}
          seconds={s.sphereCooldown}
          max={s.cdMax.sphere}
        />
      )}
      {f3 && (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="evade"
          name="Perfect Evasion - automatic sidestep, one hit refused, 9 s recharge"
          ico="evasion"
          keyLabel="AUTO"
          padLabel="AUTO"
          pad={pad}
          seconds={s.evadeCooldown}
          max={s.cdMax.evade}
          state={s.evadeCooldown > 0 ? undefined : 'ready'}
          text={s.evadeCooldown > 0 ? undefined : 'READY'}
        />
      )}
      {hk ? (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="f"
          tip={T?.f}
          onUse={onKey}
          tone="tone-f1"
          accent={formAccent(s.hero, Math.max(1, s.form))}
          name={
            af
              ? 'Ashen Eclipse - Crimson Ascendant is one press of F away (Shift costs Drive)'
              : sa
                ? 'Eventide Seraph - Azure Sovereign is one press of F away (Shift costs Drive)'
                : `${hk.form} - ${hk.blurbs.form}`
          }
          ico={af ? 'ren2_form' : sa ? 'sora2_form' : `${U}_f`}
          keyLabel={KL.f}
          padLabel="Y"
          pad={pad}
          seconds={s.form ? 0 : s.formCooldown}
          max={s.cdMax.form}
          state={s.form ? 'active' : s.heroReady ? 'ready' : s.formCooldown > 0 ? undefined : 'locked'}
          text={
            s.form ? 'ON' : s.heroReady ? 'GO' : s.formCooldown > 0 ? undefined : !s.heroFormUnlocked ? 'SEALED' : `${Math.floor(s.drive)}%`
          }
        />
      ) : (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="f"
          tip={T?.f}
          onUse={onKey}
          tone={f3 || apex ? 'tone-f3' : f2 || comet ? 'tone-f2' : s.form ? 'tone-f1' : undefined}
          accent={formAccent('kai', f3 || apex ? 3 : f2 || comet ? 2 : 1)}
          name={f3 ? 'Stillfire Apex form' : apex ? 'Stillfire Apex ready' : f2 || comet ? 'Cometheart form' : 'Flarebound form'}
          ico={f3 || apex ? 'form3' : f2 || comet || (s.cometUnlocked && !s.form) ? 'form2' : 'form'}
          keyLabel={KL.f}
          padLabel="Y"
          pad={pad}
          seconds={s.form ? 0 : s.formCooldown}
          max={s.cdMax.form}
          state={
            s.form >= 2
              ? 'active'
              : comet || apex
                ? 'ready'
                : s.form
                  ? 'active'
                  : canForm
                    ? 'ready'
                    : s.formCooldown > 0
                      ? undefined
                      : 'locked'
          }
          text={s.form ? 'ON' : apex ? 'III' : comet ? 'II' : canForm ? 'GO' : s.formCooldown > 0 ? undefined : `${Math.floor(s.drive)}%`}
        />
      )}
      {(!hk || s.hero === 'ren' || s.hero === 'sora' || s.hero === 'vex') && (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="sig"
          tone="tone-sig"
          name={
            s.hero === 'vex'
              ? vx
                ? `${VF!.v.name} - ${VF!.v.text}`
                : 'Vex signature - transform to unlock'
              : s.hero === 'sora'
                ? sf
                  ? `${sa ? SERA_V.name : SORA_V.name} - ${SI.v.text}`
                  : `${SORA_V.name} - transform to unlock`
                : s.hero === 'ren'
                  ? rf
                    ? `${af ? ASH_V.name : REN_V.name} - ${RI.v.text}`
                    : `${REN_V.name} - transform to unlock`
                  : s.form === 1
                    ? 'Solar Vortex - hold to charge a rotating solar sphere, release to lunge and detonate it (hold V)'
                    : s.form === 2
                      ? 'Thunderstar Breaker - hold to charge a lightning-wrapped star, release to lunge and break (hold V)'
                      : s.form === 3
                        ? 'Singularity Palm - hold to gather a silver singularity, release to blink in and implode (hold V)'
                        : 'Signature technique - transform to unlock'
          }
          ico={
            rf
              ? af
                ? 'ren2_v'
                : 'ren_cf_nova_fist'
              : sf
                ? sa
                  ? 'sora2_v'
                  : 'sora_cf_devastation'
                : vx
                  ? s.form === 1
                    ? 'vex_cf_fang'
                    : 'vex_cf_horizon'
                  : `sig_${s.form || 1}`
          }
          keyLabel={KL.sig}
          padLabel="RT"
          pad={pad}
          seconds={s.form ? s.sigCd : 0}
          max={s.cdMax.sig}
          charge={s.sigCharge}
          state={s.sigTier >= 0 ? 'active' : s.form === 0 ? 'locked' : s.sigCd <= 0 ? 'ready' : undefined}
          text={s.sigTier >= 0 ? `T${s.sigTier + 1}` : s.form && s.sigCd <= 0 ? 'READY' : undefined}
          onUse={onKey}
        />
      )}
      {(!hk || s.hero === 'ren' || s.hero === 'sora' || s.hero === 'vex') && (
        <Slot
          quiet={quiet}
          idp={prefix}
          id="od"
          tone="tone-od"
          name={
            s.hero === 'vex'
              ? vx
                ? `${VF!.od.name} - ${VF!.od.text}`
                : 'Primal Overdrive - transform to unlock'
              : s.hero === 'sora'
                ? `${SI.od.name} - ${SI.od.text}`
                : s.hero === 'ren'
                  ? `${RI.od.name} - ${RI.od.text}`
                  : 'Primal Overdrive - fight while transformed to fill the meter, then press G to unleash the spectral dragon'
          }
          ico={rf ? (af ? 'ren2_od' : 'ren_cf_overdrive') : sf ? (sa ? 'sora2_od' : 'sora_cf_overdrive') : vx ? `${vi}_guard` : 'overdrive'}
          keyLabel={KL.od}
          padLabel="B"
          pad={pad}
          seconds={0}
          max={1}
          charge={s.odT > 0 ? s.odT / OD.duration : s.odMeter / 100}
          state={s.odT > 0 ? 'active' : s.form > 0 && s.odMeter >= 100 ? 'ready' : 'locked'}
          text={s.odT > 0 ? `${Math.ceil(s.odT)}s` : s.form > 0 && s.odMeter >= 100 ? 'READY' : `${Math.floor(s.odMeter)}%`}
          onUse={onKey}
        />
      )}
      <Mantle k={FORM_KEY(s.hero, s.form)} on={s.odT > 0} compact={compact} />
    </div>
  );
}
